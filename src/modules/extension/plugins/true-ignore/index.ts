import { addChromeStorageChangeListener } from '../pluginSandbox';
import { DEFAULT_REACTIONS, type ReactionCatalogItem } from '../quick-reaction/catalog';
import { callBridge } from '../quick-reaction/sandboxBridge';
import type { ForumPlusPlugin, PluginContext } from '../types';
import {
  DEFAULT_SETTINGS,
  FORUM_IGNORE_EVENT,
  KEY_FORUM_IGNORE,
  KEY_MANUAL_USERS,
  KEY_SETTINGS,
  LEGACY_STORAGE_KEYS,
  normalizeIgnoredUsers,
  normalizeTrueIgnoreSettings,
  type TrueIgnoreSettings,
} from './constants';
import { createIgnoreEngine, isUserAuthenticated, type IgnoreEngineController } from './ignoreRouter';
import { resolvedUsersById } from './matcher';
import { renderTrueIgnorePanel, type ForumIgnoredUser } from './panel';
import { TRUE_IGNORE_CSS } from './styles';

let activeCleanup: (() => void) | null = null;

function norm(s: string): string {
  return String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function mergeCatalogEntries(items: ReactionCatalogItem[]): ReactionCatalogItem[] {
  const byKey = new Map<string, ReactionCatalogItem>();
  for (const r of [...DEFAULT_REACTIONS, ...items]) {
    if (!r || !r.identifier) continue;
    byKey.set(`${r.type || 'emoji'}:${r.identifier}`, r);
  }
  return Array.from(byKey.values());
}

export const trueIgnorePlugin: ForumPlusPlugin = {
  id: 'true-ignore',
  name: 'True Ignore (for EXBO Forum)',
  author: 'Nikita Bezrukov · Stalcraft Lab',
  description:
    'Теперь игнорируемые пользователи точно будут скрыты от ваших глаз! Скрытие дискуссий, сообщений, ответов, цитат, уведомлений и блюр профиля.',
  version: '0.8.3',
  status: 'active',
  enabledByDefault: true,

  init(ctx: PluginContext) {
    if (activeCleanup) activeCleanup();

    let destroyed = false;
    let cleaned = false;
    let settings: TrueIgnoreSettings = { ...DEFAULT_SETTINGS };
    let ignoredUsers: string[] = [];
    let manualIgnoredUsers: string[] = [];
    let forumUsers: ForumIgnoredUser[] = [];
    let accountId: string | null = null;
    let syncPending: Promise<void> | null = null;
    let ready = false;
    let forumSyncReady = false;
    let reactions: ReactionCatalogItem[] = DEFAULT_REACTIONS;
    let reactionBridgeReady = false;
    let reactionBridgePending = false;
    let toastTimer = 0;
    let toastEl: HTMLDivElement | null = null;
    const disposables: Array<() => void> = [];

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

    disposables.push(() => { window.clearTimeout(toastTimer); toastTimer = 0; toastEl?.remove(); toastEl = null; });
    const addListener = <T extends Event = Event>(target: EventTarget, type: string, listener: (ev: T) => void, options?: boolean | AddEventListenerOptions) => {
      const wrapped = listener as EventListener;
      target.addEventListener(type, wrapped, options);
      disposables.push(() => target.removeEventListener(type, wrapped, options));
    };
    const showToast = (msg: string) => {
      if (destroyed) return;
      window.clearTimeout(toastTimer);
      toastEl?.remove();
      toastEl = document.createElement('div');
      toastEl.className = 'trueIgnore-toast';
      toastEl.setAttribute('data-fpp-plugin-node', 'true-ignore');
      toastEl.textContent = msg;
      (document.body || document.documentElement).appendChild(toastEl);
      toastTimer = window.setTimeout(() => { toastTimer = 0; toastEl?.remove(); toastEl = null; }, 3600);
    };

    const engine: IgnoreEngineController = createIgnoreEngine({ getSettings: () => settings, getIgnoredUsers: () => ignoredUsers, showToast });
    disposables.push(() => engine.destroy());

    const setIgnoredUsers = () => {
      for (const user of forumUsers) {
        if (user.displayName || user.username || user.slug) resolvedUsersById.set(user.id, user);
      }
      ignoredUsers = normalizeIgnoredUsers([...manualIgnoredUsers, ...forumUsers.map((user) => `id:${user.id}`)]);
      engine.refresh();
      ctx.refreshPanel();
    };
    const normalizeForumUsers = (value: unknown): ForumIgnoredUser[] => {
      const users = new Map<string, ForumIgnoredUser>();
      for (const user of Array.isArray(value) ? value : []) {
        if (typeof user?.id !== 'string' || !/^\d+$/.test(user.id)) continue;
        users.set(user.id, { id: user.id, displayName: String(user.displayName || ''), username: String(user.username || ''), slug: String(user.slug || '') });
      }
      return Array.from(users.values()).sort((a, b) => a.id.localeCompare(b.id));
    };
    const withForumLock = <T>(write: () => Promise<T>): Promise<T> =>
      navigator.locks?.request ? (navigator.locks.request(ctx.storage.prefix + KEY_FORUM_IGNORE, write) as unknown as Promise<T>) : write();
    const updateForumUsers = (owner: string | null, users: unknown) => {
      if (!owner || owner !== accountId || destroyed) return;
      const next = normalizeForumUsers(users);
      if (JSON.stringify(next) === JSON.stringify(forumUsers)) return;
      forumUsers = next;
      setIgnoredUsers();
    };
    const saveForumUsers = async (owner: string, update: (prev: ForumIgnoredUser[]) => ForumIgnoredUser[], snapshotStartedAt = Infinity) => {
      if (!owner || owner !== accountId || destroyed) return;
      await withForumLock(async () => {
        const saved = (await ctx.storage.get(KEY_FORUM_IGNORE))[KEY_FORUM_IGNORE] as { accountId?: string; users?: ForumIgnoredUser[]; updatedAt?: number } | undefined;
        if (owner !== accountId || destroyed) return;
        const previous = saved?.accountId === owner ? normalizeForumUsers(saved.users) : forumUsers;
        if (saved?.accountId === owner && (saved.updatedAt ?? 0) > snapshotStartedAt) { updateForumUsers(owner, previous); return; }
        const next = normalizeForumUsers(update(previous));
        if (saved?.accountId !== owner || JSON.stringify(previous) !== JSON.stringify(next)) {
          await ctx.storage.set({ [KEY_FORUM_IGNORE]: { accountId: owner, users: next, updatedAt: Date.now() } });
        }
        updateForumUsers(owner, next);
      });
    };
    const syncForumList = (reload = false): Promise<void> | undefined => {
      if (!ready || destroyed) return undefined;
      if (syncPending) return syncPending;
      syncPending = (async () => {
        const startedAt = Date.now();
        let result = await callBridge('get-ignored-list', { reload }, 5000);
        if (destroyed) return;
        if (result?.ok || result?.accountId) {
          if (accountId !== result.accountId) { accountId = result.accountId; forumUsers = []; setIgnoredUsers(); }
        }
        if (result?.accountId) {
          const saved = (await ctx.storage.get(KEY_FORUM_IGNORE))[KEY_FORUM_IGNORE] as { accountId?: string; users?: ForumIgnoredUser[] } | undefined;
          if (destroyed) return;
          if (saved && saved.accountId === result.accountId) {
            updateForumUsers(result.accountId, saved.users);
            const ids = (users: ForumIgnoredUser[] | undefined) => normalizeForumUsers(users).map((u) => u.id).join(',');
            if (!reload && result.ok && ids(saved.users) !== ids(result.users)) {
              result = await callBridge('get-ignored-list', { reload: true }, 5000);
            }
          }
        }
        if (result?.ok && !destroyed) {
          forumSyncReady = true;
          await saveForumUsers(result.accountId, () => result.users, startedAt);
        }
      })().catch(() => { /* retry later */ }).finally(() => { syncPending = null; });
      return syncPending;
    };

    addListener(document, FORUM_IGNORE_EVENT, (event: Event) => {
      let change: { accountId?: string; ignored?: boolean; user?: ForumIgnoredUser };
      try { change = JSON.parse((event as CustomEvent<string>).detail); } catch { return; }
      if (typeof change?.ignored !== 'boolean' || !/^\d+$/.test(change.user?.id || '') || !change.accountId) return;
      void (async () => {
        await syncPending;
        await saveForumUsers(change.accountId!, (previous) => {
          const next = previous.filter((user) => user.id !== change.user!.id);
          if (change.ignored && change.user) next.push(change.user);
          return next;
        });
      })().catch(() => {});
    });

    const saveManualUsers = async (users: string[]) => {
      manualIgnoredUsers = normalizeIgnoredUsers(users);
      await ctx.storage.set({ [KEY_MANUAL_USERS]: manualIgnoredUsers });
      if (!destroyed) setIgnoredUsers();
    };
    const syncReactionCatalog = async () => {
      if (destroyed || reactionBridgeReady || reactionBridgePending) return;
      reactionBridgePending = true;
      try {
        const result = await callBridge('get-notification-reactions', {}, 3000);
        if (destroyed || !result?.ok) return;
        if (Array.isArray(result.reactions) && result.reactions.length > 0) {
          reactions = mergeCatalogEntries(result.reactions);
          ctx.refreshPanel();
        }
        reactionBridgeReady = Boolean(result.ready);
      } catch { /* retry later */ } finally { reactionBridgePending = false; }
    };
    const saveSettingsChange = async (update: (prev: TrueIgnoreSettings) => TrueIgnoreSettings) => {
      const save = async () => {
        const stored = await ctx.storage.get(KEY_SETTINGS);
        if (destroyed) return;
        const previous = stored[KEY_SETTINGS] ? normalizeTrueIgnoreSettings(stored[KEY_SETTINGS]) : settings;
        const next = normalizeTrueIgnoreSettings(update(previous));
        if (!(await ctx.storage.set({ [KEY_SETTINGS]: next })) || destroyed) return;
        settings = next;
        engine.refresh();
        ctx.refreshPanel();
      };
      if (navigator.locks?.request) await navigator.locks.request(ctx.storage.prefix + KEY_SETTINGS, save);
      else await save();
    };

    ctx.registerStyle(TRUE_IGNORE_CSS);
    ctx.registerPanel({
      title: 'Модуль · True Ignore (for EXBO Forum)',
      subtitle: 'Автор: Nikita Bezrukov · Stalcraft Lab · v0.8.3',
      render: (container) =>
        renderTrueIgnorePanel(container, {
          getState: () => ({ settings, forumUsers, manualUsers: manualIgnoredUsers, reactions }),
          onSavePartial: (partial) => saveSettingsChange((prev) => ({ ...prev, ...partial })),
          onReactionFilterChange: (key, ignored) =>
            saveSettingsChange((prev) => ({
              ...prev,
              ignoredReactionNotifications: ignored
                ? [...prev.ignoredReactionNotifications, key]
                : prev.ignoredReactionNotifications.filter((item) => item !== key),
            })),
          onAddIgnoredUser: (raw) => saveManualUsers([...manualIgnoredUsers, raw]),
          onRemoveIgnoredUser: (user) => saveManualUsers(manualIgnoredUsers.filter((entry) => norm(entry) !== norm(user))),
          onClearIgnoredUsers: () => saveManualUsers([]),
          onRescanIgnoredUsers: () => { void syncForumList(true); },
        }),
    });

    const onRouteChange = () => {
      if (destroyed) return;
      engine.tick();
      if (!forumSyncReady || (!accountId && isUserAuthenticated())) void syncForumList();
      void syncReactionCatalog();
    };
    addListener(document, 'fpp-qr:route-change', onRouteChange);
    addListener(window, 'popstate', onRouteChange);
    disposables.push(ctx.observeDom((mutations) => { if (!destroyed) engine.tick(mutations); }));
    disposables.push(addChromeStorageChangeListener((changes, area) => {
      if (destroyed || area !== 'local') return;
      const p = ctx.storage.prefix;
      let changed = false;
      if (Object.prototype.hasOwnProperty.call(changes, p + KEY_SETTINGS)) {
        settings = normalizeTrueIgnoreSettings(changes[p + KEY_SETTINGS].newValue);
        changed = true;
      }
      if (Object.prototype.hasOwnProperty.call(changes, p + KEY_MANUAL_USERS)) {
        manualIgnoredUsers = normalizeIgnoredUsers(changes[p + KEY_MANUAL_USERS].newValue);
        changed = true;
      }
      const snapshot = changes[p + KEY_FORUM_IGNORE]?.newValue as { accountId?: string; users?: ForumIgnoredUser[] } | undefined;
      if (snapshot && snapshot.accountId === accountId) updateForumUsers(accountId, snapshot.users);
      if (changed) setIgnoredUsers();
    }));

    void (async () => {
      const stored = await ctx.storage.get([KEY_SETTINGS, KEY_MANUAL_USERS]);
      const legacy = stored[KEY_SETTINGS] ? {} : await ctx.storage.readLegacy([...LEGACY_STORAGE_KEYS]);
      if (destroyed) return;
      settings = normalizeTrueIgnoreSettings(stored[KEY_SETTINGS] ?? legacy);
      manualIgnoredUsers = normalizeIgnoredUsers(stored[KEY_MANUAL_USERS]);
      ready = true;
      setIgnoredUsers();
      void syncForumList();
      void syncReactionCatalog();
      const retry = window.setTimeout(() => {
        if (!forumSyncReady && !destroyed) void syncForumList();
        void syncReactionCatalog();
      }, 5600);
      disposables.push(() => window.clearTimeout(retry));
    })();
  },

  destroy() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }
  },
};
