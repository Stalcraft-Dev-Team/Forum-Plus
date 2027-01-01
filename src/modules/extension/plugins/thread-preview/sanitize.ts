import type { ReactionInfo, ThreadPreviewData, ThreadPreviewMedia } from './types';

const ALLOWED_TAGS = new Set([
  'P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'DEL', 'SUB', 'CODE', 'PRE',
  'BLOCKQUOTE', 'UL', 'OL', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'DETAILS', 'SUMMARY', 'HR', 'SPAN', 'DIV', 'A',
]);

export function sanitizePreviewUrl(raw: unknown, allowDataImage = false): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  if (allowDataImage && /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s)) {
    return s;
  }
  return '';
}

function isEmojiNode(el: Element): boolean {
  const src = String(el.getAttribute('src') || el.getAttribute('data-src') || '');
  const cls = String(el.className || '');
  return /\b(?:emoji|twemoji|Reaction-image)\b/i.test(cls) || /\/twemoji\/|\/emoji\//i.test(src);
}

export function extractThreadRefFromItem(itemEl: Element | null, withTitle = true): { id: string; title: string; url: string } | null {
  if (!itemEl) return null;
  const link = (itemEl.querySelector('a.DiscussionListItem-main[href*="/d/"]') ||
    itemEl.querySelector('a[href*="/d/"]')) as HTMLAnchorElement | null;
  if (!link) return null;
  const href = String(link.getAttribute('href') || link.href || '').trim();
  const idx = href.indexOf('/d/');
  if (idx === -1) return null;
  const parsedId = parseInt(href.slice(idx + 3), 10);
  if (!Number.isFinite(parsedId) || parsedId <= 0) return null;
  if (!withTitle) return { id: String(parsedId), title: '', url: href };

  const titleEl = itemEl.querySelector('.DiscussionListItem-title, .fp-pinned-carousel-name');
  let title = '';
  if (titleEl) {
    const clone = titleEl.cloneNode(true) as Element;
    clone.querySelectorAll('.fp-hot-flame, .fp-tp-feed-btn, .Badge, .Badges').forEach((n) => n.remove());
    title = String(clone.textContent || '').replace(/\s+/g, ' ').trim();
  }
  if (!title) {
    title = String(link.getAttribute('title') || '').trim() || `Тема #${parsedId}`;
  }
  return { id: String(parsedId), title, url: href };
}

