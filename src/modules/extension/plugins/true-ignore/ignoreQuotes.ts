import { TI_CLASSES } from './constants';
import { FirstText } from './describe';
import {
  buildIgnoredMatcher,
  isPostIdIgnored,
  matchesNameOrHref,
  type IgnoredMatcher,
} from './matcher';
import { getRawTargetText } from '../zone-anonymizer/domRenderer';

export interface DomPostAuthorRef {
  name: string;
  href: string | null;
}

export function hideNode(el: Element): void {
  el.classList.add(TI_CLASSES.HideNode);
}

export function hideEmptyMentionedByContainer(mentionedBy: Element | null): void {
  if (!mentionedBy) return;
  hideNode(mentionedBy);
  const footer = mentionedBy.closest('.Post-footer');
  if (footer) {
    const hasVisibleChild = Array.from(footer.children).some(
      (child) => !child.classList.contains(TI_CLASSES.HideNode) && !child.classList.contains(TI_CLASSES.HideElement)
    );
    if (!hasVisibleChild) hideNode(footer);
  }
}

export function isRefAnchorIgnored(
  anchor: Element,
  matcher: IgnoredMatcher,
  domPostAuthors: Map<string, DomPostAuthorRef>,
): boolean {
  const cleanName = getRawTargetText((anchor.querySelector('.username') || anchor) as HTMLElement)
    .replace(/^@+/, '')
    .replace(/\s+(?:писал\(а\)|писал|писала|wrote|said)\s*:?$/i, '')
    .replace(/:$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const href = anchor.getAttribute('href');
  if (matchesNameOrHref(matcher, cleanName, href)) return true;
  const postId = anchor.getAttribute('data-id') || '';
  if (postId) {
    if (isPostIdIgnored(matcher, postId)) return true;
    const domAuthor = domPostAuthors.get(postId);
    if (domAuthor && matchesNameOrHref(matcher, domAuthor.name, domAuthor.href)) return true;
  }
  return false;
}

function cleanQuoteAuthorText(raw: string): string {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^@+/, '')
    .replace(/\s+(?:писал\(а\)|писал|писала|wrote|said)\s*:?$/i, '')
    .replace(/^Цитата:\s*@?/i, '')
    .replace(/:$/, '')
    .trim();
}

function isPlainAttributionLine(text: string): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length > 90) return '';
  const wroteMatch = /^@?([^\n:]{1,64}?)\s+(?:писал\(а\)|писал|писала|wrote|said)\s*:?$/i.exec(clean);
  if (wroteMatch?.[1]) return wroteMatch[1].trim();
  const colonMatch = /^@([^\s:]{1,64})\s*:$/i.exec(clean);
  if (colonMatch?.[1]) return colonMatch[1].trim();
  const quoteLabelMatch = /^Цитата:\s*@?([^\n:]{1,64})$/i.exec(clean);
  if (quoteLabelMatch?.[1]) return quoteLabelMatch[1].trim();
  return '';
}

function hasNoLeadingTextBefore(container: Element, target: Element): boolean {
  for (const node of Array.from(container.childNodes)) {
    if (node === target || (node instanceof Element && node.contains(target))) return true;
    if ((node.textContent || '').trim().length > 0) return false;
  }
  return false;
}

