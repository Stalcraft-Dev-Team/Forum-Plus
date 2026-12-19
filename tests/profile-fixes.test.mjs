import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = name => readFileSync(new URL('../src/modules/extension/content/' + name + '.ts', import.meta.url), 'utf8');
const panelSource = name => source('theme-panel/' + name);
const tick = () => new Promise(resolve => setImmediate(resolve));

function profileContext(overrides = {}) {
  const ctx = {
    core: { shouldSkipUserProfileFetch: () => false }, document: { querySelector: () => null, querySelectorAll: () => [] },
    panel: { querySelector: () => null }, window: { setTimeout: () => 1, clearTimeout() {} },
    clearTimeout() {}, userProfileCache: {}, USER_PROFILE_CACHE_KEY: 'cache',
    isProfileThemesActive: () => true, isForumPlusActive: () => true,
    detectSandboxEnv: () => false, safeStorageSet() {}, ...overrides
  };
  vm.runInNewContext(['profile-draft-and-short-codes', 'profile-card-application',
    'user-profile-cache-and-post-avatars', 'avatar-fetch-queue', 'global-toggle-and-profile-style-guard']
    .map(panelSource).join('\n'), ctx);
  return ctx;
}

test('Ошибка баннера не запускает цикл восстановления карточки, новый URL даёт повтор', () => {
  const ctx = profileContext();
  const images = [];
  const classes = new Set();
  const card = {
    isConnected: true, classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
    setAttribute(k, v) { this[k] = v; }, getAttribute(k) { return this[k]; },
    style: { getPropertyValue: () => '50% 50%' },
    insertBefore(layer) { this.layer = layer; },
    querySelector(selector) {
      if (selector === '.fp-profile-bg-layer') return this.layer;
      if (selector === '.fp-profile-banner img') return this.banner?.image;
      return null;
    }
  };
  ctx.document.createElement = tag => {
    const node = {
      appendChild(child) { this.image = child; },
      insertAdjacentElement(_where, banner) { banner.parentNode = card; card.banner = banner; },
      addEventListener(event, fn) { this[event] = fn; },
      remove() { this.parentNode = null; card.banner = null; }
    };
    if (tag === 'img') images.push(node);
    return node;
  };
  ctx.resetProfileCardVisuals = () => { card.banner?.remove(); };
  ctx.applyProfileVisualProps = () => {};
  ctx.getExpectedProfileStyleMap = () => ({ vars: {}, posStr: '50% 50%' });
  ctx.syncProfileCardStyleGuardHook = null;
  ctx.isProfileCardStylesIntactHook = () => false;
  const extracted = { found: true, code: 'first', profile: { bannerUrl: 'https://example.org/a.png' } };
  const sync = () => ctx.applyParsedProfileToCard({ card }, extracted, false);
  ctx.syncProfileEnhancementsHook = sync;
  sync();
  images[0].error();
  // Observer получает изменение класса после удаления баннера. Затем форум перерисовывает страницу.
  ctx.restoreProfileCardIfReset(card);
  assert.equal(ctx.isProfileCardStylesIntact(card, extracted.profile), true);
  sync();
  assert.equal(images.length, 1);
  assert.equal(classes.has('fp-has-profile-banner'), false);
  extracted.code = 'second';
  extracted.profile = { bannerUrl: 'https://example.org/b.png' };
  sync();
  assert.equal(images.length, 2);
  card.banner.remove();
  ctx.restoreProfileCardIfReset(card);
  assert.equal(images.length, 3, 'удалённый Flarum исправный баннер восстанавливается');
});

test('Сброс кэша разрешает повторную загрузку аватара и баннера после ошибки', () => {
  let clear;
  const ctx = profileContext({ panel: { querySelector: selector => selector === '[data-clear-profile-cache]'
    ? { addEventListener: (_, fn) => { clear = fn; } } : null } });
  const card = {};
  const url = 'https://example.org/test.png';
  ctx.failedPostAvatarUrls.add(url);
  ctx.failedProfileBanners.set(card, url);
  clear();
  assert.equal(ctx.failedPostAvatarUrls.has(url), false);
  assert.equal(ctx.profileBannerNeedsLayer(card, { bannerUrl: url }), true);
});

