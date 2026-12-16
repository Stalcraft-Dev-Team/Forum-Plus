import type { ReactionCatalogItem } from './catalog';
import {
  DEFAULT_REACTION_ID,
  normalizeDailyCounter,
  normalizeFavoriteIds,
  normalizeSettings,
  type DailyCounter,
  type QrSettings,
} from './coreLogic';
import { launchSnowmanFireworks } from './fireworks';
import { removeAllExtensionNodesFromRoot } from './postRenderer';
import { rollSnowmanEvent, sanitizeReactionStats } from './snowmanLogic';
import type { PluginStorageApi } from '../types';

export function isQuickReactionNode(node: Node | null): boolean {
  if (!node || node.nodeType !== 1) return false;
  const cl = (node as HTMLElement).classList;
  return Boolean(cl && (
    cl.contains('item-exbo-qr') ||
    cl.contains('item-exbo-qr-reply') ||
    cl.contains('exbo-qr-toast') ||
    cl.contains('fp-qr-reactions-quick') ||
    cl.contains('fp-qr-quick-item') ||
    cl.contains('fp-qr-quick-settings') ||
    cl.contains('fp-qr-quick-empty') ||
    cl.contains('fp-qr-all-title')
  ));
}

const FP_EXT_CLASSES = [
  'fp-post-header-actions',
  'fp-author-meta-slot',
  'fp-post-avatar-host',
  'fp-dev-badges-host',
  'fp-post-expand-slot',
  'fp-quote-expand-slot',
  'fp-hero-bar',
];

export function isExtensionNode(node: Node | null): boolean {
  if (!node || node.nodeType !== 1) return false;
  const el = node as HTMLElement;
  if (el.hasAttribute('data-fpp-plugin-node') || isQuickReactionNode(el) || FP_EXT_CLASSES.some((c) => el.classList.contains(c))) {
    return true;
  }
  return Boolean(el.closest && el.closest('.item-exbo-qr, .item-exbo-qr-reply, .exbo-qr-toast, .fp-qr-reactions-quick, .fp-qr-quick-item, .fp-qr-quick-settings, .fp-qr-quick-empty, .fp-qr-all-title, [data-fpp-plugin-node]'));
}

function isQrMissingFromTarget(target: Node, removedNode: Node): boolean {
  const el = target && target.nodeType === 1 ? (target as HTMLElement) : target?.parentElement;
  if (!el || !el.isConnected || !(removedNode instanceof HTMLElement)) return false;
  if (removedNode.classList.contains('item-exbo-qr')) return !el.querySelector(':scope > .item-exbo-qr');
  if (removedNode.classList.contains('item-exbo-qr-reply')) return !el.querySelector(':scope > .item-exbo-qr-reply');
  if (removedNode.classList.contains('fp-qr-reactions-quick')) return !el.querySelector('.fp-qr-reactions-quick');
  return false;
}

const QR_POST_STRUCTURE = '.PostStream, .PostStream-item, .PostsUserPage-list, .CommentPost, .Post-actions, .Reactions, .SessionDropdown';

export function shouldSyncQrFromMutations(mutations: MutationRecord[]): boolean {
  for (const m of mutations) {
    const target = m.target;
    if (!(target instanceof Element) || !target.isConnected || isExtensionNode(target)) continue;
    // Typing, mention suggestions and the live reply preview don't change post actions.
    if (target.closest('.Composer, .MentionsDropdown, .Post-body')) continue;
    const inActions = target.closest('.Post-actions, .Reactions, .PostsUserPage-discussion');
    for (const nodes of [m.addedNodes, m.removedNodes]) {
      for (const node of nodes) {
        if (nodes === m.removedNodes && isQuickReactionNode(node) && isQrMissingFromTarget(target, node)) return true;
        if (isExtensionNode(node)) continue;
        if (inActions) return true;
        if (node instanceof Element && (node.matches(QR_POST_STRUCTURE) || node.querySelector(QR_POST_STRUCTURE))) return true;
      }
    }
  }
  return false;
}

export function attachQrScrollSafetyNet(
  getSettings: () => QrSettings,
  isDestroyed: () => boolean,
  scheduleSync: () => void,
): () => void {
  let timer = 0;
  const onScroll = () => {
    if (isDestroyed()) return;
    if (timer) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = 0;
      if (isDestroyed()) return;
      const s = getSettings();
      if (!s.enabled) return;
      const items = document.querySelectorAll('.PostStream-item[data-id], .PostsUserPage-list > li[data-fp-post-id], .PostsUserPage-list > li[data-id]');
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const dtype = item.getAttribute('data-type');
        if (dtype && dtype !== 'comment') continue;
        if (item.querySelector('.ReplyPlaceholder, .EventPost')) continue;
        const actionsUl = item.querySelector('.Post-actions ul');
        if (!actionsUl) continue;
        const reactionsMenu = item.querySelector('.CommentPost--Reactions');
        const missingQr = s.activationMode !== 'dblclick' && Boolean(reactionsMenu) && !reactionsMenu.querySelector(':scope > .fp-qr-reactions-quick');
        const missingReply = s.showQuickReplyButton && !actionsUl.querySelector('.item-reply, :scope > .item-exbo-qr-reply');
        if (missingQr || missingReply) { scheduleSync(); return; }
      }
    }, 240);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  return () => { if (timer) window.clearTimeout(timer); window.removeEventListener('scroll', onScroll); };
}

export function withQrSettingsLock<T>(storage: PluginStorageApi, key: string, write: () => Promise<T>): Promise<T> {
  // The lib types report Promise<Promise<T>>; at runtime request() resolves with the callback's result.
  return navigator.locks?.request ? (navigator.locks.request(storage.prefix + key, write) as unknown as Promise<T>) : write();
}

