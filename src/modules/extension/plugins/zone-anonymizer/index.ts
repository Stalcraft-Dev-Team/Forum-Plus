import { addChromeStorageChangeListener } from '../pluginSandbox';
import type { ForumPlusPlugin, PluginContext } from '../types';
import { loadGearCatalog } from './catalog';
import { createZoneAnonymizerEngine, extractThreadIdentity } from './domEngine';
import { renderZoneAnonymizerPanel } from './panel';
import { ZONE_ANONYMIZER_CSS } from './styles';
import {
  DEFAULT_ZA_SETTINGS,
  KEY_ZA_SETTINGS,
  KEY_ZA_THREAD_SEEDS,
  normalizeZaSettings,
  type ZaSettings,
} from './types';

let activeCleanup: (() => void) | null = null;

export const zoneAnonymizerPlugin: ForumPlusPlugin = {
  id: 'zone-anonymizer',
  name: 'Сталкерская анонимизация',
  author: 'Med0nt · Forum+',
  description:
    'Заменяет имена и аватары авторов в ленте и темах форума. Один и тот же позывной сохраняется после перезагрузки. Под сообщениями можно показывать случайное снаряжение и подписи.',
  version: '1.0.0',
  status: 'active',
  enabledByDefault: false,

  init(ctx: PluginContext) {
    if (activeCleanup) activeCleanup();

    let destroyed = false;
    let cleaned = false;
    let refreshing = false;
    let settings: ZaSettings = { ...DEFAULT_ZA_SETTINGS };
    const disposables: Array<() => void> = [];

    const runCleanup = () => {
      if (cleaned) return;
      cleaned = true;
      destroyed = true;
      while (disposables.length) {
        const fn = disposables.pop();
        try {
          fn?.();
        } catch (err) {
          console.error('[Forum+ Isolated Plugin Error]', ctx.pluginId, err);
        }
      }
      if (activeCleanup === runCleanup) activeCleanup = null;
    };

    ctx.onCleanup(runCleanup);
    activeCleanup = runCleanup;

    const engine = createZoneAnonymizerEngine(settings);
    disposables.push(() => engine.destroy());

    const addListener = <T extends Event = Event>(
      target: EventTarget,
      type: string,
      listener: (ev: T) => void,
    ) => {
      const wrapped = listener as EventListener;
      target.addEventListener(type, wrapped);
      disposables.push(() => target.removeEventListener(type, wrapped));
    };

    ctx.registerStyle(ZONE_ANONYMIZER_CSS);
    ctx.registerPanel({
      title: 'Модуль · Сталкерская анонимизация',
      subtitle: 'Идея: Med0nt · База: stalzone.wiki (Мастер / Легенда)',
      render: (container) =>
        renderZoneAnonymizerPanel(container, {
          getState: () => ({
            settings,
            assignedCount: engine.getAssignedCount(),
            refreshing,
          }),
          onSavePartial: async (partial) => {
            settings = normalizeZaSettings({ ...settings, ...partial });
            engine.updateSettings(settings);
            await ctx.storage.set({ [KEY_ZA_SETTINGS]: settings });
            ctx.refreshPanel();
          },
          onRerollThread: async () => {
            const thread = extractThreadIdentity();
            if (!thread) {
              ctx.notify('Откройте тему, чтобы обновить позывные в ней.');
              return;
            }
            const save = async () => {
              const stored = await ctx.storage.get(KEY_ZA_THREAD_SEEDS);
              if (destroyed) return;
              const seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
              const prevSeeds =
                stored[KEY_ZA_THREAD_SEEDS] && typeof stored[KEY_ZA_THREAD_SEEDS] === 'object'
                  ? (stored[KEY_ZA_THREAD_SEEDS] as Record<string, number>)
                  : {};
              const seeds = { ...prevSeeds, [thread]: seed };
              if (!(await ctx.storage.set({ [KEY_ZA_THREAD_SEEDS]: seeds }))) return;
              if (destroyed) return;
              engine.setSeeds(seeds);
              ctx.refreshPanel();
              ctx.notify('Позывные и снаряжение в теме обновлены.');
            };
            if (navigator.locks?.request) {
              await navigator.locks.request(ctx.storage.prefix + KEY_ZA_THREAD_SEEDS, save);
            } else {
              await save();
            }
          },
          onRefreshCatalog: async () => {
            if (refreshing || destroyed) return;
            refreshing = true;
            ctx.refreshPanel();
            try {
              const res = await loadGearCatalog(ctx.storage, true);
              if (!destroyed) {
                engine.resetGear();
                ctx.notify('Загружено предметов (Мастер/Легенда): ' + res.items.length);
              }
            } finally {
              refreshing = false;
              if (!destroyed) ctx.refreshPanel();
            }
          },
        }),
    });

    const onRoute = () => {
      if (!destroyed) engine.tick();
    };
    addListener(document, 'fpp-qr:route-change', onRoute);
    addListener(window, 'popstate', onRoute);
    disposables.push(ctx.observeDom(() => engine.tick()));

    disposables.push(
      addChromeStorageChangeListener((changes, area) => {
        if (destroyed || area !== 'local') return;
        const fullKey = ctx.storage.prefix + KEY_ZA_SETTINGS;
        const seedChange = changes[ctx.storage.prefix + KEY_ZA_THREAD_SEEDS];
        if (seedChange) engine.setSeeds(seedChange.newValue);
        if (Object.prototype.hasOwnProperty.call(changes, fullKey)) {
          settings = normalizeZaSettings(changes[fullKey].newValue);
          engine.updateSettings(settings);
          ctx.refreshPanel();
        }
      }),
    );

    void (async () => {
      const stored = await ctx.storage.get([KEY_ZA_SETTINGS, KEY_ZA_THREAD_SEEDS]);
      if (destroyed) return;
      if (stored[KEY_ZA_SETTINGS]) {
        settings = normalizeZaSettings(stored[KEY_ZA_SETTINGS]);
        engine.updateSettings(settings);
      }
      engine.setSeeds(stored[KEY_ZA_THREAD_SEEDS]);
      ctx.refreshPanel();

      await loadGearCatalog(ctx.storage, false);
      if (!destroyed) {
        engine.resetGear();
        ctx.refreshPanel();
      }
    })();
  },

  destroy() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }
  },
};
