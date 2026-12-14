export interface ResolvedUserMeta {
  id: string;
  displayName?: string;
  slug?: string;
  username?: string;
}

export interface IgnoredMatcher {
  ids: Set<string>;
  names: Set<string>;
}

export const resolvedUsersById = new Map<string, ResolvedUserMeta>();
const discAuthorsById = new Map<string, ResolvedUserMeta>();
const postAuthorsById = new Map<string, ResolvedUserMeta>();
const resolvedProfileSlugs = new Set<string>();
const pendingBridgeKeys = new Set<string>();
const queriedUserIds = new Set<string>();
const queriedDiscIds = new Set<string>();
const queriedPostIds = new Set<string>();
const retriedStreamPostIds = new Set<string>();
let metaVersion = 0;
let routeGeneration = 0;

export function resetIgnoredRouteCache(ignoredUsers: string[] = []): void {
  routeGeneration += 1;
  // The bridge also returns the currently viewed profile, even when it isn't ignored.
  const { ids } = buildIgnoredMatcher(ignoredUsers);
  for (const id of resolvedUsersById.keys()) {
    if (!ids.has(id)) resolvedUsersById.delete(id);
  }
  for (const id of queriedUserIds) {
    if (!ids.has(id)) queriedUserIds.delete(id);
  }
  resolvedProfileSlugs.clear();
  discAuthorsById.clear();
  postAuthorsById.clear();
  queriedDiscIds.clear();
  queriedPostIds.clear();
  retriedStreamPostIds.clear();
  metaVersion += 1;
}

export function getIgnoredMetaVersion(): number {
  return metaVersion;
}

