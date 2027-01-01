import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { transformSync } from 'esbuild';

const plugins = new URL('../src/modules/extension/plugins/', import.meta.url);
const flush = () => new Promise(resolve => setImmediate(resolve));

// Только те операции DOM, которыми пользуются проверяемые обработчики.
class ElementStub extends EventTarget {
  children = [];
  className = '';
  isConnected = false;
  style = {};
  classList = {
    contains: key => this.className.split(' ').includes(key),
    add: key => { this.className += ' ' + key; },
    remove: key => { this.className = this.className.split(' ').filter(k => k !== key).join(' '); },
  };

  constructor(tag = 'div', cls = '') { super(); this.tagName = tag; this.className = cls; }
  get parentNode() { return this.parentElement; }
  setAttribute(name, value) { this[name] = value; }
  getAttribute(name) { return this[name] ?? null; }
  hasAttribute(name) { return name in this; }
  removeAttribute(name) { delete this[name]; }
  appendChild(node) { this.children.push(node); node.parentElement = this; node.isConnected = true; }
  append(...nodes) { nodes.forEach(node => this.appendChild(node)); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  replaceWith(node) {
    const siblings = this.parentElement.children;
    siblings.splice(siblings.indexOf(this), 1, node);
    node.parentElement = this.parentElement;
    this.parentElement = null;
  }
  set innerHTML(_) { this.replaceChildren(); }
  set textContent(value) { this.childNodes = [{ nodeType: 3, nodeValue: String(value) }]; }
  get textContent() { return this.childNodes?.[0]?.nodeValue ?? ''; }
  contains(node) { return node === this || this.children.some(n => n.contains(node)); }
  matches(s) {
    return s.split(', ').some(part => part.startsWith('.') ? this.classList.contains(part.slice(1))
      : part.startsWith('#') ? this.id === part.slice(1) : this.tagName === part);
  }
  closest(s) { return this.matches(s) ? this : this.parentElement?.closest(s) ?? null; }
  querySelectorAll(s) {
    if (s === '.fp-tp-foot button') return this.querySelector('.fp-tp-foot')?.querySelectorAll('button') ?? [];
    return this.children.flatMap(n => [...(n.matches(s) ? [n] : []), ...n.querySelectorAll(s)]);
  }
  querySelector(s) {
    if (s === 'span:last-child') return this.children.at(-1);
    return this.querySelectorAll(s)[0] ?? null;
  }
  getBoundingClientRect() { return { left: 20, right: 410, top: 20, width: 18, height: 18 }; }
  insertAdjacentElement(position, el) {
    assert.equal(position, 'afterend');
    const siblings = this.parentElement.children;
    siblings.splice(siblings.indexOf(this) + 1, 0, el);
    el.parentElement = this.parentElement;
  }
  click() { if (!this.disabled) this.dispatchEvent(new Event('click')); }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(n => n !== this); }
}

function environment() {
  const window = new EventTarget();
  window.localStorage = { getItem: () => null };
  const document = new ElementStub('document');
  const timers = new Map();
  let nextTimer = 0;
  window.setTimeout = cb => { timers.set(++nextTimer, cb); return nextTimer; };
  window.clearTimeout = id => timers.delete(id);
  window.requestAnimationFrame = window.setTimeout;
  window.cancelAnimationFrame = window.clearTimeout;
  window.getComputedStyle = () => ({});
  document.documentElement = new ElementStub('html');
  document.body = new ElementStub('body');
  document.append(document.documentElement);
  document.documentElement.append(document.body);
  document.getElementById = id => document.querySelector('#' + id);
  document.createElement = tag => new ElementStub(tag);
  const scope = vm.createContext({
    window, document, Event, CustomEvent, Node: { TEXT_NODE: 3 }, Element: ElementStub, HTMLElement: ElementStub,
    clearTimeout: window.clearTimeout, MutationObserver: class { observe() {} disconnect() {} },
    fetch: () => assert.fail('Неожиданный сетевой запрос'),
  });
  const cache = new Map();
  function load(path) {
    if (cache.has(path)) return cache.get(path);
    const file = new URL(path + '.ts', plugins);
    const { code } = transformSync(readFileSync(file, 'utf8'), { loader: 'ts', format: 'cjs', target: 'es2022' });
    const mod = { exports: {} };
    const require = name => load(new URL(name, file).href.slice(plugins.href.length));
    vm.runInContext('(function(module, exports, require){' + code + '\n})', scope)(mod, mod.exports, require);
    cache.set(path, mod.exports);
    return mod.exports;
  }
  return { scope, document, cache, load, timers };
}

// Один настоящий обработчик background.js для всех вкладок, без браузера и сети.
function moduleRuntime(storage) {
  let handler, onConnect;
  const runtime = {
    id: 'test',
    onConnect: { addListener(fn) { onConnect = fn; } },
    connect({ name }) {
      const listeners = new Set();
      const port = {
        name, sender: { id: 'test', url: 'https://forum.exbo.net/' },
        onDisconnect: { addListener(fn) { listeners.add(fn); } },
        onMessage: { addListener(fn) { port.receive = fn; } },
        postMessage(value) { port.receive(value); },
        disconnect() { listeners.forEach(fn => fn()); listeners.clear(); },
      };
      onConnect(port);
      return port;
    },
    onInstalled: { addListener() {} },
    onMessage: { addListener(fn) { handler = fn; } },
    sendMessage(msg, done) {
      handler(structuredClone(msg), { id: 'test', url: 'https://forum.exbo.net/' }, done);
    },
  };
  vm.runInNewContext(readFileSync(new URL('../src/background.js', import.meta.url), 'utf8'), {
    chrome: { runtime, storage },
  });
  return runtime;
}

test('Сбой чтения списка модулей не отменяет набор «Всё выключено» (#178)', async t => {
  for (const mode of ['повтор', 'отказ', 'новый выбор', 'первая установка']) await t.test(mode, async () => {
    const { scope, load, cache } = environment();
    let starts = 0, reads = 0, changed;
    const messages = [];
    const registry = [{ id: 'a', enabledByDefault: true, init() { starts++; } }];
    cache.set('registry', { PLUGIN_REGISTRY: registry, getPluginById: () => registry[0] });
    const selection = enabled => changed({ fpp_enabled_modules: { newValue: { a: enabled } } }, 'local');
    const storage = {
      local: { async get() {
        reads++;
        if (mode === 'первая установка') return {};
        if (mode === 'новый выбор') selection(false);
        if (reads === 1 || mode === 'отказ') throw new Error('Временный отказ');
        return { fpp_enabled_modules: { a: mode === 'новый выбор' } };
      } },
      onChanged: { addListener(fn) { changed = fn; } }
    };
    scope.chrome = { runtime: moduleRuntime(storage), storage };
    const loader = load('pluginLoader').pluginLoader;
    await loader.initAll({ onStatus: message => messages.push(message) });
    assert.equal(starts, mode === 'первая установка' ? 1 : 0);
    assert.equal(loader.getSnapshots()[0].enabled, mode === 'первая установка');
    assert.equal(messages.length, mode === 'отказ' ? 1 : 0);
    if (mode === 'повтор') assert.equal(reads, 2);
    selection(true);
    assert.equal(starts, 1, 'после восстановления доступно включение');
  });
});

test('Отказ раннего переключения модуля учитывает результат загрузки списка (#178)', async t => {
  const cases = [['оба чтения отклонены', null], ['выключен', false], ['включён', true]];
  for (const [title, enabled] of cases) await t.test(title, async () => {
    const { scope, load, cache } = environment();
    const read = Promise.withResolvers(), write = Promise.withResolvers();
    let starts = 0;
    const registry = [{ id: 'a', enabledByDefault: true, init() { starts++; } }];
    cache.set('registry', { PLUGIN_REGISTRY: registry, getPluginById: () => registry[0] });
    scope.chrome = {
      runtime: { id: 'test', sendMessage(_message, done) { write.promise.then(() => done(null)); } },
      storage: { local: { async get() {
        await read.promise;
        if (enabled === null) throw Error('Read failed');
        return { fpp_enabled_modules: { a: enabled } };
      } } },
    };
    const loader = load('pluginLoader').pluginLoader;
    const init = loader.initAll();
    const toggle = loader.setModuleEnabled('a', false);
    await flush();
    read.resolve();
    await init;
    write.resolve();
    assert.equal((await toggle).ok, false);
    assert.equal(starts, enabled ? 1 : 0);
    assert.equal(loader.getSnapshots()[0].enabled, enabled ?? false);
  });
});

test('Раннее включение модуля отменяется до завершения чтения при отказе записи и паузе (#178)', async t => {
  for (const pause of [false, true]) await t.test(pause ? 'пауза' : 'отказ', async () => {
    const { scope, load, cache } = environment();
    const read = Promise.withResolvers();
    let active = false;
    const plugin = { id: 'a', enabledByDefault: false, init(ctx) {
      active = true;
      ctx.onCleanup(() => { active = false; });
    } };
    cache.set('registry', { PLUGIN_REGISTRY: [plugin], getPluginById: () => plugin });
    scope.chrome = {
      runtime: { id: 'test', sendMessage(_message, done) { done(pause ? { ok: true } : null); } },
      storage: { local: { get: () => read.promise } },
    };
    const loader = load('pluginLoader').pluginLoader;
    const init = loader.initAll();
    assert.equal((await loader.setModuleEnabled('a', true)).ok, pause);
    if (pause) loader.setGlobalEnabled(false);
    assert.equal(active, false);
    assert.equal(loader.getSnapshots()[0].enabled, pause);
    read.resolve({ fpp_enabled_modules: { a: pause } });
    await init;
    assert.equal(active, false);
    loader.setGlobalEnabled(true);
    assert.equal(active, pause);
  });
});

test('Глобальная пауза сохраняет выбор, учитывает другую вкладку и не запускает отложенный init', async () => {
  const { scope, load, cache } = environment();
  const live = new Set();
  let starts = 0, writes = 0, disconnected = 0, onChanged;
  const registry = ['a', 'b'].map(id => ({
    id, enabledByDefault: true,
    init(ctx) {
      starts++;
      live.add(id);
      ctx.observeDom(() => {});
      ctx.onCleanup(() => live.delete(id));
    },
    destroy() {},
  }));
  cache.set('registry', { PLUGIN_REGISTRY: registry, getPluginById: id => registry.find(p => p.id === id) });
  const pending = Promise.withResolvers();
  let saved = { fpp_enabled_modules: { a: true, b: false } };
  const storage = {
    local: { get: () => pending.promise, set: async value => { saved = value; writes++; } },
    onChanged: { addListener: fn => { onChanged = fn; } },
  };
  scope.chrome = { runtime: moduleRuntime(storage), storage };
  scope.MutationObserver = class { observe() {} disconnect() { disconnected++; } };
  const loader = load('pluginLoader').pluginLoader;
  const starting = loader.initAll({ globalEnabled: true });
  loader.setGlobalEnabled(false);
  pending.resolve(saved);
  await starting;
  assert.equal(starts, 0);
  assert.equal(loader.getSnapshots()[0].enabled, true);
  loader.setGlobalEnabled(true);
  loader.setGlobalEnabled(true);
  assert.deepEqual([...live], ['a']);
  loader.setGlobalEnabled(false);
  assert.equal(disconnected, 1);
  assert.equal(live.size, 0);
  onChanged({ fpp_enabled_modules: { newValue: { a: false, b: true } } }, 'local');
  assert.equal(live.size, 0);
  loader.setGlobalEnabled(true);
  assert.deepEqual([...live], ['b']);
  assert.equal(starts, 2);
  assert.equal(writes, 0);
  loader.setGlobalEnabled(false);
  await loader.setModuleEnabled('b', true);
  assert.equal(live.size, 0);
  assert.equal(saved.fpp_enabled_modules.b, true);
  await loader.initAll({ globalEnabled: false });
  assert.equal(starts, 2);
  loader.setGlobalEnabled(true);
  loader.setGlobalEnabled(false);
  loader.setGlobalEnabled(true);
  assert.deepEqual([...live], ['a']);
  assert.equal(writes, 1);
});

async function moduleSelectionTabs(useLocks = true, otherTabLocks = useLocks) {
  const listeners = [];
  const locks = new Map();
  const state = { saved: { a: true, b: true, unknown: false }, writes: 0 };
  const storage = {
    local: {
      async get() {
        if (state.readError) throw Error('Read failed');
        return { fpp_enabled_modules: structuredClone(state.saved) };
      },
      async set(value) {
        state.writes++;
        if (state.beforeWrite) await state.beforeWrite(value);
        if (state.writeError) throw Error('Write failed');
        state.saved = structuredClone(value.fpp_enabled_modules);
        for (const listener of listeners) listener({ fpp_enabled_modules: { newValue: state.saved } }, 'local');
      },
    },
    onChanged: { addListener: fn => listeners.push(fn) },
  };
  const runtime = moduleRuntime(storage);
  async function tab(withLocks) {
    const { scope, load, cache } = environment();
    const live = new Set();
    const registry = ['a', 'b'].map(id => ({
      id, enabledByDefault: true,
      init(ctx) { live.add(id); ctx.onCleanup(() => live.delete(id)); },
      destroy() {},
    }));
    cache.set('registry', { PLUGIN_REGISTRY: registry, getPluginById: id => registry.find(p => p.id === id) });
    scope.chrome = { runtime, storage };
    scope.AbortSignal = AbortSignal;
    if (withLocks) scope.navigator = { locks: {
      request(name, options, run) {
        if (state.lockTimeout) return Promise.reject(new DOMException('Lock timeout', 'TimeoutError'));
        const next = (locks.get(name) ?? Promise.resolve()).then(run ?? options);
        locks.set(name, next.catch(() => {}));
        if (state.earlyLockResult) {
          // Firefox может закрыть Web Lock, не дожидаясь Promise из content script.
          return Promise.resolve(undefined);
        }
        return next;
      },
    } };
    const loader = load('pluginLoader').pluginLoader;
    let panel;
    await loader.initAll({ onSelectionChange() {
      panel = Array.from(loader.getSnapshots(), p => p.enabled);
    } });
    return {
      loader, live, panel: () => panel,
      enabled: () => Array.from(loader.getSnapshots(), p => p.enabled),
    };
  }
  const persist = patch => new Promise(resolve => runtime.sendMessage({
    type: 'FP_UPDATE_MODULE_SELECTION', values: { fpp_enabled_modules: patch },
  }, response => resolve(response?.ok === true)));
  return { first: await tab(useLocks), second: await tab(otherTabLocks), persist, state, runtime };
}

