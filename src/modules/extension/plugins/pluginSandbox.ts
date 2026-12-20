import type { PluginContext, PluginPanelRegistration } from './types';
import {
  ENABLED_MODULES_KEY,
  addChromeStorageChangeListener,
  createPluginStorage,
  rawLocalGet,
  rawLocalSet,
  setContextInvalidatedNotifier,
} from './pluginStorage';

export {
  ENABLED_MODULES_KEY,
  addChromeStorageChangeListener,
  createPluginStorage,
  rawLocalGet,
  rawLocalSet,
  setContextInvalidatedNotifier,
};

export interface ActiveRuntimeEntry {
  cleanups: Array<() => void>;
  domCallbacks: Set<(mutations: MutationRecord[]) => void>;
  panel?: PluginPanelRegistration;
}

export const SIDE_PANEL_ID = 'forumplus-plugin-side-panel';

let sharedObserver: MutationObserver | null = null;
let queuedMutations: MutationRecord[] = [];
let mutationRaf = 0;

function isExtensionOwnedElement(node: Node): boolean {
  if (!node || node.nodeType !== 1) return false;
  const el = node as HTMLElement;
  if (
    el.getAttribute('data-fpp-plugin-node') ||
    el.getAttribute('data-fp-meta-slot') ||
    el.getAttribute('data-fp-post-expand-slot')
  ) {
    return true;
  }
  if (
    el.id &&
    (el.id === SIDE_PANEL_ID ||
      el.id.startsWith('forumplus-') ||
      el.id === 'exbo-qr-theme-panel' ||
      el.id === 'exbo-qr-theme-launch')
  ) {
    return true;
  }
  const cls = el.classList;
  return Boolean(
    cls &&
      (cls.contains('item-exbo-qr') ||
        cls.contains('item-exbo-qr-reply') ||
        cls.contains('exbo-qr-toast') ||
        cls.contains('fp-post-header-actions') ||
        cls.contains('fp-author-meta-slot') ||
        cls.contains('fp-post-expand-slot') ||
        cls.contains('fp-quote-expand-slot') ||
        cls.contains('fp-post-avatar-host') ||
        cls.contains('fp-dev-badge-item') ||
        cls.contains('fp-dev-badges-host') ||
        cls.contains('fp-kw-hit') ||
        cls.contains('fp-media-pop-btn') ||
        cls.contains('fp-hero-bar') ||
        cls.contains('fp-za-sig') ||
        cls.contains('fp-za-avatar-wrap'))
  );
}

export function releaseIdleObserver(activePlugins: Map<string, ActiveRuntimeEntry>): void {
  for (const entry of activePlugins.values()) {
    if (entry.domCallbacks.size) return;
  }
  sharedObserver?.disconnect();
  sharedObserver = null;
  if (mutationRaf) window.cancelAnimationFrame(mutationRaf);
  mutationRaf = 0;
  queuedMutations = [];
}

function ensureSharedObserver(activePlugins: Map<string, ActiveRuntimeEntry>): void {
  if (sharedObserver || !document.body) return;
  sharedObserver = new MutationObserver((mutations) => {
    const extMutations: MutationRecord[] = [];
    for (const m of mutations) {
      const target = m.target as HTMLElement | null;
      if (
        target &&
        (target.id === SIDE_PANEL_ID ||
          target.closest?.('#' + SIDE_PANEL_ID + ', #exbo-qr-theme-panel, [data-fpp-plugin-node]'))
      ) {
        continue;
      }
      if (
        m.removedNodes.length === 0 &&
        m.addedNodes.length > 0 &&
        Array.from(m.addedNodes).every((n) => isExtensionOwnedElement(n))
      ) {
        continue;
      }
      extMutations.push(m);
    }
    if (!extMutations.length) return;
    if (queuedMutations.length < 300) {
      queuedMutations.push(...extMutations.slice(0, 300 - queuedMutations.length));
    }
    if (mutationRaf) return;
    mutationRaf = window.requestAnimationFrame(() => {
      mutationRaf = 0;
      const batch = queuedMutations;
      queuedMutations = [];
      for (const [pluginId, entry] of activePlugins.entries()) {
        for (const cb of entry.domCallbacks) {
          try {
            cb(batch);
          } catch (err) {
            console.error('[Forum+ Isolated Plugin Error]', pluginId, err);
          }
        }
      }
    });
  });
  sharedObserver.observe(document.body, { childList: true, subtree: true });
}

export interface SandboxContextDeps {
  activePlugins: Map<string, ActiveRuntimeEntry>;
  onOpenPanel: (pluginId: string) => void;
  onClosePanel: (pluginId: string) => void;
  onRefreshPanel: (pluginId: string) => void;
  onNotify: (msg: string) => void;
}

export function createPluginContext(
  pluginId: string,
  entry: ActiveRuntimeEntry,
  deps: SandboxContextDeps
): PluginContext {
  setContextInvalidatedNotifier(deps.onNotify);
  return {
    pluginId,
    storage: createPluginStorage(pluginId),
    registerStyle(cssText: string) {
      const style = document.createElement('style');
      style.setAttribute('data-fpp-plugin', pluginId);
      style.textContent = String(cssText || '');
      (document.head || document.documentElement).appendChild(style);
      entry.cleanups.push(() => style.remove());
      return style;
    },
    observeDom(callback) {
      ensureSharedObserver(deps.activePlugins);
      entry.domCallbacks.add(callback);
      return () => entry.domCallbacks.delete(callback);
    },
    onCleanup(fn) {
      if (typeof fn === 'function') entry.cleanups.push(fn);
    },
    registerPanel(config) {
      entry.panel = config;
    },
    openPanel() {
      deps.onOpenPanel(pluginId);
    },
    closePanel() {
      deps.onClosePanel(pluginId);
    },
    refreshPanel() {
      deps.onRefreshPanel(pluginId);
    },
    isSandbox() {
      return Boolean(document.querySelector('.exbo-forum-canvas'));
    },
    notify(msg) {
      deps.onNotify(msg);
    },
  };
}
