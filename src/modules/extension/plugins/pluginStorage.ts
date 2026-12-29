import type { PluginStorageApi } from './types';

declare const chrome: {
  runtime?: typeof globalThis.chrome.runtime;
  storage?: {
    local?: {
      get: (keys: string | string[]) => Promise<Record<string, unknown>>;
      set: (items: Record<string, unknown>) => Promise<void>;
      remove?: (keys: string | string[]) => Promise<void>;
    };
    onChanged?: {
      addListener: (fn: (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => void) => void;
      removeListener: (fn: (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => void) => void;
    };
  };
} | undefined;

export const ENABLED_MODULES_KEY = 'fpp_enabled_modules';

const CORE_PROTECTED_KEYS = new Set([
  'fpSoundCloudClient',
  'fpMusicHistory',
  'exboQrSettings',
  'forumPlusCloudAck',
  'forumPlusThemePresets',
  'forumPlusThemeGradient',
  'forumPlusOnboardingPending',
  'forumPlusThreadsData',
  'forumPlusSeenBadges',
  'forumPlusComposerTemplates',
  'fpp_7tv_favorites',
  'fpp_global_enabled',
  ENABLED_MODULES_KEY,
]);

let hadChromeRuntimeId = false;
let contextInvalidatedNotified = false;
let contextInvalidatedNotifier: ((msg: string) => void) | null = null;

export function setContextInvalidatedNotifier(fn: (msg: string) => void): void {
  contextInvalidatedNotifier = fn;
}

function notifyContextInvalidated(): void {
  if (contextInvalidatedNotified) return;
  contextInvalidatedNotified = true;
  contextInvalidatedNotifier?.('Расширение было перезапущено. Обновите страницу форума.');
}

function getChromeLocal(): NonNullable<NonNullable<typeof chrome>['storage']>['local'] | null {
  try {
    if (typeof chrome === 'undefined') return null;
    if (chrome?.runtime?.id) {
      hadChromeRuntimeId = true;
      return chrome.storage?.local || null;
    }
    if (hadChromeRuntimeId || chrome?.storage?.local) {
      notifyContextInvalidated();
    }
  } catch {
    notifyContextInvalidated();
  }
  return null;
}

export function rawLocalGet(keys: string[]): Promise<Record<string, unknown>>;
export function rawLocalGet(keys: string[], fallback: null): Promise<Record<string, unknown> | null>;
export async function rawLocalGet(keys: string[], fallback: Record<string, unknown> | null = {}): Promise<Record<string, unknown> | null> {
  const local = getChromeLocal();
  if (!local) return fallback;
  try {
    if (!chrome?.runtime?.id) {
      notifyContextInvalidated();
      return fallback;
    }
    const res = await local.get(keys);
    return res && typeof res === 'object' ? res : fallback;
  } catch (err) {
    if (!chrome?.runtime?.id || /context invalidated/i.test(String((err as Error)?.message || err || ''))) {
      notifyContextInvalidated();
    }
    return fallback;
  }
}

export async function rawLocalSet(items: Record<string, unknown>): Promise<boolean> {
  const local = getChromeLocal();
  if (!local) return false;
  try {
    if (!chrome?.runtime?.id) {
      notifyContextInvalidated();
      return false;
    }
    await local.set(items);
    return true;
  } catch (err) {
    if (!chrome?.runtime?.id || /context invalidated/i.test(String((err as Error)?.message || err || ''))) {
      notifyContextInvalidated();
    }
    return false;
  }
}

export function addChromeStorageChangeListener(
  listener: (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => void
): () => void {
  try {
    const onChanged = typeof chrome !== 'undefined' ? chrome?.storage?.onChanged : undefined;
    if (!onChanged || typeof onChanged.addListener !== 'function') return () => {};
    onChanged.addListener(listener);
    return () => {
      try { onChanged.removeListener(listener); } catch { /* context invalidated */ }
    };
  } catch {
    return () => {};
  }
}

export function createPluginStorage(pluginId: string): PluginStorageApi {
  const prefix = 'fpp_mod_' + pluginId.replace(/[^a-zA-Z0-9_-]/g, '_') + '_';
  const getOrNull: PluginStorageApi['getOrNull'] = async keys => {
    const list = (Array.isArray(keys) ? keys : [keys]).filter((k) => typeof k === 'string' && k.length > 0);
    const raw = await rawLocalGet(list.map((k) => prefix + k), null);
    if (!raw) return null;
    const out: Record<string, unknown> = {};
    for (const k of list) {
      if (Object.prototype.hasOwnProperty.call(raw, prefix + k)) {
        out[k] = raw[prefix + k];
      }
    }
    return out;
  };
  const api: PluginStorageApi = {
    prefix,
    getOrNull,
    async get(keys) {
      return (await getOrNull(keys)) ?? {};
    },
    async set(items) {
      if (!items || typeof items !== 'object') return false;
      const payload: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(items)) {
        const fullKey = prefix + k;
        if (!CORE_PROTECTED_KEYS.has(fullKey)) payload[fullKey] = v;
      }
      return Object.keys(payload).length > 0 ? rawLocalSet(payload) : true;
    },
    updateSettings(edit) {
      return api.update(['settings'], values => {
        const settings = edit(values.settings);
        return settings === undefined ? undefined : { settings };
      });
    },
    async update(keys, edit) {
      // Тот же порт, что у панели и наборов. Между чтением и записью
      // другая вкладка не изменит те же поля, в том числе в Firefox без Web Locks.
      if (!getChromeLocal()) return false;
      let port: chrome.runtime.Port | undefined;
      let disconnected = false;
      try {
        port = chrome.runtime.connect({ name: 'FP_EDIT_SETTINGS' });
        const ready = await new Promise<boolean>(resolve => {
          port.onMessage.addListener(value => resolve(value === true));
          port.onDisconnect.addListener(() => {
            disconnected = true;
            void chrome.runtime.lastError;
            resolve(false);
          });
        });
        if (!ready || disconnected) return false;
        const stored = keys.length ? await getOrNull(keys) : {};
        if (!stored || disconnected) return false;
        const next = edit(stored);
        return next === undefined || await api.set(next);
      } catch {
        return false;
      } finally {
        if (!disconnected) {
          try { port?.disconnect(); } catch { /* Контекст расширения закрыт. */ }
        }
      }
    },
    async remove(keys) {
      const list = (Array.isArray(keys) ? keys : [keys]).filter((k) => typeof k === 'string' && k.length > 0);
      const local = getChromeLocal();
      if (!local || !list.length) return false;
      try {
        if (typeof local.remove === 'function') {
          await local.remove(list.map((k) => prefix + k));
          return true;
        }
        const cleared: Record<string, unknown> = {};
        for (const k of list) cleared[prefix + k] = null;
        await local.set(cleared);
        return true;
      } catch {
        return false;
      }
    },
    async readLegacy(keys, options) {
      const safeKeys = (Array.isArray(keys) ? keys : [keys]).filter(
        (k) => typeof k === 'string' && k.length > 0 && !CORE_PROTECTED_KEYS.has(k)
      );
      if (!safeKeys.length) return {};
      const saved = await rawLocalGet(safeKeys, null);
      if (!saved && options?.requireLocal) throw new Error('Не удалось прочитать прежние данные модуля.');
      const out = saved ?? {};
      for (const k of safeKeys) {
        if (out[k] === undefined) {
          let lsVal: string | null;
          try {
            lsVal = window.localStorage.getItem(k);
          } catch (error) {
            // Временный запрет доступа не означает, что старый счётчик пуст.
            if (options?.unread) options.unread.add(k);
            else if (options?.requireLocal) throw error;
            continue;
          }
          if (lsVal !== null) {
            try { out[k] = JSON.parse(lsVal); } catch { /* Повреждённое значение пропускаем. */ }
          }
        }
      }
      return out;
    },
  };
  return api;
}
