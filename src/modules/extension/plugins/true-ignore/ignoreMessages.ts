import { OPTIONAL_ELEMENT_TIMEOUT, TI_CLASSES } from './constants';
import { DescribePost, GetExtensionUserNickname, GetMessageCreatorNickname } from './describe';
import { waitForElement } from './ignoreFeedAndNotif';
import {
  byClassFirst,
  collapseItem,
  collectStreamContainers,
  computeItemShapeSig,
  getRepliesTail,
  hideEmptyMentionedByContainer,
  hideIgnoredInPreview,
  hideIgnoredQuotesAndMentionsInRoot,
  hideNode,
  isCollapsed,
  isRefAnchorIgnored,
  type DomPostAuthorRef,
} from './ignoreQuotes';
import { buildIgnoredMatcher, getIgnoredMetaVersion, isPostAuthorIgnored } from './matcher';

const BATCH_POST_LIMIT = 24;
const domPostAuthors = new Map<string, DomPostAuthorRef>();
const ignoredDomPostIds = new Set<string>();
let domIgnoredEpoch = 0;

export function resetIgnoredPostCache(): void {
  domPostAuthors.clear();
  ignoredDomPostIds.clear();
  domIgnoredEpoch += 1;
}

export function hideIgnoredMessagesInStream(
  ignoredUsersOrGetter: string[] | (() => string[]),
  isCancelled: () => boolean,
  registerObserver: (obs: MutationObserver, timer: number) => () => void,
  registerDomCleanup: (fn: () => void, el?: Element) => void,
): { feed: Element | undefined; postIds: string[]; streamPostIds: string[]; hasMore: boolean } {
  const containers = collectStreamContainers();
  const primaryFeed =
    (typeof document.getElementsByClassName === 'function'
      ? document.getElementsByClassName('PostStream')[0]
      : document.querySelector('.PostStream')) || containers[0];
  if (containers.length === 0) return { feed: undefined, postIds: [], streamPostIds: [], hasMore: false };

  const getIgnoredUsers =
    typeof ignoredUsersOrGetter === 'function' ? ignoredUsersOrGetter : () => ignoredUsersOrGetter;
  const ignoredUsers = getIgnoredUsers();
  const ownNickname = GetExtensionUserNickname();
  const elemNodeType = typeof Node !== 'undefined' ? Node.ELEMENT_NODE : 1;
  const runSig = `${getIgnoredMetaVersion()}|${domIgnoredEpoch}|${ownNickname}|${ignoredUsers.join(' ')}`;

  const uncached: Array<{ div: HTMLElement; shapeSig: string; hiddenPost: Element | undefined }> = [];
  containers.forEach((container) => {
    container.childNodes.forEach((node) => {
      if (node.nodeType !== elemNodeType) return;
      const div = node as HTMLElement;
      if (isCollapsed(div) && div.dataset.trueIgnoreSig === runSig) return;
      const info = computeItemShapeSig(div);
      // Loading rows cannot acquire a signature yet. The feed observer retries when posts arrive.
      if (!info.ready || (div.dataset.trueIgnoreSig === runSig && div.dataset.trueIgnoreShape === info.shapeSig)) return;
      uncached.push({ div, ...info });
    });
  });

  if (ignoredUsers.length > 0) {
    const previews =
      typeof document.getElementsByClassName === 'function'
        ? document.getElementsByClassName('Post-mentionedBy-preview')
        : document.querySelectorAll('.Post-mentionedBy-preview');
    for (let i = 0; i < previews.length; i += 1) {
      hideIgnoredInPreview(previews[i], ignoredUsers, [], domPostAuthors);
    }
  }

  let hasMore = false;
  let batch = uncached;
  if (uncached.length > BATCH_POST_LIMIT) {
    const midY = (typeof window !== 'undefined' ? window.innerHeight : 800) * 0.5;
    batch = uncached
      .map((entry) => ({ entry, dist: Math.abs(entry.div.getBoundingClientRect().top - midY) }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, BATCH_POST_LIMIT)
      .map((item) => item.entry);
    hasMore = true;
  }

  const matcher = buildIgnoredMatcher(ignoredUsers);
  const elemsToHide: HTMLElement[] = [];
  const visibleRoots: HTMLElement[] = [];
  const postIds: string[] = [];
  const streamPostIds: string[] = [];

  for (const item of batch) {
    const { div, shapeSig, hiddenPost } = item;
    const postId = div.dataset?.id || div.dataset?.fpPostId || '';
    if (postId) { postIds.push(postId); streamPostIds.push(postId); }
    const creatorNick = GetMessageCreatorNickname(div);
    const creatorHref =
      div.querySelector<HTMLAnchorElement>('.PostUser-name a[href*="/u/"], .PostUser a[href*="/u/"]')?.getAttribute('href') || null;
    if (postId && (creatorNick || creatorHref)) domPostAuthors.set(postId, { name: creatorNick, href: creatorHref });
    const isOwn = ownNickname.length > 0 && ownNickname === creatorNick;
    const matchedAuthor = !isOwn && ignoredUsers.length > 0 && isPostAuthorIgnored(matcher, div, creatorNick, creatorHref);
    if ((hiddenPost || matchedAuthor) && !isCollapsed(div)) {
      elemsToHide.push(div);
      if (postId && !ignoredDomPostIds.has(postId)) {
        ignoredDomPostIds.add(postId);
        domIgnoredEpoch += 1;
        hasMore = true;
      }
    } else if (!isCollapsed(div) && !hiddenPost && !matchedAuthor) {
      visibleRoots.push(div);
    }
    div.dataset.trueIgnoreSig = runSig;
    div.dataset.trueIgnoreShape = shapeSig;
  }

  const pendingSummaryTrims: Array<{
    summary: HTMLElement;
    tail: string;
    ignoredAnchors: HTMLAnchorElement[];
    needFont: boolean;
    fontSize: string;
  }> = [];

  if (ignoredUsers.length > 0) {
    visibleRoots.forEach((div) => {
      const bodyRoot = byClassFirst(div, 'Post-body');
      if (bodyRoot) hideIgnoredQuotesAndMentionsInRoot(bodyRoot, matcher, domPostAuthors, postIds);

      const summary = byClassFirst(div, 'Post-mentionedBy-summary') as HTMLElement | undefined;
      if (summary) {
        const anchors: HTMLAnchorElement[] = [];
        const ignoredAnchors: HTMLAnchorElement[] = [];
        summary.childNodes.forEach((child) => {
          if (child.nodeName !== 'A') return;
          const anchor = child as HTMLAnchorElement;
          const aid = anchor.getAttribute('data-id');
          if (aid) postIds.push(aid);
          anchors.push(anchor);
          if (isRefAnchorIgnored(anchor, matcher, domPostAuthors)) ignoredAnchors.push(anchor);
        });
        if (ignoredAnchors.length > 0) {
          if (ignoredAnchors.length === anchors.length) {
            if (summary.style.display !== 'none' || !summary.classList.contains(TI_CLASSES.HideElement)) {
              summary.style.display = 'none';
              summary.classList.add(TI_CLASSES.HideElement, TI_CLASSES.HideNode);
              hideEmptyMentionedByContainer(summary.closest('.Post-mentionedBy'));
            }
            return;
          }
          const alreadyTrimmed = summary.classList.contains(TI_CLASSES.TrimmedReplies);
          const needFont = !alreadyTrimmed || !summary.style.getPropertyValue('--trueIgnore-fontSize');
          pendingSummaryTrims.push({ summary, tail: getRepliesTail(summary), ignoredAnchors, needFont, fontSize: '' });
        }
        if (!summary.classList.contains(TI_CLASSES.HasEvent)) {
          summary.classList.add(TI_CLASSES.HasEvent);
          let cancelPendingWait: (() => void) | null = null;
          const openPreview = () => {
            cancelPendingWait?.();
            cancelPendingWait = null;
            const latestIgnored = getIgnoredUsers();
            if (latestIgnored.length === 0 || !summary.isConnected) return;
            let localCleanup: (() => void) | null = null;
            cancelPendingWait = () => { localCleanup?.(); localCleanup = null; };
            waitForElement(
              () => {
                const preview = div.querySelector('.Post-mentionedBy-preview');
                return preview && preview.children.length > 0 ? preview : null;
              },
              (preview) => {
                localCleanup = null;
                cancelPendingWait = null;
                const activeIgnored = getIgnoredUsers();
                if (activeIgnored.length === 0) return;
                const activeMatcher = buildIgnoredMatcher(activeIgnored);
                const knownNumbers: string[] = [];
                summary.querySelectorAll('a').forEach((anchor) => {
                  const num = anchor.getAttribute('data-number') || '';
                  if (num && isRefAnchorIgnored(anchor, activeMatcher, domPostAuthors)) knownNumbers.push(num);
                });
                hideIgnoredInPreview(preview, activeIgnored, knownNumbers, domPostAuthors);
              },
              OPTIONAL_ELEMENT_TIMEOUT,
              () => isCancelled() || !summary.isConnected,
              (obs, timer) => { const fn = registerObserver(obs, timer); localCleanup = fn; return fn; }
            );
          };
          summary.addEventListener('mouseover', openPreview);
          summary.addEventListener('click', openPreview);
          registerDomCleanup(() => {
            cancelPendingWait?.();
            cancelPendingWait = null;
            summary.removeEventListener('mouseover', openPreview);
            summary.removeEventListener('click', openPreview);
            summary.classList.remove(TI_CLASSES.HasEvent);
          }, summary);
        }
        return;
      }

      const mentionedBy = byClassFirst(div, 'Post-mentionedBy');
      if (mentionedBy) {
        const anchors = Array.from(mentionedBy.querySelectorAll('a.PostMention, a[href*="/u/"]'));
        let ignoredCount = 0;
        anchors.forEach((anchor) => {
          const aid = anchor.getAttribute('data-id');
          if (aid) postIds.push(aid);
          if (isRefAnchorIgnored(anchor, matcher, domPostAuthors)) {
            hideNode(anchor);
            ignoredCount += 1;
          }
        });
        if (anchors.length > 0 && ignoredCount === anchors.length) hideEmptyMentionedByContainer(mentionedBy);
      }
    });
  }

  for (const item of pendingSummaryTrims) {
    if (item.needFont) item.fontSize = getComputedStyle(item.summary).fontSize;
  }
  for (const { summary, tail, ignoredAnchors, needFont, fontSize } of pendingSummaryTrims) {
    if (needFont && fontSize) summary.style.setProperty('--trueIgnore-fontSize', fontSize);
    if (summary.dataset.trueIgnoreTail !== tail) summary.dataset.trueIgnoreTail = tail;
    ignoredAnchors.forEach((anchor) => {
      if (!anchor.classList.contains(TI_CLASSES.HiddenUser)) anchor.classList.add(TI_CLASSES.HiddenUser);
    });
    if (!summary.classList.contains(TI_CLASSES.TrimmedReplies)) summary.classList.add(TI_CLASSES.TrimmedReplies);
  }
  elemsToHide.forEach((elem) => {
    console.log(`[True Ignore] Скрыто сообщение: ${DescribePost(elem)}`);
    collapseItem(elem);
    elem.classList.add(TI_CLASSES.HideElement);
  });

  return { feed: primaryFeed, postIds, streamPostIds, hasMore };
}

export function restoreAllHiddenDom(): void {
  resetIgnoredPostCache();
  document.querySelectorAll<HTMLElement>('[data-true-ignore-sig], [data-true-ignore-disc-sig]').forEach((el) => {
    delete el.dataset.trueIgnoreSig;
    delete el.dataset.trueIgnoreShape;
    delete el.dataset.trueIgnoreDiscSig;
  });
  document.querySelectorAll<HTMLElement>(`.${TI_CLASSES.HideElement}`).forEach((el) => {
    el.classList.remove(TI_CLASSES.HideElement);
    el.style.display = '';
  });
  document.querySelectorAll<HTMLElement>(`.${TI_CLASSES.HideNode}`).forEach((el) => el.classList.remove(TI_CLASSES.HideNode));
  document.querySelectorAll<HTMLElement>('[data-true-ignore-collapsed]').forEach((el) => {
    delete el.dataset.trueIgnoreCollapsed;
    el.style.height = '';
    el.style.overflow = '';
    el.style.visibility = '';
  });
  document.querySelectorAll<HTMLElement>(`.${TI_CLASSES.TrimmedReplies}`).forEach((el) => {
    el.classList.remove(TI_CLASSES.TrimmedReplies);
    el.style.removeProperty('--trueIgnore-fontSize');
    delete el.dataset.trueIgnoreTail;
  });
  document.querySelectorAll<HTMLElement>(`.${TI_CLASSES.HiddenUser}`).forEach((el) => el.classList.remove(TI_CLASSES.HiddenUser));
}