export function hasSavedQrFavorites(settings: unknown): boolean {
  return Boolean(settings && typeof settings === 'object' && 'favoriteReactionIds' in settings && Array.isArray(settings.favoriteReactionIds));
}

export async function initializeRandomQrFavorites(
  catalog: Array<{ id?: string; enabled?: boolean }>,
  baseSettings: QrSettings,
  storage: PluginStorageApi,
  settingsKey: string,
  isDestroyed: () => boolean,
): Promise<boolean> {
  const candidates = normalizeFavoriteIds(catalog.filter((item) => item?.enabled !== false).map((item) => item?.id));
  if (!candidates.length) return false;
  let initialized = false;
  await withQrSettingsLock(storage, settingsKey, async () => {
    const latest = await storage.get(settingsKey);
    if (isDestroyed()) return;
    const savedSettings = latest[settingsKey];
    if (hasSavedQrFavorites(savedSettings)) { initialized = true; return; }
    const defaultIndex = candidates.indexOf(DEFAULT_REACTION_ID);
    const favoriteReactionIds = defaultIndex >= 0 ? candidates.splice(defaultIndex, 1) : [];
    while (candidates.length > 0 && favoriteReactionIds.length < 4) {
      const index = Math.floor(Math.random() * candidates.length);
      favoriteReactionIds.push(candidates.splice(index, 1)[0]);
    }
    const settings = savedSettings && typeof savedSettings === 'object' ? normalizeSettings(savedSettings) : baseSettings;
    if (await storage.set({ [settingsKey]: { ...settings, favoriteReactionIds } })) initialized = true;
  });
  return initialized;
}

export interface QrStorageSyncState {
  applySettings: (saved: unknown) => void;
  setCounter: (v: number) => void;
  setDaily: (v: DailyCounter) => void;
  setStats: (v: Record<string, number>) => void;
  setMisses: (v: number) => void;
  setCatalog: (list: ReactionCatalogItem[]) => void;
  refreshPanel: () => void;
}

export function applyQrStorageChanges(
  changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
  prefix: string,
  keys: { settings: string; counter: string; daily: string; stats: string; misses: string; catalog: string },
  state: QrStorageSyncState,
): void {
  const has = (k: string) => Object.prototype.hasOwnProperty.call(changes, prefix + k);
  let refresh = false;
  if (has(keys.settings)) { state.applySettings(changes[prefix + keys.settings].newValue); refresh = true; }
  if (has(keys.counter)) {
    const v = changes[prefix + keys.counter].newValue;
    state.setCounter(typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
    refresh = true;
  }
  if (has(keys.daily)) { state.setDaily(normalizeDailyCounter(changes[prefix + keys.daily].newValue)); refresh = true; }
  if (has(keys.stats)) { state.setStats(sanitizeReactionStats(changes[prefix + keys.stats].newValue)); refresh = true; }
  if (has(keys.misses)) {
    const m = changes[prefix + keys.misses].newValue;
    state.setMisses(typeof m === 'number' && Number.isFinite(m) && m > 0 ? Math.floor(m) : 0);
    refresh = true;
  }
  if (has(keys.catalog) && Array.isArray(changes[prefix + keys.catalog].newValue)) {
    state.setCatalog(changes[prefix + keys.catalog].newValue as ReactionCatalogItem[]);
    refresh = true;
  }
  if (refresh) state.refreshPanel();
}

export function buildInitialQrSettings(raw: unknown): QrSettings {
  return normalizeSettings(raw);
}

export function syncQrStateOnSettingsChange(
  settings: QrSettings,
  controller: { closeFavMenu: () => void; scheduleSync: () => void },
): void {
  if (!settings.enabled) {
    controller.closeFavMenu();
    removeAllExtensionNodesFromRoot(document);
  } else {
    controller.scheduleSync();
  }
}

export async function persistQrCounterIncrement(
  storage: PluginStorageApi,
  keys: { counter: string; daily: string; stats: string },
  state: { counter: number; dailyCounter: DailyCounter; reactionStats: Record<string, number> },
  reactionId: string,
  today: string,
) {
  const latest = await storage.get([keys.counter, keys.daily, keys.stats]);
  const rawLatestCounter = latest[keys.counter];
  const baseCount = typeof rawLatestCounter === 'number' && Number.isFinite(rawLatestCounter) ? Math.floor(rawLatestCounter) : state.counter;
  const counter = baseCount + 1;
  const dailyCounter = normalizeDailyCounter(latest[keys.daily] ?? state.dailyCounter, today);
  dailyCounter.count += 1;
  const reactionStats = sanitizeReactionStats(latest[keys.stats] ?? state.reactionStats);
  if (reactionId) {
    const key = String(reactionId);
    reactionStats[key] = (Number(reactionStats[key]) || 0) + 1;
  }
  await storage.set({ [keys.counter]: counter, [keys.daily]: dailyCounter, [keys.stats]: reactionStats });
  return { counter, dailyCounter, reactionStats };
}

export async function persistQrSnowmanTrigger(
  storage: PluginStorageApi,
  missesKey: string,
  fallbackMisses: number,
): Promise<number> {
  const latest = await storage.get([missesKey]);
  const baseMisses = typeof latest[missesKey] === 'number' && Number.isFinite(latest[missesKey])
    ? Math.floor(latest[missesKey])
    : fallbackMisses;
  if (rollSnowmanEvent(baseMisses)) {
    await storage.set({ [missesKey]: 0 });
    launchSnowmanFireworks();
    return 0;
  }
  const nextMisses = baseMisses + 1;
  await storage.set({ [missesKey]: nextMisses });
  return nextMisses;
}