function norm(v: string | null | undefined): string {
  return String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function extractSlugFromHref(href: string | null | undefined): string {
  const raw = String(href || '').trim();
  if (!raw) return '';
  const match = /\/u\/([^/?#]+)/i.exec(raw);
  if (!match?.[1]) return '';
  try {
    return decodeURIComponent(match[1]).replace(/\s+/g, ' ').trim();
  } catch {
    return match[1].trim();
  }
}

export function buildIgnoredMatcher(ignoredUsers: string[]): IgnoredMatcher {
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const entry of ignoredUsers) {
    const clean = String(entry || '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const idMatch = /^(?:id\s*:\s*)?(\d+)$/i.exec(clean);
    if (idMatch?.[1]) {
      const uid = idMatch[1];
      ids.add(uid);
      const cached = resolvedUsersById.get(uid);
      if (cached) {
        if (cached.displayName) names.add(norm(cached.displayName));
        if (cached.slug) names.add(norm(cached.slug));
        if (cached.username) names.add(norm(cached.username));
      }
      continue;
    }
    const slugMatch = /^\/?u\/([^/?#\s]+)$/i.exec(clean);
    if (slugMatch?.[1]) {
      names.add(norm(slugMatch[1]));
      continue;
    }
    names.add(norm(clean.replace(/^@+/, '')));
  }
  return { ids, names };
}

export function matchesUserMeta(matcher: IgnoredMatcher, meta: Partial<ResolvedUserMeta> | null | undefined): boolean {
  if (!meta) return false;
  if (meta.id && matcher.ids.has(String(meta.id).trim())) return true;
  if (meta.displayName && matcher.names.has(norm(meta.displayName))) return true;
  if (meta.slug && matcher.names.has(norm(meta.slug))) return true;
  if (meta.username && matcher.names.has(norm(meta.username))) return true;
  return false;
}

export function matchesNameOrHref(matcher: IgnoredMatcher, name?: string | null, href?: string | null): boolean {
  const cleanName = String(name || '').replace(/^@+/, '');
  if (cleanName && matcher.names.has(norm(cleanName))) return true;
  const slug = extractSlugFromHref(href);
  return Boolean(slug && matcher.names.has(norm(slug)));
}

export function isPostIdIgnored(matcher: IgnoredMatcher, postId: string): boolean {
  const cleanId = String(postId || '').trim();
  if (!cleanId) return false;
  return matchesUserMeta(matcher, postAuthorsById.get(cleanId));
}

export function isDiscussionAuthorIgnored(matcher: IgnoredMatcher, li: Element, authorName: string, authorHref: string | null): boolean {
  if (matchesNameOrHref(matcher, authorName, authorHref)) return true;
  const discId = (li as HTMLElement).dataset?.id || li.getAttribute('data-id') || '';
  if (discId && matchesUserMeta(matcher, discAuthorsById.get(discId))) return true;
  return false;
}

export function isPostAuthorIgnored(matcher: IgnoredMatcher, div: Element, creatorName: string, creatorHref: string | null): boolean {
  if (matchesNameOrHref(matcher, creatorName, creatorHref)) return true;
  const postId = (div as HTMLElement).dataset?.id || div.getAttribute('data-id') || '';
  if (postId && matchesUserMeta(matcher, postAuthorsById.get(postId))) return true;
  return false;
}

export function collectUnresolvedIdsFromDom(
  matcher: IgnoredMatcher,
  discIds: string[],
  postIds: string[],
  profileSlug?: string,
  streamPostIds?: string[],
): {
  ids: string[];
  discussionIds: string[];
  postIds: string[];
  profileSlug?: string;
} {
  if (streamPostIds) {
    for (const pid of streamPostIds) {
      if (pid && !postAuthorsById.has(pid) && queriedPostIds.has(pid) && !retriedStreamPostIds.has(pid)) {
        retriedStreamPostIds.add(pid);
        queriedPostIds.delete(pid);
      }
    }
  }
  const ids = Array.from(matcher.ids).filter((id) => !resolvedUsersById.has(id) && !queriedUserIds.has(id));
  const missingDiscs: string[] = [];
  const seenDiscs = new Set<string>();
  for (const id of discIds) {
    if (id && !seenDiscs.has(id) && !discAuthorsById.has(id) && !queriedDiscIds.has(id)) {
      seenDiscs.add(id);
      missingDiscs.push(id);
    }
  }
  const missingPosts: string[] = [];
  const seenPosts = new Set<string>();
  for (const id of postIds) {
    if (id && !seenPosts.has(id) && !postAuthorsById.has(id) && !queriedPostIds.has(id)) {
      seenPosts.add(id);
      missingPosts.push(id);
    }
  }
  const cleanSlug = String(profileSlug || '').trim();
  const needSlug = Boolean(cleanSlug && matcher.ids.size > 0 && !resolvedProfileSlugs.has(cleanSlug.toLowerCase()));
  return {
    ids,
    discussionIds: missingDiscs,
    postIds: missingPosts,
    profileSlug: needSlug ? cleanSlug : undefined,
  };
}

export function requestIgnoredMetaFromBridge(
  payload: { ids: string[]; discussionIds: string[]; postIds: string[]; profileSlug?: string },
  onResolved: () => void,
): void {
  if (payload.ids.length === 0 && payload.discussionIds.length === 0 && payload.postIds.length === 0 && !payload.profileSlug) return;
  const generation = routeGeneration;
  const sig = `${generation}|${payload.ids.join(',')}|${payload.discussionIds.join(',')}|${payload.postIds.join(',')}|${payload.profileSlug || ''}`;
  if (pendingBridgeKeys.has(sig)) return;
  pendingBridgeKeys.add(sig);

  const requestId = `ti_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    document.removeEventListener('fpp-qr:response', onResp);
    window.setTimeout(() => pendingBridgeKeys.delete(sig), 4000);
  };
  const onResp = (ev: Event) => {
    let parsed: { requestId?: string; result?: Record<string, unknown> } | null = null;
    try {
      parsed = JSON.parse((ev as CustomEvent<string>).detail);
    } catch { return; }
    if (!parsed || parsed.requestId !== requestId) return;
    finish();
    if (generation !== routeGeneration) return;
    const res = parsed.result;
    if (!res?.ok) return;
    payload.ids.forEach((id) => queriedUserIds.add(id));
    payload.discussionIds.forEach((id) => queriedDiscIds.add(id));
    payload.postIds.forEach((id) => queriedPostIds.add(id));
    if (payload.profileSlug) resolvedProfileSlugs.add(payload.profileSlug.toLowerCase());
    let updated = false;
    const applyMap = (raw: unknown, target: Map<string, ResolvedUserMeta>) => {
      if (!raw || typeof raw !== 'object') return;
      for (const [k, v] of Object.entries(raw as Record<string, ResolvedUserMeta>)) {
        if (v && typeof v === 'object') {
          const prev = target.get(k);
          if (!prev || prev.id !== v.id || prev.username !== v.username || prev.slug !== v.slug || prev.displayName !== v.displayName) {
            target.set(k, v);
            updated = true;
          }
        }
      }
    };
    applyMap(res.usersById, resolvedUsersById);
    applyMap(res.discussionAuthors, discAuthorsById);
    applyMap(res.postAuthors, postAuthorsById);
    if (updated) {
      metaVersion += 1;
      onResolved();
    }
  };
  document.addEventListener('fpp-qr:response', onResp);
  window.setTimeout(finish, 4000);
  document.dispatchEvent(new CustomEvent('fpp-qr:request', {
    detail: JSON.stringify({ requestId, action: 'get-ignored-meta', payload }),
  }));
}
