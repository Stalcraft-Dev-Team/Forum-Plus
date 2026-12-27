import { addChromeStorageChangeListener } from '../pluginSandbox';
import type { ForumPlusPlugin, PluginContext } from '../types';
import { DEFAULT_REACTIONS, type ReactionCatalogItem } from './catalog';
import { createQrController } from './controller';
import {
  DEFAULT_SETTINGS,
  EXTENSION_VERSION,
  getLocalDateKey,
  normalizeDailyCounter,
  normalizeSettings,
  type DailyCounter,
  type QrSettings,
} from './coreLogic';
import { stopSnowmanFireworks } from './fireworks';
import { createQrPanelRenderer } from './panel';
import { QUICK_REACTION_CSS } from './postCss';
import { removeAllExtensionNodesFromRoot } from './postRenderer';
import {
  applyQrStorageChanges,
  attachQrScrollSafetyNet,
  hasSavedQrFavorites,
  initializeRandomQrFavorites,
  persistQrCounterIncrement,
  persistQrSnowmanTrigger,
  shouldSyncQrFromMutations,
  syncQrStateOnSettingsChange,
} from './domSyncWatchers';
import { ROUTE_EVENT } from './sandboxBridge';
import { sanitizeReactionStats } from './snowmanLogic';

const KEY_SETTINGS = 'settings';
const KEY_COUNTER = 'counter';
const KEY_DAILY = 'dailyCounter';
const KEY_STATS = 'reactionStats';
const KEY_CATALOG = 'catalog';
const KEY_MISSES = 'snowmanMisses';
const KEY_LAST_SEEN = 'lastSeenVersion';

let runtimeCleanup: (() => void) | null = null;

