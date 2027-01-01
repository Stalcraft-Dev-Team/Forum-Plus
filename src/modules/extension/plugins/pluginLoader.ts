import { PLUGIN_REGISTRY, getPluginById } from './registry';
import {
  ENABLED_MODULES_KEY,
  addChromeStorageChangeListener,
  createPluginContext,
  rawLocalGet,
  releaseIdleObserver,
  type ActiveRuntimeEntry,
} from './pluginSandbox';
import {
  closeSidePanel,
  getOpenSidePanelPluginId,
  renderSidePanelForPlugin,
  setSidePanelAnchor,
  syncSidePanelLayout,
} from './pluginSidePanel';
import type { ForumPlusPlugin, PluginLoaderApi, PluginSnapshot } from './types';

const activePlugins = new Map<string, ActiveRuntimeEntry>();
const errorPlugins = new Set<string>();
const toggleQueueByPlugin = new Map<string, Promise<unknown>>();
const deferredEnabledState = new Map<string, boolean>();
let storageWriteQueue: Promise<boolean> = Promise.resolve(true);
let moduleSelectionQueue: Promise<void> = Promise.resolve();
let enabledStateMap: Record<string, boolean> = Object.create(null);
let globallyEnabled = true;
let initialized = false;
let selectionRevision = 0;
let statusHandler: (msg: string) => void = () => {};
let selectionHandler: (() => void) | undefined;
let unsubscribeStorageListener: (() => void) | null = null;

// Локальные очереди должны завершиться до захвата общей для вкладок блокировки.
async function withModuleWriteLock(write: () => Promise<boolean>): Promise<boolean> {
  // В Firefox Web Locks может завершиться раньше Promise из изолированного
  // мира. Результат берём у самой записи. Очередь фона общая для всех вкладок.
  let pending: Promise<boolean> | undefined;
  const run = () => {
    pending = write().catch(() => false);
    return pending;
  };
  try {
    if (typeof navigator !== 'undefined' && navigator.locks?.request) {
      if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
        await navigator.locks.request(ENABLED_MODULES_KEY, { signal: AbortSignal.timeout(6000) }, run);
      } else {
        await navigator.locks.request(ENABLED_MODULES_KEY, run);
      }
      return pending ?? false;
    }
  } catch (error) {
    // При сбое самой записи или таймауте не повторяем её вне блокировки.
    if (pending) return pending;
    if (['TimeoutError', 'AbortError'].includes((error as Error)?.name)) return false;
  }
  // Без Web Locks запись всё равно проходит через общую очередь background.
  try { return await write(); } catch { return false; }
}

function sendModulePatch(patch: Record<string, boolean>): Promise<boolean> {
  return new Promise(resolve => {
    chrome.runtime.sendMessage({
      type: 'FP_UPDATE_MODULE_SELECTION', values: { [ENABLED_MODULES_KEY]: patch },
    }, response => resolve(!chrome.runtime.lastError && response?.ok === true));
  });
}

function persistPluginEnabledState(pluginId: string, enabled: boolean): Promise<boolean> {
  const nextWrite = storageWriteQueue.catch(() => false)
    .then(() => withModuleWriteLock(() => sendModulePatch({ [pluginId]: enabled })));
  storageWriteQueue = nextWrite;
  return nextWrite;
}

function enqueuePluginToggle<T>(pluginId: string, task: () => Promise<T>): Promise<T> {
  const prev = toggleQueueByPlugin.get(pluginId) ?? Promise.resolve();
  const next = Promise.all([prev.catch(() => undefined), moduleSelectionQueue]).then(task);
  const finish = () => {
    if (toggleQueueByPlugin.get(pluginId) !== tracked) return;
    toggleQueueByPlugin.delete(pluginId);
    // Новое изменение из другой вкладки может прийти раньше ответа на нашу запись.
    const deferred = deferredEnabledState.get(pluginId);
    deferredEnabledState.delete(pluginId);
    if (deferred !== undefined && deferred !== enabledStateMap[pluginId]) {
      enabledStateMap[pluginId] = deferred;
      syncPluginRuntime();
      selectionHandler?.();
    }
  };
  const tracked = next.then(finish, finish);
  toggleQueueByPlugin.set(pluginId, tracked);
  return next;
}