test('Стартовый набор ждёт ответ записи при раннем завершении Web Locks в Firefox (#178)', async () => {
  const { first, state, persist } = await moduleSelectionTabs();
  state.earlyLockResult = true;
  const release = Promise.withResolvers();
  state.beforeWrite = () => release.promise;
  let result = 'pending';
  const saved = first.loader.setModuleSelection(['a'], persist).then(ok => { result = ok; });
  await flush();
  assert.equal(state.writes, 1);
  assert.equal(result, 'pending');
  release.resolve();
  await saved;
  assert.equal(result, true);
  assert.deepEqual(first.enabled(), [true, false]);
  state.writeError = true;
  assert.equal(await first.loader.setModuleSelection([], persist), false);
  assert.equal(state.writes, 2);
});

test('Две вкладки сохраняют разные модули одновременно и не теряют неизвестные ключи', async () => {
  for (const useLocks of [true, false]) {
    const { first, second, state } = await moduleSelectionTabs(useLocks);
    const results = await Promise.all([
      first.loader.setModuleEnabled('a', false), second.loader.setModuleEnabled('b', false),
    ]);
    assert.ok(results.every(r => r.ok));
    assert.deepEqual(state.saved, { a: false, b: false, unknown: false });
    assert.equal(state.writes, 2);
    for (const tab of [first, second]) {
      assert.deepEqual(tab.enabled(), [false, false]);
      assert.equal(tab.live.size, 0);
    }
  }
});

test('Панель другой вкладки читает выбор только после обновления состояния модулей', async () => {
  const { first, second } = await moduleSelectionTabs(false);
  await first.loader.setModuleEnabled('b', false);
  assert.deepEqual(second.panel(), [true, false]);
  await first.loader.setModuleEnabled('b', true);
  assert.deepEqual(second.panel(), [true, true]);
});

test('Без Web Locks медленная запись не затирает выбор другой вкладки и шаг обучения', { timeout: 2000 }, async () => {
  for (const group of [false, true]) {
    for (const otherTabLocks of [false, true]) {
      const { first, second, state } = await moduleSelectionTabs(false, otherTabLocks);
      const saving = Promise.withResolvers();
      const release = Promise.withResolvers();
      state.beforeWrite = async () => {
        if (state.writes === 1) {
          saving.resolve();
          await release.promise;
        }
      };
      const a = group
        ? first.loader.setModuleSelection([], undefined, ['a'])
        : first.loader.setModuleEnabled('a', false).then(result => result.ok);
      await saving.promise;
      const b = second.loader.setModuleEnabled('b', false);
      await flush();
      assert.equal(state.writes, 1);
      release.resolve();
      assert.equal(await a, true);
      assert.equal((await b).ok, true);
      assert.equal(state.writes, 2);
      assert.deepEqual(state.saved, { a: false, b: false, unknown: false });
      for (const tab of [first, second]) assert.deepEqual(tab.enabled(), [false, false]);
    }
  }
});

test('Поздний ответ на переключение не скрывает более свежий выбор того же модуля', { timeout: 2000 }, async () => {
  const { first, second, state, runtime } = await moduleSelectionTabs(false);
  const pending = Promise.withResolvers();
  const send = runtime.sendMessage;
  runtime.sendMessage = (msg, reply) => send(msg, result => pending.resolve(() => reply(result)));
  const off = first.loader.setModuleEnabled('a', false);
  const respond = await pending.promise;
  runtime.sendMessage = send;
  assert.equal((await second.loader.setModuleEnabled('a', true)).ok, true);
  respond();
  assert.equal((await off).ok, true);
  assert.equal(state.saved.a, true);
  for (const tab of [first, second]) {
    assert.deepEqual(tab.enabled(), [true, true]);
    assert.equal(tab.live.has('a'), true);
  }
});

test('Выбор группы и переключатели упорядочены между вкладками и внутри одной вкладки', { timeout: 2000 }, async () => {
  const { first, second, state, persist } = await moduleSelectionTabs();
  const saving = Promise.withResolvers();
  const release = Promise.withResolvers();
  const group = first.loader.setModuleSelection([], async patch => {
    assert.deepEqual(structuredClone(patch), { a: false });
    saving.resolve();
    await release.promise;
    return persist(patch);
  }, ['a']);
  await saving.promise;
  const single = second.loader.setModuleEnabled('b', false);
  await flush();
  const writesDuringSelection = state.writes;
  release.resolve();
  assert.equal(await group, true);
  assert.equal((await single).ok, true);
  assert.equal(writesDuringSelection, 0);
  assert.deepEqual(state.saved, { a: false, b: false, unknown: false });
  const ordered = await Promise.all([
    first.loader.setModuleEnabled('a', true),
    first.loader.setModuleSelection(['b'], persist),
    first.loader.setModuleEnabled('a', true),
  ]);
  assert.ok(ordered[0].ok && ordered[1] && ordered[2].ok);
  assert.deepEqual(state.saved, { a: true, b: true, unknown: false });
  assert.deepEqual(second.enabled(), [true, true]);
});

test('Стартовый набор и отключение функций сохраняются вместе с картой и меткой вкладки', { timeout: 2000 }, async () => {
  const { first, second, state, runtime } = await moduleSelectionTabs(false);
  const ctx = vm.createContext({
    ONBOARDING_KEY: 'forumPlusOnboardingPending', SETTINGS_KEY: 'exboQrSettings', WRITE_META_KEY: 'forumPlusWriteMeta',
    settingsStorageUpdatedAt: 0, TAB_WRITE_TOKEN: 'tab', writeSeqCounter: 0, pendingSelfWriteByKey: {},
    sendBgMessage: msg => new Promise(resolve => runtime.sendMessage(msg, resolve)),
  });
  const source = file => readFileSync(new URL('../content/' + file + '.ts', plugins), 'utf8');
  vm.runInContext(source('storage-self-write-tracking') + '\n' + source('storage-access') + '\n' +
    source('theme-panel/panel-actions-and-backup').split('var disableEnhancementsButton')[0], ctx);
  const saved = [];
  const release = Promise.withResolvers();
  state.beforeWrite = async value => {
    saved.push(structuredClone(value));
    if (saved.length === 1) await release.promise;
  };
  const select = (ids, stage) => first.loader.setModuleSelection(ids, async patch => {
    const result = await ctx.saveForumModuleSelection({
      exboQrSettings: {}, forumPlusThemeGradient: { enabled: false }, fpp_global_enabled: true, fpp_enabled_modules: patch,
    }, stage, Boolean(stage));
    return stage ? result.applied : result.ok;
  });
  const starter = select(['a'], 'guide-pending');
  await flush();
  const single = second.loader.setModuleEnabled('b', true);
  await flush();
  assert.equal(saved.length, 1);
  release.resolve();
  assert.equal(await starter, true);
  assert.equal((await single).ok, true);
  assert.deepEqual(state.saved, { a: true, b: true, unknown: false });
  assert.equal(saved[0].forumPlusOnboardingPending, 'guide-pending');
  assert.equal(saved[0]['fpp_mod_exbo-quick-reaction_settings'].showQuickReplyButton, false);
  assert.equal(await select([]), true);
  assert.deepEqual(state.saved, { a: false, b: false, unknown: false });
  assert.equal(saved.length, 3);
  for (const payload of [saved[0], saved[2]]) {
    assert.equal(payload.forumPlusWriteMeta.tabId, 'tab');
    assert.ok(payload.forumPlusWriteMeta.keys.includes('fpp_enabled_modules'));
    assert.ok(payload.exboQrSettings.storageUpdatedAt > 0);
    assert.equal(payload.fpp_global_enabled, true);
  }
});

test('Отказ чтения или записи откатывает выбор и работу модуля, очередь продолжает работать', async () => {
  const { first, second, state } = await moduleSelectionTabs();
  state.readError = true;
  assert.equal((await first.loader.setModuleEnabled('a', false)).ok, false);
  assert.equal(state.writes, 0);
  assert.equal(first.live.has('a'), true);
  state.readError = false;
  assert.equal((await first.loader.setModuleEnabled('a', false)).ok, true);
  state.writeError = true;
  assert.equal((await first.loader.setModuleEnabled('a', true)).ok, false);
  assert.equal((await first.loader.setModuleEnabled('b', false)).ok, false);
  assert.deepEqual(state.saved, { a: false, b: true, unknown: false });
  for (const tab of [first, second]) {
    assert.deepEqual(tab.enabled(), [false, true]);
    assert.deepEqual([...tab.live], ['b']);
  }
  state.writeError = false;
  assert.equal((await first.loader.setModuleEnabled('a', true)).ok, true);
  assert.deepEqual(second.enabled(), [true, true]);
});

test('Недоступность background не приводит к прямой записи без блокировки', async () => {
  const { first, state, runtime } = await moduleSelectionTabs(false);
  const send = runtime.sendMessage;
  runtime.sendMessage = () => { throw Error('Extension context invalidated'); };
  assert.equal((await first.loader.setModuleEnabled('a', false)).ok, false);
  assert.equal(await first.loader.setModuleSelection([], undefined, ['b']), false);
  assert.equal(state.writes, 0);
  assert.deepEqual(first.enabled(), [true, true]);
  runtime.sendMessage = send;
  assert.equal(await first.loader.setModuleSelection([], undefined, ['b']), true);
  assert.deepEqual(state.saved, { a: true, b: false, unknown: false });
});

test('Таймаут блокировки и ошибка сохранения группы не вызывают повторной записи вне блокировки', async () => {
  const { first, state } = await moduleSelectionTabs();
  state.lockTimeout = true;
  assert.equal((await first.loader.setModuleEnabled('b', false)).ok, false);
  assert.equal(state.writes, 0);
  assert.deepEqual(first.enabled(), [true, true]);
  state.lockTimeout = false;
  let attempts = 0;
  const ok = await first.loader.setModuleSelection([], async () => {
    attempts++;
    throw Error('Write failed');
  });
  assert.equal(ok, false);
  assert.equal(attempts, 1);
  assert.equal((await first.loader.setModuleEnabled('b', false)).ok, true);
});

test('Превью не дублирует запись при потере ответа моста', async () => {
  const { scope, load, timers, document } = environment();
  const requests = [];
  document.addEventListener('fpp-qr:request', e => requests.push(JSON.parse(e.detail).action));
  scope.fetch = async (_, options) => { requests.push(options.method); return { ok: true }; };
  const pending = load('thread-preview/bridge').togglePreviewPostReaction('1', '2');
  for (const fn of timers.values()) fn();
  const response = await pending;
  assert.equal(response.uncertain, true);
  assert.deepEqual(requests, ['react']);
});

function reactionBridge({ save, find, request }) {
  const post = { save, userReaction: () => null };
  const ctx = vm.createContext({
    window: { app: { store: { find }, session: { user: {} }, request }, location: { origin: 'https://forum.exbo.net' } },
    getPostModel: () => post,
    isCommentPostModel: () => true,
    extractReactionId: value => value,
  });
  vm.runInContext(readFileSync(new URL('../page-bridge/react-execution.ts', plugins), 'utf8'), ctx);
  return () => ctx.handleReact({ postId: '23', reactionId: '4', trigger: 'button' });
}

test('После потери ответа post.save мост проверяет состояние без повторного PATCH', async () => {
  for (const persisted of [false, true]) {
    let writes = 0, reads = 0;
    const react = reactionBridge({
      save() { writes++; return Promise.reject(Error('offline')); },
      request() { writes++; },
      find() {
        reads++;
        if (!persisted) throw Error('offline');
        return { userReaction: () => '4' };
      },
    });
    const result = await react();
    assert.equal(result.ok, persisted);
    if (!persisted) assert.equal(result.uncertain, true);
    assert.equal(writes, 1);
    assert.equal(reads, 1);
  }
});

test('Прямой PATCH без модели save не повторяется при сбое сервера', async () => {
  let writes = 0;
  const react = reactionBridge({
    request({ method }) {
      assert.equal(method, 'PATCH');
      writes++;
      return Promise.reject({ status: 503 });
    },
  });
  const result = await react();
  assert.equal(result.status, 503);
  assert.equal(result.uncertain, true);
  assert.equal(writes, 1);
});

test('Мост повторяет запрос после явного отказа сессии один раз, при 429 сразу останавливается', async () => {
  for (const status of [419, 401, 403, 429]) {
    let writes = 0;
    const react = reactionBridge({ save() { writes++; throw { status }; } });
    const result = await react();
    assert.equal(result.ok, false);
    assert.equal(result.status, status);
    assert.equal(writes, status === 429 ? 1 : 2);
  }
});

