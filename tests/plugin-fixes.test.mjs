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
  setAttribute(name, value) { this[name] = value; }
  getAttribute(name) { return this[name] ?? null; }
  hasAttribute(name) { return name in this; }
  removeAttribute(name) { delete this[name]; }
  appendChild(node) { this.children.push(node); node.parentElement = this; node.isConnected = true; }
  append(...nodes) { nodes.forEach(node => this.appendChild(node)); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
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
  scope.chrome = { runtime: { id: 'test' }, storage: {
    local: { get: () => pending.promise, set: async value => { saved = value; writes++; } },
    onChanged: { addListener: fn => { onChanged = fn; } },
  } };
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

async function moduleSelectionTabs(useLocks = true) {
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
        if (state.writeError) throw Error('Write failed');
        state.saved = structuredClone(value.fpp_enabled_modules);
        for (const listener of listeners) listener({ fpp_enabled_modules: { newValue: state.saved } }, 'local');
      },
    },
    onChanged: { addListener: fn => listeners.push(fn) },
  };
  async function tab() {
    const { scope, load, cache } = environment();
    const live = new Set();
    const registry = ['a', 'b'].map(id => ({
      id, enabledByDefault: true,
      init(ctx) { live.add(id); ctx.onCleanup(() => live.delete(id)); },
      destroy() {},
    }));
    cache.set('registry', { PLUGIN_REGISTRY: registry, getPluginById: id => registry.find(p => p.id === id) });
    scope.chrome = { runtime: { id: 'test' }, storage };
    scope.AbortSignal = AbortSignal;
    if (useLocks) scope.navigator = { locks: {
      request(name, options, run) {
        if (state.lockTimeout) return Promise.reject(new DOMException('Lock timeout', 'TimeoutError'));
        const next = (locks.get(name) ?? Promise.resolve()).then(run ?? options);
        locks.set(name, next.catch(() => {}));
        return next;
      },
    } };
    const loader = load('pluginLoader').pluginLoader;
    await loader.initAll();
    return {
      loader, live,
      enabled: () => Array.from(loader.getSnapshots(), p => p.enabled),
    };
  }
  const persist = async enabled => { await storage.local.set({ fpp_enabled_modules: enabled }); return true; };
  return { first: await tab(), second: await tab(), persist, state };
}

test('Две вкладки сохраняют разные модули одновременно и не теряют неизвестные ключи', async () => {
  for (const useLocks of [true, false]) {
    const { first, second, state } = await moduleSelectionTabs(useLocks);
    const results = await Promise.all([
      first.loader.setModuleEnabled('a', false), second.loader.setModuleEnabled('b', false),
    ]);
    assert.ok(results.every(r => r.ok));
    assert.deepEqual(state.saved, { a: false, b: false, unknown: false });
    if (useLocks) assert.equal(state.writes, 2);
    for (const tab of [first, second]) {
      assert.deepEqual(tab.enabled(), [false, false]);
      assert.equal(tab.live.size, 0);
    }
  }
});

test('Выбор группы и переключатели упорядочены между вкладками и внутри одной вкладки', { timeout: 2000 }, async () => {
  const { first, second, state, persist } = await moduleSelectionTabs();
  const saving = Promise.withResolvers();
  const release = Promise.withResolvers();
  const group = first.loader.setModuleSelection([], async enabled => {
    saving.resolve();
    await release.promise;
    return persist(enabled);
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

async function previewFixture() {
  const env = environment();
  const { load, document, cache } = env;
  let mutations, clones = 0, scans = 0;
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
  cache.set('thread-preview/bridge', {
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
    storage: { get: async () => ({}) }, onCleanup() {}, registerStyle() {}, registerPanel() {}, refreshPanel() {},
    observeDom(fn) { mutations = fn; return () => {}; },
  });
  await flush();
  const open = async i => { rows[i].querySelector('.fp-tp-feed-btn').click(); await flush(); };
  return { ...env, rows, open, pending, mutations, counts: () => ({ clones, scans }) };
}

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
