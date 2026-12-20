import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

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

test('gallery renders only new thumbnails, pauses hidden scans and resumes from the next page', async () => {
  class Element extends EventTarget {
    children = [];
    classList = { add() {}, remove() {} };
    style = { setProperty() {}, removeProperty() {} };
    set innerHTML(value) { this.children = []; }
    append(...children) { this.children.push(...children); }
    appendChild(child) { this.append(child); }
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
  assert.equal(thumbnails, 1);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  const firstThumb = ctx.mlbStripEl.children[0];
  for (let n = 1; n < 20; n++) await respond(n);
  // 1001 в сетке и столько же в ленте открытого просмотрщика.
  assert.equal(thumbnails, 2002);
  assert.equal(ctx.mlbIndex, 1000);
  assert.equal(ctx.mlbItems[ctx.mlbIndex].src, 'last');
  assert.ok(ctx.mlbStripEl.children[0] === firstThumb);
  ctx.renderMlbItem = () => ctx.renderMlbStrip();
  firstThumb.dispatchEvent(new Event('click'));
  assert.equal(ctx.mlbIndex, 0);
  assert.equal(thumbnails, 2002);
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
