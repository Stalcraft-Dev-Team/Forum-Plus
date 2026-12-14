import { TI_CLASSES, type TrueIgnoreSettings } from './constants';
import { filterNotificationList, hideIgnoredDiscussions, makeCoalescingRunner } from './ignoreFeedAndNotif';
import { hideIgnoredMessagesInStream, resetIgnoredPostCache, restoreAllHiddenDom } from './ignoreMessages';
import { clearProfileBlurDom, getProfileRouteSlug, syncIgnoredProfileBlur } from './ignoreProfile';
import { hideIgnoredInPreview } from './ignoreQuotes';
import { buildIgnoredMatcher, collectUnresolvedIdsFromDom, requestIgnoredMetaFromBridge, resetIgnoredRouteCache } from './matcher';

export interface IgnoreEngineDeps {
  getSettings: () => TrueIgnoreSettings;
  getIgnoredUsers: () => string[];
  showToast: (msg: string) => void;
}
export interface IgnoreEngineController {
  refresh: () => void;
  tick: (mutations?: MutationRecord[]) => void;
  destroy: () => void;
}
interface DomCleanupEntry { el?: Element; fn: () => void; }

function getRouteKey(): string {
  const path = location.pathname;
  if (path.startsWith('/d/')) return `/d/${path.split('/')[2] || ''}`;
  if (path.startsWith('/u/')) return `/u/${path.split('/')[2] || ''}`;
  return path;
}
function isDiscussionListRoute(route: string): boolean {
  if (route === '/' || route === '/following' || route.startsWith('/t/')) return true;
  return route.startsWith('/u/') && Boolean(document.querySelector('.DiscussionList-discussions'));
}
export function isUserAuthenticated(): boolean {
  const headerSec = document.querySelector('.Header-secondary');
  return Boolean(headerSec && headerSec.querySelector('.item-notifications, .SessionDropdown, .item-session'));
}
function hasMessageStreamInDom(): boolean {
  return Boolean(document.querySelector('.PostStream, .PostsUserPage-list'));
}