export const quickReactionPlugin: ForumPlusPlugin = {
  id: 'exbo-quick-reaction',
  name: 'Quick Reaction',
  author: 'artimnstr',
  description: 'Быстрые реакции, избранное, быстрый ответ, хоткей и счётчик',
  version: EXTENSION_VERSION,
  status: 'active',
  enabledByDefault: true,

  init(ctx: PluginContext) {
    if (runtimeCleanup) runtimeCleanup();

    let destroyed = false;
    let cleaned = false;
    // Не реагируем на клики и клавиши до чтения личных настроек, в том числе при снятии паузы.
    let settings: QrSettings = { ...DEFAULT_SETTINGS, enabled: false };
    let reactions: ReactionCatalogItem[] = DEFAULT_REACTIONS.slice();
    let reactionMap = new Map<string, ReactionCatalogItem>();
    let counter = 0;
    let dailyCounter: DailyCounter = normalizeDailyCounter(null);
    let reactionStats: Record<string, number> = {};
    let snowmanMisses = 0;
    let catalogSynced = false;
    let settingsLoaded = false;
    let favoritesInitialized = false;
    let favoritesPending = false;
    let counterWriteQueue: Promise<void> = Promise.resolve();
    const bootTimers = new Set<number>();
    const disposables: Array<() => void> = [];
    const enqueueCounterOp = (task: () => Promise<void>) => {
      const next = counterWriteQueue.catch(() => undefined).then(task);
      counterWriteQueue = next;
      return next;
    };

    const runCleanup = () => {
      if (cleaned) return;
      cleaned = true;
      destroyed = true;
      while (disposables.length) {
        try { disposables.pop()?.(); } catch (err) { console.error('[Forum+ Isolated Plugin Error]', ctx.pluginId, err); }
      }
      if (runtimeCleanup === runCleanup) runtimeCleanup = null;
    };

    ctx.onCleanup(runCleanup);
    runtimeCleanup = runCleanup;

    disposables.push(() => {
      bootTimers.forEach((t) => window.clearTimeout(t));
      bootTimers.clear();
      stopSnowmanFireworks();
      removeAllExtensionNodesFromRoot(document);
    });

    const scheduleBootTimer = (fn: () => void, ms: number) => {
      if (destroyed) return;
      const id = window.setTimeout(() => { bootTimers.delete(id); if (!destroyed) fn(); }, ms);
      bootTimers.add(id);
    };

    const addListener = <T extends Event = Event>(
      target: EventTarget,
      type: string,
      listener: (ev: T) => void,
      options?: boolean | AddEventListenerOptions,
    ) => {
      const wrapped = listener as EventListener;
      target.addEventListener(type, wrapped, options);
      disposables.push(() => target.removeEventListener(type, wrapped, options));
    };

    const seedCatalogMap = (list: ReactionCatalogItem[]) => {
      const next = new Map<string, ReactionCatalogItem>();
      list.forEach((item) => { if (item && item.id != null) next.set(String(item.id), item); });
      reactionMap = next;
    };
    seedCatalogMap(reactions);

    const initializeFavorites = async (catalog: ReactionCatalogItem[]) => {
      if (!settingsLoaded || favoritesInitialized || favoritesPending || destroyed) return;
      favoritesPending = true;
      try {
        if (await initializeRandomQrFavorites(catalog, settings, ctx.storage, () => destroyed)) {
          favoritesInitialized = true;
        }
      } catch {
        // A later catalog sync can retry a failed initialization.
      } finally {
        favoritesPending = false;
      }
    };

    const controller = createQrController({
      getSettings: () => settings,
      getReactionMap: () => reactionMap,
      isDestroyed: () => destroyed,
      needsInitialFavorites: () => settingsLoaded && !favoritesInitialized,
      onOpenFavoritesSettings: () => {
        panelRenderer.requestFavoritesFocus();
        ctx.openPanel();
      },
      onCatalogFromPage: (nextCatalog) => {
        reactions = nextCatalog;
        seedCatalogMap(reactions);
        if (!catalogSynced) {
          catalogSynced = true;
          void ctx.storage.set({ [KEY_CATALOG]: reactions });
        }
        void initializeFavorites(nextCatalog);
      },
      onCounterIncrement: (reactionId) => enqueueCounterOp(async () => {
        if (destroyed) return;
        const next = await persistQrCounterIncrement(
          ctx.storage,
          { counter: KEY_COUNTER, daily: KEY_DAILY, stats: KEY_STATS },
          { counter, dailyCounter, reactionStats },
          reactionId,
          getLocalDateKey(),
        );
        counter = next.counter;
        dailyCounter = next.dailyCounter;
        reactionStats = next.reactionStats;
        ctx.refreshPanel();
      }),
      onSnowmanTrigger: () => enqueueCounterOp(async () => {
        if (destroyed) return;
        snowmanMisses = await persistQrSnowmanTrigger(ctx.storage, KEY_MISSES, snowmanMisses);
        ctx.refreshPanel();
      }),
    });
    disposables.push(() => {
      controller.cleanupStatuses();
    });

    const panelRenderer = createQrPanelRenderer({
      getState: () => ({ settings, reactions, counter, dailyCounter, reactionStats, snowmanMisses }),
      saveSettings: async (partial, onSaved) => {
        let next: QrSettings | undefined;
        const saved = await ctx.storage.updateSettings(current => {
          if (destroyed) return;
          const base = current && typeof current === 'object' ? current : settings;
          if ('favorite' in partial) {
            // За время ожидания очереди могли изменить другие звёзды или уже применить этот выбор.
            next = normalizeSettings(base);
            const { id, selected } = partial.favorite;
            const ids = next.favoriteReactionIds;
            const index = ids.indexOf(id);
            if (selected && index === -1) ids.push(id);
            if (!selected && index !== -1) ids.splice(index, 1);
          } else {
            next = normalizeSettings({ ...base, ...partial });
          }
          return next;
        });
        if (destroyed) return;
        if (!saved || !next) {
          panelRenderer.showSaveError();
          ctx.refreshPanel();
          return;
        }
        settings = next;
        settingsLoaded = favoritesInitialized = true;
        onSaved?.();
        syncQrStateOnSettingsChange(settings, controller);
        ctx.refreshPanel();
      },
      resetCounters: async () => {
        counter = 0;
        dailyCounter = normalizeDailyCounter(null);
        reactionStats = {};
        await ctx.storage.set({ [KEY_COUNTER]: 0, [KEY_DAILY]: dailyCounter, [KEY_STATS]: {} });
        ctx.refreshPanel();
      },
      markWhatsNewSeen: () => {
        void ctx.storage.set({ [KEY_LAST_SEEN]: EXTENSION_VERSION });
      },
    });
    disposables.push(() => panelRenderer.cleanup());

    const onRouteChange = () => {
      if (destroyed) return;
      controller.closeFavMenu();
      controller.clearHoveredPost();
      [50, 300, 900].forEach((ms) => scheduleBootTimer(controller.scheduleSync, ms));
    };

    ctx.registerStyle(QUICK_REACTION_CSS);
    ctx.registerPanel({
      title: 'Модуль · Quick Reaction',
      subtitle: 'Порт оригинального расширения v' + EXTENSION_VERSION,
      render: (container) => panelRenderer.render(container),
      onClose: panelRenderer.cleanup,
    });

    addListener(document, 'pointerover', controller.onPointerOver, true);
    addListener(document, 'pointerleave', controller.clearHoveredPost);
    addListener(window, 'blur', controller.clearHoveredPost);
    addListener(document, 'click', controller.onDocClick, true);
    addListener(document, 'dblclick', controller.onDocDblClick, true);
    addListener<KeyboardEvent>(document, 'keydown', (event) => {
      if (!panelRenderer.isRecordingHotkey()) controller.onDocKeyDown(event);
    }, true);
    addListener(document, ROUTE_EVENT, onRouteChange);

    disposables.push(ctx.observeDom((mutations) => {
      if (destroyed || !settings.enabled) return;
      if (shouldSyncQrFromMutations(mutations)) controller.scheduleSync();
    }));
    disposables.push(attachQrScrollSafetyNet(() => settings, () => destroyed, () => controller.scheduleSync()));

    disposables.push(addChromeStorageChangeListener((changes, area) => {
      if (destroyed || area !== 'local') return;
      applyQrStorageChanges(
        changes,
        ctx.storage.prefix,
        { settings: KEY_SETTINGS, counter: KEY_COUNTER, daily: KEY_DAILY, stats: KEY_STATS, misses: KEY_MISSES, catalog: KEY_CATALOG },
        {
          applySettings: (saved) => {
            settingsLoaded = true;
            favoritesInitialized = hasSavedQrFavorites(saved);
            settings = normalizeSettings(saved);
            syncQrStateOnSettingsChange(settings, controller);
          },
          setCounter: (v) => { counter = v; },
          setDaily: (v) => { dailyCounter = v; },
          setStats: (v) => { reactionStats = v; },
          setMisses: (v) => { snowmanMisses = v; },
          setCatalog: (list) => { reactions = list; seedCatalogMap(reactions); },
          refreshPanel: () => ctx.refreshPanel(),
        },
      );
    }));

    void (async () => {
      const stored = await ctx.storage.get([KEY_SETTINGS, KEY_COUNTER, KEY_DAILY, KEY_STATS, KEY_CATALOG, KEY_MISSES]);
      const legacy = await ctx.storage.readLegacy([
        'exboQrCounter', 'exboQrDailyCounter', 'exboQrReactionStats', 'exboQrCatalog', 'exboQrSnowmanMisses',
      ]);
      if (destroyed) return;
      // Пока читали старые счётчики, мог прийти набор без избранного.
      if (!settingsLoaded) {
        settings = normalizeSettings(stored[KEY_SETTINGS]);
        favoritesInitialized = hasSavedQrFavorites(stored[KEY_SETTINGS]);
      }
      settingsLoaded = true;
      const rawCount = stored[KEY_COUNTER] ?? legacy.exboQrCounter;
      counter = typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount >= 0 ? Math.floor(rawCount) : 0;
      dailyCounter = normalizeDailyCounter(stored[KEY_DAILY] ?? legacy.exboQrDailyCounter);
      reactionStats = sanitizeReactionStats(stored[KEY_STATS] ?? legacy.exboQrReactionStats);
      const rawMisses = stored[KEY_MISSES] ?? legacy.exboQrSnowmanMisses;
      snowmanMisses = typeof rawMisses === 'number' && Number.isFinite(rawMisses) && rawMisses > 0 ? Math.floor(rawMisses) : 0;
      const savedCat = stored[KEY_CATALOG] ?? legacy.exboQrCatalog;
      if (Array.isArray(savedCat) && savedCat.length > 0) {
        reactions = savedCat as ReactionCatalogItem[];
        seedCatalogMap(reactions);
      }
      if (settings.enabled) {
        controller.scheduleSync();
        [250, 800, 1800, 3500].forEach((ms) => {
          scheduleBootTimer(() => {
            if (!destroyed && settings.enabled && (!controller.isAppReadyOnce() || !favoritesInitialized)) controller.scheduleSync();
          }, ms);
        });
      }
      ctx.refreshPanel();
    })();
  },

  destroy() {
    if (runtimeCleanup) {
      runtimeCleanup();
      runtimeCleanup = null;
    }
  },
};