test('После ошибки аватара показывается новый нативный узел Flarum, устаревшие ошибки игнорируются', () => {
  const ctx = profileContext();
  const url = 'https://example.org/avatar.png';
  ctx.userProfileCache.test = { hasProfile: true, avatarUrl: url };
  const row = { dataset: {} };
  let host, native;
  const parent = { querySelector: s => s === ':scope > .fp-post-avatar-host' ? host : native };
  const element = () => ({
    dataset: {}, classList: { contains: () => false },
    style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } },
    setAttribute() {}, appendChild(node) { this.child = node; },
    insertAdjacentElement(_where, node) { host = node; host.parentElement = parent; host.isConnected = true; },
    addEventListener(event, fn) { this[event] = fn; },
    remove() { this.isConnected = false; this.parentElement = null; host = null; }
  });
  ctx.document.createElement = element;
  native = { ...element(), tagName: 'IMG', parentElement: parent };
  const sync = () => ctx.applyCustomAvatarHost(row, native, { key: 'test', username: 'test' }, false);
  sync();
  const fail = host.child.child.error;
  native.parentElement = null;
  native = { ...element(), tagName: 'IMG', parentElement: parent };
  sync();
  assert.equal(native.style.display, 'none');
  fail();
  sync();
  assert.ok(!host);
  assert.ok(!native.style.display);
  assert.ok(ctx.failedPostAvatarUrls.has(url));
  ctx.failedPostAvatarUrls.clear();
  sync();
  fail();
  assert.ok(host?.isConnected);
  assert.equal(native.style.display, 'none');
  assert.equal(ctx.failedPostAvatarUrls.size, 0);
});

test('Лента грузит профили и картинки только возле экрана, включая обновления из кэша', () => {
  let notify;
  let disconnected = false;
  const ctx = profileContext({ IntersectionObserver: class {
    constructor(cb, options) { notify = cb; assert.equal(options.rootMargin, '240px 0px'); }
    observe() {}
    disconnect() { disconnected = true; }
  } });
  const rows = ['one', 'two'].map(name => ({
    isConnected: true, classList: { contains: cls => cls === 'DiscussionListItem' },
    querySelector: () => ({ getAttribute: () => '/u/' + name, querySelector: () => ({}) })
  }));
  const painted = [];
  ctx.document.querySelectorAll = selector => selector === '.DiscussionListItem' ? rows : [];
  ctx.applyCustomAvatarHost = (_item, _avatar, desc) => painted.push(desc.key);
  ctx.syncThreadAvatars();
  ctx.syncDiscussionListAvatars(false, 0);
  assert.deepEqual(painted, []);
  assert.equal(ctx.avatarQueue.length, 0);
  notify([{ target: rows[0], isIntersecting: true }]);
  ctx.syncThreadAvatars();
  assert.deepEqual(Array.from(ctx.avatarQueue, entry => entry.key), ['one']);
  notify([{ target: rows[0], isIntersecting: false }, { target: rows[1], isIntersecting: true }]);
  ctx.syncDiscussionListAvatars(false, 0);
  assert.deepEqual(painted, ['one', 'one', 'two', 'two']);
  ctx.isProfileThemesActive = () => false;
  ctx.syncThreadAvatars();
  assert.equal(disconnected, true);
  assert.equal(ctx.avatarQueue.length, 0);
  assert.deepEqual(painted.slice(-2), ['one', 'two'], 'при выключении обрабатываются и скрытые строки');
});

test('Отложенные ответы API и моста не запускают FPP2 и поиск после выключения оформления', async () => {
  for (const stage of ['api', '404', 'bridge']) {
    let reply;
    const pending = new Promise(resolve => { reply = resolve; });
    const ctx = profileContext({ fetch() {}, readFlarumInitialPayload: () => null });
    const reads = [];
    ctx.readAvatarApi = path => { reads.push(path); return pending; };
    ctx.requestShortProfileResolve = async () => { reads.push('FPP2'); return { ok: false }; };
    ctx.requestUserBiosFromBridge = () => pending;
    ctx.core.extractFlarumUserBioRecord = rec => rec;
    ctx.core.extractProfileCodeFromBio = () => ({ needsRemote: true, remoteToken: 'd:example' });
    const task = { username: 'one', key: 'one', slug: 'one' };
    if (stage === 'bridge') {
      ctx.avatarQueue.push(task);
      ctx.pumpAvatarFetchQueue();
    } else {
      ctx.runHttpAvatarBatch([task]);
    }
    ctx.isProfileThemesActive = () => false;
    ctx.syncThreadAvatars();
    const bio = { hasBioField: true, bioText: 'FPP2:d:example', bio: 'FPP2:d:example' };
    reply(stage === 'bridge' ? { one: bio } : stage === '404' ? null : bio);
    await tick();
    assert.deepEqual(reads, stage === 'bridge' ? [] : ['/one?bySlug=true']);
    assert.equal(ctx.activeAvatarRequests, 0);
  }
});

