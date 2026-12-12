import { DEFAULT_REACTIONS } from '../quick-reaction/catalog';
import { callBridge } from '../quick-reaction/sandboxBridge';
import {
  extractFirstPostIdFromDiscussionJson,
  parseFlarumDiscussionJsonApi,
  sanitizePostHtmlForPreview,
} from './sanitize';
import type { ReactionInfo, ThreadPreviewData } from './types';

const CACHE_TTL_MS = 60_000;
const CACHE_MAX_ENTRIES = 100;
const PREVIEW_TIMEOUT_MS = 8_000;
const previewCache = new Map<string, { ts: number; data: ThreadPreviewData }>();
const inflightRequests = new Map<string, Promise<ThreadPreviewData | null>>();
const DEFAULT_BY_IDENT = new Map(DEFAULT_REACTIONS.map((r) => [r.identifier, r]));
let cachedCatalog: ReactionInfo[] = DEFAULT_REACTIONS.slice();
let catalogFetched = false;
let csrfToken = '';

function captureCsrf(resp: Response | null): string {
  const tok = resp?.headers?.get?.('X-CSRF-Token');
  if (tok) csrfToken = tok;
  return csrfToken;
}

async function refreshCsrfToken(): Promise<string> {
  try {
    const resp = await fetch(`${window.location.origin}/api/discussions?page[limit]=1`, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/vnd.api+json' },
    });
    return captureCsrf(resp);
  } catch {
    return csrfToken;
  }
}

export function getCachedReactionCatalog(): ReactionInfo[] {
  return cachedCatalog;
}

export function invalidatePreviewCache(discussionId?: string): void {
  if (discussionId) previewCache.delete(String(discussionId));
  else previewCache.clear();
}

function pruneExpiredPreviews(): void {
  const now = Date.now();
  for (const [id, entry] of previewCache) {
    if (now - entry.ts >= CACHE_TTL_MS) previewCache.delete(id);
  }
}

function cachePreview(id: string, data: ThreadPreviewData): void {
  previewCache.delete(id);
  previewCache.set(id, { ts: Date.now(), data });
  if (previewCache.size > CACHE_MAX_ENTRIES) {
    const oldestId = previewCache.keys().next().value;
    if (oldestId !== undefined) previewCache.delete(oldestId);
  }
}

function mergeCatalogEntries(items: ReactionInfo[]): ReactionInfo[] {
  return items.map((r) => {
    const def = DEFAULT_BY_IDENT.get(r.identifier);
    return {
      ...r,
      uc: r.uc || r.display || def?.uc || null,
      url: r.url || def?.url || null,
      display: r.display || r.uc || def?.uc || r.identifier,
    };
  });
}

export async function refreshReactionCatalog(
  force = false,
  signal = AbortSignal.timeout(PREVIEW_TIMEOUT_MS)
): Promise<ReactionInfo[]> {
  if (catalogFetched && !force && cachedCatalog.length > 0) return cachedCatalog;
  try {
    const origin = window.location.origin;
    const resp = await fetch(`${origin}/api/reactions`, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/vnd.api+json' },
      signal,
    });
    captureCsrf(resp);
    if (resp.ok) {
      const json = await resp.json();
      const rows = Array.isArray(json?.data) ? json.data : [];
      const mapped: ReactionInfo[] = rows
        .filter((x: any) => x?.id != null && x?.attributes?.enabled !== false)
        .map((x: any) => ({
          id: String(x.id),
          identifier: String(x.attributes?.identifier || x.id),
          display: x.attributes?.display || null,
          uc: x.attributes?.type === 'emoji' ? (x.attributes?.display || null) : null,
          url: x.attributes?.type !== 'emoji' && x.attributes?.display ? String(x.attributes.display) : null,
          type: String(x.attributes?.type || 'emoji'),
          enabled: true,
        }));
      if (mapped.length > 0) {
        cachedCatalog = mergeCatalogEntries(mapped);
        catalogFetched = true;
        return cachedCatalog;
      }
    }
  } catch {
    // Fallback to MAIN-world bridge below
  }

  if (signal.aborted) return cachedCatalog;

  try {
    const res = await callBridge('get-context', { postIds: [] }, 2500);
    if (res && res.ok && Array.isArray(res.reactions) && res.reactions.length > 0) {
      cachedCatalog = mergeCatalogEntries(res.reactions);
      catalogFetched = true;
    }
  } catch {
    // Keep DEFAULT_REACTIONS fallback
  }
  return cachedCatalog;
}

