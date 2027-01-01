import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { transformSync } from 'esbuild';

const root = new URL('../src/modules/extension/', import.meta.url);
const read = name => fs.readFileSync(new URL(name, root), 'utf8');
const run = (ctx, ...files) => files.forEach(file => vm.runInContext(read(file + '.ts'), ctx, { filename: file }));
const bundle = JSON.parse(read('bundles.json')).core;
const coreContext = vm.createContext({ URL });
vm.runInContext(bundle.open + bundle.files.map(read).join('\n') + bundle.close, coreContext);
const core = coreContext.EXBO_QR_CORE;
const flush = () => new Promise(setImmediate);

test('Строка оценок исключена из преломления и стилей кнопок при наведении и нажатии (#105)', () => {
  const ctx = vm.createContext({ window: { addEventListener() {} } });
  run(ctx, 'content/liquid-glass-refraction');
  assert.match(ctx.liquidControlSelector, /\.Button:not\(\.Post-likedBy \*/);
  const controls = read('styles/liquid-glass.css').split('\n').filter(line => line.includes('.Button-emoji-parent'));
  assert.equal(controls.length, 3);
  for (const line of controls) assert.match(line, /\.Button:not\(\.Post-likedBy \*/);
});

test('Общая подложка для пары кнопок шапки снимается при смене разметки и в лёгком режиме', () => {
  let paired = true;
  const active = new Set(['fp-ambient-liquid-glass']);
  const group = {
    closest: selector => selector === '.App-header',
    matches: () => true,
    querySelector: () => paired,
    classList: { contains: cls => active.has(cls), toggle(key, on) { if (on) active.add(key); else active.delete(key); } },
  };
  const ctx = vm.createContext({ window: { addEventListener() {} }, document: {
    documentElement: { classList: { contains: cls => active.has(cls) } },
    querySelectorAll: () => [group],
  } });
  run(ctx, 'content/liquid-glass-refraction', 'content/liquid-glass-navigation');
  ctx.syncLiquidHeaderGroups();
  assert.ok(active.has('fp-liquid-split'));
  paired = false;
  ctx.syncLiquidHeaderGroups();
  assert.ok(!active.has('fp-liquid-split'));
  paired = true;
  active.add('fp-ambient-liquid-glass-light');
  ctx.syncLiquidHeaderGroups();
  assert.ok(!active.has('fp-liquid-split'));
});

test('Смена class в шапке восстанавливает подложку только у затронутой группы без цикла', () => {
  let paired = true, scans = 0, writes = 0;
  const classes = new Set(['Dropdown']);
  const group = {
    nodeType: 1, closest: selector => selector === '.App-header',
    matches: selector => selector.includes('.Dropdown'),
    querySelector() { scans++; return paired; },
    classList: {
      contains: key => classes.has(key),
      toggle(key, on) { writes++; if (on) classes.add(key); else classes.delete(key); }
    }
  };
  const button = { nodeType: 1, classList: { contains: () => false }, matches: () => false, parentElement: group };
  const ctx = vm.createContext({ window: { addEventListener() {} }, isForumPlusActive: () => true, document: {
    documentElement: { classList: { contains: key => key === 'fp-ambient-liquid-glass' } },
    querySelectorAll: () => assert.fail('общий обход при локальной смене класса')
  } });
  run(ctx, 'content/liquid-glass-refraction', 'content/liquid-glass-navigation');
  const init = read('content/content-init.ts');
  vm.runInContext(init.slice(init.indexOf('function processMutationBatch('), init.indexOf('var observer = new MutationObserver(')), ctx);
  const change = (...nodes) => ctx.processMutationBatch(nodes.map(target => ({ type: 'attributes', attributeName: 'class', target })));
  change({ ...button, parentElement: null });
  assert.equal(scans, 0);
  change(group, button, group);
  assert.equal(scans, 1);
  assert.ok(classes.has('fp-liquid-split'));
  change(group);
  assert.equal(writes, 1, 'обработка своей мутации не пишет класс повторно');
  classes.delete('fp-liquid-split');
  change(group);
  assert.ok(classes.has('fp-liquid-split'));
  paired = false;
  change(button);
  assert.ok(!classes.has('fp-liquid-split'));
});

test('Скрытая вкладка ставит оформление на паузу и объединяет обновления стекла (#116)', () => {
  const classes = new Set(), frames = new Map();
  let serial = 0, scans = 0;
  const root = {
    classList: { toggle(cls, on) { if (on) classes.add(cls); else classes.delete(cls); } },
    style: { setProperty() {} },
    querySelectorAll() { scans++; return []; },
  };
  const document = Object.assign(new EventTarget(), { hidden: true, documentElement: root });
  const window = Object.assign(new EventTarget(), {
    requestAnimationFrame(fn) { frames.set(++serial, fn); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); },
  });
  const ctx = vm.createContext({ core, window, document, getActiveAmbientEffectsList: () => [],
    isCanvasAmbientMode: () => false, syncLiquidNavigation() {}, stopAmbientAnimation() {}, stopSnowAnimation() {} });
  run(ctx, 'content/shared-state-and-hooks', 'content/liquid-glass-refraction', 'content/ambient-animation-loop');
  ctx.syncAmbientEffects();
  assert.ok(classes.has('fp-tab-hidden'), 'вкладка открыта сразу в фоне');
  const state = ctx.liquidRefractionState = { host: root, tracked: new Set(), visible: new Set(), frame: 0 };
  const setHidden = flag => { document.hidden = flag; document.dispatchEvent(new Event('visibilitychange')); };
  ctx.scanLiquidRefractionSurfaces(state);
  ctx.scheduleLiquidSurfaceScan(state);
  assert.equal(scans, 0);
  assert.equal(frames.size, 0);
  setHidden(false);
  assert.ok(!classes.has('fp-tab-hidden'));
  assert.equal(frames.size, 1);
  setHidden(true);
  assert.equal(frames.size, 0, 'отменён кадр при быстром переключении');
  setHidden(false);
  ctx.scheduleLiquidSurfaceScan(state);
  assert.equal(frames.size, 1);
  frames.get(state.frame)();
  frames.clear();
  assert.equal(scans, 1);
  setHidden(true);
  setHidden(false);
  assert.equal(frames.size, 0, 'без изменений повторный обход не нужен');
  ctx.globalEnabled = false;
  setHidden(true);
  assert.ok(!classes.has('fp-tab-hidden'));
});

test('reset preserves saved lists through the subsequent starter selection', async () => {
  const button = new EventTarget();
  const lists = {
    userNotes: { demo: 'test' }, vipUsers: ['demo'], feedStopWords: ['test'],
    highlightKeywords: ['word'], installedCatalogFonts: ['gf-rubik']
  };
  let saved;
  const ctx = vm.createContext({
    core, settings: core.normalizeSettings({ ui: { ...lists, compactFeedEnabled: true } }),
    panel: { querySelectorAll: () => [], querySelector: sel => sel === '[data-reset-ui]' ? button : null },
    clearTimeout, saveTimer: null, SETTINGS_KEY: 'settings', GRADIENT_KEY: 'gradient', gradient: {},
    PRESET_KEY: 'presets', presets: [], ONBOARDING_KEY: 'stage', STARTER_RESET_PENDING: 'reset-pending',
    async safeStorageSet(values) { saved = structuredClone(values); return true; },
    syncForumThemeRoot() {}, syncUiControls() {}, applyPostEnhancements() {},
    setStatus() {}, closePanel() {}, syncStarterSettingsChoice() {}
  });
  run(ctx, 'content/theme-panel/panel-ui-settings-controls');
  button.dispatchEvent(new Event('click'));
  await flush();
  assert.equal(saved.settings.ui.compactFeedEnabled, false);
  assert.equal(saved.stage, 'reset-pending');
  for (const [key, value] of Object.entries(lists)) {
    assert.deepEqual(saved.settings.ui[key], value);
    assert.deepEqual(structuredClone(core.buildStarterForumSettings(ctx.settings, 'qol').ui[key]), value);
  }
});

test('the 101st note cannot displace another one, edits and deletes still work, failed writes keep the editor open', async () => {
  const notes = Object.fromEntries(Array.from({ length: 100 }, (_, i) => ['demo' + i, 'test']));
  const slots = new Map();
  const notePopover = {
    style: {},
    querySelector(selector) {
      if (!slots.has(selector)) slots.set(selector, new EventTarget());
      return slots.get(selector);
    }
  };
  let status, writes = 0;
  const ctx = vm.createContext({
    core, settings: core.normalizeSettings({ ui: { userNotes: notes } }),
    notePopover, window: new EventTarget(), panel: { querySelector() {} },
    getCurrentSessionUsername: () => '', setStatus(s) { status = s; },
    async saveStorage() { writes++; return true; }
  });
  run(ctx, 'content/post-enhancements', 'content/theme-panel/user-notes');
  ctx.applyPostEnhancements = () => {};
  for (const key of ['newdemo', '777']) {
    ctx.npActiveKey = key;
    ctx.npInput.value = 'new text';
    ctx.npSaveBtn.dispatchEvent(new Event('click'));
    await flush();
    assert.equal(writes, 0);
    assert.deepEqual(structuredClone(ctx.settings.ui.userNotes), notes);
    assert.match(ctx.npError.textContent, /100/);
    assert.equal(ctx.npError.hidden, false);
    assert.equal(ctx.npActiveKey, key);
    assert.equal(ctx.npInput.value, 'new text');
  }
  await ctx.saveUserNote('demo89', 'changed');
  assert.equal(ctx.settings.ui.userNotes.demo89, 'changed');
  await ctx.saveUserNote('demo89', '');
  await ctx.saveUserNote('777', 'new text');
  assert.equal(writes, 3);
  assert.equal(ctx.settings.ui.userNotes['777'], 'new text');
  assert.equal(ctx.settings.ui.userNotes.demo99, 'test');
  assert.equal(notePopover.hidden, true);
  ctx.saveStorage = async () => false;
  notePopover.hidden = false;
  ctx.npActiveKey = 'demo3';
  await ctx.saveUserNote('demo3', 'do not persist');
  assert.equal(ctx.settings.ui.userNotes.demo3, 'test');
  assert.match(status, /Не удалось/);
  assert.equal(notePopover.hidden, false);
});

test('post signatures stay private while removing the DOM marker still forces a fresh pass', () => {
  const noop = () => {};
  const node = () => ({
    dataset: {}, isConnected: true, parentElement: {}, classList: { contains: () => false, toggle: noop, remove: noop },
    querySelector: () => null, querySelectorAll: () => []
  });
  const body = node(), comment = node(), item = node();
  comment.querySelector = s => s === '.Post-body' ? body : null;
  item.querySelector = s => s === '.CommentPost' ? comment : null;
  item.getAttribute = () => 'comment';
  let updates = 0;
  const ctx = vm.createContext({
    core, document: { querySelector: () => ({ querySelectorAll: () => [item] }) },
    getCurrentThreadInfo: () => null, detectOpUsername: () => '', applyOpOnlyFilterClasses: noop,
    getCurrentSessionUsername: () => 'session', applyExactTimestamps: noop, applyKeywordHighlights() { updates++; }
  });
  run(ctx, 'content/shared-state-and-hooks', 'content/post-enhancements');
  ctx.settings = core.normalizeSettings({ ui: { userNotes: { other: 'private' }, vipUsers: ['vip'], highlightKeywords: ['keyword'] } });
  ctx.threadsData.postBookmarks = [{ key: 'secret' }];
  ctx.applyPostEnhancements();
  ctx.applyPostEnhancements();
  assert.equal(updates, 1);
  assert.equal(item.dataset.fpSig, '1');
  assert.equal(item.dataset.fpKwSig, undefined);
  delete item.dataset.fpSig;
  ctx.applyPostEnhancements();
  assert.equal(updates, 2);
  ctx.settings.ui.userNotes.other = 'updated';
  ctx.applyPostEnhancements();
  assert.equal(updates, 3);
});

test('the feed batches newly loaded IDs over the isolated/page bridge and reuses creation dates', async () => {
  const document = new EventTarget();
  document.querySelector = () => null;
  const iso = '2026-01-02T03:04:05.000Z';
  const calls = [];
  document.addEventListener('fpp-qr:request', e => calls.push(JSON.parse(e.detail)));
  const store = { getById(type, id) {
    if (type !== 'discussions' || id === '2') return undefined;
    if (id === '3') throw new Error('partial model');
    if (id === '4') return { data: { attributes: { createdAt: iso } } };
    return { createdAt: () => new Date(iso) };
  } };
  const pageWindow = Object.assign(new EventTarget(), { history: {}, app: { store } });
  const page = vm.createContext({ document, window: pageWindow, CustomEvent });
  run(page, 'page-bridge/bridge-constants', 'page-bridge/forum-search-and-live-thread', 'page-bridge/request-dispatcher-and-routing');
  const window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
  let updates = 0, reads = 0;
  const ctx = vm.createContext({
    document, window, CustomEvent, crypto, queueMicrotask, core,
    readFlarumInitialPayload() {
      reads++;
      return { apiDocument: { data: [{ type: 'discussions', id: '1', attributes: { createdAt: iso } }] } };
    },
    applyDiscussionFeedFilter() { updates++; }
  });
  run(ctx, 'content/shared-state-and-hooks', 'content/forum-search-and-live-thread', 'content/thread-tracking-and-timestamps');
  assert.equal(ctx.getDiscussionCreatedIso('1'), iso);
  for (let id = 2; id <= 65; id++) {
    ctx.getDiscussionCreatedIso(String(id));
    ctx.getDiscussionCreatedIso(String(id));
  }
  await flush();
  assert.deepEqual(calls.map(c => c.payload.ids.length), [60, 4]);
  assert.equal(reads, 1);
  assert.equal(updates, 1);
  assert.equal(ctx.getDiscussionCreatedIso('4'), iso);
  assert.equal(ctx.getDiscussionCreatedIso('65'), iso);
  assert.equal(ctx.getDiscussionCreatedIso('3'), '');
  assert.equal(ctx.getDiscussionCreatedIso('2'), '');
  await flush();
  assert.equal(calls.length, 2);
});

function forumSearchContext() {
  const document = new EventTarget();
  class Element extends EventTarget {
    children = [];
    selectors = new Map();
    value = '';
    textContent = '';
    style = { setProperty() {}, removeProperty() {} };
    classList = { contains: () => false };
    querySelector(selector) {
      if (!this.selectors.has(selector)) {
        const el = new Element();
        if (selector === 'form') {
          el.fields = { author: new Element(), keywords: new Element() };
          el.elements = { namedItem: name => el.fields[name] };
        }
        this.selectors.set(selector, el);
      }
      return this.selectors.get(selector);
    }
    matches() { return false; }
    contains(el) { return this.children.includes(el); }
    appendChild(child) { this.children.push(child); }
    prepend(child) { this.children.unshift(child); }
    replaceChildren() { this.children = []; }
    remove() { dropdown.children = dropdown.children.filter(child => child !== this); }
    focus() { document.activeElement = this; }
    getBoundingClientRect() { return { top: 0, bottom: 720, right: 410 }; }
    getAttribute() { return null; }
    setAttribute() {}
    removeAttribute() {}
    toggleAttribute() {}
  }
  const root = new Element(), input = new Element(), dropdown = root.querySelector('.Search-results');
  input.closest = () => root;
  document.createElement = () => new Element();
  document.getElementById = () => null;
  const window = Object.assign(new EventTarget(), {
    setTimeout, clearTimeout, innerWidth: 390, innerHeight: 720, matchMedia: () => ({ matches: true })
  });
  const ctx = vm.createContext({
    window, document, AbortController, Event, location: { pathname: '/' },
    isForumPlusActive: () => true, settings: { ui: { forumSearchEnabled: true } },
    MutationObserver: class { observe() {} disconnect() {} },
    FormData: class extends Map {
      constructor(form) { super(Object.entries(form.fields).map(([name, field]) => [name, field.value])); }
    }
  });
  run(ctx, 'content/forum-search-and-live-thread');
  // Подсказки ников и подсветка текста не участвуют в смене фокуса и пагинации.
  ctx.bindForumSearchAuthors = ctx.bindForumSearchHints = () => () => {};
  ctx.bindForumSearchKeywords = () => {};
  ctx.makeSearchAvatar = () => new Element();
  const requests = [];
  ctx.requestForumRead = (_action, payload) => new Promise(resolve => requests.push({ ...payload, resolve }));
  function open() {
    input.focus();
    ctx.openForumSearch(input);
    const tools = dropdown.children[0], form = tools.querySelector('form');
    const results = tools.querySelector('[data-search-results]');
    const submit = form.querySelector('button[type="submit"]');
    function search(pointerType) {
      tools.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType }));
      submit.focus();
      form.dispatchEvent(new Event('submit'));
    }
    return { form, results, submit, search, tools };
  }
  return { ctx, input, root, document, requests, open };
}

test('Поиск сохраняет фокус вне текстового поля при касании, а на ПК возвращает в строку (#119)', async () => {
  const { ctx, input, document, requests, open } = forumSearchContext();
  input.value = 'тест';
  const panel = open();
  panel.search('touch');
  assert.equal(document.activeElement, panel.form);
  requests[0].resolve({ ok: true, rows: [{ path: '/d/1' }], next: 30 });
  await flush();
  panel.search('touch');
  assert.equal(document.activeElement, panel.form);
  ctx.closeForumSearch();
  const restored = open();
  assert.equal(restored.results.children.length, 1);
  assert.equal(restored.submit.textContent, 'Продолжить поиск');
  assert.equal(requests.length, 2, 'открытие не возобновляет запросы само');
  requests[1].resolve({ ok: true, rows: [{ path: '/d/2' }], next: 60 });
  await flush();
  restored.search('mouse');
  assert.equal(document.activeElement, input);
  assert.deepEqual(requests.map(r => r.offset), [0, 30, 30], 'ответ закрытой панели не сдвигает позицию');
  requests[2].resolve({ ok: true, rows: [], next: null });
  await flush();
});

test('Поиск восстанавливает черновик и страницу результатов до изменения фильтра или отключения (#119)', async () => {
  const { ctx, document, requests, open } = forumSearchContext();
  open().form.fields.keywords.value = 'апни, прицел';
  ctx.closeForumSearch();
  const panel = open();
  assert.equal(panel.form.fields.keywords.value, 'апни, прицел');
  panel.search('touch');
  requests[0].resolve({ ok: true, rows: Array.from({ length: 5 }, (_, i) => ({ path: '/d/1/' + (i + 1) })), next: 50 });
  await flush();
  panel.tools.querySelector('[data-search-more]').dispatchEvent(new Event('click'));
  document.dispatchEvent(new Event('fpp-qr:route-change'));
  const restored = open();
  assert.equal(restored.results.children.length, 1);
  assert.equal(restored.results.children[0].children[0].href, '/d/1/5');
  restored.form.fields.keywords.value = 'другой';
  restored.form.dispatchEvent(new Event('input'));
  ctx.closeForumSearch();
  const changed = open();
  assert.equal(changed.results.children.length, 0);
  assert.equal(changed.form.fields.keywords.value, 'другой');
  ctx.settings.ui.forumSearchEnabled = false;
  ctx.syncForumSearch();
  ctx.settings.ui.forumSearchEnabled = true;
  assert.equal(open().form.fields.keywords.value, '');
});

test('Штатный крестик EXBO очищает запрос и продолжение, сохраняя фильтры (#119)', async () => {
  for (const closed of [true, false]) {
    const { ctx, document, input, root, requests, open } = forumSearchContext();
    input.value = 'старый';
    const panel = open();
    panel.form.fields.author.value = 'Tester';
    panel.search('mouse');
    requests[0].resolve({ ok: true, rows: [{ path: '/d/3' }], next: 40 });
    await flush();
    const target = closed ? document : root;
    if (closed) ctx.closeForumSearch();
    target.closest = selector => selector.endsWith('.Search-clear') ? target : null;
    target.dispatchEvent(new Event('click'));
    if (!closed) ctx.closeForumSearch();
    input.value = ''; // перерисовка Flarum
    const restored = open();
    assert.equal(input.value, '');
    assert.equal(restored.form.fields.author.value, 'Tester');
    assert.equal(restored.results.children.length, 0);
    restored.search('touch');
    assert.equal(requests[1].query, '');
    assert.equal(requests[1].offset, 0);
    requests[1].resolve({ ok: true, rows: [], next: null });
    await flush();
  }
});

test('Программная смена строки без input сбрасывает результаты и курсор старого поиска (#119)', async () => {
  for (const close of [true, false]) {
    const { input, open, requests, document } = forumSearchContext();
    input.value = 'старый';
    const panel = open();
    panel.form.fields.author.value = 'Tester';
    panel.search('mouse');
    requests[0].resolve({ ok: true, rows: [{ path: '/d/2' }], next: 35 });
    await flush();
    input.value = 'новый';
    if (close) document.dispatchEvent(new Event('fpp-qr:route-change'));
    const current = close ? open() : panel;
    if (close) assert.equal(current.results.children.length, 0);
    assert.equal(current.form.fields.author.value, 'Tester');
    current.search('touch');
    assert.deepEqual([requests[1].query, requests[1].offset], ['новый', 0]);
    requests[1].resolve({ ok: true, rows: [], next: null });
    await flush();
  }
});

test('Смена строки без input во время поиска отбрасывает запоздалый ответ и его продолжение (#119)', async () => {
  for (const rows of [[], [{ path: '/d/2' }]]) {
    const { input, open, requests, document } = forumSearchContext();
    input.value = 'старый';
    const panel = open();
    panel.form.fields.author.value = 'Tester';
    panel.search('touch');
    panel.tools.querySelector('[data-search-cancel]').focus();
    input.value = 'новый';
    requests[0].resolve({ ok: true, rows, next: 35 });
    await flush();
    assert.equal(requests.length, 1);
    assert.equal(panel.results.children.length, 0);
    assert.equal(panel.tools.querySelector('.fp-search-progress').hidden, true);
    assert.equal(panel.submit.disabled, false);
    assert.equal(panel.submit.textContent, 'Найти');
    assert.equal(document.activeElement, panel.form);
    panel.search('touch');
    assert.deepEqual([requests[1].query, requests[1].author, requests[1].offset], ['новый', 'Tester', 0]);
    requests[1].resolve({ ok: true, rows: [], next: null });
    await flush();
  }
});

test('Листание после смены строки без input сбрасывает сохранённые страницы, не запрашивая старые (#119)', async () => {
  for (const direction of ['back', 'more']) {
    const { ctx, input, open, requests } = forumSearchContext();
    input.value = 'старый';
    const panel = open();
    panel.search('mouse');
    const rows = Array.from({ length: 5 }, (_, i) => ({ path: '/d/1/' + (i + 1) }));
    requests[0].resolve({ ok: true, rows, next: 35 });
    await flush();
    const click = key => panel.tools.querySelector('[data-search-' + key + ']').dispatchEvent(new Event('click'));
    if (direction === 'back') click('more');
    input.value = 'новый';
    click(direction);
    assert.equal(panel.results.children.length, 0);
    assert.equal(panel.submit.textContent, 'Найти');
    assert.equal(requests.length, 1);
    ctx.closeForumSearch();
    assert.equal(open().results.children.length, 0);
  }
});

test('Старая ссылка после восстановления поиска не открывается при смене строки без input (#119)', async () => {
  for (const type of ['click', 'auxclick', 'contextmenu', 'dragstart']) {
    const { ctx, input, open, requests } = forumSearchContext();
    input.value = 'старый';
    const panel = open();
    panel.form.fields.author.value = 'Tester';
    panel.search('mouse');
    requests[0].resolve({ ok: true, rows: [{ path: '/d/5/2' }], next: 35 });
    await flush();
    ctx.closeForumSearch();
    const current = open();
    assert.equal(current.results.children[0].children[0].href, '/d/5/2');
    const activate = () => current.results.dispatchEvent(new Event(type, { cancelable: true }));
    assert.equal(activate(), true);
    input.value = 'новый';
    assert.equal(activate(), false);
    assert.equal(current.results.children.length, 0);
    assert.equal(requests.length, 1);
    assert.equal(current.submit.textContent, 'Найти');
    current.search('touch');
    assert.deepEqual([requests[1].query, requests[1].author, requests[1].offset], ['новый', 'Tester', 0]);
    requests[1].resolve({ ok: true, rows: [], next: null });
    await flush();
  }
});

test('Повторное открытие поиска синхронизирует пустое поле с моделью Flarum ровно один раз (#119)', () => {
  const { ctx, input, open } = forumSearchContext();
  const writes = [];
  input.addEventListener('input', e => writes.push([e.target.value, e.bubbles]));
  input.value = 'прицел';
  open();
  ctx.closeForumSearch();
  input.value = '';
  open();
  assert.deepEqual(writes, [['прицел', true]]);
  ctx.closeForumSearch();
  input.value = 'другая тема';
  open();
  assert.equal(input.value, 'другая тема');
  assert.equal(writes.length, 1);
});

test('Поиск настроек сохраняет фокус и выделение при смене высоты в обе стороны (#119)', () => {
  for (const nativeMove of [true, false]) {
    const media = Object.assign(new EventTarget(), { matches: false }), document = new EventTarget();
    const field = {
      selectionStart: 2, selectionEnd: 5, selectionDirection: 'backward',
      matches: () => true,
      focus() { document.activeElement = this; },
      setSelectionRange(start, end, direction) {
        Object.assign(this, { selectionStart: start, selectionEnd: end, selectionDirection: direction });
      }
    };
    const container = () => ({
      moveBefore: nativeMove ? function (node) { node.parentElement = this; } : undefined,
      insertBefore(node) {
        document.activeElement = null;
        field.setSelectionRange(0, 0, 'none');
        node.parentElement = this;
      },
      append(node) { node.parentElement = this; }
    });
    const panel = container(), scroll = container(), footer = {};
    const block = { parentElement: panel, contains: el => el === field };
    panel.querySelector = s => ({ '.fp-settings-search': block, '.fp-scroll': scroll, '.fp-foot': footer })[s];
    run(vm.createContext({ panel, document, window: { matchMedia: () => media }, syncNewFeatureBadges() {}, syncComposerHelpers() {} }),
      'content/theme-panel/badge-auto-seen-and-hover-card');
    field.focus();
    for (const matches of [true, false]) {
      media.matches = matches;
      media.dispatchEvent(new Event('change'));
      assert.equal(block.parentElement, matches ? scroll : panel);
      assert.equal(footer.parentElement, block.parentElement);
      assert.equal(document.activeElement, field);
      assert.deepEqual([field.selectionStart, field.selectionEnd, field.selectionDirection], [2, 5, 'backward']);
    }
    document.activeElement = null;
    media.matches = true;
    media.dispatchEvent(new Event('change'));
    assert.equal(document.activeElement, null, 'не открывать клавиатуру без фокуса');
  }
});

function onboardingContext(url = 'https://forum.exbo.net/?forumplus-welcome=1') {
  class Element extends EventTarget {
    style = { setProperty() {} };
    classList = { toggle() {} };
    dataset = {};
    nodes = new Map();
    open = false;
    showModal() { this.open = true; }
    close() { this.open = false; }
    focus() {}
    scrollIntoView() {}
    setAttribute() {}
    removeAttribute() {}
    toggleAttribute() {}
    replaceChildren(...children) { this.children = children; }
    append() {}
    prepend() {}
    appendChild() {}
    querySelectorAll() { return []; }
    querySelector(selector) {
      if (!this.nodes.has(selector)) this.nodes.set(selector, new Element());
      return this.nodes.get(selector);
    }
  }
  const ctx = vm.createContext({
    window: {
      matchMedia: () => Object.assign(new EventTarget(), { matches: true }),
      location: { href: url }, history: { replaceState() {} }, setTimeout, clearTimeout
    },
    URL, core, AbortController, settings: core.normalizeSettings({}), gradient: {}, launch: new Element(),
    STARTER_RESET_PENDING: 'reset-pending', ONBOARDING_KEY: 'stage', whenForumAppReady: show => show(),
    panel: new Element(), buildFPlusLogoSvg: () => '',
    document: { documentElement: new Element(), body: new Element(), createElement: () => new Element(),
      createElementNS: () => new Element() }
  });
  run(ctx, 'content/theme-panel/onboarding-tour', 'content/theme-panel/starter-settings-choice');
  ctx.click = action => ctx.tourCard.querySelector('[data-tour-' + action + ']').dispatchEvent(new Event('click'));
  return ctx;
}

test('«К модулям» пропускает демонстрацию 7TV, «Далее» её показывает (#119)', () => {
  const ctx = onboardingContext();
  assert.equal(new Set(ctx.tourIcons).size, ctx.tourSteps.length);
  const demo = ctx.tourSteps.findIndex(step => step.id === 'seven-tv');
  const click = ctx.click;
  ctx.tourStepIndex = demo - 1;
  click('next');
  assert.equal(ctx.tourStepIndex, demo);
  ctx.tourStepIndex = 0;
  click('jump');
  assert.equal(ctx.tourSteps[ctx.tourStepIndex].id, 'true-ignore');
});

test('Первый запуск заканчивается выбором набора после обзора, пропуска и Escape (#178)', async () => {
  for (const exit of ['next', 'skip', 'cancel']) {
    const ctx = onboardingContext();
    const writes = [];
    ctx.saveForumModuleSelection = async (...args) => {
      writes.push(args);
      return writes.length === 1 ? null : { stage: 'complete', applied: true };
    };
    ctx.syncStarterSettingsChoice('welcome-pending');
    assert.ok(ctx.tourCard.open);
    assert.doesNotMatch(ctx.tourCard.innerHTML, /data-tour-settings|type="checkbox"/);
    if (exit === 'next') {
      for (const _ of ctx.tourSteps) ctx.click('next');
    } else if (exit === 'cancel') ctx.tourCard.dispatchEvent(new Event('cancel'));
    else ctx.click('skip');
    assert.equal(ctx.tourCard.open, false);
    assert.ok(ctx.onboardingOverlay.open && !ctx.starterChoiceScreen.hidden);
    assert.doesNotMatch(ctx.starterSettingsCard.innerHTML, /data-starter-skip/);
    assert.match(ctx.starterSettingsCard.innerHTML, /Оставить мои настройки/);
    ctx.showStarterSettingsConfirmation('qol-visual', 'QoL');
    ctx.onboardingOverlay.dispatchEvent(new Event('cancel'));
    assert.ok(ctx.starterConfirmScreen.hidden);
    ctx.onboardingOverlay.close();
    ctx.onboardingOverlay.dispatchEvent(new Event('close'));
    assert.ok(ctx.onboardingOverlay.open);
    assert.equal(writes.length, 0);
    await ctx.applyStarterSettings('keep');
    assert.ok(!ctx.starterError.hidden && ctx.onboardingOverlay.open);
    await ctx.applyStarterSettings('keep');
    assert.deepEqual(writes, [[null, 'complete', false], [null, 'complete', false]]);
    assert.equal(ctx.onboardingOverlay.open, false);
  }
});

test('Завершение в другой вкладке, перезагрузка и повторный обзор не меняют выбранные настройки (#178)', async () => {
  const ctx = onboardingContext();
  ctx.syncStarterSettingsChoice('welcome-pending');
  ctx.syncStarterSettingsChoice('complete', true);
  assert.ok(!ctx.tourCard.open && !ctx.onboardingOverlay.open);
  ctx.syncStarterSettingsChoiceHook('welcome-pending');
  assert.equal(ctx.tourCard.open, false);
  const reload = onboardingContext('https://forum.exbo.net/');
  reload.syncStarterSettingsChoice('welcome-pending');
  assert.ok(reload.onboardingOverlay.open);
  reload.syncStarterSettingsChoice('complete');
  reload.startOnboardingGuide();
  reload.click('skip');
  assert.ok(!reload.tourCard.open && !reload.onboardingOverlay.open);
  reload.startOnboardingGuide();
  reload.click('jump');
  reload.click('next');
  assert.equal(reload.tourCard.querySelector('[data-tour-presets]').hidden, false);
  reload.click('presets');
  assert.ok(reload.onboardingOverlay.open);
  reload.syncStarterSettingsChoiceHook('complete');
  assert.ok(reload.onboardingOverlay.open);
  await reload.applyStarterSettings('keep');
  assert.ok(!reload.onboardingOverlay.open);
});

test('Первый запуск дожидается медленного форума и прекращает ожидание после выбора в соседней вкладке (#178)', () => {
  for (const completed of [false, true]) {
    const ctx = onboardingContext();
    let ready = false, notify;
    const timers = new Set();
    ctx.window.setTimeout = fn => { timers.add(fn); return fn; };
    ctx.window.clearTimeout = fn => timers.delete(fn);
    ctx.document.querySelector = selector => selector === '.App-content' && ready;
    ctx.MutationObserver = class {
      constructor(callback) { notify = callback; }
      observe() {}
      disconnect() { notify = null; }
    };
    vm.runInContext(transformSync(read('content/seven-tv-intro.ts'), { loader: 'ts' }).code, ctx);
    ctx.syncStarterSettingsChoiceHook('welcome-pending');
    for (const fn of timers) fn(); // Срок ожидания обычной карточки обновления уже истёк.
    assert.ok(!ctx.tourCard.open && !ctx.onboardingOverlay.open);
    if (completed) {
      ctx.syncStarterSettingsChoice('complete', true);
      assert.equal(notify, null);
    }
    ready = true;
    notify?.();
    assert.equal(notify, null);
    assert.equal(ctx.tourCard.open, !completed);
    if (!completed) ctx.click('skip');
    assert.equal(ctx.onboardingOverlay.open, !completed);
  }
});

test('Открытая вручную инструкция до завершения восстановления не обходит первый выбор (#178)', () => {
  for (const url of ['https://forum.exbo.net/?forumplus-welcome=1', 'https://forum.exbo.net/']) {
    const ctx = onboardingContext(url);
    ctx.startOnboardingGuide();
    ctx.syncStarterSettingsChoiceHook('welcome-pending');
    if (ctx.tourCard.open) {
      assert.equal(ctx.onboardingOverlay.open, false);
      ctx.click('skip');
    }
    assert.ok(!ctx.tourCard.open && ctx.onboardingOverlay.open);
    assert.equal(ctx.starterReselect, false);
  }
});

test('Отложенный запуск не открывает наборы заново после их применения или сброса в этой вкладке (#178)', async () => {
  const ctx = onboardingContext();
  ctx.startOnboardingGuide();
  ctx.click('jump');
  ctx.click('next');
  ctx.click('presets');
  ctx.applyForumSettingsSelection = (settings, gradient, modules, commit) => commit({ settings, modules });
  ctx.saveForumModuleSelection = async () => ({ applied: true, stage: 'complete' });
  await ctx.applyStarterSettings('off');
  ctx.syncStarterSettingsChoiceHook('welcome-pending');
  assert.ok(!ctx.tourCard.open && !ctx.onboardingOverlay.open);
  const reset = onboardingContext();
  reset.syncStarterSettingsChoice('reset-pending');
  reset.syncStarterSettingsChoiceHook('complete');
  assert.equal(reset.onboardingOverlay.open, true);
});

test('Набор решает, какие модули работают. Подключение 7TV требует явного выбора (#178)', async () => {
  for (const [preset, optIn] of [['off', false], ['qol', false], ['qol-visual', false], ['qol-visual', true]]) {
    const ctx = onboardingContext();
    let saved;
    ctx.applyForumSettingsSelection = (settings, gradient, modules, commit) => commit({ settings, modules });
    ctx.saveForumModuleSelection = async (values, stage) => {
      saved = values;
      return { applied: true, stage };
    };
    ctx.syncStarterSettingsChoice('reset-pending');
    ctx.showStarterSettingsConfirmation(preset, preset);
    const screen = ctx.starterConfirmScreen;
    assert.equal(screen.querySelector('[data-starter-seven-tv]').hidden, preset !== 'qol-visual');
    assert.equal(screen.querySelector('[data-starter-with-seven-tv]').hidden, preset !== 'qol-visual');
    assert.equal(saved, undefined);
    screen.querySelector(optIn ? '[data-starter-with-seven-tv]' : '[data-starter-apply]').dispatchEvent(new Event('click'));
    await flush();
    assert.deepEqual([...saved.modules], preset === 'off' ? [] : ['exbo-quick-reaction', 'thread-preview', 'true-ignore']);
    assert.equal(saved.settings.ui.sevenTvEnabled, optIn);
    assert.equal(saved.settings.ui.liveDiscussionEnabled, preset !== 'off');
    assert.equal(ctx.onboardingOverlay.open, false);
  }
});

test('При постоянном отказе записи можно оставить настройки только до перезагрузки (#178)', async () => {
  const ctx = onboardingContext('https://forum.exbo.net/');
  ctx.syncStarterSettingsChoiceHook('welcome-pending');
  let attempts = 0;
  ctx.saveForumModuleSelection = async () => { attempts++; return null; };
  await ctx.applyStarterSettings('keep');
  const fallback = ctx.starterSettingsCard.querySelector('[data-starter-local]');
  assert.equal(fallback.hidden, false);
  assert.equal(fallback.disabled, false);
  fallback.dispatchEvent(new Event('click'));
  ctx.onboardingOverlay.dispatchEvent(new Event('close'));
  ctx.syncStarterSettingsChoiceHook('welcome-pending');
  assert.equal(ctx.onboardingOverlay.open, false);
  assert.equal(attempts, 1);
  const next = onboardingContext('https://forum.exbo.net/');
  next.syncStarterSettingsChoiceHook('welcome-pending');
  assert.equal(next.onboardingOverlay.open, true);
  assert.equal(next.starterSettingsCard.querySelector('[data-starter-local]').hidden, true);
  ctx.syncStarterSettingsChoice('reset-pending');
  await ctx.applyStarterSettings('keep');
  fallback.dispatchEvent(new Event('click'));
  ctx.openStarterChoice(true);
  ctx.applyForumSettingsSelection = (settings, gradient, modules, commit) => commit({ settings, modules });
  let reselect;
  ctx.saveForumModuleSelection = async (...args) => {
    reselect = args[3];
    return { stage: reselect ? 'reset-pending' : 'complete', applied: !reselect };
  };
  await ctx.applyStarterSettings('qol');
  assert.equal(reselect, false);
  assert.equal(ctx.onboardingOverlay.open, false);
});

test('После временного отказа первый выбор можно подтвердить из повторного обзора без перезагрузки (#178)', async () => {
  for (const stage of ['welcome-pending', true, 'reset-pending']) {
    const ctx = onboardingContext('https://forum.exbo.net/');
    ctx.syncStarterSettingsChoiceHook(stage);
    let writes = 0;
    ctx.saveForumModuleSelection = async () => ++writes === 1 ? null : { stage: 'complete', applied: true };
    await ctx.applyStarterSettings('keep');
    ctx.starterFallback.dispatchEvent(new Event('click'));
    ctx.startOnboardingGuide();
    ctx.click('jump');
    ctx.click('next');
    ctx.click('presets');
    await ctx.applyStarterSettings('keep');
    assert.equal(writes, 2, String(stage));
    assert.equal(ctx.onboardingOverlay.open, false);
    ctx.openStarterChoice(true);
    await ctx.applyStarterSettings('keep');
    assert.equal(writes, 2, 'после подтверждения повторная инструкция ничего не записывает');
  }
});

test('Завершение обзора старой версии не отменяет сброс из соседней вкладки (#178)', async () => {
  for (const stage of ['guide-pending', 'reset-pending', 'complete']) {
    const ctx = onboardingContext();
    const local = { stage };
    ctx.getExtensionStorage = () => ({});
    ctx.showStorageUnavailable = () => assert.fail('локальное хранилище доступно');
    ctx.withLocalSettingsLock = async (_storage, write, keys) => {
      assert.ok(keys.includes('stage'));
      return write(null, local);
    };
    let writes = 0;
    ctx.safeStorageSet = async values => { writes++; Object.assign(local, values); return true; };
    ctx.syncStarterSettingsChoice('guide-pending');
    ctx.click('skip');
    await flush();
    assert.equal(writes, stage === 'guide-pending' ? 1 : 0);
    assert.equal(local.stage, stage === 'reset-pending' ? stage : 'complete');
  }
});

test('Сброс в другой вкладке отменяет ожидающий выбор и защищает новый диалог от позднего ответа (#178)', async () => {
  for (const beforeSend of [true, false]) {
    const ctx = onboardingContext();
    const gate = Promise.withResolvers();
    let writes = 0;
    ctx.applyForumSettingsSelection = async (settings, gradient, modules, commit) => {
      if (beforeSend) await gate.promise;
      const saved = await commit({ settings, modules });
      if (!beforeSend) await gate.promise;
      return saved;
    };
    ctx.saveForumModuleSelection = async () => { writes++; return { stage: 'complete', applied: true }; };
    ctx.openStarterChoice(true);
    const old = ctx.applyStarterSettings('qol-visual', true);
    await flush();
    ctx.syncStarterSettingsChoice('reset-pending', true);
    assert.ok(!ctx.starterSaveInProgress);
    gate.resolve();
    await old;
    assert.equal(writes, beforeSend ? 0 : 1);
    assert.ok(ctx.onboardingOverlay.open && !ctx.starterChoiceScreen.hidden && ctx.starterError.hidden);
    await ctx.applyStarterSettings('keep');
    assert.equal(ctx.onboardingOverlay.open, false);
  }
});

test('Долгая запись выбора 7TV не допускает ложного отказа и повторной смены набора (#178)', async () => {
  const ctx = onboardingContext();
  const reply = Promise.withResolvers();
  const timers = new Set();
  ctx.window.setTimeout = fn => { timers.add(fn); return fn; };
  ctx.window.clearTimeout = fn => timers.delete(fn);
  ctx.applyForumSettingsSelection = (settings, gradient, modules, commit) => commit({ settings, modules });
  let writes = 0;
  ctx.saveForumModuleSelection = () => { writes++; return reply.promise; };
  ctx.openStarterChoice(true);
  ctx.showStarterSettingsConfirmation('qol-visual', 'QoL');
  const saving = ctx.applyStarterSettings('qol-visual', true);
  for (const timeout of [...timers]) timeout();
  await flush();
  await ctx.applyStarterSettings('keep');
  assert.ok(ctx.starterSaveInProgress && ctx.onboardingOverlay.open && ctx.starterError.hidden);
  const fallback = ctx.starterSettingsCard.querySelector('[data-starter-local]');
  assert.equal(fallback.hidden, false);
  fallback.dispatchEvent(new Event('click'));
  assert.equal(ctx.onboardingOverlay.open, false);
  await ctx.applyStarterSettings('off');
  ctx.openStarterChoice(true);
  assert.equal(ctx.starterWait.hidden, false);
  reply.resolve({ stage: 'complete', applied: true });
  await saving;
  assert.equal(writes, 1);
  assert.equal(ctx.onboardingOverlay.open, true);
  assert.equal(ctx.starterWait.hidden, true);
  assert.equal(fallback.hidden, true);
  await ctx.applyStarterSettings('keep');
  assert.equal(ctx.onboardingOverlay.open, false);
});

function starterStorageContext() {
  const { ctx, local, writes, cloud, timers } = backupImportContext();
  const map = {
    settings: 'exboQrSettings', gradient: 'forumPlusThemeGradient', global: 'fpp_global_enabled',
    modules: 'fpp_enabled_modules', onboarding: 'forumPlusOnboardingPending', meta: 'forumPlusWriteMeta'
  };
  const reverse = Object.fromEntries(Object.entries(map).map(([k, v]) => [v, k]));
  const remap = (obj, names) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [names[k] ?? k, v]));
  local.onboarding = 'complete';
  local.settings.ui.cloudSyncEnabled = true;
  ctx.settings = core.normalizeSettings(local.settings);
  const deliver = listenForLocalWrites(ctx);
  let handler, onConnect;
  const chrome = {
    runtime: {
      id: 'test', onInstalled: { addListener() {} }, onMessage: { addListener(fn) { handler = fn; } },
      onConnect: { addListener(fn) { onConnect = fn; } }
    },
    storage: { local: {
      async get(keys) { return remap(await ctx.chrome.storage.local.get(keys.map(k => reverse[k] ?? k)), map); },
      async set(values) { await ctx.chrome.storage.local.set(remap(values, reverse)); }
    } }
  };
  vm.runInNewContext(read('../../background.js'), { chrome });
  Object.assign(ctx, {
    getComposerAutoGradState: () => ({}), closeNotePopover() {}, renderModulesTab() {}, setGlobalEnabled() {},
    sendBgMessage: msg => new Promise(resolve => handler(
      { ...msg, values: structuredClone(remap(msg.values, map)) },
      { id: 'test', url: 'https://forum.exbo.net/' }, resolve
    ))
  });
  ctx.window.__FPP_PLUGIN_SYSTEM__ = { STORAGE_KEY: 'modules', setModuleSelection: (_, persist) => persist({}) };
  vm.runInContext(read('content/theme-panel/panel-actions-and-backup.ts').split('var disableEnhancementsButton')[0], ctx);
  const apply = (preset = 'qol-visual') => ctx.applyForumSettingsSelection(
    core.buildStarterForumSettings(ctx.settings, preset, true),
    { ...ctx.gradient, enabled: false }, [], async (values, retainSevenTv) =>
      (await ctx.saveForumModuleSelection(values, 'complete', preset !== 'off', true, retainSevenTv)).applied
  );
  // Тумблер в соседней вкладке и выбор набора проходят через одну очередь фона.
  function connectSettings({ name }) {
    let grant, release;
    onConnect({
      name, sender: { id: 'test', url: 'https://forum.exbo.net/' },
      onDisconnect: { addListener(fn) { release = fn; } }, postMessage(value) { grant(value); }
    });
    return {
      onMessage: { addListener(fn) { grant = fn; } }, onDisconnect: { addListener() {} },
      disconnect() { release(); }
    };
  }
  return { ctx, local, writes, cloud, timers, deliver, apply, connectSettings };
}

test('При задержке сохранения порядок выбора 7TV и отключения в другой вкладке сохраняется', async t => {
  for (const preset of [true, false]) for (const enableLast of [true, false]) {
    const action = preset ? '«Всё выключено»' : '«Выключить всё»';
    await t.test(enableLast ? action + ', затем 7TV' : '7TV, затем ' + action, async () => {
      const { ctx: a, local, writes, deliver, apply, connectSettings } = starterStorageContext();
      const { ctx: b } = backupImportContext();
      b.TAB_WRITE_TOKEN = 'other';
      b.chrome.storage.local = a.chrome.storage.local;
      b.chrome.runtime.connect = a.chrome.runtime.connect = connectSettings;
      const notify = listenForLocalWrites(b);
      b.panel.querySelectorAll = () => [];
      run(b, 'content/theme-panel/panel-ui-settings-controls');
      local.settings.ui.composerTemplatesEnabled = false;
      a.settings = core.normalizeSettings(local.settings);
      b.settings = core.normalizeSettings(local.settings);
      b.confirmedPanelBase = b.capturePanelBase(b.settings);
      const before = local.settings;
      const gate = Promise.withResolvers();
      b.chrome.storage.local.beforeWrite = () => gate.promise;
      b.settings.ui.composerTemplatesEnabled = true;
      const edit = b.saveStorage();
      await flush();
      const enable = () => b.saveSevenTvChoice({ checked: true });
      const disable = () => preset ? apply('off')
        : a.applyForumSettingsSelection(core.disableForumEnhancements(a.settings), a.gradient, []);
      const actions = enableLast ? [disable(), enable()] : [enable(), disable()];
      gate.resolve();
      assert.ok(await edit);
      await Promise.all(actions);
      assert.deepEqual(writes.map(w => w.settings.ui.sevenTvEnabled === true), [false, !enableLast, enableLast]);
      assert.equal(core.normalizeSettings(local.settings).ui.sevenTvEnabled, enableLast);
      assert.equal(local.settings.ui.composerTemplatesEnabled, false);
      // Доставляем события обеим вкладкам с опозданием, уже после всех записей.
      writes.forEach(({ settings, meta }, i) => {
        const change = meta ? { settings, meta } : { settings };
        const old = i ? writes[i - 1].settings : before;
        deliver(change, old);
        notify(change, old);
      });
      await flush();
      for (const tab of [a, b]) assert.equal(tab.settings.ui.sevenTvEnabled, enableLast);
    });
  }
});

test('После обрыва предыдущего порта выбор 7TV учитывает подтверждение и отказ правки панели', async t => {
  for (const fail of [false, true]) await t.test(fail ? 'отказ' : 'подтверждение', async () => {
    const { b, area, local, writes } = consentTabs();
    const gate = Promise.withResolvers();
    let disconnect;
    b.chrome.runtime.connect = options => ({
      ...sevenTvWritePort(options), onDisconnect: { addListener(fn) { disconnect = fn; } }
    });
    area.beforeWrite = async () => {
      await gate.promise;
      if (fail) throw Error('QUOTA_BYTES');
    };
    b.settings.ui.compactFeedEnabled = true;
    const edit = b.saveStorage(null, { onError() {} });
    await flush();
    disconnect();
    area.beforeWrite = null;
    const choice = b.saveSevenTvChoice({ checked: false });
    await flush();
    assert.equal(writes.length, 1);
    gate.resolve();
    assert.equal(await edit, !fail);
    assert.ok(await choice);
    assert.equal(local.settings.ui.compactFeedEnabled, !fail);
    assert.equal(b.settings.ui.compactFeedEnabled, !fail);
    assert.equal(local.settings.ui.sevenTvEnabled, undefined);
    assert.equal(b.settings.ui.sevenTvEnabled, false);
  });
});

function composerColorContext(mode) {
  const fixture = starterStorageContext();
  const { ctx } = fixture;
  const store = new Map();
  ctx.window.addEventListener = (name, handler) => {
    if (name === 'storage') fixture.deliverColor = () => handler({ key: ctx.COMPOSER_AUTO_GRAD_STORAGE_KEY });
  };
  ctx.window.localStorage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) };
  ctx.document = { querySelector: () => null, getElementById: () => null };
  ctx.isForumPlusActive = () => true;
  ctx.setNativeFieldValue = (field, value) => { field.value = value; };
  run(ctx, 'content/theme-panel/composer-auto-color-and-gradient');
  ctx.saveComposerAutoGradState({ enabled: true, mode, solidColor: '#123456' });
  return fixture;
}

test('Отключение функций и стартовый набор снимают автоокраску даже при сбое обоих чтений (#187)', async t => {
  for (const action of ['Выключить всё', 'Всё выключено', 'qol-visual']) await t.test(action, async () => {
    const { ctx, local, apply } = composerColorContext(action === 'Всё выключено' ? 'gradient' : 'solid');
    const send = ctx.sendBgMessage;
    let reads = 0;
    ctx.sendBgMessage = async msg => {
      const result = await send(msg);
      ctx.chrome.storage.local.get = async () => { reads++; throw new Error('Storage unavailable'); };
      return result;
    };
    assert.notEqual(ctx.formatComposerBodyForPreview('hi'), 'hi');
    const saved = action === 'Выключить всё'
      ? await ctx.applyForumSettingsSelection(core.disableForumEnhancements(ctx.settings), ctx.gradient, [])
      : await apply(action === 'Всё выключено' ? 'off' : action);
    assert.ok(saved && ctx.extensionStorageUnavailable);
    assert.equal(reads, 2);
    assert.equal(local.settings.ui.composerPreviewEnabled, action === 'qol-visual');
    assert.equal(ctx.formatComposerBodyForPreview('hi'), 'hi');
    ctx.composerAutoGradState = null;
    const field = { value: 'hi' };
    assert.equal(ctx.applyAutoGradientToTextareaBeforeSubmit(field), false);
    assert.equal(field.value, 'hi');
    assert.equal(ctx.getComposerAutoGradState().solidColor, '#123456');
  });
});

test('Отказ записи и позднее изменение цвета сохраняют автоокраску (#187)', async t => {
  for (const mode of ['отказ', 'в этой вкладке', 'в другой вкладке до события storage']) await t.test(mode, async () => {
    const { ctx, apply } = composerColorContext('solid');
    const failed = mode === 'отказ';
    if (failed) ctx.sendBgMessage = async () => ({ applied: false });
    const saving = apply('off');
    if (mode === 'в этой вкладке') ctx.saveComposerAutoGradState({ enabled: true, solidColor: '#abcdef' });
    else if (!failed) ctx.window.localStorage.setItem(ctx.COMPOSER_AUTO_GRAD_STORAGE_KEY,
      JSON.stringify({ ...ctx.getComposerAutoGradState(), solidColor: '#abcdef' }));
    assert.equal(await saving, !failed);
    ctx.composerAutoGradState = null;
    assert.equal(ctx.formatComposerBodyForPreview('hi'), '[color=' + (failed ? '#123456' : '#abcdef') + ']hi[/color]');
  });
});

test('Запоздалое событие автоцвета не отменяет набор, новую правку из другой вкладки сохраняем (#175)', async () => {
  for (const later of [false, true]) {
    const { ctx, apply, deliverColor } = composerColorContext('solid');
    const change = solidColor => ctx.window.localStorage.setItem(ctx.COMPOSER_AUTO_GRAD_STORAGE_KEY,
      JSON.stringify({ ...ctx.getComposerAutoGradState(), solidColor }));
    change('#456789');
    const saving = apply('off');
    if (later) change('#abcdef');
    deliverColor();
    assert.equal(await saving, true);
    ctx.composerAutoGradState = null;
    assert.equal(ctx.getComposerAutoGradState().enabled, later);
    assert.equal(ctx.getComposerAutoGradState().solidColor, later ? '#abcdef' : '#456789');
  }
});

test('Частичный отказ хранилища автоцвета виден после сохранения набора и допускает повтор (#175)', async () => {
  for (const method of ['setItem', 'getItem']) {
    const { ctx, local, apply } = composerColorContext('solid');
    const storage = ctx.window.localStorage, original = storage[method];
    storage[method] = () => { throw new Error('Storage unavailable'); };
    const result = await apply('off');
    assert.match(result.autoColorWarning, /автоцвет/i);
    assert.equal(local.settings.ui.composerPreviewEnabled, false);
    storage[method] = original;
    assert.equal(JSON.parse(storage.getItem(ctx.COMPOSER_AUTO_GRAD_STORAGE_KEY)).enabled, true);
    assert.equal(await apply('off'), true);
    ctx.composerAutoGradState = null;
    assert.equal(ctx.getComposerAutoGradState().enabled, false);
    assert.equal(ctx.getComposerAutoGradState().solidColor, '#123456');
  }
});

test('Отказ чтения палитры отключает автоцвет до отправки и не затирает цвета на диске (#209)', async () => {
  for (const mode of ['solid', 'gradient']) for (const fail of [1, 2, 'both', 'cold']) {
    const { ctx, apply, deliverColor } = composerColorContext(mode);
    const storage = ctx.window.localStorage, read = storage.getItem;
    const original = read(ctx.COMPOSER_AUTO_GRAD_STORAGE_KEY);
    if (fail === 'cold') ctx.composerAutoGradState = ctx.composerAutoGradRaw = null;
    let reads = 0;
    storage.getItem = key => {
      if (++reads === fail || fail === 'both' || (fail === 'cold' && reads === 1)) throw Error('Storage unavailable');
      return read(key);
    };
    assert.match((await apply('off')).autoColorWarning, /автоцвет/i);
    storage.getItem = read;
    assert.equal(read(ctx.COMPOSER_AUTO_GRAD_STORAGE_KEY), original);
    assert.equal(ctx.formatComposerBodyForPreview('hi'), 'hi');
    deliverColor();
    const field = { value: 'hi' };
    assert.equal(ctx.applyAutoGradientToTextareaBeforeSubmit(field), false);
    assert.equal(field.value, 'hi');
    assert.equal(await apply('off'), true);
    assert.deepEqual(JSON.parse(read(ctx.COMPOSER_AUTO_GRAD_STORAGE_KEY)), { ...JSON.parse(original), enabled: false });
  }
});

test('При отказе чтения палитры новая ручная правка остаётся приоритетной (#209)', async () => {
  const { ctx, apply } = composerColorContext('solid');
  ctx.window.localStorage.getItem = () => { throw Error('Storage unavailable'); };
  const saving = apply('off');
  ctx.saveComposerAutoGradState({ enabled: true, solidColor: '#abcdef' });
  assert.match((await saving).autoColorWarning, /автоцвет/i);
  assert.equal(ctx.formatComposerBodyForPreview('hi'), '[color=#abcdef]hi[/color]');
});

test('Отказ записи автоцвета во время смены набора не возвращает окраску при отправке (#206)', async () => {
  const { ctx, apply, deliverColor } = composerColorContext('solid');
  const send = ctx.sendBgMessage;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  ctx.sendBgMessage = async msg => {
    const result = await send(msg);
    await gate;
    return result;
  };
  const saving = apply('off');
  await flush();
  ctx.window.localStorage.setItem = () => { throw new Error('QUOTA_EXCEEDED_ERR'); };
  assert.equal(ctx.saveComposerAutoGradState({ enabled: false }), null);
  assert.equal(ctx.formatComposerBodyForPreview('hi'), 'hi');
  release();
  assert.match((await saving).autoColorWarning, /автоцвет/i);
  deliverColor();
  const field = { value: 'hi' };
  assert.equal(ctx.applyAutoGradientToTextareaBeforeSubmit(field), false);
  assert.equal(field.value, 'hi');
});

test('Повторная смена набора сохраняет отключение автоцвета в текущей вкладке при отказах записи (#206)', async () => {
  const { ctx, apply } = composerColorContext('gradient');
  const storage = ctx.window.localStorage, write = storage.setItem, send = ctx.sendBgMessage;
  storage.setItem = () => { throw new Error('QUOTA_EXCEEDED_ERR'); };
  assert.match((await apply('off')).autoColorWarning, /автоцвет/i);
  ctx.sendBgMessage = async () => ({ applied: false });
  assert.equal(await apply('off'), false);
  assert.equal(ctx.formatComposerBodyForPreview('hi'), 'hi');
  ctx.sendBgMessage = send;
  assert.match((await apply('off')).autoColorWarning, /автоцвет/i);
  assert.equal(ctx.formatComposerBodyForPreview('hi'), 'hi');
  storage.setItem = write;
  assert.equal(await apply('off'), true);
  assert.equal(JSON.parse(storage.getItem(ctx.COMPOSER_AUTO_GRAD_STORAGE_KEY)).enabled, false);
});

test('После отказа отключения автоцвета новая палитра другой вкладки учитывается до события storage (#206)', async () => {
  const { ctx, apply } = composerColorContext('solid');
  const storage = ctx.window.localStorage, write = storage.setItem;
  storage.setItem = () => { throw new Error('QUOTA_EXCEEDED_ERR'); };
  assert.match((await apply('off')).autoColorWarning, /автоцвет/i);
  storage.setItem = write;
  const saving = apply('off');
  storage.setItem(ctx.COMPOSER_AUTO_GRAD_STORAGE_KEY,
    JSON.stringify({ ...ctx.getComposerAutoGradState(), enabled: true, solidColor: '#abcdef' }));
  assert.equal(await saving, true);
  assert.equal(ctx.formatComposerBodyForPreview('hi'), '[color=#abcdef]hi[/color]');
});

test('При отказе автоцвета диалог показывает предупреждение и не предлагает повторную запись набора (#175)', async () => {
  const ctx = onboardingContext();
  const warning = 'Не удалось отключить автоцвет';
  let writes = 0;
  ctx.saveForumModuleSelection = async (_, stage) => { writes++; return { applied: true, stage }; };
  ctx.applyForumSettingsSelection = async (_s, _g, _m, commit) => {
    await commit({});
    return { autoColorWarning: warning };
  };
  ctx.syncStarterSettingsChoice('reset-pending');
  ctx.showStarterSettingsConfirmation('off', 'Всё выключено');
  await ctx.applyStarterSettings('off');
  assert.equal(ctx.starterError.textContent, warning);
  assert.ok(!ctx.starterError.hidden && ctx.starterConfirmScreen.hidden && ctx.onboardingOverlay.open);
  assert.ok(!ctx.starterFallback.hidden && !ctx.starterFallback.disabled);
  assert.equal(ctx.starterChoiceRequired, false);
  ctx.starterFallback.dispatchEvent(new Event('click'));
  assert.equal(ctx.onboardingOverlay.open, false);
  ctx.openStarterChoice(true);
  assert.equal(ctx.starterError.hidden, true);
  await ctx.applyStarterSettings('keep');
  assert.equal(writes, 1);
});

test('Кнопка «Выключить всё» предупреждает об ошибке автоцвета вместо сообщения об успехе (#175)', async () => {
  const { ctx } = composerColorContext('gradient');
  const messages = [];
  const source = read('content/theme-panel/panel-actions-and-backup.ts');
  ctx.onPanelClick = (_, fn) => { ctx.submitAllOff = fn; };
  ctx.setStatus = msg => messages.push(msg);
  ctx.showDisableEnhancementsConfirm = () => {};
  ctx.window.localStorage.setItem = () => { throw new Error('QUOTA_EXCEEDED_ERR'); };
  vm.runInContext(source.slice(source.indexOf("onPanelClick('[data-disable-enhancements-apply]'"),
    source.indexOf("onPanelClick('[data-builtins-toggle]'")), ctx);
  await ctx.submitAllOff({ currentTarget: {} });
  assert.match(messages.at(-1), /автоцвет/i);
  assert.doesNotMatch(messages.at(-1), /Функции и модули выключены/);
});

test('Потерянный ответ фона при смене набора проверяется по своей записи без повтора (#178)', async t => {
  for (const mode of ['сохранено', 'сохранено до значка', 'сохранено без облака', 'отказ', 'чужая запись']) await t.test(mode, async () => {
    const { ctx, local, writes, apply, deliver, timers, cloud } = starterStorageContext();
    const sync = mode !== 'сохранено без облака';
    local.settings.ui.cloudSyncEnabled = sync;
    ctx.settings = core.normalizeSettings(local.settings);
    const send = ctx.sendBgMessage;
    ctx.sendBgMessage = async msg => {
      if (mode.startsWith('сохранено')) {
        await send(msg);
        if (mode !== 'сохранено до значка') deliver(writes[0]);
        if (mode !== 'сохранено') await ctx.safeStorageSet({ badges: ['seen'] }, 'local');
      } else if (mode === 'чужая запись') {
        local.meta = { ...msg.writeMeta, writeId: 'other:3', tabId: 'other' };
      }
      return { ok: false, unavailable: true };
    };
    const saved = mode.startsWith('сохранено');
    assert.equal(await apply(), saved);
    assert.equal(writes.filter(w => w.settings).length, Number(saved));
    assert.equal(ctx.settings.ui.liveDiscussionEnabled, saved);
    assert.equal(ctx.settingsStorageUpdatedAt, local.settings.storageUpdatedAt);
    for (const sendCloud of timers.filter(Boolean)) await sendCloud();
    assert.equal(cloud.length, Number(saved && sync));
  });
});

test('Смена набора не перезаписывает данные соседней вкладки и не создаёт вторую ревизию (#178)', async () => {
  const { ctx, local, writes, cloud, timers, apply } = starterStorageContext();
  const newer = Date.now() + 10000;
  local.settings.storageUpdatedAt = newer;
  local.settings.ui.vipUsers = ['Alice'];
  local.settings.ui.feedStopWords = ['Beta'];
  local.settings.customTheme = { bg: '#654321' };
  local.gradient = { enabled: true, angle: 91 };
  local.presets = [{ name: 'Свежая тема', theme: { bg: '#123456' } }];
  assert.ok(await apply());
  await flush();
  assert.equal(writes.length, 1);
  assert.ok(local.settings.storageUpdatedAt > newer);
  assert.equal(ctx.settingsStorageUpdatedAt, local.settings.storageUpdatedAt);
  for (const send of timers.filter(Boolean)) await send();
  assert.equal(cloud.length, 1);
  assert.equal(local.cloudAck, local.settings.cloudWriteId);
  for (const state of [local, ctx, cloud[0]]) {
    assert.equal(state.settings.ui.vipUsers[0], 'Alice');
    assert.equal(state.settings.ui.feedStopWords[0], 'Beta');
    assert.equal(state.settings.customTheme.bg, '#654321');
    assert.equal(state.settings.ui.liveDiscussionEnabled, true);
    assert.equal(state.gradient.enabled, false);
    assert.equal(state.gradient.angle, 91);
    assert.equal(state.presets[0].name, 'Свежая тема');
  }
  assert.equal(ctx.settings.ui.sevenTvEnabled, true);
  assert.ok(!('sevenTvEnabled' in cloud[0].settings.ui));
});

test('Разрыв порта после сохранения набора не заменяет свежие списки устаревшей копией (#178)', async () => {
  const { ctx, local, apply } = starterStorageContext();
  ctx.document = { querySelector: () => null };
  local.settings.ui.vipUsers = ['Alice'];
  local.gradient = { enabled: true, angle: 91 };
  const connect = ctx.chrome.runtime.connect;
  ctx.chrome.runtime.connect = () => { throw new Error('Port closed'); };
  assert.ok(await apply());
  ctx.chrome.runtime.connect = connect;
  assert.equal(ctx.settings.ui.vipUsers[0], 'Alice');
  assert.equal(ctx.gradient.angle, 91);
  ctx.settings.ui.cardRadius = 19;
  assert.ok(await ctx.saveStorage());
  assert.equal(local.settings.ui.vipUsers[0], 'Alice');
  assert.equal(local.gradient.angle, 91);
});

test('Недоступная после записи копия не запускает 7TV по неподтверждённым данным панели (#178)', async () => {
  const { ctx, local, apply, writes } = starterStorageContext();
  const status = {};
  ctx.document = { querySelector: () => status };
  const send = ctx.sendBgMessage;
  ctx.sendBgMessage = async msg => {
    const result = await send(msg);
    ctx.chrome.storage.local.get = async () => { throw new Error('Storage unavailable'); };
    return result;
  };
  assert.ok(await apply());
  assert.equal(writes.length, 1);
  assert.equal(local.settings.ui.sevenTvEnabled, true);
  assert.equal(ctx.settings.ui.sevenTvEnabled, false);
  assert.equal(ctx.extensionStorageUnavailable, true);
  assert.match(status.textContent, /Обновите страницу/);
});

test('Отказ правки до ответа фона не отменяет синхронизацию сохранённого набора (#176, #178)', async () => {
  const { ctx, local, timers, cloud, apply } = starterStorageContext();
  ctx.document = { querySelector: () => null };
  const send = ctx.sendBgMessage;
  const grants = [];
  ctx.chrome.runtime.connect = options => ({
    ...sevenTvWritePort(options),
    onMessage: { addListener(fn) { grants.push(fn); } }
  });
  let edit;
  ctx.sendBgMessage = async msg => {
    const result = await send(msg);
    ctx.settingsStorageUpdatedAt = local.settings.storageUpdatedAt;
    ctx.settings.ui.cardRadius = 19;
    edit = ctx.saveStorage();
    return result;
  };
  const applying = apply();
  await flush();
  grants.shift()(false);
  assert.equal(await edit, false);
  ctx.chrome.runtime.connect = sevenTvWritePort;
  grants.shift()?.(true);
  assert.ok(await applying);
  for (const send of timers.filter(Boolean)) await send();
  assert.equal(cloud.length, 1);
  assert.equal(cloud[0].settings.ui.liveDiscussionEnabled, true);
  assert.notEqual(cloud[0].settings.ui.cardRadius, 19);
});

test('Поздний ответ набора не вытесняет отправку более свежей заметки при отказе следующей правки (#176, #178)', async () => {
  const { ctx, local, timers, cloud } = starterStorageContext();
  ctx.document = { querySelector: () => null };
  const reply = Promise.withResolvers();
  const send = ctx.sendBgMessage;
  ctx.sendBgMessage = async msg => {
    const result = await send(msg);
    await reply.promise;
    return result;
  };
  const selecting = ctx.saveForumModuleSelection({
    settings: core.buildStarterForumSettings(ctx.settings, 'qol'), modules: {}
  }, 'complete', true, true);
  await flush();
  assert.equal(local.settings.ui.liveDiscussionEnabled, true);
  ctx.settings = core.normalizeSettings(local.settings);
  ctx.settings.ui.userNotes = { bob: 'Первая' };
  assert.equal(await ctx.saveStorage('bob'), true);
  const grant = delaySettingsLock(ctx);
  ctx.settings.ui.cardRadius = 19;
  const editing = ctx.saveStorage();
  reply.resolve();
  assert.ok((await selecting).applied);
  grant(false);
  assert.equal(await editing, false);
  for (const send of timers.filter(Boolean)) await send();
  assert.equal(cloud.length, 1);
  assert.equal(cloud[0].settings.ui.userNotes.bob, 'Первая');
  assert.equal(local.cloudAck, local.settings.cloudWriteId);
});

test('Событие своей записи во время чтения набора не отменяет обновление панели (#178)', async () => {
  const { ctx, local, deliver, apply } = starterStorageContext();
  const storage = ctx.chrome.storage.local;
  const get = storage.get;
  const before = structuredClone(local.settings);
  let delivered = false;
  storage.get = async keys => {
    const snapshot = await get(keys);
    if (!delivered && local.meta) {
      delivered = true;
      deliver({ settings: local.settings, meta: local.meta }, before);
    }
    return snapshot;
  };
  assert.ok(await apply());
  assert.ok(delivered);
  assert.equal(ctx.settings.ui.liveDiscussionEnabled, true);
  assert.equal(ctx.settings.ui.sevenTvEnabled, true);
  assert.equal(ctx.settings.ui.hideRegionBadges, true);
});

test('Отзыв 7TV во время ожидания набора действует и до доставки onChanged (#178)', async () => {
  for (const notify of [false, true]) {
    const { ctx: a, local, deliver, apply } = starterStorageContext();
    const { ctx: b } = backupImportContext();
    local.settings.ui.sevenTvEnabled = true;
    a.settings = core.normalizeSettings(local.settings);
    b.settings = core.normalizeSettings(local.settings);
    b.chrome.storage.local = a.chrome.storage.local;
    b.panel.querySelectorAll = () => [];
    run(b, 'content/theme-panel/panel-ui-settings-controls');
    const gate = Promise.withResolvers();
    const api = a.window.__FPP_PLUGIN_SYSTEM__;
    const save = api.setModuleSelection;
    api.setModuleSelection = async (...args) => { await gate.promise; return save(...args); };
    const selection = apply();
    await flush();
    const before = structuredClone(local.settings);
    await b.saveSevenTvChoice({ checked: false });
    assert.notEqual(local.settings.ui.sevenTvEnabled, true);
    if (notify) deliver({ settings: local.settings }, before);
    gate.resolve();
    assert.ok(await selection);
    assert.equal(local.settings.ui.hideRegionBadges, true);
    assert.notEqual(local.settings.ui.sevenTvEnabled, true);
    assert.equal(a.settings.ui.sevenTvEnabled, false);
    // Новое явное подключение после отзыва по-прежнему работает.
    assert.ok(await apply());
    assert.equal(local.settings.ui.sevenTvEnabled, true);
    assert.equal(a.settings.ui.sevenTvEnabled, true);
  }
});

test('Поздний ответ о применении набора не отменяет отзыв 7TV другой вкладкой (#178)', async () => {
  const { ctx, local, deliver, apply } = starterStorageContext();
  local.settings.ui.cloudSyncEnabled = false;
  const send = ctx.sendBgMessage;
  ctx.sendBgMessage = async msg => {
    const result = await send(msg);
    const before = structuredClone(local.settings);
    delete local.settings.ui.sevenTvEnabled;
    deliver({ settings: local.settings }, before);
    return result;
  };
  assert.ok(await apply());
  assert.ok(ctx.settings.ui.liveDiscussionEnabled);
  assert.equal(ctx.settings.ui.sevenTvEnabled, false);
});

function galleryContext() {
  class Element extends EventTarget {
    children = [];
    classList = { add() {}, remove() {} };
    style = { setProperty() {}, removeProperty() {} };
    set innerHTML(value) { this.children = []; }
    append(...children) { this.children.push(...children); }
    appendChild(child) { this.append(child); child.parentElement = this; }
    remove() { this.parentElement.children = this.parentElement.children.filter(node => node !== this); }
    insertBefore(child, before) {
      if (before) this.children.splice(this.children.indexOf(before), 0, child);
      else this.append(child);
    }
    setAttribute() {}
    removeAttribute() {}
  }
  const galleryModal = new Element();
  galleryModal.querySelector = () => new Element();
  const document = new EventTarget();
  let thumbnails = 0;
  document.createElement = tag => {
    if (tag === 'img') thumbnails++;
    return tag === 'template' ? { content: {} } : new Element();
  };
  const requests = [];
  const ctx = vm.createContext({
    core, document, galleryModal, mediaLightbox: { hidden: true },
    window: { location: { pathname: '/d/32' }, clearTimeout() {}, setTimeout() {} },
    applyExtensionThemeAttrs() {},
    requestForumRead(action, payload) { return new Promise(resolve => requests.push({ ...payload, resolve })); }
  });
  run(ctx, 'content/shared-state-and-hooks', 'content/thread-posts-and-hero-bar',
    'content/theme-panel/thread-gallery-modal', 'content/theme-panel/media-lightbox-rendering');
  ctx.mlbStripEl = new Element();
  ctx.mlbCounterEl = ctx.mlbPrevBtn = ctx.mlbNextBtn = null;
  ctx.openMediaLightboxHook = (items, i) => {
    ctx.mlbItems = items;
    ctx.mlbIndex = i;
    ctx.mediaLightbox.hidden = false;
    ctx.renderMlbStrip();
  };
  ctx.syncDiscussionHeroBar = () => {};
  return { ctx, galleryModal, document, requests, countThumbs: () => thumbnails };
}

test('Фото из превью ведёт в исходную тему, обычная галерея сохраняет переход внутри темы (#119)', () => {
  const { ctx } = galleryContext();
  const calls = [];
  ctx.window.location.assign = url => calls.push(url);
  ctx.jumpToIndexedThreadPost = (id, item) => calls.push([id, item.postNumber]);
  ctx.getCurrentThreadInfo = () => null;
  ctx.jumpToGalleryPost({ discussionId: '23', postNumber: 1 });
  ctx.jumpToGalleryPost({ discussionId: 'bad/path', postNumber: 1 });
  ctx.jumpToGalleryPost({ discussionId: '23', postNumber: 0 });
  ctx.getCurrentThreadInfo = () => ({ key: '32' });
  ctx.jumpToGalleryPost({ discussionId: '23', postNumber: 1 });
  ctx.jumpToGalleryPost({ postNumber: 4 });
  assert.deepEqual(calls, ['/d/23/1', '/d/23/1', ['32', 4]]);
});

function sevenTvLightboxContext() {
  const { ctx, document } = galleryContext();
  const buttons = [];
  const create = document.createElement;
  document.createElement = tag => {
    const el = create(tag);
    el.querySelector = () => document.createElement('span');
    el.getAttribute = key => el[key] ?? null;
    el.classList.toggle = () => {};
    return el;
  };
  document.documentElement = create('html');
  document.querySelectorAll = () => buttons;
  ctx.window.addEventListener = () => {};
  Object.assign(ctx, {
    settings: { enabled: true, ui: { mediaLightboxEnabled: true, sevenTvEnabled: true } }, globalEnabled: true, AbortController,
    clearTimeout, markFeatureSeen() {}, resolvePngImageUrl: url => url, isTinyPlaceholderDataUrl: () => false
  });
  run(ctx, 'content/lightbox-media-collection', 'content/theme-panel/media-lightbox-dom-and-zoom',
    'content/theme-panel/media-lightbox-rendering', 'content/theme-panel/media-lightbox-controls');
  vm.runInContext(transformSync(read('content/seven-tv-renderer.ts'), { loader: 'ts' }).code, ctx);
  const emote = () => {
    const button = ctx.createSevenTvZoomButton('AYAYA', 'a'.repeat(24));
    buttons.push(button);
    return button;
  };
  return { ctx, document, emote };
}

function sevenTvWritePort({ name }, onRelease = () => {}) {
  assert.ok(['FP_EDIT_7TV_FAVORITES', 'FP_EDIT_SETTINGS'].includes(name));
  return {
    onMessage: { addListener(fn) { queueMicrotask(() => fn(true)); } },
    onDisconnect: { addListener() {} },
    disconnect: onRelease
  };
}

function sevenTvPickerContext(count, initialRead, globals = { timestamp: 1, emotes: { Global: 'a'.repeat(24) } }) {
  const key = 'fpp_7tv_favorites';
  const items = Array.from({ length: count }, (_, i) => ({ id: String(i).padStart(24, '0'), name: 'Face' + i }));
  let stored = items, images = 0;
  const listeners = new Set();
  const changed = (key, newValue) => listeners.forEach(fn => fn({ [key]: { newValue } }, 'local'));
  const requests = [];
  class Element extends EventTarget {
    children = [];
    dataset = {};
    style = {};
    scrollTop = 0;
    classList = { contains: cls => this.className === cls };
    get firstElementChild() { return this.children[0] ?? null; }
    get nextElementSibling() {
      const siblings = this.parentElement.children;
      return siblings[siblings.indexOf(this) + 1] ?? null;
    }
    insertBefore(child, before) {
      if (child.parentElement) child.remove();
      this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, child);
      child.parentElement = this;
    }
    append(...children) { children.forEach(child => this.insertBefore(child, null)); }
    replaceChildren() { this.children = []; this.scrollTop = 0; }
    remove() {
      const siblings = this.parentElement.children;
      siblings.splice(siblings.indexOf(this), 1);
      this.parentElement = null;
    }
    closest(selector) { return selector === 'button' ? this : null; }
    querySelectorAll(selector) { return selector === '.fp-7tv-star' ? this.children.map(cell => cell.children[1]) : []; }
    setAttribute(name, value) { this[name] = value; }
    toggleAttribute() {}
    getBoundingClientRect() { return { left: 20, top: 500, bottom: 530 }; }
  }
  const document = Object.assign(new EventTarget(), {
    body: new Element(), querySelectorAll: () => [], createTreeWalker() {},
    createElement(tag) { if (tag === 'img') images++; return new Element(); },
    execCommand(command, _, code) {
      assert.equal(command, 'insertText');
      this.activeElement.value = code;
      return true;
    },
  });
  const update = value => {
    stored = value;
    changed(key, value);
  };
  const ctx = vm.createContext({
    core, Element, document, navigator: {}, shouldFocusSearch: () => false,
    queueMicrotask, settings: { ui: { sevenTvEnabled: true } }, isForumPlusActive: () => true,
    window: Object.assign(new EventTarget(), { location: { pathname: '/' }, innerWidth: 800, innerHeight: 700, clearTimeout, setTimeout }),
    chrome: {
      storage: { onChanged: {
        addListener(fn) { listeners.add(fn); },
        removeListener(fn) { assert.ok(listeners.delete(fn)); },
      } },
      runtime: { connect: sevenTvWritePort, sendMessage: msg => msg.type === 'FP_GET_7TV_GLOBAL_EMOTES' ? globals
        : new Promise(resolve => requests.push({ ...msg, resolve })) },
    },
    getExtensionStorage: () => true, trackBackupWrite: saving => saving,
    safeStorageGet: async () => ({ [key]: initialRead ? await initialRead : stored }),
    safeStorageSet: async data => { update(data[key]); return true; },
  });
  for (const file of ['seven-tv-renderer', 'seven-tv-picker', 'seven-tv']) {
    vm.runInContext(transformSync(read('content/' + file + '.ts'), { loader: 'ts' }).code, ctx);
  }
  const session = ctx.startSevenTv();
  const panel = document.body.firstElementChild;
  const [header, status, grid, more] = panel.children;
  const [tabs, search] = header.children;
  const click = (node, target = node) => {
    const event = new Event('click');
    Object.defineProperty(event, 'target', { value: target });
    node.dispatchEvent(event);
  };
  const trigger = new Element();
  const field = { value: '', isConnected: true, selectionStart: 0, selectionEnd: 0,
    focus() { document.activeElement = this; }, setSelectionRange() {} };
  trigger.closest = selector => selector === '.TextEditor' ? { querySelector: () => field } : trigger;
  click(document, trigger);
  return {
    items, grid, status, more, search, requests, click, update, session, panel, field,
    updateCatalog: (timestamp, emotes) => changed('fpp_mod_seven-tv_globalEmotes', { timestamp, emotes }),
    images: () => images, listening: () => listeners.size > 0,
    saved: () => click(tabs, tabs.children[1]), all: () => click(tabs, tabs.children[0]),
    filter(value) { search.value = value; search.dispatchEvent(new Event('input')); },
    names: () => grid.children.map(cell => cell.firstElementChild.title),
  };
}

test('Избранное 7TV догружается порциями, снятие звезды сохраняет прокрутку и остальные картинки (#152)', async () => {
  const p = sevenTvPickerContext(1000);
  await flush();
  const before = p.images();
  p.saved();
  assert.equal(p.images() - before, 100);
  assert.equal(p.more.hidden, false);
  p.grid.scrollTop = 450;
  p.click(p.more);
  assert.equal(p.grid.children.length, 200);
  assert.equal(p.grid.scrollTop, 450);
  const cells = [...p.grid.children];
  p.click(p.grid, cells[55].children[1]);
  await flush();
  cells.splice(55, 1);
  assert.equal(p.grid.scrollTop, 450);
  assert.equal(p.images() - before, 201);
  cells.forEach((cell, i) => assert.equal(p.grid.children[i], cell));
  assert.equal(p.names().at(-1), 'Face200');
  for (let i = 0; i < 8; i++) p.click(p.more);
  assert.equal(p.more.hidden, true);
  assert.deepEqual(p.names(), p.items.filter((_, i) => i !== 55).map(item => item.name));
  assert.equal(p.images() - before, 1000);
  assert.equal(p.requests.length, 0);
});

test('Поиск охватывает все 14 000 избранных 7TV, внешний список обновляет только изменённые ячейки (#152)', async () => {
  const p = sevenTvPickerContext(14000);
  await flush();
  const before = p.images();
  p.saved();
  assert.equal(p.images() - before, 100);
  p.click(p.more);
  p.grid.scrollTop = 450;
  p.filter('  fAce139  ');
  assert.equal(p.grid.scrollTop, 0);
  assert.equal(p.grid.children.length, 100);
  assert.equal(p.more.hidden, false);
  p.click(p.more);
  assert.deepEqual(p.names(), p.items.map(item => item.name).filter(name => name.startsWith('Face139')));
  assert.equal(p.more.hidden, true);
  p.filter('Face13999');
  assert.deepEqual(p.names(), ['Face13999']);
  p.update(p.items.slice(0, -1));
  assert.deepEqual(p.names(), []);
  assert.match(p.status.textContent, /ничего не найдено/);
  p.filter('');
  const [first, second] = p.grid.children;
  const loaded = p.images();
  p.update([p.items[1], { ...p.items[2], name: 'New' }, p.items[0]]);
  assert.deepEqual(p.names(), ['Face1', 'New', 'Face0']);
  assert.equal(p.grid.children[0], second);
  assert.equal(p.grid.children[2], first);
  assert.equal(p.images() - loaded, 1);
  p.update([]);
  assert.deepEqual(p.names(), []);
  assert.match(p.status.textContent, /Нажмите ☆/);
  assert.equal(p.more.hidden, true);
  assert.equal(p.requests.length, 0);
});

test('Вкладки 7TV разделяют локальную и сетевую пагинацию, запоздалые ответы и отключение безопасны (#152)', async () => {
  const initial = Promise.withResolvers();
  const p = sevenTvPickerContext(1000, initial.promise);
  p.saved();
  p.update(p.items);
  p.click(p.more);
  initial.resolve([]);
  await flush();
  assert.equal(p.grid.children.length, 200);
  p.all();
  assert.deepEqual(p.names(), ['Global']);
  assert.equal(p.more.hidden, true);
  p.filter(' Find ');
  p.search.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Enter' }));
  p.requests[0].resolve({ items: [p.items[0]], hasMore: true });
  await flush();
  assert.equal(p.more.hidden, false);
  p.click(p.more);
  assert.deepEqual(p.requests.map(r => [r.query, r.page]), [['Find', 1], ['Find', 2]]);
  p.saved();
  p.requests[1].resolve({ items: [p.items[999]], hasMore: false });
  await flush();
  assert.equal(p.search.value, '');
  assert.equal(p.grid.children.length, 100);
  assert.equal(p.more.hidden, false);
  p.session.destroy();
  assert.equal(p.panel.parentElement, null);
  assert.equal(p.listening(), false);
});

test('Открытый каталог 7TV обновляет имена и вставляет новый ID, сохраняя фильтр и прокрутку (#154)', async () => {
  const a = 'a'.repeat(24), b = 'b'.repeat(24), c = 'c'.repeat(24);
  const p = sevenTvPickerContext(0);
  await flush();
  p.updateCatalog(2, { Global: a, Gone: b });
  assert.deepEqual(p.names(), ['Global', 'Gone']);
  p.updateCatalog(3, { Global: b, Glare: c, Hidden: a });
  assert.deepEqual(p.names(), ['Global', 'Glare', 'Hidden']);
  p.filter('  gL  ');
  p.grid.scrollTop = 90;
  p.updateCatalog(4, { Global: c, Glare: b, Hidden: a });
  assert.equal(p.search.value, '  gL  ');
  assert.equal(p.grid.scrollTop, 90);
  assert.deepEqual(p.names(), ['Global', 'Glare']);
  const button = p.grid.firstElementChild.firstElementChild;
  assert.equal(button.firstElementChild.src, 'https://cdn.7tv.app/emote/' + c + '/1x.webp');
  p.click(p.grid, button);
  assert.equal(p.field.value, ':7tv~' + c + '~Global:');
  assert.equal(p.panel.hidden, true);
  p.session.destroy();
});

test('Каталог 7TV после перевода часов принимает свежую запись и отвергает повреждённую (#163)', async () => {
  const a = 'a'.repeat(24), b = 'b'.repeat(24);
  const p = sevenTvPickerContext(0);
  await flush();
  p.updateCatalog(Date.now() + 3600000, { Future: b });
  assert.deepEqual(p.names(), ['Global']);
  p.updateCatalog(3, { Broken: 'incorrect', Old: a });
  assert.deepEqual(p.names(), ['Global']);
  p.updateCatalog(2, { New: a });
  assert.deepEqual(p.names(), ['New']);
  p.updateCatalog(1, { Old: b });
  assert.deepEqual(p.names(), ['New']);
  p.session.destroy();
});

test('Обновление 7TV не подменяет избранное и сетевой поиск, старый набор не возвращается (#154)', async () => {
  const pending = Promise.withResolvers();
  const p = sevenTvPickerContext(1, null, pending.promise);
  const a = 'a'.repeat(24), b = 'b'.repeat(24);
  p.updateCatalog(2, { Current: a });
  assert.deepEqual(p.names(), ['Current']);
  pending.resolve({ timestamp: 1, emotes: { Old: b } });
  await flush();
  assert.deepEqual(p.names(), ['Current']);
  p.saved();
  p.updateCatalog(3, { New: b });
  assert.deepEqual(p.names(), ['Face0']);
  p.all();
  assert.deepEqual(p.names(), ['New']);
  p.filter('Face');
  p.search.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Enter' }));
  p.updateCatalog(4, { Face: a });
  assert.deepEqual(p.names(), ['Face']);
  assert.match(p.status.textContent, /Поиск в каталоге/);
  p.requests[0].resolve({ items: [p.items[0]], hasMore: true });
  await flush();
  p.updateCatalog(5, { FaceNew: b });
  assert.deepEqual(p.names(), ['Face0']);
  assert.equal(p.more.hidden, false);
  p.filter('');
  assert.deepEqual(p.names(), ['FaceNew']);
  p.updateCatalog(6, {});
  assert.deepEqual(p.names(), []);
  p.session.destroy();
});

test('После ошибки поиска 7TV обновляются локальные совпадения, предупреждение остаётся (#154)', async () => {
  const p = sevenTvPickerContext(0);
  await flush();
  p.filter('Global');
  p.search.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Enter' }));
  p.requests[0].resolve(null);
  await flush();
  p.updateCatalog(2, { GlobalNew: 'b'.repeat(24) });
  assert.deepEqual(p.names(), ['GlobalNew']);
  assert.match(p.status.textContent, /недоступен/);
  p.session.destroy();
});

test('Смайлы и миниатюры задают no-referrer до первого присваивания src, включая повторы (#165)', () => {
  const { ctx, document, emote } = sevenTvLightboxContext();
  const original = document.createElement;
  const starts = [];
  document.createElement = tag => {
    const el = original(tag);
    if (tag === 'img') {
      let url = '';
      Object.defineProperty(el, 'src', {
        get() { return url; },
        set(value) {
          url = value;
          starts.push([value, el.referrerPolicy, el.loading]);
        }
      });
    }
    return el;
  };
  const url = 'https://cdn.7tv.app/emote/' + 'a'.repeat(24) + '/1x.webp';
  for (let i = 0; i < 2; i++) {
    emote();
    ctx.createMlbThumb({ kind: 'image', thumbSrc: url });
  }
  assert.deepEqual(starts, Array.from({ length: 4 }, () => [url, 'no-referrer', 'lazy']));
});

function emoteDownloadContext() {
  const { ctx, emote } = sevenTvLightboxContext();
  const requests = [], saved = [], opened = [], permissions = [];
  const button = emote();
  button.children[0].closest = () => null;
  button.dispatchEvent(new Event('click'));
  ctx.mlbDownloadBtn.isConnected = true;
  ctx.extractMediaFilename = url => url.split('/').pop();
  ctx.downloadPngBlob = (blob, name) => saved.push(name);
  ctx.window.open = (...args) => opened.push(args);
  ctx.fetchImageDataUrlViaExtension = async () => '';
  ctx.requestExternalImageAccess = async url => permissions.push(url);
  const download = async (...statuses) => {
    ctx.fetch = async (url, opts) => {
      requests.push([url, opts?.referrerPolicy, opts?.credentials]);
      const status = statuses.shift();
      if (!status) throw new TypeError('CORS');
      return new Response('image', { status });
    };
    ctx.mlbDownloadBtn.dispatchEvent(new Event('click'));
    await flush();
  };
  return { ctx, download, requests, saved, opened, permissions };
}

function connectImageWorker(ctx) {
  const requests = [];
  let handler, changed, reads = 0;
  const stored = { exboQrSettings: { ui: { sevenTvEnabled: true } } };
  const chrome = {
    runtime: {
      onInstalled: { addListener() {} }, onMessage: { addListener(fn) { handler = fn; } },
      sendMessage(msg, done) { handler(msg, {}, done); }
    },
    storage: {
      onChanged: { addListener(fn) { changed = fn; } },
      local: { get: async () => { reads++; return structuredClone(stored); } }
    }
  };
  const fetch = (url, options) => {
    const pending = Promise.withResolvers();
    requests.push({ ...pending, url, ...options });
    options.signal.addEventListener('abort', () => pending.reject(options.signal.reason), { once: true });
    return pending.promise;
  };
  vm.runInNewContext(read('../../background.js'), { chrome, AbortController, AbortSignal, btoa, fetch });
  ctx.chrome = chrome;
  run(ctx, 'content/png-image-loading');
  return {
    requests, chrome, reads: () => reads,
    toggle(global, enabled) {
      const key = global ? 'fpp_global_enabled' : 'exboQrSettings';
      stored[key] = global ? enabled : { ui: { sevenTvEnabled: enabled } };
      changed({ [key]: { newValue: stored[key] } }, 'local');
    }
  };
}

test('Выключение 7TV или Forum+ отменяет 64 загрузки PNG, сохраняя обычную картинку с тем же URL', async () => {
  const runs = Array.from({ length: 65 }, (_, i) => ({
    text: ':Cat:', emoteSrc: 'https://cdn.7tv.app/emote/' + String(i).padStart(24, 'a') + '/1x.webp'
  }));
  for (const global of [false, true]) {
    const { ctx } = sevenTvLightboxContext();
    const worker = connectImageWorker(ctx);
    const card = ctx.loadPngImagesForBlocks([{ type: 'text', runs }]);
    const ordinary = ctx.fetchImageDataUrlViaExtension(runs[0].emoteSrc);
    await flush();
    assert.equal(worker.reads(), 1);
    assert.equal(worker.requests.length, 65);
    const emotes = worker.requests.filter(r => r.referrerPolicy === 'no-referrer');
    assert.equal(emotes.length, 64);
    assert.ok(emotes.every(r => r.credentials === 'omit' && !r.signal.aborted));
    worker.toggle(global, false);
    assert.ok(emotes.every(r => r.signal.aborted));
    assert.ok((await card).blocks[0].runs.every(r => !r.loadedImg));
    const image = worker.requests.find(r => !r.signal.aborted);
    assert.equal(image.url, runs[0].emoteSrc);
    image.resolve(new Response('photo'));
    assert.match(await ordinary, /^data:image\/webp;base64,/);
    // Вкладка ещё не получила изменение настроек.
    assert.equal(await ctx.fetchImageDataUrlViaExtension(image.url, true), null);
    assert.equal(worker.requests.length, 65);
    worker.toggle(global, true);
    const next = ctx.fetchImageDataUrlViaExtension(image.url, true);
    await flush();
    assert.equal(worker.requests.length, 66);
    worker.requests.at(-1).resolve(new Response('emote'));
    assert.match(await next, /^data:image\/webp;base64,/);
  }
});

test('Старая проверка настроек 7TV не запускает загрузку после выключения и повторного включения', async () => {
  const { ctx } = sevenTvLightboxContext();
  const worker = connectImageWorker(ctx);
  const delayed = Promise.withResolvers();
  worker.chrome.storage.local.get = () => delayed.promise;
  const old = ctx.fetchImageDataUrlViaExtension('https://cdn.7tv.app/emote/test/1x.webp', true);
  worker.toggle(false, false);
  worker.toggle(false, true);
  delayed.resolve({ exboQrSettings: { ui: { sevenTvEnabled: true } } });
  assert.equal(await old, null);
  assert.equal(worker.requests.length, 0);
});

test('Выключение закрывает смайл и отменяет скачивание 4x и 1x без сохранения и запасных запросов', async () => {
  for (const global of [false, true]) {
    const { ctx, saved, opened } = emoteDownloadContext();
    const requests = [], pending = Promise.withResolvers();
    const item = ctx.mlbItems[0];
    ctx.fetch = (url, { signal }) => {
      requests.push({ url, signal });
      if (global && requests.length === 1) return new Response('', { status: 404 });
      return pending.promise;
    };
    ctx.fetchImageDataUrlViaExtension = () => assert.fail('запасная загрузка после отключения');
    ctx.mlbDownloadBtn.dispatchEvent(new Event('click'));
    await flush();
    assert.equal(requests.length, global ? 2 : 1);
    if (global) ctx.globalEnabled = false;
    else ctx.settings.ui.sevenTvEnabled = false;
    ctx.closeSevenTvMediaHook();
    assert.ok(requests.every(r => r.signal.aborted));
    ctx.openMediaLightbox([item], 0);
    assert.ok(ctx.mediaLightbox.hidden);
    ctx.globalEnabled = ctx.settings.ui.sevenTvEnabled = true;
    ctx.openMediaLightbox([item], 0);
    pending.resolve(new Response('late', { status: global ? 200 : 404 }));
    await flush();
    assert.equal(requests.length, global ? 2 : 1);
    assert.deepEqual([saved, opened], [[], []]);
    ctx.fetch = (url, { signal }) => {
      requests.push({ url, signal });
      return new Response('fresh');
    };
    ctx.mlbDownloadBtn.dispatchEvent(new Event('click'));
    await flush();
    assert.ok(!requests.at(-1).signal.aborted);
    assert.deepEqual(saved, [global ? '1x.webp' : '4x.webp']);
  }
});

test('Отмена фоновой загрузки 7TV в другой вкладке не открывает запасную вкладку с CDN', async () => {
  const { ctx, download, saved, opened } = emoteDownloadContext();
  const worker = connectImageWorker(ctx);
  await download(0);
  assert.equal(worker.requests.length, 1);
  worker.toggle(false, false);
  assert.ok(worker.requests[0].signal.aborted);
  await flush();
  assert.equal(ctx.mlbDownloadBtn.textContent, 'Смайл недоступен');
  assert.deepEqual([saved, opened], [[], []]);
});

test('Скачивание и запасное открытие 7TV не передают адрес форума и не запрашивают доступ (#147)', async () => {
  const { ctx, download, requests, saved, opened, permissions } = emoteDownloadContext();
  const src = ctx.mlbActiveMediaEl.src;
  await download(200);
  await download(0);
  assert.deepEqual(requests, [[src, 'no-referrer', 'omit'], [src, 'no-referrer', 'omit']]);
  assert.deepEqual(saved, ['4x.webp']);
  assert.equal(opened[0][0], src);
  assert.match(opened[0][2], /noreferrer/);
  assert.deepEqual(permissions, []);
});

test('При ошибке 4x «Оригинал» и скачивание 7TV переходят на доступную картинку 1x (#147)', async () => {
  for (const beforeClick of [true, false]) {
    const { ctx, download, requests, saved, opened, permissions } = emoteDownloadContext();
    const img = ctx.mlbActiveMediaEl, thumb = ctx.mlbItems[0].thumbSrc;
    if (beforeClick) img.dispatchEvent(new Event('error'));
    await download(...(beforeClick ? [200] : [404, 200]));
    assert.deepEqual([img.src, ctx.mlbOrigLink.href], [thumb, thumb]);
    assert.deepEqual(requests.at(-1), [thumb, 'no-referrer', 'omit']);
    assert.deepEqual(saved, ['1x.webp']);
    await download(404);
    assert.deepEqual([permissions, opened, saved], [[], [], ['1x.webp']]);
    assert.equal(requests.length, beforeClick ? 2 : 3);
    ctx.openMediaLightbox([{ kind: 'image', src: 'https://other.example/test.png' }], 0);
    img.dispatchEvent(new Event('error'));
    assert.equal(ctx.mlbOrigLink.href, 'https://other.example/test.png');
    await download(0);
    assert.deepEqual(permissions, ['https://other.example/test.png']);
  }
});

function backupDialogFixture() {
  const toggle = {}, optIn = {}, summary = {}, cloudToggle = {}, cloudOptIn = {};
  const dialog = Object.assign(new EventTarget(), {
    toggle, optIn, cloudToggle, cloudOptIn, summary, opens: 0, choice: 'restore', enable: false, enableCloud: false,
    querySelector(selector) {
      return { '#fp-backup-seven-tv': toggle, '[data-backup-opt-in]': optIn, '#fp-backup-summary': summary,
        '#fp-backup-cloud-sync': cloudToggle, '[data-backup-cloud-opt-in]': cloudOptIn }[selector];
    },
    showModal() {
      this.opens++;
      assert.equal(this.returnValue, '');
      assert.equal(toggle.checked, false);
      assert.equal(cloudToggle.checked, false);
      if (this.enableCloud && !cloudOptIn.hidden) cloudToggle.checked = true;
      if (this.enable && !optIn.hidden) toggle.checked = true;
      if (this.choice !== 'escape') this.returnValue = this.choice;
      queueMicrotask(() => this.dispatchEvent(new Event('close')));
    }
  });
  return dialog;
}

test('Импорт 7TV объединяет избранное под блокировкой, сохраняет старые данные и сообщает об ошибке записи (#143)', async () => {
  const key = 'fpp_7tv_favorites', a = 'a'.repeat(24), b = 'b'.repeat(24);
  const saved = { [key]: [{ id: a, name: 'Local' }] };
  const input = new EventTarget();
  const dialog = backupDialogFixture(), button = Object.assign(new EventTarget(), { focus() {} });
  let locked = false, writable = true, status = '', imports = 0, writes = 0;
  const ctx = vm.createContext({
    core, panel: { querySelector: s => s === '[data-backup-file]' ? input : s === '[data-backup-import]' ? button : s === '.fp-backup-confirm' ? dialog : null },
    chrome: { runtime: { connect(options) {
      locked = true;
      return sevenTvWritePort(options, () => { locked = false; });
    } } },
    settings: { ui: {} }, gradient: {}, presets: [], pendingLocalSettingsWrite: null, trackBackupWrite: saving => saving,
    safeStorageGet: async () => saved, COMPOSER_TEMPLATES_KEY: 'templates', composerTemplates: [], settingsStorageUpdatedAt: 0,
    SETTINGS_KEY: 'settings', GRADIENT_KEY: 'gradient', PRESET_KEY: 'presets',
    async savePanelStorage(data) {
      assert.ok(data.settings && data.gradient && data.presets && data.templates);
      if (key in data) {
        assert.ok(locked);
        writes++;
        if (!writable) return false;
        saved[key] = JSON.parse(JSON.stringify(data[key]));
      }
      imports++;
      return true;
    },
    setStatus(msg) { status = msg; },
    syncForumThemeRoot() {}, syncUiControls() {}, syncGradientControls() {}, renderColorControls() {},
    refreshPresets() {}, applyPostEnhancements() {}
  });
  run(ctx, 'content/storage-self-write-tracking');
  vm.runInContext(transformSync(read('content/seven-tv-picker.ts'), { loader: 'ts' }).code, ctx);
  const src = read('content/theme-panel/panel-actions-and-backup.ts');
  vm.runInContext(src.slice(src.indexOf('var backupExportBtn')), ctx);
  const restore = async sevenTvFavorites => {
    input.files = [{ text: async () => JSON.stringify({ settings: { ui: { sevenTvEnabled: false } }, templates: [], sevenTvFavorites }), size: 200 }];
    input.dispatchEvent(new Event('change'));
    await flush();
  };
  await restore([{ id: a, name: 'Other' }, { id: b, name: 'Local' }]);
  await restore(undefined);
  await restore([]);
  assert.deepEqual(saved[key], [{ id: a, name: 'Local' }, { id: b, name: 'Local' }]);
  assert.deepEqual([writes, imports], [1, 3]);
  assert.equal(locked, false);
  writable = false;
  await restore([{ id: 'c'.repeat(24), name: 'Failed' }]);
  assert.match(status, /Импорт прерван/);
  assert.deepEqual([writes, imports, saved[key].length], [2, 3, 2]);
  assert.equal(locked, false);
});

function backupImportContext() {
  const key = 'fpp_7tv_favorites', writes = [], cloud = [], status = [], timers = [];
  const local = {
    settings: { storageUpdatedAt: 123, ui: { compactFeedEnabled: false } },
    gradient: { enabled: false }, presets: [{ name: 'Прежняя тема' }],
    templates: [{ id: 'one', name: 'Первый', body: 'До' }],
    [key]: [{ id: 'a'.repeat(24), name: 'Local' }]
  };
  const file = {
    settings: { ui: { compactFeedEnabled: true, cloudSyncEnabled: true, bgImageUrl: 'data:image/png;base64,' + 'A'.repeat(5000) } },
    gradient: { enabled: true }, presets: [{ name: 'Новая тема', theme: { bg: '#343434' } }],
    templates: [{ id: 'two', name: 'Второй', body: 'После' }],
    sevenTvFavorites: [{ id: 'b'.repeat(24), name: 'Imported' }]
  };
  const input = new EventTarget(), button = new EventTarget(), controls = { inert: false };
  const dialog = backupDialogFixture();
  button.focus = () => { button.focused = true; };
  const area = {
    get: async keys => structuredClone(Object.fromEntries(keys.filter(key => key in local).map(key => [key, local[key]]))),
    async set(data) {
      writes.push(structuredClone(data));
      await area.beforeWrite?.();
      Object.assign(local, structuredClone(data));
    }
  };
  const ctx = vm.createContext({
    core, TextEncoder, navigator: {}, chrome: { runtime: { id: 'test', connect: sevenTvWritePort }, storage: {
      local: area, sync: { set: async data => cloud.push(structuredClone(data)) }
    } },
    panel: { inert: false, querySelector: s => s === '[data-backup-file]' ? input : s === '[data-backup-import]' ? button : s === '.fp-scroll' ? controls : s === '.fp-backup-confirm' ? dialog : null },
    SETTINGS_KEY: 'settings', GRADIENT_KEY: 'gradient', PRESET_KEY: 'presets', COMPOSER_TEMPLATES_KEY: 'templates',
    WRITE_META_KEY: 'meta', CLOUD_ACK_KEY: 'cloudAck', TAB_WRITE_TOKEN: 'test', writeSeqCounter: 0, pendingSelfWriteByKey: {},
    settingsStorageUpdatedAt: 123, extensionStorageUnavailable: false,
    settings: local.settings, gradient: local.gradient, presets: local.presets, selectedPreset: 0,
    composerTemplates: local.templates, saveTimer: null, clone: structuredClone,
    setTimeout(fn) { return timers.push(fn) - 1; }, clearTimeout(id) { delete timers[id]; },
    setStatus(msg) { status.push(msg); }, syncForumThemeRoot() {}, syncUiControls() {},
    syncGradientControls() {}, renderColorControls() {}, refreshPresets() {}, applyPostEnhancements() {}
  });
  run(ctx, 'content/storage-self-write-tracking', 'content/storage-access');
  const helpers = read('content/theme-panel/panel-state-and-helpers.ts');
  vm.runInContext(helpers.slice(helpers.indexOf('function saveStorage('), helpers.indexOf('function syncContrastIndicator()')), ctx);
  vm.runInContext(transformSync(read('content/seven-tv-picker.ts'), { loader: 'ts' }).code, ctx);
  const src = read('content/theme-panel/panel-actions-and-backup.ts');
  vm.runInContext(src.slice(src.indexOf('var backupExportBtn')), ctx);
  const restore = async (data = file) => {
    input.files = [{ text: async () => JSON.stringify(data), size: 6000 }];
    input.dispatchEvent(new Event('change'));
    await flush();
  };
  return { ctx, local, area, file, key, button, controls, status, writes, cloud, timers, dialog, restore };
}

test('Тема и повреждённая копия отклоняются до подтверждения и записи данных (#153)', async () => {
  const { local, dialog, button, status, writes, timers, restore } = backupImportContext();
  local.settings.ui.userNotes = { tester: 'Заметка' };
  const initial = structuredClone(local);
  const theme = JSON.parse(core.exportThemeBundle({}, {}));
  theme.ui.sevenTvEnabled = true;
  await restore(theme);
  assert.match(status.at(-1), /Применить JSON/);
  await restore({ settings: 'oops' });
  assert.match(status.at(-1), /повреждены/);
  assert.deepEqual([dialog.opens, writes.length, timers.length, button.disabled], [0, 0, 0, false]);
  assert.deepEqual(local, initial);
});

test('Официальные копии 2–4 проверяются до подтверждения, включая вложенные поля и личные данные (#155)', async () => {
  const { local, dialog, writes, restore } = backupImportContext();
  local.settings.ui.userNotes = { alice: 'До' };
  const before = structuredClone(local);
  const original = JSON.parse(core.exportFullBackup({ ui: { vipUsers: ['Alice'], userNotes: { bob: 'После' } } },
    {}, [{ name: 'Тема', theme: {}, gradient: {}, ui: {} }], [{ id: 'one', name: 'Текст', body: 'Тест' }]));
  for (const version of [4, 3, 2]) {
    original.version = version;
    if (version < 4) {
      delete original.sevenTvFavorites;
      delete original.settings.ui.sevenTvEnabled;
      delete original.settings.ui.hideProfileControls;
      delete original.settings.ui.hideProfileBioChip;
    }
    if (version < 3) {
      delete original.templates;
      delete original.settings.ui.composerTemplatesEnabled;
      delete original.settings.ui.sidebarCollapsed;
    }
    assert.equal(core.parseFullBackup(JSON.stringify(original)).ok, true);
    for (const corrupt of [
      f => { delete f.settings.ui.userNotes; }, f => { delete f.settings.ui.vipUsers; },
      f => { delete f.settings.ui.highlightKeywords; }, f => { delete f.settings.ui.feedStopWords; },
      f => { delete f.settings.customTheme.bg; }, f => { delete f.gradient.angle; },
      f => { f.settings.ui.userNotes = { '': 'Без имени' }; }, f => { f.settings.ui.vipUsers = ['@']; },
      f => { f.settings.ui.userNotes = { bob: 'Один', Bob: 'Два' }; },
      f => { f.settings.ui.panelLayout.postButtonsHidden = [null]; },
      f => { f.presets[0].gradient = 'oops'; }, f => { f.presets[0].ui.cardRadius = false; },
      f => { f.presets[0].theme.accent = 'oops'; },
      ...(version >= 3 ? [f => { f.templates[0].name = 1; }, f => { delete f.templates[0].body; }] : [])
    ]) {
      const bad = structuredClone(original);
      corrupt(bad);
      await restore(bad);
      assert.equal(dialog.opens, 0, 'Недопустимая копия ' + version + ' / ' + corrupt);
    }
  }
  assert.equal(writes.length, 0);
  assert.deepEqual(local, before);
});

test('Частичный импорт сохраняет отсутствующие данные и учитывает явно пустые списки (#155)', async () => {
  const { local, ctx, restore } = backupImportContext();
  Object.assign(local.settings.ui, { userNotes: { alice: 'До' }, vipUsers: ['Alice'], feedStopWords: ['Test'] });
  ctx.presets = local.presets = [{ name: 'Прежняя тема', theme: { bg: '#334455' } }];
  const data = { settings: { ui: { compactFeedEnabled: true } } };
  await restore(data);
  assert.deepEqual(local.settings.ui.userNotes, { alice: 'До' });
  assert.deepEqual(local.settings.ui.vipUsers, ['Alice']);
  assert.deepEqual(local.settings.ui.feedStopWords, ['Test']);
  assert.equal(local.settings.ui.compactFeedEnabled, true);
  assert.equal(local.presets[0].theme.bg, '#334455');
  assert.equal(local.templates[0].body, 'До');
  await restore({ settings: { ui: { userNotes: {}, vipUsers: [] } }, presets: [] });
  assert.deepEqual(local.settings.ui.userNotes, {});
  assert.deepEqual(local.settings.ui.vipUsers, []);
  assert.deepEqual(local.presets, []);
});

test('Частичный импорт берёт пропущенные поля из хранилища после подтверждения (#161)', async () => {
  for (const withFavorites of [true, false]) {
    const { ctx, local, file, dialog, restore, writes } = backupImportContext();
    local.settings.ui.userNotes = { alice: 'Удалить' };
    const patch = { settings: { ui: { compactFeedEnabled: true } } };
    if (withFavorites) patch.sevenTvFavorites = file.sevenTvFavorites;
    dialog.addEventListener('close', () => {
      local.settings = { storageUpdatedAt: 124, ui: { userNotes: {}, vipUsers: ['Tester'] } };
      local.gradient = { enabled: true };
      local.presets = [{ name: 'Свежая', theme: { bg: '#445566' } }];
      // Вторая итерация проверяет запоздалый storage.onChanged.
      if (withFavorites) {
        ctx.settings = core.normalizeSettings(local.settings);
        ctx.settingsStorageUpdatedAt = 124;
      }
    });
    await restore(patch);
    assert.equal(writes.length, 1);
    assert.equal(local.settings.ui.compactFeedEnabled, true);
    assert.deepEqual(local.settings.ui.userNotes, {});
    assert.deepEqual(local.settings.ui.vipUsers, ['Tester']);
    assert.equal(local.gradient.enabled, true);
    assert.equal(local.presets[0].name, 'Свежая');
    assert.equal(ctx.settings.ui.vipUsers[0], 'Tester');
  }
});

test('Отзыв согласия во время ожидания избранного отменяет весь импорт до записи (#161)', async () => {
  for (const key of ['cloudSyncEnabled', 'sevenTvEnabled']) {
    for (const full of [true, false]) {
      const { ctx, local, file, restore, button, status, writes, cloud, timers } = backupImportContext();
      Object.assign(local.settings.ui, { cloudSyncEnabled: true, sevenTvEnabled: true });
      Object.assign(file.settings.ui, { sevenTvEnabled: true, userNotes: { bob: 'Из копии' } });
      const data = full ? JSON.parse(core.exportFullBackup(file.settings, file.gradient, file.presets, file.templates, file.sevenTvFavorites)) : file;
      let grant, released = 0;
      ctx.chrome.runtime.connect = options => ({
        ...sevenTvWritePort(options, () => released++),
        onMessage: { addListener(fn) { grant = fn; } }
      });
      await restore(data);
      assert.equal(button.disabled, true);
      local.settings = structuredClone(local.settings);
      local.settings.ui[key] = false;
      // При одинаковой метке времени и без события onChanged решает запись в storage.local.
      const expected = structuredClone(local);
      grant(true);
      await flush();
      assert.deepEqual(local, expected);
      assert.deepEqual([writes.length, timers.length, cloud.length, released, button.disabled], [0, 0, 0, 1, false]);
      assert.match(status.at(-1), /изменились/);
    }
  }
});

test('Изменения данных или шаблонов в другой вкладке требуют нового подтверждения полной копии (#161)', async () => {
  for (const key of ['settings', 'templates']) {
    const { local, dialog, restore, status, writes } = backupImportContext();
    dialog.addEventListener('close', () => {
      if (key === 'settings') local.settings = { storageUpdatedAt: 125, ui: { userNotes: { alice: 'Свежая' } } };
      else local.templates = [{ id: 'later', name: 'Другой', body: 'Позже' }];
    });
    await restore(JSON.parse(core.exportFullBackup({}, null, [], [], [])));
    assert.equal(writes.length, 0);
    assert.match(status.at(-1), /изменились/);
  }
});

test('Отмена и Escape не подтверждают импорт, в том числе повторный (#153)', async () => {
  const { local, file, dialog, button, writes, status, restore } = backupImportContext();
  await restore();
  const initial = structuredClone(local);
  file.settings.ui.sevenTvEnabled = true;
  dialog.enable = true;
  dialog.enableCloud = true;
  for (const choice of ['cancel', 'escape']) {
    dialog.choice = choice;
    await restore();
    assert.match(status.at(-1), /отменено/);
    assert.equal(writes.length, 1);
    assert.deepEqual(local, initial);
    assert.equal(button.focused, true);
  }
});

test('Только явное согласие включает 7TV при импорте, избранное объединяется при любом выборе (#153)', async () => {
  for (const [before, incoming, consent, expected, prompt] of [
    [false, true, false, false, true], [false, true, true, true, true],
    [true, true, false, true, false], [true, false, false, false, false], [false, false, false, false, false]
  ]) {
    const { ctx, local, file, dialog, key, writes, timers, cloud, restore } = backupImportContext();
    const sync = [];
    ctx.syncForumThemeRoot = () => sync.push(ctx.settings.ui.sevenTvEnabled);
    local.settings.ui.sevenTvEnabled = before;
    file.settings.ui.sevenTvEnabled = incoming;
    dialog.enable = consent;
    dialog.enableCloud = true;
    await restore();
    assert.equal(dialog.optIn.hidden, !prompt);
    assert.deepEqual(sync, [expected]);
    assert.deepEqual(writes.map(x => x.settings.ui.sevenTvEnabled), [expected]);
    assert.equal(local.settings.ui.sevenTvEnabled, expected);
    assert.equal(local.templates[0].body, 'После');
    assert.deepEqual(local[key].map(item => item.name), ['Local', 'Imported']);
    timers.forEach(fn => fn());
    await flush();
    assert.equal('sevenTvEnabled' in cloud[0].settings.ui, false);
  }
});

test('Разрешения на облако и 7TV при импорте независимы и сбрасываются при повторном открытии (#160)', async () => {
  for (const before of [false, true]) {
    for (const [incoming, allowCloud, allowSevenTv] of [[true, false, false], [true, false, true], [true, true, false], [true, true, true], [false, true, true]]) {
      const { local, file, dialog, restore, cloud, timers, key } = backupImportContext();
      local.settings.ui.cloudSyncEnabled = before;
      Object.assign(file.settings.ui, { cloudSyncEnabled: incoming, sevenTvEnabled: true });
      Object.assign(dialog, { enableCloud: true, enable: true, choice: 'escape' });
      await restore();
      Object.assign(dialog, { enableCloud: allowCloud, enable: allowSevenTv, choice: 'restore' });
      await restore();
      const sync = incoming && (before || allowCloud);
      assert.equal(dialog.cloudOptIn.hidden, !incoming || before);
      assert.equal(local.settings.ui.cloudSyncEnabled, sync);
      assert.equal(local.settings.ui.sevenTvEnabled, allowSevenTv);
      assert.equal(local[key].length, 2);
      await Promise.all(timers.map(fn => fn()));
      assert.equal(cloud.length, Number(sync));
      if (sync) {
        assert.equal('sevenTvEnabled' in cloud[0].settings.ui, false);
        assert.equal('cloudWriteId' in cloud[0].settings, false);
        assert.equal('cloudAck' in cloud[0], false);
      }
    }
  }
});

function installCloudRestore(ctx, incoming) {
  ctx.chrome.storage.sync.get = async () => structuredClone(incoming);
  vm.runInContext(read('content/content-init.ts').split('// Fast non-blocking boot')[0], ctx);
}

test('Автоотключение темы не отправляет старые заметки поверх новых при запуске (#166)', async () => {
  for (const expired of [false, true]) {
    const { ctx, local, timers, writes } = backupImportContext();
    ctx.core = { ...core, getNewYearCountdown: () => core.getNewYearCountdown('2027-01-12T12:00:00') };
    Object.assign(local.settings.ui, {
      cloudSyncEnabled: true, sevenTvEnabled: true, userNotes: { bob: 'До' },
      newYearMode: expired, newYearAutoStopJan11: true, extensionTheme: 'newyear'
    });
    const initial = structuredClone(local);
    ctx.settings = core.normalizeSettings(initial.settings);
    installCloudRestore(ctx, { settings: { storageUpdatedAt: 456, ui: {
      cloudSyncEnabled: true, userNotes: { bob: 'После' }, vipUsers: ['Bob'],
      newYearMode: true, extensionTheme: 'newyear'
    } } });
    const stopped = ctx.stopExpiredNewYearMode(ctx.settings.ui);
    assert.equal(stopped, expired);
    assert.equal(await ctx.restoreStartupSettings(initial, stopped), true);
    assert.deepEqual(local.settings.ui.userNotes, { bob: 'После' });
    assert.deepEqual(local.settings.ui.vipUsers, ['Bob']);
    assert.equal(local.settings.ui.sevenTvEnabled, true);
    assert.equal(local.settings.ui.newYearMode, false);
    assert.equal(local.settings.ui.extensionTheme, 'classic');
    assert.deepEqual([writes.length, timers.length, local.settings.storageUpdatedAt], [1, 0, 456]);
  }
});

test('Автоотключение сохраняет возраст копии и неподтверждённую запись при сбоях синхронизации (#166)', async () => {
  for (const pending of [false, true]) {
    const { ctx, local, timers } = backupImportContext();
    ctx.core = { ...core, getNewYearCountdown: () => ({ isHolidaySeason: false }) };
    ctx.settingsStorageUpdatedAt = local.settings.storageUpdatedAt = 0;
    if (pending) local.settings.cloudWriteId = 'local:1';
    Object.assign(local.settings.ui, { newYearMode: true, cloudSyncEnabled: true, userNotes: { bob: 'Локально' } });
    const initial = structuredClone(local);
    ctx.settings = core.normalizeSettings(initial.settings);
    const fresh = { settings: { storageUpdatedAt: 456, ui: { cloudSyncEnabled: true } } };
    installCloudRestore(ctx, fresh);
    if (!pending) ctx.chrome.storage.sync.get = async () => { throw new Error('offline'); };
    assert.equal(await ctx.restoreStartupSettings(initial, ctx.stopExpiredNewYearMode(ctx.settings.ui)), false);
    assert.equal(local.settings.ui.newYearMode, false);
    assert.equal(local.settings.ui.userNotes.bob, 'Локально');
    assert.equal(local.settings.cloudWriteId, initial.settings.cloudWriteId);
    assert.equal(local.settings.storageUpdatedAt, 0);
    assert.equal(timers.length, 0);
    ctx.chrome.storage.sync.get = async () => fresh;
    assert.equal(await ctx.restoreCloudSettings(false), !pending);
    assert.equal(ctx.stopExpiredNewYearMode({ newYearMode: true, newYearAutoStopJan11: false }), false);
  }
});

test('Частичный импорт применяет старые поля выделения и погоды, не затрагивая списки (#119)', async () => {
  const { local, restore } = backupImportContext();
  local.settings.ui.userNotes = { bob: 'Заметка' };
  await restore({ settings: { ui: { hoverHighlight: true, ambientEffect: 'rain' } } });
  assert.equal(local.settings.highlightHoveredPost, true);
  assert.equal(local.settings.ui.hoverHighlight, true);
  assert.deepEqual(local.settings.ui.ambientEffects, ['rain']);
  await restore({ settings: { highlightHoveredPost: false, ui: { hoverHighlight: true, ambientEffect: 'rain', ambientEffects: [] } } });
  assert.equal(local.settings.ui.hoverHighlight, false);
  assert.deepEqual(local.settings.ui.ambientEffects, []);
  assert.deepEqual(local.settings.ui.userNotes, { bob: 'Заметка' });
});

test('Отзыв 7TV уменьшает размер записи, а отказ записи не меняет переключатель и не вызывает sync (#168)', async () => {
  const { ctx, local, timers, status, area } = backupImportContext();
  const input = Object.assign(new EventTarget(), { dataset: { uiToggle: 'sevenTvEnabled' }, checked: true });
  ctx.panel.querySelectorAll = sel => sel === '[data-ui-toggle]' ? [input] : [];
  Object.assign(local.settings.ui, { sevenTvEnabled: true, cloudSyncEnabled: true, userNotes: { alice: 'До' } });
  local.settings.cloudWriteId = 'saved:1';
  ctx.settings = core.normalizeSettings(local.settings);
  run(ctx, 'content/theme-panel/panel-ui-settings-controls');
  const before = structuredClone(local);
  const toggle = async value => {
    input.checked = value;
    input.dispatchEvent(new Event('change'));
    await flush();
    assert.equal(input.disabled, false);
  };
  area.set = async () => { throw new Error('QUOTA_BYTES'); };
  await toggle(false);
  assert.equal(input.checked, true);
  assert.match(status.at(-1), /Недостаточно места.*выключить 7TV/);
  assert.deepEqual(local, before);
  area.set = async data => {
    assert.ok(JSON.stringify({ ...local, ...data }).length < JSON.stringify(local).length);
    Object.assign(local, structuredClone(data));
    ctx.settings = core.normalizeSettings(local.settings); // storage.onChanged
  };
  await toggle(false);
  assert.equal(input.checked, false);
  delete before.settings.ui.sevenTvEnabled;
  assert.deepEqual(local, before);
  area.set = async () => { throw new Error('disk full'); };
  await toggle(true);
  assert.equal(input.checked, false);
  assert.match(status.at(-1), /Недостаточно места.*включить 7TV/);
  assert.equal(timers.length, 0);
});

test('Отключение 7TV во время чтения облака переживает и запуск, и позднее обновление (#168)', async () => {
  for (const startup of [false, true]) {
    const { ctx, local } = backupImportContext();
    Object.assign(local.settings.ui, { sevenTvEnabled: true, cloudSyncEnabled: true });
    const initial = structuredClone(local);
    ctx.settings = core.normalizeSettings(initial.settings);
    installCloudRestore(ctx);
    const waiting = Promise.withResolvers();
    ctx.chrome.storage.sync.get = () => waiting.promise;
    const loading = startup ? ctx.restoreStartupSettings(initial, false) : ctx.restoreCloudSettings(false);
    await flush();
    // В другой вкладке отозвали согласие без изменения облачной метки.
    delete local.settings.ui.sevenTvEnabled;
    waiting.resolve({ settings: { storageUpdatedAt: 456, ui: { cloudSyncEnabled: true, userNotes: { bob: 'После' } } } });
    assert.equal(await loading, true);
    assert.equal(local.settings.ui.userNotes.bob, 'После');
    assert.equal(ctx.settings.ui.sevenTvEnabled, false);
    assert.equal(local.settings.ui.sevenTvEnabled, false);
  }
});

test('Соседняя правка во время отзыва 7TV не включает его обратно до onChanged (#168)', async () => {
  const { ctx, local, area } = backupImportContext();
  local.settings.ui.sevenTvEnabled = true;
  ctx.settings = core.normalizeSettings(local.settings);
  ctx.panel.querySelectorAll = () => [];
  run(ctx, 'content/theme-panel/panel-ui-settings-controls');
  const gate = Promise.withResolvers();
  area.beforeWrite = () => gate.promise;
  const input = { checked: false };
  const toggle = ctx.saveSevenTvChoice(input);
  await flush();
  ctx.settings = core.normalizeSettings({ ui: { ...ctx.settings.ui, hoverHighlight: true } });
  const saving = ctx.saveStorage();
  gate.resolve();
  await Promise.all([toggle, saving]);
  assert.equal(input.checked, false);
  assert.equal(ctx.settings.ui.sevenTvEnabled, false);
  assert.equal(local.settings.ui.sevenTvEnabled, false);
  assert.equal(local.settings.ui.hoverHighlight, true);
  await ctx.saveStorage();
  assert.equal(local.settings.ui.sevenTvEnabled, false);
});

test('Старая вкладка не возвращает отозванное согласие из своего снимка до onChanged (#168)', async () => {
  const { ctx, local } = backupImportContext();
  local.settings.ui.sevenTvEnabled = true;
  ctx.settings = core.normalizeSettings(local.settings);
  delete local.settings.ui.sevenTvEnabled; // Другая вкладка сохранила отзыв.
  ctx.settings.ui.compactFeedEnabled = true;
  assert.equal(await ctx.saveStorage(), true);
  assert.equal(local.settings.ui.sevenTvEnabled, false);
  assert.equal(local.settings.ui.compactFeedEnabled, true);
  assert.equal(ctx.settings.ui.sevenTvEnabled, false);
});

test('Облако сверяет согласие под блокировкой после задержки чтения local (#168)', async () => {
  const { ctx, local, area } = backupImportContext();
  Object.assign(local.settings.ui, { sevenTvEnabled: true, cloudSyncEnabled: true });
  ctx.settings = core.normalizeSettings(local.settings);
  installCloudRestore(ctx, { settings: { storageUpdatedAt: 456, ui: { cloudSyncEnabled: true, cardRadius: 19 } } });
  const gate = Promise.withResolvers();
  const get = area.get;
  area.get = async keys => {
    const snapshot = await get(keys);
    if (keys.includes('cloudAck')) await gate.promise;
    return snapshot;
  };
  const restore = ctx.restoreCloudSettings(false);
  await flush();
  delete local.settings.ui.sevenTvEnabled;
  gate.resolve();
  assert.equal(await restore, true);
  assert.equal(local.settings.ui.sevenTvEnabled, false);
  assert.equal(ctx.settings.ui.sevenTvEnabled, false);
  assert.equal(local.settings.ui.cardRadius, 19);
});

function delaySettingsLock(ctx) {
  const { connect } = ctx.chrome.runtime;
  let grant;
  ctx.chrome.runtime.connect = options => options.name === 'FP_EDIT_SETTINGS'
    ? { ...connect(options), onMessage: { addListener(fn) { grant = fn; } } }
    : connect(options);
  return (ready = true) => {
    ctx.chrome.runtime.connect = connect;
    grant(ready);
  };
}

function cloudSyncTabs() {
  const first = backupImportContext(), second = backupImportContext();
  const { ctx, local } = first;
  Object.assign(local.settings.ui, { cloudSyncEnabled: true, sevenTvEnabled: true });
  second.ctx.TAB_WRITE_TOKEN = 'other';
  second.ctx.chrome.storage = ctx.chrome.storage;
  // В обеих вкладках старый снимок до доставки storage.onChanged.
  ctx.settings = core.normalizeSettings(local.settings);
  second.ctx.settings = core.normalizeSettings(local.settings);
  for (const tab of [ctx, second.ctx]) tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
  const input = Object.assign(new EventTarget(), { dataset: { uiToggle: 'cloudSyncEnabled' }, checked: true });
  ctx.panel.querySelectorAll = sel => sel === '[data-ui-toggle]' ? [input] : [];
  run(ctx, 'content/theme-panel/panel-ui-settings-controls');
  const toggle = async value => {
    input.checked = value;
    input.dispatchEvent(new Event('change'));
    await flush();
    assert.equal(input.checked, value);
    assert.equal(local.settings.ui.cloudSyncEnabled, value);
  };
  return { ...first, second, toggle, input };
}

function listenForLocalWrites(ctx) {
  let onChanged;
  ctx.chrome.storage.onChanged = { addListener(fn) { onChanged = fn; } };
  Object.assign(ctx, {
    window: Object.assign(new EventTarget(), { __FORUM_PLUS_SPA_HOOKED: true }), togglePanel() {}, syncLocalFontStorageChanges() {},
    GLOBAL_ENABLED_KEY: 'global', ONBOARDING_KEY: 'onboarding', SEEN_BADGES_KEY: 'badges',
    THREADS_DATA_KEY: 'threads', USER_PROFILE_CACHE_KEY: 'cache'
  });
  run(ctx, 'content/theme-panel/spa-navigation-and-panel-api');
  return (write, oldValue, oldGradient) => onChanged(Object.fromEntries(Object.entries(write).map(([key, newValue]) =>
    [key, { oldValue: key === 'settings' ? oldValue : key === 'gradient' ? oldGradient : undefined, newValue: structuredClone(newValue) }])), 'local');
}

test('Конкурирующий выбор и отказ хранилища не блокируют подтверждённый другой вкладкой набор (#178)', async () => {
  for (const result of [null, { stage: 'complete', applied: false }]) {
    const { ctx: b, local } = backupImportContext();
    b.settings = core.normalizeSettings(local.settings);
    b.TAB_WRITE_TOKEN = 'b';
    b.syncStarterSettingsChoice = () => {};
    const listener = listenForLocalWrites(b);
    const code = read('content/theme-panel/panel-actions-and-backup.ts');
    vm.runInContext(code.slice(code.indexOf('async function saveForumModuleSelection'), code.indexOf('async function applyForumSettingsSelection')), b);
    b.sendBgMessage = async () => result;
    const old = local.settings;
    const a = {
      settings: { ...core.buildStarterForumSettings({}, 'qol'), storageUpdatedAt: Date.now() - 1 },
      meta: { tabId: 'a', writeId: 'a:1', keys: ['settings', 'onboarding'] }, onboarding: 'complete'
    };
    Object.assign(local, structuredClone(a));
    await b.saveForumModuleSelection({ settings: core.buildStarterForumSettings({}, 'off') }, 'complete', false, false);
    listener(a, old);
    assert.equal(b.settings.ui.liveDiscussionEnabled, true);
    assert.equal(b.settingsStorageUpdatedAt, local.settings.storageUpdatedAt);
    b.settings.ui.cardRadius = 19;
    await b.saveStorage();
    assert.equal(local.settings.ui.liveDiscussionEnabled, true);
  }
});

// Для сценариев, где другая вкладка записывает оформление и список одной
// операцией, как при восстановлении копии. Обычный saveStorage список не пишет.
function writeAppearanceSnapshot(tab) {
  return tab.savePanelStorage({ settings: tab.settings, gradient: tab.gradient, presets: tab.presets.slice() });
}

function consentTabs() {
  const tabs = cloudSyncTabs();
  const { ctx: a, second: { ctx: b }, writes, local } = tabs;
  const before = structuredClone(local.settings);
  const listener = listenForLocalWrites(b);
  b.document = { querySelector: () => null };
  b.panel.querySelectorAll = () => [];
  b.notePopover = { querySelector: () => null };
  b.getCurrentSessionUsername = () => '';
  b.isForumPlusActive = () => true;
  run(b, 'content/post-enhancements', 'content/theme-panel/user-notes', 'content/theme-panel/panel-ui-settings-controls');
  b.applyPostEnhancements = () => {};
  const source = read('content/seven-tv.ts');
  vm.runInContext(transformSync(source.slice(0, source.indexOf('function isSevenTvEmoteId')), { loader: 'ts' }).code, b);
  const ui = { starts: 0, stops: 0 };
  b.startSevenTv = () => {
    ui.starts++;
    return { destroy() { ui.stops++; } };
  };
  b.syncSevenTvZoomState = () => {};
  b.syncForumThemeRoot = b.syncSevenTvState;
  b.syncUiControls = () => {
    ui.seven = b.settings.ui.sevenTvEnabled;
    ui.cloud = b.settings.ui.cloudSyncEnabled;
  };
  b.syncForumThemeRoot();
  b.syncUiControls();
  const deliver = index => listener(writes[index], index ? writes[index - 1].settings : before);
  const choose = checked => a.saveSevenTvChoice({ checked });
  return { ...tabs, b, ui, deliver, choose };
}

test('Начальное чтение учитывает смену набора, отзыв 7TV и паузу до монтирования панели (#178)', async t => {
  for (const mode of ['соседняя вкладка', 'старое событие', 'два старых события', 'непрерывные события', 'временный отказ', 'постоянный отказ', 'первый запуск']) {
    await t.test(mode, async () => {
      const { ctx } = backupImportContext();
      const listeners = new Set();
      const local = mode === 'первый запуск' ? {} : {
        settings: { ui: { sevenTvEnabled: true } }, stage: 'welcome-pending', global: true
      };
      const staleEvents = { 'старое событие': 1, 'два старых события': 2, 'непрерывные события': 3 }[mode] || 0;
      const unavailable = mode === 'постоянный отказ' || mode === 'непрерывные события';
      if (staleEvents) Object.assign(local, { settings: { ui: {} }, global: false, stage: 'complete' });
      let reads = 0;
      Object.assign(ctx, {
        document: { querySelector: () => null }, ONBOARDING_KEY: 'stage', GLOBAL_ENABLED_KEY: 'global',
        THREADS_DATA_KEY: 'threads', SEEN_BADGES_KEY: 'seen', USER_PROFILE_CACHE_KEY: 'profile'
      });
      ctx.chrome.storage.onChanged = {
        addListener(fn) { listeners.add(fn); }, removeListener(fn) { listeners.delete(fn); }
      };
      ctx.chrome.storage.local.get = async () => {
        reads++;
        if (mode === 'постоянный отказ' || (mode === 'временный отказ' && reads === 1)) throw Error('Read failed');
        const snapshot = structuredClone(local);
        if (reads <= staleEvents) {
          for (const fn of listeners) fn({ settings: { newValue: { ui: { sevenTvEnabled: true } } }, global: { newValue: true } }, 'local');
        }
        if (mode === 'соседняя вкладка' && reads === 1) {
          const values = { settings: { ui: { sevenTvEnabled: false, cardRadius: 19 } }, global: false, stage: 'complete' };
          Object.assign(local, values);
          for (const fn of listeners) {
            fn(Object.fromEntries(Object.entries(values).map(([k, newValue]) => [k, { newValue }])), 'local');
            fn({ settings: { newValue: snapshot.settings } }, 'sync');
          }
        }
        return snapshot;
      };
      const init = read('content/content-init.ts');
      const stage = await vm.runInContext(init.slice(0, init.indexOf('  var FP_OWN_ROOT_IDS')) + 'return localData?.[ONBOARDING_KEY]; });', ctx);
      assert.equal(stage, unavailable ? undefined : local.stage);
      assert.equal(ctx.globalEnabled, mode === 'первый запуск' || mode === 'временный отказ');
      assert.equal(ctx.settings.ui.sevenTvEnabled, mode === 'временный отказ');
      if (mode === 'соседняя вкладка') assert.equal(ctx.settings.ui.cardRadius, 19);
      assert.equal(ctx.extensionStorageUnavailable, unavailable);
      assert.equal(listeners.size, 0);
      assert.equal(reads, mode === 'первый запуск' ? 1 : staleEvents >= 2 ? 3 : 2);
    });
  }
});

function pausedConsentTabs() {
  const tabs = consentTabs();
  const { b } = tabs;
  b.document.getElementById = () => null;
  b.syncLauncherAndPanelLayout = () => {};
  b.isForumPlusActive = () => b.globalEnabled && b.settings.enabled;
  b.globalEnabled = false;
  b.syncForumThemeRoot();
  const toggle = read('content/theme-panel/global-toggle-and-profile-style-guard.ts');
  vm.runInContext(toggle.slice(toggle.indexOf('function setGlobalEnabled'), toggle.indexOf('syncGlobalToggleUiHook =')), b);
  return tabs;
}

test('Снятие общей паузы сверяет согласие 7TV до запуска даже без события настроек (#178)', async t => {
  for (const current of [false, true]) await t.test(current ? 'согласие действует' : 'согласие отозвано', async () => {
    const { b, ui, writes, deliver, local } = pausedConsentTabs();
    const starts = ui.starts;
    local.settings.ui.sevenTvEnabled = current;
    writes.push({ global: true });
    deliver(0);
    assert.ok(b.globalEnabled);
    assert.equal(ui.starts, starts);
    await flush();
    assert.equal(ui.starts, starts + Number(current));
    assert.equal(b.settings.ui.sevenTvEnabled, current);
    assert.equal(ui.seven, current);
    assert.equal(writes.length, 1);
  });
});

test('Включение Forum+ набором из другой вкладки не запускает 7TV со старым согласием (#178)', async t => {
  for (const [label, allowed, current] of [
    ['набор без 7TV', false, false],
    ['отзыв до доставки события', true, false],
    ['подтверждённое подключение', true, true]
  ]) await t.test(label, async () => {
    const { b, ui, writes, deliver, local } = pausedConsentTabs();
    const starts = ui.starts;
    const settings = { ...core.buildStarterForumSettings(local.settings, 'qol-visual', allowed), storageUpdatedAt: 124 };
    writes.push({ global: true, settings, meta: { tabId: 'a', keys: ['global', 'settings'] } });
    local.settings = structuredClone(settings);
    local.settings.ui.sevenTvEnabled = current;
    deliver(0);
    assert.ok(b.globalEnabled);
    assert.equal(ui.starts, starts, 'до проверки настроек не должно быть даже кратковременного запуска');
    await flush();
    assert.equal(ui.starts, starts + Number(current));
    assert.equal(b.settings.ui.sevenTvEnabled, current);
    assert.equal(b.settings.ui.liveDiscussionEnabled, true);
    assert.equal(writes.length, 1);
  });
});

test('Ожидание очереди при запуске и правке панели не откатывает новую тему соседней вкладки (#174)', async () => {
  for (const startup of [true, false]) {
    const { ctx: a, b, local, writes } = consentTabs();
    Object.assign(local.settings.ui, { newYearMode: true, extensionTheme: 'newyear', cloudSyncEnabled: false });
    for (const tab of [a, b]) {
      tab.settings = core.normalizeSettings(local.settings);
      tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
    }
    b.core = { ...core, getNewYearCountdown: () => ({ isHolidaySeason: false }) };
    installCloudRestore(b, {});
    const grant = delaySettingsLock(b);
    let pending;
    if (startup) {
      pending = b.restoreStartupSettings(structuredClone(local), b.stopExpiredNewYearMode(b.settings.ui));
    } else {
      b.settings.ui.cardRadius = 19;
      pending = b.saveStorage();
    }
    await flush();
    a.settings.forumTheme = 'custom';
    a.settings.customTheme.bg = '#341234';
    assert.ok(await a.saveStorage());
    grant();
    await pending;
    assert.equal(local.settings.forumTheme, 'custom');
    assert.equal(local.settings.customTheme.bg, '#341234');
    assert.equal(writes.length, startup ? 1 : 2);
    if (!startup) assert.equal(local.settings.ui.cardRadius, 19);
  }
});

test('Сброс из отставшей вкладки сохраняет свежие списки и оформление до выбора набора (#174, #178)', async () => {
  const { ctx: a, b, local, writes } = consentTabs();
  const reset = new EventTarget();
  const stages = [];
  b.panel.querySelector = s => s === '[data-reset-ui]' ? reset : null;
  b.STARTER_RESET_PENDING = 'reset-pending';
  b.closePanel = () => {};
  b.syncStarterSettingsChoice = stage => stages.push(stage);
  run(b, 'content/theme-panel/panel-ui-settings-controls');
  const lists = {
    vipUsers: ['alice'], feedStopWords: ['новое'], highlightKeywords: ['поиск'], installedCatalogFonts: ['gf-rubik']
  };
  Object.assign(a.settings.ui, lists, { compactFeedEnabled: true });
  a.settings.customTheme.bg = '#341234';
  a.settings.forumTheme = 'custom';
  a.presets = core.normalizePresetsArray([{ name: 'Свежая' }]);
  a.gradient = core.normalizeGradient({ enabled: true, angle: 73 });
  assert.ok(await writeAppearanceSnapshot(a));
  const note = b.saveUserNote('bob', 'Первая');
  const grant = delaySettingsLock(b);
  reset.dispatchEvent(new Event('click'));
  await note;
  grant();
  await flush();
  assert.deepEqual(stages, ['reset-pending']);
  assert.equal(writes.length, 3);
  for (const state of [local, b]) {
    assert.equal(state.settings.ui.compactFeedEnabled, false);
    assert.equal(state.settings.ui.userNotes.bob, 'Первая');
    for (const [key, list] of Object.entries(lists)) assert.deepEqual(structuredClone(state.settings.ui[key]), list);
    assert.equal(state.settings.customTheme.bg, '#341234');
    assert.equal(state.settings.forumTheme, 'custom');
    assert.equal(state.presets[0].name, 'Свежая');
    assert.equal(state.gradient.angle, 73);
  }
});

test('Правка вслед за сбросом не включает прежние функции, 7TV и облако (#174, #178)', async () => {
  const { b, local, ui } = consentTabs();
  b.settings.ui.compactFeedEnabled = true;
  assert.ok(await b.saveStorage());
  const reset = new EventTarget();
  b.panel.querySelector = s => s === '[data-reset-ui]' ? reset : null;
  b.STARTER_RESET_PENDING = 'reset-pending';
  b.closePanel = () => {};
  b.syncStarterSettingsChoice = () => {};
  run(b, 'content/theme-panel/panel-ui-settings-controls');
  const releaseReset = delaySettingsLock(b);
  reset.dispatchEvent(new Event('click'));
  const releaseEdit = delaySettingsLock(b);
  b.settings.ui.cardRadius = 19;
  const editing = b.saveStorage();
  releaseReset();
  await flush();
  assert.equal(ui.seven, false);
  assert.equal(ui.cloud, false);
  releaseEdit();
  assert.ok(await editing);
  for (const { settings } of [b, local]) {
    assert.equal(settings.ui.compactFeedEnabled, false);
    assert.equal(settings.ui.cardRadius, 19);
    assert.equal(settings.ui.sevenTvEnabled, false);
    assert.equal(settings.ui.cloudSyncEnabled, false);
  }
});

test('Отказ выключателя облака не возобновляет отложенную отправку заметки в этой вкладке (#176)', async () => {
  for (const timerStarted of [false, true]) {
    const { b, local, area, second, cloud } = consentTabs();
    const releaseNote = delaySettingsLock(b);
    const note = b.saveUserNote('bob', 'Локальная');
    let sending, grant;
    if (timerStarted) {
      releaseNote();
      await note;
      grant = delaySettingsLock(b);
      sending = second.timers.at(-1)();
      await flush();
    }
    const releaseOff = delaySettingsLock(b);
    const disabling = b.saveCloudSyncChoice({ checked: false });
    if (timerStarted) {
      grant();
      await flush();
    } else {
      releaseNote();
      await note;
    }
    area.beforeWrite = () => { throw new Error('disk full'); };
    releaseOff();
    b.chrome.runtime.connect = sevenTvWritePort;
    await disabling;
    await sending;
    area.beforeWrite = null;
    for (const send of second.timers.filter(Boolean)) await send();
    assert.equal(local.settings.ui.cloudSyncEnabled, true);
    assert.match(second.status.at(-1), /Не удалось сохранить выбор/);
    assert.equal(local.settings.ui.userNotes.bob, 'Локальная');
    assert.equal(cloud.length, 0);
    assert.equal(local.cloudAck, undefined);
    await b.saveCloudSyncChoice({ checked: false });
    await b.saveCloudSyncChoice({ checked: true });
    await second.timers.at(-1)();
    assert.equal(cloud.length, 1);
  }
});

test('Правка до ответа об ошибке выключателя облака не перезапускает передачу (#176)', async () => {
  const { b, local, area, second, cloud } = consentTabs();
  await b.saveUserNote('bob', 'Первая');
  const releaseOff = delaySettingsLock(b);
  const disabling = b.saveCloudSyncChoice({ checked: false });
  const releaseEdit = delaySettingsLock(b);
  b.settings.ui.cardRadius = 19;
  const editing = b.saveStorage();
  area.beforeWrite = () => { throw new Error('disk full'); };
  releaseOff();
  await disabling;
  area.beforeWrite = null;
  releaseEdit();
  b.chrome.runtime.connect = sevenTvWritePort;
  assert.ok(await editing);
  for (const send of second.timers.filter(Boolean)) await send();
  assert.equal(cloud.length, 0);
  assert.equal(local.settings.ui.cardRadius, 19);
  assert.equal(local.settings.ui.userNotes.bob, 'Первая');
  assert.equal(local.settings.ui.cloudSyncEnabled, true);
});

test('Отзыв 7TV при сохранении заметки останавливает сессию до поздних событий и сохраняет отправку (#173)', async () => {
  const { choose, b, ui, deliver, local, second, cloud } = consentTabs();
  await choose(false);
  await b.saveUserNote('bob', 'Новая');
  assert.equal(ui.stops, 1);
  assert.equal(ui.seven, false);
  deliver(0);
  deliver(1);
  for (const send of second.timers.filter(Boolean)) await send();
  assert.deepEqual(ui, { starts: 1, stops: 1, seven: false, cloud: true });
  assert.equal(cloud.length, 1);
  assert.equal(cloud[0].settings.ui.userNotes.bob, 'Новая');
  assert.equal(local.cloudAck, local.settings.cloudWriteId);
});

test('Заметка в B обновляет тумблер облака после отзыва в A без встречной отправки (#173)', async () => {
  const { toggle, b, ui, deliver, cloud, second } = consentTabs();
  await toggle(false);
  await b.saveUserNote('bob', 'Локальная');
  deliver(0);
  deliver(1);
  for (const send of second.timers.filter(Boolean)) await send();
  assert.equal(ui.cloud, false);
  assert.equal(ui.stops, 0);
  assert.equal(cloud.length, 0);
});

test('Переключение облака учитывает отзыв 7TV, даже если в ожидании пришла соседняя заметка (#173)', async () => {
  const { ctx, choose, b, ui, deliver } = consentTabs();
  ctx.settings.ui.userNotes.alice = 'Первая';
  await ctx.saveStorage('alice');
  await choose(false);
  const release = delaySettingsLock(b);
  const saving = b.saveCloudSyncChoice({ checked: false });
  deliver(0);
  release();
  await saving;
  deliver(1);
  deliver(2);
  await flush();
  assert.deepEqual(ui, { starts: 1, stops: 1, seven: false, cloud: false });
  assert.equal(b.settings.ui.userNotes.alice, 'Первая');
});

test('Позднее включение 7TV с той же меткой не запускает отозванную сессию, новое согласие работает (#173)', async () => {
  const { choose, ui, deliver } = consentTabs();
  await choose(false);
  await choose(true);
  await choose(false);
  deliver(0);
  deliver(1);
  await flush();
  assert.equal(ui.starts, 1);
  deliver(2);
  await choose(true);
  deliver(3);
  await flush();
  assert.deepEqual(ui, { starts: 2, stops: 1, seven: true, cloud: true });
});

test('Ошибка второй записи не скрывает отзыв согласий, подтверждённый первой записью (#173)', async () => {
  const { toggle, choose, b, ui, area } = consentTabs();
  await toggle(false);
  await choose(false);
  const first = delaySettingsLock(b);
  const saving = b.saveStorage();
  const second = delaySettingsLock(b);
  const queued = b.saveStorage();
  first();
  assert.equal(await saving, true);
  area.beforeWrite = () => { throw new Error('disk full'); };
  second();
  assert.equal(await queued, false);
  assert.deepEqual(ui, { starts: 1, stops: 1, seven: false, cloud: false });
});

async function checkDelayedSevenTvRead(reset) {
  const { choose, ui, deliver, area, b } = consentTabs();
  await choose(false);
  deliver(0);
  await choose(true);
  const gate = Promise.withResolvers();
  const read = area.get;
  area.get = async keys => {
    const snapshot = await read(keys);
    await gate.promise;
    return snapshot;
  };
  deliver(1);
  area.get = read;
  if (reset) {
    const settings = core.normalizeSettings(null);
    assert.ok(await b.safeStorageSet({ settings }, 'local', undefined, undefined, { reset: true }));
    b.settings = settings;
    b.syncForumThemeRoot();
  } else {
    await choose(false);
    deliver(2);
  }
  gate.resolve();
  await flush();
  assert.equal(ui.starts, 1);
  assert.equal(b.settings.ui.sevenTvEnabled, false);
}

test('Поздний ответ чтения согласия не включает 7TV после отзыва (#173)', () => checkDelayedSevenTvRead(false));
test('Поздний ответ чтения согласия не включает 7TV после сброса (#173)', () => checkDelayedSevenTvRead(true));

test('Ошибка записи заметки не возвращает отозванное согласие 7TV (#173)', async () => {
  const { choose, b, deliver, area, ui } = consentTabs();
  await choose(false);
  area.beforeWrite = () => {
    deliver(0);
    throw new Error('disk full');
  };
  await b.saveUserNote('bob', 'Не сохранена');
  b.syncForumThemeRoot();
  assert.equal(b.settings.ui.userNotes.bob, undefined);
  assert.equal(b.settings.ui.sevenTvEnabled, false);
  assert.equal(ui.starts, 1);
});

test('Отказ заметки сохраняет оформление, заметки и отзыв согласий из соседней вкладки до onChanged (#173, #174)', async () => {
  const { ctx: a, b, local, area, choose, toggle, ui } = consentTabs();
  a.settings.ui.compactFeedEnabled = true;
  a.gradient = core.normalizeGradient({ enabled: true, color: '#123456' });
  a.presets = core.normalizePresetsArray([{ name: 'Свежая' }]);
  assert.ok(await writeAppearanceSnapshot(a));
  a.settings.ui.userNotes.bob = 'Соседняя';
  assert.ok(await a.saveStorage('bob'));
  await toggle(false);
  await choose(false);
  area.beforeWrite = () => { throw new Error('disk full'); };
  await b.saveUserNote('bob', 'Отклонена');
  assert.equal(b.settings.ui.userNotes.bob, 'Соседняя');
  assert.deepEqual(ui, { starts: 1, stops: 1, seven: false, cloud: false });
  assert.equal(b.settingsStorageUpdatedAt, local.settings.storageUpdatedAt);
  area.beforeWrite = null;
  b.settings.ui.cardRadius = 19;
  assert.ok(await b.saveStorage());
  assert.equal(local.settings.ui.compactFeedEnabled, true);
  assert.equal(local.settings.ui.userNotes.bob, 'Соседняя');
  assert.equal(local.gradient.color, '#123456');
  assert.equal(local.presets[0].name, 'Свежая');
});

test('Отказ отдельной правки после заметки не переносит её в следующее сохранение (#176)', async () => {
  const { b, local, area, second, cloud } = consentTabs();
  await b.saveUserNote('bob', 'Сохранена');
  area.beforeWrite = () => { throw new Error('disk full'); };
  b.settings.ui.compactFeedEnabled = true;
  b.gradient.enabled = true;
  b.presets = [];
  assert.equal(await writeAppearanceSnapshot(b), false);
  area.beforeWrite = null;
  b.settings.ui.cardRadius = 19;
  assert.ok(await b.saveStorage());
  for (const send of second.timers.filter(Boolean)) await send();
  assert.equal(cloud.length, 1);
  for (const state of [local, cloud[0]]) {
    assert.equal(state.settings.ui.userNotes.bob, 'Сохранена');
    assert.equal(state.settings.ui.compactFeedEnabled, false);
    assert.equal(state.settings.ui.cardRadius, 19);
    assert.equal(state.gradient.enabled, false);
    assert.equal(state.presets[0].name, 'Прежняя тема');
  }
});

test('Заметка и оформление из разных вкладок сохраняются до доставки событий в любом порядке (#174)', async t => {
  for (const sync of [false, true]) for (const noteFirst of [false, true]) {
    for (const [action, text] of [['добавить', 'Новая'], ['изменить', 'После'], ['удалить', '']]) {
      await t.test(`${action}, сначала ${noteFirst ? 'заметка' : 'оформление'}, sync=${sync}`, async () => {
        const { ctx: a, b, local, writes, timers, second, cloud, deliver } = consentTabs();
        const listenA = listenForLocalWrites(a);
        const notes = { alice: 'Оставить' };
        if (action !== 'добавить') notes.bob = 'До';
        Object.assign(local.settings.ui, { cloudSyncEnabled: sync, userNotes: notes });
        const before = structuredClone(local.settings);
        for (const tab of [a, b]) tab.settings = core.normalizeSettings(before);
        const expected = { alice: 'Оставить', ...(text ? { bob: text } : {}) };
        const gradient = core.normalizeGradient({ enabled: true, color: '#123456', angle: 90 });
        const presets = core.normalizePresetsArray([{ name: 'Свежая', theme: { bg: '#456789' } }]);
        const appearance = async () => {
          a.settings.ui.compactFeedEnabled = true;
          a.settings.forumTheme = 'custom';
          a.settings.customTheme.bg = '#345678';
          a.gradient = gradient;
          a.presets = presets;
          assert.equal(await writeAppearanceSnapshot(a), true);
        };
        const note = () => b.saveUserNote('bob', text);
        for (const save of noteFirst ? [note, appearance] : [appearance, note]) await save();
        assert.equal(local.settings.ui.compactFeedEnabled, true);
        assert.deepEqual(local.settings.ui.userNotes, expected);
        assert.deepEqual(local.gradient, structuredClone(gradient));
        assert.deepEqual(local.presets, structuredClone(presets));
        assert.deepEqual(writes[noteFirst ? 0 : 1].meta.keys, ['settings']);
        for (const index of [0, 1]) {
          listenA(writes[index], index ? writes[0].settings : before);
          deliver(index);
        }
        for (const send of [...timers, ...second.timers].filter(Boolean)) await send();
        assert.equal(cloud.length, Number(sync));
        if (sync) {
          assert.ok(local.settings.cloudWriteId);
          assert.equal(local.cloudAck, local.settings.cloudWriteId);
          assert.equal(cloud[0].settings.storageUpdatedAt, local.settings.storageUpdatedAt);
          assert.equal(cloud[0].settings.ui.compactFeedEnabled, true);
          assert.deepEqual(cloud[0].settings.ui.userNotes, expected);
          assert.deepEqual(cloud[0].gradient, local.gradient);
          assert.deepEqual(cloud[0].presets, local.presets);
        } else assert.equal(local.cloudAck, undefined);
        const { ctx: reloaded } = backupImportContext();
        reloaded.chrome.storage.local = a.chrome.storage.local;
        reloaded.settings = core.normalizeSettings(local.settings);
        reloaded.settingsStorageUpdatedAt = local.settings.storageUpdatedAt;
        reloaded.gradient = core.normalizeGradient(local.gradient);
        reloaded.presets = core.normalizePresetsArray(local.presets);
        installCloudRestore(reloaded, cloud[0]);
        assert.equal(await reloaded.restoreStartupSettings(local, false), false);
        for (const tab of [a, b, reloaded]) {
          assert.equal(tab.settings.ui.compactFeedEnabled, true);
          assert.equal(tab.settings.ui.cloudSyncEnabled, sync);
          assert.equal(tab.settings.forumTheme, 'custom');
          assert.equal(tab.settings.customTheme.bg, '#345678');
          assert.deepEqual(structuredClone(tab.settings.ui.userNotes), expected);
          assert.deepEqual(structuredClone(tab.gradient), local.gradient);
          assert.deepEqual(structuredClone(tab.presets), local.presets);
          assert.equal(tab.settingsStorageUpdatedAt, local.settings.storageUpdatedAt);
        }
      });
    }
  }
});

test('Сразу после заметки другая правка в той же вкладке сохраняет свежее оформление и согласия (#174)', async () => {
  const { ctx: a, b, local, choose, toggle, cloud, timers, second } = consentTabs();
  a.settings.ui.compactFeedEnabled = true;
  a.gradient = core.normalizeGradient({ enabled: true, color: '#123456' });
  a.presets = core.normalizePresetsArray([{ name: 'Свежая' }]);
  assert.equal(await writeAppearanceSnapshot(a), true);
  await toggle(false);
  await choose(false);
  const before = structuredClone(local);
  await b.saveUserNote('bob', 'Первая');
  assert.equal(b.settings.ui.sevenTvEnabled, false);
  assert.equal(b.settings.ui.cloudSyncEnabled, false);
  assert.equal(b.settings.ui.compactFeedEnabled, true);
  assert.deepEqual(local.settings.ui, { ...before.settings.ui, userNotes: { bob: 'Первая' } });
  b.settings.ui.cardRadius = 19;
  assert.equal(await b.saveStorage(), true);
  assert.equal(local.settings.ui.cardRadius, 19);
  assert.equal(local.settings.ui.compactFeedEnabled, true);
  assert.equal(local.settings.ui.userNotes.bob, 'Первая');
  assert.deepEqual(local.gradient, before.gradient);
  assert.deepEqual(local.presets, before.presets);
  for (const send of [...timers, ...second.timers].filter(Boolean)) await send();
  assert.equal(cloud.length, 0);
});

function delayPanelConfirmation(tab, area, fail = false) {
  const gate = Promise.withResolvers();
  let disconnect;
  const connect = tab.chrome.runtime.connect;
  tab.chrome.runtime.connect = options => ({
    ...sevenTvWritePort(options),
    onDisconnect: { addListener(fn) { disconnect = fn; } }
  });
  const save = area.set;
  area.set = async values => {
    if (!fail) await save(values);
    await gate.promise;
    if (fail) throw Error('Write failed');
  };
  return {
    drop() {
      disconnect();
      tab.chrome.runtime.connect = connect;
      area.set = save;
    },
    finish: gate.resolve
  };
}

test('Поздний ответ панели после потери порта не возвращает отозванный 7TV (#174, #178)', async t => {
  for (const mode of ['правка', 'заметка', 'отказ', 'нет события', 'новая тема']) await t.test(mode, async () => {
    const { ctx: a, b, area, choose, deliver, local, ui } = consentTabs();
    const fail = mode === 'отказ';
    const delay = delayPanelConfirmation(b, area, fail);
    if (mode !== 'заметка') b.settings.ui.compactFeedEnabled = true;
    const pending = mode === 'заметка' ? b.saveUserNote('bob', 'Первая') : b.saveStorage();
    await flush();
    delay.drop();
    await choose(false);
    if (mode !== 'нет события') deliver(fail ? 0 : 1);
    if (mode === 'новая тема') {
      a.settings.ui.cardRadius = 21;
      assert.ok(await a.saveStorage());
      deliver(2);
    }
    delay.finish();
    await pending;
    await flush();
    assert.equal(b.settings.ui.sevenTvEnabled, false);
    assert.deepEqual([ui.starts, ui.stops], [1, 1]);
    assert.equal(b.settings.ui.compactFeedEnabled, !fail && mode !== 'заметка');
    assert.equal(b.settingsStorageUpdatedAt, local.settings.storageUpdatedAt);
    if (mode === 'заметка') assert.equal(b.settings.ui.userNotes.bob, 'Первая');
    if (mode === 'новая тема') assert.equal(b.settings.ui.cardRadius, 21);
  });
});

test('Из двух облачных копий во время ожидания очереди применяется последняя (#174)', async () => {
  const { ctx, local, writes } = backupImportContext();
  local.settings.ui.cloudSyncEnabled = true;
  ctx.settings = core.normalizeSettings(local.settings);
  const incoming = { settings: { storageUpdatedAt: 200, ui: { cloudSyncEnabled: true, cardRadius: 19 } } };
  installCloudRestore(ctx, incoming);
  const waiting = [];
  ctx.chrome.runtime.connect = options => ({
    ...sevenTvWritePort(options), onMessage: { addListener(fn) { waiting.push(fn); } }
  });
  const first = ctx.restoreCloudSettings(false);
  await flush();
  assert.equal(waiting.length, 1);
  incoming.settings.storageUpdatedAt = 456;
  incoming.settings.ui.cardRadius = 21;
  const second = ctx.restoreCloudSettings(false);
  await flush();
  // Фоновый процесс последовательно выдаёт доступ двум записям.
  waiting.shift()(true);
  assert.equal(await first, true);
  await flush();
  waiting.shift()(true);
  assert.equal(await second, true);
  assert.deepEqual(writes.map(item => item.settings.storageUpdatedAt), [200, 456]);
  assert.equal(local.settings.storageUpdatedAt, 456);
  assert.equal(local.settings.ui.cardRadius, 21);
  assert.equal(ctx.settings.ui.cardRadius, 21);
});

test('После отказа восстановления можно получить новую копию без потери локальной правки (#174)', async () => {
  const { ctx, area, local, writes } = backupImportContext();
  local.settings.ui.cloudSyncEnabled = true;
  ctx.settings = core.normalizeSettings(local.settings);
  const incoming = { settings: { storageUpdatedAt: 200, ui: { cloudSyncEnabled: true, cardRadius: 19 } } };
  installCloudRestore(ctx, incoming);
  area.beforeWrite = async () => { throw Error('QUOTA_BYTES'); };
  ctx.document = { querySelector: () => null };
  assert.equal(await ctx.restoreCloudSettings(false), false);
  area.beforeWrite = null;
  incoming.settings.storageUpdatedAt = 456;
  assert.equal(await ctx.restoreCloudSettings(false), true);
  local.settings.cloudWriteId = 'local:pending';
  local.settings.ui.cardRadius = 21;
  incoming.settings.storageUpdatedAt = 789;
  assert.equal(await ctx.restoreCloudSettings(false), false);
  assert.equal(local.settings.ui.cardRadius, 21);
  assert.equal(writes.length, 2);
});

test('Уведомление о предыдущей копии не мешает применить новую в текущей вкладке (#174)', async () => {
  const { ctx: a, b, deliver, local } = consentTabs();
  const version = (storageUpdatedAt, cardRadius) => ({
    settings: { storageUpdatedAt, ui: { cloudSyncEnabled: true, cardRadius } }
  });
  installCloudRestore(a, version(200, 21));
  assert.ok(await a.restoreCloudSettings(false));
  installCloudRestore(b, version(456, 19));
  const grant = delaySettingsLock(b);
  const restoring = b.restoreCloudSettings(false);
  await flush();
  deliver(0);
  assert.equal(b.settings.ui.cardRadius, 21);
  grant();
  assert.equal(await restoring, true);
  deliver(1);
  await flush();
  assert.equal(local.settings.ui.cardRadius, 19);
  assert.equal(b.settings.ui.cardRadius, 19);
  assert.equal(b.settingsStorageUpdatedAt, 456);
});

test('Ожидание облачной копии не задерживает отзыв 7TV из другой вкладки (#174, #178)', async t => {
  for (const mode of ['отказ записи', 'обрыв очереди', 'успех', 'локальная правка']) await t.test(mode, async () => {
    const { b, area, choose, deliver, ui, local } = consentTabs();
    installCloudRestore(b, { settings: { storageUpdatedAt: 456, ui: { cloudSyncEnabled: true, cardRadius: 19 } } });
    const release = delaySettingsLock(b);
    const restoring = b.restoreCloudSettings(false);
    await flush();
    assert.ok(await choose(false));
    deliver(0);
    assert.equal(ui.stops, 1, 'отзыв действует до получения блокировки');
    if (mode === 'отказ записи') area.beforeWrite = async () => { throw Error('QUOTA_BYTES'); };
    if (mode === 'локальная правка') {
      await area.set({ settings: { ...local.settings, storageUpdatedAt: 200, ui: { ...local.settings.ui, cardRadius: 21 } } });
      deliver(1);
    }
    release(mode !== 'обрыв очереди');
    assert.equal(await restoring, mode === 'успех');
    await flush();
    assert.equal(b.settingsStorageUpdatedAt, local.settings.storageUpdatedAt);
    assert.equal(b.settings.ui.sevenTvEnabled, false);
    assert.equal(ui.starts, 1);
    if (mode === 'локальная правка') assert.equal(b.settings.ui.cardRadius, 21);
    if (mode === 'успех') assert.equal(b.settings.ui.cardRadius, 19);
  });
});

test('После потери порта облако, импорт и тумблеры не переносят старое согласие в панель (#174, #178)', async t => {
  for (const mode of ['облако', 'импорт', 'синхронизация', 'включение без события', 'отказ чтения']) await t.test(mode, async () => {
    const { ctx: a, b, area, choose, deliver, local, ui, second, writes } = consentTabs();
    if (mode === 'включение без события') {
      await choose(false);
      deliver(0);
    }
    const starts = ui.starts;
    const delay = delayPanelConfirmation(b, area);
    const input = { checked: true };
    let pending;
    if (mode === 'облако') {
      installCloudRestore(b);
      b.chrome.storage.sync.get = async () => ({ settings: { storageUpdatedAt: 456, ui: { cloudSyncEnabled: true, cardRadius: 19 } } });
      pending = b.restoreCloudSettings(false);
    } else if (mode === 'импорт') {
      second.file.settings.ui.sevenTvEnabled = true;
      second.file.sevenTvFavorites = [];
      pending = second.restore();
    } else if (mode === 'синхронизация') {
      pending = b.saveCloudSyncChoice(input);
    } else if (mode === 'отказ чтения') {
      pending = b.saveStorage();
    } else pending = b.saveSevenTvChoice(input);
    await flush();
    assert.equal(writes.at(-1)?.settings.ui.sevenTvEnabled, true);
    delay.drop();
    await choose(false);
    if (mode === 'синхронизация') await a.saveCloudSyncChoice({ checked: false });
    if (mode === 'отказ чтения') area.get = async () => { throw Error('Read failed'); };
    delay.finish();
    await pending;
    await flush();
    assert.equal(b.settings.ui.sevenTvEnabled, false);
    assert.equal(ui.starts, starts);
    assert.notEqual(local.settings.ui.sevenTvEnabled, true);
    if (mode === 'синхронизация') assert.equal(input.checked, false);
    if (mode === 'облако') assert.equal(b.settings.ui.cardRadius, 19);
    if (mode === 'импорт') assert.equal(b.composerTemplates[0].body, 'После');
  });
});

test('Заметка отправляется после разрыва порта при отказе более новой правки (#176)', async () => {
  const { b, area, cloud, second, local } = consentTabs();
  const delay = delayPanelConfirmation(b, area);
  const note = b.saveUserNote('bob', 'Первая');
  await flush();
  delay.drop();
  const release = delaySettingsLock(b);
  b.settings.ui.compactFeedEnabled = true;
  const edit = b.saveStorage();
  delay.finish();
  await note;
  release(false);
  assert.equal(await edit, false);
  assert.equal(local.settings.ui.userNotes.bob, 'Первая');
  for (const send of second.timers.filter(Boolean)) await send();
  assert.equal(cloud.length, 1);
  assert.equal(cloud[0].settings.ui.userNotes.bob, 'Первая');
  assert.equal(cloud[0].settings.ui.compactFeedEnabled, false);
});

test('После разрыва порта позднее подтверждение тумблера 7TV не включает отозванное согласие (#178)', async () => {
  const { b, ui, area, choose, deliver, local } = consentTabs();
  await choose(false);
  deliver(0);
  const starts = ui.starts;
  const gate = Promise.withResolvers();
  let disconnect;
  b.chrome.runtime.connect = options => ({
    ...sevenTvWritePort(options),
    onDisconnect: { addListener(fn) { disconnect = fn; } }
  });
  const save = area.set;
  area.set = async values => {
    await save(values);
    await gate.promise;
  };
  const input = { checked: true };
  const enabling = b.saveSevenTvChoice(input);
  await flush();
  assert.equal(local.settings.ui.sevenTvEnabled, true);
  disconnect();
  area.set = save;
  await choose(false);
  deliver(1);
  deliver(2);
  gate.resolve();
  await enabling;
  await flush();
  assert.equal(ui.starts, starts);
  assert.equal(input.checked, false);
  assert.equal(b.settings.ui.sevenTvEnabled, false);
  assert.equal(local.settings.ui.sevenTvEnabled, undefined);
});

test('Отзыв 7TV между заметкой и правкой не блокирует последующие события соседней вкладки (#173, #174)', async () => {
  const { ctx: a, b, local, writes, deliver } = consentTabs();
  const grants = [];
  b.chrome.runtime.connect = options => ({
    ...sevenTvWritePort(options),
    onMessage: { addListener(fn) { grants.push(fn); } }
  });
  const note = b.saveUserNote('bob', 'Сохранена');
  const choice = b.saveSevenTvChoice({ checked: false });
  b.settings.ui.cardRadius = 19;
  const edit = b.saveStorage();
  for (const saving of [note, choice, edit]) {
    grants.shift()(true);
    await saving;
  }
  assert.equal(b.pendingLocalSettingsWrite, null);
  assert.equal(local.settings.ui.cardRadius, 19);
  assert.equal(local.settings.ui.userNotes.bob, 'Сохранена');
  a.settings.ui.compactFeedEnabled = true;
  assert.ok(await a.saveStorage());
  deliver(writes.length - 1);
  assert.equal(b.settings.ui.compactFeedEnabled, true);
  assert.equal(b.settings.ui.sevenTvEnabled, false);
  assert.equal(b.pendingPanelBase, null);
});

test('Отключение облака в очереди заметки сохраняет оформление из соседней вкладки (#174)', async () => {
  const { ctx: a, b, local, timers, second, cloud } = consentTabs();
  a.gradient = core.normalizeGradient({ enabled: true, color: '#123456' });
  a.presets = core.normalizePresetsArray([{ name: 'Свежая' }]);
  assert.ok(await writeAppearanceSnapshot(a));
  const note = b.saveUserNote('bob', 'Первая');
  const release = delaySettingsLock(b);
  const choice = b.saveCloudSyncChoice({ checked: false });
  await note;
  release();
  await choice;
  b.settings.ui.cardRadius = 19;
  assert.ok(await b.saveStorage());
  assert.equal(local.settings.ui.cloudSyncEnabled, false);
  assert.equal(local.settings.ui.userNotes.bob, 'Первая');
  assert.equal(local.gradient.color, '#123456');
  assert.equal(local.presets[0].name, 'Свежая');
  for (const send of [...timers, ...second.timers].filter(Boolean)) await send();
  assert.equal(cloud.length, 0);
});

test('После разрыва очереди вторая правка не остаётся в панели и не отправляется повторно (#176)', async () => {
  const { b, local, area, cloud, second } = consentTabs();
  const gate = Promise.withResolvers();
  area.beforeWrite = () => gate.promise;
  const note = b.saveUserNote('bob', 'Первая');
  await flush();
  const release = delaySettingsLock(b);
  b.settings.ui.compactFeedEnabled = true;
  const edit = b.saveStorage();
  gate.resolve();
  await note;
  release(false);
  assert.equal(await edit, false);
  assert.equal(b.settings.ui.compactFeedEnabled, false);
  assert.equal(b.settingsStorageUpdatedAt, local.settings.storageUpdatedAt);
  for (const send of second.timers.filter(Boolean)) await send();
  assert.equal(cloud.length, 1);
  assert.equal(cloud[0].settings.ui.compactFeedEnabled, false);
  assert.equal(cloud[0].settings.ui.userNotes.bob, 'Первая');
  b.settings.ui.cardRadius = 19;
  assert.equal(await b.saveStorage(), true);
  assert.equal(local.settings.ui.compactFeedEnabled, false);
});

test('При разрыве очереди и отказе повторного чтения остаётся только подтверждённая правка (#176)', async () => {
  const { b, local, area, cloud, second, choose, deliver } = consentTabs();
  const first = b.saveUserNote('bob', 'Первая');
  const release = delaySettingsLock(b);
  b.settings.ui.compactFeedEnabled = true;
  b.gradient = core.normalizeGradient({ enabled: true, angle: 91 });
  const edit = b.saveStorage();
  await first;
  await choose(false);
  deliver(1);
  const read = area.get;
  area.get = async () => { throw new Error('Storage unavailable'); };
  release(false);
  assert.equal(await edit, false);
  area.get = read;
  assert.equal(b.settings.ui.userNotes.bob, 'Первая');
  assert.equal(b.settings.ui.sevenTvEnabled, false);
  assert.equal(b.settings.ui.compactFeedEnabled, false);
  assert.equal(b.gradient.enabled, false);
  assert.equal(b.settingsStorageUpdatedAt, local.settings.storageUpdatedAt);
  await second.timers.at(-1)();
  assert.equal(cloud[0].settings.ui.userNotes.bob, 'Первая');
  b.settings.ui.cardRadius = 19;
  assert.ok(await b.saveStorage());
  await second.timers.at(-1)();
  for (const state of [local, cloud[1]]) {
    assert.equal(state.settings.ui.userNotes.bob, 'Первая');
    assert.equal(state.settings.ui.cardRadius, 19);
    assert.equal(state.settings.ui.compactFeedEnabled, false);
    assert.equal(state.gradient.enabled, false);
  }
});

test('Отказ повторного чтения сохраняет записанный градиент и отзыв облака из другой вкладки (#176)', async () => {
  const { b, local, area, cloud, second, toggle, deliver } = consentTabs();
  b.gradient = core.normalizeGradient({ enabled: true, angle: 91 });
  const first = b.saveStorage();
  const release = delaySettingsLock(b);
  b.gradient.angle = 155;
  const edit = b.saveStorage();
  assert.ok(await first);
  await toggle(false);
  deliver(1);
  const read = area.get;
  area.get = async () => { throw new Error('Storage unavailable'); };
  release(false);
  assert.equal(await edit, false);
  area.get = read;
  assert.equal(b.settings.ui.cloudSyncEnabled, false);
  assert.equal(b.gradient.angle, 91);
  await second.timers.at(-1)();
  b.settings.ui.cardRadius = 19;
  assert.ok(await b.saveStorage());
  assert.equal(local.gradient.angle, 91);
  assert.equal(local.settings.ui.cloudSyncEnabled, false);
  assert.equal(cloud.length, 0);
});

test('Отказ повторного чтения не откатывает начатую позже правку (#176)', async () => {
  const { b, area, local } = consentTabs();
  const release = delaySettingsLock(b);
  b.settings.ui.compactFeedEnabled = true;
  const edit = b.saveStorage();
  const gate = Promise.withResolvers();
  const read = area.get;
  area.get = () => gate.promise;
  release(false);
  await flush();
  area.get = read;
  b.settings.ui.cardRadius = 19;
  assert.ok(await b.saveStorage());
  gate.reject(new Error('Storage unavailable'));
  assert.equal(await edit, false);
  for (const state of [b, local]) {
    assert.equal(state.settings.ui.cardRadius, 19);
    assert.equal(state.settings.ui.compactFeedEnabled, false);
  }
});

test('Отзыв 7TV во время восстановления после разрыва очереди не теряется из-за позднего чтения (#173, #176)', async () => {
  const { b, area, choose, deliver, ui } = consentTabs();
  const note = b.saveUserNote('bob', 'Первая');
  const release = delaySettingsLock(b);
  b.settings.ui.compactFeedEnabled = true;
  const edit = b.saveStorage();
  await note;
  const gate = Promise.withResolvers();
  const read = area.get;
  area.get = async keys => {
    const snapshot = await read(keys);
    await gate.promise;
    return snapshot;
  };
  release(false);
  await flush();
  area.get = read;
  await choose(false);
  deliver(1);
  gate.resolve();
  assert.equal(await edit, false);
  assert.deepEqual(ui, { starts: 1, stops: 1, seven: false, cloud: true });
  assert.equal(b.settings.ui.compactFeedEnabled, false);
  assert.equal(b.settings.ui.userNotes.bob, 'Первая');
});

test('Правка во время сохранения заметки учитывает оформление из другой вкладки (#174, #176)', async t => {
  for (const fail of [false, true]) {
    await t.test(fail ? 'отказ правки' : 'успех обеих записей', async () => {
      const { ctx: a, b, local, area, cloud, timers, second, writes, deliver } = consentTabs();
      a.settings.ui.compactFeedEnabled = true;
      a.settings.customTheme.bg = '#345678';
      a.gradient = core.normalizeGradient({ enabled: true, color: '#123456' });
      a.presets = core.normalizePresetsArray([{ name: 'Свежая' }]);
      assert.equal(await writeAppearanceSnapshot(a), true);
      const before = structuredClone(local);
      const gate = Promise.withResolvers();
      area.beforeWrite = () => gate.promise;
      const note = b.saveUserNote('bob', 'Первая');
      await flush();
      const release = delaySettingsLock(b);
      b.settings.ui.cardRadius = 19;
      const edit = b.saveStorage();
      gate.resolve();
      await note;
      assert.equal(b.settings.ui.cardRadius, 19);
      area.beforeWrite = fail ? () => { throw new Error('disk full'); } : null;
      release();
      assert.equal(await edit, !fail);
      area.beforeWrite = null;
      for (let i = 0; i < (fail ? 2 : 3); i++) deliver(i);
      for (const send of [...timers, ...second.timers].filter(Boolean)) await send();
      assert.equal(cloud.length, 1);
      assert.equal(writes.filter(write => write.cloudAck).length, 1);
      assert.equal(local.settings.cloudWriteId, local.cloudAck);
      for (const state of [local, cloud[0], b]) {
        assert.equal(state.settings.ui.compactFeedEnabled, true);
        assert.equal(state.settings.ui.cardRadius, fail ? before.settings.ui.cardRadius : 19);
        assert.equal(state.settings.customTheme.bg, '#345678');
        assert.equal(state.settings.ui.userNotes.bob, 'Первая');
        assert.deepEqual(structuredClone(state.gradient), before.gradient);
        assert.deepEqual(structuredClone(state.presets), before.presets);
      }
      b.settings.ui.cardBlur = 4;
      assert.equal(await b.saveStorage(), true);
      assert.equal(local.settings.ui.compactFeedEnabled, true);
      assert.deepEqual(local.gradient, before.gradient);
      assert.deepEqual(local.presets, before.presets);
    });
  }
});

test('Событие между двумя правками в очереди заметки не отменяет первую правку (#174)', async () => {
  const { ctx: a, b, local, deliver } = consentTabs();
  a.settings.ui.compactFeedEnabled = true;
  a.settings.ui.cardRadius = 9;
  a.gradient = core.normalizeGradient({ enabled: true, color: '#123456', angle: 90 });
  assert.ok(await a.saveStorage());
  const note = b.saveUserNote('bob', 'Первая');
  const releaseRadius = delaySettingsLock(b);
  b.settings.ui.cardRadius = 19;
  b.gradient.angle = 99;
  const radius = b.saveStorage();
  await note;
  deliver(0);
  const releaseBlur = delaySettingsLock(b);
  b.settings.ui.cardBlur = 4;
  const blur = b.saveStorage();
  releaseRadius();
  assert.ok(await radius);
  releaseBlur();
  assert.ok(await blur);
  for (const state of [local, b]) {
    assert.equal(state.settings.ui.userNotes.bob, 'Первая');
    assert.equal(state.settings.ui.cardRadius, 19);
    assert.equal(state.settings.ui.cardBlur, 4);
    assert.equal(state.settings.ui.compactFeedEnabled, true);
    assert.deepEqual(structuredClone(state.gradient), { ...a.gradient, angle: 99 });
  }
});

test('После заметки старое событие не возвращает изменённый градиент и удалённый пресет (#174)', async () => {
  const { ctx: a, b, local, deliver } = consentTabs();
  a.gradient = core.normalizeGradient({ enabled: true, color: '#123456' });
  a.presets = core.normalizePresetsArray([{ name: 'Свежая' }]);
  assert.equal(await writeAppearanceSnapshot(a), true);
  await b.saveUserNote('bob', 'Первая');
  assert.equal(b.gradient.enabled, true);
  assert.equal(b.presets.length, 1);
  b.gradient.enabled = false;
  b.presets = [];
  assert.equal(await writeAppearanceSnapshot(b), true);
  for (const i of [0, 1, 2]) deliver(i);
  assert.equal(b.gradient.enabled, false);
  assert.equal(b.presets.length, 0);
  b.settings.ui.cardRadius = 19;
  assert.equal(await b.saveStorage(), true);
  assert.equal(local.gradient.enabled, false);
  assert.deepEqual(local.presets, []);
  const listener = listenForLocalWrites(b);
  listener({ gradient: { enabled: true }, presets: [{ name: 'Отдельная запись' }] });
  assert.equal(b.gradient.enabled, true);
  assert.equal(b.presets[0].name, 'Отдельная запись');
});

test('Во время следующей правки старое событие не отменяет ввод, отзыв 7TV с той же меткой действует сразу (#173, #174)', async () => {
  const { ctx: a, b, local, deliver, choose, ui, writes } = consentTabs();
  a.settings.ui.cardRadius = 7;
  assert.ok(await a.saveStorage());
  await b.saveUserNote('bob', 'Первая');
  await choose(false);
  assert.equal(writes[2].settings.storageUpdatedAt, writes[1].settings.storageUpdatedAt);
  const release = delaySettingsLock(b);
  b.settings.ui.cardRadius = 19;
  const editing = b.saveStorage();
  for (const i of [0, 1, 2]) deliver(i);
  assert.equal(ui.seven, false);
  assert.equal(b.settings.ui.cardRadius, 19);
  release();
  assert.ok(await editing);
  deliver(3);
  b.settings.ui.cardBlur = 4;
  assert.ok(await b.saveStorage());
  assert.equal(local.settings.ui.cardRadius, 19);
  assert.equal(local.settings.ui.sevenTvEnabled, false);
  assert.equal(local.settings.ui.userNotes.bob, 'Первая');
});

test('Применение темы до onChanged сохраняет свежие шаблоны и настройки другой вкладки без очереди заметки (#174)', async () => {
  const { ctx: a, b, local, deliver, writes } = consentTabs();
  const source = read('content/theme-panel/color-and-preset-controls.ts');
  vm.runInContext(source.slice(source.indexOf('function applyPreset(')), b);
  b.presets = core.normalizePresetsArray([{ name: 'Исходная', theme: { bg: '#123456' } }]);
  a.presets = core.normalizePresetsArray([{ name: 'Новая' }]);
  a.settings.ui.compactFeedEnabled = true;
  assert.ok(await writeAppearanceSnapshot(a));
  b.applyPreset(b.presets[0]);
  assert.ok(await b.pendingLocalSettingsWrite);
  assert.ok(!Object.hasOwn(writes[1], 'presets'));
  deliver(0);
  deliver(1);
  assert.equal(b.presets[0].name, 'Новая');
  assert.equal(b.selectedPreset, -1);
  b.settings.ui.cardBlur = 4;
  assert.ok(await b.saveStorage());
  assert.equal(local.settings.customTheme.bg, '#123456');
  assert.equal(local.settings.ui.compactFeedEnabled, true);
  assert.equal(local.presets[0].name, 'Новая');
});

test('Запоздалый файл не затирает новый фон из другой вкладки до onChanged (#174)', async () => {
  const { ctx: a, b, local, writes } = consentTabs();
  let reader;
  b.FileReader = class { readAsDataURL() { reader = this; } };
  run(b, 'content/theme-panel/background-palette-extraction', 'content/theme-panel/background-image-controls');
  b.applyImageBlobAsBackground({ type: 'image/gif' });
  const url = 'https://forum.exbo.net/newer.png';
  a.settings.ui.bgImageUrl = url;
  a.settings.ui.bgImageEnabled = true;
  assert.ok(await a.saveStorage());
  reader.result = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBA==';
  reader.onload();
  await flush();
  assert.equal(local.settings.ui.bgImageUrl, url);
  assert.equal(b.settings.ui.bgImageUrl, url);
  assert.equal(writes.length, 1);
});

test('Автопалитра при чтении файла учитывает ручную правку до начала анализа пикселей (#174)', async t => {
  for (const mode of ['цвет', 'градиент в соседней вкладке', 'радиус']) await t.test(mode, async () => {
    const { ctx: a, b, local, writes } = consentTabs();
    for (const tab of [a, b, local]) tab.settings.ui.bgAutoPaletteEnabled = true;
    for (const tab of [a, b]) tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
    let reader;
    b.FileReader = class { readAsDataURL() { reader = this; } };
    run(b, 'content/theme-panel/background-palette-extraction', 'content/theme-panel/background-image-controls');
    b.samplePixelsFromImageSource = async () => ({ pixels: [80, 60, 140, 255, 195, 120, 25, 255] });
    b.applyImageBlobAsBackground({ type: 'image/gif' });
    if (mode === 'цвет') {
      b.settings.forumTheme = 'custom';
      b.settings.customTheme.bg = '#314159';
      assert.ok(await b.saveStorage());
    } else {
      if (mode === 'радиус') a.settings.ui.cardRadius = 21;
      else a.gradient = core.normalizeGradient({ enabled: true, angle: 113 });
      assert.ok(await a.saveStorage());
    }
    reader.result = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBA==';
    reader.onload();
    await flush();
    await flush();
    assert.equal(local.settings.ui.bgImageUrl, reader.result);
    if (mode === 'цвет') assert.equal(local.settings.customTheme.bg, '#314159');
    else if (mode === 'радиус') {
      assert.equal(local.settings.ui.cardRadius, 21);
      assert.equal(local.settings.forumTheme, 'custom');
    } else assert.equal(local.gradient.angle, 113);
    assert.equal(writes.length, mode === 'радиус' ? 3 : 2);
  });
});

test('Запоздалый подбор палитры сохраняет свежий фон и ручные цвета (#174)', async t => {
  for (const mode of ['ручной цвет', 'новый фон до события', 'градиент до события', 'очистка', 'другая настройка']) await t.test(mode, async () => {
    const { ctx: a, b, local, writes } = consentTabs();
    const url = 'https://forum.exbo.net/old.png';
    for (const item of [a, b, local]) Object.assign(item.settings.ui, {
      bgImageUrl: url, bgImageEnabled: true, bgAutoPaletteEnabled: true
    });
    for (const tab of [a, b]) tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
    const gate = Promise.withResolvers();
    run(b, 'content/theme-panel/background-palette-extraction');
    b.samplePixelsViaBackground = () => gate.promise;
    let requests = 0;
    b.window.fetch = async () => { requests++; return { ok: false }; };
    b.samplePixelsFromImageSource = async () => { requests++; return null; };
    b.requestExternalImageAccess = () => { requests++; };
    b.extractPaletteFromImageUrl(url, mode === 'очистка');
    const changed = mode === 'ручной цвет' || mode === 'очистка' ? b : a;
    if (mode === 'ручной цвет') {
      changed.settings.forumTheme = 'custom';
      changed.settings.customTheme.bg = '#341234';
    } else if (mode === 'новый фон до события') {
      changed.settings.ui.bgImageUrl = 'https://forum.exbo.net/new.png';
    } else if (mode === 'градиент до события') {
      changed.gradient = core.normalizeGradient({ enabled: true, angle: 113 });
    } else if (mode === 'очистка') {
      changed.settings.ui.bgImageUrl = '';
    } else changed.settings.ui.cardRadius = 21;
    assert.ok(await changed.saveStorage());
    const expected = structuredClone(local);
    gate.resolve(mode === 'очистка' ? null : { pixels: [80, 60, 140, 255, 195, 120, 25, 255] });
    await flush();
    await flush();
    assert.equal(requests, 0);
    if (mode === 'другая настройка') {
      assert.equal(local.settings.ui.cardRadius, 21);
      assert.equal(local.settings.forumTheme, 'custom');
      assert.equal(writes.length, 2);
    } else {
      assert.equal(writes.length, 1);
      assert.deepEqual(local, expected);
      assert.equal(b.previousAutoPalette, null);
    }
  });
});

function paletteUndoTabs() {
  const tabs = consentTabs();
  const { ctx: a, b, local } = tabs;
  const url = 'https://forum.exbo.net/palette.png';
  for (const item of [a, b, local]) Object.assign(item.settings.ui, {
    bgImageUrl: url, bgImageEnabled: true, bgAutoPaletteEnabled: true
  });
  for (const tab of [a, b]) tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
  const undo = Object.assign(new EventTarget(), { hidden: true });
  b.panel.querySelector = s => s === '[data-bg-undo-palette]' ? undo : null;
  run(b, 'content/theme-panel/background-palette-extraction');
  b.samplePixelsViaBackground = async () => ({ pixels: [80, 60, 140, 255, 195, 120, 25, 255] });
  const original = b.backgroundPaletteSignature(b.settings, b.gradient);
  const click = () => undo.dispatchEvent(new Event('click'));
  return { ...tabs, url, undo, original, click };
}

test('Отмена автопалитры ждёт записи, сохраняет ручные цвета и допускает повтор после отказа (#174)', async t => {
  for (const mode of ['до подтверждения', 'новый цвет', 'после onChanged', 'новый градиент', 'отказ записи', 'другая настройка']) await t.test(mode, async () => {
    const { ctx: a, b, local, area, second, writes, deliver, url, undo, original, click } = paletteUndoTabs();
    const grant = delaySettingsLock(b);
    b.extractPaletteFromImageUrl(url, false);
    await flush();
    const first = b.pendingLocalSettingsWrite;
    if (mode === 'до подтверждения') {
      a.settings.customTheme.bg = '#341234';
      assert.ok(await a.saveStorage());
      assert.ok(undo.hidden || undo.disabled);
      click();
      assert.equal(b.pendingLocalSettingsWrite, first);
      grant();
      assert.equal(await first, false);
      assert.equal(local.settings.customTheme.bg, '#341234');
      assert.equal(undo.hidden, true);
      return;
    }
    grant();
    assert.ok(await first);
    await flush();
    assert.equal(undo.hidden, false);
    const applied = b.backgroundPaletteSignature(b.settings, b.gradient);
    assert.notEqual(applied, original);
    if (mode === 'отказ записи') {
      area.beforeWrite = async () => { throw Error('QUOTA_BYTES'); };
      click();
      assert.equal(await b.pendingLocalSettingsWrite, false);
      await flush();
      assert.equal(b.backgroundPaletteSignature(b.settings, b.gradient), applied);
      assert.equal(undo.hidden || !!undo.disabled, false);
      assert.match(second.status.at(-1), /Не удалось/);
      area.beforeWrite = null;
    } else {
      if (mode === 'новый цвет' || mode === 'после onChanged') a.settings.customTheme.bg = '#341234';
      else if (mode === 'новый градиент') a.gradient = core.normalizeGradient({ enabled: true, angle: 113 });
      else a.settings.ui.cardRadius = 21;
      assert.ok(await a.saveStorage());
      if (mode === 'после onChanged') deliver(1);
    }
    const before = structuredClone(local);
    const conflict = mode === 'новый цвет' || mode === 'новый градиент' || mode === 'после onChanged';
    const count = writes.length;
    click();
    const pending = b.pendingLocalSettingsWrite;
    click();
    if (mode === 'после onChanged') assert.equal(pending, null);
    else assert.equal(await pending, !conflict);
    await flush();
    assert.equal(writes.length, count + Number(!conflict));
    assert.equal(undo.hidden, true);
    if (conflict) {
      assert.deepEqual(local, before);
      assert.doesNotMatch(second.status.at(-1), /Прежние цвета восстановлены/);
    } else {
      assert.equal(b.backgroundPaletteSignature(local.settings, local.gradient), original);
      assert.equal(local.settings.ui.cardRadius, before.settings.ui.cardRadius);
      assert.equal(second.status.at(-1), 'Прежние цвета восстановлены');
    }
  });
});

test('После отказа отмены автопалитры учитывается последняя правка в очереди панели (#174)', async t => {
  for (const mode of ['радиус', 'два изменения', 'ручной цвет', 'отказ цвета']) await t.test(mode, async () => {
    const { b, local, area, url, undo, original, click } = paletteUndoTabs();
    b.extractPaletteFromImageUrl(url, false);
    await flush();
    const applied = b.backgroundPaletteSignature(b.settings, b.gradient);
    const range = Object.assign(new EventTarget(), { dataset: { uiRange: 'cardRadius' }, value: 19 });
    b.panel.querySelectorAll = s => s === '[data-ui-range]' ? [range] : [];
    run(b, 'content/theme-panel/panel-ui-settings-controls');
    const fail = async () => { throw Error('QUOTA_BYTES'); };
    area.beforeWrite = fail;
    click();
    const failedUndo = b.pendingLocalSettingsWrite;
    const grant = delaySettingsLock(b);
    range.dispatchEvent(new Event('input'));
    const radius = b.pendingLocalSettingsWrite;
    assert.equal(await failedUndo, false);
    await flush();
    area.beforeWrite = null;
    grant();
    if (mode !== 'радиус') {
      // Ещё одна правка поступила после отказа, пока радиус не записан.
      const release = delaySettingsLock(b);
      if (mode === 'два изменения') {
        range.value = 21;
        range.dispatchEvent(new Event('input'));
      } else {
        bindColorUndo(b);
        b.updateColor('accent', '#123456');
      }
      const last = b.pendingLocalSettingsWrite;
      assert.ok(await radius);
      await flush();
      if (mode === 'отказ цвета') area.beforeWrite = fail;
      release();
      assert.equal(await last, mode !== 'отказ цвета');
      area.beforeWrite = null;
    } else assert.ok(await radius);
    await flush();
    const expectedRadius = mode === 'два изменения' ? 21 : 19;
    assert.equal(local.settings.ui.cardRadius, expectedRadius);
    if (mode === 'ручной цвет') {
      assert.equal(undo.hidden, true);
      click();
      await flush();
      assert.equal(local.settings.customTheme.accent, '#123456');
      return;
    }
    assert.equal(b.backgroundPaletteSignature(b.settings, b.gradient), applied);
    assert.ok(!undo.hidden && !undo.disabled);
    click();
    assert.ok(await b.pendingLocalSettingsWrite);
    assert.equal(b.backgroundPaletteSignature(local.settings, local.gradient), original);
    assert.equal(local.settings.ui.cardRadius, expectedRadius);
  });
});

test('Запоздалое чтение файла фона не отменяет более свежий выбор (#174)', async t => {
  for (const action of ['ссылка', 'очистка', 'другой файл', 'очистка при сжатии', 'другая вкладка']) await t.test(action, async () => {
    const { ctx: a, b, local, writes, deliver } = consentTabs();
    const input = new EventTarget(), clear = new EventTarget(), readers = [];
    let image;
    const newer = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBA==';
    const old = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///w==';
    b.FileReader = class { readAsDataURL() { readers.push(this); } };
    b.Image = class { constructor() { image = this; } };
    b.panel = Object.assign(new EventTarget(), {
      querySelector: s => s === '[data-bg-url]' ? input : s === '[data-bg-clear]' ? clear : null
    });
    run(b, 'content/theme-panel/background-palette-extraction', 'content/theme-panel/background-image-controls');
    const compress = action === 'очистка при сжатии';
    b.applyImageBlobAsBackground({ type: compress ? 'image/png' : 'image/gif' });
    readers[0].result = compress ? 'data:image/png;base64,' + 'A'.repeat(1200000) : old;
    if (compress) readers[0].onload();
    let expected = '';
    if (action === 'другой файл') {
      b.applyImageBlobAsBackground({ type: 'image/gif' });
      readers[1].result = expected = newer;
      readers[1].onload();
    } else if (action === 'ссылка') {
      input.value = expected = 'https://forum.exbo.net/new.png';
      input.dispatchEvent(new Event('input'));
    } else if (action === 'другая вкладка') {
      expected = a.settings.ui.bgImageUrl = 'https://forum.exbo.net/other.png';
      a.settings.ui.bgImageEnabled = true;
      assert.ok(await a.saveStorage());
      deliver(0);
    } else clear.dispatchEvent(new Event('click'));
    if (action !== 'другая вкладка') assert.ok(await b.pendingLocalSettingsWrite);
    if (compress) image.onerror();
    else readers[0].onload();
    await flush();
    for (const tab of [b, local]) {
      assert.ok(tab.settings.ui.bgImageUrl === expected, action);
      assert.equal(tab.settings.ui.bgImageEnabled, Boolean(expected));
    }
    assert.equal(writes.length, 1);
  });
});

test('Выбор и очистка фона до onChanged сохраняют адрес вместе с переключателем (#174)', async t => {
  const next = 'https://forum.exbo.net/new.png';
  for (const action of ['ссылка', 'файл', 'очистка', 'пустой адрес']) await t.test(action, async () => {
    const { ctx: a, b, local, deliver, second, cloud } = consentTabs();
    const enable = action === 'ссылка' || action === 'файл';
    Object.assign(local.settings.ui, { bgImageUrl: 'https://forum.exbo.net/old.png', bgImageEnabled: enable });
    for (const tab of [a, b]) {
      tab.settings = core.normalizeSettings(local.settings);
      tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
    }
    a.settings.ui.bgImageEnabled = !enable;
    a.settings.ui.cardRadius = 19;
    assert.ok(await a.saveStorage());
    const input = new EventTarget(), clear = new EventTarget();
    const data = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBA==';
    b.FileReader = class { readAsDataURL() { this.result = data; this.onload(); } };
    b.panel = Object.assign(new EventTarget(), {
      querySelector: s => s === '[data-bg-url]' ? input : s === '[data-bg-clear]' ? clear : null
    });
    run(b, 'content/theme-panel/background-palette-extraction', 'content/theme-panel/background-image-controls');
    if (action === 'очистка') clear.dispatchEvent(new Event('click'));
    else if (action === 'файл') b.applyImageBlobAsBackground({ type: 'image/gif', size: 20 });
    else {
      input.value = enable ? next : '';
      input.dispatchEvent(new Event('input'));
    }
    assert.ok(await b.pendingLocalSettingsWrite);
    deliver(0);
    deliver(1);
    await second.timers.at(-1)();
    for (const state of [local, b, cloud[0]]) {
      assert.equal(state.settings.ui.bgImageUrl, action === 'файл' ? data : enable ? next : '');
      assert.equal(state.settings.ui.bgImageEnabled, enable);
      assert.equal(state.settings.ui.cardRadius, 19);
    }
  });
});

test('Ручная окраска темы и включение градиента включают свою тему поверх свежих цветов (#174)', async t => {
  for (const action of ['цвет', 'градиент']) await t.test(action, async () => {
    const { ctx: a, b, local, deliver, second, cloud } = consentTabs();
    local.settings.forumTheme = 'custom';
    for (const tab of [a, b]) {
      tab.settings = core.normalizeSettings(local.settings);
      tab.gradient = core.normalizeGradient(local.gradient);
      tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
    }
    a.settings.forumTheme = 'default';
    a.settings.customTheme.bg = '#314159';
    a.gradient.angle = 49;
    assert.ok(await a.saveStorage());
    const check = Object.assign(new EventTarget(), { checked: true });
    b.panel.querySelector = s => s === '[data-gradient]' ? check : null;
    b.fields = null;
    b.getTheme = () => structuredClone(b.settings.customTheme);
    b.syncLauncherAndPanelLayout = () => {};
    const colors = read('content/theme-panel/color-and-preset-controls.ts');
    vm.runInContext(colors.slice(0, colors.indexOf('function renderColorControls')), b);
    if (action === 'цвет') b.updateColor('accent', '#123456', false);
    else {
      const picker = read('content/theme-panel/color-picker-popover.ts');
      vm.runInContext(picker.slice(picker.indexOf('function onPanelControl(')), b);
      check.dispatchEvent(new Event('change'));
    }
    assert.ok(await b.pendingLocalSettingsWrite);
    deliver(0);
    deliver(1);
    await second.timers.at(-1)();
    for (const state of [local, b, cloud[0]]) {
      assert.equal(state.settings.forumTheme, 'custom');
      assert.equal(state.settings.customTheme.bg, '#314159');
      if (action === 'цвет') assert.equal(state.settings.customTheme.accent, '#123456');
      assert.equal(state.gradient.enabled, action === 'градиент');
      assert.equal(state.gradient.angle, 49);
    }
  });
});

function bindColorUndo(b) {
  const undo = new EventTarget();
  b.panel.querySelector = s => s === '[data-undo]' ? undo : null;
  b.fields = null;
  b.undoStack = [];
  b.getTheme = () => core.normalizeCustomTheme(b.settings.customTheme);
  b.syncLauncherAndPanelLayout = () => {};
  run(b, 'content/theme-panel/color-and-preset-controls');
  const source = read('content/theme-panel/panel-actions-and-backup.ts');
  vm.runInContext(source.slice(0, source.indexOf('var backupExportBtn')), b);
  return undo;
}

test('Отмена цвета учитывает сбой записи и свежий цвет из другой вкладки (#174)', async t => {
  for (const mode of ['отказ отмены', 'отказ цвета', 'поздний цвет', 'две правки подряд']) await t.test(mode, async () => {
    const { ctx: a, b, local, area } = consentTabs();
    const undo = bindColorUndo(b);
    const accent = b.getTheme().accent;
    if (mode === 'две правки подряд') {
      b.updateColor('accent', '#123456');
      const first = b.pendingLocalSettingsWrite;
      const grant = delaySettingsLock(b);
      b.updateColor('accent', '#345678');
      const second = b.pendingLocalSettingsWrite;
      assert.ok(await first);
      grant();
      assert.ok(undo.disabled);
      assert.ok(await second);
      undo.dispatchEvent(new Event('click'));
      assert.ok(await b.pendingLocalSettingsWrite);
      assert.equal(local.settings.customTheme.accent, '#123456');
      assert.equal(undo.disabled, false);
    } else if (mode === 'поздний цвет') {
      a.settings.customTheme.accent = '#234567';
      assert.ok(await a.saveStorage(null, { activateCustomTheme: true, themeColorKey: 'accent' }));
    }
    if (mode !== 'две правки подряд') {
      b.updateColor('accent', '#123456');
      assert.ok(await b.pendingLocalSettingsWrite);
    }
    if (mode.startsWith('отказ')) {
      area.beforeWrite = async () => { throw Error('QUOTA_BYTES'); };
      if (mode === 'отказ отмены') undo.dispatchEvent(new Event('click'));
      else b.updateColor('accent', '#345678');
      assert.equal(await b.pendingLocalSettingsWrite, false);
      assert.equal(local.settings.customTheme.accent, '#123456');
      assert.equal(undo.disabled, false);
      area.beforeWrite = null;
    }
    undo.dispatchEvent(new Event('click'));
    assert.ok(await b.pendingLocalSettingsWrite);
    assert.equal(local.settings.customTheme.accent, mode === 'поздний цвет' ? '#234567' : accent);
    assert.equal(undo.disabled, true);
  });
});

test('Позднее подтверждение после потери порта не переставляет шаги отмены (#174)', async t => {
  for (const undoFirst of [false, true]) await t.test(undoFirst ? 'отмена' : 'запись', async () => {
    const { b, local, area } = consentTabs();
    const undo = bindColorUndo(b);
    const original = b.getTheme();
    if (undoFirst) {
      b.updateColor('accent', '#123456');
      assert.ok(await b.pendingLocalSettingsWrite);
    }
    const delay = delayPanelConfirmation(b, area);
    if (undoFirst) undo.dispatchEvent(new Event('click'));
    else b.updateColor('accent', '#123456');
    const first = b.pendingLocalSettingsWrite;
    await flush();
    delay.drop();
    const key = undoFirst ? 'bg' : 'accent';
    try {
      b.updateColor(key, '#345678');
      assert.ok(await b.pendingLocalSettingsWrite);
      assert.ok(undo.disabled);
    } finally { delay.finish(); }
    assert.ok(await first);
    assert.equal(undo.disabled, false);
    undo.dispatchEvent(new Event('click'));
    assert.ok(await b.pendingLocalSettingsWrite);
    assert.equal(local.settings.customTheme[key], undoFirst ? original.bg : '#123456');
    assert.equal(undo.disabled, undoFirst);
  });
});

test('Отмена одного цвета не возвращает прежний фон из истории вкладки (#174)', async t => {
  for (const delayed of [false, true]) await t.test(delayed ? 'до onChanged' : 'после onChanged', async () => {
    const { ctx: a, b, local, deliver, second, cloud } = consentTabs();
    const undo = bindColorUndo(b);
    const accent = b.getTheme().accent;
    b.updateColor('accent', '#123456');
    assert.ok(await b.pendingLocalSettingsWrite);
    deliver(0);
    a.settings.customTheme.bg = '#314159';
    a.gradient = core.normalizeGradient({ enabled: true, angle: 113 });
    assert.ok(await a.saveStorage(null, { activateCustomTheme: true, themeColorKey: 'bg' }));
    if (!delayed) deliver(1);
    undo.dispatchEvent(new Event('click'));
    assert.ok(await b.pendingLocalSettingsWrite);
    if (delayed) deliver(1);
    await second.timers.at(-1)();
    assert.equal(undo.disabled, true);
    for (const state of [local, b, cloud[0]]) {
      assert.equal(state.settings.customTheme.bg, '#314159');
      assert.equal(state.settings.customTheme.accent, accent);
      assert.equal(state.gradient.angle, 113);
    }
  });
});

test('JSON темы меняет подсветку поста только при явном выборе, в том числе до onChanged (#174)', async t => {
  for (const [initial, current, imported] of [
    [false, false, true], [true, true, false],
    [false, true, false], [true, false, true],
    [false, true, undefined], [true, false, undefined]
  ]) await t.test(`панель ${initial}, хранилище ${current}, файл ${imported}`, async () => {
    const { ctx: a, b, local, deliver, second, cloud } = consentTabs();
    local.settings.highlightHoveredPost = local.settings.ui.hoverHighlight = initial;
    for (const tab of [a, b]) {
      tab.settings = core.normalizeSettings(local.settings);
      tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
    }
    a.settings.highlightHoveredPost = a.settings.ui.hoverHighlight = current;
    a.settings.ui.compactFeedEnabled = true;
    assert.ok(await a.saveStorage());
    const theme = JSON.parse(core.exportThemeBundle({ ui: { hoverHighlight: imported } }, {}));
    if (imported === undefined) delete theme.ui.hoverHighlight;
    const button = new EventTarget(), box = { value: JSON.stringify(theme) };
    b.panel.querySelector = s => s === '[data-import-json]' ? button : s === '[data-json-box]' ? box : null;
    const source = read('content/theme-panel/panel-actions-and-backup.ts');
    vm.runInContext(source.slice(0, source.indexOf('var backupExportBtn')), b);
    button.dispatchEvent(new Event('click'));
    assert.ok(await b.pendingLocalSettingsWrite);
    deliver(0);
    deliver(1);
    await second.timers.at(-1)();
    for (const state of [local, b, cloud[0]]) {
      assert.equal(state.settings.highlightHoveredPost, imported ?? current);
      assert.equal(state.settings.ui.hoverHighlight, imported ?? current);
      assert.equal(state.settings.ui.compactFeedEnabled, true);
    }
  });
});

test('Применение шаблона в очереди заметки заменяет и совпадавшие со старой панелью значения (#174)', async () => {
  const { ctx: a, b, local, deliver, second, cloud } = consentTabs();
  const source = read('content/theme-panel/color-and-preset-controls.ts');
  vm.runInContext(source.slice(source.indexOf('function applyPreset(')), b);
  b.gradient = core.normalizeGradient(null);
  b.settings.forumTheme = 'custom';
  b.presets = core.normalizePresetsArray([{ name: 'Моя', ui: { cardRadius: b.settings.ui.cardRadius } }]);
  const preset = b.presets[0];
  a.presets = core.normalizePresetsArray([preset, { name: 'Соседняя' }]);
  a.settings.customTheme.bg = '#ab1200';
  a.settings.ui.compactFeedEnabled = true;
  a.settings.ui.cardRadius = 19;
  a.gradient = core.normalizeGradient({ enabled: true, color: '#123456', angle: 102 });
  assert.ok(await writeAppearanceSnapshot(a));
  const note = b.saveUserNote('bob', 'Первая');
  const release = delaySettingsLock(b);
  b.applyPreset(preset);
  const applying = b.pendingLocalSettingsWrite;
  await note;
  release();
  assert.ok(await applying);
  for (const i of [0, 1, 2]) deliver(i);
  await second.timers.at(-1)();
  for (const state of [b, local, cloud[0]]) {
    assert.equal(state.settings.forumTheme, 'custom');
    assert.equal(state.settings.customTheme.bg, preset.theme.bg);
    assert.equal(state.settings.ui.cardRadius, preset.ui.cardRadius);
    assert.equal(state.settings.ui.compactFeedEnabled, true);
    assert.equal(state.settings.ui.userNotes.bob, 'Первая');
    assert.deepEqual(structuredClone(state.gradient), structuredClone(preset.gradient));
    assert.equal(state.presets[1].name, 'Соседняя');
  }
});

test('Снимок панели переиспользует проверенный фон и проверяет каждую новую картинку (#174)', async () => {
  const { b, local, cloud, second } = consentTabs();
  const prefix = 'data:image/png;base64,';
  const image = prefix + 'A'.repeat(120000);
  b.settings.ui.bgImageUrl = image;
  b.settings.ui.bgImageEnabled = true;
  assert.ok(await b.saveStorage());
  b.settings.ui.cardRadius = 19;
  assert.ok(await b.saveStorage());
  assert.equal(local.settings.ui.bgImageUrl, image);
  assert.equal(b.settings.ui.bgImageUrl, image);
  await second.timers.at(-1)();
  assert.equal(cloud[0].settings.ui.bgImageUrl, '');
  assert.equal(cloud[0].settings.ui.bgImageEnabled, false);
  assert.equal(b.normalizePanelSettings({ ui: { bgImageUrl: image + '!' } }).ui.bgImageUrl, '');
  b.settings.ui.bgImageUrl = prefix + 'BBBB';
  assert.ok(await b.saveStorage());
  assert.equal(local.settings.ui.bgImageUrl, prefix + 'BBBB');
  b.settings.ui.bgImageUrl = '';
  assert.ok(await b.saveStorage());
  assert.equal(local.settings.ui.bgImageUrl, '');
});

test('Одновременные правки двух панелей объединяются и переживают следующую запись (#174)', async () => {
  const { ctx: a, b, local, deliver, second, cloud } = consentTabs();
  a.settings.customTheme.bg = '#543210';
  a.settings.ui.compactFeedEnabled = true;
  a.settings.ui.vipUsers = ['alice'];
  a.gradient = core.normalizeGradient({ enabled: true, angle: 150 });
  assert.ok(await a.saveStorage());
  const grant = delaySettingsLock(b);
  b.settings.ui.cardRadius = 19;
  const writing = b.saveStorage();
  deliver(0);
  grant();
  assert.ok(await writing);
  deliver(1);
  b.settings.ui.cardBlur = 4;
  assert.ok(await b.saveStorage());
  await second.timers.at(-1)();
  for (const state of [local, b, cloud[0]]) {
    assert.equal(state.settings.ui.cardRadius, 19);
    assert.equal(state.settings.ui.cardBlur, 4);
    assert.equal(state.settings.customTheme.bg, '#543210');
    assert.equal(state.settings.ui.compactFeedEnabled, true);
    assert.deepEqual(Array.from(state.settings.ui.vipUsers), ['alice']);
    assert.equal(state.gradient.enabled, true);
  }
});

function winterPanel() {
  const fixture = backupImportContext();
  const { ctx, local } = fixture;
  let time = 0;
  local.settings = core.normalizeSettings({
    forumTheme: 'custom', customTheme: { bg: '#123456' },
    ui: { newYearAutoStopJan11: true, extensionTheme: 'sunset' }
  });
  local.gradient = core.normalizeGradient({ enabled: true, angle: 150 });
  ctx.settings = core.normalizeSettings(local.settings);
  ctx.gradient = core.normalizeGradient(local.gradient);
  ctx.confirmedPanelBase = ctx.capturePanelBase(ctx.settings);
  ctx.preNewYearSnapshot = null;
  ctx.panel.querySelectorAll = () => [];
  ctx.fontCatalogModal = ctx.document = Object.assign(new EventTarget(), { querySelector: () => null });
  ctx.performance = { now: () => time };
  ctx.core = { ...core, getNewYearCountdown: () => core.getNewYearCountdown('2026-12-30T12:00:00') };
  run(ctx, 'content/theme-panel/new-year-and-theme-cards');
  ctx.syncPanelUiAfterSyncHook = ctx.syncUiControls = ctx.syncNewYearAndSettingsUi;
  const winterTimers = new Set(), { setTimeout, clearTimeout } = ctx;
  ctx.setTimeout = (fn, delay) => {
    if (fn !== ctx.onJan11Timer) return setTimeout(fn, delay);
    const timer = { delay, fire() { if (winterTimers.delete(timer)) fn(); } };
    winterTimers.add(timer);
    return timer;
  };
  ctx.clearTimeout = id => { if (!winterTimers.delete(id)) clearTimeout(id); };
  return { ...fixture, winterTimers, advance(ms) { time += ms; } };
}

test('Окончание сезона с закрытой панелью возвращает палитру по одному таймеру без обновлений интерфейса', async () => {
  const { ctx, winterTimers, local, writes } = winterPanel();
  ctx.core.getNewYearCountdown = () => core.getNewYearCountdown('2027-01-10T23:59:58');
  await ctx.toggleNewYearMode(true, false);
  const [wake] = winterTimers;
  assert.equal(winterTimers.size, 1);
  assert.equal(wake.delay, 2000);
  ctx.syncUiControls();
  assert.deepEqual([...winterTimers], [wake]);
  ctx.core.getNewYearCountdown = () => core.getNewYearCountdown('2027-01-11T00:00:02');
  wake.fire();
  assert.ok(await ctx.pendingLocalSettingsWrite);
  assert.equal(local.settings.ui.newYearMode, false);
  assert.equal(local.settings.customTheme.bg, '#123456');
  assert.equal(local.gradient.angle, 150);
  assert.equal(winterTimers.size, 0);
  assert.equal(writes.length, 2);
});

test('Возврат к приостановленной вкладке проверяет срок и не дублирует выключение зимней темы', async () => {
  const { ctx, winterTimers, local, writes } = winterPanel();
  await ctx.toggleNewYearMode(true, false);
  const [wake] = winterTimers;
  ctx.core.getNewYearCountdown = () => core.getNewYearCountdown('2027-01-11T12:00:00');
  ctx.document.hidden = true;
  ctx.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(writes.length, 1);
  ctx.document.hidden = false;
  ctx.document.dispatchEvent(new Event('visibilitychange'));
  assert.ok(await ctx.pendingLocalSettingsWrite);
  wake.fire();
  assert.equal(local.settings.ui.newYearMode, false);
  assert.equal(winterTimers.size, 0);
  assert.equal(writes.length, 2);
});

test('Дальний срок зимнего режима не переполняет таймер, отмена автоотключения снимает ожидание', async () => {
  const { ctx, winterTimers, local, writes } = winterPanel();
  ctx.core.getNewYearCountdown = () => core.getNewYearCountdown('2026-11-01T12:00:00');
  await ctx.toggleNewYearMode(true, false);
  const [wake] = winterTimers;
  assert.ok(wake.delay > 86400000 && wake.delay <= 2147483647);
  ctx.core.getNewYearCountdown = () => core.getNewYearCountdown('2027-01-10T23:59:59');
  wake.fire();
  assert.equal(winterTimers.size, 1);
  const [remaining] = winterTimers;
  assert.equal(remaining.delay, 1000);
  ctx.settings.ui.newYearAutoStopJan11 = false;
  ctx.syncUiControls();
  assert.equal(winterTimers.size, 0);
  ctx.core.getNewYearCountdown = () => core.getNewYearCountdown('2027-01-11T00:00:01');
  remaining.fire();
  assert.equal(writes.length, 1);
  assert.equal(local.settings.ui.newYearMode, true);
});

test('Таймер окончания сезона не отправляет старые заметки и не мешает чтению sync (#207)', async () => {
  for (const waitForLock of [false, true]) {
    const { ctx, local, timers, cloud } = winterPanel();
    Object.assign(local.settings.ui, {
      newYearMode: true, extensionTheme: 'newyear', cloudSyncEnabled: true, userNotes: { bob: 'старая' }
    });
    local.settings.storageUpdatedAt = 123;
    local.settings.cloudWriteId = local.cloudAck = 'confirmed';
    ctx.settings = core.normalizeSettings(local.settings);
    ctx.confirmedPanelBase = ctx.capturePanelBase(ctx.settings);
    ctx.core.getNewYearCountdown = () => core.getNewYearCountdown('2027-01-11T16:00:00');
    installCloudRestore(ctx, {});
    const gate = Promise.withResolvers();
    ctx.chrome.storage.sync.get = () => gate.promise;
    const restoring = ctx.restoreCloudSettings(false);
    await flush();
    const grant = waitForLock && delaySettingsLock(ctx);
    ctx.updateNewYearCountdownUi();
    const saving = ctx.pendingLocalSettingsWrite;
    if (!waitForLock) {
      await saving;
      assert.equal(local.settings.storageUpdatedAt, 123);
      assert.equal(local.settings.cloudWriteId, 'confirmed');
      assert.equal(local.settings.ui.newYearMode, false);
    }
    gate.resolve({ settings: { storageUpdatedAt: 456, ui: { cloudSyncEnabled: true, userNotes: { bob: 'новая' } } } });
    await flush();
    if (waitForLock) grant();
    assert.ok(await saving);
    assert.ok(await restoring);
    assert.equal(local.settings.ui.userNotes.bob, 'новая');
    assert.equal(ctx.settings.ui.userNotes.bob, 'новая');
    assert.equal(timers.length, 0);
    assert.equal(cloud.length, 0);
  }
});

test('Запоздалый таймер сохраняет новую тему или отказ от автоотключения в соседней вкладке (#207)', async () => {
  for (const manualStop of [true, false]) {
    const { ctx: a, local, writes } = winterPanel(), { ctx: b } = winterPanel();
    b.TAB_WRITE_TOKEN = 'other';
    b.chrome.storage = a.chrome.storage;
    const notify = listenForLocalWrites(b);
    const original = structuredClone(local);
    await a.toggleNewYearMode(true, false);
    notify(writes.at(-1), original.settings, original.gradient);
    const grant = delaySettingsLock(b);
    b.core.getNewYearCountdown = () => core.getNewYearCountdown('2027-01-11T16:00:00');
    b.updateNewYearCountdownUi();
    const stopping = b.pendingLocalSettingsWrite;
    if (manualStop) await a.toggleNewYearMode(false, false);
    else a.settings.ui.newYearAutoStopJan11 = false;
    a.settings.customTheme.bg = '#777777';
    a.gradient.angle = 84;
    assert.ok(await a.saveStorage(null, { replaceTheme: true }));
    const before = writes.length;
    grant();
    await stopping;
    assert.equal(writes.length, before);
    for (const snapshot of [local, b]) {
      assert.equal(snapshot.settings.ui.newYearMode, !manualStop);
      assert.equal(snapshot.settings.ui.newYearAutoStopJan11, manualStop);
      assert.equal(snapshot.settings.customTheme.bg, '#777777');
      assert.equal(snapshot.gradient.angle, 84);
    }
  }
});

test('Таймер сохраняет изменения, уже полученные до 11 января, в том числе в соседней вкладке', async () => {
  for (const edit of ['color', 'gradient', 'theme', 'unchanged']) {
    const { ctx: a, local, writes } = winterPanel(), { ctx: b } = winterPanel();
    b.chrome.storage = a.chrome.storage;
    b.TAB_WRITE_TOKEN = 'other';
    const notify = listenForLocalWrites(a), original = structuredClone(local);
    await b.toggleNewYearMode(true, false);
    notify(writes[0], original.settings, original.gradient);
    if (edit === 'color') b.settings.customTheme.bg = '#777777';
    if (edit === 'gradient') b.gradient.angle = 84;
    if (edit === 'theme') b.settings.forumTheme = 'default';
    b.settings.ui.extensionTheme = 'graphite';
    assert.ok(await b.saveStorage(null, { replaceTheme: true }));
    notify(writes[1], writes[0].settings, writes[0].gradient);
    const expected = edit === 'unchanged' ? original : structuredClone(local);
    a.core.getNewYearCountdown = () => core.getNewYearCountdown('2027-01-11T16:00:00');
    a.updateNewYearCountdownUi();
    assert.ok(await a.pendingLocalSettingsWrite);
    for (const snapshot of [local, a]) {
      assert.equal(snapshot.settings.ui.newYearMode, false);
      assert.equal(snapshot.settings.ui.extensionTheme, 'graphite');
      assert.equal(snapshot.settings.forumTheme, expected.settings.forumTheme);
      assert.equal(snapshot.settings.customTheme.bg, expected.settings.customTheme.bg);
      assert.equal(snapshot.gradient.angle, expected.gradient.angle);
    }
  }
});

test('Запускающаяся вкладка не возвращает зимнюю палитру поверх сработавшего таймера (#207)', async () => {
  const { ctx: a, local, writes } = winterPanel(), { ctx: b } = winterPanel();
  b.TAB_WRITE_TOKEN = 'other';
  b.chrome.storage = a.chrome.storage;
  await a.toggleNewYearMode(true, false);
  const initial = structuredClone(local);
  b.settings = core.normalizeSettings(initial.settings);
  b.settingsStorageUpdatedAt = initial.settings.storageUpdatedAt;
  for (const tab of [a, b]) tab.core.getNewYearCountdown = () => core.getNewYearCountdown('2027-01-11T00:00:02');
  installCloudRestore(b, {});
  const grant = delaySettingsLock(b);
  const starting = b.restoreStartupSettings(initial, b.stopExpiredNewYearMode(b.settings.ui));
  await flush();
  a.updateNewYearCountdownUi();
  assert.ok(await a.pendingLocalSettingsWrite);
  grant();
  await starting;
  assert.equal(writes.length, 2);
  assert.equal(local.settings.ui.newYearMode, false);
  assert.equal(local.settings.ui.extensionTheme, 'sunset');
  assert.equal(local.settings.customTheme.bg, '#123456');
  assert.equal(local.gradient.angle, 150);
});

test('Окончание сезона сохраняет отправку заметки и обновлённую в другой вкладке палитру (#207)', async () => {
  const { ctx, local, timers, cloud } = winterPanel();
  await ctx.toggleNewYearMode(true, false);
  local.settings.ui.cloudSyncEnabled = ctx.settings.ui.cloudSyncEnabled = true;
  ctx.settings.ui.userNotes = { bob: 'отправить' };
  assert.ok(await ctx.saveStorage('bob'));
  const { storageUpdatedAt, cloudWriteId } = local.settings;
  const grant = delaySettingsLock(ctx);
  ctx.core.getNewYearCountdown = () => core.getNewYearCountdown('2027-01-11T16:00:00');
  ctx.updateNewYearCountdownUi();
  const stopping = ctx.pendingLocalSettingsWrite;
  local.settings.customTheme.bg = '#777777';
  local.gradient.angle = 84;
  local.settings.ui.profileMusicVolume = 0;
  grant();
  assert.ok(await stopping);
  assert.equal(local.settings.storageUpdatedAt, storageUpdatedAt);
  assert.equal(local.settings.cloudWriteId, cloudWriteId);
  assert.equal(local.settings.ui.newYearMode, false);
  assert.equal(local.settings.ui.profileMusicVolume, 0);
  assert.equal(local.settings.customTheme.bg, '#777777');
  assert.equal(local.gradient.angle, 84);
  assert.equal(timers.length, 1);
  await timers[0]();
  assert.equal(cloud.length, 1);
  assert.equal(cloud[0].settings.ui.userNotes.bob, 'отправить');
  assert.equal(local.cloudAck, cloudWriteId);
});

test('Окончание сезона не зацикливает отклонённую запись при восстановлении панели (#188)', async () => {
  const { ctx, local, writes, status, advance, winterTimers } = winterPanel();
  await ctx.toggleNewYearMode(true, false);
  await flush();
  assert.equal(local.settings.ui.newYearMode, true);
  const before = writes.length;
  ctx.chrome.storage.local.beforeWrite = () => {
    // Ограничиваем воспроизведение исходного цикла при регрессии.
    if (writes.length < before + 5) throw Error('QUOTA_BYTES');
  };
  ctx.core.getNewYearCountdown = () => core.getNewYearCountdown('2027-01-11T00:00:01');
  ctx.updateNewYearCountdownUi();
  await flush();
  assert.equal(writes.length, before + 1);
  assert.equal(ctx.settings.ui.newYearMode, true);
  assert.doesNotMatch(status.at(-1), /автоматически выключен/);
  assert.equal(winterTimers.size, 1);
  const [retry] = winterTimers;
  assert.equal(retry.delay, 60000);
  advance(1000);
  ctx.updateNewYearCountdownUi();
  await flush();
  assert.equal(writes.length, before + 1);
  delete ctx.chrome.storage.local.beforeWrite;
  advance(60000);
  retry.fire();
  await flush();
  assert.equal(writes.length, before + 2);
  assert.equal(local.settings.ui.newYearMode, false);
  assert.equal(local.settings.customTheme.bg, '#123456');
  assert.match(status.at(-1), /автоматически выключен/);
});

test('Окончание сезона во время включения не сохраняет промежуточную палитру последней (#188)', async () => {
  const { ctx, local, writes } = winterPanel();
  const grant = delaySettingsLock(ctx);
  const enabling = ctx.toggleNewYearMode(true, false);
  ctx.core.getNewYearCountdown = () => core.getNewYearCountdown('2027-01-11T00:00:01');
  ctx.updateNewYearCountdownUi();
  assert.equal(writes.length, 0);
  grant();
  await enabling;
  await flush();
  assert.deepEqual(writes.map(item => item.settings.ui.newYearMode), [true, false]);
  assert.equal(local.settings.customTheme.bg, '#123456');
  assert.equal(ctx.preNewYearSnapshot, null);
});

test('Повтор отключения после отказа возвращает исходную тему и градиент (#188)', async () => {
  const { ctx, local } = winterPanel();
  const before = structuredClone(local.settings), grad = structuredClone(local.gradient);
  await ctx.toggleNewYearMode(true, false);
  await ctx.toggleNewYearMode(true, false);
  await flush();
  assert.equal(local.settings.ui.newYearMode, true);
  ctx.chrome.storage.local.beforeWrite = () => { throw Error('QUOTA_BYTES'); };
  await ctx.toggleNewYearMode(false, false);
  await flush();
  assert.equal(ctx.settings.ui.newYearMode, true);
  delete ctx.chrome.storage.local.beforeWrite;
  await ctx.toggleNewYearMode(false, false);
  await flush();
  assert.equal(local.settings.ui.newYearMode, false);
  assert.equal(local.settings.ui.extensionTheme, before.ui.extensionTheme);
  assert.deepEqual(local.settings.customTheme, before.customTheme);
  assert.deepEqual(local.gradient, grad);
  assert.equal(ctx.preNewYearSnapshot, null);
});

test('Зимний режим запоминает палитру на момент сохранения, даже если уведомление ещё в очереди', async () => {
  for (const automatic of [true, false]) for (const early of [false, true]) {
    const { ctx: a, local, area, writes } = winterPanel(), { ctx: b } = winterPanel();
    b.chrome.storage = a.chrome.storage;
    b.TAB_WRITE_TOKEN = 'other';
    const original = structuredClone(local), notify = listenForLocalWrites(a);
    b.settings.customTheme.bg = '#705321';
    b.settings.ui.extensionTheme = 'graphite';
    b.gradient.angle = 84;
    assert.ok(await b.saveStorage(null, { replaceTheme: true }));
    const expected = structuredClone(local);
    const deliver = () => {
      notify(writes[0], original.settings, original.gradient);
      notify(writes[1], writes[0].settings, writes[0].gradient);
    };
    if (early) area.beforeWrite = deliver;
    await a.toggleNewYearMode(true, false);
    assert.equal(local.settings.ui.newYearMode, true);
    area.beforeWrite = null;
    if (!early) deliver();
    if (automatic) {
      a.core.getNewYearCountdown = () => core.getNewYearCountdown('2027-01-11T16:00:00');
      a.updateNewYearCountdownUi();
      assert.ok(await a.pendingLocalSettingsWrite);
    } else await a.toggleNewYearMode(false, false);
    for (const snapshot of [a, local]) {
      assert.equal(snapshot.settings.ui.newYearMode, false);
      assert.equal(snapshot.settings.customTheme.bg, expected.settings.customTheme.bg);
      assert.equal(snapshot.settings.ui.extensionTheme, expected.settings.ui.extensionTheme);
      assert.equal(snapshot.gradient.angle, expected.gradient.angle);
    }
  }
});

test('Быстрое включение и выключение до ответа хранилища возвращает последнюю сохранённую тему', async () => {
  const { ctx, local } = winterPanel();
  const grants = [];
  ctx.chrome.runtime.connect = options => ({
    ...sevenTvWritePort(options),
    onMessage: { addListener(fn) { grants.push(fn); } }
  });
  const enable = ctx.toggleNewYearMode(true, false);
  const disable = ctx.toggleNewYearMode(false, false);
  local.settings.customTheme.bg = '#705321';
  local.settings.ui.extensionTheme = 'graphite';
  local.gradient.angle = 84;
  grants.shift()(true);
  await enable;
  assert.equal(local.settings.ui.newYearMode, true);
  grants.shift()(true);
  await disable;
  assert.equal(local.settings.ui.newYearMode, false);
  assert.equal(local.settings.customTheme.bg, '#705321');
  assert.equal(local.settings.ui.extensionTheme, 'graphite');
  assert.equal(local.gradient.angle, 84);
});

test('Отключение зимнего режима в другой вкладке возвращает предшествующую палитру (#188)', async () => {
  const { ctx, local } = winterPanel();
  const notify = listenForLocalWrites(ctx);
  const original = structuredClone(local.settings), grad = structuredClone(local.gradient);
  const other = winterPanel();
  await other.ctx.toggleNewYearMode(true, false);
  const winter = structuredClone(other.local.settings);
  local.settings = structuredClone(winter);
  local.gradient = structuredClone(other.local.gradient);
  notify({ settings: local.settings, gradient: local.gradient }, original);
  assert.equal(ctx.settings.ui.newYearMode, true);
  // Правки при уже включённом режиме не должны подменить исходную тему.
  local.settings.ui.newYearAutoStopJan11 = false;
  notify({ settings: local.settings }, winter);
  await ctx.toggleNewYearMode(false, false);
  await flush();
  assert.equal(local.settings.ui.extensionTheme, original.ui.extensionTheme);
  assert.deepEqual(local.settings.customTheme, original.customTheme);
  assert.deepEqual(local.gradient, grad);
});

test('Включение зимнего режима во время другой правки не теряет прежнюю палитру (#175)', async () => {
  const { ctx, local } = winterPanel(), other = winterPanel();
  const notify = listenForLocalWrites(ctx);
  const original = structuredClone(local.settings), grad = structuredClone(local.gradient);
  const grant = delaySettingsLock(ctx);
  ctx.settings.ui.cardRadius = 19;
  const editing = ctx.saveStorage();
  await other.ctx.toggleNewYearMode(true, false);
  Object.assign(local, structuredClone(other.local));
  notify({ settings: local.settings, gradient: local.gradient, meta: { tabId: 'other', keys: ['settings', 'gradient'] } }, original);
  grant();
  assert.ok(await editing);
  assert.equal(ctx.settings.ui.newYearMode, true);
  await ctx.toggleNewYearMode(false, false);
  assert.equal(local.settings.ui.newYearMode, false);
  assert.equal(local.settings.ui.cardRadius, 19);
  assert.equal(local.settings.ui.extensionTheme, original.ui.extensionTheme);
  assert.deepEqual(local.settings.customTheme, original.customTheme);
  assert.deepEqual(local.gradient, grad);
});

for (const music of [true, false]) test('Позднее событие о зимней теме сохраняет палитру после правки ' +
  (music ? 'громкости' : 'радиуса карточек') + ' (#175)', async () => {
  const { ctx, local } = winterPanel(), other = winterPanel();
  const notify = listenForLocalWrites(ctx);
  const original = structuredClone(local.settings), grad = structuredClone(local.gradient);
  const grant = delaySettingsLock(ctx);
  if (!music) ctx.settings.ui.cardRadius = 19;
  const editing = music ? musicPanelControl(ctx, 'profileMusicVolume', 12) : ctx.saveStorage();
  await other.ctx.toggleNewYearMode(true, false);
  Object.assign(local, structuredClone(other.local));
  grant();
  assert.ok(await editing);
  assert.equal(ctx.settings.ui.newYearMode, true);
  notify({ settings: other.local.settings, gradient: other.local.gradient,
    meta: { tabId: 'other', keys: ['settings', 'gradient'] } }, original, grad);
  await ctx.toggleNewYearMode(false, false);
  assert.deepEqual(local.settings.customTheme, original.customTheme);
  assert.deepEqual(local.gradient, grad);
  if (music) assert.equal(local.settings.ui.profileMusicVolume, 12);
  else assert.equal(local.settings.ui.cardRadius, 19);
});

test('Соседняя вкладка может выключить режим и начать новый сезон с другими цветами (#188)', async () => {
  const { ctx, local } = winterPanel();
  const notify = listenForLocalWrites(ctx);
  const original = structuredClone(local.settings);
  await ctx.toggleNewYearMode(true, false);
  await flush();
  const winter = structuredClone(local.settings);
  const next = core.normalizeSettings({
    ...original, customTheme: { bg: '#229944' }, ui: { ...original.ui, extensionTheme: 'cyberpunk' }
  });
  const grad = core.normalizeGradient({ enabled: true, angle: 90 });
  const foreign = { tabId: 'other', keys: ['settings', 'gradient'] };
  next.storageUpdatedAt = winter.storageUpdatedAt + 1;
  local.settings = structuredClone(next);
  local.gradient = structuredClone(grad);
  notify({ settings: local.settings, gradient: local.gradient, [ctx.WRITE_META_KEY]: foreign }, winter);
  assert.equal(ctx.preNewYearSnapshot, null);
  local.settings = structuredClone(winter);
  local.settings.storageUpdatedAt = next.storageUpdatedAt + 1;
  local.gradient = core.normalizeGradient(core.NEW_YEAR_GRADIENT);
  notify({ settings: local.settings, gradient: local.gradient, [ctx.WRITE_META_KEY]: foreign }, next);
  await ctx.toggleNewYearMode(false, false);
  await flush();
  assert.equal(local.settings.ui.extensionTheme, 'cyberpunk');
  assert.deepEqual(local.settings.customTheme, structuredClone(next.customTheme));
  assert.deepEqual(local.gradient, structuredClone(grad));
});

function appearanceListTabs(initial) {
  const tabs = consentTabs();
  Object.assign(tabs.local.settings.ui, initial);
  for (const tab of [tabs.ctx, tabs.b]) {
    tab.settings = core.normalizeSettings(tabs.local.settings);
    tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
    const buttons = new Map();
    const grid = { appendChild(button) { buttons.set(button.id, button); } };
    tab.panel.querySelector = s => s === '[data-ambient-effects]' ? grid : null;
    tab.document = { querySelector: () => null, addEventListener() {}, createElement: () => Object.assign(new EventTarget(), {
      setAttribute(key, value) { if (key === 'data-ambient-effect') this.id = value; }, appendChild() {}
    }) };
    tab.effect = id => buttons.get(id).dispatchEvent(new Event('click'));
    tab.fontCatalogModal = Object.assign(new EventTarget(), { hidden: true, querySelector: () => null });
    tab.fontPreviewPopup = Object.assign(new EventTarget(), { hidden: true, querySelector: () => null });
    tab.localFonts = new Map();
    tab.loadStoredLocalFonts = tab.ensureCatalogFontLoaded = tab.unloadCatalogFont = tab.schedulePostEnhancements = () => {};
    run(tab, 'content/theme-panel/font-picker', 'content/theme-panel/font-catalog-modal', 'content/theme-panel/new-year-and-theme-cards');
    tab.showFontPreviewPopup = () => {};
  }
  return tabs;
}

test('Установка и удаление шрифта до onChanged учитывают актуальный каталог и активный шрифт (#174)', async t => {
  const x = 'gf-rubik', y = 'gf-montserrat';
  for (const [name, installed, active, first, second, expected, selected] of [
    ['две установки', [], 'system', a => a.installCatalogFont(x), b => b.installCatalogFont(y), [x, y], y],
    ['удаление после смены шрифта', [x], x, a => a.installCatalogFont(y), b => b.removeCatalogFont(x), [y], y],
    ['удаление нового активного', [x, y], y, a => a.applySelectedFont(x), b => b.removeCatalogFont(x), [y], 'system'],
    ['выбор после удаления', [x, y], y, a => a.removeCatalogFont(x), b => b.applySelectedFont(x), [y, x], x],
    ['два удаления', [x, y], y, a => a.removeCatalogFont(x), b => b.removeCatalogFont(y), [], 'system']
  ]) await t.test(name, async () => {
    const { ctx: a, b, local, deliver, second: other, cloud } = appearanceListTabs({ installedCatalogFonts: installed, postFontFamily: active });
    first(a);
    assert.ok(await a.pendingLocalSettingsWrite);
    second(b);
    assert.ok(await b.pendingLocalSettingsWrite);
    deliver(0);
    deliver(1);
    await other.timers.at(-1)();
    for (const state of [local, b, cloud[0]]) {
      assert.deepEqual(Array.from(state.settings.ui.installedCatalogFonts), expected);
      assert.equal(state.settings.ui.postFontFamily, selected);
    }
  });
});

test('Открытый каталог и список шрифтов возвращаются к свежей записи после отказа хранилища (#174)', async () => {
  const { ctx: a, b, area, local } = appearanceListTabs({});
  const catalog = [], options = [];
  b.fontCatalogModal.hidden = false;
  b.renderFontCatalogCards = () => catalog.push(b.settings.ui.postFontFamily);
  b.renderFontOptionsList = () => options.push(Array.from(b.settings.ui.installedCatalogFonts));
  b.syncUiControls = b.syncFontPickerUi;
  a.installCatalogFont('gf-rubik');
  assert.ok(await a.pendingLocalSettingsWrite);
  area.set = async () => { throw new Error('Quota exceeded'); };
  b.installCatalogFont('gf-montserrat');
  assert.equal(await b.pendingLocalSettingsWrite, false);
  b.syncFontPickerUi();
  assert.deepEqual(catalog, ['gf-montserrat', 'gf-rubik']);
  assert.deepEqual(options, [['gf-montserrat'], ['gf-rubik']]);
  assert.deepEqual(local.settings.ui.installedCatalogFonts, ['gf-rubik']);
});

test('Кнопки эффектов учитывают выбор другой вкладки, лимит и явное выключение до onChanged (#174)', async t => {
  for (const [initial, first, second, expected] of [
    [[], 'rain', 'stars', ['rain', 'stars']],
    [[], 'rain', 'rain', ['rain']],
    [['snow'], 'rain', 'stars', ['rain', 'stars']],
    [['rain', 'snow'], 'rain', 'snow', []],
    [['snow'], 'rain', 'snow', ['rain']],
    [[], 'rain', 'none', []]
  ]) await t.test(initial.join('+') + ' / ' + first + ' / ' + second, async () => {
    const { ctx: a, b, local, deliver } = appearanceListTabs({ ambientEffects: initial });
    a.effect(first);
    assert.ok(await a.pendingLocalSettingsWrite);
    b.effect(second);
    assert.ok(await b.pendingLocalSettingsWrite);
    deliver(0);
    deliver(1);
    for (const state of [local, b]) {
      assert.deepEqual(Array.from(state.settings.ui.ambientEffects), expected);
      assert.equal(state.settings.ui.ambientEffect, expected[0] || 'none');
    }
  });
});

test('Открытая раскладка подхватывает внешнюю правку без потери фокуса и прокрутки (#174)', () => {
  const { b } = consentTabs();
  const layout = read('content/theme-panel/layout-editor.ts');
  const panel = read('content/theme-panel/panel-theme-and-layout.ts');
  const focus = { dataset: { leMove: '1' }, closest: () => ({ dataset: { leId: 'history' } }) };
  let renders = 0, target;
  b.document.activeElement = focus;
  b.layoutEditorModal = { hidden: false };
  b.leBodyEl = {
    scrollTop: 140,
    contains: el => el === focus,
    querySelector: sel => ({ focus: options => { if (options.preventScroll) target = sel; } })
  };
  vm.runInContext(layout.slice(layout.indexOf('var layoutEditorKey'), layout.indexOf('function renderLayoutEditorModal')), b);
  b.renderLayoutEditorModal = () => {
    renders++;
    b.layoutEditorKey = JSON.stringify(b.settings.ui.panelLayout);
    b.leBodyEl.scrollTop = 0;
  };
  const sync = panel.slice(panel.indexOf('appliedPanelLayoutKey = layoutKey;'), panel.indexOf('if (tabOrder.length &&'));
  const apply = () => vm.runInContext('var layoutKey = JSON.stringify(settings.ui.panelLayout);' + sync, b);
  apply();
  apply();
  assert.equal(renders, 1);
  b.settings.ui.panelLayout.quickTabsHidden = ['stats'];
  apply();
  assert.equal(renders, 2);
  assert.equal(target, '[data-le-id="history"] [data-le-move="1"]');
  assert.equal(b.leBodyEl.scrollTop, 140);
  b.layoutEditorModal.hidden = true;
  b.settings.ui.panelLayout.quickTabsHidden = [];
  apply();
  assert.equal(renders, 2);
});

test('Завершение перетаскивания после внешней смены раскладки не возвращает старый порядок (#174)', () => {
  const source = read('content/theme-panel/layout-editor.ts');
  const gesture = source.slice(source.indexOf("handle.addEventListener('pointerdown'"), source.indexOf('row.appendChild(handle)'));
  const handle = new EventTarget(), document = new EventTarget();
  const row = { classList: { add() {}, remove() {} } };
  let attached = true, writes = 0;
  vm.runInNewContext(gesture, {
    handle, document, row, leBodyEl: { contains: item => attached && item === row },
    refreshNudges() {}, syncOrderFromDom() { writes++; }
  });
  const start = () => handle.dispatchEvent(Object.assign(new Event('pointerdown'), { button: 0 }));
  start();
  document.dispatchEvent(new Event('pointerup'));
  assert.equal(writes, 1);
  start();
  attached = false;
  document.dispatchEvent(new Event('pointerup'));
  attached = true;
  document.dispatchEvent(new Event('pointerup'));
  assert.equal(writes, 1);
});

test('Отдельные элементы одной группы можно скрывать и возвращать из разных вкладок (#174)', async () => {
  const { ctx: a, b, local, deliver } = consentTabs();
  const layout = read('content/theme-panel/layout-editor.ts');
  for (const tab of [a, b]) {
    vm.runInContext(layout.slice(layout.indexOf('function updatePanelLayoutSetting'), layout.indexOf('function countVisibleTabs')), tab);
  }
  a.updatePanelLayoutSetting({ quickTabsHidden: ['history'] });
  assert.ok(await a.pendingLocalSettingsWrite);
  b.updatePanelLayoutSetting({ quickTabsHidden: ['stats'] });
  assert.ok(await b.pendingLocalSettingsWrite);
  assert.deepEqual(local.settings.ui.panelLayout.quickTabsHidden, ['history', 'stats']);
  deliver(0);
  deliver(1);
  // В одной вкладке возвращают обе кнопки, в другой скрывают новую.
  a.updatePanelLayoutSetting({ quickTabsHidden: ['history', 'stats', 'bookmarks'] });
  assert.ok(await a.pendingLocalSettingsWrite);
  b.updatePanelLayoutSetting({ quickTabsHidden: [] });
  assert.ok(await b.pendingLocalSettingsWrite);
  assert.deepEqual(local.settings.ui.panelLayout.quickTabsHidden, ['bookmarks']);
});

test('Перестановки разных групп с общим списком порядка сохраняются до onChanged (#174)', async t => {
  const source = read('content/theme-panel/layout-editor.ts');
  const syncOrder = source.slice(source.indexOf('var syncOrderFromDom'), source.indexOf('var refreshNudges'));
  for (const [section, key] of [['features', 'featureSectionsOrder'], ['buttons', 'fastButtonsOrder'], ['features', 'postFeaturesOrder']]) {
    await t.test(key, async () => {
      const { ctx: a, b, local, cloud, second, deliver } = consentTabs();
      const expected = Array.from(a.settings.ui.panelLayout[key]);
      for (const [index, tab] of [a, b].entries()) {
        Object.assign(tab, {
          leCloseBtn: null, leResetBtn: null,
          layoutEditorModal: { querySelectorAll: () => [], addEventListener() {} }
        });
        const groups = [['forumShortcutsEnabled', 'dimReadThreadsEnabled'], ['collapseLongPosts', 'collapseOverquotesEnabled']];
        tab.panel.querySelectorAll = selector => selector === '[data-post-feature-group]' ? groups.map(ids => ({
          dataset: { panelSection: ids[0] },
          querySelectorAll: () => ids.map(featureItem => ({ dataset: { featureItem } }))
        })) : [];
        run(tab, 'content/theme-panel/layout-editor');
        tab.grp = tab.LE_GROUPS[section].filter(group => group.orderKey === key)[index];
        const order = tab.settings.ui.panelLayout[key].filter(id => tab.grp.items.includes(id));
        const first = expected.indexOf(order[0]), secondIndex = expected.indexOf(order[1]);
        [expected[first], expected[secondIndex]] = [order[1], order[0]];
        [order[0], order[1]] = [order[1], order[0]];
        tab.listEl = { querySelectorAll: () => order.map(leId => ({ dataset: { leId } })) };
        vm.runInContext(syncOrder + 'syncOrderFromDom();', tab);
        assert.ok(await tab.pendingLocalSettingsWrite);
      }
      deliver(0);
      deliver(1);
      await second.timers.at(-1)();
      for (const state of [b, local, cloud[0]]) {
        assert.deepEqual(Array.from(state.settings.ui.panelLayout[key]), expected);
      }
    });
  }
});

test('Разные разделы раскладки объединяются до onChanged, явный сброс восстанавливает все разделы (#174)', async () => {
  const { ctx: a, b, local, cloud, second, deliver, writes } = consentTabs();
  for (const tab of [a, b]) {
    Object.assign(tab, {
      leCloseBtn: null, leResetBtn: new EventTarget(), leNoteEl: null, leBodyEl: null,
      layoutEditorModal: { querySelectorAll: () => [], addEventListener() {} }
    });
    run(tab, 'content/theme-panel/layout-editor');
  }
  a.updatePanelLayoutSetting({ quickTabsHidden: ['history'] });
  assert.ok(await a.pendingLocalSettingsWrite);
  b.updatePanelLayoutSetting({ postButtonsHidden: ['postShot'] });
  assert.ok(await b.pendingLocalSettingsWrite);
  deliver(0);
  deliver(1);
  await second.timers.at(-1)();
  for (const state of [b, local, cloud[0]]) {
    assert.deepEqual(Array.from(state.settings.ui.panelLayout.quickTabsHidden), ['history']);
    assert.deepEqual(Array.from(state.settings.ui.panelLayout.postButtonsHidden), ['postShot']);
  }
  a.leResetBtn.dispatchEvent(new Event('click'));
  assert.ok(await a.pendingLocalSettingsWrite);
  assert.deepEqual(local.settings.ui.panelLayout, structuredClone(core.normalizePanelLayout(null)));
  deliver(writes.length - 1);
  assert.equal(b.settings.ui.panelLayout.quickTabsHidden.length, 0);
  a.updatePanelLayoutSetting({ primaryTabsHidden: a.settings.ui.panelLayout.primaryTabsOrder });
  assert.ok(await a.pendingLocalSettingsWrite);
  b.updatePanelLayoutSetting({ quickTabsHidden: b.settings.ui.panelLayout.quickTabsOrder });
  assert.ok(await b.pendingLocalSettingsWrite);
  const layout = local.settings.ui.panelLayout;
  assert.equal(layout.quickTabsHidden.length, layout.quickTabsOrder.length);
  assert.equal(layout.primaryTabsHidden.length, layout.primaryTabsOrder.length - 1);
});

test('Обычная правка до onChanged не отменяет добавление шаблона в другой вкладке (#174)', async () => {
  const { ctx: a, b, local, deliver, writes } = consentTabs();
  a.presets = core.normalizePresetsArray(local.presets);
  b.presets = core.normalizePresetsArray(local.presets);
  const src = read('content/theme-panel/panel-actions-and-backup.ts');
  vm.runInContext(src.slice(0, src.indexOf('// #40 Short Theme')), a);
  await a.savePresetChange(1, { name: 'Зелёная' }, 'Готово');
  b.settings.ui.cardRadius = 19;
  assert.ok(await b.saveStorage());
  assert.equal(local.presets[1]?.name, 'Зелёная');
  assert.ok(!Object.hasOwn(writes[1], 'presets'));
  deliver(0);
  deliver(1);
  assert.equal(b.presets[1]?.name, 'Зелёная');
  assert.equal(b.settings.ui.cardRadius, 19);
});

test('Отказ чтения при удалении шаблона не переносит удаление на следующую правку (#174)', async () => {
  const { b, area, local, writes } = consentTabs();
  const controls = read('content/theme-panel/color-and-preset-controls.ts');
  vm.runInContext(controls.slice(controls.indexOf('function refreshPresets'), controls.indexOf('function renderBuiltins')), b);
  const src = read('content/theme-panel/panel-actions-and-backup.ts');
  vm.runInContext(src.slice(0, src.indexOf('// #40 Short Theme')), b);
  b.presets = core.normalizePresetsArray(local.presets);
  b.selectedPreset = 0;
  const get = area.get;
  area.get = async () => { throw new Error('Storage unavailable'); };
  await b.savePresetChange(0, null, 'Удалён');
  assert.equal(writes.length, 0);
  assert.equal(b.presets[0]?.name, 'Прежняя тема');
  assert.equal(b.selectedPreset, 0);
  area.get = get;
  b.settings.ui.cardRadius = 19;
  assert.ok(await b.saveStorage());
  assert.equal(local.presets[0]?.name, 'Прежняя тема');
});

test('После двух переименований и отказа чтения остаются подтверждённое имя и последний ввод (#174)', async t => {
  for (const firstSaved of [false, true]) {
    await t.test(firstSaved ? 'первая запись прошла' : 'обе записи отклонены', async () => {
      const { b, area, local } = consentTabs();
      const button = new EventTarget(), input = { value: 'Первое имя' };
      b.panel.querySelector = s => s === '[data-rename]' ? button : s === '[data-template-name]' ? input : null;
      const src = read('content/theme-panel/panel-actions-and-backup.ts');
      vm.runInContext(src.slice(0, src.indexOf('// #40 Short Theme')), b);
      b.presets = core.normalizePresetsArray(local.presets);
      b.selectedPreset = 0;
      const get = area.get;
      let reads = 0;
      area.get = async keys => {
        if (++reads === 1 && firstSaved) return get(keys);
        throw new Error('Storage unavailable');
      };
      button.dispatchEvent(new Event('click'));
      const first = b.pendingLocalSettingsWrite;
      const grant = delaySettingsLock(b);
      input.value = 'Второе имя';
      button.dispatchEvent(new Event('click'));
      const second = b.pendingLocalSettingsWrite;
      assert.equal(await first, firstSaved);
      grant();
      assert.equal(await second, false);
      assert.equal(local.presets[0].name, firstSaved ? 'Первое имя' : 'Прежняя тема');
      assert.equal(b.presets[0].name, local.presets[0].name);
      assert.equal(input.value, 'Второе имя');
    });
  }
});

test('Отказ правки шаблона не переносит более поздний выбор к другому слоту (#174)', async () => {
  for (const deleting of [false, true]) {
    const { b, local } = consentTabs();
    const actions = read('content/theme-panel/panel-actions-and-backup.ts');
    const controls = read('content/theme-panel/color-and-preset-controls.ts');
    vm.runInContext(actions.slice(0, actions.indexOf('// #40 Short Theme')), b);
    vm.runInContext(controls.slice(controls.indexOf('function applyPreset(')), b);
    local.presets = core.normalizePresetsArray([{ name: 'А' }, { name: 'Б', theme: { bg: '#00f100' } }]);
    b.replacePanelPresets(local.presets.slice());
    b.selectedPreset = 0;
    const reject = delaySettingsLock(b);
    const change = b.savePresetChange(0, deleting ? null : { ...b.presets[0], name: 'А1' }, 'Готово');
    const allow = delaySettingsLock(b);
    b.selectedPreset = deleting ? 0 : 1;
    b.applyPreset(b.presets[b.selectedPreset]);
    const applied = b.pendingLocalSettingsWrite;
    reject(false);
    await change;
    allow();
    assert.ok(await applied);
    assert.equal(local.settings.customTheme.bg, '#00f100');
    assert.equal(b.presets[b.selectedPreset]?.name, 'Б');
    assert.equal(b.selectedPreset, 1);
  }
});

test('Одинаковое удаление в двух вкладках не возвращает шаблон в панель после конфликта (#174)', async () => {
  const { b, local, writes, second } = consentTabs();
  const src = read('content/theme-panel/panel-actions-and-backup.ts');
  vm.runInContext(src.slice(0, src.indexOf('// #40 Short Theme')), b);
  b.presets = core.normalizePresetsArray([{ name: 'Та же тема' }]);
  b.gradient = core.normalizeGradient(local.gradient);
  local.presets = [];
  await b.savePresetChange(0, null, 'Удалён');
  assert.equal(writes.length, 0);
  assert.equal(b.presets.length, 0);
  assert.match(second.status.at(-1), /изменился в другой вкладке/);
});

test('После удаления в соседней вкладке выделение не переходит к чужому шаблону по номеру слота (#174)', async () => {
  const { ctx: a, b, local, deliver, writes } = consentTabs();
  const button = new EventTarget();
  b.panel.querySelector = s => s === '[data-delete]' ? button : null;
  const src = read('content/theme-panel/panel-actions-and-backup.ts');
  vm.runInContext(src.slice(0, src.indexOf('// #40 Short Theme')), b);
  b.presets = core.normalizePresetsArray(['А', 'Б', 'В'].map(name => ({ name })));
  b.selectedPreset = 1;
  a.presets = b.presets.slice(1);
  assert.ok(await writeAppearanceSnapshot(a));
  deliver(0);
  assert.equal(b.presets[b.selectedPreset]?.name, 'Б');
  a.presets = a.presets.slice(1);
  assert.ok(await writeAppearanceSnapshot(a));
  deliver(1);
  assert.equal(b.selectedPreset, -1);
  button.dispatchEvent(new Event('click'));
  await flush();
  assert.equal(writes.length, 2);
  assert.equal(local.presets[0].name, 'В');
});

test('Правка шаблонов в очереди заметки сохраняет чужие слоты и отклоняет конфликт (#174)', async t => {
  const full = ['А', 'Б', 'В', 'Г', 'Д'];
  for (const [action, current, expected, before = ['А']] of [
    ['save', ['А', 'Б'], ['А', 'Б', 'Моя']],
    ['rename', ['А', 'Б'], ['Моя', 'Б']],
    ['delete', ['А', 'Б'], ['Б']],
    ['rename', ['Б'], null],
    ['delete', ['Б'], null],
    ['delete', ['А', 'В'], null, ['А', 'А', 'В']],
    ['delete', ['А', 'А', 'В'], null, ['А', 'В']],
    ['save', full, null],
    ['save', ['А', 'Б', 'В', 'Г', 'Е'], ['Моя', 'Б', 'В', 'Г', 'Е'], full],
    ['save', ['Е', 'Б', 'В', 'Г', 'Д'], null, full]
  ]) await t.test(action + ' / ' + current.join(' '), async () => {
    const { ctx: a, b, local, second, cloud, writes, deliver } = consentTabs();
    const button = new EventTarget(), input = { value: 'Моя' };
    b.panel.querySelector = s => s === '[data-' + action + ']' ? button : s === '[data-template-name]' ? input : null;
    b.getTheme = () => b.settings.customTheme;
    const src = read('content/theme-panel/panel-actions-and-backup.ts');
    vm.runInContext(src.slice(0, src.indexOf('// #40 Short Theme')), b);
    b.presets = core.normalizePresetsArray(before.map(name => ({ name })));
    a.presets = core.normalizePresetsArray(current.map(name => ({ name })));
    a.settings.ui.compactFeedEnabled = true;
    assert.ok(await writeAppearanceSnapshot(a));
    const note = b.saveUserNote('bob', 'Первая');
    const release = delaySettingsLock(b);
    button.dispatchEvent(new Event('click'));
    const editing = b.pendingLocalSettingsWrite;
    await note;
    release();
    assert.equal(await editing, Boolean(expected));
    for (let i = 0; i < writes.length; i++) deliver(i);
    if (expected) {
      if (action !== 'delete') assert.equal(b.presets[b.selectedPreset].name, 'Моя');
    } else {
      assert.equal(writes.length, 2);
      assert.match(second.status.at(-1), /изменился в другой вкладке/);
      assert.equal(input.value, 'Моя');
    }
    await second.timers.at(-1)();
    for (const state of [b, local, cloud[0]]) {
      assert.deepEqual(Array.from(state.presets, p => p.name), expected || current);
      assert.equal(state.settings.ui.compactFeedEnabled, true);
      assert.equal(state.settings.ui.userNotes.bob, 'Первая');
    }
  });
});

test('Во время записи заметки изменение угла сохраняет цвет и включение градиента другой вкладки (#174)', async () => {
  const { ctx: a, b, local, deliver } = consentTabs();
  a.gradient = core.normalizeGradient({ enabled: true, color: '#123456' });
  assert.equal(await a.saveStorage(), true);
  const note = b.saveUserNote('bob', 'Первая');
  const release = delaySettingsLock(b);
  b.gradient.angle = 99;
  const edit = b.saveStorage();
  await note;
  release();
  assert.equal(await edit, true);
  for (const i of [0, 1, 2]) deliver(i);
  assert.deepEqual(local.gradient, { ...a.gradient, angle: 99 });
  assert.deepEqual(structuredClone(b.gradient), local.gradient);
});

test('Облако получает последнюю успешную запись при пересечении заметки и настройки (#176)', async t => {
  for (const overlap of [true, false]) for (const result of ['отказ', 'успех', 'отзыв', 'другая вкладка']) {
    await t.test(`${overlap ? 'в очереди' : 'по очереди'} / ${result}`, async () => {
      const { ctx: a, b, area, second, local, writes, cloud, toggle, timers, deliver } = consentTabs();
      const gate = Promise.withResolvers();
      area.beforeWrite = () => gate.promise;
      const first = b.saveUserNote('bob', 'Первая');
      await flush();
      assert.equal(writes.length, 1);
      if (!overlap) {
        gate.resolve();
        await first;
      }
      const release = delaySettingsLock(b);
      b.settings = core.normalizeSettings(b.settings);
      b.settings.ui.compactFeedEnabled = true;
      const next = b.saveStorage();
      gate.resolve();
      await first;
      assert.equal(b.settings.ui.compactFeedEnabled, true);
      if (result !== 'успех') area.beforeWrite = () => { throw new Error('disk full'); };
      release();
      assert.equal(await next, result === 'успех');
      area.beforeWrite = null;
      deliver(0);
      if (result === 'успех') deliver(1);
      assert.equal(b.settingsStorageUpdatedAt, local.settings.storageUpdatedAt);
      if (result === 'отзыв') await toggle(false);
      if (result === 'другая вкладка') {
        a.settings.ui.userNotes.alice = 'Вторая';
        assert.equal(await a.saveStorage('alice'), true);
      }
      for (const send of [...second.timers, ...timers].filter(Boolean)) await send();
      assert.equal(cloud.length, result === 'отзыв' ? 0 : 1);
      assert.equal(writes.filter(write => write.cloudAck).length, cloud.length);
      if (result === 'отзыв') return;
      assert.equal(cloud[0].settings.ui.compactFeedEnabled, result === 'успех');
      assert.equal(cloud[0].settings.ui.userNotes.bob, 'Первая');
      if (result === 'другая вкладка') assert.equal(cloud[0].settings.ui.userNotes.alice, 'Вторая');
      assert.equal(cloud[0].settings.storageUpdatedAt, local.settings.storageUpdatedAt);
      assert.equal(local.cloudAck, local.settings.cloudWriteId);
    });
  }
});

test('Успешный ответ sync подтверждается при отказе следующей локальной записи (#176)', async () => {
  const { b, area, local, second, writes } = consentTabs();
  const sending = Promise.withResolvers();
  b.chrome.storage.sync.set = () => sending.promise;
  await b.saveUserNote('bob', 'Уже отправлена');
  const confirming = second.timers.at(-1)();
  await flush();
  const gate = Promise.withResolvers();
  area.beforeWrite = () => gate.promise;
  b.settings.ui.compactFeedEnabled = true;
  const next = b.saveStorage();
  await flush();
  sending.resolve();
  await flush();
  area.beforeWrite = null;
  gate.reject(new Error('disk full'));
  assert.equal(await next, false);
  await confirming;
  assert.equal(local.cloudAck, local.settings.cloudWriteId);
  assert.equal(writes.filter(write => write.cloudAck).length, 1);
});

test('Отказ первой записи не отправляет её заметку, подтверждённая ревизия не уходит дважды (#176)', async () => {
  for (const failBoth of [false, true]) {
    const { b, area, second, local, cloud, writes } = consentTabs();
    const gate = Promise.withResolvers();
    area.beforeWrite = () => gate.promise;
    const first = b.saveUserNote('bob', 'Отклонена');
    await flush();
    const release = delaySettingsLock(b);
    b.settings = core.normalizeSettings(b.settings);
    b.settings.ui.compactFeedEnabled = true;
    const next = b.saveStorage();
    gate.reject(new Error('disk full'));
    await first;
    if (!failBoth) area.beforeWrite = null;
    release();
    assert.equal(await next, !failBoth);
    assert.equal(b.settingsStorageUpdatedAt, local.settings.storageUpdatedAt);
    assert.equal(local.settings.ui.userNotes?.bob, undefined);
    for (const send of second.timers.filter(Boolean)) {
      await send();
      await send();
    }
    assert.equal(cloud.length, failBoth ? 0 : 1);
    assert.equal(writes.filter(write => write.cloudAck).length, cloud.length);
    if (!failBoth) {
      assert.equal(cloud[0].settings.ui.compactFeedEnabled, true);
      assert.deepEqual(cloud[0].settings.ui.userNotes, {});
      assert.equal(local.cloudAck, local.settings.cloudWriteId);
    }
  }
});

test('Две заметки из разных вкладок уходят в sync с первой попытки при обычной и поздней доставке событий (#171)', async t => {
  const cases = [
    { name: 'обычная доставка', earlyFirst: true },
    { name: 'оба события после записи' },
    { name: 'таймер между событиями', lateSecond: true },
    { name: 'отзыв согласия', revoke: true }
  ];
  for (const { name, earlyFirst, lateSecond, revoke } of cases) {
    await t.test(name, async () => {
      const { ctx, local, second, writes, timers, cloud, toggle } = cloudSyncTabs();
      const listeners = [listenForLocalWrites(ctx), listenForLocalWrites(second.ctx)];
      const before = structuredClone(local.settings);
      const deliver = index => {
        const previous = index === 0 ? before : writes[index - 1].settings;
        for (const listener of listeners) listener(writes[index], previous);
      };
      // Переключатель и заметка — разные действия пользователя.
      second.ctx.settings.ui.compactFeedEnabled = !before.ui.compactFeedEnabled;
      assert.equal(await second.ctx.saveStorage(), true);
      deliver(0);
      ctx.settings.ui.userNotes.alice = 'Первая';
      assert.equal(await ctx.saveStorage('alice'), true);
      if (earlyFirst) deliver(1);
      second.ctx.settings.ui.userNotes.bob = 'Вторая';
      assert.equal(await second.ctx.saveStorage('bob'), true);
      const expected = { alice: 'Первая', bob: 'Вторая' };
      assert.deepEqual(local.settings.ui.userNotes, expected);
      if (!earlyFirst) deliver(1);
      if (!lateSecond) deliver(2);
      // При отзыве в A таймер B ещё не получил событие отключения.
      if (revoke) await toggle(false);
      for (const send of [...timers, ...second.timers].filter(Boolean)) await send();
      if (lateSecond) deliver(2);
      if (revoke) {
        assert.equal(cloud.length, 0);
        assert.equal(local.cloudAck, undefined);
        assert.deepEqual(local.settings.ui.userNotes, expected);
        return;
      }
      assert.equal(cloud.length, 1);
      assert.deepEqual(cloud[0].settings.ui.userNotes, expected);
      assert.equal(cloud[0].settings.storageUpdatedAt, local.settings.storageUpdatedAt);
      assert.ok(local.settings.cloudWriteId);
      assert.equal(local.cloudAck, local.settings.cloudWriteId);
      for (const tab of [ctx, second.ctx]) {
        assert.equal(tab.settingsStorageUpdatedAt, local.settings.storageUpdatedAt);
        assert.deepEqual(structuredClone(tab.settings.ui.userNotes), expected);
        assert.equal(tab.settings.ui.compactFeedEnabled, !before.ui.compactFeedEnabled);
      }
    });
  }
});

test('Обычное событие другой вкладки во время и после записи не стирает заметку при следующем сохранении (#169)', async () => {
  for (const pending of [true, false]) {
    const { ctx, local, second, writes, timers, cloud } = cloudSyncTabs();
    const deliver = listenForLocalWrites(ctx);
    ctx.notePopover = { querySelector: () => null };
    ctx.getCurrentSessionUsername = () => '';
    run(ctx, 'content/post-enhancements', 'content/theme-panel/user-notes');
    ctx.applyPostEnhancements = () => {};
    const before = structuredClone(local.settings);
    second.ctx.settings.ui.userNotes.bob = 'Соседняя';
    assert.equal(await second.ctx.saveStorage('bob'), true);

    const release = delaySettingsLock(ctx);
    const saving = ctx.saveUserNote('alice', 'Моя');
    await flush();
    if (pending) deliver(writes[0], before);
    release();
    await saving;
    const expected = { bob: 'Соседняя', alice: 'Моя' };
    assert.deepEqual(local.settings.ui.userNotes, expected);
    if (!pending) deliver(writes[0], before);
    deliver(writes[1], writes[0].settings);
    await flush();
    assert.deepEqual(structuredClone(ctx.settings.ui.userNotes), expected);

    ctx.settings.ui.compactFeedEnabled = true;
    assert.equal(await ctx.saveStorage(), true);
    assert.deepEqual(local.settings.ui.userNotes, expected);
    for (const send of timers.filter(Boolean)) await send();
    assert.equal(cloud.length, 1);
    assert.deepEqual(cloud[0].settings.ui.userNotes, expected);
    assert.equal(local.cloudAck, local.settings.cloudWriteId);
  }
});

test('Позднее событие соседней вкладки не отменяет отправку при явном включении облака (#169)', async () => {
  const { ctx, local, second, input, timers, writes, cloud } = cloudSyncTabs();
  const deliver = listenForLocalWrites(ctx);
  local.settings.ui.cloudSyncEnabled = ctx.settings.ui.cloudSyncEnabled = second.ctx.settings.ui.cloudSyncEnabled = false;
  const before = structuredClone(local.settings);
  second.ctx.settings.ui.userNotes = { bob: 'Свежая' };
  await second.ctx.saveStorage('bob');
  ctx.settingsStorageUpdatedAt = local.settings.storageUpdatedAt + 1;
  const release = delaySettingsLock(ctx);
  input.checked = true;
  const saved = ctx.saveCloudSyncChoice(input);
  deliver(writes[0], before);
  release();
  await saved;
  deliver(writes[1], writes[0].settings);
  for (const send of timers.filter(Boolean)) await send();
  assert.equal(cloud.length, 1);
  assert.equal(cloud[0].settings.ui.userNotes.bob, 'Свежая');
  assert.equal(local.cloudAck, local.settings.cloudWriteId);
});

test('Правка после переключения облака не возвращает устаревшие заметки до onChanged (#169)', async () => {
  const { ctx, local, second, toggle } = cloudSyncTabs();
  second.ctx.settings.ui.userNotes = { bob: 'Свежая' };
  await second.ctx.saveStorage('bob');
  await toggle(false);
  ctx.settings.ui.compactFeedEnabled = true;
  await ctx.saveStorage();
  assert.equal(local.settings.ui.userNotes.bob, 'Свежая');
  assert.equal(local.settings.ui.cloudSyncEnabled, false);
  assert.equal(local.settings.ui.compactFeedEnabled, true);
});

test('Быстрая правка во время переключения не затирает заметки соседней вкладки (#169)', async () => {
  for (const editNote of [false, true]) {
    const { ctx, local, second, input } = cloudSyncTabs();
    second.ctx.settings.ui.userNotes = { bob: 'Свежая' };
    await second.ctx.saveStorage('bob');
    const release = delaySettingsLock(ctx);
    input.checked = false;
    const toggle = ctx.saveCloudSyncChoice(input);
    const queued = delaySettingsLock(ctx);
    ctx.settings = core.normalizeSettings(ctx.settings);
    if (editNote) ctx.settings.ui.userNotes.alice = 'Другая';
    else ctx.settings.ui.compactFeedEnabled = true;
    const next = ctx.saveStorage(editNote ? 'alice' : undefined);
    release();
    await toggle;
    queued();
    await next;
    assert.equal(local.settings.ui.cloudSyncEnabled, false);
    assert.equal(local.settings.ui.userNotes.bob, 'Свежая');
    if (editNote) assert.equal(local.settings.ui.userNotes.alice, 'Другая');
    else assert.equal(local.settings.ui.compactFeedEnabled, true);
  }
});

test('До onChanged соседняя правка не включает облако и не отправляет заметку по таймеру (#169)', async () => {
  const { local, cloud, second, toggle } = cloudSyncTabs();
  await toggle(false);
  second.ctx.settings.ui.userNotes = { bob: 'Только здесь' };
  assert.equal(await second.ctx.saveStorage('bob'), true);
  assert.equal(second.ctx.settings.ui.cloudSyncEnabled, false);
  second.ctx.settings.ui.compactFeedEnabled = true;
  assert.equal(await second.ctx.saveStorage(), true);
  for (const send of second.timers.filter(Boolean)) await send();
  assert.equal(cloud.length, 0);
  assert.equal(local.settings.ui.cloudSyncEnabled, false);
  assert.equal(second.ctx.settings.ui.cloudSyncEnabled, false);
  assert.equal(local.settings.ui.compactFeedEnabled, true);
  assert.equal(local.settings.ui.userNotes.bob, 'Только здесь');
  assert.equal(local.settings.ui.sevenTvEnabled, true);
});

test('Позднее событие об отключении облака не стирает заметку в панели до и после записи (#169)', async () => {
  for (const pending of [true, false]) {
    const { second: { ctx }, local, writes, toggle } = cloudSyncTabs();
    const deliver = listenForLocalWrites(ctx);
    const before = structuredClone(local.settings);
    await toggle(false);
    ctx.settings.ui.userNotes = { bob: 'Новая' };
    const release = delaySettingsLock(ctx);
    const saving = ctx.saveStorage('bob');
    await flush();
    if (pending) deliver(writes[0], before);
    release();
    assert.equal(await saving, true);
    if (!pending) deliver(writes[0], before);
    deliver(writes[1], writes[0].settings);
    await flush();
    assert.equal(local.settings.ui.userNotes.bob, 'Новая');
    assert.equal(ctx.settings.ui.userNotes.bob, 'Новая');
    assert.equal(ctx.settings.ui.cloudSyncEnabled, false);
  }
});

test('Отключение облака сохраняет свежую заметку и отменяет отложенную отправку другой вкладки (#169)', async () => {
  const { local, cloud, second, timers, toggle } = cloudSyncTabs();
  second.ctx.settings.ui.userNotes = { bob: 'Свежая' };
  await second.ctx.saveStorage('bob');
  await toggle(false);
  await second.timers.at(-1)();
  assert.equal(cloud.length, 0);
  assert.equal(local.settings.ui.userNotes.bob, 'Свежая');
  delete local.settings.ui.sevenTvEnabled;
  await toggle(true);
  await timers.at(-1)();
  assert.equal(cloud.length, 1);
  assert.equal(cloud[0].settings.ui.userNotes.bob, 'Свежая');
  assert.equal('sevenTvEnabled' in cloud[0].settings.ui, false);
  assert.equal(core.normalizeSettings(local.settings).ui.sevenTvEnabled, false);
});

test('Таймер, сработавший во время отключения облака, проверяет согласие после очереди (#169)', async () => {
  const { local, cloud, second, toggle } = cloudSyncTabs();
  second.ctx.settings.ui.userNotes = { bob: 'Только здесь' };
  await second.ctx.saveStorage('bob');
  const release = delaySettingsLock(second.ctx);
  const disabling = toggle(false);
  const sending = second.timers.at(-1)();
  await disabling;
  assert.equal(cloud.length, 0);
  release();
  await sending;
  assert.equal(cloud.length, 0);
  assert.equal(local.cloudAck, undefined);
  assert.equal(local.settings.ui.userNotes.bob, 'Только здесь');
});

test('Ожидающее восстановление не заменяет свежую заметку из другой вкладки (#166)', async () => {
  const { ctx, local, writes } = backupImportContext();
  local.settings.ui.cloudSyncEnabled = true;
  installCloudRestore(ctx, { settings: { storageUpdatedAt: 456, ui: { cloudSyncEnabled: true } } });
  const release = delaySettingsLock(ctx);
  const saving = ctx.restoreCloudSettings(false);
  await flush();
  local.settings.storageUpdatedAt = 789;
  local.settings.ui.userNotes = { bob: 'Из другой вкладки' };
  release();
  assert.equal(await saving, false);
  assert.equal(writes.length, 0);
  assert.equal(local.settings.ui.userNotes.bob, 'Из другой вкладки');
});

test('Отзыв 7TV во время ожидания очереди не позволяет импорту вернуть согласие (#168)', async () => {
  const { ctx, local, file, writes, status, restore } = backupImportContext();
  local.settings.ui.sevenTvEnabled = file.settings.ui.sevenTvEnabled = true;
  const release = delaySettingsLock(ctx);
  await restore();
  delete local.settings.ui.sevenTvEnabled;
  release();
  await flush();
  assert.equal(writes.length, 0);
  assert.match(status.at(-1), /Выбор 7TV изменился/);
});

test('Изменение шаблонов в очереди настроек отменяет весь импорт, включая избранное (#170)', async () => {
  const added = { id: 'later', name: 'Другой', body: 'Позже' };
  for (const change of [list => [...list, added], list => [{ ...list[0], body: 'Правка' }], () => []]) {
    for (const favorites of [true, false]) {
      const { ctx, local, file, button, writes, status, restore } = backupImportContext();
      const data = favorites
        ? JSON.parse(core.exportFullBackup(file.settings, file.gradient, file.presets, file.templates, file.sevenTvFavorites))
        : { ...file, templates: [], sevenTvFavorites: [] };
      const release = delaySettingsLock(ctx);
      await restore(data);
      assert.equal(button.disabled, true);
      local.templates = change(local.templates);
      const expected = structuredClone(local);
      release();
      await flush();
      assert.equal(writes.length, 0);
      assert.deepEqual(local, expected);
      assert.match(status.at(-1), /Шаблоны изменились/);
      assert.equal(button.disabled, false);
    }
  }
});

test('Без раздела шаблонов импорт сохраняет правку из другой вкладки, сделанную в очереди (#170)', async () => {
  const { ctx, local, file, key, writes, restore } = backupImportContext();
  delete file.templates;
  const release = delaySettingsLock(ctx);
  await restore();
  local.templates = [{ ...local.templates[0], body: 'Правка' }];
  release();
  await flush();
  assert.equal(writes.length, 1);
  assert.equal('templates' in writes[0], false);
  assert.equal(local.templates[0].body, 'Правка');
  assert.equal(local.settings.ui.compactFeedEnabled, true);
  assert.deepEqual(local[key].map(item => item.name), ['Local', 'Imported']);
});

function templateEditorFixture() {
  const fixture = backupImportContext(), { ctx } = fixture;
  ctx.window = new EventTarget();
  ctx.document = new EventTarget();
  run(ctx, 'content/theme-panel/composer-templates');
  const fields = { '[data-ct-name]': { value: 'Новый', focus() {} }, '[data-ct-body]': { value: 'Текст' }, '[data-ct-status]': {} };
  ctx.composerTemplatesPopover = { isConnected: true, querySelector: key => fields[key] };
  return { ...fixture, fields };
}

test('Редактор дожидается импорта и добавляет шаблон к восстановленному списку (#170)', async () => {
  const { ctx, local, writes, file } = templateEditorFixture();
  const release = delaySettingsLock(ctx);
  const saving = ctx.saveComposerTemplateFromForm();
  await flush();
  assert.equal(writes.length, 0);
  local.templates = file.templates;
  release();
  await saving;
  assert.equal(writes.length, 1);
  assert.deepEqual(local.templates.map(item => item.body), ['После', 'Текст']);
  assert.deepEqual(structuredClone(ctx.composerTemplates), local.templates);
});

test('Запоздалые события импорта и редактора не скрывают добавленный шаблон (#170)', async () => {
  const { ctx, local, writes, file } = templateEditorFixture();
  const deliver = listenForLocalWrites(ctx);
  local.templates = file.templates;
  await ctx.saveComposerTemplateFromForm();
  deliver({ templates: file.templates, meta: { tabId: 'other', keys: ['templates'] } });
  deliver(writes[0]);
  assert.deepEqual(local.templates.map(item => item.body), ['После', 'Текст']);
  assert.deepEqual(structuredClone(ctx.composerTemplates), local.templates);
});

test('Если импорт заменил редактируемый шаблон, прежняя форма не затирает его и сохраняет ввод (#170)', async () => {
  for (const removed of [true, false]) {
    const { ctx, local, writes, fields } = templateEditorFixture();
    ctx.startEditingComposerTemplate('one');
    fields['[data-ct-body]'].value = 'Ввод из редактора';
    local.templates = removed ? [] : [{ ...local.templates[0], body: 'Импорт' }];
    ctx.composerTemplates = structuredClone(local.templates);
    await ctx.saveComposerTemplateFromForm();
    assert.equal(writes.length, 0);
    assert.equal(fields['[data-ct-body]'].value, 'Ввод из редактора');
    assert.match(fields['[data-ct-status]'].textContent, /изменился/);
    assert.equal(ctx.composerTemplatesPopover.inert, false);
  }
});

test('При отказе хранилища редактор не удаляет шаблон и не показывает успех (#170)', async () => {
  const { ctx, local, area, fields } = templateEditorFixture();
  area.set = async () => { throw new Error('QUOTA_BYTES'); };
  assert.equal(await ctx.persistComposerTemplates('one', null), false);
  assert.equal(ctx.composerTemplates.length, 1);
  assert.deepEqual(ctx.composerTemplates, local.templates);
  assert.match(fields['[data-ct-status]'].textContent, /Не удалось/);
  assert.equal(ctx.composerTemplatesPopover.inert, false);
});

test('Облако игнорирует выбор 7TV на чужом устройстве и при первой установке (#160)', async () => {
  for (const before of [true, false, undefined]) {
    const { ctx, local } = backupImportContext();
    if (before === undefined) {
      delete local.settings;
      ctx.settings = core.normalizeSettings(null);
      ctx.settingsStorageUpdatedAt = 0;
    } else {
      Object.assign(local.settings.ui, { cloudSyncEnabled: true, sevenTvEnabled: before });
    }
    installCloudRestore(ctx, { settings: { storageUpdatedAt: 456, ui: { cloudSyncEnabled: true, sevenTvEnabled: !before, cardRadius: 19 } } });
    assert.equal(await ctx.restoreCloudSettings(before === undefined), true);
    assert.equal(local.settings.ui.cardRadius, 19);
    assert.equal(local.settings.ui.sevenTvEnabled, before === true);
  }
});

function musicPanelControl(ctx, key, value) {
  const range = key === 'profileMusicVolume';
  const control = Object.assign(new EventTarget(), {
    dataset: range ? { uiRange: key } : { uiToggle: key }, value: String(value), checked: value
  });
  ctx.panel.querySelectorAll = sel => sel === (range ? '[data-ui-range]' : '[data-ui-toggle]') ? [control] : [];
  ctx.syncProfilePageEnhancements = ctx.updateProfileMusicVolume = () => {};
  run(ctx, 'content/theme-panel/panel-ui-settings-controls');
  control.dispatchEvent(new Event(range ? 'input' : 'change'));
  return ctx.pendingLocalSettingsWrite;
}

function volumeWorkerFixture({ ctx, area }) {
  const local = {
    async get() { return { exboQrSettings: (await area.get(['settings'])).settings }; },
    async set({ exboQrSettings, forumPlusWriteMeta }) {
      return area.set({ settings: exboQrSettings, meta: { ...forumPlusWriteMeta, keys: ['settings'] } });
    }
  };
  const worker = vm.createContext({ chrome: { runtime: { id: 'test' }, storage: { local } }, setTimeout: setImmediate });
  const code = read('../../background.js');
  vm.runInContext(code.slice(0, code.indexOf('function handleModuleSelection')), worker);
  const forum = { id: 'test', url: 'https://forum.exbo.net/u/example' };
  const send = (msg, sender = forum) => new Promise(resolve => worker.handleProfileVolume(msg, sender, resolve));
  ctx.chrome.runtime.sendMessage = msg => {
    assert.equal(msg.type, 'FP_SAVE_PROFILE_VOLUME');
    assert.ok(JSON.stringify(msg).length < 256);
    return send(msg);
  };
  return { worker, send };
}

test('Серия движений ползунка до нуля сохраняется одной фоновой записью без замены заметки (#203)', async () => {
  const fixture = cloudSyncTabs();
  const { ctx, local, writes, timers } = fixture;
  const { worker } = volumeWorkerFixture(fixture);
  const image = 'data:image/gif;base64,' + 'A'.repeat(2_000_000);
  Object.assign(local.settings.ui, { bgImageUrl: image, profileMusicVolume: 32, profileMusicEnabled: true });
  ctx.settings = core.normalizeSettings(local.settings);
  ctx.confirmedPanelBase = ctx.capturePanelBase(ctx.settings);
  const pending = [];
  for (let volume = 31; volume >= 0; volume--) {
    pending.push(musicPanelControl(ctx, 'profileMusicVolume', volume));
    assert.equal(ctx.settings.ui.profileMusicVolume, volume);
  }
  assert.equal(writes.length, 0);
  local.settings.ui.userNotes = { bob: 'из соседней вкладки' };
  local.settings.ui.profileMusicEnabled = false;
  local.settings.cloudWriteId = 'note';
  await worker.moduleSelectionQueue;
  assert.ok((await Promise.all(pending)).every(Boolean));
  assert.equal(writes.length, 1);
  assert.equal(writes[0].meta.writeId, 'test:32');
  assert.equal(local.settings.storageUpdatedAt, 123);
  assert.equal(local.settings.cloudWriteId, 'note');
  assert.equal(local.settings.ui.bgImageUrl.length, image.length);
  for (const { ui } of [ctx.settings, local.settings]) {
    assert.equal(ui.userNotes.bob, 'из соседней вкладки');
    assert.equal(ui.profileMusicVolume, 0);
    assert.equal(ui.profileMusicEnabled, false);
  }
  assert.equal(ctx.pendingLocalOnlyWrite, null);
  // Для всех движений приходит одна квитанция. Следующее событие другой
  // вкладки с той же меткой должно менять громкость.
  const notify = listenForLocalWrites(ctx);
  notify({ meta: writes[0].meta });
  assert.equal(ctx.pendingMusicWrites.size, 0);
  assert.equal(ctx.pendingVolumeConfirmations.size, 0);
  const later = structuredClone(local.settings);
  later.ui.profileMusicVolume = 19;
  notify({ settings: later, meta: { tabId: 'other', writeId: 'other:1', keys: ['settings'] } }, local.settings);
  assert.equal(ctx.settings.ui.profileMusicVolume, 19);
  assert.equal(timers.length, 0);
});

test('Закрытие вкладки не прерывает запись громкости, очередь разделяет вкладки и правки (#203)', async () => {
  const fixture = cloudSyncTabs();
  const { worker, send } = volumeWorkerFixture(fixture);
  const msg = (tabId, volume) => ({ volume, writeMeta: { tabId, writeId: tabId + ':' + volume } });
  assert.equal(await send(msg('a', 100), { id: 'other', url: 'https://forum.exbo.net/' }), false);
  assert.equal(await send(msg('a', 101)), false);
  assert.equal(await send(msg('a', -1)), false);
  assert.equal(await send(msg('a', '0')), false);
  assert.equal(await send({ volume: 0 }), false);
  assert.equal(fixture.writes.length, 0);
  worker.handleProfileVolume(msg('a', 9), { id: 'test', url: 'https://forum.exbo.net/' }, () => { throw Error('closed'); });
  const other = send(msg('b', 8));
  worker.moduleSelectionQueue = worker.moduleSelectionQueue.then(() => {
    assert.equal(fixture.local.settings.ui.profileMusicVolume, 8);
    fixture.local.settings.ui.profileMusicHistory = true;
  });
  const last = send(msg('b', 0));
  assert.ok(await other);
  assert.ok(await last);
  assert.deepEqual(fixture.writes.map(w => w.settings.ui.profileMusicVolume), [9, 8, 0]);
  assert.equal(fixture.local.settings.ui.profileMusicHistory, true);
});

test('Облако дожидается фоновой записи громкости, даже если изменились заметки (#203)', async () => {
  const fixture = cloudSyncTabs();
  const { ctx, local, timers, cloud } = fixture;
  volumeWorkerFixture(fixture);
  local.cloudAck = local.settings.cloudWriteId = 'confirmed';
  installCloudRestore(ctx, { settings: { storageUpdatedAt: 456, ui: {
    cloudSyncEnabled: true, profileMusicVolume: 88, userNotes: { user: 'новая' }
  } } });
  const changing = musicPanelControl(ctx, 'profileMusicVolume', 0);
  const restoring = ctx.restoreCloudSettings(false);
  assert.ok(await changing);
  assert.ok(await restoring);
  for (const { ui } of [ctx.settings, local.settings]) {
    assert.equal(ui.userNotes.user, 'новая');
    assert.equal(ui.profileMusicVolume, 0);
  }
  assert.equal(local.settings.storageUpdatedAt, 456);
  assert.equal(timers.length, 0);
  assert.equal(cloud.length, 0);
});

test('Отказ фоновой записи возвращает громкость и не блокирует следующий ввод (#203)', async () => {
  const fixture = cloudSyncTabs();
  const { ctx, area, local } = fixture;
  volumeWorkerFixture(fixture);
  ctx.document = { querySelector: () => null };
  local.settings.ui.profileMusicVolume = 13;
  const save = area.set;
  area.set = async () => { throw Error('QUOTA_BYTES'); };
  assert.equal(await musicPanelControl(ctx, 'profileMusicVolume', 0), false);
  assert.equal(ctx.settings.ui.profileMusicVolume, 13);
  assert.equal(ctx.pendingMusicWrites.size, 0);
  assert.equal(ctx.pendingVolumeConfirmations.size, 0);
  area.set = save;
  assert.ok(await musicPanelControl(ctx, 'profileMusicVolume', 4));
  assert.equal(local.settings.ui.profileMusicVolume, 4);
});

test('Автоотключение зимнего режима не затирает местный выбор другой вкладки с той же меткой (#204)', async () => {
  for (const [key, value] of [['profileMusicEnabled', false], ['profileMusicVolume', 0], ['profileMusicHistory', false]]) {
    const { ctx: a, second: { ctx: b }, local, writes } = cloudSyncTabs();
    Object.assign(local.settings.ui, {
      profileMusicEnabled: true, profileMusicVolume: 70, profileMusicHistory: true, cloudSyncEnabled: false,
      newYearMode: true, extensionTheme: 'newyear', newYearAutoStopJan11: true
    });
    for (const tab of [a, b]) {
      tab.settings = core.normalizeSettings(local.settings);
      tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
    }
    a.core = { ...core, getNewYearCountdown: () => ({ isHolidaySeason: false }) };
    installCloudRestore(a, {});
    const grant = delaySettingsLock(a);
    const pending = a.restoreStartupSettings(structuredClone(local), a.stopExpiredNewYearMode(a.settings.ui));
    await flush();
    assert.ok(await musicPanelControl(b, key, value));
    grant();
    await pending;
    assert.deepEqual(writes.map(({ settings }) => [settings.storageUpdatedAt, settings.ui[key], settings.ui.newYearMode]),
      [[123, value, true], [123, value, false]]);
    assert.equal(local.settings.ui.extensionTheme, 'classic');
  }
});

test('Отказ заметки не снимает защиту от поздних событий громкости и тумблеров музыки (#175)', async () => {
  for (const [key, value] of [['profileMusicEnabled', false], ['profileMusicVolume', 0], ['profileMusicHistory', false]]) {
    const fixture = cloudSyncTabs();
    const { ctx: a, second: { ctx: b }, area, local, writes } = fixture;
    volumeWorkerFixture({ ctx: b, area });
    Object.assign(local.settings.ui, { profileMusicEnabled: true, profileMusicVolume: 20, profileMusicHistory: true });
    const original = structuredClone(local.settings);
    for (const tab of [a, b]) {
      tab.settings = core.normalizeSettings(local.settings);
      tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
    }
    const notify = listenForLocalWrites(b);
    assert.ok(await musicPanelControl(a, 'profileMusicVolume', 12));
    assert.ok(await musicPanelControl(b, key, value));
    b.document = { querySelector: () => null };
    area.set = async () => { throw Error('QUOTA_BYTES'); };
    b.settings.ui.userNotes = { bob: 'tmp' };
    assert.equal(await b.saveStorage('bob'), false);
    assert.equal(b.settings.ui[key], value);
    notify(writes[0], original);
    assert.equal(b.settings.ui[key], value);
    notify(writes[1], writes[0].settings);
    assert.equal(b.settings.ui[key], value);
    assert.equal(b.pendingMusicWrites.size, 0);
  }
});

function musicWriteTabs() {
  const { ctx: a, second: { ctx: b }, area, local, writes } = cloudSyncTabs();
  Object.assign(local.settings.ui, { profileMusicEnabled: true, profileMusicVolume: 60, profileMusicHistory: true });
  for (const ctx of [a, b]) {
    volumeWorkerFixture({ ctx, area });
    ctx.settings = core.normalizeSettings(local.settings);
    ctx.confirmedPanelBase = ctx.capturePanelBase(ctx.settings);
  }
  b.document = { querySelector: () => null };
  return { a, b, area, local, writes, before: structuredClone(local.settings), notify: listenForLocalWrites(b) };
}

test('Ожидание другой правки и отказ чтения не мешают убавить звук или выключить историю из соседней вкладки', async () => {
  for (const [key, value] of [['profileMusicVolume', 0], ['profileMusicVolume', 12],
    ['profileMusicHistory', false], ['profileMusicEnabled', false]]) {
    for (const edit of ['appearance', 'music']) {
      const { a, b, area, local, writes, before, notify } = musicWriteTabs();
      assert.ok(await musicPanelControl(a, key, value));
      const grant = delaySettingsLock(b);
      b.settings.ui.cardRadius = 19;
      const pending = edit === 'appearance' ? b.saveStorage()
        : musicPanelControl(b, key === 'profileMusicHistory' ? 'profileMusicEnabled' : 'profileMusicHistory', false);
      const observed = [];
      b.syncProfileEnhancementsHook = () => observed.push(b.settings.ui[key]);
      notify(writes[0], before);
      assert.equal(b.settings.ui[key], value, key);
      assert.equal(observed.at(-1), value, key);
      area.get = async () => { throw Error('Read failed'); };
      grant();
      assert.equal(await pending, false);
      assert.equal(b.settings.ui[key], value, key);
      assert.equal(local.settings.ui[key], value);
    }
  }
});

test('Старое событие выключения не отменяет подтверждённое включение или громкость при ожидании другой правки', async () => {
  for (const [key, older, newer] of [['profileMusicVolume', 0, 40],
    ['profileMusicHistory', false, true], ['profileMusicEnabled', false, true]]) {
    const { a, b, area, local, writes, before, notify } = musicWriteTabs();
    assert.ok(await musicPanelControl(a, key, older));
    assert.ok(await musicPanelControl(b, key, newer));
    const grant = delaySettingsLock(b);
    b.settings.ui.cardRadius = 19;
    const pending = b.saveStorage();
    notify(writes[0], before);
    assert.equal(b.settings.ui[key], newer, key);
    area.get = async () => { throw Error('Read failed'); };
    grant();
    assert.equal(await pending, false);
    notify(writes[1], writes[0].settings);
    assert.equal(b.settings.ui[key], newer, key);
    assert.equal(local.settings.ui[key], newer);
    assert.equal(b.pendingMusicWrites.size, 0);
  }
});

test('Своя запоздалая квитанция не сдвигает ползунок и тумблер во время следующего ввода', async () => {
  for (const [key, older, newer] of [['profileMusicVolume', 12, 40],
    ['profileMusicHistory', false, true], ['profileMusicEnabled', false, true]]) {
    const { b: ctx, writes, before, notify } = musicWriteTabs();
    assert.ok(await musicPanelControl(ctx, key, older));
    const saving = musicPanelControl(ctx, key, newer);
    assert.equal(ctx.settings.ui[key], newer);
    notify(writes[0], before);
    assert.equal(ctx.settings.ui[key], newer, key);
    assert.ok(await saving);
    notify(writes[1], writes[0].settings);
    assert.equal(ctx.settings.ui[key], newer);
    assert.equal(ctx.pendingMusicWrites.size, 0);
  }
});

test('Ошибка следующей правки музыки не отменяет сохранённый выбор при задержке событий (#208)', async () => {
  for (const [key, value] of [['profileMusicEnabled', false], ['profileMusicVolume', 0], ['profileMusicHistory', false]]) {
    const { ctx: a, second: { ctx: b }, area, local, writes } = cloudSyncTabs();
    volumeWorkerFixture({ ctx: b, area });
    Object.assign(local.settings.ui, { profileMusicEnabled: true, profileMusicVolume: 20, profileMusicHistory: true });
    const original = structuredClone(local.settings);
    for (const tab of [a, b]) {
      tab.settings = core.normalizeSettings(local.settings);
      tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
    }
    const notify = listenForLocalWrites(b);
    assert.ok(await musicPanelControl(a, 'profileMusicVolume', 12));
    assert.ok(await musicPanelControl(b, key, value));
    b.document = { querySelector: () => null };
    const set = area.set;
    area.set = async () => { throw Error('QUOTA_BYTES'); };
    const volume = key === 'profileMusicVolume';
    assert.equal(await musicPanelControl(b, volume ? 'profileMusicHistory' : 'profileMusicVolume', volume ? false : 3), false);
    area.set = set;
    assert.equal(local.settings.ui[key], value);
    notify(writes[0], original);
    assert.equal(b.settings.ui[key], value);
    notify(writes[1], writes[0].settings);
    assert.equal(b.settings.ui[key], value);
    const next = volume ? 19 : true;
    assert.ok(await musicPanelControl(a, key, next));
    notify(writes[2], writes[1].settings);
    assert.equal(b.settings.ui[key], next);
  }
});

test('Отказ дублирующего включения не отменяет подтверждённую музыку при изменении радиуса', async () => {
  const { ctx: a, area, local, writes, second: { ctx: b } } = cloudSyncTabs();
  b.document = { querySelector: () => null };
  const before = structuredClone(local.settings), notify = listenForLocalWrites(b);
  const grant = delaySettingsLock(b);
  const pending = musicPanelControl(b, 'profileMusicEnabled', true);
  assert.ok(await musicPanelControl(a, 'profileMusicEnabled', true));
  notify(writes[0], before);
  const set = area.set;
  area.set = async () => { throw Error('QUOTA_BYTES'); };
  grant();
  assert.equal(await pending, false);
  await flush();
  assert.equal(b.settings.ui.profileMusicEnabled, true);
  area.set = set;
  b.settings.ui.cardRadius = 19;
  assert.ok(await b.saveStorage());
  assert.equal(local.settings.ui.profileMusicEnabled, true);
  assert.equal(local.settings.ui.cardRadius, 19);
});

test('Сохранённые в фоне 0% не теряются при ошибке обоих чтений для следующей правки', async () => {
  for (const earlyEvent of [false, true]) {
    const f = cloudSyncTabs(), { ctx, area, local, writes } = f;
    volumeWorkerFixture(f);
    ctx.document = { querySelector: () => null };
    Object.assign(local.settings.ui, { profileMusicVolume: 20, profileMusicEnabled: true });
    ctx.settings = core.normalizeSettings(local.settings);
    ctx.confirmedPanelBase = ctx.capturePanelBase(ctx.settings);
    const before = structuredClone(local.settings), notify = listenForLocalWrites(ctx);
    const volume = musicPanelControl(ctx, 'profileMusicVolume', 0);
    const grant = delaySettingsLock(ctx);
    const history = musicPanelControl(ctx, 'profileMusicHistory', true);
    assert.ok(await volume);
    if (earlyEvent) notify(writes[0], before);
    area.get = async () => { throw Error('Read failed'); };
    grant();
    assert.equal(await history, false);
    if (!earlyEvent) notify(writes[0], before);
    assert.equal(local.settings.ui.profileMusicVolume, 0);
    assert.equal(ctx.settings.ui.profileMusicVolume, 0);
    assert.equal(ctx.settings.ui.profileMusicHistory, false);
  }
});

test('Опоздавшая квитанция старой громкости не заменяет уже подтверждённые 0% при отказе чтения', async () => {
  for (const previous of ['profileMusicVolume', 'profileMusicEnabled']) {
    const f = cloudSyncTabs(), { ctx, area, local, writes } = f;
    volumeWorkerFixture(f);
    ctx.document = { querySelector: () => null };
    Object.assign(local.settings.ui, { profileMusicVolume: 20 });
    ctx.settings = core.normalizeSettings(local.settings);
    ctx.confirmedPanelBase = ctx.capturePanelBase(ctx.settings);
    const before = structuredClone(local.settings), notify = listenForLocalWrites(ctx);
    assert.ok(await musicPanelControl(ctx, previous, previous === 'profileMusicVolume' ? 12 : true));
    assert.ok(await musicPanelControl(ctx, 'profileMusicVolume', 0));
    assert.equal(ctx.settings.ui.profileMusicVolume, 0);
    const grant = delaySettingsLock(ctx);
    const history = musicPanelControl(ctx, 'profileMusicHistory', true);
    notify(writes[0], before);
    area.get = async () => { throw Error('Read failed'); };
    grant();
    assert.equal(await history, false);
    assert.equal(local.settings.ui.profileMusicVolume, 0);
    assert.equal(ctx.settings.ui.profileMusicVolume, 0, previous);
    notify(writes[1], writes[0].settings);
    assert.equal(ctx.pendingMusicWrites.size, 0);
  }
});

test('Первое событие музыки без облачной метки не отменяет более новую правку или сброс', async () => {
  for (const reset of [false, true]) {
    const { ctx: a, second: { ctx: b }, local, writes } = cloudSyncTabs();
    delete local.settings;
    for (const tab of [a, b]) {
      tab.settingsStorageUpdatedAt = 0;
      tab.settings = core.normalizeSettings(null);
      tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
    }
    const notify = listenForLocalWrites(b);
    await musicPanelControl(a, 'profileMusicEnabled', true);
    await musicPanelControl(a, 'profileMusicHistory', true);
    if (reset) {
      const settings = core.normalizeSettings(null);
      assert.ok(await b.safeStorageSet({ settings }, 'local', undefined, undefined, { reset: true }));
    } else {
      b.settings.ui.cardRadius = 19;
      assert.ok(await b.saveStorage());
    }
    assert.ok(local.settings.storageUpdatedAt > 0);
    writes.forEach((write, i) => notify(write, writes[i - 1]?.settings));
    for (const key of ['cardRadius', 'profileMusicEnabled', 'profileMusicHistory']) {
      assert.equal(b.settings.ui[key], local.settings.ui[key], key);
    }
    assert.equal(b.settingsStorageUpdatedAt, local.settings.storageUpdatedAt);
  }
});

test('Локальные настройки музыки не отправляют старую заметку поверх свежей облачной (#198)', async t => {
  for (const [key, value] of [['profileMusicVolume', 0], ['profileMusicEnabled', false], ['profileMusicHistory', true]]) {
    await t.test(key, async () => {
      const { ctx, local, timers, cloud } = cloudSyncTabs();
      Object.assign(local.settings.ui, { profileMusicEnabled: true, profileMusicHistory: false, userNotes: { user: 'старая' } });
      local.cloudAck = local.settings.cloudWriteId = 'confirmed';
      ctx.settings = core.normalizeSettings(local.settings);
      ctx.confirmedPanelBase = ctx.capturePanelBase(ctx.settings);
      installCloudRestore(ctx, { settings: { storageUpdatedAt: 456, ui: { cloudSyncEnabled: true, userNotes: { user: 'новая' } } } });
      const grant = delaySettingsLock(ctx);
      const saving = musicPanelControl(ctx, key, value);
      const restoring = ctx.restoreCloudSettings(false);
      await flush();
      grant();
      assert.ok(await saving);
      assert.equal(await restoring, true);
      for (const saved of [ctx.settings, local.settings]) {
        assert.equal(saved.ui.userNotes.user, 'новая');
        assert.equal(saved.ui[key], value);
      }
      assert.equal(local.settings.storageUpdatedAt, 456);
      assert.equal(timers.length, 0);
      assert.equal(cloud.length, 0);
    });
  }
});

test('Громкость не меняет облачную ревизию и не вытесняет отправку заметки (#198)', async () => {
  const { ctx, local, timers, cloud } = cloudSyncTabs();
  ctx.settings.ui.userNotes = { user: 'отправить' };
  assert.ok(await ctx.saveStorage('user'));
  const { storageUpdatedAt, cloudWriteId } = local.settings;
  assert.ok(await musicPanelControl(ctx, 'profileMusicVolume', 15));
  assert.equal(local.settings.storageUpdatedAt, storageUpdatedAt);
  assert.equal(local.settings.cloudWriteId, cloudWriteId);
  assert.equal(timers.length, 1);
  await timers[0]();
  assert.equal(cloud.length, 1);
  assert.equal(cloud[0].settings.ui.userNotes.user, 'отправить');
  assert.equal(cloud[0].settings.ui.profileMusicVolume, undefined);
  assert.equal(local.cloudAck, cloudWriteId);
});

for (const failRead of [false, true]) test('Отзыв музыки во время другой правки ' +
  (failRead ? 'при отказе двух чтений' : 'при успешном сохранении') + ' (#201)', async () => {
  const { ctx: a, second: { ctx: b }, local, area, writes } = cloudSyncTabs();
  local.settings.ui.profileMusicEnabled = true;
  const original = structuredClone(local.settings);
  for (const tab of [a, b]) {
    tab.settings = core.normalizeSettings(local.settings);
    tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
  }
  b.document = { querySelector: () => null };
  const notify = listenForLocalWrites(b);
  const updates = [];
  b.syncProfileEnhancementsHook = () => updates.push(b.settings.ui.profileMusicEnabled);
  const grant = delaySettingsLock(b);
  b.settings.ui.cardRadius = 19;
  const editing = b.saveStorage();
  assert.ok(await musicPanelControl(a, 'profileMusicEnabled', false));
  notify(writes[0], original);
  let failures = 0;
  if (failRead) area.get = async () => { failures++; throw Error('Read failed'); };
  grant();
  assert.equal(await editing, !failRead);
  assert.equal(failures, failRead ? 2 : 0);
  if (!failRead) assert.equal(local.settings.ui.cardRadius, 19);
  assert.deepEqual(updates, [false]);
  assert.equal(local.settings.ui.profileMusicEnabled, false);
  assert.equal(b.settings.ui.profileMusicEnabled, false);
});

test('Позднее событие соседней вкладки не возвращает предыдущие настройки музыки (#198, #201)', async () => {
  for (const [key, value] of [['profileMusicEnabled', false], ['profileMusicVolume', 30], ['profileMusicHistory', true]]) {
    const { ctx: a, second: { ctx: b }, local, writes } = cloudSyncTabs();
    Object.assign(local.settings.ui, { profileMusicEnabled: true, profileMusicVolume: 20, profileMusicHistory: false });
    const original = structuredClone(local.settings);
    for (const tab of [a, b]) {
      tab.settings = core.normalizeSettings(local.settings);
      tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
    }
    const notify = listenForLocalWrites(b);
    assert.ok(await musicPanelControl(a, 'profileMusicVolume', 12));
    assert.ok(await musicPanelControl(b, key, value));
    const observed = [];
    b.syncProfileEnhancementsHook = () => observed.push(b.settings.ui[key]);
    assert.equal(b.settings.ui[key], value);
    notify(writes[0], original);
    assert.equal(b.settings.ui[key], value);
    notify(writes[1], writes[0].settings);
    assert.ok(observed.every(actual => actual === value));
    assert.equal(b.settings.ui[key], value);
    assert.equal(b.settings.ui.profileMusicVolume, local.settings.ui.profileMusicVolume);
    // Уведомления о последующих изменениях с той же меткой по-прежнему действуют.
    assert.ok(await musicPanelControl(a, 'profileMusicVolume', 7));
    notify(writes[2], writes[1].settings);
    assert.equal(b.settings.ui.profileMusicVolume, 7);
    if (key !== 'profileMusicVolume') assert.equal(b.settings.ui[key], value);
  }
});

test('До выбора стартового набора старая облачная копия не включает музыку и историю (#193)', async () => {
  const { ctx, local } = backupImportContext();
  delete local.settings;
  ctx.settingsStorageUpdatedAt = 0;
  ctx.settings = core.normalizeSettings(null);
  const updates = [];
  ctx.syncProfileEnhancementsHook = () => updates.push(ctx.settings.ui.profileMusicEnabled);
  installCloudRestore(ctx, { settings: { ui: {
    cloudSyncEnabled: true, profileMusicEnabled: true, profileMusicHistory: true, profileMusicVolume: 95
  } } });
  assert.equal(await ctx.restoreStartupSettings(structuredClone(local), false), true);
  assert.deepEqual(updates, [false]);
  for (const { ui } of [ctx.settings, local.settings]) {
    assert.deepEqual([ui.profileMusicEnabled, ui.profileMusicHistory, ui.profileMusicVolume], [false, false, 20]);
  }
});

test('Синхронизация сохраняет местный выбор музыки, истории и нулевую громкость (#193)', async () => {
  for (const [history, incoming] of [
    [true, {}],
    [false, { profileMusicEnabled: false, profileMusicHistory: true, profileMusicVolume: 80 }]
  ]) {
    const { ctx, local } = backupImportContext();
    Object.assign(local.settings.ui, {
      cloudSyncEnabled: true, profileMusicEnabled: true, profileMusicHistory: history, profileMusicVolume: 0
    });
    ctx.settings = core.normalizeSettings(local.settings);
    installCloudRestore(ctx, { settings: { storageUpdatedAt: 456, ui: {
      cloudSyncEnabled: true, profileMusicLoop: true, ...incoming
    } } });
    assert.equal(await ctx.restoreCloudSettings(false), true);
    for (const { ui } of [ctx.settings, local.settings]) {
      assert.deepEqual([ui.profileMusicEnabled, ui.profileMusicHistory, ui.profileMusicVolume], [true, history, 0]);
      assert.equal(ui.profileMusicLoop, true);
    }
  }
});

test('Восстановление сверяет местные настройки музыки после ожидания блокировки (#193)', async () => {
  const { ctx, local } = backupImportContext();
  Object.assign(local.settings.ui, {
    cloudSyncEnabled: true, profileMusicEnabled: true, profileMusicHistory: true, profileMusicVolume: 55
  });
  ctx.settings = core.normalizeSettings(local.settings);
  installCloudRestore(ctx, { settings: { storageUpdatedAt: 456, ui: { cloudSyncEnabled: true, cardRadius: 19 } } });
  const release = delaySettingsLock(ctx);
  const restoring = ctx.restoreCloudSettings(false);
  await flush();
  Object.assign(local.settings.ui, { profileMusicEnabled: false, profileMusicHistory: false, profileMusicVolume: 0 });
  release();
  assert.equal(await restoring, true);
  for (const { ui } of [ctx.settings, local.settings]) {
    assert.deepEqual([ui.profileMusicEnabled, ui.profileMusicHistory, ui.profileMusicVolume], [false, false, 0]);
    assert.equal(ui.cardRadius, 19);
  }
});

test('Первое восстановление облачной копии без метки времени не отправляет её обратно (#156, #160)', async () => {
  const { ctx, local, timers } = backupImportContext();
  delete local.settings;
  ctx.settingsStorageUpdatedAt = 0;
  ctx.settings = core.normalizeSettings(null);
  installCloudRestore(ctx, { settings: { ui: { cloudSyncEnabled: true, sevenTvEnabled: true } } });
  assert.equal(await ctx.restoreCloudSettings(true, true), true);
  assert.equal(local.settings.ui.sevenTvEnabled, false);
  assert.equal(local.settings.cloudWriteId, undefined);
  assert.equal(timers.length, 0);
});

async function replaceNotesOneByOne(ctx, key, text) {
  for (const author of Object.keys(ctx.settings.ui.userNotes)) {
    delete ctx.settings.ui.userNotes[author];
    assert.equal(await ctx.saveStorage(author), true);
  }
  ctx.settings.ui.userNotes[key] = text;
  assert.equal(await ctx.saveStorage(key), true);
}

test('Обновление с 1.0.8 защищает 98 локальных заметок без cloudWriteId и возобновляет синхронизацию (#162)', async () => {
  const { ctx, local, status, writes, timers, cloud } = backupImportContext();
  const notes = Object.fromEntries(Array.from({ length: 98 }, (_, i) => ['test' + i, 'x'.repeat(78)]));
  const newer = { settings: { storageUpdatedAt: Date.now() + 50000, ui: { cloudSyncEnabled: true, userNotes: { bob: 'Из облака' } } } };
  ctx.chrome.storage.sync.QUOTA_BYTES_PER_ITEM = 8192;
  ctx.settings = core.normalizeSettings({ ui: { cloudSyncEnabled: true, userNotes: notes } });
  local.settings = structuredClone(ctx.settings);
  local.settings.storageUpdatedAt = 123;
  delete local.settings.ui.sevenTvEnabled;
  assert.equal(local.settings.cloudWriteId, undefined);
  assert.ok(Buffer.byteLength(JSON.stringify(local.settings)) > 8192);
  installCloudRestore(ctx, newer);
  assert.equal(await ctx.restoreCloudSettings(false, true), false);
  assert.match(status.at(-1), /лимит/);
  assert.equal(await ctx.restoreCloudSettings(false), false);
  assert.deepEqual(local.settings.ui.userNotes, notes);
  assert.deepEqual([writes.length, timers.length, cloud.length], [0, 0, 0]);
  await replaceNotesOneByOne(ctx, 'alice', 'Осталась одна запись');
  assert.deepEqual(local.settings.ui.userNotes, { alice: 'Осталась одна запись' });
  await timers.at(-1)();
  assert.equal(cloud.length, 1);
  assert.ok(local.cloudAck);
  assert.equal(await ctx.restoreCloudSettings(false), true);
  assert.deepEqual(local.settings.ui.userNotes, { bob: 'Из облака' });
});

test('Firefox без константы квоты не заменяет 98 заметок при старте и объясняет причину после повторной записи (#162)', async () => {
  const { ctx, local, status, writes, timers, cloud } = backupImportContext();
  const notes = Object.fromEntries(Array.from({ length: 98 }, (_, i) => ['test' + i, 'Я'.repeat(78)]));
  delete ctx.chrome.storage.sync.QUOTA_BYTES_PER_ITEM;
  ctx.settings = core.normalizeSettings({ ui: { cloudSyncEnabled: true, userNotes: notes } });
  local.settings = structuredClone(ctx.settings);
  local.settings.storageUpdatedAt = 123;
  delete local.settings.ui.sevenTvEnabled;
  const incoming = { settings: { storageUpdatedAt: Date.now() + 50000, ui: { cloudSyncEnabled: true, userNotes: { bob: 'Новая' } } } };
  installCloudRestore(ctx, incoming);
  assert.equal(await ctx.restoreCloudSettings(false, true), false);
  assert.match(status.at(-1), /лимит/);
  assert.deepEqual(local.settings.ui.userNotes, notes);
  assert.equal(writes.length, 0);
  await ctx.saveStorage();
  await timers.at(-1)();
  assert.equal(cloud.length, 0);
  assert.match(status.at(-1), /лимит/);
  assert.equal(await ctx.restoreCloudSettings(false, true), false);
  assert.match(status.at(-1), /лимит/);
  assert.deepEqual(local.settings.ui.userNotes, notes);
  await replaceNotesOneByOne(ctx, 'small', 'Локальная');
  assert.deepEqual(local.settings.ui.userNotes, { small: 'Локальная' });
  await timers.at(-1)();
  assert.equal(cloud.length, 1);
  assert.equal(local.settings.cloudWriteId, local.cloudAck);
  assert.equal(await ctx.restoreCloudSettings(false), true);
  assert.deepEqual(local.settings.ui.userNotes, { bob: 'Новая' });
});

test('Лимит при обновлении проверяется в UTF-8 по каждому ключу, без локального фона и 7TV (#162)', async () => {
  for (const kind of ['notes', 'presets', 'background', 'exact', 'over']) {
    const { ctx, local, status } = backupImportContext();
    const ui = { cloudSyncEnabled: true, sevenTvEnabled: true };
    if (kind === 'notes') ui.userNotes = Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['u' + i, 'Я'.repeat(76)]));
    if (kind === 'presets') local.presets = [{ name: 'Тема', theme: { bgImageUrl: 'x'.repeat(8192) } }];
    if (kind === 'background') Object.assign(ui, { bgImageEnabled: true, bgImageUrl: 'data:image/png;base64,' + 'A'.repeat(12000) });
    local.settings.ui = ui;
    ctx.settings = core.normalizeSettings(local.settings);
    const exact = Buffer.byteLength('settings' + JSON.stringify({ storageUpdatedAt: 123, ui: { cloudSyncEnabled: true } }));
    ctx.chrome.storage.sync.QUOTA_BYTES_PER_ITEM = kind === 'exact' ? exact : kind === 'over' ? exact - 1 : 8192;
    installCloudRestore(ctx, { settings: { storageUpdatedAt: 456, ui: { cloudSyncEnabled: true, cardRadius: 19 } } });
    const allowed = kind === 'background' || kind === 'exact';
    assert.equal(await ctx.restoreCloudSettings(false, true), allowed, kind);
    if (allowed) {
      assert.equal(local.settings.ui.cardRadius, 19);
      assert.equal(local.settings.ui.sevenTvEnabled, true);
      if (kind === 'background') assert.equal(local.settings.ui.bgImageUrl, ui.bgImageUrl);
    } else assert.match(status.at(-1), /лимит/);
  }
});

test('Квота в байтах и отказ sync защищают локальные заметки после перезагрузки до успешной записи (#156)', async () => {
  for (const quota of [true, false]) {
    const { ctx, local, timers, cloud, status } = backupImportContext();
    const incoming = { settings: { storageUpdatedAt: Date.now() + 50000, ui: { cloudSyncEnabled: true, userNotes: { bob: 'Из облака' } } } };
    const notes = Object.fromEntries(Array.from({ length: quota ? 40 : 10 }, (_, i) => ['user' + i, 'Я'.repeat(75)]));
    local.settings.ui.cloudSyncEnabled = true;
    local.settings.ui.userNotes = structuredClone(notes);
    ctx.settings = core.normalizeSettings({ ui: { cloudSyncEnabled: true, userNotes: notes } });
    const sync = ctx.chrome.storage.sync, write = sync.set;
    let attempts = 0;
    sync.QUOTA_BYTES_PER_ITEM = quota ? 8192 : 0;
    sync.set = async () => { attempts++; throw new Error('sync unavailable'); };
    await ctx.saveStorage();
    assert.ok(JSON.stringify(local.settings).length < 8192);
    assert.equal(Buffer.byteLength(JSON.stringify(local.settings)) > 8192, quota);
    await timers.at(-1)();
    assert.equal(attempts, quota ? 0 : 1);
    assert.match(status.at(-1), quota ? /лимит/ : /подтвердить не удалось/);
    assert.equal(ctx.extensionStorageUnavailable, false);
    assert.ok(local.settings.cloudWriteId);
    assert.notEqual(local.cloudAck, local.settings.cloudWriteId);
    const other = backupImportContext();
    other.ctx.chrome.storage.local = ctx.chrome.storage.local;
    other.ctx.settings = core.normalizeSettings(local.settings);
    other.ctx.settingsStorageUpdatedAt = local.settings.storageUpdatedAt;
    installCloudRestore(other.ctx, incoming);
    assert.equal(await other.ctx.restoreCloudSettings(false, true), false);
    assert.match(other.status.at(-1), /несинхронизированные/);
    assert.deepEqual(local.settings.ui.userNotes, notes);
    sync.set = write;
    await replaceNotesOneByOne(ctx, 'alice', 'Меньше данных');
    assert.deepEqual(local.settings.ui.userNotes, { alice: 'Меньше данных' });
    await timers.at(-1)();
    assert.equal(cloud.length, 1);
    assert.equal(local.cloudAck, local.settings.cloudWriteId);
    assert.equal(await other.ctx.restoreCloudSettings(false), true);
    assert.deepEqual(local.settings.ui.userNotes, { bob: 'Из облака' });
  }
});

test('Запоздалый ответ sync не подтверждает более новую правку другой вкладки (#156)', async () => {
  const { ctx, timers, local, area } = backupImportContext();
  ctx.settings.ui.cloudSyncEnabled = true;
  const paused = Promise.withResolvers();
  ctx.chrome.storage.sync.set = () => paused.promise;
  await ctx.saveStorage();
  const saving = timers[0]();
  await flush();
  const other = backupImportContext();
  other.ctx.TAB_WRITE_TOKEN = 'other';
  other.ctx.chrome.storage.local = area;
  other.ctx.settings = core.normalizeSettings({ ui: { cloudSyncEnabled: true, userNotes: { alice: 'Новее' } } });
  await other.ctx.saveStorage('alice');
  await other.timers.at(-1)();
  assert.ok(local.cloudAck);
  paused.resolve();
  await saving;
  assert.equal(local.cloudAck, local.settings.cloudWriteId);
  assert.equal(local.settings.ui.userNotes.alice, 'Новее');
});

test('Импорт истории прослушивания с повреждёнными записями не стирает локальные данные (#182)', async () => {
  const { local, file, dialog, writes, status, restore } = backupImportContext();
  const track = { user: 'user', url: 'https://soundcloud.com/user/song', title: 'Track', time: 123 };
  local.fpMusicHistory = [track];
  const before = structuredClone(local);
  for (const musicHistory of [[null], [track, null], null]) {
    await restore({ ...file, musicHistory });
    assert.deepEqual(local.fpMusicHistory, before.fpMusicHistory);
    assert.match(status.at(-1), /повреждена история прослушивания/);
  }
  assert.deepEqual(local, before);
  assert.deepEqual([dialog.opens, writes.length], [0, 0]);
});

test('Импорт истории прослушивания предупреждает о замене или очистке, без раздела сохраняет историю (#182)', async () => {
  const { local, file, dialog, writes, restore } = backupImportContext();
  const track = { user: 'user', url: 'https://soundcloud.com/user/song', title: 'Track', time: 123 };
  local.fpMusicHistory = [track];
  await restore();
  assert.match(dialog.summary.textContent, /история прослушивания сохранится/i);
  assert.equal('fpMusicHistory' in writes[0], false);
  file.musicHistory = [{ ...track, user: 'other' }];
  await restore();
  assert.match(dialog.summary.textContent, /история прослушивания будет заменена/i);
  assert.deepEqual(local.fpMusicHistory, file.musicHistory);
  dialog.choice = 'cancel';
  await restore({ ...file, musicHistory: [] });
  assert.match(dialog.summary.textContent, /история прослушивания будет очищена/i);
  assert.deepEqual(local.fpMusicHistory, file.musicHistory);
  dialog.choice = 'restore';
  await restore({ ...file, musicHistory: [] });
  assert.deepEqual(local.fpMusicHistory, []);
});

test('Импорт предупреждает о музыке и истории, подтверждённый выбор остаётся локальным (#183, #193)', async () => {
  const { local, file, dialog, restore, cloud, timers } = backupImportContext();
  const music = { profileMusicEnabled: true, profileMusicHistory: true, profileMusicVolume: 37 };
  Object.assign(file.settings.ui, music);
  dialog.choice = 'cancel';
  await restore();
  assert.match(dialog.summary.textContent, /Включится музыка в профилях/);
  assert.match(dialog.summary.textContent, /Включится запись истории/);
  assert.equal(local.settings.ui.profileMusicEnabled, undefined);
  dialog.choice = 'restore';
  dialog.enableCloud = true;
  await restore();
  await timers.at(-1)();
  assert.equal(cloud.length, 1);
  for (const [key, value] of Object.entries(music)) {
    assert.equal(local.settings.ui[key], value);
    assert.equal(key in cloud[0].settings.ui, false);
  }
});

test('Смена настроек музыки в другой вкладке отменяет устаревшее подтверждение частичной копии (#183)', async () => {
  for (const key of ['profileMusicEnabled', 'profileMusicHistory']) {
    const { local, dialog, writes, restore } = backupImportContext();
    local.settings.ui[key] = true;
    dialog.addEventListener('close', () => { local.settings.ui[key] = false; });
    await restore({ settings: { ui: { [key]: true } } });
    assert.equal(writes.length, 0);
    assert.equal(local.settings.ui[key], false);
  }
});

test('Запись прослушивания учитывает выключение музыки или истории до получения блокировки (#183)', async () => {
  const saved = [];
  const ui = { profileMusicEnabled: true, profileMusicHistory: true };
  const ctx = vm.createContext({
    core, panel: { querySelectorAll: () => [], querySelector: () => null },
    getExtensionStorage: () => ({ set(data) { saved.push(data); } }),
    withLocalSettingsLock: (_area, callback) => callback({ ui }, {}),
    trackBackupWrite: saving => saving
  });
  run(ctx, 'content/theme-panel/panel-ui-settings-controls');
  const row = { user: 'user', url: 'https://soundcloud.com/user/song', title: 'Track', time: 123 };
  for (const key of Object.keys(ui)) {
    ui[key] = false;
    await ctx.saveMusicListen(row);
    assert.equal(saved.length, 0);
    ui[key] = true;
  }
  await ctx.saveMusicListen(row);
  assert.deepEqual(structuredClone(saved[0].fpMusicHistory), [row]);
});

test('Поздние данные YouTube не возвращают удалённое прослушивание и не меняют порядок или чужую запись (#175)', async () => {
  const first = { user: 'example', url: 'https://youtu.be/0123456789A', title: 'YouTube', time: 123 };
  const other = { ...first, user: 'other', title: 'Видео', time: 124 };
  const next = { ...first, title: 'Новое название' };
  const saved = [], ui = { profileMusicEnabled: true, profileMusicHistory: true };
  let rows;
  const ctx = vm.createContext({
    core, panel: { querySelectorAll: () => [], querySelector: () => null },
    getExtensionStorage: () => ({ set(data) { saved.push(structuredClone(data.fpMusicHistory)); } }),
    withLocalSettingsLock: (_area, callback) => callback({ ui }, { fpMusicHistory: rows }),
    trackBackupWrite: saving => saving
  });
  run(ctx, 'content/theme-panel/panel-ui-settings-controls');
  for (const state of [[], [other], [{ ...first, time: 125 }], [{ ...first, title: 'Из копии' }],
    [{ ...first, url: 'https://youtu.be/0123456789B' }]]) {
    rows = state;
    await ctx.saveMusicListen(next, first);
    assert.equal(saved.length, 0);
  }
  rows = [other, first];
  for (const key of Object.keys(ui)) {
    ui[key] = false;
    await ctx.saveMusicListen(next, first);
    assert.equal(saved.length, 0);
    ui[key] = true;
  }
  await ctx.saveMusicListen(next, first);
  assert.deepEqual(saved, [[other, next]]);
  rows = saved[0];
  await ctx.saveMusicListen(next, first);
  assert.equal(saved.length, 1);
});

test('Экспорт ждёт очистки и записи истории под блокировкой, при отказе очистки файл не создаётся (#186)', async t => {
  for (const mode of ['очистка', 'запись', 'отказ очистки', 'отказ записи']) await t.test(mode, async () => {
    const { ctx, local, area, status } = backupImportContext();
    const track = { user: 'user', url: 'https://soundcloud.com/user/song', title: 'Track', time: 123 };
    const clear = mode.includes('очист');
    const fail = mode.startsWith('отказ');
    Object.assign(local.settings.ui, { profileMusicEnabled: true, profileMusicHistory: true });
    local.fpMusicHistory = clear ? [track] : [];
    const reset = new EventTarget();
    const details = Object.assign(new EventTarget(), { querySelector: () => reset });
    ctx.panel.querySelector = s => s === '.fp-listens' ? details : null;
    ctx.panel.querySelectorAll = () => [];
    ctx.window = { confirm: () => true };
    ctx.document = {};
    run(ctx, 'content/theme-panel/panel-ui-settings-controls');
    const { button, files } = captureBackupExport(ctx);
    const grant = delaySettingsLock(ctx);
    if (fail) area.beforeWrite = () => { throw Error('quota'); };
    if (clear) reset.dispatchEvent(new Event('click'));
    else ctx.saveMusicListen(track);
    button.dispatchEvent(new Event('click'));
    await flush();
    assert.equal(files.length, 0);
    grant();
    await flush();
    assert.equal(ctx.pendingBackupWrites.size, 0);
    if (clear && fail) {
      assert.equal(files.length, 0);
      assert.match(status.at(-1), /очистить историю.*копия не создана/);
      assert.deepEqual(local.fpMusicHistory, [track]);
      return;
    }
    assert.equal(files.length, 1);
    const backup = core.parseFullBackup(await files[0].text()).backup;
    assert.deepEqual(structuredClone(backup.musicHistory), clear || fail ? [] : [track]);
    assert.match(status.at(-1), fail ? /не сохранена/ : /Полная резервная копия скачана/);
  });
});

test('Открытая история подхватывает запись и очистку из другой вкладки, старое чтение не возвращает ссылки (#186)', async () => {
  const { ctx, local, area } = backupImportContext();
  const reset = new EventTarget(), rows = [];
  const list = { replaceChildren() { rows.length = 0; }, appendChild(row) { rows.push(row); } };
  const details = Object.assign(new EventTarget(), { open: true, querySelector: s => s === 'button' ? reset : list });
  ctx.panel.querySelector = s => s === '.fp-listens' ? details : null;
  ctx.panel.querySelectorAll = () => [];
  ctx.document = { createElement: () => ({ append(track) { this.track = track; } }) };
  run(ctx, 'content/theme-panel/panel-ui-settings-controls');
  const notify = listenForLocalWrites(ctx);
  const track = { user: 'user', url: 'https://soundcloud.com/user/song', title: 'Track', time: 123 };
  local.fpMusicHistory = [track];
  notify({ fpMusicHistory: local.fpMusicHistory });
  await flush();
  assert.equal(rows[0].track.href, track.url);
  assert.equal(reset.hidden, false);
  const stale = Promise.withResolvers(), get = area.get;
  area.get = () => stale.promise;
  const reading = ctx.renderMusicHistory();
  area.get = get;
  delete local.fpMusicHistory;
  notify({ fpMusicHistory: undefined });
  await flush();
  assert.match(list.textContent, /Здесь появятся треки/);
  stale.resolve({ fpMusicHistory: [track] });
  await reading;
  assert.equal(rows.length, 0);
  assert.equal(reset.hidden, true);
});

test('Первое включение музыки в открытом профиле ждёт сохранения и учитывает отмену (#184)', async t => {
  for (const mode of ['включение', 'отказ', 'быстрое выключение', 'повторное включение']) await t.test(mode, async () => {
    const { ctx, local, area } = backupImportContext();
    const input = Object.assign(new EventTarget(), { dataset: { uiToggle: 'profileMusicEnabled' } });
    const card = { _fpAppliedProfile: { musicUrl: 'https://soundcloud.com/user/song' } };
    const requests = [];
    ctx.settings = core.normalizeSettings(local.settings);
    ctx.confirmedPanelBase = ctx.capturePanelBase(ctx.settings);
    ctx.panel.querySelectorAll = s => s === '[data-ui-toggle]' ? [input] : [];
    Object.assign(ctx, {
      document: { querySelector: () => null }, profileMusicPreview: null, profileMusic: null,
      isForumPlusActive: () => true, isProfileThemesActive: () => true, profileMusicUser: () => 'user',
      transferProfileMusic() {}, stopProfileMusic() { ctx.profileMusic = null; },
      mountProfileMusicBar(player) { player.button = new EventTarget(); player.bar = { parentElement: card }; },
      mountProfileAlbum() {}, updateProfileMusicVolume() {},
      loadProfileMusic() { requests.push(local.settings.ui.profileMusicEnabled); },
      syncUiControls() { input.checked = ctx.settings.ui.profileMusicEnabled; },
      syncProfilePageEnhancements() { ctx.syncProfileMusic(card); },
      applyPostEnhancements() { ctx.syncProfileMusic(card); }
    });
    const editor = read('content/theme-panel/profile-editor-links-and-fields.ts');
    vm.runInContext(editor.slice(editor.indexOf('function canLoadProfileMusic()'), editor.indexOf('function stopMusicPreview()')), ctx);
    const music = read('content/theme-panel/profile-music.ts');
    vm.runInContext(music.slice(music.indexOf('function syncProfileMusic(')), ctx);
    run(ctx, 'content/theme-panel/panel-ui-settings-controls');
    const gates = [];
    area.beforeWrite = () => {
      const gate = Promise.withResolvers();
      gates.push(gate);
      return gate.promise;
    };
    const toggle = async value => {
      input.checked = value;
      input.dispatchEvent(new Event('change'));
      await flush();
      ctx.syncProfilePageEnhancements();
      assert.deepEqual(requests, []);
    };
    await toggle(true);
    if (mode === 'быстрое выключение' || mode === 'повторное включение') await toggle(false);
    if (mode === 'повторное включение') await toggle(true);
    for (const gate of gates) {
      assert.deepEqual(requests, []);
      if (mode === 'отказ') gate.reject(new Error('quota'));
      else gate.resolve();
      await flush();
    }
    const enabled = mode === 'включение' || mode === 'повторное включение';
    assert.equal(input.checked, enabled);
    assert.deepEqual(requests, enabled ? [true] : []);
    ctx.syncProfilePageEnhancements();
    assert.deepEqual(requests, enabled ? [true] : []);
  });
});

test('Импорт истории прослушивания учитывает изменения за время подтверждения и ожидания очереди (#182)', async () => {
  const fresh = [{ user: 'user', url: 'https://soundcloud.com/user/song', title: 'Track', time: 123 }];
  for (const queued of [false, true]) {
    for (const replace of [false, true]) {
      const { ctx, local, dialog, status, writes, restore } = backupImportContext();
      const file = queued
        ? JSON.parse(core.exportFullBackup({}))
        : { settings: { ui: { compactFeedEnabled: true } }, musicHistory: [] };
      if (!replace) delete file.musicHistory;
      const grant = queued && delaySettingsLock(ctx);
      if (!queued) dialog.addEventListener('close', () => { local.fpMusicHistory = fresh; });
      await restore(file);
      if (queued) {
        local.fpMusicHistory = fresh;
        grant();
        await flush();
      }
      assert.deepEqual(local.fpMusicHistory, fresh);
      assert.equal(writes.length, replace ? 0 : 1);
      if (replace) assert.match(status.at(-1), /История прослушивания изменилась. Импорт прерван/);
    }
  }
});

test('Копия без раздела шаблонов не стирает локальные шаблоны, пустой список заменяет их (#153)', async () => {
  const { ctx, file, local, dialog, writes, restore } = backupImportContext();
  delete file.templates;
  await restore();
  assert.match(dialog.summary.textContent, /шаблоны сохранятся/);
  assert.equal('templates' in writes[0], false);
  assert.equal(local.templates[0].body, 'До');
  assert.equal(ctx.composerTemplates[0].body, 'До');
  file.templates = [];
  await restore();
  assert.equal(local.templates.length, 0);
  assert.equal(ctx.composerTemplates.length, 0);
});

test('Потеря очереди при чтении избранного отменяет запись устаревшей копии (#153)', async () => {
  const { ctx, local, area, status, writes, restore } = backupImportContext();
  const before = structuredClone(local);
  let disconnect;
  ctx.chrome.runtime.connect = options => ({
    ...sevenTvWritePort(options),
    onDisconnect: { addListener(fn) { disconnect = fn; } }
  });
  area.get = async keys => {
    if (keys.includes('fpp_7tv_favorites')) disconnect();
    return structuredClone(local);
  };
  await restore();
  assert.equal(writes.length, 0);
  assert.deepEqual(local, before);
  assert.match(status.at(-1), /Импорт прерван/);
});

test('Потеря блокировки избранного в очереди настроек не затирает новую звёздочку (#174)', async () => {
  const { ctx, local, key, writes, status, restore } = backupImportContext();
  let disconnect;
  ctx.chrome.runtime.connect = options => ({
    ...sevenTvWritePort(options),
    onDisconnect: { addListener(fn) { if (options.name === 'FP_EDIT_7TV_FAVORITES') disconnect = fn; } }
  });
  const grant = delaySettingsLock(ctx);
  await restore();
  disconnect();
  local[key].push({ id: 'c'.repeat(24), name: 'New' });
  const before = structuredClone(local);
  grant();
  await flush();
  assert.equal(writes.length, 0);
  assert.deepEqual(local, before);
  assert.match(status.at(-1), /Импорт прерван/);
});

test('Очередь избранного удерживается до записи и прерывает импорт при потере связи до начала (#153)', async () => {
  const { ctx, local, area, status, writes, restore } = backupImportContext();
  const before = structuredClone(local);
  let releaseCount = 0;
  ctx.chrome.runtime.connect = () => ({
    onMessage: { addListener() {} },
    onDisconnect: { addListener(fn) { queueMicrotask(fn); } },
    disconnect() { releaseCount++; }
  });
  await restore();
  assert.equal(writes.length, 0);
  assert.equal(releaseCount, 0);
  assert.deepEqual(local, before);
  assert.match(status.at(-1), /Импорт прерван/);
  const delayed = Promise.withResolvers();
  area.beforeWrite = () => delayed.promise;
  ctx.chrome.runtime.connect = options => sevenTvWritePort(options, () => {
    if (options.name === 'FP_EDIT_7TV_FAVORITES') releaseCount++;
  });
  await restore();
  assert.equal(writes.length, 1);
  assert.equal(releaseCount, 0);
  delayed.resolve();
  await flush();
  assert.equal(releaseCount, 1);
  assert.match(status.at(-1), /успешно/);
});

test('Отказ хранилища при импорте сохраняет прежние данные, интерфейс и метки синхронизации (#150)', async () => {
  for (const withFavorites of [true, false]) {
    const { ctx, local, area, file, button, status, writes, cloud, timers, restore } = backupImportContext();
    if (!withFavorites) delete file.sevenTvFavorites;
    const before = structuredClone(local);
    area.beforeWrite = () => { throw new Error('Resource::kQuotaBytes quota exceeded'); };
    await restore();
    assert.equal(writes.length, 1);
    assert.deepEqual(local, before);
    assert.deepEqual([ctx.settings, ctx.gradient, ctx.presets, ctx.composerTemplates, ctx.selectedPreset],
      [before.settings, before.gradient, before.presets, before.templates, 0]);
    assert.equal(ctx.settingsStorageUpdatedAt, 123);
    assert.deepEqual(ctx.pendingSelfWriteByKey, {});
    assert.deepEqual([ctx.extensionStorageUnavailable, button.disabled, timers.length, cloud.length], [false, false, 0, 0]);
    assert.equal(status.length, 1);
    assert.match(status[0], /Недостаточно места/);
    area.beforeWrite = () => { throw new Error('Other storage error'); };
    await restore();
    assert.match(status.at(-1), /Не удалось сохранить/);
    assert.deepEqual(local, before);
  }
});

test('Импорт дожидается общей записи, а в синхронизацию не отправляет избранное, шаблоны и большой фон (#150)', async () => {
  const { ctx, local, area, key, button, status, writes, cloud, timers, dialog, restore } = backupImportContext();
  dialog.enableCloud = true;
  let finish;
  area.beforeWrite = () => new Promise(resolve => { finish = resolve; });
  await restore();
  assert.deepEqual([status.length, button.disabled, ctx.selectedPreset, ctx.composerTemplates[0].body], [0, true, 0, 'До']);
  assert.equal(writes.length, 1);
  assert.deepEqual(Object.keys(writes[0]).sort(), [key, 'gradient', 'meta', 'presets', 'settings', 'templates']);
  finish();
  await flush();
  assert.match(status[0], /успешно/);
  assert.deepEqual([button.disabled, ctx.selectedPreset, ctx.composerTemplates[0].body], [false, -1, 'После']);
  assert.deepEqual(local[key].map(item => item.name), ['Local', 'Imported']);
  assert.equal(local.settings.ui.compactFeedEnabled, true);
  assert.ok(local.settings.ui.bgImageUrl.length > 4096);
  assert.equal(local.templates[0].body, 'После');
  assert.equal(local.gradient.enabled, true);
  assert.equal(local.presets[0].name, 'Новая тема');
  area.beforeWrite = null;
  timers.forEach(fn => fn());
  await flush();
  assert.equal(cloud.length, 1);
  assert.deepEqual(Object.keys(cloud[0]).sort(), ['gradient', 'meta', 'presets', 'settings']);
  assert.equal(cloud[0].settings.ui.bgImageUrl, '');
  assert.equal(cloud[0].settings.storageUpdatedAt, local.settings.storageUpdatedAt);
});

test('Во время импорта вся панель вместе со случайной темой недоступна до успеха или отказа (#161)', async () => {
  for (const fail of [true, false]) {
    const { ctx, area, button, restore } = backupImportContext();
    const delayed = Promise.withResolvers();
    area.beforeWrite = () => delayed.promise;
    await restore();
    assert.equal(ctx.panel.inert, true);
    assert.equal(button.disabled, true);
    if (fail) delayed.reject(new Error('quota'));
    else delayed.resolve();
    await flush();
    assert.equal(ctx.panel.inert, false);
    assert.equal(button.disabled, false);
    assert.equal(button.focused, true);
  }
});

test('Во время импорта панель блокирует ввод, а после него подхватывает более свежие настройки (#150)', async () => {
  const { ctx, local, area, status, restore } = backupImportContext();
  let finish;
  area.beforeWrite = () => new Promise(resolve => { finish = resolve; });
  await restore();
  assert.equal(ctx.panel.inert, true);
  // Отложенное сохранение настроек успевает попасть в очередь после импорта.
  ctx.settings = { ui: { cardRadius: 15, compactFeedEnabled: false } };
  area.beforeWrite = null;
  finish();
  await ctx.saveStorage();
  await flush();
  assert.equal(ctx.panel.inert, false);
  assert.equal(ctx.settings.ui.cardRadius, 15);
  assert.equal(ctx.settings.ui.compactFeedEnabled, local.settings.ui.compactFeedEnabled);
  assert.equal(ctx.presets[0].name, local.presets[0].name);
  assert.equal(ctx.composerTemplates[0].body, 'После');
  assert.match(status.at(-1), /последующих изменений/);
});

test('Отказ импорта не отменяет ожидающую синхронизацию предыдущих настроек (#150)', async () => {
  const { ctx, local, area, timers, cloud, controls, restore } = backupImportContext();
  local.settings.ui.cloudSyncEnabled = true;
  ctx.settings = { ui: { cloudSyncEnabled: true, cardRadius: 15 } };
  await ctx.saveStorage();
  let fail;
  area.beforeWrite = () => new Promise((_, reject) => { fail = reject; });
  await restore();
  const syncing = timers[0]();
  area.beforeWrite = null;
  fail(new Error('quota exceeded'));
  await syncing;
  await flush();
  assert.equal(controls.inert, false);
  assert.equal(cloud.length, 1);
  assert.equal(cloud[0].settings.ui.cardRadius, 15);
  assert.equal(cloud[0].settings.storageUpdatedAt, ctx.settingsStorageUpdatedAt);
});

function captureBackupExport(tab) {
  const button = new EventTarget(), files = [];
  tab.panel.querySelector = s => s === '[data-backup-export]' ? button : null;
  tab.window.setTimeout = () => {};
  tab.document.body = { appendChild() {} };
  tab.document.createElement = () => ({ click() {}, remove() {} });
  tab.Blob = Blob;
  tab.URL = { createObjectURL(blob) { files.push(blob); return 'blob:backup'; } };
  const source = read('content/theme-panel/panel-actions-and-backup.ts');
  vm.runInContext(source.slice(source.indexOf('var backupExportBtn')), tab);
  return { button, files };
}

test('«Выключить всё» возвращает стандартный счётчик на панели и в хранилище (#178)', async () => {
  for (const mode of ['number', 'forum-plus']) {
    const { ctx, local } = starterStorageContext();
    local.settings.ui.notificationCountMode = mode;
    ctx.settings = core.normalizeSettings(local.settings);
    assert.ok(await ctx.applyForumSettingsSelection(core.disableForumEnhancements(ctx.settings), ctx.gradient, []));
    assert.equal(local.settings.ui.notificationCountMode, 'standard');
    assert.equal(ctx.settings.ui.notificationCountMode, 'standard');
  }
});

test('Экспорт ждёт применения набора и команды «Выключить всё» в очереди модулей (#174, #178)', async t => {
  for (const mode of ['набор', 'выключение', 'отказ']) await t.test(mode, async () => {
    const { ctx, local, apply } = starterStorageContext();
    const gate = Promise.withResolvers(), status = [];
    ctx.document = {};
    ctx.setStatus = message => status.push(message);
    const { button, files } = captureBackupExport(ctx);
    const starter = mode === 'набор';
    local.settings.ui.liveDiscussionEnabled = !starter;
    ctx.settings = core.normalizeSettings(local.settings);
    ctx.window.__FPP_PLUGIN_SYSTEM__.setModuleSelection = async (_, persist) => {
      await gate.promise;
      return mode === 'отказ' ? false : persist({});
    };
    const saving = starter ? apply() : ctx.applyForumSettingsSelection(
      core.disableForumEnhancements(ctx.settings), { ...ctx.gradient, enabled: false }, []
    );
    button.dispatchEvent(new Event('click'));
    await flush();
    assert.equal(files.length, 0);
    gate.resolve();
    assert.equal(await saving, mode !== 'отказ');
    await flush();
    assert.equal(files.length, 1);
    const backup = core.parseFullBackup(await files[0].text()).backup;
    assert.equal(backup.settings.ui.liveDiscussionEnabled, mode !== 'выключение');
    if (mode === 'отказ') assert.match(status.at(-1), /не сохранена/);
    assert.equal(ctx.pendingBackupWrites.size, 0);
  });
});

test('Полная копия ждёт сохранения шаблона и избранного из редактора (#174)', async t => {
  for (const mode of ['шаблон последним', 'избранное последним', 'отказ записи']) await t.test(mode, async () => {
    const fail = mode === 'отказ записи';
    const { ctx, area, status } = templateEditorFixture();
    const { button, files } = captureBackupExport(ctx);
    const gate = Promise.withResolvers();
    area.beforeWrite = async () => { await gate.promise; if (fail) throw Error('QUOTA_BYTES'); };
    const release = delaySettingsLock(ctx);
    const template = ctx.saveComposerTemplateFromForm();
    const favorite = ctx.updateSevenTvFavorites(items => items.set('c'.repeat(24), 'Added'));
    await flush();
    button.dispatchEvent(new Event('click'));
    await flush();
    assert.equal(files.length, 0);
    const finishTemplate = () => { release(); return template; };
    const finishFavorite = () => { gate.resolve(); return favorite; };
    // Задержка избранного не должна задерживать независимую запись шаблона.
    area.beforeWrite = fail ? area.beforeWrite : null;
    const [first, last] = mode === 'избранное последним' ? [finishTemplate, finishFavorite] : [finishFavorite, finishTemplate];
    await first();
    await flush();
    assert.equal(files.length, 0);
    await last();
    await flush();
    assert.equal(files.length, 1);
    const backup = core.parseFullBackup(await files[0].text()).backup;
    assert.equal(backup.templates.some(item => item.body === 'Текст'), !fail);
    assert.equal(backup.sevenTvFavorites.some(item => item.name === 'Added'), !fail);
    if (fail) assert.match(status.at(-1), /не сохранена/);
    assert.equal(ctx.pendingBackupWrites.size, 0);
    button.dispatchEvent(new Event('click'));
    await flush();
    assert.equal(files.length, 2);
    assert.match(status.at(-1), /Полная резервная копия скачана/);
  });
});

test('Полная копия берёт настройки, градиент и темы из той же записи, что и заметки (#174)', async t => {
  const modes = ['до onChanged', 'пока сохраняется заметка', 'отказ записи', 'отзыв 7TV', 'отказ отзыва 7TV', 'отказ чтения'];
  for (const mode of modes) await t.test(mode, async () => {
    const { ctx: a, b, local, area, second } = consentTabs();
    const { button, files } = captureBackupExport(b);
    const gate = Promise.withResolvers();
    let saving, releaseChoice, choice;
    if (mode === 'отказ чтения') {
      area.get = async () => { throw Error('Read failed'); };
    } else if (mode.endsWith('7TV')) {
      area.beforeWrite = () => gate.promise;
      saving = b.saveUserNote('bob', 'Сохранена');
      await flush();
      releaseChoice = delaySettingsLock(b);
      choice = b.saveSevenTvChoice({ checked: false });
    } else if (mode === 'отказ записи') {
      area.beforeWrite = async () => { await gate.promise; throw Error('QUOTA_BYTES'); };
      b.settings.ui.cardRadius = 23;
      saving = b.saveStorage();
    } else if (mode === 'пока сохраняется заметка') {
      area.beforeWrite = () => gate.promise;
      saving = b.saveUserNote('bob', 'Сохранена');
    } else {
      a.settings.ui.cardRadius = 21;
      a.gradient = core.normalizeGradient({ enabled: true, angle: 113 });
      const base = core.normalizePresetsArray(a.presets);
      a.presets = [{ name: 'Свежая тема', theme: { bg: '#314159' } }];
      assert.ok(await a.saveStorage(null, { presetBase: base, presetIndex: 0, presetTarget: base[0] }));
    }
    button.dispatchEvent(new Event('click'));
    gate.resolve();
    await saving;
    await flush();
    if (mode === 'отказ чтения') {
      assert.equal(files.length, 0);
      assert.match(second.status.at(-1), /копия не создана/);
      return;
    }
    if (choice) {
      assert.equal(files.length, 0);
      releaseChoice(mode === 'отзыв 7TV');
      await choice;
      await flush();
    }
    assert.equal(files.length, 1);
    const backup = core.parseFullBackup(await files[0].text()).backup;
    if (choice) {
      assert.equal(backup.settings.ui.sevenTvEnabled, mode !== 'отзыв 7TV');
      assert.equal(backup.settings.ui.userNotes.bob, 'Сохранена');
      if (mode !== 'отзыв 7TV') assert.match(second.status.at(-1), /не сохранена/);
      return;
    }
    if (mode === 'отказ записи') {
      assert.equal(backup.settings.ui.cardRadius, core.DEFAULT_UI_CONFIG.cardRadius);
      assert.match(second.status.at(-1), /не сохранена/);
      return;
    }
    if (mode === 'пока сохраняется заметка') {
      assert.equal(local.settings.ui.userNotes.bob, 'Сохранена');
      assert.equal(backup.settings.ui.userNotes.bob, 'Сохранена');
      return;
    }
    assert.equal(local.settings.ui.cardRadius, 21);
    assert.equal(backup.settings.ui.cardRadius, 21);
    assert.equal(backup.gradient.angle, 113);
    assert.equal(backup.presets[0].name, 'Свежая тема');
  });
});

test('Полная копия с большим избранным помещается после уплотнения JSON, слишком большие файлы отклоняются в обе стороны (#119)', async () => {
  const limit = 5 * 1024 * 1024, key = 'fpp_7tv_favorites';
  const bgImageUrl = 'data:image/png;base64,' + 'A'.repeat(4 * 1024 * 1024);
  const favorites = Array.from({ length: 14000 }, (_, i) => ({
    id: i.toString(16).padStart(24, '0'), name: 'Name' + i
  }));
  const input = new EventTarget(), button = new EventTarget(), files = [], reads = [];
  let status = '', clicks = 0;
  const ctx = vm.createContext({
    core, Blob, settings: { ui: { bgImageUrl, userNotes: { bob: 'Устаревшая' } } }, gradient: null, presets: [], composerTemplates: [],
    SETTINGS_KEY: 'settings', COMPOSER_TEMPLATES_KEY: 'templates',
    pendingBackupWrites: new Set(), GRADIENT_KEY: 'gradient', PRESET_KEY: 'presets',
    panel: { querySelector: s => s === '[data-backup-export]' ? button : input },
    document: { body: { appendChild() {} }, createElement: () => ({ click() { clicks++; }, remove() {} }) },
    window: { setTimeout() {} }, URL: { createObjectURL(blob) { files.push(blob); return 'blob:backup'; } },
    sevenTvFavoritesKey: key, safeStorageGet: async keys => ({
      [key]: favorites, templates: keys.includes('templates') ? [{ id: 'one', name: 'Шаблон', body: 'Свежий' }] : [],
      settings: keys.includes('settings') ? { ui: { bgImageUrl, userNotes: { bob: 'Свежая' } } } : undefined
    }),
    setStatus(msg) { status = msg; }
  });
  const src = read('content/theme-panel/panel-actions-and-backup.ts');
  vm.runInContext(src.slice(src.indexOf('var backupExportBtn')), ctx);
  const save = async () => { button.dispatchEvent(new Event('click')); await flush(); };
  assert.ok(new Blob([core.exportFullBackup(ctx.settings, null, [], [], favorites)]).size > limit);
  await save();
  assert.equal(clicks, 1);
  assert.ok(files[0].size <= limit);
  const parsed = core.parseFullBackup(await files[0].text()).backup;
  assert.equal(parsed.settings.ui.bgImageUrl, bgImageUrl);
  assert.deepEqual(structuredClone(parsed.settings.ui.userNotes), { bob: 'Свежая' });
  assert.equal(parsed.templates[0]?.body, 'Свежий');
  assert.deepEqual(JSON.parse(JSON.stringify(parsed.sevenTvFavorites)), favorites);
  for (const size of [files[0].size, limit, limit + 1]) {
    input.files = [{ size, text: async () => { reads.push(size); return ''; } }];
    input.focus = () => {};
    input.dispatchEvent(new Event('change'));
    await flush();
  }
  assert.deepEqual(reads, [files[0].size, limit]);
  // Длина строки меньше лимита, но в UTF-8 кириллица занимает больше одного байта.
  for (const item of favorites) item.name = 'Я'.repeat(20);
  const compact = core.exportFullBackup(ctx.settings, null, [], [], favorites, true);
  assert.ok(compact.length < limit && new Blob([compact]).size > limit);
  status = '';
  await save();
  assert.match(status, /5 МБ.*Файл не создан/);
  assert.deepEqual([clicks, files.length, favorites.length], [1, 1, 14000]);
  assert.equal(ctx.settings.ui.bgImageUrl, bgImageUrl);
});

test('После восстановления каталога обновляются только короткие коды, новые имена видны в черновике без запросов (#142)', async () => {
  const { ctx, document } = sevenTvLightboxContext();
  const a = 'a'.repeat(24), b = 'b'.repeat(24);
  const body = text => ({ text, spans: [], isConnected: true, closest: () => null, querySelector: () => null });
  const post = body(':Same: :7tv~' + b + '~Same:');
  const draft = body(':Fresh: :Private:');
  const create = document.createElement;
  document.createElement = tag => Object.assign(create(tag), {
    dataset: {}, replaceChildren(...children) { this.children = children; }
  });
  document.createDocumentFragment = () => document.createElement('fragment');
  document.createTreeWalker = el => {
    let remaining = !!el.text;
    return {
      nextNode() { const hit = remaining; remaining = false; return hit; },
      currentNode: { data: el.text, parentElement: { closest: s => s.includes('.Post-preview') && el === draft },
        replaceWith(fragment) {
          // Явный ID обрабатывается первым, оставшийся текст перед ним — после загрузки кэша.
          el.spans.unshift(...fragment.children.filter(node => typeof node !== 'string'));
          el.text = fragment.children.filter(node => typeof node === 'string').join('');
        } }
    };
  };
  document.body = {};
  document.querySelectorAll = s => s.includes('.fp-7tv-text') ? [...post.spans, ...draft.spans]
    : s.startsWith('.Post-body') ? [post, draft] : s.startsWith('.Post-preview') ? [draft] : [];
  let changed, load, response = null, requests = 0;
  Object.assign(ctx, {
    queueMicrotask, NodeFilter: { SHOW_TEXT: 4 }, getExtensionStorage: () => ({}),
    safeStorageGet: async () => ({ 'fpp_mod_seven-tv_knownNames': [{ name: 'Same', id: b }] }),
    chrome: { storage: { onChanged: { addListener(fn) { changed = fn; } } },
      runtime: { sendMessage: async () => response, connect() { requests++; } } },
    createSevenTvPicker(fn) { load = fn; return { mount() {} }; }
  });
  ctx.settings.ui.sevenTvEnabled = true;
  vm.runInContext(transformSync(read('content/seven-tv.ts'), { loader: 'ts' }).code, ctx);
  ctx.startSevenTv();
  await flush();
  const ids = el => el.spans.map(span => span.children[0].children[0].src.split('/')[4]);
  assert.deepEqual(ids(post), [b, b]);
  response = { timestamp: 2, emotes: { Same: a } };
  await load();
  assert.deepEqual(ids(post), [a, b]);
  changed({ 'fpp_mod_seven-tv_globalEmotes': { newValue: { timestamp: 1, emotes: { Same: b } } } }, 'local');
  assert.deepEqual(ids(post), [a, b]);
  changed({ 'fpp_mod_seven-tv_knownNames': { newValue: [{ name: 'Fresh', id: b }] } }, 'local');
  assert.deepEqual(ids(draft), [b]);
  assert.equal(draft.text.trim(), ':Private:');
  assert.equal(requests, 0);
});

test('7TV обрабатывает открытую и повторно показанную карточку темы, не ищет имена из неё и возвращает текст (#175)', async () => {
  const { ctx, document } = sevenTvLightboxContext();
  const id = 'a'.repeat(26), original = ':7tv~' + id + '~Cat: :Unknown:';
  const body = { isConnected: true, closest: () => null, querySelector: () => null };
  let content = [original], changes, searches = 0;
  const create = document.createElement;
  document.createElement = tag => Object.assign(create(tag), {
    dataset: {}, replaceWith(value) { content.splice(content.indexOf(this), 1, value); }
  });
  const spans = () => content.filter(s => typeof s !== 'string');
  const names = () => spans().map(span => span.children[0].children[0].alt);
  document.body = {};
  document.createDocumentFragment = () => document.createElement('fragment');
  document.querySelectorAll = s => s.includes('.fp-7tv-text') ? spans() : s.includes('.fp-tp-body') ? [body] : [];
  document.createTreeWalker = el => {
    assert.equal(el, body);
    const nodes = content.filter(s => typeof s === 'string' && s.trim()).map(data => ({
      data, parentElement: { closest: s => s.includes('.fp-tp-body') },
      replaceWith(fragment) { content.splice(content.indexOf(data), 1, ...fragment.children); }
    }));
    return { nextNode() { return this.currentNode = nodes.shift(); } };
  };
  ctx.window.removeEventListener = () => {};
  Object.assign(ctx, {
    queueMicrotask, NodeFilter: { SHOW_TEXT: 4 }, getExtensionStorage: () => ({}), safeStorageGet: async () => ({}),
    chrome: { storage: { onChanged: { addListener(fn) { changes = fn; }, removeListener() {} } },
      runtime: { sendMessage: async () => null, connect() { searches++; } } },
    createSevenTvPicker: () => ({ mount() {}, destroy() {} })
  });
  vm.runInContext(transformSync(read('content/seven-tv.ts'), { loader: 'ts' }).code, ctx);
  const show = () => document.dispatchEvent(new Event('fpp-thread-preview-render'));
  const session = ctx.startSevenTv();
  await flush();
  assert.deepEqual(names(), ['Cat']);
  content = [original];
  show();
  show();
  assert.deepEqual(names(), ['Cat']);
  assert.equal(searches, 0);
  changes({ 'fpp_mod_seven-tv_knownNames': { newValue: [{ name: 'Unknown', id }] } }, 'local');
  assert.deepEqual(names(), ['Cat', 'Unknown']);
  session.destroy();
  show();
  assert.equal(content.join(''), original);
  assert.deepEqual(content, [':7tv~' + id + '~Cat:', ' ', ':Unknown:']);
});

test('7TV извлекает целые текстовые узлы по краям sub, сохраняя непустой текст рядом (#175)', () => {
  const { ctx, document } = sevenTvLightboxContext();
  class Text {
    constructor(data) { this.data = data; this.length = data.length; }
  }
  Object.assign(ctx, { Text, NodeFilter: { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 } });
  const create = document.createElement;
  document.createElement = tag => Object.assign(create(tag), { dataset: {} });
  for (const [prefix, suffix] of [['', ''], ['До ', ''], ['', ' после'], ['До ', ' после']]) {
    const before = new Text(prefix + ':7tv'), after = new Text('Cat:' + suffix);
    const id = new Text('a'.repeat(26));
    id.parentElement = { nodeName: 'SUB', tagName: 'SUB', childNodes: [id], textContent: id.data,
      previousSibling: before, nextSibling: after, closest: () => null };
    document.createTreeWalker = (_body, _kind, filter) => {
      let next = filter.acceptNode(id) === 1;
      return { currentNode: id, nextNode() { const hit = next; next = false; return hit; } };
    };
    let left, right, inserted;
    document.createRange = () => ({
      setStartBefore(node) { assert.equal(node, before); left = null; },
      setEndAfter(node) { assert.equal(node, after); right = null; },
      setStart(node, index) { left = node.data.slice(0, index); },
      setEnd(node, index) { right = node.data.slice(index); },
      extractContents: () => ({}), insertNode(node) { inserted = node; }
    });
    ctx.renderSevenTvFormattedLegacyCodes({ querySelector: () => id.parentElement });
    assert.deepEqual([left, right], [prefix || null, suffix || null]);
    assert.equal(inserted.children[0].children[0].alt, 'Cat');
  }
});

test('Исчезнувший из набора короткий код 7TV получает новый ID, явный ID остаётся прежним (#119)', async () => {
  const { ctx, document } = sevenTvLightboxContext();
  const a = 'a'.repeat(24), b = 'b'.repeat(24);
  const post = { isConnected: true, closest: () => null, querySelector: () => null };
  let content = [':Kappa: :7tv~' + a + '~Kappa:'];
  const create = document.createElement;
  document.createElement = tag => Object.assign(create(tag), {
    dataset: {}, replaceChildren(...children) { this.children = children; },
    replaceWith(value) { content.splice(content.indexOf(this), 1, value); }
  });
  document.createDocumentFragment = () => document.createElement('fragment');
  document.createTreeWalker = () => {
    const nodes = content.filter(s => typeof s === 'string' && s.trim()).map(data => ({
      data, parentElement: { closest: s => s.includes('.PostStream-item') },
      replaceWith(fragment) { content.splice(content.indexOf(data), 1, ...fragment.children); }
    }));
    return { nextNode() { return this.currentNode = nodes.shift(); } };
  };
  const spans = () => content.filter(s => typeof s !== 'string');
  const ids = () => spans().map(span => span.children[0].children[0].src.split('/')[4]);
  document.body = {};
  document.querySelectorAll = s => s.includes('.fp-7tv-text') ? spans() : s.startsWith('.Post-body') ? [post] : [];
  let changed, reply;
  const requests = [];
  Object.assign(ctx, {
    queueMicrotask, NodeFilter: { SHOW_TEXT: 4 }, getExtensionStorage: () => ({}), safeStorageGet: async () => ({}),
    chrome: { storage: { onChanged: { addListener(fn) { changed = fn; } } }, runtime: {
      sendMessage: async () => ({ timestamp: 1, emotes: { Kappa: a } }),
      connect: () => ({ onMessage: { addListener(fn) { reply = fn; } }, onDisconnect: { addListener() {} },
        postMessage({ name }) { requests.push(name); }, disconnect() {} })
    } },
    createSevenTvPicker: () => ({ mount() {} })
  });
  ctx.settings.ui.sevenTvEnabled = true;
  vm.runInContext(transformSync(read('content/seven-tv.ts'), { loader: 'ts' }).code, ctx);
  ctx.startSevenTv();
  await flush();
  assert.deepEqual(ids(), [a, a]);
  changed({ 'fpp_mod_seven-tv_globalEmotes': { newValue: { timestamp: 2, emotes: {} } } }, 'local');
  assert.deepEqual(ids(), [a]);
  assert.ok(content.includes(':Kappa:'));
  assert.deepEqual(requests, ['Kappa']);
  changed({ 'fpp_mod_seven-tv_knownNames': { newValue: [{ name: 'Kappa', id: b }] } }, 'local');
  reply(b);
  assert.deepEqual(ids(), [b, a]);
  changed({ 'fpp_mod_seven-tv_knownNames': { newValue: [{ name: 'Kappa', id: a }] } }, 'local');
  assert.deepEqual(ids(), [a, a]);
  assert.deepEqual(requests, ['Kappa']);
});

test('Отключение 7TV возвращает код в чужой пост и закрывает только смайл (#129, #131)', async () => {
  const { ctx, document } = sevenTvLightboxContext();
  ctx.settings.ui.sevenTvEnabled = false;
  const original = ':7tv~' + 'a'.repeat(24) + '~AYAYA:';
  let content = original, picker = false, calls = 0;
  const post = { isConnected: true, querySelector: () => null, closest: () => null };
  const create = document.createElement;
  document.createElement = tag => Object.assign(create(tag), { dataset: {} });
  document.createDocumentFragment = () => document.createElement('fragment');
  document.createTreeWalker = () => {
    let remaining = content === original;
    return {
      nextNode() { const hit = remaining; remaining = false; return hit; },
      currentNode: { data: original, replaceWith(fragment) {
        assert.equal(fragment.children.length, 1);
        content = fragment.children[0];
        content.replaceWith = value => { content = value; };
      } }
    };
  };
  document.body = {};
  document.getElementById = () => null;
  document.querySelectorAll = selector => selector.includes('.Post-body') ? [post]
    : selector.includes('[data-fpp-plugin-node') && content !== original ? [content] : [];
  ctx.window.removeEventListener = () => {};
  Object.assign(ctx, {
    queueMicrotask, NodeFilter: { SHOW_TEXT: 4 },
    getExtensionStorage: () => null, safeStorageGet: async () => ({}),
    chrome: { runtime: { sendMessage() { calls++; } } },
    createSevenTvPicker() { picker = true; return { mount() {}, destroy() { picker = false; } }; }
  });
  vm.runInContext(transformSync(read('content/seven-tv.ts'), { loader: 'ts' }).code, ctx);
  ctx.syncSevenTvState();
  await flush();
  assert.deepEqual([content, picker, calls], [original, false, 0]);
  ctx.settings.ui.sevenTvEnabled = true;
  ctx.syncSevenTvState();
  await flush();
  assert.ok(picker);
  const button = content.children[0];
  button.children[0].closest = () => null;
  button.dispatchEvent(new Event('click'));
  assert.ok(!ctx.mediaLightbox.hidden);
  ctx.settings.ui.sevenTvEnabled = false;
  ctx.syncSevenTvState();
  await flush();
  assert.deepEqual([content, picker, calls, ctx.mediaLightbox.hidden], [original, false, 1, true]);
  ctx.openMediaLightbox([{ kind: 'image', src: 'https://forum-cdn.exbo.net/test.png' }], 0);
  ctx.syncSevenTvState();
  assert.ok(!ctx.mediaLightbox.hidden);
});

test('Смешанный предпросмотр открывает выбранный смайл 7TV и отдельно обычную картинку (#131)', () => {
  const { ctx, document, emote } = sevenTvLightboxContext();
  const button = emote(), image = button.children[0];
  const photo = document.createElement('img');
  photo.src = 'https://forum-cdn.exbo.net/test.png';
  document.querySelector = () => ({ querySelectorAll: () => [photo, image] });
  for (const el of [photo, image]) {
    el.closest = selector => selector.includes('.fp-composer-preview img') || selector.includes('[data-fp-composer-preview]') ? el : null;
  }
  function click(target) {
    const event = Object.assign(new Event('click', { cancelable: true }), { button: 0 });
    Object.defineProperty(event, 'target', { value: target });
    document.dispatchEvent(event);
    if (!event.defaultPrevented && target === image) button.dispatchEvent(new Event('click'));
  }
  click(image);
  assert.equal(ctx.mlbActiveMediaEl.src, 'https://cdn.7tv.app/emote/' + 'a'.repeat(24) + '/4x.webp');
  assert.equal(ctx.mlbAuthorEl.textContent, 'AYAYA · Предпросмотр');
  assert.equal(ctx.mlbAuthorEl.title, ctx.mlbAuthorEl.textContent);
  assert.ok(ctx.mlbJumpBtn.hidden);
  ctx.closeMediaLightbox();
  click(photo);
  assert.equal(ctx.mlbActiveMediaEl.src, photo.src);
  assert.equal(ctx.mlbAuthorEl.title, '');
  assert.equal(ctx.mlbItems.length, 1);
});

test('Выключатель просмотрщика действует на уже показанные и новые смайлы 7TV (#131)', () => {
  const { ctx, emote } = sevenTvLightboxContext();
  const first = emote();
  first.children[0].closest = () => null;
  ctx.settings.ui.mediaLightboxEnabled = false;
  ctx.syncSevenTvZoomState();
  const second = emote();
  assert.ok(first.disabled && second.disabled);
  first.dispatchEvent(new Event('click'));
  assert.ok(ctx.mediaLightbox.hidden);
  ctx.settings.ui.mediaLightboxEnabled = true;
  ctx.syncSevenTvZoomState();
  assert.ok(!first.disabled && !second.disabled);
  first.dispatchEvent(new Event('click'));
  assert.equal(ctx.mlbAuthorEl.textContent, 'AYAYA');
  assert.ok(!ctx.mediaLightbox.hidden && ctx.mlbJumpBtn.hidden);
});

test('Смайл 7TV показывает автора и номер только для опубликованного сообщения (#131)', () => {
  const { ctx, emote } = sevenTvLightboxContext();
  const button = emote();
  const post = {
    getAttribute: key => ({ 'data-number': '44', 'data-id': '321' })[key],
    querySelector: () => ({ textContent: 'Tester' })
  };
  let editing = false;
  button.children[0].closest = selector => selector === '.PostStream-item' ? post : editing && selector.includes('.Post-preview');
  button.dispatchEvent(new Event('click'));
  assert.equal(ctx.mlbAuthorEl.textContent, 'AYAYA · @Tester');
  assert.equal(ctx.mlbPostEl.textContent, '#44');
  assert.ok(!ctx.mlbJumpBtn.hidden);
  let jumped;
  ctx.jumpToGalleryPost = item => { jumped = item; };
  ctx.mlbJumpBtn.dispatchEvent(new Event('click'));
  assert.deepEqual([jumped.postId, jumped.postNumber, jumped.author], ['321', 44, 'Tester']);
  editing = true;
  button.dispatchEvent(new Event('click'));
  assert.equal(ctx.mlbAuthorEl.textContent, 'AYAYA · Предпросмотр');
  assert.ok(ctx.mlbJumpBtn.hidden && ctx.mlbPostEl.hidden);
});

test('В предпросмотре 7TV нет кнопки и номера от ранее открытого поста (#145)', () => {
  const { ctx, emote } = sevenTvLightboxContext();
  ctx.openMediaLightbox([{ kind: 'image', src: 'photo.png', postNumber: 42 }], 0);
  assert.equal(ctx.mlbJumpBtn.textContent, 'К посту #42');
  ctx.closeMediaLightbox();
  const button = emote();
  button.children[0].closest = selector => selector.includes('.Post-preview') ? button : null;
  button.dispatchEvent(new Event('click'));
  assert.ok(ctx.mlbJumpBtn.hidden && ctx.mlbPostEl.hidden);
  assert.equal(ctx.mlbJumpBtn.textContent, '');
  assert.equal(ctx.mlbPostEl.textContent, '');
  assert.match(read('styles/media-lightbox.css'), /#forumplus-media-lightbox \[hidden\]\s*\{\s*display:\s*none\s*!important/);
});

test('Смена темы закрывает 7TV и исключает переход к посту в другой теме (#145)', () => {
  const { ctx, document, emote } = sevenTvLightboxContext();
  const button = emote();
  const post = { getAttribute: key => key === 'data-number' ? '44' : '321', querySelector: () => null };
  button.children[0].closest = selector => selector === '.PostStream-item' ? post : null;
  const route = () => document.dispatchEvent(new Event('fpp-qr:route-change'));
  const jumps = [];
  ctx.jumpToGalleryPost = item => jumps.push(item.postNumber);
  button.dispatchEvent(new Event('click'));
  ctx.window.location.pathname = '/d/32-slug/45';
  route();
  assert.ok(!ctx.mediaLightbox.hidden && !ctx.mlbJumpBtn.hidden);
  ctx.window.location.pathname = '/d/99';
  route();
  assert.ok(ctx.mediaLightbox.hidden);
  ctx.window.location.pathname = '/d/32';
  button.dispatchEvent(new Event('click'));
  ctx.window.location.pathname = '/d/99';
  ctx.mlbJumpBtn.dispatchEvent(new Event('click'));
  assert.ok(ctx.mediaLightbox.hidden);
  assert.deepEqual(jumps, []);
});

test('Подсветка оставляет целыми текстовые коды 7TV и разбитый Flarum код с sub (#138)', () => {
  class Text {
    constructor(value) { this.nodeValue = this.data = value; this.length = value.length; }
  }
  const marks = [];
  const body = { closest: () => null, querySelectorAll: () => [], replaceChild() {} };
  const id = 'a'.repeat(24);
  const left = new Text('AYAYA :AYAYA: :7tv~' + id + '~AYAYA: :7tv');
  const right = new Text('AYAYA: 7tv');
  const middle = new Text(id);
  const sub = { nodeName: 'SUB', childNodes: [middle], textContent: id, previousSibling: left, nextSibling: right, ...body };
  left.nextSibling = right.previousSibling = middle.parentElement = middle.parentNode = sub;
  left.parentElement = right.parentElement = left.parentNode = right.parentNode = body;
  const document = {
    createTreeWalker() {
      const nodes = [left, middle, right];
      return { nextNode: () => nodes.shift() };
    },
    createElement: tag => ({ tag }), createTextNode: value => new Text(value),
    createDocumentFragment: () => ({ appendChild(node) { if (node.tag === 'mark') marks.push(node.textContent); } })
  };
  const ctx = vm.createContext({ Text, document, NodeFilter: { SHOW_TEXT: 4 } });
  vm.runInContext(transformSync(read('content/seven-tv-renderer.ts'), { loader: 'ts' }).code, ctx);
  run(ctx, 'content/feed-highlights-and-toolbar');
  const regex = /AYAYA|7tv|a{24}/gi;
  ctx.applyKeywordHighlights(body, regex, true);
  assert.deepEqual(marks, ['AYAYA', '7tv']);
  marks.length = 0;
  ctx.applyKeywordHighlights(body, regex, false);
  assert.equal(marks.length, 9);
});

test('7TV учитывает текст по обе стороны подсветки и строчной разметки до чтения кэша и поиска (#144)', () => {
  const { ctx, document } = sevenTvLightboxContext();
  const lookups = [], requests = [];
  ctx.NodeFilter = { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 };
  const render = ctx.createSevenTvPostRenderer(name => { lookups.push(name); }, name => requests.push(name));
  const body = { nodeName: 'DIV', isConnected: true, querySelector: () => null,
    closest: s => s.includes('.PostStream-item') };
  const text = data => ({ nodeType: 3, nodeValue: data, data, parentElement: body });
  function wrap(nodeName, child) {
    const el = { nodeType: 1, nodeName, firstChild: child, lastChild: child, parentElement: body, closest: body.closest };
    if (child) child.parentElement = el;
    return el;
  }
  const check = (name, left, right) => {
    const node = text(':' + name + ':');
    const parent = wrap('EM', node);
    parent.previousSibling = left;
    parent.nextSibling = right;
    document.createTreeWalker = () => {
      let next = node;
      return { nextNode() { this.currentNode = next; next = null; return this.currentNode; } };
    };
    render(body);
  };
  check('Demo42', wrap('MARK', text('host')));
  check('Right', null, wrap('STRONG', wrap('MARK', text('текст'))));
  check('Number', text('123'));
  check('Underline', null, text('_'));
  check('Empty', Object.assign(wrap('SPAN'), { previousSibling: text('字') }));
  check('Valid', wrap('MARK', text('host ')), text('!'));
  check('Break', Object.assign(wrap('BR'), { previousSibling: text('host') }));
  check('Paragraph', wrap('P', text('слово')));
  assert.deepEqual(lookups, ['Valid', 'Break', 'Paragraph']);
  assert.deepEqual(requests, lookups);
});

test('Режим рядов редактора применяется сразу, повторная синхронизация не запускает resize (#175)', () => {
  const classes = new Set();
  const root = { classList: {
    contains: key => classes.has(key),
    toggle(key, on) { if (on) classes.add(key); else classes.delete(key); }
  } };
  let open = true;
  const events = [];
  const ctx = vm.createContext({
    Event, document: { querySelector: () => open ? {} : null },
    window: { requestAnimationFrame: fn => fn(), dispatchEvent: event => events.push(event.type) }
  });
  run(ctx, 'content/theme-root-sync');
  const sync = (ui, active = true) => ctx.syncComposerToolbarLayout(root, ui, active);
  for (const key of ['composerLayoutFixEnabled', 'composerPreviewEnabled', 'composerTemplatesEnabled', 'sevenTvEnabled']) {
    sync({ [key]: true });
    assert.deepEqual([...classes], ['fp-composer-tools']);
  }
  sync({});
  assert.equal(classes.size, 0);
  const twoRows = { composerTwoRowsEnabled: true };
  sync(twoRows);
  sync(twoRows);
  assert.deepEqual([...classes], ['fp-composer-tools', 'fp-composer-two-rows']);
  assert.deepEqual(events, ['resize']);
  sync(twoRows, false);
  assert.equal(classes.size, 0);
  open = false;
  sync(twoRows);
  assert.deepEqual(events, ['resize', 'resize']);
});

test('Смена раскладки одной нативной командой сохраняет выделение и код 7TV (#138)', () => {
  const code = ':7tv~' + 'a'.repeat(24) + '~AYAYA:';
  const field = {
    value: 'xx ghbdtn ' + code + ' yy', selectionStart: 3, selectionEnd: 16,
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; },
    focus() { document.activeElement = this; }
  };
  const calls = [];
  const document = { execCommand(cmd, showUI, value) { calls.push([cmd, showUI, value]); return true; } };
  const ctx = vm.createContext({ core, document, markFeatureSeen() {} });
  run(ctx, 'content/theme-panel/composer-text-tools');
  assert.equal(ctx.fixComposerFieldLayout(field), true);
  assert.deepEqual(calls, [['insertText', false, 'привет ' + code.slice(0, 6)]]);
  assert.deepEqual([field.selectionStart, field.selectionEnd], [3, 16]);
});

test('Закладку из одного смайла можно найти по его имени, оригинал поста сохраняется (#119)', () => {
  const image = { nodeType: 1, alt: 'PepeLaugh', matches: selector => selector.includes('img.fp-7tv-emote') };
  const nodes = [image];
  const ctx = vm.createContext({
    NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 }, Node: { TEXT_NODE: 3 },
    document: { createTreeWalker: () => ({ nextNode: () => nodes.shift() }) }
  });
  run(ctx, 'content/post-enhancements');
  const post = { textContent: '', querySelector: () => image };
  const excerpt = ctx.postBookmarkExcerpt(post);
  assert.equal(excerpt, ':PepeLaugh:');
  assert.equal(post.textContent, '');
  assert.equal(core.filterBookmarkFeed([{ excerpt }], 'pepelaugh').length, 1);
  nodes.push({ nodeType: 3, nodeValue: 'до ' }, image, { nodeType: 3, nodeValue: ' после' });
  assert.equal(ctx.postBookmarkExcerpt(post), 'до :PepeLaugh: после');
  assert.equal(ctx.postBookmarkExcerpt({ textContent: '  обычный   текст ', querySelector: () => null }), 'обычный текст');
});

test('Закладки учитывают тип указателя во всех трёх точках входа (#119)', () => {
  const buttons = new Map(['[data-fast-open-feed]', '[data-stats-open-feed]', '[data-open-feed]'].map(s => [s, new EventTarget()]));
  let focused;
  const modal = Object.assign(new EventTarget(), {
    querySelectorAll: () => [], querySelector: s => ['[data-bf-search]', '[data-bf-close]'].includes(s)
      ? Object.assign(new EventTarget(), { focus() { focused = s; } }) : null
  });
  const ctx = vm.createContext({
    core, window: { matchMedia: () => ({ matches: false }) }, panel: { querySelector: s => buttons.get(s), querySelectorAll: () => [] },
    bookmarksFeedModal: modal, openBookmarksFeedBtn: buttons.get('[data-open-feed]'), applyExtensionThemeAttrs() {}, markFeatureSeen() {}
  });
  run(ctx, 'content/shared-state-and-hooks', 'content/theme-panel/bookmarks-feed-modal',
    'content/theme-panel/fast-action-buttons', 'content/theme-panel/activity-stats');
  for (const button of buttons.values()) {
    for (const pointerType of ['mouse', 'pen', 'touch']) {
      focused = null;
      button.dispatchEvent(Object.assign(new Event('click'), { pointerType }));
      assert.equal(focused, pointerType === 'mouse' ? '[data-bf-search]' : '[data-bf-close]');
    }
  }
});

test('При сокращении движения анонс 7TV статичен и закрывается общим выключателем без сессии (#119)', async () => {
  const motion = Object.assign(new EventTarget(), { matches: true });
  const window = Object.assign(new EventTarget(), { matchMedia: () => motion, setTimeout: () => 1, clearTimeout() {} });
  let dialog, image, active = true;
  const document = {
    getElementById: () => dialog, body: { append() {} },
    createElement(tag) {
      const node = Object.assign(new EventTarget(), {
        dataset: {}, setAttribute() {}, append() {}, showModal() {}, remove() { dialog = null; },
        close() { this.dispatchEvent(new Event('close')); }
      });
      if (tag === 'dialog') dialog = node;
      if (tag === 'img') image = node;
      return node;
    }
  };
  const ctx = vm.createContext({
    window, document, performance, settings: { ui: { sevenTvEnabled: false } }, isForumPlusActive: () => active,
    chrome: { runtime: { getManifest: () => ({ version: '1.0.9' }), getURL: name => name } }
  });
  for (const file of ['seven-tv', 'seven-tv-intro']) {
    vm.runInContext(transformSync(read('content/' + file + '.ts'), { loader: 'ts' }).code, ctx);
  }
  const closed = ctx.openSevenTvIntro({ markSeen: false });
  assert.equal(image.src, 'setting-examples/seven-tv-picker.png');
  motion.matches = false;
  motion.dispatchEvent(new Event('change'));
  assert.equal(image.src, 'assets/whats-new-7tv.gif');
  active = false;
  ctx.syncSevenTvState();
  assert.equal(dialog, null);
  await closed;
  ctx.openSevenTvIntro({ markSeen: false });
  assert.equal(dialog, null);
});

test('Нажатия в окне новинок сохраняют панель настроек, нажатие вне панели по-прежнему закрывает её (#119)', () => {
  let outside, closed = 0;
  const ctx = vm.createContext({
    document: { addEventListener(type, fn) { if (type === 'pointerdown') outside = fn; } },
    panel: { classList: { contains: () => true }, contains: () => false },
    suppressOutsideCloseUntil: 0, cpPopover: null, fontPopover: null, notePopover: null,
    fontPreviewPopup: null, fontCatalogModal: null, bookmarksFeedModal: null, galleryModal: null,
    layoutEditorModal: null, profileEditorModal: null, launch: null, closePanel() { closed++; }
  });
  const src = read('content/theme-panel/panel-initial-render.ts');
  vm.runInContext(src.slice(src.indexOf("document.addEventListener('pointerdown'")), ctx);
  for (const pointerType of ['mouse', 'touch', 'pen']) {
    outside({ pointerType, target: { closest: selector => selector.includes('#fp-7tv-intro') } });
  }
  assert.equal(closed, 0);
  outside({ target: { closest: () => null } });
  assert.equal(closed, 1);
});

function createIntroRuntime() {
  let onConnect;
  const ports = new Set();
  const runtime = {
    id: 'test', getManifest: () => ({ version: '1.0.9' }), getURL: name => name,
    onInstalled: { addListener() {} }, onMessage: { addListener() {} },
    onConnect: { addListener(fn) { onConnect = fn; } },
    connect({ name }) {
      let deliver, receive, close, disconnected;
      const port = {
        name, sender: { id: runtime.id, url: 'https://forum.exbo.net/' },
        onMessage: { addListener(fn) { receive = fn; } },
        onDisconnect: { addListener(fn) { close = fn; } },
        postMessage(value) { queueMicrotask(() => deliver(value)); },
        drop() { close?.(); port.disconnect(); },
        disconnect() { if (ports.delete(port)) disconnected(); }
      };
      ports.add(port);
      queueMicrotask(() => onConnect(port));
      return {
        onMessage: { addListener(fn) { deliver = fn; } },
        onDisconnect: { addListener(fn) { disconnected = fn; } },
        postMessage(value) { receive(value); },
        disconnect() { if (ports.delete(port)) close?.(); }
      };
    }
  };
  vm.runInNewContext(read('../../background.js'), { chrome: { runtime } });
  return { runtime, ports };
}

function introWindow(runtime, data) {
  const motion = Object.assign(new EventTarget(), { matches: false });
  let now = 0, dialog, timer, shown = 0, writes = 0, pulse;
  const window = Object.assign(new EventTarget(), {
    matchMedia: () => motion, setTimeout(fn) { timer = fn; return 1; }, clearTimeout() { timer = null; },
    setInterval(fn) { pulse = fn; return 2; }, clearInterval() { pulse = null; }
  });
  window.top = window;
  const document = Object.assign(new EventTarget(), {
    hidden: false, getElementById: () => dialog, querySelector: () => true,
    body: { append(node) { dialog = node; } },
    createElement() {
      return Object.assign(new EventTarget(), {
        dataset: {}, setAttribute() {}, append(...children) { this.children = children; },
        showModal() { shown++; }, remove() { dialog = null; }, focus() {},
        close() { this.dispatchEvent(new Event('close')); },
        click() { if (!this.disabled) this.dispatchEvent(new Event('click')); }
      });
    }
  });
  const ctx = vm.createContext({
    window, document, AbortController, performance: { now: () => now }, isForumPlusActive: () => true,
    safeStorageGet: async () => ({ ...data }), safeStorageSet: async delta => { Object.assign(data, delta); writes++; },
    chrome: { runtime }
  });
  vm.runInContext(transformSync(read('content/seven-tv-intro.ts'), { loader: 'ts' }).code, ctx);
  return {
    ctx, motion, document, advance() { now += 5000; timer(); },
    get dialog() { return dialog; }, get shown() { return shown; },
    get writes() { return writes; }, get pulse() { return pulse; }
  };
}

test('Два окна делят один автопоказ 7TV до завершения записи, ручной просмотр независим', async () => {
  const { runtime, ports } = createIntroRuntime();
  const data = { fpp_7tv_intro_version: '1.0.9' };
  const first = introWindow(runtime, data), second = introWindow(runtime, data);
  first.ctx.scheduleSevenTvIntro();
  second.ctx.scheduleSevenTvIntro();
  await flush();
  assert.deepEqual([first.shown, second.shown, ports.size], [1, 0, 1]);
  first.pulse();
  const manual = second.ctx.openSevenTvIntro({ markSeen: false });
  second.dialog.dispatchEvent(new Event('cancel'));
  await manual;
  assert.deepEqual([second.writes, ports.size], [0, 1]);
  const write = Promise.withResolvers();
  const save = first.ctx.safeStorageSet;
  first.ctx.safeStorageSet = delta => write.promise.then(() => save(delta));
  first.advance();
  first.dialog.dispatchEvent(new Event('cancel'));
  second.ctx.scheduleSevenTvIntro();
  await flush();
  assert.deepEqual([first.dialog, second.dialog, first.writes, ports.size], [null, null, 0, 1]);
  write.resolve();
  await flush();
  assert.deepEqual([first.writes, first.pulse, ports.size], [1, null, 0]);
  // Запоздалое первое чтение вернуло состояние до записи. Получив порт, проверяем ещё раз.
  const readSeen = second.ctx.safeStorageGet;
  second.ctx.safeStorageGet = async () => {
    second.ctx.safeStorageGet = readSeen;
    return { fpp_7tv_intro_version: '1.0.9' };
  };
  second.ctx.scheduleSevenTvIntro();
  await flush();
  assert.deepEqual([second.shown, ports.size], [1, 0]);
});

test('Выгрузка страницы, потеря порта и выключение Forum+ прерывают автопоказ 7TV без отметки', async () => {
  const { runtime, ports } = createIntroRuntime();
  const data = { fpp_7tv_intro_version: '1.0.9' };
  const first = introWindow(runtime, data), second = introWindow(runtime, data);
  first.ctx.scheduleSevenTvIntro();
  await flush();
  assert.ok(first.dialog);
  first.ctx.window.dispatchEvent(new Event('pagehide'));
  await flush();
  assert.deepEqual([first.dialog, first.writes, first.pulse, ports.size], [null, 0, null, 0]);
  second.ctx.scheduleSevenTvIntro();
  await flush();
  assert.ok(second.dialog);
  [...ports][0].drop();
  await flush();
  assert.deepEqual([second.dialog, second.writes, second.pulse], [null, 0, null]);
  second.ctx.scheduleSevenTvIntro();
  await flush();
  second.advance();
  vm.runInContext(transformSync(read('content/seven-tv.ts'), { loader: 'ts' }).code, second.ctx);
  second.ctx.isForumPlusActive = () => false;
  second.ctx.syncSevenTvState();
  await flush();
  assert.deepEqual([second.dialog, second.writes, second.pulse, ports.size], [null, 0, null, 0]);
});

test('Анонс с одной карточкой 7TV помнит закрытие и не пишет отметку при повторе или прерывании (#135)', async () => {
  const { runtime, ports } = createIntroRuntime();
  const data = { fpp_7tv_intro_version: '1.0.9' };
  const page = introWindow(runtime, data);
  const { ctx, motion, document } = page;
  document.hidden = true;
  ctx.scheduleSevenTvIntro();
  await flush();
  assert.equal(ports.size, 0);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  ctx.scheduleSevenTvIntro();
  await flush();
  assert.equal(page.shown, 1);
  page.dialog.close();
  await flush();
  assert.equal(page.writes, 0);
  ctx.scheduleSevenTvIntro();
  await flush();
  const [heading, title, image, , actions] = page.dialog.children[0].children;
  const [back, next] = actions.children;
  assert.equal(heading.textContent, 'Что нового в Forum+');
  assert.equal(title.textContent, 'Смайлы 7TV');
  assert.equal(image.src, 'assets/whats-new-7tv.gif');
  assert.equal(back.hidden, true);
  assert.equal(next.textContent, 'Понятно (5с)');
  assert.equal(next.disabled, true);
  motion.matches = true;
  motion.dispatchEvent(new Event('change'));
  assert.equal(image.src, 'setting-examples/seven-tv-picker.png');
  page.advance();
  assert.equal(next.textContent, 'Понятно');
  next.click();
  await flush();
  assert.equal(page.dialog, null);
  assert.equal(data.fpp_last_seen_version, '1.0.9');
  ctx.scheduleSevenTvIntro();
  await flush();
  assert.equal(page.shown, 2);
  const replay = ctx.openSevenTvIntro({ markSeen: false });
  assert.equal(page.dialog.children[0].children[4].children[1].disabled, false);
  page.dialog.dispatchEvent(new Event('cancel'));
  await replay;
  assert.equal(page.shown, 3);
  assert.equal(page.writes, 1);

  // Навигация для будущих выпусков с несколькими новинками.
  vm.runInContext("releaseIntroCards.push({ ...releaseIntroCards[0], title: 'Второй пример' })", ctx);
  const multiple = ctx.openSevenTvIntro({ markSeen: false });
  const [counter, cardTitle, , , controls] = page.dialog.children[0].children;
  const [prev, forward] = controls.children;
  assert.equal(forward.textContent, 'Далее');
  forward.click();
  assert.equal(counter.textContent, 'Что нового в Forum+ · 2 из 2');
  assert.equal(cardTitle.textContent, 'Второй пример');
  assert.equal(prev.hidden, false);
  prev.click();
  assert.equal(cardTitle.textContent, 'Смайлы 7TV');
  assert.equal(prev.hidden, true);
  forward.click();
  forward.click();
  await multiple;
  assert.equal(page.writes, 1);
  assert.equal(ports.size, 0);
});

test('Прямой вызов просмотрщика из превью учитывает оба выключателя (#140)', () => {
  const { ctx } = sevenTvLightboxContext();
  const open = () => ctx.window.__FPP_OPEN_LIGHTBOX__([{
    kind: 'image', src: 'https://forum-cdn.exbo.net/test.png', discussionId: '777', postNumber: 1
  }], 0);
  ctx.settings.ui.mediaLightboxEnabled = false;
  open();
  assert.ok(ctx.mediaLightbox.hidden);
  ctx.settings.ui.mediaLightboxEnabled = true;
  ctx.globalEnabled = false;
  open();
  assert.ok(ctx.mediaLightbox.hidden);
  ctx.globalEnabled = true;
  open();
  assert.equal(ctx.mediaLightbox.hidden, false);
  assert.equal(ctx.mlbItems[0].discussionId, '777');
});

test('Сенсорный экран с точным указателем не вызывает клавиатуру, мышь сохраняет автофокус (#125)', () => {
  const ctx = vm.createContext({ core, window: { matchMedia: q => ({ matches: q.includes('hover: none') }) } });
  run(ctx, 'content/shared-state-and-hooks', 'content/ambient-rain');
  assert.equal(ctx.shouldFocusSearch({ pointerType: 'mouse' }), true);
  assert.equal(ctx.shouldFocusSearch({ pointerType: 'touch' }), false);
  assert.equal(ctx.shouldFocusSearch({ pointerType: 'pen' }), false);
  assert.equal(ctx.shouldFocusSearch({}), false);
  const mobile = ctx.createRainPool(414, 779, 1, false);
  ctx.window.matchMedia = () => ({ matches: false });
  assert.equal(ctx.shouldFocusSearch({}), true);
  const desktop = ctx.createRainPool(414, 779, 1, false);
  assert.equal(desktop.drops.length, 34);
  assert.equal(desktop.streaks.length, 115);
  assert.ok(mobile.drops.length > 0 && mobile.drops.length < desktop.drops.length);
  assert.ok(mobile.streaks.length > 0 && mobile.streaks.length < desktop.streaks.length);
});

test('Ползунок отличает прокрутку от касания и отменяет жест с учётом событий Firefox Android (#125)', () => {
  const listeners = new Map(), writes = [], timers = [];
  const target = {
    addEventListener(type, fn, capture) { listeners.set(type + !!capture, fn); },
    removeEventListener(type, fn, capture) {
      if (listeners.get(type + !!capture) === fn) listeners.delete(type + !!capture);
    },
  };
  const range = {
    min: '0', max: '100', value: '12', step: '1', matches: () => true,
    getBoundingClientRect: () => ({ left: 0, width: 118 }),
    style: { setProperty() {} }, classList: { add() {}, remove() {} }, focus() {},
    dispatchEvent(e) { writes.push([e.type, this.value]); },
  };
  const src = read('content/theme-panel/panel-open-close-and-sliders.ts');
  vm.runInNewContext(src.slice(src.indexOf('function updateRangeFromClientX')), {
    Event, panel: target, window: { ...target, setTimeout(fn) { timers.push(fn); } },
  });
  const pointer = (type, x, y, pointerType = 'touch') => listeners.get(type + (type !== 'pointerdown'))({
    type, target: range, pointerId: 1, pointerType, isPrimary: true,
    button: 0, clientX: x, clientY: y, preventDefault() {},
  });
  function nativeChange(type) {
    range.value = '99';
    let blocked = false;
    listeners.get(type + 'true')({ target: range, isTrusted: true, stopImmediatePropagation() { blocked = true; } });
    assert.ok(blocked);
  }
  function end(type, x, y, expected) {
    pointer(type, x, y);
    nativeChange('input');
    nativeChange('change');
    assert.equal(range.value, expected);
    timers.shift()();
    assert.deepEqual([...listeners.keys()].sort(), ['inputfalse', 'pointerdownfalse']);
  }
  pointer('pointerdown', 49, 100);
  nativeChange('input');
  pointer('pointermove', 51, 135);
  end('pointerup', 51, 136, '12');
  assert.deepEqual(writes, []);
  pointer('pointerdown', 49, 100);
  pointer('pointermove', 69, 100);
  end('pointercancel', 0, 0, '12');
  assert.deepEqual(writes.splice(0), [['input', '60'], ['input', '12']]);
  pointer('pointerdown', 49, 100);
  end('pointerup', 49, 100, '40');
  assert.deepEqual(writes, [['input', '40'], ['change', '40']]);
  writes.length = 0;
  Object.assign(range, { min: '320', max: '440', step: '4', value: '364',
    getBoundingClientRect() { return { left: 1093 - Number(this.value), width: Number(this.value) - 54 }; }
  });
  pointer('pointerdown', 788, 100, 'mouse');
  pointer('pointermove', 788, 101, 'mouse');
  pointer('pointerup', 788, 101, 'mouse');
  assert.deepEqual(writes, [['input', '340'], ['change', '340']], 'смещение панели не меняет значение повторно');
});

test('Общий выключатель закрывает галерею и просмотрщик во второй вкладке без встречной записи (#119)', () => {
  let onChanged;
  const ctx = vm.createContext({
    document: { getElementById: () => null }, window: { __FORUM_PLUS_SPA_HOOKED: true },
    panel: { querySelector: () => null }, galleryModal: { hidden: false }, mediaLightbox: { hidden: false },
    chrome: { storage: { onChanged: { addListener(fn) { onChanged = fn; } } } },
    togglePanel() {}, globalEnabled: true, isSelfStorageWrite: () => false,
    WRITE_META_KEY: 'forumPlusWriteMeta', pendingMusicWrites: new Map(),
    syncLocalFontStorageChanges() {}, clearHoveredPostHighlight() {}, syncForumThemeRoot() {},
    syncLauncherAndPanelLayout() {}, applyPostEnhancements() {},
    closeThreadGalleryModal() { ctx.galleryModal.hidden = true; },
    closeMediaLightbox() { ctx.mediaLightbox.hidden = true; },
    safeStorageSet() { assert.fail('выключатель записан второй раз'); }
  });
  const toggle = read('content/theme-panel/global-toggle-and-profile-style-guard.ts');
  vm.runInContext(toggle.slice(toggle.indexOf('function setGlobalEnabled'), toggle.indexOf('syncGlobalToggleUiHook =')), ctx);
  run(ctx, 'content/core-api-and-storage-keys', 'content/theme-panel/spa-navigation-and-panel-api');
  onChanged({ fpp_global_enabled: { newValue: false } }, 'local');
  assert.deepEqual([ctx.globalEnabled, ctx.galleryModal.hidden, ctx.mediaLightbox.hidden], [false, true, true]);
});

function galleryDownloadFixture() {
  const { ctx } = emoteDownloadContext();
  const index = ctx.galleryThreadIndex = {};
  const requests = [], timers = [], items = [{ postNumber: 3, src: 'last.jpg' }];
  ctx.threadGalleryImages = () => items.slice();
  ctx.updateThreadGalleryIndex(index);
  ctx.galGridEl.children[0].children[0].dispatchEvent(new Event('click'));
  ctx.window.setTimeout = (fn, delay) => { if (delay === 1400) timers.push(fn); };
  ctx.fetch = () => new Promise(resolve => requests.push(() => resolve(new Response('image'))));
  return {
    ctx, timers, button: ctx.mlbDownloadBtn,
    start() { ctx.mlbDownloadBtn.dispatchEvent(new Event('click')); return requests.shift(); },
    prepend(postNumber) {
      items.unshift({ postNumber, src: postNumber + '.jpg' });
      ctx.updateThreadGalleryIndex(index);
    }
  };
}

test('Подгрузка страниц галереи сохраняет результат скачивания и возврат надписи «Скачать»', async () => {
  const { ctx, timers, button, start, prepend } = galleryDownloadFixture();
  const initial = ctx.mlbItems[0];
  const finish = start();
  prepend(2);
  assert.equal(ctx.mlbIndex, 1);
  assert.notEqual(ctx.mlbItems[1], initial);
  assert.equal(button.textContent, '⏳');
  finish();
  await flush();
  assert.equal(button.textContent, '✓ Сохранено');
  prepend(1);
  assert.equal(ctx.mlbIndex, 2);
  timers.shift()();
  assert.equal(button.textContent, 'Скачать');
});

test('Старое скачивание и таймер не меняют кнопку после смены файла и повторного нажатия', async () => {
  const { ctx, timers, button, start, prepend } = galleryDownloadFixture();
  prepend(2);
  const finishFirst = start();
  ctx.mlbPrevBtn.dispatchEvent(new Event('click'));
  assert.equal(button.textContent, 'Скачать');
  ctx.mlbNextBtn.dispatchEvent(new Event('click'));
  finishFirst();
  await flush();
  assert.equal(button.textContent, 'Скачать', 'возврат к той же картинке не возобновляет прошлый показ');
  const finishRepeat = start();
  finishRepeat();
  await flush();
  assert.equal(button.textContent, '✓ Сохранено');
  const finishLatest = start();
  timers.shift()();
  assert.equal(button.textContent, '⏳');
  finishLatest();
  await flush();
  assert.equal(button.textContent, '✓ Сохранено');
  ctx.mlbPrevBtn.dispatchEvent(new Event('click'));
  const finishOther = start();
  timers.shift()();
  assert.equal(button.textContent, '⏳');
  finishOther();
  await flush();
  assert.equal(button.textContent, '✓ Сохранено');
});

test('Галерея обновляет автора, описание и оригинал, сохраняя карточку и миниатюру', () => {
  const { ctx, countThumbs } = galleryContext();
  const index = ctx.galleryThreadIndex = {};
  const first = { postNumber: 1, src: 'first', author: 'first' };
  const last = { postNumber: 2, src: 'thumb', author: 'old', alt: 'old', href: 'https://example.org/old.jpg' };
  let items = [last], displayed;
  ctx.threadGalleryImages = () => items;
  ctx.renderMlbItem = () => { displayed = ctx.mlbItems[ctx.mlbIndex]; ctx.renderMlbStrip(); };
  ctx.updateThreadGalleryIndex(index);
  const card = ctx.galGridEl.children[0];
  const [button, meta, actions] = card.children;
  const image = button.children[0];
  button.dispatchEvent(new Event('click'));
  items = [first, { ...last, author: 'new', alt: 'new', href: 'https://example.org/new.jpg' }];
  ctx.updateThreadGalleryIndex(index);
  assert.equal(ctx.galGridEl.children[1], card);
  assert.equal(button.children[0], image);
  assert.equal(button.title, 'new');
  assert.equal(image.alt, 'new');
  assert.equal(meta.children[0].textContent, '@new');
  assert.equal(actions.children[1].href, items[1].href);
  assert.equal(displayed.href, items[1].href);
  items = [first, { ...last, alt: '', href: '' }];
  ctx.updateThreadGalleryIndex(index);
  assert.equal(actions.children.length, 1);
  assert.equal(meta.children[0].textContent, '@old');
  assert.equal(image.alt, 'Изображение #2');
  items = [first, last];
  ctx.updateThreadGalleryIndex(index);
  assert.equal(actions.children[1].href, last.href);
  assert.equal(countThumbs(), 4, 'две карточки и две миниатюры в просмотрщике');
});

test('gallery renders only new thumbnails, pauses hidden scans and resumes from the next page', async () => {
  const { ctx, galleryModal, document, requests, countThumbs } = galleryContext();
  ctx.collectThreadGalleryImages = () => [{ postNumber: 1001, src: 'last' }];
  ctx.collectPostGalleryImages = (_, post) => [{ ...post, src: String(post.postNumber) }];
  const index = ctx.threadPostIndex = { id: '32', offset: 0, scanned: 0, posts: new Map() };
  ctx.openThreadGalleryHook([], index);
  const last = ctx.galGridEl.children[0];
  last.children[0].dispatchEvent(new Event('click'));
  assert.equal(ctx.mlbIndex, 0);
  const respond = async n => {
    const rows = Array.from({ length: 50 }, (_, i) => ({ number: n * 50 + i + 1, author: 'demo' }));
    const scanned = rows.at(-1).number;
    assert.equal(requests[n].offset, n * 50);
    requests[n].resolve({ ok: true, rows, scanned, lastNumber: scanned, total: 1000, next: scanned === 1000 ? null : scanned });
    await flush();
  };
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  await respond(0);
  assert.equal(requests.length, 1);
  assert.equal(countThumbs(), 1);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  const firstThumb = ctx.mlbStripEl.children[0];
  for (let n = 1; n < 20; n++) await respond(n);
  // 1001 в сетке и столько же в ленте открытого просмотрщика.
  assert.equal(countThumbs(), 2002);
  assert.equal(ctx.mlbIndex, 1000);
  assert.equal(ctx.mlbItems[ctx.mlbIndex].src, 'last');
  assert.ok(ctx.mlbStripEl.children[0] === firstThumb);
  ctx.renderMlbItem = () => ctx.renderMlbStrip();
  firstThumb.dispatchEvent(new Event('click'));
  assert.equal(ctx.mlbIndex, 0);
  assert.equal(countThumbs(), 2002);
  assert.equal(ctx.galGridEl.children.length, 1001);
  assert.ok(ctx.galGridEl.children.at(-1) === last);
  last.children[0].dispatchEvent(new Event('click'));
  assert.equal(ctx.mlbIndex, 1000);
  ctx.mediaLightbox.hidden = true;
  ctx.closeThreadGalleryModal();
  assert.equal(ctx.galleryCards.size, 0);
  ctx.openThreadGalleryHook(ctx.threadGalleryImages(index), index);
  assert.equal(ctx.galGridEl.children.length, 1001);
  assert.equal(requests[20].offset, 1000);
  index.jumpPending = true;
  ctx.closeThreadGalleryModal();
  requests[20].resolve({ ok: true, rows: [], scanned: 1050, next: 1050, lastNumber: 1050 });
  await flush();
  assert.equal(requests[21].offset, 1050);
  index.jumpPending = false;
  ctx.openThreadGalleryHook(ctx.threadGalleryImages(index), index);
  ctx.window.location.pathname = '/d/33';
  document.dispatchEvent(new Event('fpp-qr:route-change'));
  requests[21].resolve({ ok: true, rows: [], scanned: 1100, next: 1100, lastNumber: 1100 });
  await flush();
  assert.ok(galleryModal.hidden);
  assert.equal(ctx.galleryCards.size, 0);
  assert.equal(requests.length, 22);
});

test('particle motion at 30, 60 and 144 Hz uses elapsed time and bounds a delayed frame', () => {
  const gradient = { addColorStop() {} };
  const canvas = new Proxy({}, { get: () => () => gradient });
  const simulate = (mode, fps) => {
    let step;
    const window = Object.assign(new EventTarget(), { requestAnimationFrame(fn) { step = fn; return 1; } });
    const ctx = vm.createContext({
      core, window, document: new EventTarget(), Math: Object.assign(Object.create(Math), { random: () => 0.5 }),
      getActiveAmbientEffectsList: () => [mode], isCanvasAmbientMode: () => true,
      ensureAmbientCanvas: () => ({ width: 1000, height: 1000, isConnected: true }), resizeAmbientCanvas() {}
    });
    run(ctx, 'content/shared-state-and-hooks', 'content/ambient-effect-pools', 'content/ambient-effect-renderer', 'content/ambient-animation-loop');
    const pool = ctx.createAmbientEffectPool(mode, 1000, 1000, 0.1, false);
    ctx.ambientPools[mode] = pool;
    ctx.ambientCtx = canvas;
    ctx.startAmbientAnimation();
    for (let frame = 0; frame <= fps; frame++) step(frame * 1000 / fps);
    const particle = (pool.items || pool)[0];
    const state = { phase: particle.phase, y: particle.y, rot: particle.rot, cooldown: pool.meteorCd };
    step(10000);
    assert.ok(particle.phase - state.phase <= 0.2, mode);
    return state;
  };
  for (const mode of ['stars', 'sparks', 'leaves', 'sakura', 'snow', 'fireflies', 'bubbles']) {
    const base = simulate(mode, 60);
    for (const fps of [30, 144]) {
      const current = simulate(mode, fps);
      for (const key of Object.keys(base)) {
        if (base[key] == null) continue;
        const tolerance = mode === 'fireflies' && key === 'y' ? 1 : 0.00001;
        assert.ok(Math.abs(current[key] - base[key]) < tolerance, mode + ' ' + fps + ' ' + key);
      }
    }
  }
});

test('Отказ записи шаблона сохраняет прежний выбор и введённое имя (#174)', async t => {
  for (const action of ['rename', 'delete', 'save']) {
    await t.test(action, async () => {
      const { b, area, local } = consentTabs();
      const src = read('content/theme-panel/panel-actions-and-backup.ts');
      vm.runInContext(src.slice(0, src.indexOf('// #40 Short Theme')), b);
      b.presets = core.normalizePresetsArray(local.presets);
      b.selectedPreset = 0;
      const input = { value: 'Моя тема' };
      area.set = async () => { throw new Error('Quota exceeded'); };
      const item = action === 'delete' ? null : { ...b.presets[0], name: input.value };
      await b.savePresetChange(action === 'save' ? 1 : 0, item, 'Готово', item && input);
      assert.equal(b.presets.length, 1);
      assert.equal(b.presets[b.selectedPreset]?.name, 'Прежняя тема');
      assert.equal(input.value, 'Моя тема');
    });
  }
});

test('После конфликта переименования нельзя удалить чужой шаблон с введённым именем (#174)', async () => {
  const { ctx: a, b, local, writes } = consentTabs();
  const button = new EventTarget();
  b.panel.querySelector = s => s === '[data-delete]' ? button : null;
  const src = read('content/theme-panel/panel-actions-and-backup.ts');
  vm.runInContext(src.slice(0, src.indexOf('// #40 Short Theme')), b);
  b.presets = core.normalizePresetsArray(local.presets);
  b.selectedPreset = 0;
  a.presets = core.normalizePresetsArray([{ name: 'Замена' }, { name: 'Моя тема' }]);
  assert.ok(await writeAppearanceSnapshot(a));
  await b.savePresetChange(0, { ...b.presets[0], name: 'Моя тема' }, 'Готово');
  button.dispatchEvent(new Event('click'));
  await flush();
  assert.equal(writes.length, 1);
  assert.equal(b.selectedPreset, -1);
  assert.deepEqual(local.presets.map(p => p.name), ['Замена', 'Моя тема']);
});

test('Изменения неподтверждённого шаблона не переходят к тёзке из другой вкладки (#174)', async t => {
  for (const action of ['удаление', 'переименование', 'подтверждённая правка']) {
    await t.test(action, async () => {
      const { ctx: a, b, local, writes } = consentTabs();
      const button = new EventTarget();
      b.panel.querySelector = s => s === '[data-delete]' ? button : null;
      const src = read('content/theme-panel/panel-actions-and-backup.ts');
      vm.runInContext(src.slice(0, src.indexOf('// #40 Short Theme')), b);
      b.presets = core.normalizePresetsArray(local.presets);
      b.selectedPreset = 0;
      const confirmed = action === 'подтверждённая правка';
      const names = action === 'удаление' ? ['Моя тема', 'Замена'] : ['Замена', 'Моя тема'];
      if (!confirmed) {
        a.presets = core.normalizePresetsArray(names.map(name => ({ name })));
        assert.ok(await writeAppearanceSnapshot(a));
      }
      const first = b.savePresetChange(0, { ...b.presets[0], name: 'Моя тема' }, 'Готово');
      const grant = delaySettingsLock(b);
      if (action === 'переименование') {
        void b.savePresetChange(0, { ...b.presets[0], name: 'Второе имя' }, 'Готово');
      } else {
        button.dispatchEvent(new Event('click'));
      }
      const second = b.pendingLocalSettingsWrite;
      await first;
      grant();
      assert.equal(await second, confirmed);
      if (confirmed) {
        assert.equal(local.presets.length, 0);
        return;
      }
      button.dispatchEvent(new Event('click'));
      await flush();
      assert.equal(b.selectedPreset, -1);
      assert.equal(writes.length, 1);
      assert.deepEqual(local.presets.map(p => p.name), names);
    });
  }
});

test('Отказ повторного чтения возвращает и шаблоны, подтверждённые предыдущей записью (#174, #176)', async () => {
  const { ctx: a, b, local, area, deliver } = consentTabs();
  a.presets = core.normalizePresetsArray([{ name: 'Свежая тема' }]);
  assert.ok(await writeAppearanceSnapshot(a));
  const first = b.saveUserNote('bob', 'Первая');
  const release = delaySettingsLock(b);
  b.settings.ui.compactFeedEnabled = true;
  const edit = b.saveStorage();
  deliver(0);
  await first;
  area.get = async () => { throw new Error('Storage unavailable'); };
  release(false);
  assert.equal(await edit, false);
  assert.equal(b.settings.ui.userNotes.bob, 'Первая');
  assert.equal(b.settings.ui.compactFeedEnabled, false);
  assert.equal(b.presets[0].name, local.presets[0].name);
  assert.equal(b.selectedPreset, -1);
});

test('При недоступном контексте расширения панель возвращает последнее сохранённое оформление (#176)', async () => {
  const { b, local } = consentTabs();
  b.settings.ui.compactFeedEnabled = true;
  b.gradient = core.normalizeGradient({ enabled: true });
  delete b.chrome.runtime.id;
  assert.equal(await b.saveStorage(), false);
  assert.equal(b.extensionStorageUnavailable, true);
  assert.equal(b.settings.ui.compactFeedEnabled, local.settings.ui.compactFeedEnabled);
  assert.equal(b.gradient.enabled, local.gradient.enabled);
});