function isQuoteFromIgnoredUser(
  bq: Element,
  matcher: IgnoredMatcher,
  domPostAuthors: Map<string, DomPostAuthorRef>,
): boolean {
  const belongsDirectly = (el: Element) => el.closest('blockquote') === bq;
  const cites = Array.from(bq.querySelectorAll('cite')).filter(belongsDirectly);
  if (cites.length > 0) {
    for (const cite of cites) {
      const anchors = cite.querySelectorAll('a.PostMention, a.UserMention, a[href*="/u/"], .username');
      for (const a of Array.from(anchors)) {
        if (isRefAnchorIgnored(a, matcher, domPostAuthors)) return true;
      }
      const cleaned = cleanQuoteAuthorText(cite.textContent || '');
      if (cleaned && matchesNameOrHref(matcher, cleaned, null)) return true;
    }
    return false;
  }
  const headers = Array.from(bq.querySelectorAll('header, .Quote-header')).filter(belongsDirectly);
  for (const hdr of headers) {
    const anchors = hdr.querySelectorAll('a.PostMention, a.UserMention, a[href*="/u/"], .username');
    for (const a of Array.from(anchors)) {
      if (isRefAnchorIgnored(a, matcher, domPostAuthors)) return true;
    }
    const cleaned = cleanQuoteAuthorText(hdr.textContent || '');
    if (cleaned && matchesNameOrHref(matcher, cleaned, null)) return true;
  }
  const firstChild = Array.from(bq.children).find((el) => el.tagName !== 'BLOCKQUOTE');
  if (firstChild) {
    const firstAnchors = Array.from(
      firstChild.querySelectorAll('a.PostMention, a.UserMention, a[href*="/u/"], .username')
    ).filter(belongsDirectly);
    if (firstAnchors.length > 0) {
      const firstAnchor = firstAnchors[0];
      const childText = (firstChild.textContent || '').replace(/\s+/g, ' ').trim();
      const anchorText = (firstAnchor.textContent || '').replace(/\s+/g, ' ').trim();
      const startsWithAnchor = hasNoLeadingTextBefore(firstChild, firstAnchor);
      const afterAnchor = startsWithAnchor ? childText.slice(anchorText.length).trim() : '';
      const isHeaderLine =
        startsWithAnchor &&
        (childText === anchorText ||
          childText === `${anchorText}:` ||
          /^(?:писал\(а\)|писал|писала|wrote|said)\s*:?$/i.test(afterAnchor) ||
          firstAnchor.nextElementSibling?.tagName === 'BR');
      if (isHeaderLine && isRefAnchorIgnored(firstAnchor, matcher, domPostAuthors)) {
        return true;
      }
    }
    const plainAuthor = isPlainAttributionLine(firstChild.textContent || '');
    if (plainAuthor && matchesNameOrHref(matcher, plainAuthor, null)) {
      return true;
    }
  }
  const directAnchors = Array.from(bq.children).filter(
    (el) => el.matches('a.PostMention, a.UserMention, a[href*="/u/"]') && belongsDirectly(el)
  );
  for (const a of directAnchors) {
    if (isRefAnchorIgnored(a, matcher, domPostAuthors)) return true;
  }
  return false;
}

export function hideIgnoredQuotesAndMentionsInRoot(
  root: Element,
  matcher: IgnoredMatcher,
  domPostAuthors: Map<string, DomPostAuthorRef>,
  collectedPostIds: string[],
): void {
  root.querySelectorAll('blockquote').forEach((bq) => {
    bq.querySelectorAll('a.PostMention[data-id]').forEach((a) => {
      const pid = a.getAttribute('data-id');
      if (pid) collectedPostIds.push(pid);
    });
    if (bq.classList.contains(TI_CLASSES.HideNode)) return;
    if (!isQuoteFromIgnoredUser(bq, matcher, domPostAuthors)) return;
    hideNode(bq);
    const next = bq.nextElementSibling;
    if (next && (next.classList.contains('fp-quote-expand-slot') || next.classList.contains('fp-expand-quote-btn'))) {
      hideNode(next);
    }
  });
  root.querySelectorAll('a.PostMention, a.UserMention').forEach((mention) => {
    const pid = mention.getAttribute('data-id');
    if (pid) collectedPostIds.push(pid);
    if (mention.classList.contains(TI_CLASSES.HideNode)) return;
    if (mention.closest(`.${TI_CLASSES.HideNode}, .Post-mentionedBy`)) return;
    if (isRefAnchorIgnored(mention, matcher, domPostAuthors)) {
      hideNode(mention);
    }
  });
}