function readFromSandboxStore(discussionId: string, fallbackTitle: string, fallbackUrl: string): ThreadPreviewData | null {
  const win = window as unknown as Record<string, any>;
  if (!win.app || typeof win.app.store?.getById !== 'function') return null;
  const disc = win.app.store.getById('discussions', discussionId);
  if (!disc) return null;
  const posts: any[] = typeof disc.posts === 'function' ? disc.posts() : [];
  const firstPost = posts[0] || null;
  const firstId = firstPost && typeof firstPost.id === 'function' ? String(firstPost.id()) : '';
  const livePost = firstId ? win.app.store.getById('posts', firstId) : null;
  const userObj = (firstPost && typeof firstPost.user === 'function' ? firstPost.user() : null) ||
    (typeof disc.user === 'function' ? disc.user() : null);
  const rawHtml = firstPost && typeof firstPost.contentHtml === 'function'
    ? String(firstPost.contentHtml() || '')
    : (firstPost && typeof firstPost.contentText === 'function'
      ? String(firstPost.contentText() || '').replace(/</g, '&lt;').replace(/\n/g, '<br>')
      : '');
  const safeBody = sanitizePostHtmlForPreview(rawHtml);

  const counts = livePost && typeof livePost.reactionCounts === 'function'
    ? livePost.reactionCounts()
    : (firstPost && typeof firstPost.reactionCounts === 'function' ? firstPost.reactionCounts() : {});
  const userReaction = livePost && typeof livePost.userReaction === 'function'
    ? livePost.userReaction()
    : null;

  return {
    discussionId: String(discussionId),
    title: typeof disc.title === 'function' ? String(disc.title()) : fallbackTitle,
    url: fallbackUrl || `/d/${discussionId}`,
    firstPostId: firstId,
    authorName: userObj && typeof userObj.username === 'function' ? String(userObj.username()) : 'Автор',
    authorAvatar: '',
    authorColor: '#38bdf8',
    createdAt: firstPost && typeof firstPost.createdAt === 'function' ? String(firstPost.createdAt() || '') : '',
    replyCount: typeof disc.commentCount === 'function' ? Number(disc.commentCount()) || 0 : posts.length,
    bodyHtml: safeBody.html,
    plainExcerpt: safeBody.plainText,
    images: safeBody.images,
    reactionCounts: counts && typeof counts === 'object' ? { ...counts } : {},
    userReaction: userReaction != null && userReaction !== false ? String(userReaction) : null,
    canReact: true,
  };
}

export async function fetchThreadPreview(
  discussionId: string,
  fallbackTitle: string,
  fallbackUrl: string,
  forceRefresh = false
): Promise<ThreadPreviewData | null> {
  const id = String(discussionId || '').trim();
  if (!id) return null;

  pruneExpiredPreviews();
  if (!forceRefresh) {
    const hit = previewCache.get(id);
    if (hit) return hit.data;
  }

  const inflight = inflightRequests.get(id);
  if (inflight) return inflight;

  const signal = AbortSignal.timeout(PREVIEW_TIMEOUT_MS);
  const task = (async (): Promise<ThreadPreviewData | null> => {
    const catalogPromise = refreshReactionCatalog(false, signal);

    const sandboxData = readFromSandboxStore(id, fallbackTitle, fallbackUrl);
    if (sandboxData) {
      await catalogPromise;
      cachePreview(id, sandboxData);
      return sandboxData;
    }

    const origin = window.location.origin;
    const discResp = await fetch(`${origin}/api/discussions/${encodeURIComponent(id)}`, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/vnd.api+json' },
      signal,
    });
    captureCsrf(discResp);
    if (!discResp.ok) throw new Error(`HTTP ${discResp.status}`);
    const discJson = await discResp.json();

    const firstPostId = extractFirstPostIdFromDiscussionJson(discJson);
    let postJson: any = null;
    try {
      const postEndpoint = firstPostId
        ? `${origin}/api/posts/${encodeURIComponent(firstPostId)}`
        : `${origin}/api/posts?filter[discussion]=${encodeURIComponent(id)}&page[limit]=1`;
      const postResp = await fetch(postEndpoint, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/vnd.api+json' },
        signal,
      });
      captureCsrf(postResp);
      if (postResp.ok) postJson = await postResp.json();
    } catch (error) {
      if (signal.aborted) throw error;
      // Continue with discJson included data if separate /api/posts fetch fails
    }

    const catalog = await catalogPromise;
    const parsed = parseFlarumDiscussionJsonApi(discJson, postJson, origin, fallbackTitle, fallbackUrl, catalog);
    if (parsed) cachePreview(id, parsed);
    return parsed;
  })().catch((error: unknown) => {
    if (signal.aborted) return null;
    throw error;
  }).finally(() => {
    inflightRequests.delete(id);
  });

  inflightRequests.set(id, task);
  return task;
}