function startPlugin(plugin: ForumPlusPlugin): boolean {
  if (activePlugins.has(plugin.id)) return true;
  if (plugin.status === 'soon') return false;
  const entry: ActiveRuntimeEntry = { cleanups: [], domCallbacks: new Set() };
  activePlugins.set(plugin.id, entry);
  errorPlugins.delete(plugin.id);
  const ctx = createPluginContext(plugin.id, entry, {
    activePlugins,
    onOpenPanel: (id) => { renderSidePanelForPlugin(id, activePlugins); },
    onClosePanel: (id) => { if (getOpenSidePanelPluginId() === id) closeSidePanel(); },
    onRefreshPanel: (id) => { if (getOpenSidePanelPluginId() === id) renderSidePanelForPlugin(id, activePlugins); },
    onNotify: (msg) => statusHandler(msg),
  });
  try {
    plugin.init(ctx);
    return true;
  } catch (err) {
    console.error('[Forum+ Isolated Plugin Error]', plugin.id, err);
    errorPlugins.add(plugin.id);
    enabledStateMap[plugin.id] = false;
    stopPlugin(plugin);
    return false;
  }
}

function stopPlugin(plugin: ForumPlusPlugin): boolean {
  const entry = activePlugins.get(plugin.id);
  if (getOpenSidePanelPluginId() === plugin.id) closeSidePanel();
  if (entry) {
    entry.domCallbacks.clear();
    const cleanups = entry.cleanups.splice(0, entry.cleanups.length);
    for (let i = cleanups.length - 1; i >= 0; i -= 1) {
      try {
        cleanups[i]();
      } catch (err) {
        console.error('[Forum+ Isolated Plugin Error]', plugin.id, err);
      }
    }
  }
  document.querySelectorAll('style[data-fpp-plugin="' + plugin.id + '"]').forEach((s) => s.remove());
  activePlugins.delete(plugin.id);
  releaseIdleObserver(activePlugins);
  if (typeof plugin.destroy === 'function') {
    try {
      plugin.destroy();
    } catch (err) {
      console.error('[Forum+ Isolated Plugin Error]', plugin.id, err);
    }
    return true;
  }
  return false;
}

function syncFromExternalEnabledMap(rawMap: unknown, skipPending = true): void {
  selectionRevision++;
  const nextMap = rawMap && typeof rawMap === 'object' ? (rawMap as Record<string, boolean>) : {};
  for (const plugin of PLUGIN_REGISTRY) {
    if (plugin.status === 'soon') continue;
    const isEnabled = Object.prototype.hasOwnProperty.call(nextMap, plugin.id)
      ? Boolean(nextMap[plugin.id])
      : plugin.enabledByDefault;
    if (skipPending && toggleQueueByPlugin.has(plugin.id)) {
      deferredEnabledState.set(plugin.id, isEnabled);
      continue;
    }
    enabledStateMap[plugin.id] = isEnabled;
  }
  syncPluginRuntime();
}

// Глобальная пауза меняет только запущенные модули. Выбор пользователя не трогаем.
function syncPluginRuntime(): void {
  for (const plugin of PLUGIN_REGISTRY) {
    if (plugin.status === 'soon') continue;
    // Ручное включение возможно до окончания initAll. Пауза и откат при
    // отказе записи должны сразу снять обработчики и у такого модуля.
    if (!globallyEnabled || !enabledStateMap[plugin.id]) {
      if (activePlugins.has(plugin.id)) stopPlugin(plugin);
    } else if (initialized) startPlugin(plugin);
  }
}