test('Повторный выбор QoL включает превью тем и сохраняет параметры карточки (#178)', async () => {
  const { runtime, data, writes } = qrSelectionContext();
  const key = 'fpp_mod_thread-preview_settings';
  const options = { triggerMode: 'hover', hoverDelayMs: 480, showImages: false, showReactions: false };
  data[key] = { ...options, enabled: false };
  const choose = (includesQol, keep = false) => new Promise(resolve => runtime.sendMessage({
    type: 'FP_SAVE_STARTER_SELECTION', stage: 'complete', includesQol, reselect: true,
    values: keep ? null : { fpp_enabled_modules: { 'thread-preview': includesQol } },
  }, resolve));
  assert.ok((await choose(false, true)).applied);
  assert.ok((await choose(false)).applied);
  assert.equal(data[key].enabled, false);
  assert.ok((await choose(true)).applied);
  assert.equal(writes.length, 3);
  assert.deepEqual(data[key], { ...options, enabled: true });
  assert.equal(writes[2].fpp_enabled_modules['thread-preview'], true);
});

test('Переключатели превью не отменяют выбор QoL и правки соседней вкладки (#178)', async t => {
  for (const mode of ['поздняя загрузка', 'правка карточки', 'отказ записи']) await t.test(mode, async () => {
    const { scope, load, cache } = environment();
    const read = Promise.withResolvers(), key = 'fpp_mod_thread-preview_settings';
    let panel, current, save, changed, notices = 0;
    let data = { enabled: false, hoverDelayMs: 480 };
    const storage = {
      local: {
        async get() { const snapshot = { [key]: data }; await read.promise; return snapshot; },
        async set(values) {
          if (mode === 'отказ записи') throw Error('QUOTA_BYTES');
          data = values[key];
          changed({ [key]: { newValue: data } }, 'local');
        },
      },
      onChanged: { addListener(fn) { changed = fn; }, removeListener() {} },
    };
    scope.chrome = { runtime: moduleRuntime(storage), storage };
    cache.set('thread-preview/panel', { renderThreadPreviewPanel(_container, value, persist) {
      current = value;
      save = persist;
    } });
    const plugin = load('thread-preview/index').threadPreviewPlugin;
    plugin.init({
      storage: load('pluginStorage').createPluginStorage('thread-preview'),
      onCleanup() {}, registerStyle() {}, registerPanel(value) { panel = value; }, notify() { notices++; },
      refreshPanel() { panel.render({}); }, observeDom() { return () => {}; },
    });
    try {
      if (mode === 'поздняя загрузка') {
        data = { enabled: true, hoverDelayMs: 520 };
        changed({ [key]: { newValue: data } }, 'local');
      }
      read.resolve();
      await flush();
      if (mode === 'правка карточки') {
        // Набор записан в соседней вкладке, уведомление ещё в пути.
        data = { enabled: true, hoverDelayMs: 520 };
        await save({ showImages: false });
        assert.equal(data.showImages, false);
      }
      if (mode === 'отказ записи') {
        await save({ enabled: true });
        assert.equal(notices, 1);
      }
      assert.equal(current.enabled, mode !== 'отказ записи');
      assert.equal(current.hoverDelayMs, mode === 'отказ записи' ? 480 : 520);
    } finally { plugin.destroy(); }
  });
});

test('Временный отказ и поздний ответ не включают отключённое превью (#178)', async t => {
  for (const mode of ['повтор', 'двойной отказ', 'поздний ответ', 'закрытие', 'первая установка']) await t.test(mode, async () => {
    const { scope, load, cache } = environment();
    const key = 'fpp_mod_thread-preview_settings';
    const gate = Promise.withResolvers();
    let reads = 0, panel, current, changed, notices = 0;
    const storage = {
      local: { async get() {
        reads++;
        if (mode === 'первая установка') return {};
        if (reads === 1 || mode === 'двойной отказ') throw Error('Read failed');
        await gate.promise;
        return { [key]: { enabled: mode !== 'повтор', showImages: false, showReactions: false } };
      } },
      onChanged: { addListener(fn) { changed = fn; }, removeListener() {} },
    };
    scope.chrome = { runtime: moduleRuntime(storage), storage };
    cache.set('thread-preview/panel', { renderThreadPreviewPanel(_container, value) { current = value; } });
    const plugin = load('thread-preview/index').threadPreviewPlugin;
    plugin.init({
      storage: load('pluginStorage').createPluginStorage('thread-preview'),
      onCleanup() {}, registerStyle() {}, registerPanel(value) { panel = value; }, notify() { notices++; },
      refreshPanel() { panel.render({}); }, observeDom() { return () => {}; },
    });
    try {
      await flush();
      if (mode === 'закрытие') plugin.destroy();
      if (mode === 'поздний ответ') changed({ [key]: { newValue: { enabled: false, hoverDelayMs: 480 } } }, 'local');
      gate.resolve();
      await flush();
      if (mode === 'закрытие') { assert.equal(current, undefined); return; }
      panel.render({});
      assert.equal(current.enabled, mode === 'первая установка');
      assert.equal(notices, mode === 'двойной отказ' ? 1 : 0);
      if (mode === 'повтор') {
        assert.equal(current.showImages, false);
        assert.equal(current.showReactions, false);
      }
      if (mode === 'поздний ответ') assert.equal(current.hoverDelayMs, 480);
    } finally { gate.resolve(); plugin.destroy(); }
  });
});

async function previewFixture({ realBridge = false } = {}) {
  const env = environment();
  const { load, document, cache } = env;
  let changed, mutations, clones = 0, scans = 0;
  env.scope.chrome = { storage: { onChanged: { addListener(fn) { changed = fn; }, removeListener() {} } } };
  const syncSettings = value => changed({ 'fpp_mod_thread-preview_settings': { newValue: value } }, 'local');
  const rows = ['1', '2'].map(id => {
    const row = new ElementStub('div', 'DiscussionListItem');
    const title = new ElementStub('h3');
    title.cloneNode = () => { clones++; return new ElementStub('h3'); };
    const link = new ElementStub('a');
    link.href = '/d/' + id;
    row.querySelector = s => s.startsWith('a.DiscussionListItem-main') ? link
      : s.startsWith('.DiscussionListItem-title') ? title : ElementStub.prototype.querySelector.call(row, s);
    return row;
  });
  document.body.append(...rows);
  document.querySelectorAll = s => {
    if (s.startsWith('.DiscussionListItem,')) scans++;
    return ElementStub.prototype.querySelectorAll.call(document, s);
  };
  const pending = [];
  if (realBridge) cache.set('quick-reaction/sandboxBridge', { callBridge: async () => null });
  else cache.set('thread-preview/bridge', {
    prepareReactionCatalog: () => null,
    fetchThreadPreview: async id => ({
      discussionId: id, firstPostId: id, title: 'Тема', authorName: 'TestAuthor', canReact: true,
      reactionCounts: { 1: 2 }, images: [],
    }),
    getCachedReactionCatalog: () => [{ id: '1', enabled: true }],
    invalidatePreviewCache() {}, updateCachedPreviewReaction() {},
    togglePreviewPostReaction(id) {
      const deferred = Promise.withResolvers();
      pending.push({ id, ...deferred });
      return deferred.promise;
    },
  });
  const plugin = load('thread-preview/index').threadPreviewPlugin;
  plugin.init({
    storage: { prefix: 'fpp_mod_thread-preview_', get: async () => ({}), getOrNull: async () => ({}) },
    onCleanup() {}, registerStyle() {}, registerPanel() {}, refreshPanel() {},
    observeDom(fn) { mutations = fn; return () => {}; },
  });
  await flush();
  const open = async i => { rows[i].querySelector('.fp-tp-feed-btn').click(); await flush(); };
  return { ...env, rows, open, pending, mutations, syncSettings, counts: () => ({ clones, scans }) };
}

async function previewCatalogFixture() {
  const env = await previewFixture({ realBridge: true });
  const { scope, document, cache } = env;
  const gate = Promise.withResolvers();
  const calls = [];
  scope.window.location = { origin: 'https://forum.exbo.net' };
  scope.AbortSignal = AbortSignal;
  scope.DOMParser = class { parseFromString() { return { body: {} }; } };
  const reply = data => ({ ok: true, json: async () => ({ data }) });
  scope.fetch = async url => {
    const path = new URL(url).pathname;
    calls.push(path);
    if (path === '/api/reactions') return gate.promise;
    const id = path.split('/').at(-1);
    if (path.startsWith('/api/discussions/')) {
      return reply({ id, attributes: { title: 'Тема ' + id }, relationships: { firstPost: { data: { id } } } });
    }
    return reply({ id, attributes: { reactionCounts: { cat: Number(id) }, userReactionIdentifier: 'cat' } });
  };
  const finish = async () => {
    gate.resolve(reply([{ id: '42', attributes: { identifier: 'cat', display: '🐈', type: 'emoji' } }]));
    await flush();
  };
  const pill = () => document.querySelector('.fp-tp-react-pill');
  const catalogs = () => calls.filter(path => path === '/api/reactions').length;
  return { ...env, gate, finish, catalogs, pill, bridge: cache.get('quick-reaction/sandboxBridge') };
}

test('Превью показывает пост до загрузки реакций, поздний каталог обновляет только текущую тему (#218)', async () => {
  const { document, open, finish, catalogs, pill, bridge } = await previewCatalogFixture();
  await open(0);
  assert.ok(!document.querySelector('.fp-tp-status'));
  assert.equal(pill(), null);
  await open(1);
  const body = document.querySelector('.fp-tp-body');
  body.scrollTop = 137;
  assert.equal(catalogs(), 1);
  await finish();
  assert.equal(document.querySelector('.fp-tp-title').textContent, 'Тема 2');
  assert.equal(document.querySelector('.fp-tp-body'), body);
  assert.equal(body.scrollTop, 137);
  assert.equal(pill().title, 'Реакция :cat: (2)');
  assert.ok(pill().classList.contains('is-active'));
  await open(0);
  assert.equal(pill().title, 'Реакция :cat: (1)');
  assert.equal(catalogs(), 1);
  let reaction;
  bridge.callBridge = async (type, data) => { reaction = [type, data.postId, data.reactionId]; return { ok: false }; };
  pill().click();
  assert.deepEqual(reaction, ['react', '1', '42']);
  await flush();
});

test('Отложенный каталог различает ID, имя и неизвестный код без изменения исходных данных (#218)', () => {
  const { load } = environment();
  const { resolvePreviewReactions } = load('thread-preview/sanitize');
  const raw = { reactionCounts: { cat: 1, 42: 2, other: 4 }, userReaction: 'cat' };
  const catalog = [{ id: '42', identifier: 'cat' }, { id: '77', identifier: '42' }];
  const resolved = resolvePreviewReactions(raw, catalog);
  assert.deepEqual({ ...resolved.reactionCounts }, { 42: 3, other: 4 });
  assert.equal(resolved.userReaction, '42');
  assert.equal(resolvePreviewReactions(resolved, catalog).userReaction, '42');
  assert.equal(raw.userReaction, 'cat');
  assert.equal(raw.reactionCounts.cat, 1);
});

test('При выключенных реакциях превью не запрашивает каталог, поздний ответ не возвращает кнопки (#218)', async () => {
  const { document, open, syncSettings, catalogs, finish, pill } = await previewCatalogFixture();
  syncSettings({ showReactions: false });
  await open(0);
  assert.equal(catalogs(), 0);
  const body = document.querySelector('.fp-tp-body');
  syncSettings({});
  assert.equal(catalogs(), 1);
  syncSettings({ showReactions: false });
  await finish();
  assert.equal(pill(), null);
  syncSettings({});
  assert.equal(pill().title, 'Реакция :cat: (1)');
  assert.equal(document.querySelector('.fp-tp-body'), body);
  assert.equal(catalogs(), 1);
});

test('При отказе каталога превью сохраняет пост, повторное открытие позволяет догрузить реакции (#218)', async () => {
  const { scope, document, open, gate, catalogs, pill } = await previewCatalogFixture();
  await open(0);
  const body = document.querySelector('.fp-tp-body');
  gate.reject(new Error('offline'));
  await flush();
  assert.equal(document.querySelector('.fp-tp-body'), body);
  assert.ok(document.querySelector('.fp-tp-foot'));
  assert.equal(catalogs(), 1);
  scope.fetch = async url => {
    assert.ok(url.endsWith('/api/reactions'));
    return { ok: true, json: async () => ({ data: [{ id: '42', attributes: { identifier: 'cat' } }] }) };
  };
  await open(0);
  assert.equal(pill().title, 'Реакция :cat: (1)');
  assert.ok(pill().classList.contains('is-active'));
});

test('Ошибку чтения первого поста нельзя принять за пустой пост, повторное открытие делает новый запрос (#218)', async () => {
  const { scope, document, open, finish, pill } = await previewCatalogFixture();
  const fetch = scope.fetch;
  let posts = 0;
  scope.fetch = url => url.includes('/api/posts/') && ++posts === 1 ? { ok: false, status: 503 } : fetch(url);
  await finish();
  await open(0);
  assert.ok(document.querySelector('.fp-tp-err'));
  assert.ok(!document.querySelector('.fp-tp-status'));
  assert.ok(!document.querySelector('.fp-tp-meta'));
  assert.ok(!document.querySelector('.fp-tp-add-btn'));
  await open(0);
  assert.equal(posts, 2);
  assert.ok(!document.querySelector('.fp-tp-err'));
  assert.equal(pill().title, 'Реакция :cat: (1)');
});

test('Если первый пост уже пришёл вместе с темой, превью использует его при сбое отдельного запроса (#218)', async () => {
  const { scope, document, open, finish, pill } = await previewCatalogFixture();
  const fetch = scope.fetch;
  scope.fetch = url => {
    if (url.includes('/api/posts/')) throw new Error('offline');
    if (!url.includes('/api/discussions/')) return fetch(url);
    return { ok: true, json: async () => ({
      data: { id: '1', relationships: { firstPost: { data: { id: '57' } } } },
      included: [{ type: 'posts', id: '57', attributes: { reactionCounts: { cat: 2 }, canReact: false } }],
    }) };
  };
  await finish();
  await open(0);
  assert.ok(!document.querySelector('.fp-tp-err'));
  assert.equal(pill().title, 'Реакция :cat: (2)');
  assert.equal(pill().disabled, true);
});