export function sanitizePostHtmlForPreview(rawHtml: string): {
  html: string;
  images: ThreadPreviewMedia[];
  plainText: string;
} {
  const images: ThreadPreviewMedia[] = [];
  const seenSrc = new Set<string>();
  const doc = new DOMParser().parseFromString('<div>' + String(rawHtml || '') + '</div>', 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return { html: '', images: [], plainText: '' };

  const cleanNode = (node: Node, outDoc: Document): Node | null => {
    if (node.nodeType === 3) {
      return outDoc.createTextNode(node.nodeValue || '');
    }
    if (node.nodeType !== 1) return null;
    const el = node as Element;
    const tag = el.tagName.toUpperCase();
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'SVG') return null;

    if (tag === 'IMG') {
      const safeSrc = sanitizePreviewUrl(
        el.getAttribute('src') || el.getAttribute('data-src') || '',
        true
      );
      if (!safeSrc) return null;
      if (isEmojiNode(el)) {
        const em = outDoc.createElement('img');
        em.className = 'fp-tp-emoji';
        em.referrerPolicy = 'no-referrer';
        em.src = safeSrc;
        em.alt = String(el.getAttribute('alt') || '');
        em.loading = 'lazy';
        return em;
      }
      if (!seenSrc.has(safeSrc) && images.length < 6) {
        seenSrc.add(safeSrc);
        const alt = String(el.getAttribute('alt') || 'image.png').trim() || 'image.png';
        images.push({ src: safeSrc, alt });
        const btn = outDoc.createElement('button');
        btn.type = 'button';
        btn.className = 'fp-tp-img-wrap';
        btn.setAttribute('data-tp-img-idx', String(images.length - 1));
        const img = outDoc.createElement('img');
        img.className = 'fp-tp-img';
        img.src = safeSrc;
        img.alt = alt;
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        const pill = outDoc.createElement('span');
        pill.className = 'fp-tp-img-pill';
        pill.textContent = alt.length > 28 ? alt.slice(0, 25) + '…' : alt;
        btn.appendChild(img);
        btn.appendChild(pill);
        return btn;
      }
      return null;
    }

    const outTag = ALLOWED_TAGS.has(tag) ? tag.toLowerCase() : 'span';
    const nextEl = outDoc.createElement(outTag);
    if (outTag === 'a') {
      const safeHref = sanitizePreviewUrl(el.getAttribute('href'));
      if (safeHref) {
        nextEl.setAttribute('href', safeHref);
        nextEl.setAttribute('target', '_blank');
        nextEl.setAttribute('rel', 'noopener noreferrer');
      }
      if (el.classList.contains('PostMention') || el.classList.contains('UserMention')) {
        nextEl.className = 'fp-tp-mention';
      }
    } else if (el.classList.contains('username') && el.closest('a.PostMention, a.UserMention')) {
      nextEl.className = 'fp-tp-username';
    } else if (outTag === 'blockquote') {
      nextEl.className = 'fp-tp-quote';
    } else if (outTag === 'details') {
      nextEl.className = 'fp-tp-spoiler';
    }

    for (let i = 0; i < el.childNodes.length; i++) {
      const cleaned = cleanNode(el.childNodes[i], outDoc);
      if (cleaned) nextEl.appendChild(cleaned);
    }

    if (outTag === 'a' && el.querySelector('img') && !nextEl.textContent?.trim() && nextEl.querySelector('.fp-tp-img-wrap')) {
      const span = outDoc.createElement('span');
      while (nextEl.firstChild) span.appendChild(nextEl.firstChild);
      return span;
    }
    return nextEl;
  };

  const outDoc = document.implementation.createHTMLDocument('');
  const wrapper = outDoc.createElement('div');
  for (let i = 0; i < root.childNodes.length; i++) {
    const cleaned = cleanNode(root.childNodes[i], outDoc);
    if (cleaned) wrapper.appendChild(cleaned);
  }
  const plainText = String(root.textContent || '').replace(/\s+/g, ' ').trim();
  return { html: wrapper.innerHTML, images, plainText };
}

function reactionKey(raw: unknown): string | null {
  if (raw == null || raw === false || raw === '' || raw === 'null' || raw === 'undefined') return null;
  return String(raw).trim() || null;
}

// Имена и числовые ID приходят вперемешку. Каталог может загрузиться позже самого поста.
export function resolvePreviewReactions(data: ThreadPreviewData, catalog: ReactionInfo[]): ThreadPreviewData {
  const keys = new Map(catalog.map(r => [r.identifier, String(r.id)]));
  // При совпадении с чужим именем приоритет у самого ID.
  for (const r of catalog) keys.set(String(r.id), String(r.id));
  const counts = new Map<string, number>();
  for (const [key, count] of Object.entries(data.reactionCounts)) {
    const id = keys.get(key) ?? key;
    counts.set(id, (counts.get(id) || 0) + count);
  }
  return {
    ...data,
    reactionCounts: Object.fromEntries(counts),
    userReaction: data.userReaction ? keys.get(data.userReaction) ?? data.userReaction : null,
  };
}

function extractReactionCountsFromPost(
  post: any,
  included: any[]
): { counts: Record<string, number>; userReaction: string | null } {
  const counts: Record<string, number> = {};
  let userReaction: string | null = null;
  const attrs = post?.attributes || {};

  if (attrs.reactionCounts && typeof attrs.reactionCounts === 'object') {
    for (const [k, v] of Object.entries(attrs.reactionCounts)) {
      const n = Number(v);
      const normKey = reactionKey(k) || String(k);
      if (Number.isFinite(n) && n > 0) counts[normKey] = Math.floor(n);
    }
  }

  const rawUr = attrs.userReactionIdentifier ?? attrs.userReaction ?? post?.relationships?.userReaction?.data;
  if (rawUr && typeof rawUr === 'object') {
    const id = rawUr.id ?? rawUr.reaction_id ?? rawUr.reactionId ?? rawUr.identifier;
    userReaction = reactionKey(id);
  } else {
    userReaction = reactionKey(rawUr);
  }

  const postRelList = post?.relationships?.reactions?.data;
  if (!Object.keys(counts).length && Array.isArray(postRelList) && Array.isArray(included)) {
    const incMap = new Map<string, any>();
    for (const item of included) {
      if (item?.id != null) incMap.set(`${item.type}:${item.id}`, item);
    }
    for (const ref of postRelList) {
      const item = incMap.get(`${ref.type}:${ref.id}`);
      const rAttrs = item?.attributes || {};
      const rId = item?.relationships?.reaction?.data?.id ?? rAttrs.reaction_id ?? rAttrs.reactionId ?? ref.id;
      const key = reactionKey(rId);
      if (key) counts[key] = (counts[key] || 0) + 1;
    }
  }

  return { counts, userReaction };
}