export const pluginLoader: PluginLoaderApi = {
  STORAGE_KEY: ENABLED_MODULES_KEY,

  async initAll(options) {
    selectionHandler = options?.onSelectionChange;
    if (options?.onStatus) statusHandler = options.onStatus;
    if (options?.anchorPanel) setSidePanelAnchor(options.anchorPanel);
    if (options?.globalEnabled !== undefined) globallyEnabled = options.globalEnabled;
    if (!unsubscribeStorageListener) {
      unsubscribeStorageListener = addChromeStorageChangeListener((changes, area) => {
        if (area === 'local' && changes[ENABLED_MODULES_KEY]) {
          syncFromExternalEnabledMap(changes[ENABLED_MODULES_KEY].newValue);
          // Firefox может выполнить микрозадачи между двумя слушателями storage.onChanged.
          selectionHandler?.();
        }
      });
    }
    const revision = selectionRevision;
    // Успешное чтение пустой записи означает первую установку. Сбой чтения
    // не даёт права запускать модули, которые пользователь мог отключить.
    let saved = await rawLocalGet([ENABLED_MODULES_KEY], null);
    if (!saved && revision === selectionRevision) saved = await rawLocalGet([ENABLED_MODULES_KEY], null);
    initialized = true;
    if (revision === selectionRevision && saved) {
      syncFromExternalEnabledMap(saved[ENABLED_MODULES_KEY]);
      return;
    }
    if (revision === selectionRevision) {
      for (const plugin of PLUGIN_REGISTRY) enabledStateMap[plugin.id] ??= false;
      statusHandler('Не удалось загрузить список модулей. Обновите страницу форума.');
    }
    syncPluginRuntime();
  },

  setGlobalEnabled(enabled) {
    if (globallyEnabled === enabled) return;
    globallyEnabled = enabled;
    syncPluginRuntime();
  },

  getSnapshots(): PluginSnapshot[] {
    return PLUGIN_REGISTRY.map((p) => {
      const status = p.status || 'active';
      const active = activePlugins.get(p.id);
      const enabled = status !== 'soon' && (
        Object.prototype.hasOwnProperty.call(enabledStateMap, p.id)
          ? Boolean(enabledStateMap[p.id])
          : p.enabledByDefault
      );
      return {
        id: p.id,
        name: p.name,
        author: p.author,
        description: p.description,
        version: p.version,
        status,
        enabled,
        hasPanel: Boolean(active?.panel),
        hasDestroy: typeof p.destroy === 'function',
        hasError: errorPlugins.has(p.id),
      };
    });
  },

  setModuleEnabled(pluginId, enabled) {
    return enqueuePluginToggle(pluginId, async () => {
      const plugin = getPluginById(pluginId);
      if (!plugin || plugin.status === 'soon') return { ok: false };

      const previous = enabledStateMap[pluginId];
      const started = !enabled || !globallyEnabled || startPlugin(plugin);
      enabledStateMap[pluginId] = enabled && started;
      const cleanlyStopped = enabled || !activePlugins.has(plugin.id) || stopPlugin(plugin);
      if (!await persistPluginEnabledState(pluginId, enabledStateMap[pluginId])) {
        // Переключатель доступен ещё до завершения initAll. Не запускаем модуль
        // по умолчанию, если за это время получили запрет или чтение не удалось.
        enabledStateMap[pluginId] = deferredEnabledState.get(pluginId) ?? previous ?? false;
        syncPluginRuntime();
        statusHandler('Не удалось сохранить выбор модуля «' + plugin.name + '»');
        return { ok: false, needsReload: false };
      }
      if (!started) {
        statusHandler('Ошибка запуска модуля «' + plugin.name + '»');
        return { ok: false, needsReload: false };
      }
      if (!cleanlyStopped) statusHandler('Обновите страницу для применения');
      return { ok: true, needsReload: !cleanlyStopped };
    });
  },

  setModuleSelection(enabledIds, persistPatch = sendModulePatch, changedIds) {
    const pending = Array.from(toggleQueueByPlugin.values());
    const selection = moduleSelectionQueue.then(async () => {
      await Promise.all(pending);
      return withModuleWriteLock(async () => {
        const patch: Record<string, boolean> = {};
        const selected = new Set(enabledIds);
        const changed = changedIds && new Set(changedIds);
        for (const plugin of PLUGIN_REGISTRY) {
          if (plugin.status !== 'soon' && (!changed || changed.has(plugin.id))) {
            patch[plugin.id] = selected.has(plugin.id);
          }
        }
        const revision = selectionRevision;
        const persisted = await persistPatch(patch);
        if (persisted && revision === selectionRevision) syncFromExternalEnabledMap({ ...enabledStateMap, ...patch }, false);
        return persisted;
      });
    });
    moduleSelectionQueue = selection.then(() => undefined, () => undefined);
    return selection;
  },

  openModulePanel(pluginId) {
    if (getOpenSidePanelPluginId() === pluginId) {
      closeSidePanel();
      return false;
    }
    return renderSidePanelForPlugin(pluginId, activePlugins);
  },

  closeModulePanel: closeSidePanel,
  getOpenPanelPluginId: getOpenSidePanelPluginId,
  syncPanelTheme(_themeId, anchor) {
    syncSidePanelLayout(anchor);
  },
};

(window as unknown as Record<string, unknown>).__FPP_PLUGIN_SYSTEM__ = pluginLoader;