test('Открытая карточка следует за видимой областью при повороте, закрытие снимает отложенный пересчёт (#140)', () => {
  const { scope, document, load, timers } = environment();
  const viewport = Object.assign(new EventTarget(), { width: 414, height: 779, offsetLeft: 0, offsetTop: 0 });
  scope.window.visualViewport = viewport;
  const anchor = new ElementStub('button');
  document.body.append(anchor);
  anchor.getBoundingClientRect = () => ({ top: 740, left: 510, right: 555, width: 45 });
  const controller = load('thread-preview/cardRenderer').createPreviewCardController({});
  controller.showLoading(anchor, '777', 'Заголовок', '/d/777');
  const card = document.getElementById('fp-thread-preview-card');
  Object.defineProperties(card, {
    offsetHeight: { get: () => Math.min(520, parseInt(card.style.maxHeight)) },
    offsetWidth: { get: () => Math.min(440, parseInt(card.style.maxWidth)) }
  });
  const resize = (width, height, x, y) => {
    Object.assign(viewport, { width, height, offsetLeft: x, offsetTop: y });
    viewport.dispatchEvent(new Event('resize'));
    scope.window.dispatchEvent(new Event('resize'));
    assert.equal(timers.size, 1);
    const [frame] = timers.values();
    timers.clear();
    frame();
    const top = parseInt(card.style.top), left = parseInt(card.style.left);
    assert.ok(left >= x && left + card.offsetWidth <= x + width);
    assert.ok(top >= y && top + card.offsetHeight <= y + height);
  };
  resize(414, 779, 0, 0);
  resize(868, 297, 0, 0);
  resize(335, 400, 18, 30);
  viewport.dispatchEvent(new Event('scroll'));
  controller.destroy();
  assert.equal(timers.size, 0);
  scope.window.dispatchEvent(new Event('resize'));
  assert.equal(timers.size, 0);
});

test('Подсказка кнопки закрепления в превью всегда называет следующее действие (#175)', async () => {
  const { open, document } = await previewFixture();
  await open(0);
  const pin = document.querySelector('.fp-tp-icon-btn');
  for (const pinned of [false, true, false]) {
    const title = pinned ? 'Открепить превью' : 'Закрепить превью';
    assert.equal(pin.classList.contains('is-pinned'), pinned);
    assert.equal(pin.title, title);
    assert.equal(pin.getAttribute('aria-label'), title);
    pin.click();
  }
});

test('Открытая карточка применяет настройки фото и реакций из другой вкладки без замены смайлов (#175)', async () => {
  const { open, document, cache, pending, syncSettings } = await previewFixture();
  const bridge = cache.get('thread-preview/bridge');
  const data = await bridge.fetchThreadPreview('1');
  bridge.fetchThreadPreview = async () => ({ ...data, bodyHtml: 'image', images: [{ src: 'test.png' }] });
  stubPreviewImage(document);
  await open(0);
  const body = document.querySelector('.fp-tp-body');
  const smile = new ElementStub('img', 'fp-7tv-emote');
  body.append(smile);
  const photo = () => document.querySelector('.fp-tp-img-wrap');
  const pill = () => document.querySelector('.fp-tp-react-pill');
  assert.ok(photo());
  document.querySelector('.fp-tp-add-btn').click();
  const old = pill();
  syncSettings({ showImages: false, showReactions: false });
  assert.equal(photo(), null);
  assert.equal(pill(), null);
  old.click();
  assert.equal(pending.length, 0);
  document.documentElement.classList.add('fp-media-lightbox-on');
  syncSettings({});
  assert.equal(photo().disabled, false);
  assert.equal(document.querySelector('.fp-tp-picker').hidden, true);
  pill().click();
  syncSettings({ showReactions: false });
  pending[0].resolve({ ok: true });
  await flush();
  assert.equal(pill(), null);
  assert.ok(photo());
  syncSettings({ showImages: false });
  assert.equal(pill().disabled, false);
  assert.equal(photo(), null);
  assert.equal(document.querySelector('.fp-7tv-emote'), smile);
  syncSettings({ enabled: false });
  syncSettings({});
  assert.equal(document.querySelector('.fp-tp-body'), null);
});

test('Увеличение медиа не закрывает превью темы по таймеру ухода мыши (#217)', async () => {
  const { document, timers, open } = await previewFixture();
  const viewer = new ElementStub();
  viewer.id = 'forumplus-media-lightbox';
  viewer.hidden = true;
  document.body.append(viewer);
  await open(0);
  const card = document.getElementById('fp-thread-preview-card');
  const leave = () => card.dispatchEvent(Object.assign(new Event('pointerleave'), { pointerType: 'mouse' }));
  const runTimers = () => {
    const queued = [...timers.values()];
    timers.clear();
    queued.forEach(fn => fn());
  };
  leave();
  viewer.hidden = false;
  runTimers();
  assert.equal(card.hidden, false);
  leave();
  viewer.hidden = true;
  runTimers();
  assert.equal(card.hidden, false);
  leave();
  runTimers();
  assert.equal(card.hidden, true);
});

test('При реакции превью сохраняет прокрутку и смайл, но заменяет изменённое сообщение (#217)', async () => {
  const { open, document, pending, cache } = await previewFixture();
  const bridge = cache.get('thread-preview/bridge');
  const current = await bridge.fetchThreadPreview('1');
  const body = () => document.querySelector('.fp-tp-body');
  const react = () => document.querySelector('.fp-tp-react-pill').click();
  await open(0);
  const original = body();
  const smile = new ElementStub('img', 'fp-7tv-emote');
  original.append(smile);
  original.scrollTop = 395;
  const checkReading = () => {
    assert.ok(body() === original);
    assert.equal(body().scrollTop, 395);
    assert.equal(body().querySelector('.fp-7tv-emote'), smile);
    assert.equal(document.querySelectorAll('.fp-tp-foot').length, 1);
  };
  react();
  checkReading();
  pending[0].resolve({ ok: false, error: 'Ошибка' });
  await flush();
  checkReading();
  assert.ok(document.querySelector('.fp-tp-err'));
  react();
  assert.equal(document.querySelector('.fp-tp-err'), null);
  bridge.fetchThreadPreview = async () => ({ ...current, replyCount: 17, reactionCounts: { 1: 3 }, userReaction: '1' });
  pending[1].resolve({ ok: true });
  await flush();
  checkReading();
  assert.match(document.querySelector('.fp-tp-meta').querySelector('span:last-child').textContent, /17/);
  assert.ok(document.querySelector('.fp-tp-react-pill').classList.contains('is-active'));
  react();
  bridge.fetchThreadPreview = async () => ({ ...current, plainExcerpt: 'Новый текст' });
  pending[2].resolve({ ok: true });
  await flush();
  assert.notEqual(body(), original);
  assert.equal(body().querySelector('p').textContent, 'Новый текст');
  const updated = body();
  react();
  bridge.fetchThreadPreview = async () => ({ ...current, plainExcerpt: 'Новый текст', firstPostId: '44' });
  pending[3].resolve({ ok: true });
  await flush();
  assert.notEqual(body(), updated);
});

test('Успех и отказ снова разрешают реакции, ответ другой темы не меняет открытую карточку', async () => {
  const { document, open, pending } = await previewFixture();
  const pill = () => document.querySelector('.fp-tp-react-pill');
  await open(0);
  pill().click();
  assert.equal(pill().disabled, true);
  pending[0].resolve({ ok: true });
  await flush();
  assert.equal(pill().disabled, false);
  document.querySelector('.fp-tp-add-btn').click();
  document.querySelector('.fp-tp-pick-btn').click();
  pending[1].resolve({ ok: false });
  await flush();
  assert.equal(pill().disabled, false);
  pill().click();
  await open(1);
  assert.equal(pill().disabled, false);
  pill().click();
  pending[2].resolve({ ok: false, error: 'Ошибка из первой темы' });
  await flush();
  assert.equal(pill().disabled, true);
  assert.ok(!document.querySelector('.fp-tp-err'));
  pending[3].resolve({ ok: true });
  await flush();
  assert.equal(pill().disabled, false);
  assert.deepEqual(pending.map(p => p.id), ['1', '1', '1', '2']);
});

test('Превью темы сохраняет sub с ID смайла 7TV без исходных атрибутов (#175)', () => {
  const { scope, document, load } = environment();
  const id = '01JZ54YA1PWPA4H1V7X5NAHK5G';
  const text = nodeValue => ({ nodeType: 3, nodeValue });
  const sub = Object.assign(new ElementStub('SUB'), { nodeType: 1, childNodes: [text(id)], className: 'foreign' });
  const root = { childNodes: [text(':7tv'), sub, text('BLYA:')] };
  scope.DOMParser = class { parseFromString() { return { body: { firstElementChild: root } }; } };
  let wrapper;
  document.implementation = { createHTMLDocument: () => ({
    createElement(tag) {
      const el = new ElementStub(tag);
      wrapper ??= el;
      return el;
    },
    createTextNode: text
  }) };
  load('thread-preview/sanitize').sanitizePostHtmlForPreview(':7tv<sub class="foreign">' + id + '</sub>BLYA:');
  const [before, clean, after] = wrapper.children;
  assert.deepEqual([before.nodeValue, clean.tagName, clean.className, clean.children[0].nodeValue, after.nodeValue],
    [':7tv', 'sub', '', id, 'BLYA:']);
});

function stubPreviewImage(document) {
  document.createComment = () => new ElementStub('comment');
  const create = document.createElement;
  document.createElement = tag => {
    const node = create(tag);
    Object.defineProperty(node, 'innerHTML', { set(html) {
      this.replaceChildren();
      if (html === 'image') this.appendChild(new ElementStub('button', 'fp-tp-img-wrap'));
    } });
    return node;
  };
}

test('Превью без firstPost передаёт просмотрщику реальный номер поста либо скрывает переход (#119)', () => {
  const { scope, document, load } = environment();
  scope.DOMParser = class { parseFromString() { return { body: {} }; } };
  const { parseFlarumDiscussionJsonApi } = load('thread-preview/sanitize');
  const controller = load('thread-preview/cardRenderer').createPreviewCardController({});
  const anchor = new ElementStub('button');
  document.body.append(anchor);
  document.documentElement.classList.add('fp-media-lightbox-on');
  let opened;
  scope.window.__FPP_OPEN_LIGHTBOX__ = items => { opened = items[0]; };
  stubPreviewImage(document);
  for (const [number, expected] of [[4, 4], ['12', 12], [undefined, null], [0, null], [1.5, null]]) {
    const data = parseFlarumDiscussionJsonApi({
      data: { id: '23', relationships: { posts: { data: [{ id: '315' }] } } },
      included: [{ type: 'posts', id: '315', attributes: { number } }]
    }, null, 'https://forum.exbo.net', 'Тема', '/d/23');
    controller.showLoading(anchor, '23', 'Тема', '/d/23');
    controller.showData({ ...data, bodyHtml: 'image', images: [{ src: 'test.png' }] }, { showImages: true });
    opened = null;
    document.querySelector('.fp-tp-img-wrap').click();
    assert.deepEqual([opened.discussionId, opened.postId, opened.postNumber], ['23', '315', expected]);
  }
  controller.destroy();
});

test('Превью оставляет счётчики видимыми при canReact:false и учитывает смену прав после отправки', async () => {
  const { scope, document, load, cache, open, pending } = await previewFixture();
  scope.DOMParser = class { parseFromString() { return { body: {} }; } };
  const { parseFlarumDiscussionJsonApi } = load('thread-preview/sanitize');
  const attributes = { reactionCounts: { 1: 2 }, canReact: false };
  cache.get('thread-preview/bridge').fetchThreadPreview = async id => parseFlarumDiscussionJsonApi(
    { data: { id } }, { data: { id, attributes } }, 'https://forum.exbo.net', 'Тема', '/d/' + id,
  );
  const pill = () => document.querySelector('.fp-tp-react-pill');
  await open(0);
  assert.equal(pill().children.at(-1).textContent, '2');
  assert.equal(pill().disabled, true);
  assert.equal(document.querySelector('.fp-tp-add-btn'), null);
  pill().click();
  assert.equal(pending.length, 0);

  attributes.canReact = true;
  await open(0);
  pill().click();
  assert.equal(pending.length, 1);
  attributes.canReact = false;
  pending[0].resolve({ ok: true });
  await flush();
  assert.equal(pill().disabled, true);
  assert.equal(document.querySelector('.fp-tp-add-btn'), null);
  pill().click();
  assert.equal(pending.length, 1);

  delete attributes.canReact;
  await open(1);
  assert.equal(pill().disabled, false);
  assert.ok(document.querySelector('.fp-tp-add-btn'));
});

test('Мышь и посторонние мутации не клонируют заголовки и не обходят всю ленту', async () => {
  const { document, rows, mutations, counts } = await previewFixture();
  const baseline = counts();
  assert.equal(baseline.clones, 0);
  for (let i = 0; i < 100; i++) {
    const event = new Event('mousemove');
    Object.defineProperty(event, 'target', { value: rows[0] });
    document.dispatchEvent(event);
    mutations([{ target: document.body, addedNodes: [new ElementStub()] }]);
  }
  assert.deepEqual(counts(), baseline);
  rows[0].querySelector('.fp-tp-feed-btn').remove();
  mutations([{ target: rows[0], addedNodes: [] }]);
  assert.ok(rows[0].querySelector('.fp-tp-feed-btn'));
});

