import type { PostDescriptor } from './coreLogic';

export interface ProfilePostRef {
  key: string;
  itemEl: HTMLElement;
  postEl: HTMLElement;
  discussionId: string;
  postNumber: string;
  createdAt: string;
}

const POST_LINK_RE = /\/d\/(\d+)(?:-[^/?#]*)?(?:\/(\d+))?(?:[?#]|$)/;

function parseProfileItemMeta(itemEl: HTMLElement): {
  discussionId: string;
  postNumber: string;
  createdAt: string;
} | null {
  const linkEl =
    itemEl.querySelector<HTMLAnchorElement>('.PostsUserPage-discussion a[href*="/d/"]') ||
    itemEl.querySelector<HTMLAnchorElement>('.PostMeta a[href*="/d/"]') ||
    itemEl.querySelector<HTMLAnchorElement>('.Post-header a[href*="/d/"]');
  const href = linkEl ? linkEl.getAttribute('href') || linkEl.pathname || '' : '';
  const match = href ? POST_LINK_RE.exec(href) : null;
  const discussionId = match?.[1] || '';
  const postNumber = match ? (match[2] || '1') : '';
  const timeEl = itemEl.querySelector<HTMLTimeElement>('.Post-header time[datetime], .PostMeta time[datetime], time[datetime]');
  const createdAt = timeEl?.getAttribute('datetime')?.trim() || '';
  if (!discussionId && !createdAt) return null;
  return { discussionId, postNumber, createdAt };
}

export function computeProfilePostSig(itemEl: HTMLElement): string {
  const meta = parseProfileItemMeta(itemEl);
  if (!meta) return '';
  return `${meta.discussionId}:${meta.postNumber}:${meta.createdAt}`;
}

export function syncProfilePostRefState(itemEl: HTMLElement): void {
  const curSig = computeProfilePostSig(itemEl);
  const prevSig = itemEl.dataset.fpPostRefSig || '';
  if (itemEl.dataset.fpPostId && prevSig && curSig && prevSig !== curSig) {
    delete itemEl.dataset.fpPostId;
    delete itemEl.dataset.fpPostRefSig;
  }
}

export function findPostItemElementById(postId: string): HTMLElement | null {
  if (!/^\d+$/.test(postId)) return null;
  const safeId = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(postId) : postId;
  return document.querySelector<HTMLElement>(
    `.PostStream-item[data-id="${safeId}"], .PostsUserPage-list > li[data-fp-post-id="${safeId}"], .PostsUserPage-list > li[data-id="${safeId}"]`
  );
}

export function closestPostItemContainer(target: EventTarget | null): HTMLElement | null {
  const node = target as Node | null;
  const el = (node && node.nodeType === 3 ? node.parentElement : node) as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return null;
  return el.closest<HTMLElement>('.PostStream-item, .PostsUserPage-list > li');
}

export function resolveProfileHoveredPostItem(el: HTMLElement): HTMLElement | null {
  const profileItem = el.closest<HTMLElement>('.PostsUserPage-list > li');
  if (!profileItem) return null;
  if (profileItem.querySelector('.ReplyPlaceholder') || profileItem.querySelector('.EventPost')) return null;
  if (!profileItem.querySelector('.CommentPost')) return null;
  return profileItem;
}

export function collectUnresolvedProfileRefs(): ProfilePostRef[] {
  const items = document.querySelectorAll<HTMLElement>('.PostsUserPage-list > li');
  const refs: ProfilePostRef[] = [];
  items.forEach((itemEl, index) => {
    syncProfilePostRefState(itemEl);
    const existingId = itemEl.getAttribute('data-id') || itemEl.dataset.fpPostId || '';
    if (/^\d+$/.test(existingId)) return;
    if (itemEl.querySelector('.ReplyPlaceholder') || itemEl.querySelector('.EventPost')) return;
    const postEl = itemEl.querySelector<HTMLElement>('.CommentPost.Post') || itemEl.querySelector<HTMLElement>('.Post');
    if (!postEl || postEl.classList.contains('ReplyPlaceholder') || postEl.classList.contains('EventPost')) return;
    const meta = parseProfileItemMeta(itemEl);
    if (!meta) return;
    const key = `${meta.discussionId || 't'}:${meta.postNumber || '0'}:${index}`;
    refs.push({
      key,
      itemEl,
      postEl,
      discussionId: meta.discussionId,
      postNumber: meta.postNumber,
      createdAt: meta.createdAt,
    });
  });
  return refs;
}

export function applyResolvedProfilePosts(
  refs: ProfilePostRef[],
  resolvedMap: unknown,
  descriptors: PostDescriptor[]
): void {
  if (!resolvedMap || typeof resolvedMap !== 'object' || refs.length === 0) return;
  const map = resolvedMap as Record<string, unknown>;
  for (const ref of refs) {
    const rawId = map[ref.key];
    const postId = rawId != null ? String(rawId).trim() : '';
    if (!/^\d+$/.test(postId)) continue;
    ref.itemEl.dataset.fpPostId = postId;
    ref.itemEl.dataset.fpPostRefSig = computeProfilePostSig(ref.itemEl);
    if (!descriptors.some((d) => d.itemEl === ref.itemEl)) {
      descriptors.push({ postId, itemEl: ref.itemEl, postEl: ref.postEl });
    }
  }
}