export function hideIgnoredInPreview(
  preview: Element,
  ignoredUsers: string[],
  knownNumbers: string[],
  domPostAuthors: Map<string, DomPostAuthorRef> = new Map(),
): void {
  const matcher = buildIgnoredMatcher(ignoredUsers);
  const items = Array.from(preview.children) as HTMLElement[];
  let hiddenCount = 0;
  items.forEach((li) => {
    if (li.style.display === 'none' || li.classList.contains(TI_CLASSES.HideNode)) {
      hiddenCount += 1;
      return;
    }
    const name = FirstText(li, ['.PostPreview-content .username', '.username']);
    const href = li.querySelector<HTMLAnchorElement>('a[href*="/u/"]')?.getAttribute('href') || null;
    const postId = li.getAttribute('data-id') || li.dataset?.id || '';
    const domAuthor = postId ? domPostAuthors.get(postId) : undefined;
    const byUser =
      matchesNameOrHref(matcher, name, href) ||
      Boolean(postId && isPostIdIgnored(matcher, postId)) ||
      Boolean(domAuthor && matchesNameOrHref(matcher, domAuthor.name, domAuthor.href));
    const byNumber = knownNumbers.includes(li.getAttribute('data-number') || '');
    const byNative = Boolean(li.querySelector('.Post--hidden'));
    if (!byUser && !byNumber && !byNative) {
      const contentEl = li.querySelector('.PostPreview-content, .Post-body');
      if (contentEl && ignoredUsers.length > 0) {
        hideIgnoredQuotesAndMentionsInRoot(contentEl, matcher, domPostAuthors, []);
      }
      return;
    }
    hiddenCount += 1;
    li.style.display = 'none';
    li.classList.add(TI_CLASSES.HideElement, TI_CLASSES.HideNode);
    console.log(`[True Ignore] Скрыт ответ от "${name || '(ник не определён)'}" в списке ответивших`);
  });
  if (items.length > 0 && hiddenCount === items.length) {
    hideNode(preview);
  }
}

export function byClassFirst(root: Element, cls: string): Element | undefined {
  return typeof root.getElementsByClassName === 'function'
    ? root.getElementsByClassName(cls)[0]
    : root.querySelector('.' + cls) || undefined;
}

export function collapseItem(item: HTMLElement): void {
  item.style.height = '0';
  item.style.overflow = 'hidden';
  item.style.visibility = 'hidden';
  item.dataset.trueIgnoreCollapsed = '1';
}

export function isCollapsed(item: HTMLElement): boolean {
  return item.style.visibility === 'hidden' && item.dataset.trueIgnoreCollapsed === '1';
}

export function getRepliesTail(span: Element): string {
  const nodes = Array.from(span.childNodes);
  let lastAnchor = -1;
  nodes.forEach((node, index) => {
    if (node.nodeName === 'A') lastAnchor = index;
  });
  return nodes
    .slice(lastAnchor + 1)
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.nodeValue || '')
    .join('');
}

export function collectStreamContainers(): Element[] {
  const out: Element[] = [];
  document.querySelectorAll('.PostStream, .PostsUserPage-list').forEach((el) => out.push(el));
  return out;
}

export function computeItemShapeSig(div: Element): {
  shapeSig: string;
  ready: boolean;
  hiddenPost: Element | undefined;
} {
  const hiddenPost = byClassFirst(div, 'Post--hidden');
  const postEl = byClassFirst(div, 'Post');
  const headerEl = byClassFirst(div, 'Post-header');
  const bodyEl = byClassFirst(div, 'Post-body');
  const summary = byClassFirst(div, 'Post-mentionedBy-summary');
  const mentionedBy = summary ? undefined : byClassFirst(div, 'Post-mentionedBy');
  const replyCount = summary
    ? summary.children.length
    : mentionedBy
      ? mentionedBy.getElementsByTagName('a').length
      : 0;
  const ready = Boolean(hiddenPost || (postEl && headerEl && !byClassFirst(div, 'Post--loading')));
  return {
    shapeSig: `${hiddenPost ? 1 : 0}:${bodyEl ? bodyEl.children.length : -1}:${replyCount}`,
    ready,
    hiddenPost,
  };
}