test('Анонимизация маскирует превью сразу, без кадра и посторонней мутации', async () => {
  const { load, open, document } = await previewFixture();
  const mention = new ElementStub('a', 'fp-tp-mention');
  mention.textContent = '@TestAuthor';
  document.addEventListener('fpp-thread-preview-render', () => document.querySelector('.fp-tp-body').append(mention));
  const engine = load('zone-anonymizer/domEngine').createZoneAnonymizerEngine({
    enabled: true, replaceNames: true, replaceAvatars: true,
  });
  engine.setSeed(42);
  await open(0);
  const meta = document.querySelector('.fp-tp-meta');
  assert.ok(!meta.querySelector('span:last-child').textContent.includes('TestAuthor'));
  assert.equal(mention.textContent, meta.querySelector('span:last-child').textContent);
  assert.ok(meta.querySelector('.fp-za-avatar-wrap'));
  engine.destroy();
});

function qrSelectionContext() {
  const { scope, load, cache, timers } = environment();
  const key = 'fpp_mod_exbo-quick-reaction_settings';
  const data = { forumPlusOnboardingPending: 'complete' }, writes = [];
  let changed;
  const storage = {
    deliver(values) {
      Object.assign(data, structuredClone(values));
      changed?.(Object.fromEntries(Object.entries(values).map(([k, newValue]) => [k, { newValue }])), 'local');
    },
    local: {
      async get(keys) {
        const snapshot = structuredClone(Object.fromEntries(keys.map(k => [k, data[k]])));
        await storage.afterRead?.(keys);
        return snapshot;
      },
      async set(values) {
        if (storage.failWrite) throw new Error('disk full');
        writes.push(structuredClone(values));
        Object.assign(data, structuredClone(values));
        if (key in values) changed?.({ [key]: { newValue: data[key] } }, 'local');
      },
    },
    onChanged: { addListener(fn) { changed = fn; }, removeListener() { changed = null; } },
  };
  const runtime = moduleRuntime(storage);
  scope.chrome = { runtime, storage };
  const api = load('pluginStorage').createPluginStorage('exbo-quick-reaction');
  const select = (reselect = true) => new Promise(resolve => runtime.sendMessage({
    type: 'FP_SAVE_STARTER_SELECTION', stage: 'complete', includesQol: true, reselect,
    values: { fpp_enabled_modules: { 'exbo-quick-reaction': true } },
  }, resolve));
  const initialize = () => load('quick-reaction/domSyncWatchers').initializeRandomQrFavorites(
    [{ id: '35' }], load('quick-reaction/coreLogic').DEFAULT_SETTINGS, api, () => false
  );
  return { api, load, cache, storage, key, data, writes, runtime, select, initialize, timers, scope };
}

test('Быстрый ответ остаётся выключенным при одновременной инициализации избранного и выборе QoL (#178)', async () => {
  for (const qrFirst of [true, false]) {
    const { storage, key, data, writes, select, initialize } = qrSelectionContext();
    const gate = Promise.withResolvers();
    storage.afterRead = () => gate.promise;
    const first = qrFirst ? initialize() : select();
    await flush();
    storage.afterRead = null;
    const second = qrFirst ? select() : initialize();
    await flush();
    assert.equal(writes.length, 0, 'второй запрос ждёт первый');
    gate.resolve();
    const [qr, preset] = qrFirst ? [await first, await second] : [await second, await first];
    assert.ok(qr && preset.applied);
    assert.equal(data[key].showQuickReplyButton, false);
    assert.deepEqual(data[key].favoriteReactionIds, ['35']);
    data[key].favoriteReactionIds = [];
    assert.ok(await initialize());
    assert.equal(writes.length, 2, 'явно очищенное избранное не заполняется заново');
  }
});

test('Отказ чтения, записи или разрыв порта Quick Reaction не стирают настройки и освобождают очередь (#178)', async () => {
  for (const failure of ['read', 'write', 'disconnect']) {
    const { storage, key, data, writes, select, initialize, runtime } = qrSelectionContext();
    data[key] = { quickReplyText: 'Свой текст', hotkey: 'Alt+KeyR' };
    const connect = runtime.connect;
    let active;
    runtime.connect = options => (active = connect(options));
    storage.afterRead = () => {
      if (failure === 'read') throw new Error('read failed');
      if (failure === 'disconnect') active.disconnect();
    };
    storage.failWrite = failure === 'write';
    assert.equal(await initialize(), false);
    assert.equal(writes.length, 0);
    storage.afterRead = null;
    storage.failWrite = false;
    assert.ok((await select()).applied);
    assert.ok(await initialize());
    assert.equal(data[key].quickReplyText, 'Свой текст');
    assert.equal(data[key].hotkey, 'Alt+KeyR');
    assert.equal(data[key].showQuickReplyButton, false);
  }
});

test('После ошибки первого чтения Quick Reaction ждёт настройки QoL и отменяет повтор при выключении (#178)', async () => {
  for (const stop of [false, true]) {
    const { api, storage, load, cache, data, key, select, timers, writes } = qrSelectionContext();
    data[key] = { favoriteReactionIds: ['35'], quickReplyText: 'Свой текст' };
    assert.ok((await select()).applied);
    let panel, reads = 0;
    cache.set('quick-reaction/panel', { createQrPanelRenderer(callbacks) {
      panel = callbacks;
      return { cleanup() {} };
    } });
    storage.afterRead = keys => {
      if (keys.includes(key) && ++reads === 1) throw Error('Read failed');
    };
    const plugin = load('quick-reaction/index').quickReactionPlugin;
    plugin.init({ storage: api, registerPanel() {}, registerStyle() {}, onCleanup() {}, observeDom: () => () => {}, refreshPanel() {} });
    try {
      await flush();
      assert.equal(panel.getState().settings.enabled, false, 'до чтения модуль не должен реагировать');
      assert.equal(timers.size, 1);
      if (stop) {
        plugin.destroy();
        assert.equal(timers.size, 0);
      } else {
        const [id, retry] = timers.entries().next().value;
        timers.delete(id);
        retry();
        await flush();
        assert.equal(panel.getState().settings.enabled, true);
        assert.equal(panel.getState().settings.showQuickReplyButton, false);
        assert.equal(panel.getState().settings.quickReplyText, 'Свой текст');
      }
      assert.equal(reads, stop ? 1 : 2);
      assert.equal(writes.length, 1, 'повторное чтение не должно менять настройки');
    } finally { plugin.destroy(); }
  }
});

test('При запуске Quick Reaction запоздалое чтение не отменяет набор без избранного, а ошибка не меняет тумблер (#178)', async () => {
  const { api, storage, load, cache, select, data, key, writes } = qrSelectionContext();
  let panel, saved;
  cache.set('quick-reaction/panel', { createQrPanelRenderer(callbacks) {
    panel = callbacks;
    return { cleanup() {} };
  } });
  const gate = Promise.withResolvers();
  api.readLegacy = () => gate.promise;
  const plugin = load('quick-reaction/index').quickReactionPlugin;
  plugin.init({ storage: api, registerPanel() {}, registerStyle() {}, onCleanup() {}, observeDom: () => () => {}, refreshPanel() {} });
  await flush();
  assert.ok((await select()).applied);
  gate.resolve({});
  await flush();
  assert.equal(panel.getState().settings.showQuickReplyButton, false);
  storage.failWrite = true;
  await panel.saveSettings({ showQuickReplyButton: true }, ok => { saved = ok; });
  assert.equal(saved, false);
  assert.equal(panel.getState().settings.showQuickReplyButton, false);
  storage.failWrite = false;
  await panel.saveSettings({ hotkey: 'KeyR' });
  assert.equal(data[key].hotkey, 'KeyR');
  assert.equal(data[key].showQuickReplyButton, false);
  const pending = Promise.withResolvers();
  storage.afterRead = () => pending.promise;
  const edit = panel.saveSettings({ showQuickReplyButton: true });
  await flush();
  plugin.destroy();
  data.forumPlusOnboardingPending = 'reset-pending';
  const count = writes.length;
  const reset = select(false);
  pending.resolve();
  await edit;
  assert.ok((await reset).applied);
  assert.equal(writes.length, count + 1, 'закрытый модуль не должен писать в очередь сброса');
  assert.equal(data[key].hotkey, 'KeyR');
  assert.equal(data[key].showQuickReplyButton, false);
});

test('Позднее подтверждение записи Quick Reaction после разрыва порта не отменяет новый набор QoL (#178)', async () => {
  const { storage, runtime, body, data, key, getState, plugin, select } = openQrSettingsForTest();
  const gate = Promise.withResolvers();
  try {
    await flush();
    const connect = runtime.connect;
    let port;
    runtime.connect = options => (port = connect(options));
    const set = storage.local.set;
    storage.local.set = async values => {
      await set(values);
      if (values[key]?.enabled === false) await gate.promise;
    };
    body.querySelector('.qr-power-btn').click();
    await flush();
    assert.equal(data[key].enabled, false);
    // Сама запись дошла до браузера, но воркер отпустил очередь раньше ответа set.
    port.disconnect();
    assert.ok((await select()).applied);
    assert.equal(getState().settings.showQuickReplyButton, false);
    gate.resolve();
    await flush();
    assert.equal(getState().settings.showQuickReplyButton, data[key].showQuickReplyButton);
    assert.equal(getState().settings.enabled, true);
    assert.equal(body.querySelector('.qr-power-btn').getAttribute('aria-pressed'), 'true');
  } finally { gate.resolve(); plugin.destroy(); }
});

test('Быстрые клики по звёздам Quick Reaction сохраняют каждую правку и выбор соседней вкладки (#178)', async () => {
  const { api, storage, load, data, key, initialize } = qrSelectionContext();
  const [first, second, other] = load('quick-reaction/catalog').DEFAULT_REACTIONS.map(item => item.id);
  data[key] = { favoriteReactionIds: [] };
  const plugin = load('quick-reaction/index').quickReactionPlugin;
  const body = new ElementStub();
  let panel;
  plugin.init({
    storage: api, registerPanel(value) { panel = value; }, registerStyle() {}, onCleanup() {},
    observeDom: () => () => {}, refreshPanel() {},
  });
  try {
    await flush();
    panel.render(body);
    const stars = body.querySelectorAll('.qr-reaction-star');
    const gate = Promise.withResolvers();
    storage.afterRead = () => gate.promise;
    stars[0].click();
    await flush();
    stars[1].click();
    gate.resolve();
    await flush();
    assert.deepEqual(data[key].favoriteReactionIds, [first, second]);

    panel.render(body);
    // В соседней вкладке первую реакцию уже сняли и добавили другую до onChanged.
    data[key].favoriteReactionIds = [second, other];
    data[key].showQuickReplyButton = false;
    const selected = body.querySelectorAll('.qr-reaction-star');
    selected[0].click();
    selected[1].click();
    await flush();
    assert.deepEqual(data[key].favoriteReactionIds, [other]);
    assert.equal(data[key].showQuickReplyButton, false);

    panel.render(body);
    body.querySelector('.qr-reaction-star').click();
    await flush();
    await initialize();
    assert.deepEqual(data[key].favoriteReactionIds, []);
  } finally {
    plugin.destroy();
  }
});

test('Повторный клик по одной звезде до сохранения отменяет выбор, не меняя соседние реакции (#178)', async () => {
  const { api, storage, load, data, key, select } = qrSelectionContext();
  const [first, second] = load('quick-reaction/catalog').DEFAULT_REACTIONS.map(item => item.id);
  data[key] = { favoriteReactionIds: [], showQuickReplyButton: true };
  const plugin = load('quick-reaction/index').quickReactionPlugin;
  const body = new ElementStub();
  let panel;
  plugin.init({
    storage: api, registerPanel(value) { panel = value; }, registerStyle() {}, onCleanup() {},
    observeDom: () => () => {}, refreshPanel() {},
  });
  try {
    await flush();
    panel.render(body);
    const stars = body.querySelectorAll('.qr-reaction-star');
    const gate = Promise.withResolvers();
    storage.afterRead = () => gate.promise;
    stars[0].click();
    await flush();
    const selection = select();
    stars[1].click();
    stars[0].click();
    gate.resolve();
    assert.ok((await selection).applied);
    await flush();
    assert.deepEqual(data[key].favoriteReactionIds, [second]);
    assert.equal(data[key].showQuickReplyButton, false);

    panel.render(body);
    const selected = body.querySelector('.qr-reaction-star');
    selected.click();
    selected.click();
    await flush();
    assert.deepEqual(data[key].favoriteReactionIds, [second]);
    assert.ok(!data[key].favoriteReactionIds.includes(first));
  } finally {
    plugin.destroy();
  }
});

function openQrSettingsForTest(initialCounter, legacy) {
  const ctx = qrSelectionContext();
  ctx.data[ctx.key] = { favoriteReactionIds: [], enabled: true, quickReplyText: 'Сохранённый ответ' };
  if (initialCounter !== undefined) ctx.data[ctx.api.prefix + 'counter'] = initialCounter;
  if (legacy) ctx.api.readLegacy = () => legacy.promise;
  const { createQrPanelRenderer } = ctx.load('quick-reaction/panel');
  const { createQrController } = ctx.load('quick-reaction/controller');
  ctx.cache.set('quick-reaction/controller', { createQrController(callbacks) {
    ctx.increment = callbacks.onCounterIncrement;
    ctx.needsInitialFavorites = callbacks.needsInitialFavorites;
    ctx.onCatalogFromPage = callbacks.onCatalogFromPage;
    return createQrController(callbacks);
  } });
  ctx.cache.set('quick-reaction/panel', { createQrPanelRenderer(callbacks) {
    ctx.getState = callbacks.getState;
    return createQrPanelRenderer(callbacks);
  } });
  const plugin = ctx.load('quick-reaction/index').quickReactionPlugin;
  const body = new ElementStub();
  let panel;
  plugin.init({
    storage: ctx.api, registerPanel(value) { panel = value; }, registerStyle() {}, onCleanup() {},
    observeDom: () => () => {}, refreshPanel() { panel.render(body); },
  });
  return { ...ctx, plugin, body, panel };
}