export function normalizePreviewPostNumber(value: unknown): number | null {
  const number = typeof value === 'string' && /^[1-9]\d*$/.test(value) ? Number(value) : value;
  return typeof number === 'number' && Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function extractFirstPostIdFromDiscussionJson(discJson: any): string {
  const disc = discJson?.data;
  if (!disc) return '';
  const relId = disc.relationships?.firstPost?.data?.id ?? disc.relationships?.posts?.data?.[0]?.id;
  if (relId != null && relId !== '') return String(relId);
  const included: any[] = Array.isArray(discJson?.included) ? discJson.included : [];
  const postOne = included.find((x) => x?.type === 'posts' && Number(x?.attributes?.number) === 1) ||
    included.find((x) => x?.type === 'posts');
  return postOne?.id != null ? String(postOne.id) : '';
}

export function parseFlarumDiscussionJsonApi(
  discJson: any,
  postJson: any,
  origin: string,
  fallbackTitle: string,
  fallbackUrl: string
): ThreadPreviewData | null {
  const disc = discJson?.data;
  if (!disc || !disc.id) return null;
  const included: any[] = [
    ...(Array.isArray(discJson?.included) ? discJson.included : []),
    ...(Array.isArray(postJson?.included) ? postJson.included : []),
  ];
  const incByKey = new Map<string, any>();
  for (const item of included) {
    if (item && item.type && item.id != null) incByKey.set(`${item.type}:${item.id}`, item);
  }

  const directPost = Array.isArray(postJson?.data) ? postJson.data[0] : postJson?.data;
  const firstPostIdRef = directPost?.id ?? extractFirstPostIdFromDiscussionJson(discJson);
  const firstPost = directPost || (firstPostIdRef ? incByKey.get(`posts:${firstPostIdRef}`) : null) || null;
  // Одной ссылки на пост недостаточно для показа карточки и выдачи кнопок реакции.
  if (!firstPost?.attributes) return null;

  const authorRefId =
    firstPost?.relationships?.user?.data?.id ??
    disc.relationships?.user?.data?.id;
  const authorObj = authorRefId != null ? incByKey.get(`users:${authorRefId}`) : null;
  const authorAttrs = authorObj?.attributes || {};
  const postAttrs = firstPost?.attributes || {};
  const discAttrs = disc.attributes || {};

  const parsedBody = sanitizePostHtmlForPreview(String(postAttrs.contentHtml || postAttrs.content || ''));
  const { counts, userReaction } = extractReactionCountsFromPost(firstPost, included);

  const slug = String(discAttrs.slug || `${disc.id}`);
  const url = fallbackUrl || `${origin}/d/${slug}`;

  return {
    discussionId: String(disc.id),
    title: String(discAttrs.title || fallbackTitle || `Тема #${disc.id}`),
    url,
    firstPostId: firstPost?.id != null ? String(firstPost.id) : (firstPostIdRef || ''),
    firstPostNumber: normalizePreviewPostNumber(postAttrs.number),
    authorName: String(authorAttrs.displayName || authorAttrs.username || 'Участник'),
    authorAvatar: sanitizePreviewUrl(authorAttrs.avatarUrl),
    authorColor: String(authorAttrs.color || '#38bdf8'),
    createdAt: String(postAttrs.createdAt || discAttrs.createdAt || ''),
    replyCount: Number(discAttrs.commentCount || discAttrs.replyCount || 0) || 0,
    bodyHtml: parsedBody.html,
    plainExcerpt: parsedBody.plainText,
    images: parsedBody.images,
    reactionCounts: counts,
    userReaction,
    canReact: postAttrs.canReact !== false,
  };
}
