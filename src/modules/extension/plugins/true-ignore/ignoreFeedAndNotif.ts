import { OPTIONAL_ELEMENT_TIMEOUT, TI_CLASSES } from './constants';
import { DescribeDiscussion, FirstText, GetDiscussionAuthor } from './describe';
import { buildIgnoredMatcher, getIgnoredMetaVersion, isDiscussionAuthorIgnored, matchesNameOrHref } from './matcher';
import { getRawTargetText } from '../zone-anonymizer/domRenderer';

export function waitForElement<T extends Element>(
  find: () => T | null | undefined,
  onFound: (element: T) => void,
  timeoutMs: number,
  isCancelled: () => boolean,
  registerObserver: (obs: MutationObserver, timer: number) => () => void,
): void {
  if (isCancelled()) return;
  const ready = find();
  if (ready) { onFound(ready); return; }

  let done = false;
  let timer = 0;
  let unregister = () => {};

  const observer = new MutationObserver(() => {
    if (done || isCancelled()) {
      done = true;
      unregister();
      return;
    }
    const element = find();
    if (!element) return;
    done = true;
    unregister();
    onFound(element);
  });

  timer = window.setTimeout(() => {
    done = true;
    unregister();
  }, timeoutMs);

  unregister = registerObserver(observer, timer);
  observer.observe(document.documentElement, { childList: true, subtree: true });
}

export function makeCoalescingRunner(run: () => boolean | void | Promise<boolean | void>): () => void {
  let running = false;
  let pending = false;
  let scheduledFrame = 0;
  const scheduleNext = (cb: () => void) => {
    if (scheduledFrame) return;
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      scheduledFrame = window.requestAnimationFrame(() => { scheduledFrame = 0; cb(); });
    } else {
      scheduledFrame = window.setTimeout(() => { scheduledFrame = 0; cb(); }, 16);
    }
  };

  const start = (): void => {
    if (running) { pending = true; return; }
    running = true;
    Promise.resolve(run())
      .then((hasMore) => { if (hasMore === true) pending = true; })
      .finally(() => {
        running = false;
        if (pending) {
          pending = false;
          scheduleNext(start);
        }
      });
  };

  return start;
}

export function hideIgnoredDiscussions(ignoredUsers: string[]): {
  feed: Element | undefined;
  discussionIds: string[];
} {
  const currentFeed = typeof document.getElementsByClassName === 'function'
    ? document.getElementsByClassName('DiscussionList-discussions')[0]
    : document.querySelector('.DiscussionList-discussions');
  if (!currentFeed) return { feed: undefined, discussionIds: [] };

  const matcher = buildIgnoredMatcher(ignoredUsers);
  const elemsToHide: HTMLLIElement[] = [];
  const discussionIds: string[] = [];
  const elemNodeType = typeof Node !== 'undefined' ? Node.ELEMENT_NODE : 1;
  const baseSig = `${getIgnoredMetaVersion()}|${ignoredUsers.join(' ')}`;
  const byClassFirst2 = (root: Element, cls: string) =>
    typeof root.getElementsByClassName === 'function'
      ? root.getElementsByClassName(cls)[0]
      : root.querySelector('.' + cls);

  currentFeed.childNodes.forEach((li) => {
    if (li.nodeType !== elemNodeType) return;
    const item = li as HTMLLIElement;
    const terminalPost = byClassFirst2(item, 'item-terminalPost') as HTMLElement | undefined;
    const terminalHref = terminalPost?.querySelector<HTMLAnchorElement>('a[href*="/u/"]')?.getAttribute('href') || '';
    const itemSig = `${baseSig}|${terminalHref}`;
    if (item.dataset.trueIgnoreDiscSig === itemSig) return;
    if (item.dataset?.id) discussionIds.push(item.dataset.id);
    const authorEl = byClassFirst2(item, 'DiscussionListItem-author');
    const authorHref = authorEl?.getAttribute('href') || null;
    if (byClassFirst2(item, 'item-user-discussion-ignored') || (ignoredUsers.length > 0 && isDiscussionAuthorIgnored(matcher, item, GetDiscussionAuthor(item), authorHref))) {
      if (item.style.display !== 'none') elemsToHide.push(item);
      item.dataset.trueIgnoreDiscSig = itemSig;
      return;
    }
    if (ignoredUsers.length > 0 && terminalPost) {
      const terminalPostUsername = byClassFirst2(terminalPost, 'username') as HTMLElement | undefined;
      const name = getRawTargetText(terminalPostUsername || null).replace(/\s+/g, ' ').trim();
      if (matchesNameOrHref(matcher, name, terminalHref || null) && terminalPost.style.display !== 'none') {
        terminalPost.style.display = 'none';
        terminalPost.classList.add(TI_CLASSES.HideElement);
        console.log(`[True Ignore] Скрыт последний ответ от "${name || terminalHref}" в дискуссии: ${DescribeDiscussion(item)}`);
      }
    }
    item.dataset.trueIgnoreDiscSig = itemSig;
  });

  if (elemsToHide.length > 0) {
    elemsToHide.forEach((elem) => {
      console.log(`[True Ignore] Скрыта дискуссия: ${DescribeDiscussion(elem)}`);
      elem.style.display = 'none';
      elem.classList.add(TI_CLASSES.HideElement);
    });
  }

  return { feed: currentFeed, discussionIds };
}

export function filterNotificationList(
  content: Element,
  ignoredUsers: string[],
  ignoredReactionKeys: string[],
): void {
  const matcher = buildIgnoredMatcher(ignoredUsers);
  const reactions = new Set(ignoredReactionKeys);
  for (const group of content.querySelectorAll('.NotificationGroup')) {
    const badges = group.querySelector('.NotificationGroup-badges');
    const mutedPrivateGroup = Boolean(
      ignoredUsers.length > 0 &&
        badges?.querySelector('.item-private') &&
        badges.querySelector('.item-user-discussion-ignored')
    );
    const rows = group.querySelectorAll('.NotificationGroup-content > li');
    let hiddenRows = 0;
    for (const row of rows) {
      const reaction = row.querySelector('.Notification--postReacted[data-fp-notification-reaction]');
      const reactionKey = reaction?.getAttribute('data-fp-notification-reaction') || '';
      const username = FirstText(row, ['.username']);
      const href = row.querySelector<HTMLAnchorElement>('a[href*="/u/"]')?.getAttribute('href');
      const hiddenByReaction = Boolean(reactionKey && reactions.has(reactionKey));
      const hidden = hiddenByReaction || matchesNameOrHref(matcher, username, href);
      if (hidden) {
        hiddenRows++;
        if (!row.classList.contains(TI_CLASSES.HiddenNotification) && !mutedPrivateGroup) {
          const reason = hiddenByReaction ? 'реакция ' + reactionKey : 'от ' + (username || href);
          console.log('[True Ignore] Скрыто уведомление · ' + reason);
        }
      }
      row.classList.toggle(TI_CLASSES.HiddenNotification, hidden);
    }
    if (mutedPrivateGroup && !group.classList.contains(TI_CLASSES.HiddenNotification)) {
      console.log('[True Ignore] Скрыто уведомление о переписке · ' + FirstText(group, ['.username']));
    }
    group.classList.toggle(
      TI_CLASSES.HiddenNotification,
      mutedPrivateGroup || (rows.length > 0 && hiddenRows === rows.length)
    );
  }
}

export { OPTIONAL_ELEMENT_TIMEOUT };