test('Сохранение текста до первого каталога оставляет выбор избранного за Quick Reaction (#178)', async t => {
  for (const notify of [true, false]) await t.test(notify ? 'с onChanged' : 'до onChanged', async () => {
    const { storage, body, plugin, data, key, needsInitialFavorites, onCatalogFromPage } = openQrSettingsForTest();
    try {
      await flush();
      storage.deliver({ [key]: { enabled: true, showQuickReplyButton: false } });
      assert.equal(needsInitialFavorites(), true);
      const set = storage.local.set;
      if (!notify) storage.local.set = async values => { Object.assign(data, structuredClone(values)); };
      const reply = body.querySelector('.qr-reply-input');
      reply.value = 'Ответ до загрузки каталога';
      reply.dispatchEvent(new Event('input'));
      reply.parentElement.dispatchEvent(new Event('submit', { cancelable: true }));
      await flush();
      storage.local.set = set;
      assert.equal(Object.hasOwn(data[key], 'favoriteReactionIds'), false);
      assert.equal(needsInitialFavorites(), true);
      const catalog = ['35', '11', '12', '13', '14', '15'].map(id => ({ id, enabled: id !== '15' }));
      onCatalogFromPage(catalog);
      await flush();
      const ids = data[key].favoriteReactionIds;
      assert.equal(ids[0], '35');
      assert.equal(ids.length, 4);
      assert.equal(new Set(ids).size, 4);
      assert.ok(ids.slice(1).every(id => ['11', '12', '13', '14'].includes(id)));
      assert.equal(needsInitialFavorites(), false);
      assert.equal(data[key].quickReplyText, 'Ответ до загрузки каталога');
      assert.equal(data[key].showQuickReplyButton, false);
    } finally { plugin.destroy(); }
  });
});

test('Quick Reaction оставляет ручной выбор и очищенное избранное до первого каталога (#178)', async () => {
  const { storage, body, plugin, data, key, needsInitialFavorites, onCatalogFromPage } = openQrSettingsForTest();
  try {
    await flush();
    storage.deliver({ [key]: { enabled: true, showQuickReplyButton: false } });
    const star = body.querySelector('.qr-reaction-star');
    assert.equal(star.getAttribute('aria-pressed'), 'true');
    star.click();
    await flush();
    const manual = data[key].favoriteReactionIds.slice();
    assert.equal(manual.length, 3);
    assert.equal(needsInitialFavorites(), false);
    const catalog = ['35', '11', '12', '13'].map(id => ({ id, enabled: true }));
    onCatalogFromPage(catalog);
    await flush();
    assert.deepEqual(data[key].favoriteReactionIds, manual);
    storage.deliver({ [key]: { ...data[key], favoriteReactionIds: [] } });
    body.querySelectorAll('.qr-reaction-item')[1].click();
    await flush();
    onCatalogFromPage(catalog);
    await flush();
    assert.deepEqual(data[key].favoriteReactionIds, []);
  } finally { plugin.destroy(); }
});

test('Строгая проверка старых счётчиков не меняет чтение localStorage другими модулями (#178)', async () => {
  const { scope, load } = environment();
  scope.chrome = { runtime: { id: 'test' }, storage: { local: { async get() { throw Error('Read failed'); } } } };
  scope.window.localStorage = { getItem: () => '42' };
  const { createPluginStorage } = load('pluginStorage');
  const qr = createPluginStorage('exbo-quick-reaction');
  await assert.rejects(qr.readLegacy('exboQrCounter', { requireLocal: true }));
  const ignore = createPluginStorage('true-ignore');
  assert.equal((await ignore.readLegacy('legacyKey')).legacyKey, 42);
});

test('После временного запрета localStorage Quick Reaction продолжает старый счётчик (#178)', async () => {
  const { api, data, increment, timers, plugin, scope } = openQrSettingsForTest();
  let blocked = true;
  scope.window.localStorage = { getItem(key) {
    if (blocked) throw new DOMException('Storage blocked', 'SecurityError');
    return key === 'exboQrCounter' ? '42' : null;
  } };
  try {
    await flush();
    await increment('35');
    assert.equal(data[api.prefix + 'counter'], undefined);
    blocked = false;
    const [id, retry] = timers.entries().next().value;
    timers.delete(id);
    retry();
    await flush();
    await increment('35');
    assert.equal(data[api.prefix + 'counter'], 43);
  } finally { plugin.destroy(); }
});

test('Блокировка localStorage не скрывает доступные старые счётчики Quick Reaction (#178)', async () => {
  const { api, data, increment, plugin, scope, load } = openQrSettingsForTest();
  const date = load('quick-reaction/coreLogic').getLocalDateKey();
  data.exboQrCounter = 42;
  data.exboQrDailyCounter = { date, count: 13 };
  data.exboQrReactionStats = { 35: 42 };
  scope.window.localStorage = { getItem() { throw new DOMException('Storage blocked', 'SecurityError'); } };
  try {
    await flush();
    await increment('35');
    assert.equal(data[api.prefix + 'counter'], 43);
    assert.equal(data[api.prefix + 'dailyCounter'].count, 14);
    assert.equal(data[api.prefix + 'reactionStats'][35], 43);
    assert.equal(data[api.prefix + 'snowmanMisses'], undefined);
  } finally { plugin.destroy(); }
});

test('Отказ чтения старого каталога не мешает загрузить доступную статистику Quick Reaction (#178)', async () => {
  const { api, data, increment, plugin, scope } = openQrSettingsForTest();
  data.exboQrCounter = 42;
  scope.window.localStorage = { getItem(key) {
    if (key === 'exboQrCatalog') throw new DOMException('Storage blocked', 'SecurityError');
    return null;
  } };
  try {
    await flush();
    await increment('35');
    assert.equal(data[api.prefix + 'counter'], 43);
  } finally { plugin.destroy(); }
});

test('Быстрый выбор QoL не обнуляет прежнюю статистику при первой реакции до конца загрузки (#178)', async () => {
  const gate = Promise.withResolvers();
  const { api, data, getState, increment, load, plugin, select } = openQrSettingsForTest(undefined, gate);
  const date = load('quick-reaction/coreLogic').getLocalDateKey();
  try {
    await flush();
    assert.ok((await select()).applied);
    assert.equal(getState().settings.enabled, true);
    const first = increment('35');
    await flush();
    gate.resolve({ exboQrCounter: 15, exboQrDailyCounter: { date, count: 4 }, exboQrReactionStats: { 35: 9, 36: 6 } });
    await first;
    await flush();
    assert.equal(data[api.prefix + 'counter'], 16);
    assert.equal(data[api.prefix + 'dailyCounter'].count, 5);
    assert.deepEqual(data[api.prefix + 'reactionStats'], { 35: 10, 36: 6 });
    assert.equal(getState().counter, 16);
  } finally { gate.resolve({}); plugin.destroy(); }
});

test('Отказ чтения прежней статистики Quick Reaction не превращает первую реакцию в сброс (#178)', async () => {
  const { api, data, getState, increment, storage, timers, plugin, select } = openQrSettingsForTest();
  data.exboQrCounter = 15;
  storage.afterRead = keys => {
    if (keys.includes('exboQrCounter')) throw Error('Read failed');
  };
  try {
    await flush();
    assert.equal(getState().settings.quickReplyText, 'Сохранённый ответ', 'отказ чтения старых счётчиков не скрывает новые настройки');
    assert.ok((await select()).applied);
    await increment('35');
    assert.equal(data[api.prefix + 'counter'], undefined);
    storage.afterRead = null;
    const [id, retry] = timers.entries().next().value;
    timers.delete(id);
    retry();
    await flush();
    await increment('35');
    assert.equal(data[api.prefix + 'counter'], 16);
    assert.equal(getState().counter, 16);
  } finally { plugin.destroy(); }
});

test('Отказ чтения старых промахов не блокирует уже перенесённые счётчики Quick Reaction (#178)', async () => {
  const { api, data, getState, increment, storage, plugin, load } = openQrSettingsForTest(7);
  const date = load('quick-reaction/coreLogic').getLocalDateKey();
  storage.afterRead = keys => {
    if (keys.includes('exboQrSnowmanMisses')) throw Error('Read failed');
  };
  try {
    storage.deliver({ [api.prefix + 'dailyCounter']: { date, count: 2 }, [api.prefix + 'reactionStats']: { 35: 7 } });
    await flush();
    await increment('35');
    assert.equal(getState().counter, 8);
    assert.equal(data[api.prefix + 'dailyCounter'].count, 3);
    assert.deepEqual(data[api.prefix + 'reactionStats'], { 35: 8 });
  } finally { plugin.destroy(); }
});

test('Запоздалая загрузка Quick Reaction не заменяет свежий каталог и число промахов из другой вкладки (#178)', async () => {
  const gate = Promise.withResolvers();
  const { api, storage, getState, plugin } = openQrSettingsForTest(undefined, gate);
  try {
    await flush();
    storage.deliver({ [api.prefix + 'catalog']: [{ id: '36' }], [api.prefix + 'snowmanMisses']: 5 });
    gate.resolve({ exboQrCatalog: [{ id: '35' }], exboQrSnowmanMisses: 4 });
    await flush();
    assert.deepEqual([getState().reactions[0].id, getState().snowmanMisses], ['36', 5]);
  } finally { gate.resolve({}); plugin.destroy(); }
});

test('Промахи снеговика Quick Reaction не теряются между вкладками и при отказе чтения (#178)', async () => {
  const { api, data, load, storage, cache } = qrSelectionContext();
  const key = api.prefix + 'snowmanMisses';
  const other = load('pluginStorage').createPluginStorage('exbo-quick-reaction');
  let win = false, fireworks = 0;
  cache.set('quick-reaction/snowmanLogic', { rollSnowmanEvent: () => win });
  cache.set('quick-reaction/fireworks', { launchSnowmanFireworks() { fireworks++; } });
  const { persistQrSnowmanTrigger } = load('quick-reaction/domSyncWatchers');
  const trigger = tab => persistQrSnowmanTrigger(tab, 'snowmanMisses', 1);
  data[key] = 4;
  await Promise.all([trigger(api), trigger(other)]);
  assert.equal(data[key], 6);
  storage.afterRead = () => { throw Error('Read failed'); };
  await trigger(api);
  assert.equal(data[key], 6);
  storage.afterRead = null;
  win = true;
  storage.failWrite = true;
  assert.equal(await trigger(api), null);
  assert.deepEqual([data[key], fireworks], [6, 0]);
  storage.failWrite = false;
  assert.equal(await trigger(other), 0);
  assert.deepEqual([data[key], fireworks], [0, 1]);
});

test('Счётчик Quick Reaction сбрасывается только после успешной записи (#178)', async () => {
  const { storage, body, plugin, data, api, getState } = openQrSettingsForTest(15);
  const key = api.prefix + 'counter';
  const reset = () => body.querySelector('.qr-counter-card__right').querySelector('button').click();
  const status = () => body.querySelector('.qr-footer__status').textContent;
  try {
    await flush();
    assert.equal(getState().counter, 15);
    storage.failWrite = true;
    reset();
    reset();
    await flush();
    assert.equal(data[key], 15);
    assert.equal(getState().counter, 15);
    assert.match(status(), /Не удалось/);
    storage.failWrite = false;
    reset();
    reset();
    await flush();
    assert.equal(data[key], 0);
    assert.equal(getState().counter, 0);
    assert.match(status(), /сброшены/);
  } finally { plugin.destroy(); }
});

test('Сброс и подсчёт реакций упорядочены между вкладками Quick Reaction (#178)', async t => {
  for (const reset of [false, true]) await t.test(reset ? 'реакция и сброс' : 'две реакции', async () => {
    const { api, load, body, data, storage, increment, plugin } = openQrSettingsForTest(15);
    const other = load('pluginStorage').createPluginStorage('exbo-quick-reaction');
    const keys = { counter: 'counter', daily: 'dailyCounter', stats: 'reactionStats' };
    const gate = Promise.withResolvers();
    try {
      await flush();
      let reads = 0;
      storage.afterRead = async list => {
        if (list.includes(api.prefix + keys.counter) && ++reads === 1) await gate.promise;
      };
      const first = load('quick-reaction/domSyncWatchers').persistQrCounterIncrement(
        other, keys, { counter: 15, reactionStats: {} }, '35', load('quick-reaction/coreLogic').getLocalDateKey(),
      );
      await flush();
      assert.equal(reads, 1);
      let second;
      if (reset) {
        const button = body.querySelector('.qr-counter-card__right').querySelector('button');
        button.click();
        button.click();
      } else {
        second = increment('36');
      }
      await flush();
      gate.resolve();
      await Promise.all([first, second]);
      await flush();
      assert.equal(data[api.prefix + keys.counter], reset ? 0 : 17);
      assert.equal(data[api.prefix + keys.daily].count, reset ? 0 : 2);
      assert.deepEqual(data[api.prefix + keys.stats], reset ? {} : { 35: 1, 36: 1 });
    } finally { gate.resolve(); plugin.destroy(); }
  });
});

test('Отказ чтения или записи статистики Quick Reaction не заменяет свежие данные копией из памяти (#178)', async () => {
  const { api, data, storage, getState, increment, plugin } = openQrSettingsForTest(7);
  const key = api.prefix + 'counter';
  try {
    await flush();
    data[key] = 15;
    storage.afterRead = () => { throw Error('Read failed'); };
    await increment('35');
    assert.deepEqual([data[key], getState().counter], [15, 7]);
    storage.afterRead = null;
    storage.failWrite = true;
    await increment('35');
    assert.deepEqual([data[key], getState().counter], [15, 7]);
    storage.failWrite = false;
    await increment('35');
    assert.deepEqual([data[key], getState().counter, getState().reactionStats['35']], [16, 16, 1]);
  } finally { plugin.destroy(); }
});

