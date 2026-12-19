import type { ReactionCatalogItem } from './catalog';
import {
  extractPostDescriptor, isDoubleClickOnPostContent, matchesHotkey,
  resolveButtonPostDescriptor, shouldIncrementCounter,
  type PostDescriptor, type PostModelState, type QrSettings,
} from './coreLogic';
import {
  collectDescriptors, removeAllExtensionNodesFromRoot, removeButtonFromPost,
  renderPostActions, resolveHoveredPostItem, showPostToast, type PostStatusEntry,
} from './postRenderer';
import { callBridge, ensureInPageBridgeIfAppPresent } from './sandboxBridge';
import {
  applyResolvedProfilePosts,
  collectUnresolvedProfileRefs, findPostItemElementById,
} from './profilePosts';
import { SNOWMAN_REACTION_ID } from './snowmanLogic';

export interface QrControllerHost {
  getSettings: () => QrSettings;
  getReactionMap: () => Map<string, ReactionCatalogItem>;
  onCatalogFromPage: (reactions: ReactionCatalogItem[]) => void;
  onCounterIncrement: (reactionId: string) => Promise<void>;
  onSnowmanTrigger: () => Promise<void>;
  onOpenFavoritesSettings: () => void;
  isDestroyed: () => boolean;
  needsInitialFavorites: () => boolean;
}

