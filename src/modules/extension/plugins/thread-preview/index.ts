import { addChromeStorageChangeListener } from '../pluginSandbox';
import type { ForumPlusPlugin, PluginContext } from '../types';
import {
  fetchThreadPreview, getCachedReactionCatalog, invalidatePreviewCache, prepareReactionCatalog,
  togglePreviewPostReaction, updateCachedPreviewReaction,
} from './bridge';
import { createPreviewCardController } from './cardRenderer';
import { renderThreadPreviewPanel } from './panel';
import { extractThreadRefFromItem, resolvePreviewReactions } from './sanitize';
import { THREAD_PREVIEW_CSS } from './styles';
import { DEFAULT_PREVIEW_SETTINGS, normalizePreviewSettings, type ThreadPreviewData, type ThreadPreviewSettings } from './types';

const KEY_SETTINGS = 'settings';
let activeCleanup: (() => void) | null = null;

export const threadPreviewPlugin: ForumPlusPlugin = {
  id: 'thread-preview',
  name: 'Превью тем и реакции',
  author: 'tплюсТет',
  description: 'Предпросмотр первого поста темы при наведении или по кнопке, просмотр и отправка реакций не входя в тред.',
  version: '1.1.0',
  status: 'active',
  enabledByDefault: true,

  init(ctx: PluginContext) {
    if (activeCleanup) activeCleanup();

    let destroyed = false;
    let cleaned = false;
    // До чтения хранилища ещё неизвестно, разрешено ли открывать превью.
    let settings: ThreadPreviewSettings = { ...DEFAULT_PREVIEW_SETTINGS, enabled: false };
    let settingsRevision = 0;
    let hoverTimer = 0;
    let routeTimer = 0;
    let hoveredRow: HTMLElement | null = null;
    let openedBy: 'hover' | 'button' = 'hover';
    const disposables: Array<() => void> = [];

    const clearHoverTimer = () => { if (hoverTimer) { window.clearTimeout(hoverTimer); hoverTimer = 0; } };
    const clearRouteTimer = () => { if (routeTimer) { window.clearTimeout(routeTimer); routeTimer = 0; } };

    const runCleanup = () => {
      if (cleaned) return;
      cleaned = true;
      destroyed = true;
      while (disposables.length) {
        const fn = disposables.pop();
        try { fn?.(); } catch (err) { console.error('[Forum+ Isolated Plugin Error]', ctx.pluginId, err); }
      }
      if (activeCleanup === runCleanup) activeCleanup = null;
    };

    ctx.onCleanup(runCleanup);
    activeCleanup = runCleanup;
    disposables.push(() => {
      hoveredRow = null;
      clearHoverTimer();
      clearRouteTimer();
      document.querySelectorAll('.fp-tp-feed-btn').forEach((b) => b.remove());
    });

    const addListener = <T extends Event = Event>(
      target: EventTarget, type: string, listener: (ev: T) => void, options?: boolean | AddEventListenerOptions,
    ) => {
      const wrapped = listener as EventListener;
      target.addEventListener(type, wrapped, options);
      disposables.push(() => target.removeEventListener(type, wrapped, options));
    };

    const navigateToUrl = (url: string) => {
      if (!url) return;
      const keyMatch = url.match(/\/d\/(\d+)/);
      if (ctx.isSandbox() && keyMatch) {
        window.dispatchEvent(new CustomEvent('forumplus:open-thread', { detail: { key: keyMatch[1], url } }));
        return;
      }
      const safeUrl = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(url) : url.replace(/"/g, '\\"');
      const link = document.querySelector(`.DiscussionListItem a[href="${safeUrl}"], .exbo-row a[href="${safeUrl}"]`) as HTMLElement | null;
      if (link) link.click();
      else window.location.href = url;
    };

    let waitingForCatalog = false;
    const displaySettings = () => waitingForCatalog ? { ...settings, showReactions: false } : settings;
    const cardCtrl = createPreviewCardController({
      onNavigateUrl: navigateToUrl,
      onToggleReaction: async (data: ThreadPreviewData, reactionId: string) => {
        const prev = data.userReaction;
        const next = prev === reactionId ? null : reactionId;
        const optimisticCounts = { ...data.reactionCounts };
        if (prev) {
          const dec = (optimisticCounts[prev] || 1) - 1;
          if (dec <= 0) delete optimisticCounts[prev];
          else optimisticCounts[prev] = dec;
        }
        if (next) optimisticCounts[next] = (optimisticCounts[next] || 0) + 1;
        const optimistic = { ...data, reactionCounts: optimisticCounts, userReaction: next };
        updateCachedPreviewReaction(optimistic);
        cardCtrl.showData(optimistic, displaySettings());

        const res = await togglePreviewPostReaction(data.firstPostId, reactionId);
        invalidatePreviewCache(data.discussionId);
        const isCurrent = () => !destroyed && cardCtrl.getActiveDiscussionId() === data.discussionId;
        if (!isCurrent()) return;
        if (!res.ok && !res.uncertain) {
          cardCtrl.showData(data, displaySettings());
          cardCtrl.showError(res.error || 'Не удалось поставить реакцию.');
          return;
        }
        const fresh = await fetchThreadPreview(data.discussionId, data.title, data.url, true).catch(() => null);
        if (!isCurrent()) return;
        if (fresh) cardCtrl.showData(fresh, displaySettings());
        if (res.uncertain && (!fresh || resolvePreviewReactions(fresh, getCachedReactionCatalog()).userReaction !== next)) {
          if (!fresh) cardCtrl.showData(data, displaySettings());
          cardCtrl.showError(res.error || 'Не удалось подтвердить реакцию.');
        } else if (!fresh) {
          cardCtrl.showError('Реакция отправлена, но обновить превью не удалось.');
        }
      },
    });
    disposables.push(() => cardCtrl.destroy());

    // Загрузка каталога не задерживает сообщение. Показываем кнопки только в текущей карточке.
    const prepareReactions = () => {
      if (!settings.showReactions || waitingForCatalog) return;
      const pending = prepareReactionCatalog();
      if (!pending) return;
      waitingForCatalog = true;
      void pending.then(() => {
        waitingForCatalog = false;
        if (!destroyed && settings.showReactions) cardCtrl.updateSettings(settings);
      });
    };

    const openPreviewForItem = async (itemEl: HTMLElement) => {
      const ref = extractThreadRefFromItem(itemEl);
      if (!ref || destroyed) return;
      cardCtrl.showLoading(itemEl, ref.id, ref.title, ref.url);
      prepareReactions();
      const loadError = 'Не удалось загрузить первое сообщение. Откройте превью ещё раз.';
      try {
        const data = await fetchThreadPreview(ref.id, ref.title, ref.url);
        if (destroyed || cardCtrl.getActiveDiscussionId() !== ref.id) return;
        if (data) cardCtrl.showData(data, displaySettings());
        else cardCtrl.showError(loadError);
      } catch {
        if (!destroyed && cardCtrl.getActiveDiscussionId() === ref.id) {
          cardCtrl.showError(loadError);
        }
      }
    };

    const previewRowSelector = '.DiscussionListItem, .exbo-row, .fp-pinned-carousel-card';
    const injectButtons = (rows: Iterable<HTMLElement> = document.querySelectorAll(previewRowSelector)) => {
      if (destroyed || !settings.enabled) return;
      for (const item of rows) {
        if (!item.classList.contains('DiscussionListItem') && item.querySelector('.DiscussionListItem')) continue;
        if (item.querySelector('.fp-tp-feed-btn')) continue;
        if (!extractThreadRefFromItem(item, false)) continue;

        const contentRow = item.querySelector('.DiscussionListItem-content') || item;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fp-tp-feed-btn';
        const carouselCard = item.classList.contains('fp-pinned-carousel-card');
        btn.textContent = carouselCard ? '👁' : '👁 Превью';
        btn.setAttribute('aria-label', 'Превью темы');
        btn.title = 'Превью темы и реакции';
        btn.setAttribute('data-fpp-plugin-node', 'thread-preview');
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          clearHoverTimer();
          openedBy = 'button';
          void openPreviewForItem(item);
        });

        const anchor = contentRow.querySelector('.DiscussionListItem-count');
        if (anchor && anchor.parentElement === contentRow) contentRow.insertBefore(btn, anchor);
        else contentRow.appendChild(btn);
      }
    };

    const syncChangedRows = (mutations: MutationRecord[]) => {
      if (destroyed || !settings.enabled) return;
      // Общий наблюдатель может обрезать большую пачку мутаций.
      if (mutations.length >= 300) return injectButtons();
      const rows = new Set<HTMLElement>();
      for (const m of mutations) {
        if (!(m.target instanceof Element) || !m.target.isConnected) continue;
        const row = m.target.closest<HTMLElement>(previewRowSelector);
        if (row) rows.add(row);
        for (const node of m.addedNodes) {
          if (!(node instanceof HTMLElement) || !node.isConnected) continue;
          if (node.matches(previewRowSelector)) rows.add(node);
          else if (node.childElementCount) node.querySelectorAll<HTMLElement>(previewRowSelector).forEach((el) => rows.add(el));
        }
      }
      if (rows.size) injectButtons(rows);
    };

    const scheduleAutoHideIfNeeded = () => {
      if (openedBy === 'hover' && cardCtrl.isVisible() && !cardCtrl.isPinned()) {
        cardCtrl.scheduleHide(240);
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (destroyed || !settings.enabled || (settings.triggerMode === 'button' && !cardCtrl.isVisible())) return;
      const target = e.target as Node | null;
      if (!target) return;
      if (cardCtrl.containsNode(target)) {
        clearHoverTimer();
        cardCtrl.setHovered(true);
        cardCtrl.cancelHide();
        return;
      }
      cardCtrl.setHovered(false);

      const el = target as HTMLElement;
      const row = el.closest?.(previewRowSelector) as HTMLElement | null;
      if (row !== hoveredRow) {
        hoveredRow = row;
        clearHoverTimer();
      }
      if (!row) {
        scheduleAutoHideIfNeeded();
        return;
      }

      if (cardCtrl.isAnchor(row)) {
        cardCtrl.cancelHide();
        return;
      }
      if (settings.triggerMode !== 'hover' || cardCtrl.isPinned()) return;
      if (el.closest?.('button')) { clearHoverTimer(); return; }

      clearHoverTimer();
      const targetRow = row;
      hoverTimer = window.setTimeout(() => {
        hoverTimer = 0;
        if (destroyed || !targetRow.isConnected || hoveredRow !== targetRow || settings.triggerMode !== 'hover' || cardCtrl.isPinned()) return;
        openedBy = 'hover';
        void openPreviewForItem(targetRow);
      }, settings.hoverDelayMs);
    };

    const onDocMouseLeave = () => {
      hoveredRow = null;
      clearHoverTimer();
      cardCtrl.setHovered(false);
      scheduleAutoHideIfNeeded();
    };

    const onDocClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t || cardCtrl.containsNode(t) || t.closest('.fp-tp-feed-btn') || t.closest('#forumplus-media-lightbox')) return;
      cardCtrl.hide(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && cardCtrl.getActiveDiscussionId()) cardCtrl.hide(true);
    };

    const onRouteChange = () => {
      if (destroyed) return;
      hoveredRow = null;
      clearHoverTimer();
      clearRouteTimer();
      cardCtrl.hide(true);
      routeTimer = window.setTimeout(() => {
        routeTimer = 0;
        injectButtons();
      }, 80);
    };

    const applySyncedSettings = (nextRaw: unknown) => {
      settingsRevision++;
      const previous = settings;
      settings = normalizePreviewSettings(nextRaw);
      if (!settings.enabled) {
        clearHoverTimer();
        cardCtrl.hide(true);
        document.querySelectorAll('.fp-tp-feed-btn').forEach((b) => b.remove());
      } else {
        if (previous.showImages !== settings.showImages || previous.showReactions !== settings.showReactions) {
          if (!previous.showReactions && cardCtrl.isVisible()) prepareReactions();
          cardCtrl.updateSettings(displaySettings());
        }
        injectButtons();
      }
      ctx.refreshPanel();
    };

    const savePartial = async (partial: Partial<ThreadPreviewSettings>) => {
      // Применяем только выбранное поле к свежим настройкам в очереди наборов.
      const revision = settingsRevision;
      let next: ThreadPreviewSettings | undefined;
      const saved = await ctx.storage.updateSettings(current => {
        next = normalizePreviewSettings({ ...normalizePreviewSettings(current), ...partial });
        return next;
      });
      if (destroyed) return;
      if (!saved) {
        ctx.refreshPanel();
        ctx.notify('Не удалось сохранить настройки превью тем.');
      } else if (revision === settingsRevision && next) applySyncedSettings(next);
    };

    ctx.registerStyle(THREAD_PREVIEW_CSS);
    ctx.registerPanel({
      title: 'Модуль · Превью тем и реакции',
      subtitle: 'Автор идеи и концепта: tплюсТет · v1.1.0',
      render: (container) => renderThreadPreviewPanel(container, settings, savePartial),
    });

    addListener(document, 'mousemove', onMouseMove);
    addListener(document, 'mouseleave', onDocMouseLeave);
    addListener(document, 'click', onDocClick);
    addListener(document, 'keydown', onKeyDown);
    addListener(document, 'fpp-qr:route-change', onRouteChange);
    addListener(document, 'fpp-pinned-cards-change', () => injectButtons(document.querySelectorAll('.fp-pinned-carousel-card')));
    addListener(window, 'popstate', onRouteChange);
    disposables.push(ctx.observeDom(syncChangedRows));
    disposables.push(addChromeStorageChangeListener((changes, area) => {
      if (destroyed || area !== 'local') return;
      const fullKey = ctx.storage.prefix + KEY_SETTINGS;
      if (Object.prototype.hasOwnProperty.call(changes, fullKey)) {
        applySyncedSettings(changes[fullKey].newValue);
      }
    }));

    const loadSettings = async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const stored = await ctx.storage.getOrNull([KEY_SETTINGS]);
        if (destroyed || settingsRevision) return;
        if (stored) {
          applySyncedSettings(stored[KEY_SETTINGS]);
          return;
        }
      }
      ctx.notify('Не удалось загрузить настройки превью тем. Обновите страницу форума.');
    };
    void loadSettings();
  },

  destroy() {
    if (activeCleanup) { activeCleanup(); activeCleanup = null; }
  },
};