test('Позднее подтверждение сброса и старый снимок Quick Reaction не возвращают прежние значения (#178)', async t => {
  for (const phase of ['старт', 'подтверждение']) await t.test(phase, async () => {
    const gate = Promise.withResolvers();
    const waiting = phase === 'старт';
    const { storage, body, panel, plugin, data, api, getState } = openQrSettingsForTest(15, waiting && gate);
    const key = api.prefix + 'counter', stats = api.prefix + 'reactionStats';
    const reset = () => body.querySelector('.qr-counter-card__right').querySelector('button').click();
    try {
      await flush();
      if (waiting) panel.render(body);
      else {
        storage.local.set = async values => {
          storage.deliver(values);
          await gate.promise;
        };
      }
      reset();
      reset();
      await flush();
      assert.equal(data[key], 0);
      if (!waiting) storage.deliver({ [key]: 1, [stats]: { 35: 1 } });
      gate.resolve({});
      await flush();
      assert.equal(getState().counter, waiting ? 0 : 1);
      assert.equal(getState().reactionStats['35'], waiting ? undefined : 1);
    } finally { gate.resolve({}); plugin.destroy(); }
  });
});

test('Пауза Quick Reaction не теряет уже отправленный текст при занятой очереди (#178)', async () => {
  const { storage, body, plugin, data, key, api } = openQrSettingsForTest();
  const gate = Promise.withResolvers();
  try {
    await flush();
    storage.afterRead = keys => keys.some(k => k === api.prefix + 'counter') ? gate.promise : undefined;
    const competing = api.update(['counter'], () => undefined);
    await flush();
    const reply = body.querySelector('.qr-reply-input');
    reply.value = 'Сохранить до паузы';
    reply.dispatchEvent(new Event('input'));
    reply.parentElement.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    assert.equal(body.querySelector('.qr-footer__status').textContent, 'Сохранение…');
    plugin.destroy();
    gate.resolve();
    await competing;
    await flush();
    assert.equal(data[key].quickReplyText, 'Сохранить до паузы');
  } finally { gate.resolve(); plugin.destroy(); }
});

test('Quick Reaction показывает результат последней отправки при двух сохранениях подряд (#178)', async () => {
  const { storage, body, panel, plugin, data, key } = openQrSettingsForTest();
  const reply = () => body.querySelector('.qr-reply-input');
  const status = () => body.querySelector('.qr-footer__status').textContent;
  const submit = text => {
    reply().value = text;
    reply().dispatchEvent(new Event('input'));
    reply().parentElement.dispatchEvent(new Event('submit', { cancelable: true }));
  };
  const gate = Promise.withResolvers();
  try {
    await flush();
    let reads = 0;
    storage.afterRead = async () => {
      if (++reads !== 1) return;
      await gate.promise;
      throw Error('Read failed');
    };
    submit('Первая правка');
    await flush();
    submit('Вторая правка');
    panel.render(body);
    const waiting = status();
    gate.resolve();
    await flush();
    assert.equal(data[key].quickReplyText, 'Вторая правка');
    assert.equal(status(), 'Сохранено');
    assert.equal(waiting, 'Сохранение…');
    storage.failWrite = true;
    submit('Третья правка');
    await flush();
    assert.match(status(), /Не удалось сохранить/);
    assert.equal(reply().value, 'Третья правка');
  } finally { gate.resolve(); plugin.destroy(); }
});

test('Успешная запись звезды не скрывает отложенную ошибку текста Quick Reaction (#178)', async () => {
  const { storage, body, plugin, data, key } = openQrSettingsForTest();
  const reply = () => body.querySelector('.qr-reply-input');
  const status = () => body.querySelector('.qr-footer__status').textContent;
  const submit = () => reply().parentElement.dispatchEvent(new Event('submit', { cancelable: true }));
  const gate = Promise.withResolvers();
  try {
    await flush();
    storage.afterRead = async () => {
      storage.afterRead = null;
      await gate.promise;
      throw Error('Read failed');
    };
    reply().value = 'Новый текст';
    reply().dispatchEvent(new Event('input'));
    submit();
    await flush();
    body.querySelector('.qr-reaction-star').click();
    gate.resolve();
    await flush();
    assert.equal(data[key].favoriteReactionIds.length, 1);
    assert.equal(data[key].quickReplyText, 'Сохранённый ответ');
    assert.equal(reply().value, 'Новый текст');
    assert.match(status(), /Не удалось сохранить текст быстрого ответа/);
    submit();
    assert.match(status(), /Сохранение…/);
    await flush();
    assert.equal(data[key].quickReplyText, 'Новый текст');
    assert.equal(status(), 'Сохранено');
  } finally { gate.resolve(); plugin.destroy(); }
});

test('В Quick Reaction каждая звезда и сброс счётчиков подтверждаются отдельно (#178)', async () => {
  const { storage, body, plugin, data, key } = openQrSettingsForTest(7);
  const stars = () => body.querySelectorAll('.qr-reaction-star');
  const reset = () => body.querySelector('.qr-counter-card__right').querySelector('button').click();
  const status = () => body.querySelector('.qr-footer__status').textContent;
  try {
    await flush();
    storage.failWrite = true;
    const first = stars()[0].getAttribute('aria-label');
    stars()[0].click();
    await flush();
    reset();
    reset();
    await flush();
    storage.failWrite = false;
    stars()[1].click();
    await flush();
    assert.equal(data[key].favoriteReactionIds.length, 1);
    assert.match(status(), /избранное/);
    assert.match(status(), /счётчики/);
    stars().find(star => star.getAttribute('aria-label') === first).click();
    await flush();
    assert.equal(data[key].favoriteReactionIds.length, 2);
    assert.doesNotMatch(status(), /избранное/);
    assert.match(status(), /счётчики/);
    reset();
    reset();
    await flush();
    assert.match(status(), /сброшены/);
  } finally { plugin.destroy(); }
});

test('Черновик быстрого ответа переживает отказ записи и обновление избранного до повтора (#178)', async () => {
  const { storage, body, plugin, data, key } = openQrSettingsForTest();
  const reply = () => body.querySelector('.qr-reply-input');
  const submit = () => reply().parentElement.dispatchEvent(new Event('submit', { cancelable: true }));
  try {
    await flush();
    reply().value = 'Новый ответ';
    reply().dispatchEvent(new Event('input'));
    storage.failWrite = true;
    submit();
    await flush();
    assert.equal(data[key].quickReplyText, 'Сохранённый ответ');
    assert.equal(reply().value, 'Новый ответ');
    storage.failWrite = false;
    body.querySelector('.qr-reaction-star').click();
    await flush();
    assert.equal(reply().value, 'Новый ответ');
    assert.equal(data[key].quickReplyText, 'Сохранённый ответ');
    assert.match(body.querySelector('.qr-footer__status').textContent, /Не удалось сохранить текст быстрого ответа/);
    assert.equal(reply().parentElement.querySelector('button').disabled, false);
    submit();
    await flush();
    assert.equal(data[key].quickReplyText, 'Новый ответ');
    assert.equal(reply().parentElement.querySelector('button').disabled, true);
    await storage.local.set({ [key]: { ...data[key], quickReplyText: 'Из другой вкладки' } });
    assert.equal(reply().value, 'Из другой вкладки');
  } finally { plugin.destroy(); }
});

test('Запоздалый ответ не заменяет текст, исправленный во время сохранения Quick Reaction (#178)', async () => {
  const { storage, body, plugin, data, key, panel } = openQrSettingsForTest();
  const reply = () => body.querySelector('.qr-reply-input');
  const edit = text => {
    reply().value = text;
    reply().dispatchEvent(new Event('input'));
  };
  const gate = Promise.withResolvers();
  try {
    await flush();
    storage.afterRead = () => gate.promise;
    edit('Первый вариант');
    reply().parentElement.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    edit('Сохранённый ответ');
    panel.render(body);
    gate.resolve();
    await flush();
    assert.equal(data[key].quickReplyText, 'Первый вариант');
    assert.equal(reply().value, 'Сохранённый ответ');
    assert.equal(reply().parentElement.querySelector('button').disabled, false);
    panel.onClose();
    panel.render(body);
    assert.equal(reply().value, 'Первый вариант');
  } finally { gate.resolve(); plugin.destroy(); }
});

test('Быстрый ответ можно вернуть к прежнему тексту, пока сохраняется другой вариант (#178)', async t => {
  for (const action of ['Enter', 'Вернуть исходный текст']) await t.test(action, async () => {
    const { storage, body, plugin, data, key, load, panel } = openQrSettingsForTest();
    const reply = () => body.querySelector('.qr-reply-input');
    const submit = () => reply().parentElement.dispatchEvent(new Event('submit', { cancelable: true }));
    const edit = text => {
      reply().value = text;
      reply().dispatchEvent(new Event('input'));
    };
    const gate = Promise.withResolvers();
    try {
      await flush();
      if (action !== 'Enter') {
        storage.deliver({ [key]: { ...data[key], quickReplyText: load('quick-reaction/coreLogic').DEFAULT_QUICK_REPLY_TEXT } });
      }
      const previous = reply().value;
      storage.afterRead = () => gate.promise;
      edit('Промежуточный текст');
      submit();
      await flush();
      edit(previous);
      if (action === 'Enter') submit();
      else {
        panel.render(body);
        reply().parentElement.querySelectorAll('button')[1].click();
      }
      gate.resolve();
      await flush();
      assert.equal(data[key].quickReplyText, previous);
      assert.equal(reply().value, previous);
      assert.equal(reply().parentElement.querySelector('button').disabled, true);
    } finally { gate.resolve(); plugin.destroy(); }
  });
});

test('Отмена сброса быстрого ответа без нового ввода сохраняет текст для повтора при ошибке (#178)', async () => {
  const { storage, body, plugin, data, key, load } = openQrSettingsForTest();
  const reply = () => body.querySelector('.qr-reply-input');
  const submit = () => reply().parentElement.dispatchEvent(new Event('submit', { cancelable: true }));
  const gate = Promise.withResolvers();
  try {
    await flush();
    const previous = reply().value;
    let reads = 0;
    storage.afterRead = async () => {
      if (++reads === 1) await gate.promise;
      else if (reads === 2) throw Error('Read failed');
    };
    reply().parentElement.querySelectorAll('button')[1].click();
    await flush();
    assert.equal(reply().value, previous);
    assert.equal(reply().parentElement.querySelector('button').disabled, false);
    submit();
    gate.resolve();
    await flush();
    assert.equal(data[key].quickReplyText, load('quick-reaction/coreLogic').DEFAULT_QUICK_REPLY_TEXT);
    assert.match(body.querySelector('.qr-footer__status').textContent, /Не удалось сохранить/);
    assert.equal(reply().value, previous);
    assert.equal(reply().parentElement.querySelector('button').disabled, false);
    submit();
    await flush();
    assert.equal(data[key].quickReplyText, previous);
    assert.equal(reply().parentElement.querySelector('button').disabled, true);
  } finally { gate.resolve(); plugin.destroy(); }
});

test('Возврат исходного ответа очищает черновик только при успешной записи без более свежего ввода (#178)', async () => {
  const { storage, body, plugin, data, key, load } = openQrSettingsForTest();
  const original = load('quick-reaction/coreLogic').DEFAULT_QUICK_REPLY_TEXT;
  const reply = () => body.querySelector('.qr-reply-input');
  const reset = () => reply().parentElement.querySelectorAll('button')[1].click();
  const edit = text => {
    reply().value = text;
    reply().dispatchEvent(new Event('input'));
  };
  const gate = Promise.withResolvers();
  try {
    await flush();
    edit('Ещё не сохранено');
    storage.failWrite = true;
    reset();
    await flush();
    assert.equal(reply().value, 'Ещё не сохранено');
    assert.equal(data[key].quickReplyText, 'Сохранённый ответ');
    storage.failWrite = false;
    storage.afterRead = () => gate.promise;
    reset();
    await flush();
    edit('Другой ответ');
    gate.resolve();
    await flush();
    assert.equal(reply().value, 'Другой ответ');
    assert.equal(data[key].quickReplyText, original);
    reset();
    await flush();
    assert.equal(reply().value, original);
  } finally { gate.resolve(); plugin.destroy(); }
});

test('Два нажатия на питание Quick Reaction до завершения записи возвращают исходное состояние (#178)', async () => {
  const { storage, body, plugin, data, key } = openQrSettingsForTest();
  const gate = Promise.withResolvers();
  try {
    await flush();
    storage.afterRead = () => gate.promise;
    body.querySelector('.qr-power-btn').click();
    await flush();
    body.querySelector('.qr-power-btn').click();
    gate.resolve();
    await flush();
    assert.equal(data[key].enabled, true);
    assert.equal(body.querySelector('.qr-power-btn').getAttribute('aria-pressed'), 'true');
  } finally { gate.resolve(); plugin.destroy(); }
});

test('Закрытие и смена панели Quick Reaction отменяют запись хоткея и таймер сброса', () => {
  const { load, document, timers } = environment();
  const side = new ElementStub('aside');
  side.id = 'forumplus-plugin-side-panel';
  const body = new ElementStub();
  side.querySelector = s => s === '[data-plug-panel-body]' ? body : null;
  document.body.append(side);
  const api = load('pluginSidePanel');
  const saved = [];
  const qr = load('quick-reaction/panel').createQrPanelRenderer({
    getState: () => ({ settings: load('quick-reaction/coreLogic').DEFAULT_SETTINGS, counter: 1, reactions: [] }),
    saveSettings: value => saved.push(value),
  });
  const panels = new Map([
    ['qr', { panel: { render: qr.render, onClose: qr.cleanup } }],
    ['other', { panel: { render: el => el.replaceChildren(new ElementStub('div', 'other')) } }],
  ]);
  api.renderSidePanelForPlugin('qr', panels);
  body.querySelector('.qr-hotkey-btn').click();
  assert.ok(qr.isRecordingHotkey());
  api.closeSidePanel();
  const key = new Event('keydown', { cancelable: true });
  key.code = 'KeyZ';
  document.dispatchEvent(key);
  assert.equal(key.defaultPrevented, false);
  assert.equal(saved.length, 0);
  api.renderSidePanelForPlugin('qr', panels);
  body.querySelector('.qr-counter-card').querySelector('.qr-btn-secondary').click();
  assert.equal(timers.size, 1);
  api.renderSidePanelForPlugin('other', panels);
  assert.equal(timers.size, 0);
  assert.ok(body.querySelector('.other'));
});

