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
    // Уведомления о каждом ключе могут прийти до ответа get/set, в том числе
    // из другой вкладки. Поздний ответ обновляет только ещё не изменённые поля.
    const counterRevision = { total: 0, daily: 0, stats: 0, misses: 0 };
    const hasCounters = () => counterRevision.total > 0 && counterRevision.daily > 0 && counterRevision.stats > 0;
    let pendingLoad: Promise<void>;
    const setCounter = (value: number) => { counterRevision.total++; counter = value; };
    const setDaily = (value: DailyCounter) => { counterRevision.daily++; dailyCounter = value; };
    const setStats = (value: Record<string, number>) => { counterRevision.stats++; reactionStats = value; };
    const applyCounterSnapshot = (before: typeof counterRevision, total: number, daily: DailyCounter, stats: Record<string, number>) => {
      if (before.total === counterRevision.total) setCounter(total);
      if (before.daily === counterRevision.daily) setDaily(daily);
      if (before.stats === counterRevision.stats) setStats(stats);
    };
    let snowmanMisses = 0;
    const setMisses = (value: number) => { counterRevision.misses++; snowmanMisses = value; };
    let catalogSynced = false;
    let settingsLoaded = false;
    let settingsRevision = 0;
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
        // Выбор набора может включить модуль до загрузки прежней статистики.
        // Ждём её до захвата общего порта, чтобы не записать единицу вместо суммы.
        if (!hasCounters()) await pendingLoad;
        if (destroyed || !hasCounters()) return;
        const before = { ...counterRevision };
        const next = await persistQrCounterIncrement(
          ctx.storage,
          { counter: KEY_COUNTER, daily: KEY_DAILY, stats: KEY_STATS },
          { counter, dailyCounter, reactionStats },
          reactionId,
          getLocalDateKey(),
        );
        if (destroyed || !next) return;
        applyCounterSnapshot(before, next.counter, next.dailyCounter, next.reactionStats);
        ctx.refreshPanel();
      }),
      onSnowmanTrigger: () => enqueueCounterOp(async () => {
        if (!counterRevision.misses) await pendingLoad;
        if (destroyed || !counterRevision.misses) return;
        const before = counterRevision.misses;
        const next = await persistQrSnowmanTrigger(ctx.storage, KEY_MISSES, snowmanMisses, () => destroyed);
        if (destroyed || next === null) return;
        if (before === counterRevision.misses) setMisses(next);
        ctx.refreshPanel();
      }),
    });
    disposables.push(() => {
      controller.cleanupStatuses();
    });

    const panelRenderer = createQrPanelRenderer({
      getState: () => ({ settings, reactions, counter, dailyCounter, reactionStats, snowmanMisses }),
      saveSettings: async (partial, onResult) => {
        if (destroyed) return;
        let next: Partial<QrSettings> | undefined;
        let revision: number | undefined;
        const saved = await ctx.storage.updateSettings(current => {
          // Отправленный текст сохраняем даже при паузе, пока запрос ждал
          // своей очереди. Закрытая панель не должна менять переключатели.
          if (destroyed && !('quickReplyText' in partial)) return;
          revision = settingsRevision;
          // До первого чтения enabled: false лишь временно блокирует обработчики.
          const base = current && typeof current === 'object' ? current : settingsLoaded ? settings : DEFAULT_SETTINGS;
          if ('favorite' in partial) {
            // За время ожидания очереди могли изменить другие звёзды или уже применить этот выбор.
            const updated = normalizeSettings(base);
            const { id, selected } = partial.favorite;
            const ids = updated.favoriteReactionIds;
            const index = ids.indexOf(id);
            if (selected && index === -1) ids.push(id);
            if (!selected && index !== -1) ids.splice(index, 1);
            next = updated;
          } else {
            next = normalizeSettings({ ...base, ...partial });
            // До первого каталога панель показывает запасные реакции. Только
            // ручной выбор звезды может сохранить их вместо случайного набора.
            if (!hasSavedQrFavorites(current)) delete next.favoriteReactionIds;
          }
          return next;
        });
        if (destroyed) return;
        if (!saved || !next) {
          onResult?.(false);
          ctx.refreshPanel();
          return;
        }
        // Если порт закрылся после записи, другой набор мог прийти до ответа set.
        if (revision === settingsRevision) {
          settingsRevision++;
          settings = normalizeSettings(next);
          settingsLoaded = true;
          favoritesInitialized = hasSavedQrFavorites(next);
          syncQrStateOnSettingsChange(settings, controller);
        }
        onResult?.(true);
        ctx.refreshPanel();
      },
      resetCounters: async () => {
        let saved = false;
        await enqueueCounterOp(async () => {
          if (destroyed) return;
          const before = { ...counterRevision };
          const daily = normalizeDailyCounter(null);
          saved = await ctx.storage.update([], () => ({ [KEY_COUNTER]: 0, [KEY_DAILY]: daily, [KEY_STATS]: {} }));
          if (destroyed) return;
          if (saved) applyCounterSnapshot(before, 0, daily, {});
          ctx.refreshPanel();
        });
        return saved;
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
            settingsRevision++;
            settingsLoaded = true;
            favoritesInitialized = hasSavedQrFavorites(saved);
            settings = normalizeSettings(saved);
            syncQrStateOnSettingsChange(settings, controller);
          },
          setCounter, setDaily, setStats, setMisses,
          setCatalog: (list) => { reactions = list; seedCatalogMap(reactions); },
          refreshPanel: () => ctx.refreshPanel(),
        },
      );
    }));

    const retryDelays = [250, 800, 1800, 3500];
    const loadStoredState = async (attempt = 0) => {
      const before = { ...counterRevision };
      const initialCatalog = reactions;
      const stored = await ctx.storage.getOrNull([KEY_SETTINGS, KEY_COUNTER, KEY_DAILY, KEY_STATS, KEY_CATALOG, KEY_MISSES]);
      if (destroyed) return;
      // Необязательный каталог и уже перенесённые поля не должны мешать
      // чтению счётчиков, если браузер временно запретил доступ к localStorage.
      const missing = [
        [KEY_COUNTER, 'exboQrCounter'], [KEY_DAILY, 'exboQrDailyCounter'],
        [KEY_STATS, 'exboQrReactionStats'], [KEY_MISSES, 'exboQrSnowmanMisses'],
      ].filter(([key]) => stored?.[key] == null).map(([, legacyKey]) => legacyKey);
      const unread = new Set<string>();
      const legacy = stored && await ctx.storage.readLegacy(
        [...missing, 'exboQrCatalog'], { requireLocal: missing.length > 0, unread }
      ).catch(() => null);
      if (destroyed) return;
      const incomplete = !legacy || missing.some(key => unread.has(key));
      if (incomplete && attempt < retryDelays.length) {
        scheduleBootTimer(() => { pendingLoad = loadStoredState(attempt + 1); }, retryDelays[attempt]);
      }
      // Ошибка чтения не означает первую установку. Не включаем быстрый ответ по умолчанию.
      if (!stored) {
        if (attempt === retryDelays.length && (!settingsLoaded || !hasCounters())) {
          ctx.notify('Не удалось загрузить настройки Quick Reaction. Обновите страницу форума.');
        }
        return;
      }
      // Пока читали старые счётчики, мог прийти набор без избранного.
      if (!settingsLoaded) {
        settings = normalizeSettings(stored[KEY_SETTINGS]);
        favoritesInitialized = hasSavedQrFavorites(stored[KEY_SETTINGS]);
      }
      settingsLoaded = true;
      // При отказе чтения старых данных используем уже перенесённые поля.
      // Отсутствующие остаются неизвестными, пока не удастся проверить старые ключи.
      const rawCount = stored[KEY_COUNTER] ?? legacy?.exboQrCounter;
      const rawDaily = stored[KEY_DAILY] ?? legacy?.exboQrDailyCounter;
      const rawStats = stored[KEY_STATS] ?? legacy?.exboQrReactionStats;
      const known = (key: string, value: unknown) => value != null || (legacy && !unread.has(key));
      if (before.total === counterRevision.total && known('exboQrCounter', rawCount)) {
        setCounter(typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount >= 0 ? Math.floor(rawCount) : 0);
      }
      if (before.daily === counterRevision.daily && known('exboQrDailyCounter', rawDaily)) setDaily(normalizeDailyCounter(rawDaily));
      if (before.stats === counterRevision.stats && known('exboQrReactionStats', rawStats)) setStats(sanitizeReactionStats(rawStats));
      const rawMisses = stored[KEY_MISSES] ?? legacy?.exboQrSnowmanMisses;
      if (before.misses === counterRevision.misses && known('exboQrSnowmanMisses', rawMisses)) {
        setMisses(typeof rawMisses === 'number' && Number.isFinite(rawMisses) && rawMisses > 0 ? Math.floor(rawMisses) : 0);
      }
      if (incomplete && attempt === retryDelays.length && (!hasCounters() || !counterRevision.misses)) {
        ctx.notify('Не удалось загрузить статистику Quick Reaction. Обновите страницу форума.');
      }
      const savedCat = stored[KEY_CATALOG] ?? legacy?.exboQrCatalog;
      if (reactions === initialCatalog && Array.isArray(savedCat) && savedCat.length > 0) {
        reactions = savedCat as ReactionCatalogItem[];
        seedCatalogMap(reactions);
      }
      if (settings.enabled) {
        controller.scheduleSync();
        if (!incomplete) retryDelays.forEach((ms) => {
          scheduleBootTimer(() => {
            if (!destroyed && settings.enabled && (!controller.isAppReadyOnce() || !favoritesInitialized)) controller.scheduleSync();
          }, ms);
        });
      }
      ctx.refreshPanel();
    };
    pendingLoad = loadStoredState();
  },

  destroy() {
    if (runtimeCleanup) {
      runtimeCleanup();
      runtimeCleanup = null;
    }
  },
};