export function createIgnoreEngine(deps: IgnoreEngineDeps): IgnoreEngineController {
  let destroyed = false;
  let lastRoute = '';
  let feedObserver: MutationObserver | undefined;
  let observedFeed: Element | undefined;
  let modalObserver: MutationObserver | undefined;
  let observedModalManager: Element | undefined;
  let notificationObserver: MutationObserver | undefined;
  let observedNotificationLists: Element[] = [];
  const pendingWaitCleanups = new Set<() => void>();
  const domCleanups: DomCleanupEntry[] = [];

  const pruneDetachedCleanups = () => {
    for (let i = domCleanups.length - 1; i >= 0; i -= 1) {
      const entry = domCleanups[i];
      if (entry.el && !entry.el.isConnected) {
        domCleanups.splice(i, 1);
        try { entry.fn(); } catch { /* ignore */ }
      }
    }
  };
  const registerDomCleanup = (fn: () => void, el?: Element) => {
    pruneDetachedCleanups();
    domCleanups.push({ el, fn });
  };
  const registerWaitObserver = (obs: MutationObserver, timer: number): (() => void) => {
    const fn = () => { obs.disconnect(); window.clearTimeout(timer); pendingWaitCleanups.delete(fn); };
    pendingWaitCleanups.add(fn);
    return fn;
  };
  const clearNotificationFilters = () => {
    notificationObserver?.disconnect();
    notificationObserver = undefined;
    observedNotificationLists = [];
    document.querySelectorAll(`.${TI_CLASSES.HiddenNotification}`).forEach((el) => {
      el.classList.remove(TI_CLASSES.HiddenNotification);
    });
  };
  const syncNotificationLists = (force = false) => {
    if (destroyed) return;
    const settings = deps.getSettings();
    const users = settings.hideNotifications ? deps.getIgnoredUsers() : [];
    const reactions = settings.ignoredReactionNotifications;
    if ((!users.length && !reactions.length) || !isUserAuthenticated()) {
      if (notificationObserver) clearNotificationFilters();
      return;
    }
    const lists = Array.from(document.querySelectorAll('.NotificationList-content'));
    const sameLists =
      lists.length === observedNotificationLists.length &&
      lists.every((list, index) => list === observedNotificationLists[index]);
    if (sameLists && !force) return;
    if (!sameLists) {
      notificationObserver?.disconnect();
      observedNotificationLists = lists;
      notificationObserver = lists.length > 0 ? new MutationObserver(() => syncNotificationLists(true)) : undefined;
      for (const list of lists) {
        notificationObserver?.observe(list, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['data-fp-notification-reaction'],
        });
      }
    }
    for (const list of lists) filterNotificationList(list, users, reactions);
  };
  const resetFeedObserver = () => {
    feedObserver?.disconnect();
    feedObserver = undefined;
    observedFeed = undefined;
  };
  const shouldHandleFeedMutations = (mutations: MutationRecord[]) => {
    for (const m of mutations) {
      if (m.type === 'attributes') {
        const el = m.target as Element | null;
        if (!el || el.nodeType !== 1) continue;
        if (el.classList.contains('Post--hidden') || el.classList.contains('item-user-discussion-ignored')) return true;
        if (el.matches('.PostStream-item, .DiscussionListItem, .CommentPost, .Post')) return true;
        continue;
      }
      for (const n of Array.from(m.addedNodes)) {
        if (n.nodeType !== 1) continue;
        const el = n as Element;
        if (
          el.getAttribute('data-fpp-plugin-node') ||
          el.classList.contains('ReplyPlaceholder') ||
          el.classList.contains('fp-post-header-actions') ||
          el.classList.contains('fp-author-meta-slot')
        ) {
          continue;
        }
        return true;
      }
    }
    return false;
  };
  const syncFeedObserver = (feed: Element | undefined, onMutate: () => void) => {
    if (!feed || !feed.isConnected || observedFeed === feed) return;
    resetFeedObserver();
    observedFeed = feed;
    feedObserver = new MutationObserver((mutations) => {
      if (shouldHandleFeedMutations(mutations)) onMutate();
    });
    feedObserver.observe(feed, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  };
  const stopSection = () => {
    resetFeedObserver();
    modalObserver?.disconnect();
    modalObserver = undefined;
    observedModalManager = undefined;
    pendingWaitCleanups.forEach((fn) => fn());
    pendingWaitCleanups.clear();
  };

  const runDiscussions = makeCoalescingRunner(() => {
    if (destroyed || !deps.getSettings().hideDiscussions) return;
    if (observedFeed && !observedFeed.isConnected) resetFeedObserver();
    const { feed, discussionIds } = hideIgnoredDiscussions(deps.getIgnoredUsers());
    syncFeedObserver(feed, () => runDiscussions());
    feedObserver?.takeRecords();
    const matcher = buildIgnoredMatcher(deps.getIgnoredUsers());
    if (matcher.ids.size > 0 && discussionIds.length > 0) {
      requestIgnoredMetaFromBridge(collectUnresolvedIdsFromDom(matcher, discussionIds, []), () => {
        if (!destroyed) runDiscussions();
      });
    }
  });
  const runMessages = makeCoalescingRunner(() => {
    if (destroyed || !deps.getSettings().hideMessages) return false;
    if (observedFeed && !observedFeed.isConnected) resetFeedObserver();
    const { feed, postIds, streamPostIds, hasMore } = hideIgnoredMessagesInStream(
      deps.getIgnoredUsers,
      () => destroyed,
      registerWaitObserver,
      registerDomCleanup,
    );
    syncFeedObserver(feed, () => runMessages());
    feedObserver?.takeRecords();
    const matcher = buildIgnoredMatcher(deps.getIgnoredUsers());
    if (matcher.ids.size > 0 && postIds.length > 0) {
      requestIgnoredMetaFromBridge(collectUnresolvedIdsFromDom(matcher, [], postIds, undefined, streamPostIds), () => {
        if (!destroyed) runMessages();
      });
    }
    return hasMore;
  });
  const runProfileBlur = makeCoalescingRunner(() => {
    if (destroyed) return;
    const list = deps.getIgnoredUsers();
    const { blurIgnoredProfiles, stripIgnoredProfiles } = deps.getSettings();
    const { profileSlug } = syncIgnoredProfileBlur(
      list,
      { blurEnabled: blurIgnoredProfiles, stripEnabled: stripIgnoredProfiles },
      () => { if (!destroyed) runProfileBlur(); },
    );
    if ((blurIgnoredProfiles || stripIgnoredProfiles) && profileSlug) {
      const matcher = buildIgnoredMatcher(list);
      if (matcher.ids.size > 0) {
        requestIgnoredMetaFromBridge(collectUnresolvedIdsFromDom(matcher, [], [], profileSlug), () => {
          if (!destroyed) runProfileBlur();
        });
      }
    }
  });
  const ensureRepliesModalObserver = () => {
    if (destroyed || !deps.getSettings().hideMessages || deps.getIgnoredUsers().length === 0) return;
    const manager = document.querySelector('.ModalManager');
    if (!manager || !manager.isConnected) {
      if (observedModalManager) { modalObserver?.disconnect(); modalObserver = undefined; observedModalManager = undefined; }
      return;
    }
    const clean = () => {
      if (!destroyed) manager.querySelectorAll('.Post-mentionedBy-preview').forEach((l) => hideIgnoredInPreview(l, deps.getIgnoredUsers(), []));
    };
    if (observedModalManager !== manager) {
      modalObserver?.disconnect();
      observedModalManager = manager;
      modalObserver = new MutationObserver(clean);
      modalObserver.observe(manager, { childList: true, subtree: true });
    }
    clean();
  };
  const classifyMutations = (mutations: MutationRecord[]) => {
    let profile = false;
    let modal = false;
    let externalFeed = false;
    for (const m of mutations) {
      if (observedFeed && observedFeed.isConnected && observedFeed.contains(m.target)) continue;
      for (const n of Array.from(m.addedNodes)) {
        if (n.nodeType !== 1) continue;
        const el = n as Element;
        if (el.matches?.('.UserPage, .UserCard, .UserCard--popover') || el.querySelector?.('.UserPage, .UserCard--popover')) profile = true;
        if (el.matches?.('.ModalManager, .Post-mentionedBy-preview') || el.querySelector?.('.Post-mentionedBy-preview')) modal = true;
        if (el.matches?.('.PostStream, .PostsUserPage-list, .DiscussionList-discussions') || el.querySelector?.('.PostStream, .PostsUserPage-list, .DiscussionList-discussions')) externalFeed = true;
      }
      if (profile && modal && externalFeed) break;
    }
    return { profile, modal, externalFeed };
  };
  const applyForRoute = (force = false) => {
    if (destroyed) return;
    const route = getRouteKey();
    if (!force && route === lastRoute) return;
    if (lastRoute && route !== lastRoute) {
      resetIgnoredPostCache();
      resetIgnoredRouteCache(deps.getIgnoredUsers());
    }
    lastRoute = route;
    stopSection();
    pruneDetachedCleanups();
    syncNotificationLists(force);
    if (route === '/ignoredUsers') return;
    if (route.startsWith('/u/') || document.querySelector('.UserPage, .UserCard--popover')) runProfileBlur();
    if (isDiscussionListRoute(route) && deps.getSettings().hideDiscussions) runDiscussions();
    if ((route.startsWith('/d/') || hasMessageStreamInDom()) && deps.getSettings().hideMessages) {
      ensureRepliesModalObserver();
      runMessages();
    }
  };

  return {
    refresh() { restoreAllHiddenDom(); clearProfileBlurDom(); applyForRoute(true); },
    tick(mutations) {
      if (destroyed) return;
      pruneDetachedCleanups();
      const route = getRouteKey();
      if (route !== lastRoute) { applyForRoute(false); return; }
      syncNotificationLists();
      const scope = mutations ? classifyMutations(mutations) : { profile: true, modal: true, externalFeed: true };
      const feedMissing = !observedFeed || !observedFeed.isConnected;
      if (scope.profile && (route.startsWith('/u/') || getProfileRouteSlug() || document.querySelector('.UserPage, .UserCard--popover'))) runProfileBlur();
      if ((feedMissing || scope.externalFeed) && isDiscussionListRoute(route) && deps.getSettings().hideDiscussions) runDiscussions();
      if ((route.startsWith('/d/') || hasMessageStreamInDom()) && deps.getSettings().hideMessages) {
        if (scope.modal) ensureRepliesModalObserver();
        if (feedMissing || scope.externalFeed) runMessages();
      }
    },
    destroy() {
      destroyed = true;
      stopSection();
      resetIgnoredRouteCache();
      clearNotificationFilters();
      while (domCleanups.length > 0) {
        try { domCleanups.pop()?.fn(); } catch { /* ignore */ }
      }
      restoreAllHiddenDom();
      clearProfileBlurDom();
    },
  };
}