export function updateCachedPreviewReaction(
  discussionId: string,
  prevId: string | null,
  nextId: string | null
): void {
  const entry = previewCache.get(String(discussionId));
  if (!entry) return;
  const counts = { ...entry.data.reactionCounts };
  if (prevId) {
    const dec = (counts[prevId] || 1) - 1;
    if (dec <= 0) delete counts[prevId];
    else counts[prevId] = dec;
  }
  if (nextId) counts[nextId] = (counts[nextId] || 0) + 1;
  entry.data = { ...entry.data, reactionCounts: counts, userReaction: nextId };
  entry.ts = Date.now();
}

export async function togglePreviewPostReaction(
  postId: string,
  reactionId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!postId || !reactionId) {
    return { ok: false, error: 'Не удалось определить пост для реакции.' };
  }

  try {
    const bridgeRes = await callBridge('react', {
      postId: String(postId),
      reactionId: String(reactionId),
      trigger: 'button',
    }, 5500);
    if (bridgeRes && bridgeRes.ok) return { ok: true };
    if (bridgeRes && bridgeRes.status === 429) {
      return { ok: false, error: bridgeRes.error || 'Слишком много запросов. Попробуйте чуть позже.' };
    }
    if (bridgeRes && bridgeRes.status !== 419 && bridgeRes.status !== 401 && bridgeRes.status !== 403 && bridgeRes.error) {
      return { ok: false, error: String(bridgeRes.error) };
    }
  } catch {
    // Fallback to direct PATCH below
  }

  const sendDirectPatch = async (tok: string): Promise<Response> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/vnd.api+json',
      Accept: 'application/vnd.api+json',
    };
    if (tok) headers['X-CSRF-Token'] = tok;
    const resp = await fetch(`${window.location.origin}/api/posts/${encodeURIComponent(postId)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify({
        data: { type: 'posts', id: String(postId), attributes: { reaction: String(reactionId) } },
      }),
    });
    captureCsrf(resp);
    return resp;
  };

  try {
    let resp = await sendDirectPatch(await refreshCsrfToken());
    if (resp.status === 419 || resp.status === 401 || resp.status === 403) {
      resp = await sendDirectPatch(await refreshCsrfToken());
    }
    if (resp.ok) return { ok: true };
    if (resp.status === 419) {
      return { ok: false, error: 'Сессия устарела (CSRF 419). Обновите страницу или перезайдите в аккаунт.' };
    }
    if (resp.status === 401 || resp.status === 403) {
      return { ok: false, error: 'Требуется вход или права (сессия истекла). Обновите страницу или перезайдите.' };
    }
    if (resp.status === 429) {
      return { ok: false, error: 'Слишком много запросов. Попробуйте чуть позже.' };
    }
    return { ok: false, error: `Ошибка сервера (${resp.status}).` };
  } catch {
    return { ok: false, error: 'Не удалось отправить реакцию.' };
  }
}