test('Быстрые реакции не переписывают неизменные кнопки и отражают новое состояние поста (#126)', () => {
  const { load, document } = environment();
  let writes = 0;
  class QrElement extends ElementStub {
    dataset = {};
    constructor(tag, cls) {
      super(tag, cls);
      this.classList.toggle = (name, value) => {
        if (value !== this.classList.contains(name)) this.classList[value ? 'add' : 'remove'](name);
      };
    }
    querySelectorAll(selector) { return super.querySelectorAll(selector.replace(':scope > ', '')); }
    setAttribute(name, value) { writes++; super.setAttribute(name, value); }
    insertBefore(node) { this.append(node); }
  }
  document.createElement = tag => new QrElement(tag);
  const actions = new QrElement('ul');
  actions.append(new QrElement('li', 'item-reply'));
  const { renderPostActions } = load('quick-reaction/postRenderer');
  const deps = {
    settings: { enabled: true, activationMode: 'button', reactionId: '4', showQuickReplyButton: true, quickReplyText: 'ОК' },
    inFlightPosts: new Set(), reactionMap: new Map(), postStatusMap: new Map(), openFavPostId: null,
  };
  const state = { exists: true, isComment: true };
  const render = () => renderPostActions({ postId: '21', postEl: { querySelector: () => actions } }, state, deps);
  render();
  const label = actions.querySelector('.exbo-qr-btn__label');
  const text = label.childNodes[0];
  assert.equal(label.textContent, 'Быстро');
  writes = 0;
  render();
  assert.equal(writes, 0);
  assert.equal(label.childNodes[0], text);
  state.userReaction = '4';
  deps.settings.quickReplyText = 'Спасибо';
  deps.postStatusMap.set('21', { kind: 'success', text: 'Готово' });
  render();
  assert.equal(label.textContent, 'Снять');
  assert.equal(actions.querySelector('.exbo-qr-btn').getAttribute('aria-pressed'), 'true');
  assert.equal(actions.querySelector('.exbo-qr-reply-btn').getAttribute('aria-label'), 'Быстрый ответ: Спасибо');
  assert.equal(actions.querySelector('.exbo-qr-status').textContent, 'Готово');
  deps.postStatusMap.clear();
  render();
  assert.equal(actions.querySelector('.exbo-qr-status').style.display, 'none');
});

async function sevenTvPostFixture(editing, options = {}) {
  const { scope, document, timers } = environment();
  const opened = [], requests = [];
  let openPicker;
  const item = new ElementStub('div', 'PostStream-item');
  item.setAttribute('data-id', '321');
  item.setAttribute('data-number', '44');
  const comment = new ElementStub('article', editing ? 'CommentPost editing' : 'CommentPost');
  const body = new ElementStub('div', 'Post-body');
  document.body.append(item);
  item.append(comment);
  comment.append(body);
  comment.matches = s => (s.includes('.CommentPost.editing') && comment.classList.contains('editing')) ||
    ElementStub.prototype.matches.call(comment, s);
  body.matches = s => s === '.PostStream-item[data-number] .CommentPost .Post-body' ||
    ElementStub.prototype.matches.call(body, s);
  const code = options.code ?? (editing ? ':Fresh:' : ':7tv~' + 'a'.repeat(24) + '~Cat:');
  const text = { data: code, nodeValue: code, parentElement: body,
    replaceWith(fragment) { body.append(...fragment.children); } };
  document.createElement = tag => Object.assign(new ElementStub(tag), { dataset: {} });
  document.createDocumentFragment = () => ({
    children: [],
    append(...values) { this.children.push(...values.filter(value => value instanceof ElementStub)); }
  });
  document.createTreeWalker = (root, _, filter) => {
    let remaining = root === body && !body.children.length && filter.acceptNode(text) === 1;
    return { currentNode: text, nextNode() { const hit = remaining; remaining = false; return hit; } };
  };
  scope.window.location = { pathname: '/d/32' };
  Object.assign(scope, {
    queueMicrotask, NodeFilter: { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 },
    isForumPlusActive: () => true, settings: { ui: { sevenTvEnabled: true } },
    getExtensionStorage: () => null, safeStorageGet: async () => ({}),
    Date: options.clock ?? Date,
    createSevenTvPicker(load) { openPicker = load; return { mount() {}, destroy() {} }; },
    openMediaLightboxHook: ([media]) => opened.push(media),
    chrome: { runtime: { sendMessage: options.loadCatalog ?? (() => null), connect() {
      return { postMessage: ({ name }) => requests.push(name), disconnect() {},
        onMessage: { addListener() {} }, onDisconnect: { addListener() {} } };
    } } },
  });
  for (const file of ['lightbox-media-collection', 'seven-tv-renderer', 'seven-tv']) {
    const source = readFileSync(new URL('../content/' + file + '.ts', plugins), 'utf8');
    vm.runInContext(transformSync(source, { loader: 'ts' }).code, scope);
  }
  scope.syncSevenTvState();
  await flush();
  const session = vm.runInContext('sevenTvSession', scope);
  const changeClass = () => session.sync([{ type: 'attributes', attributeName: 'class', target: comment }]);
  function frame() {
    for (const [id, callback] of [...timers]) {
      timers.delete(id);
      callback();
    }
  }
  return { scope, document, item, comment, body, opened, requests, timers, changeClass, frame, session, text, openPicker };
}

test('7TV учитывает запоздалый 429 каталога даже после окончания паузы (#163)', async () => {
  for (const failures of [2, 3]) {
    let now = 0, calls = 0;
    const { frame, timers, requests, body, session } = await sevenTvPostFixture(false, {
      code: ':Fresh:', clock: { now: () => now },
      loadCatalog() {
        if (++calls > failures) return { timestamp: now, emotes: { Fresh: 'a'.repeat(24) } };
        const retryAt = now + 1000;
        now += 1500; // Вкладка обработала ответ уже после Retry-After.
        return { retryAt, rateLimited: true };
      },
    });
    // Два повтора и обработка отложенных имён после успешной загрузки.
    for (let i = 0; i < 3; i++) {
      frame();
      await flush();
    }
    assert.deepEqual(requests, [], 'точный поиск не подменяет глобальный набор');
    assert.equal(calls, 3);
    assert.equal(timers.size, 0);
    assert.equal(!!body.querySelector('button'), failures === 2);
    session.destroy();
  }
});

test('7TV не повторяет загрузку из-за истёкшей паузы в кэше без нового 429 (#163)', async () => {
  let calls = 0;
  const { timers, requests, session } = await sevenTvPostFixture(false, {
    code: ':Fresh:', clock: { now: () => 1500 },
    loadCatalog() {
      calls++;
      return { timestamp: 0, retryAt: 1000, emotes: { Other: 'b'.repeat(24) } };
    },
  });
  assert.equal(calls, 1);
  assert.equal(timers.size, 0);
  assert.deepEqual(requests, ['Fresh']);
  session.destroy();
});

test('7TV после третьего 429 ждёт нового кода или открытия каталога даже при возврате на вкладку (#163)', async () => {
  for (const picker of [false, true]) {
    let now = 0;
    const calls = [];
    const { scope, document, session, text, timers, frame, requests, openPicker } = await sevenTvPostFixture(false, {
      code: ':Fresh:', clock: { now: () => now },
      loadCatalog() {
        calls.push(now);
        if (calls.length <= 3) return { retryAt: now + 1000, rateLimited: true };
        return { timestamp: now, emotes: { Fresh: 'a'.repeat(24), Other: 'b'.repeat(24) } };
      },
    });
    for (const tick of [1000, 2000]) {
      now = tick;
      frame();
      await flush();
    }
    assert.deepEqual(calls, [0, 1000, 2000]);
    assert.equal(timers.size, 0);
    now = 2500;
    const redraw = () => {
      session.sync([{ type: 'characterData', target: text }]);
      frame();
    };
    redraw();
    assert.equal(timers.size, 0, 'повторный обход того же имени не запускает загрузку');
    for (const hidden of [true, false]) {
      document.hidden = hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }
    assert.equal(timers.size, 0, 'возврат на вкладку сохраняет паузу');
    scope.window.dispatchEvent(new Event('pagehide'));
    scope.window.dispatchEvent(new Event('pageshow'));
    assert.equal(timers.size, 0);
    if (picker) await openPicker();
    else {
      text.data = text.nodeValue = ':Other:';
      redraw();
    }
    assert.equal(timers.size, 1);
    frame();
    await flush();
    assert.equal(calls.length, 3, 'до конца Retry-After запросов нет');
    now = 3000;
    frame();
    await flush();
    assert.deepEqual(calls, [0, 1000, 2000, 3000]);
    assert.deepEqual(requests, []);
    session.destroy();
  }
});

test('7TV обновляет привязку смайла при смене одного data-id без замены текста (#149)', async () => {
  const { scope, document, item, body, opened, session, frame } = await sevenTvPostFixture(false);
  const button = body.querySelector('button');
  const changeId = id => {
    if (id) item.setAttribute('data-id', id);
    else item.removeAttribute('data-id');
    session.sync([{ type: 'attributes', attributeName: 'data-id', target: item }]);
    frame();
    button.click();
  };
  changeId('322');
  assert.deepEqual(opened.map(m => m.postId), ['322']);
  scope.window.location.pathname = '/d/99';
  document.dispatchEvent(new Event('fpp-qr:route-change'));
  changeId(null);
  changeId('322');
  assert.equal(opened.length, 1, 'прежняя лента ещё в DOM');
  changeId('999');
  assert.deepEqual(opened.map(m => m.postId), ['322', '999']);
});

test('7TV не открывает смайл старой ленты под адресом новой темы (#149)', async () => {
  const { scope, document, item, comment, body, opened } = await sevenTvPostFixture(false);
  const button = body.querySelector('button');
  scope.window.location.pathname = '/d/32-slug/45';
  document.dispatchEvent(new Event('fpp-qr:route-change'));
  button.click();
  assert.deepEqual(opened.map(m => [m.postId, m.postNumber]), [['321', 44]]);
  item.setAttribute('data-id', '999');
  button.click();
  assert.equal(opened.length, 1);
  item.setAttribute('data-id', '321');
  scope.window.location.pathname = '/d/99';
  button.click();
  document.dispatchEvent(new Event('fpp-qr:route-change'));
  button.click();
  assert.equal(opened.length, 1);
  comment.classList.add('editing');
  button.click();
  assert.equal(opened[1].sevenTvCaption, 'Cat · Предпросмотр');
  assert.equal(opened[1].postNumber, undefined);
  comment.classList.remove('editing');
  item.setAttribute('data-id', '999');
  document.dispatchEvent(new Event('visibilitychange'));
  button.click();
  assert.equal(opened[2].postId, '999');
});

test('7TV ищет короткий код один раз после снятия editing без замены текста (#119)', async () => {
  const { comment, requests, timers, changeClass, frame } = await sevenTvPostFixture(true);
  changeClass();
  frame();
  assert.deepEqual(requests, []);
  comment.classList.remove('editing');
  changeClass();
  comment.classList.add('editing');
  frame();
  assert.deepEqual(requests, []);
  comment.classList.remove('editing');
  changeClass();
  changeClass();
  frame();
  assert.deepEqual(requests, ['Fresh']);
  changeClass();
  assert.equal(timers.size, 0);
});

test('7TV отменяет поиск после редактирования при смене темы или отключении (#119)', async () => {
  for (const disable of [false, true]) {
    const { scope, document, comment, requests, timers, changeClass, frame } = await sevenTvPostFixture(true);
    comment.classList.remove('editing');
    changeClass();
    assert.equal(timers.size, 1);
    if (disable) {
      scope.settings.ui.sevenTvEnabled = false;
      scope.syncSevenTvState();
    } else {
      scope.window.location.pathname = '/d/99';
      document.dispatchEvent(new Event('fpp-qr:route-change'));
    }
    frame();
    assert.deepEqual(requests, []);
  }
});

test('Хоткей действует только на сообщение под указателем', () => {
  const { load, document } = environment();
  const settings = { ...load('quick-reaction/coreLogic').DEFAULT_SETTINGS, hotkey: 'KeyQ' };
  const controller = load('quick-reaction/controller').createQrController({
    getSettings: () => settings, getReactionMap: () => new Map(), isDestroyed: () => false,
  });
  const item = new ElementStub('div', 'PostStream-item');
  item.setAttribute('data-id', '1');
  item.setAttribute('data-type', 'comment');
  item.matches = s => s.startsWith('.PostStream-item') || s === ':hover';
  item.append(new ElementStub('div', 'Post CommentPost'));
  document.body.append(item);
  const requests = [];
  document.addEventListener('fpp-qr:request', e => requests.push(JSON.parse(e.detail).action));
  const key = { code: 'KeyQ', target: document.body, preventDefault() {}, stopPropagation() {} };
  controller.onPointerOver({ target: item });
  controller.onPointerOver({ target: document.body });
  controller.onDocKeyDown(key);
  assert.equal(requests.length, 0);
  controller.onPointerOver({ target: item });
  controller.onDocKeyDown(key);
  assert.deepEqual(requests, ['react']);
});