export function createQrController(host: QrControllerHost) {
  const postStateMap = new Map<string, PostModelState>();
  const postStatusMap = new Map<string, PostStatusEntry>();
  const inFlightPosts = new Set<string>();
  let openFavPostId: string | null = null;
  let syncTimer = 0;
  let syncRetryTimer = 0;
  let syncRetryCount = 0;
  let syncInProgress = false;
  let syncPendingAfter = false;
  let appReadyOnce = false;
  let lastHoveredItemEl: HTMLElement | null = null;

  const getDeps = () => ({
    settings: host.getSettings(),
    reactionMap: host.getReactionMap(),
    inFlightPosts,
    postStatusMap,
    openFavPostId,
  });

  const setPostStatus = (postId: string, kind: string | null, text = '', ttlMs = 0) => {
    const prev = postStatusMap.get(postId);
    if (prev?.timer) clearTimeout(prev.timer);
    if (!kind) {
      postStatusMap.delete(postId);
      return;
    }
    const entry: PostStatusEntry = { kind, text, timer: null };
    if (ttlMs > 0) {
      entry.timer = window.setTimeout(() => {
        if (postStatusMap.get(postId) === entry) {
          postStatusMap.delete(postId);
          const itemEl = findPostItemElementById(postId);
          const desc = itemEl ? extractPostDescriptor(itemEl) : null;
          if (desc) renderPostActions(desc, postStateMap.get(postId), getDeps());
        }
      }, ttlMs);
    }
    postStatusMap.set(postId, entry);
  };

  const scheduleSync = () => {
    if (host.isDestroyed() || syncTimer) return;
    syncTimer = window.setTimeout(() => {
      syncTimer = 0;
      if (!host.isDestroyed()) void syncPostsNow();
    }, 55);
  };
  const scheduleSyncRetry = () => {
    if (host.isDestroyed() || syncRetryTimer || syncRetryCount >= 4) return;
    syncRetryCount += 1;
    syncRetryTimer = window.setTimeout(() => {
      syncRetryTimer = 0;
      if (!host.isDestroyed()) scheduleSync();
    }, 340);
  };

  const syncPostsNow = async () => {
    const s = host.getSettings();
    if (host.isDestroyed() || !s.enabled) { removeAllExtensionNodesFromRoot(document); return; }
    if (syncInProgress) { syncPendingAfter = true; return; }
    syncInProgress = true;
    try {
      ensureInPageBridgeIfAppPresent();
      const profileRefs = collectUnresolvedProfileRefs();
      const descriptors = collectDescriptors();
      if (lastHoveredItemEl && !lastHoveredItemEl.isConnected) lastHoveredItemEl = null;
      const currentIds = new Set(descriptors.map((desc) => desc.postId));
      for (const id of postStateMap.keys()) {
        if (!currentIds.has(id) && !inFlightPosts.has(id)) postStateMap.delete(id);
      }
      const keepEls = new Set<Element>();
      descriptors.forEach((d) => keepEls.add(d.itemEl));
      profileRefs.forEach((r) => keepEls.add(r.itemEl));
      document.querySelectorAll('.PostStream-item, .PostsUserPage-list > li').forEach((item) => {
        if (!keepEls.has(item)) removeButtonFromPost(item);
      });
      if (descriptors.length === 0 && profileRefs.length === 0 && !host.needsInitialFavorites()) {
        syncRetryCount = 0;
        return;
      }

      const res = await callBridge('get-context', {
        postIds: Array.from(currentIds),
        profileRefs: profileRefs.map(({ key, discussionId, postNumber, createdAt }) => ({ key, discussionId, postNumber, createdAt })),
      }, 4000);
      if (host.isDestroyed() || !host.getSettings().enabled) return;
      if (!res?.ok || !res.appReady) { scheduleSyncRetry(); return; }
      appReadyOnce = true;

      const hasCatalog = Array.isArray(res.reactions) && res.reactions.length > 0;
      if (hasCatalog) host.onCatalogFromPage(res.reactions as ReactionCatalogItem[]);
      applyResolvedProfilePosts(profileRefs, res.resolvedProfilePosts, descriptors);
      const posts = (res.posts || {}) as Record<string, PostModelState>;
      let hasTransientMiss = false;
      descriptors.forEach((desc) => {
        if (!desc.itemEl.isConnected) return;
        const state = posts[desc.postId];
        if (state?.exists && state.isComment) {
          postStateMap.set(desc.postId, state);
        } else {
          if (desc.itemEl.querySelector('.CommentPost')) hasTransientMiss = true;
          postStateMap.delete(desc.postId);
        }
        renderPostActions(desc, state, getDeps());
      });
      if (hasTransientMiss || (!hasCatalog && host.needsInitialFavorites())) scheduleSyncRetry();
      else syncRetryCount = 0;
    } catch {
      scheduleSyncRetry();
    } finally {
      syncInProgress = false;
      if (syncPendingAfter) { syncPendingAfter = false; scheduleSync(); }
    }
  };

  const triggerQuickReaction = async (descriptor: PostDescriptor, trigger: string, overrideReactionId?: string) => {
    const s = host.getSettings();
    if (!s.enabled || !descriptor?.postId) return;
    const postId = descriptor.postId;
    if (postStateMap.get(postId)?.isOwn || inFlightPosts.has(postId)) return;

    const targetReactionId = overrideReactionId != null ? String(overrideReactionId) : String(s.reactionId);
    inFlightPosts.add(postId);
    setPostStatus(postId, 'loading', 'Отправляется…');
    renderPostActions(descriptor, postStateMap.get(postId) || { exists: true, isComment: true, canReact: true, userReaction: null }, getDeps());

    try {
      const res = await callBridge('react', { postId, reactionId: targetReactionId, trigger }, 15000);
      if (host.isDestroyed()) return;
      if (!res?.ok) {
        setPostStatus(postId, 'error', 'Ошибка', 3000);
        showPostToast(descriptor, String(res?.error || 'Не удалось поставить реакцию.'), 'error');
        return;
      }
      const prevState = postStateMap.get(postId) || { exists: true, isComment: true, canReact: true, userReaction: null };
      postStateMap.set(postId, {
        exists: true,
        isComment: true,
        canReact: prevState.canReact,
        userReaction: (res.nextReactionId as string | null) ?? null,
      });
      if (shouldIncrementCounter(res as { ok?: boolean })) {
        const usedId = String(res.targetReactionId || targetReactionId);
        try { await host.onCounterIncrement(usedId); if (usedId === SNOWMAN_REACTION_ID) void host.onSnowmanTrigger(); } catch { /* post-react counter error ignored */ }
        if (host.isDestroyed()) return;
        setPostStatus(postId, 'success', 'Готово', 1800);
      } else if (res.action === 'already_set') {
        setPostStatus(postId, 'info', 'Уже стоит', 1800);
        showPostToast(descriptor, 'Реакция уже стоит на этом посте.', 'info');
      } else {
        setPostStatus(postId, 'success', 'Готово', 1800);
      }
    } catch (err) {
      if (host.isDestroyed()) return;
      setPostStatus(postId, 'error', 'Ошибка', 3000);
      showPostToast(descriptor, (err as Error)?.message || 'Ошибка при отправке реакции.', 'error');
    } finally {
      inFlightPosts.delete(postId);
      if (!host.isDestroyed()) {
        renderPostActions(descriptor, postStateMap.get(postId), getDeps());
        scheduleSync();
      }
    }
  };

  const triggerQuickReply = async (descriptor: PostDescriptor) => {
    const s = host.getSettings();
    if (!s.enabled || !s.showQuickReplyButton || !descriptor?.postId) return;
    const state = postStateMap.get(descriptor.postId);
    if (state && (state.isOwn || state.canReply === false)) return;
    try {
      const res = await callBridge('quick-reply', { postId: descriptor.postId, text: s.quickReplyText }, 6000);
      if (!host.isDestroyed() && !res?.ok) showPostToast(descriptor, String(res?.error || 'Не удалось вставить быстрый ответ.'), 'error');
    } catch (err) {
      if (!host.isDestroyed()) showPostToast(descriptor, (err as Error)?.message || 'Ошибка открытия формы ответа.', 'error');
    }
  };

  return {
    scheduleSync,
    isAppReadyOnce: () => appReadyOnce,
    closeFavMenu: () => { openFavPostId = null; },
    cleanupStatuses: () => {
      if (syncTimer) { clearTimeout(syncTimer); syncTimer = 0; }
      if (syncRetryTimer) { clearTimeout(syncRetryTimer); syncRetryTimer = 0; }
      postStatusMap.forEach((entry) => { if (entry.timer) clearTimeout(entry.timer); });
      postStatusMap.clear();
    },
    onPointerOver: (event: PointerEvent) => {
      // The post under the cursor is the target of the hotkey. Highlighting it is Forum+'s own
      // "Подсветка поста под курсором" setting, not this module's.
      lastHoveredItemEl = resolveHoveredPostItem(event.target);
    },
    clearHoveredPost: () => { lastHoveredItemEl = null; },
    onDocClick: (event: MouseEvent) => {
      const s = host.getSettings();
      if (!s.enabled) return;
      const rawNode = event.target as Node | null;
      const targetEl = (rawNode && rawNode.nodeType === 3 ? rawNode.parentElement : rawNode) as HTMLElement | null;
      if (targetEl?.closest('.exbo-qr-fav-settings')) {
        event.preventDefault();
        event.stopPropagation();
        openFavPostId = null;
        scheduleSync();
        host.onOpenFavoritesSettings();
        return;
      }
      const favOpt = targetEl?.closest<HTMLElement>('.exbo-qr-fav-option');
      if (favOpt) {
        event.preventDefault();
        event.stopPropagation();
        openFavPostId = null;
        const optDesc = resolveButtonPostDescriptor(favOpt);
        if (optDesc && favOpt.dataset.reactionId) void triggerQuickReaction(optDesc, 'button', favOpt.dataset.reactionId);
        else scheduleSync();
        return;
      }
      const favToggle = targetEl?.closest<HTMLElement>('.exbo-qr-fav-toggle');
      if (favToggle) {
        event.preventDefault();
        event.stopPropagation();
        const toggleDesc = resolveButtonPostDescriptor(favToggle);
        if (toggleDesc) { openFavPostId = openFavPostId === toggleDesc.postId ? null : toggleDesc.postId; scheduleSync(); }
        return;
      }
      if (openFavPostId !== null && !targetEl?.closest('.exbo-qr-group')) { openFavPostId = null; scheduleSync(); }
      const replyBtn = targetEl?.closest<HTMLElement>('.exbo-qr-reply-btn');
      if (replyBtn) {
        event.preventDefault();
        event.stopPropagation();
        const replyDesc = resolveButtonPostDescriptor(replyBtn);
        if (replyDesc) void triggerQuickReply(replyDesc);
        return;
      }
      const qrBtn = targetEl?.closest<HTMLElement>('.exbo-qr-btn');
      if (!qrBtn) return;
      event.preventDefault();
      event.stopPropagation();
      if (s.activationMode !== 'button' && s.activationMode !== 'both') return;
      const descriptor = resolveButtonPostDescriptor(qrBtn);
      if (descriptor) void triggerQuickReaction(descriptor, 'button');
    },
    onDocDblClick: (event: MouseEvent) => {
      const s = host.getSettings();
      if (!s.enabled || (s.activationMode !== 'dblclick' && s.activationMode !== 'both')) return;
      if (!isDoubleClickOnPostContent(event.target)) return;
      const descriptor = extractPostDescriptor(event.target);
      if (!descriptor) return;
      window.getSelection?.()?.removeAllRanges?.();
      void triggerQuickReaction(descriptor, 'dblclick');
    },
    onDocKeyDown: (event: KeyboardEvent) => {
      if (event.code === 'Escape' && openFavPostId !== null) {
        openFavPostId = null;
        scheduleSync();
      }
      const s = host.getSettings();
      if (!s.enabled || !s.hotkey || !matchesHotkey(event, s.hotkey)) return;
      if (!lastHoveredItemEl?.isConnected || !lastHoveredItemEl.matches(':hover')) return;
      const descriptor = extractPostDescriptor(lastHoveredItemEl);
      if (!descriptor) return;
      event.preventDefault();
      event.stopPropagation();
      void triggerQuickReaction(descriptor, 'hotkey');
    },
  };
}