test('После выключения оформления резервная страница не запускается автоматически, ручной импорт работает', async () => {
  let opened = 0;
  const ctx = profileContext({ safeStorageGet: async () => ({}) });
  ctx.readProfileInExtensionFrame = () => { opened++; return null; };
  const automatic = ctx.requestShortProfileResolve('d:example', true);
  ctx.isProfileThemesActive = () => false;
  await automatic;
  assert.equal(opened, 0);
  await ctx.requestShortProfileResolve('d:example');
  assert.equal(opened, 1);
});

test('Ручной импорт FPP2 продолжает начатое автоматическое чтение после выключения оформления', async () => {
  for (const stage of ['worker', 'iframe']) {
    let reply, frames = 0, workers = 0;
    const frame = {
      remove() {},
      contentWindow: { postMessage(_token, _origin, [port]) { port.postMessage('FPP1:example'); port.close(); } }
    };
    const ctx = profileContext({
      MessageChannel,
      chrome: { runtime: { getURL: () => 'chrome-extension://example/' } },
      safeStorageGet: async () => ({}),
    });
    ctx.core.decodeProfileCode = () => ({ ok: true });
    ctx.document.createElement = () => frame;
    ctx.document.documentElement = { appendChild() { frames++; } };
    ctx.sendBgMessage = () => { workers++; return new Promise(resolve => { reply = resolve; }); };
    const auto = ctx.requestShortProfileResolve('d:example', true);
    if (stage === 'iframe') {
      reply({ unavailable: true });
      await tick();
      assert.equal(frames, 1);
    }
    ctx.isProfileThemesActive = () => false;
    const manual = ctx.requestShortProfileResolve('d:example');
    assert.equal(manual, auto);
    if (stage === 'worker') reply({ unavailable: true });
    await tick();
    assert.equal(workers, 1);
    assert.equal(frames, 1);
    frame.onload();
    assert.equal((await manual).payload, 'FPP1:example');
  }
});

test('PNG берёт позывной и эмблему в момент экспорта, без возврата скрытого аватара при ошибке', async () => {
  const emblem = 'data:image/svg+xml,<svg/>';
  let avatar = { currentSrc: emblem };
  let payload;
  const loaded = [];
  const post = {
    querySelector(selector) {
      if (selector.includes('.username')) return { textContent: 'Позывной' };
      if (selector.includes('.fp-za-has-avatar')) return { querySelector: () => avatar };
      if (selector.includes('.fp-post-avatar-host')) {
        return { dataset: { fpAvUrl: 'https://example.org/hidden.png' }, querySelector: () => null };
      }
      if (selector.includes('img.Avatar')) return { currentSrc: 'https://example.org/native.png' };
      return null;
    },
    querySelectorAll: () => []
  };
  const ctx = {
    document: { querySelector: () => null }, window: { location: { pathname: '/d/123' } }, core: {},
    getCurrentThreadInfo: () => null, extractPostBlocksForPng: () => [], isForumPlusActive: () => true, settings: {},
    loadPngImagesForBlocks: async () => ({ blocks: [] }), loadPngAvatarImage: async url => { loaded.push(url); return { img: url }; },
    renderPostCardCanvas: data => { payload = data; return null; }
  };
  vm.runInNewContext(['png-node-text-and-media', 'canvas-images-and-badges', 'png-header-meta-extraction',
    'png-export-actions'].map(source).join('\n'), ctx);
  const capture = () => ctx.capturePostAsPng(post, null, null, 'Original', 1, false, false, true);
  capture();
  await tick();
  assert.equal(payload.author, 'Позывной');
  assert.equal(payload.avatarImg, emblem);
  avatar = null;
  capture();
  await tick();
  assert.equal(payload.avatarImg, null);
  assert.deepEqual(loaded, [emblem]);
});
