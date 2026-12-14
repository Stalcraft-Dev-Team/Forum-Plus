import { PLUGIN_REGISTRY, getPluginById } from './registry';
import {
  ENABLED_MODULES_KEY,
  addChromeStorageChangeListener,
  createPluginContext,
  rawLocalGet,
  rawLocalSet,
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
let storageWriteQueue: Promise<boolean> = Promise.resolve(true);
let moduleSelectionQueue: Promise<void> = Promise.resolve();
let enabledStateMap: Record<string, boolean> = Object.create(null);
let statusHandler: (msg: string) => void = () => {};
let unsubscribeStorageListener: (() => void) | null = null;

function persistPluginEnabledState(pluginId: string, enabled: boolean): Promise<boolean> {
  const nextWrite = storageWriteQueue
    .catch(() => false)
    .then(async () => {
      const saved = await rawLocalGet([ENABLED_MODULES_KEY]);
      const latest = saved[ENABLED_MODULES_KEY];
      const base = latest && typeof latest === 'object' ? (latest as Record<string, boolean>) : {};
      const merged = { ...base, [pluginId]: enabled };
      enabledStateMap = { ...enabledStateMap, ...merged };
      return rawLocalSet({ [ENABLED_MODULES_KEY]: merged });
    });
  storageWriteQueue = nextWrite;
  return nextWrite;
}

function enqueuePluginToggle<T>(pluginId: string, task: () => Promise<T>): Promise<T> {
  const prev = toggleQueueByPlugin.get(pluginId) ?? Promise.resolve();
  const next = Promise.all([prev.catch(() => undefined), moduleSelectionQueue]).then(task);
  const tracked = next.then(
    () => {
      if (toggleQueueByPlugin.get(pluginId) === tracked) {
        toggleQueueByPlugin.delete(pluginId);
      }
    },
    () => {
      if (toggleQueueByPlugin.get(pluginId) === tracked) {
        toggleQueueByPlugin.delete(pluginId);
      }
    },
  );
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
  const nextMap = rawMap && typeof rawMap === 'object' ? (rawMap as Record<string, boolean>) : {};
  for (const plugin of PLUGIN_REGISTRY) {
    if (plugin.status === 'soon') continue;
    const isEnabled = Object.prototype.hasOwnProperty.call(nextMap, plugin.id)
      ? Boolean(nextMap[plugin.id])
      : plugin.enabledByDefault;
    if (skipPending && toggleQueueByPlugin.has(plugin.id)) continue;
    enabledStateMap[plugin.id] = isEnabled;
    const isRunning = activePlugins.has(plugin.id);
    if (isEnabled && !isRunning) {
      if (!startPlugin(plugin)) enabledStateMap[plugin.id] = false;
    } else if (!isEnabled && isRunning) {
      stopPlugin(plugin);
    }
  }
}

export const pluginLoader: PluginLoaderApi = {
  STORAGE_KEY: ENABLED_MODULES_KEY,

  async initAll(options) {
    if (options?.onStatus) statusHandler = options.onStatus;
    if (options?.anchorPanel) setSidePanelAnchor(options.anchorPanel);
    const saved = await rawLocalGet([ENABLED_MODULES_KEY]);
    const map = saved[ENABLED_MODULES_KEY];
    enabledStateMap = map && typeof map === 'object' ? { ...(map as Record<string, boolean>) } : {};

    for (const plugin of PLUGIN_REGISTRY) {
      if (plugin.status === 'soon') continue;
      const isEnabled = Object.prototype.hasOwnProperty.call(enabledStateMap, plugin.id)
        ? Boolean(enabledStateMap[plugin.id])
        : plugin.enabledByDefault;
      enabledStateMap[plugin.id] = isEnabled;
      if (isEnabled) startPlugin(plugin);
    }

    if (!unsubscribeStorageListener) {
      unsubscribeStorageListener = addChromeStorageChangeListener((changes, area) => {
        if (area === 'local' && changes[ENABLED_MODULES_KEY]) {
          syncFromExternalEnabledMap(changes[ENABLED_MODULES_KEY].newValue);
        }
      });
    }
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

      if (enabled) {
        enabledStateMap[pluginId] = true;
        const started = startPlugin(plugin);
        const finalEnabled = started ? true : false;
        enabledStateMap[pluginId] = finalEnabled;
        await persistPluginEnabledState(pluginId, finalEnabled);
        if (!started) {
          statusHandler('Ошибка запуска модуля «' + plugin.name + '»');
          return { ok: false, needsReload: false };
        }
        return { ok: true, needsReload: false };
      }

      enabledStateMap[pluginId] = false;
      const cleanlyStopped = stopPlugin(plugin);
      await persistPluginEnabledState(pluginId, false);
      if (!cleanlyStopped) statusHandler('Обновите страницу для применения');
      return { ok: true, needsReload: !cleanlyStopped };
    });
  },

  setModuleSelection(enabledIds, persist, changedIds) {
    const pending = Array.from(toggleQueueByPlugin.values());
    const selection = moduleSelectionQueue.then(async () => {
      await Promise.all(pending);
      const saved = await rawLocalGet([ENABLED_MODULES_KEY], null);
      if (!saved) return false;
      const existing = saved[ENABLED_MODULES_KEY];
      const enabled = existing && typeof existing === 'object' ? { ...existing } as Record<string, boolean> : {};
      const selected = new Set(enabledIds);
      const changed = changedIds && new Set(changedIds);
      for (const plugin of PLUGIN_REGISTRY) {
        if (plugin.status !== 'soon' && (!changed || changed.has(plugin.id))) {
          enabled[plugin.id] = selected.has(plugin.id);
        }
      }
      const persisted = await persist(enabled);
      if (persisted) syncFromExternalEnabledMap(enabled, false);
      return persisted;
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
