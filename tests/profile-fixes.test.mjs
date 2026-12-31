import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const readExtension = path => readFileSync(new URL('../src/modules/extension/' + path, import.meta.url), 'utf8');
const source = name => readExtension('content/' + name + '.ts');
const panelSource = name => source('theme-panel/' + name);
const tick = () => new Promise(resolve => setImmediate(resolve));
const coreBundle = JSON.parse(readExtension('bundles.json')).core;
const coreContext = vm.createContext({ URL, atob, btoa, TextEncoder, TextDecoder });
vm.runInContext(coreBundle.open + coreBundle.files.map(readExtension).join('\n') + coreBundle.close, coreContext);
const core = coreContext.EXBO_QR_CORE;
const draftCode = status => core.encodeProfileCode({ status });

test('Каталог 7TV остаётся над клавиатурой и сохраняет место для смайлов с пагинацией (#119)', () => {
  const src = source('seven-tv-picker');
  const panel = {
    style: {},
    toggleAttribute(name, value) { this[name] = value; },
    get offsetHeight() { return parseFloat(this.style.maxHeight); },
    get offsetWidth() {
      const max = parseFloat(this.style.maxWidth);
      return this['data-strip'] ? max : Math.min(this['data-compact'] ? 540 : 310, max);
    }
  };
  const window = { innerWidth: 1200, innerHeight: 800 };
  const rect = { left: 700, top: 650, bottom: 676 };
  const ctx = { window, panel, anchor: { getBoundingClientRect: () => rect } };
  vm.runInNewContext(src.slice(src.indexOf('function position()'), src.indexOf('function close(')), ctx);
  for (const [width, height, top] of [[840, 199, 163], [840, 297, 127], [840, 149, 450], [320, 188, -50]]) {
    window.visualViewport = { width, height, offsetLeft: 26, offsetTop: 85 };
    rect.top = top + 85;
    rect.bottom = rect.top + 26;
    ctx.position();
    assert.equal(panel['data-compact'], true);
    // При тесном размещении разрешено перекрыть кнопку, но не клавиатуру.
    assert.equal(panel.offsetHeight, height - 16);
    assert.equal(parseFloat(panel.style.top), 85 + 8);
    assert.equal(parseFloat(panel.style.left) + panel.offsetWidth, 26 + width - 8);
  }
  // Firefox Android с Gboard, в том числе после прокрутки видимой области.
  for (const [height, offsetTop] of [[58.27, 0], [58.27, 37.18], [46, 31]]) {
    window.visualViewport = { width: 868, height, offsetLeft: 0, offsetTop };
    ctx.position();
    assert.equal(panel['data-strip'], true);
    assert.ok(panel.offsetHeight >= 44, '38 px на ряд и ещё 6 px на рамку с отступами');
    assert.ok(parseFloat(panel.style.top) >= offsetTop);
    assert.ok(parseFloat(panel.style.top) + panel.offsetHeight <= height + offsetTop);
    assert.ok(panel.offsetWidth >= 860);
  }
  window.visualViewport = null;
  Object.assign(rect, { top: 650, bottom: 676 });
  ctx.position();
  assert.equal(panel['data-strip'], false);
  assert.equal(panel['data-compact'], false);
  assert.equal(panel.style.maxHeight, '290px');
  assert.equal(panel.style.top, '352px');
  assert.equal(panel.style.left, '700px');
});

function profileContext(overrides = {}) {
  const ctx = {
    core: { shouldSkipUserProfileFetch: () => false },
    document: Object.assign(new EventTarget(), { hidden: false, querySelector: () => null, querySelectorAll: () => [] }),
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

function profileDraftEditor(saved) {
  const elements = new Map(), writes = [];
  function element(selector) {
    if (['[data-pe-preview]', '[data-pe-links-list]'].includes(selector)) return null;
    if (!elements.has(selector)) elements.set(selector, {
      classList: { toggle() {} },
      getAttribute: () => 'status', addEventListener(name, fn) { this[name] = fn; }
    });
    return elements.get(selector);
  }
  const field = element('[data-pe-field]');
  const page = { isProfilePage: true, isOwn: true, card: { getAttribute: () => draftCode('published') } };
  const storage = {
    saved, getItem() { return this.saved; },
    setItem(_key, value) { writes.push(value); this.saved = value; }
  };
  const ctx = {
    window: { localStorage: storage, confirm: () => false }, document: new EventTarget(),
    PROFILE_DRAFT_KEY: 'forumPlusProfileDraft', getActiveProfilePageContext: () => page,
    core,
    profileEditorModal: {
      hidden: true, addEventListener(name, fn) { this[name] = fn; }, querySelector: element,
      querySelectorAll: s => s === '[data-pe-field]' ? [field] : []
    },
    getForumOrigin: () => '', updateProfileOutputFields() {}, applyExtensionThemeAttrs() {},
    profileMusicPreview: null, isForumPlusActive: () => false, drawProfileClip() {}, cancelProfileMusicInfo() {}
  };
  vm.runInNewContext(['profile-draft-and-short-codes', 'profile-page-enhancements', 'profile-editor-links-and-fields',
    'profile-editor-import-and-banner', 'profile-editor-close-handlers'].map(panelSource).join('\n'), ctx);
  return { ctx, page, storage, field, writes, element, conflict: element('[data-pe-draft-conflict]') };
}

test('Открытие редактора на чужой странице не импортирует карточку и не создаёт пустой черновик (#195)', () => {
  const { ctx, page, storage, field, writes, conflict } = profileDraftEditor(null);
  page.isOwn = false;
  ctx.openProfileEditorModal();
  assert.equal(field.value, '');
  assert.equal(conflict.hidden, true);
  ctx.closeProfileEditorModal();
  page.isOwn = true;
  page.isProfilePage = false;
  ctx.openProfileEditorModal();
  assert.equal(field.value, '');
  ctx.closeProfileEditorModal();
  page.isProfilePage = true;
  ctx.openProfileEditorModal();
  assert.equal(field.value, 'published');
  ctx.closeProfileEditorModal();
  storage.saved = draftCode('another-tab');
  page.isOwn = false;
  ctx.openProfileEditorModal();
  assert.equal(field.value, 'another-tab');
  assert.equal(conflict.hidden, true);
  assert.deepEqual(writes, []);
});

test('Свой профиль сохраняет черновик до подтверждения замены и учитывает ручной сброс (#195)', () => {
  const { ctx, page, field, writes, element, conflict } = profileDraftEditor('bad');
  ctx.window.confirm = () => assert.fail('При открытии не должно быть диалога подтверждения');
  ctx.openProfileEditorModal();
  assert.equal(field.value, 'published');
  field.value = 'draft';
  field.input();
  ctx.closeProfileEditorModal();
  ctx.openProfileEditorModal();
  assert.equal(field.value, 'draft');
  assert.equal(conflict.hidden, false);
  const load = element('[data-pe-load-published]');
  ctx.window.confirm = () => false;
  load.click();
  ctx.window.confirm = () => true;
  page.isOwn = false;
  load.click();
  assert.deepEqual(writes, [draftCode('draft')]);
  page.isOwn = true;
  load.click();
  assert.equal(field.value, 'published');
  assert.equal(conflict.hidden, true);
  element('[data-pe-reset]').click();
  ctx.closeProfileEditorModal();
  ctx.openProfileEditorModal();
  assert.equal(field.value, '');
  assert.equal(conflict.hidden, false);
  assert.deepEqual(writes, ['draft', 'published', ''].map(draftCode));
});

test('Если запись в хранилище запрещена, новая правка остаётся в текущей вкладке (#195)', () => {
  const { ctx, storage, field, conflict } = profileDraftEditor(draftCode('published'));
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  ctx.openProfileEditorModal();
  assert.equal(conflict.hidden, true);
  field.value = 'unsaved';
  field.input();
  ctx.closeProfileEditorModal();
  ctx.openProfileEditorModal();
  assert.equal(field.value, 'unsaved');
});

test('Ошибка чтения сохраняет последний черновик в памяти, удаление ключа сбрасывает его (#195)', () => {
  const { ctx, page, storage, field } = profileDraftEditor(draftCode('first'));
  page.isOwn = false;
  ctx.openProfileEditorModal();
  field.value = 'recent';
  field.input();
  ctx.closeProfileEditorModal();
  storage.getItem = () => { throw new Error('SecurityError'); };
  ctx.openProfileEditorModal();
  assert.equal(field.value, 'recent');
  ctx.closeProfileEditorModal();
  storage.getItem = () => null;
  ctx.openProfileEditorModal();
  assert.equal(field.value, '');
});

test('Поздний ответ FPP2 не заменяет черновик после закрытия, правки или нового импорта (#195)', async t => {
  const actions = ['закрытие', 'повторное открытие', 'правка', 'сброс', 'ввод кода', 'FPP1', 'FPP2'];
  for (const action of actions) await t.test(action, async () => {
    const { ctx, field, element, writes } = profileDraftEditor(draftCode('draft'));
    const input = element('[data-pe-import-input]'), button = element('[data-pe-import-btn]');
    const first = Promise.withResolvers(), second = Promise.withResolvers();
    ctx.requestShortProfileResolve = token => (token === 'd:first' ? first : second).promise;
    ctx.openProfileEditorModal();
    input.value = core.buildShortProfileCode('d:first');
    button.click();
    assert.match(element('[data-pe-status]').textContent, /Загружаем/);
    if (action === 'закрытие' || action === 'повторное открытие') ctx.closeProfileEditorModal();
    if (action === 'повторное открытие') ctx.openProfileEditorModal();
    if (action === 'правка') {
      field.value = 'edited';
      field.input();
    }
    if (action === 'сброс') element('[data-pe-reset]').click();
    if (action === 'ввод кода') {
      input.value = 'FPP2:d:next';
      ctx.profileEditorModal.input();
    }
    if (action === 'FPP1' || action === 'FPP2') {
      input.value = action === 'FPP1' ? draftCode('new') : core.buildShortProfileCode('d:second');
      button.click();
      second.resolve({ ok: true, payload: draftCode('new') });
      await tick();
      assert.equal(field.value, 'new');
    }
    const snapshot = () => [field.value, input.value, element('[data-pe-status]').textContent, ...writes];
    const expected = snapshot();
    first.resolve({ ok: true, payload: draftCode('obsolete') });
    await tick();
    assert.deepEqual(snapshot(), expected);
  });
});

test('Скрытие плашки и управления обратимо и действует только при включённом Forum+ (#133, #134)', () => {
  const classes = new Set();
  const root = {
    classList: {
      toggle(name, on) { if (on) classes.add(name); else classes.delete(name); },
      contains: name => classes.has(name)
    },
    style: { setProperty() {}, removeProperty() {} }
  };
  const ui = { hideProfileBioChip: true, hideProfileControls: false };
  const ctx = {
    globalEnabled: true, isForumPlusActive: () => ctx.globalEnabled, settings: { ui },
    document: { documentElement: root, querySelectorAll: () => [] },
    core: { getFontFamilyStack: () => '' }, detectSandboxEnv: () => false,
    syncInstalledCatalogFonts() {}, ensureLocalFontLoaded() {}, syncBackgroundLayer() {},
    syncNewYearEffects() {}, syncAmbientEffects() {}, syncLiveDiscussion() {}, syncForumSearch() {},
    clearHoveredPostHighlight() {}
  };
  vm.runInNewContext(source('theme-root-sync'), ctx);
  const check = (chip, controls) => {
    ctx.syncUiClassesAndVars();
    assert.equal(classes.has('fp-hide-profile-bio-chip'), chip);
    assert.equal(classes.has('fp-hide-profile-controls'), controls);
  };
  check(true, false);
  ui.hideProfileControls = true;
  check(true, true);
  ctx.globalEnabled = false;
  check(false, false);
  ctx.globalEnabled = true;
  ui.hideProfileBioChip = false;
  check(false, true);
  ui.hideProfileControls = false;
  check(false, false);

  const css = readFileSync(new URL('../src/modules/extension/styles/profile-card-styling.css', import.meta.url), 'utf8');
  assert.match(css, /html\.fp-hide-profile-bio-chip \.UserBio \.fp-profile-bio-chip\s*\{\s*display: none !important;/);
  assert.match(css, /html\.fp-hide-profile-controls \.UserHero \.UserCard-controls \.item-controls\s*\{\s*display: none !important;/);
  assert.match(css, /html\.fp-hide-profile-controls \.UserHero \.UserCard-controls > \.Dropdown-toggle,/);
  assert.ok(css.includes('html.fp-hide-profile-controls :is(.UserCard--popover, .PostUser-card, .PostUser .UserCard) .UserCard-controls,'));
  assert.doesNotMatch(css, /fp-hide-profile-controls \.UserHero \.UserCard-controls\s*[{,]/);
});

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

test('На телефоне аватар поста возвращается при приближении к экрану без нового запроса профиля (#126)', () => {
  let notify, observed, removed;
  const ctx = profileContext({
    isTouchLayout: () => true,
    IntersectionObserver: class {
      constructor(cb, opts) { notify = cb; assert.equal(opts.rootMargin, '240px 0px'); }
      observe(node) { observed = node; }
      unobserve(node) { removed = node; }
    }
  });
  const classes = new Set(['fp-post-avatar-host']);
  const host = { isConnected: true, classList: {
    contains: key => classes.has(key),
    toggle: (key, active) => active ? classes.add(key) : classes.delete(key),
  } };
  ctx.findOriginalPostAvatar = () => ({});
  ctx.applyCustomAvatarHost = () => host;
  ctx.applyAvatarToPostItem({}, { header: {} });
  assert.equal(observed, host);
  notify([{ target: host, isIntersecting: false }]);
  assert.ok(classes.has('fp-avatar-offscreen'));
  notify([{ target: host, isIntersecting: true }]);
  assert.ok(!classes.has('fp-avatar-offscreen'));
  assert.equal(ctx.avatarQueue.length, 0);
  host.isConnected = false;
  notify([{ target: host, isIntersecting: false }]);
  assert.equal(removed, host);
  observed = null;
  ctx.isTouchLayout = () => false;
  ctx.applyAvatarToPostItem({}, { header: {} });
  assert.equal(observed, null);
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

test('Список лайков подхватывает новые строки, поздний профиль и отключение оформления без повторных запросов', () => {
  const ctx = profileContext({ core });
  let paint;
  ctx.window.requestAnimationFrame = fn => { paint = fn; return 1; };
  function row(name, href, anonymous = false) {
    const avatar = {};
    const label = { textContent: name, hasAttribute: attr => anonymous && attr === 'data-fp-za-orig' };
    return {
      avatar, getAttribute: attr => attr === 'href' ? href : '',
      querySelector: sel => sel === '.username' ? label : sel.startsWith(':scope > .Avatar') ? avatar : null
    };
  }
  const rows = [row('First', '/u/author%3A1'), row('Аноним', '/u/hidden', true)];
  ctx.document.querySelectorAll = sel => sel.includes('.PostLikesModal-list > li > a') ? rows : [];
  const painted = [];
  ctx.applyCustomAvatarHost = (item, avatar, desc, mini) => {
    assert.equal(avatar, item.avatar);
    assert.equal(mini, true);
    const entry = ctx.userProfileCache[desc.key] || ctx.userProfileCache[desc.slugKey];
    painted.push([desc.key, ctx.isProfileThemesActive() && Boolean(entry?.avatarUrl)]);
  };
  ctx.syncThreadAvatars();
  ctx.syncThreadAvatars();
  assert.equal(ctx.avatarQueue.length, 1);
  assert.equal(ctx.avatarQueue[0].slug, 'author:1');
  rows.push(row('Second', '/u/second'));
  ctx.syncThreadAvatars();
  assert.deepEqual(Array.from(ctx.avatarQueue, task => task.key), ['first', 'second']);
  ctx.recordUserProfileCacheEntry('author:1', { avatarUrl: 'https://ex.bo/test.png' }, false);
  paint();
  assert.deepEqual(painted.slice(-2), [['first', true], ['second', false]]);
  assert.equal(ctx.avatarQueue.length, 2);
  ctx.isProfileThemesActive = () => false;
  ctx.syncThreadAvatars();
  assert.equal(ctx.avatarQueue.length, 0);
  assert.deepEqual(painted.slice(-2), [['first', false], ['second', false]]);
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

function setTabHidden(ctx, hidden) {
  ctx.document.hidden = hidden;
  ctx.document.dispatchEvent(new Event('visibilitychange'));
}

test('Отложенная биография не затирает свежий кэш из другой вкладки', async () => {
  for (const stage of ['bridge', 'api', '404', 'FPP2']) {
    const calls = [];
    let reply;
    const ctx = profileContext({ fetch() {}, readFlarumInitialPayload: () => null });
    const task = { username: 'One', key: 'one', slug: 'alias', slugKey: 'alias' };
    const bio = { hasBioField: true, bioText: 'old', bio: 'old' };
    ctx.core.shouldSkipUserProfileFetch = entry => entry?.ts === 2;
    ctx.core.extractFlarumUserBioRecord = data => data;
    ctx.core.extractProfileCodeFromBio = () => stage === 'FPP2'
      ? { needsRemote: true, remoteToken: 'd:example' } : { found: true, profile: {} };
    ctx.core.decodeProfileCode = () => ({ ok: true, profile: {} });
    ctx.requestShortProfileResolve = () => new Promise(resolve => { reply = resolve; });
    ctx.requestUserBiosFromBridge = async () => ({ alias: bio });
    ctx.readAvatarApi = async path => { calls.push(path); return stage === '404' ? null : bio; };
    ctx.recordUserProfileCacheEntry = () => calls.push('write');
    if (stage === 'bridge') {
      ctx.avatarQueue.push(task);
      ctx.pumpAvatarFetchQueue();
    } else ctx.runHttpAvatarBatch([task]);
    if (stage === 'FPP2') await tick();
    setTabHidden(ctx, true);
    await tick();
    ctx.userProfileCache[stage === 'api' || stage === '404' ? task.key : task.slugKey] = { ts: 2 };
    setTabHidden(ctx, false);
    if (stage === 'FPP2') reply({ ok: true, payload: 'old' });
    await tick();
    assert.deepEqual(calls, stage === 'bridge' ? [] : ['/alias?bySlug=true'], stage);
    assert.equal(ctx.avatarInflightSet.size, 0);
    assert.equal(ctx.activeAvatarRequests, 0);
  }
});

test('Оформление уведомлений и обе очереди аватаров ждут видимости, сохраняя лимит запросов (#116)', async () => {
  const timers = new Map(), lookups = [];
  let id = 0, rows = 0;
  const ctx = profileContext({
    window: { setTimeout(fn) { timers.set(++id, fn); return id; } },
    clearTimeout(key) { timers.delete(key); }, readFlarumInitialPayload: () => null,
  });
  const pump = () => {
    assert.equal(timers.size, 1);
    const [key, fn] = timers.entries().next().value;
    timers.delete(key);
    fn();
  };
  ctx.syncNotificationAvatars = () => { rows++; };
  ctx.requestUserBiosFromBridge = async names => { lookups.push(...names); return {}; };
  ctx.fetchSingleUserProfileViaApi = async task => { lookups.push('api:' + task.key); };
  const author = name => ({ key: name, username: name, slug: name });
  ctx.enqueueAuthorIfNeeded(author('one'));
  setTabHidden(ctx, true);
  ctx.syncThreadAvatars();
  ctx.syncThreadAvatars();
  ctx.enqueueAuthorIfNeeded(author('one'));
  ctx.runHttpAvatarBatch([author('two')]);
  ctx.pumpAvatarFetchQueue();
  assert.equal(rows, 0);
  assert.equal(timers.size, 0);
  assert.deepEqual(lookups, []);
  ctx.avatarRateLimitedUntil = Date.now() + 20000;
  setTabHidden(ctx, false);
  assert.equal(rows, 1);
  pump();
  assert.deepEqual(lookups, [], 'ограничение 429 сохраняется при возврате');
  ctx.avatarRateLimitedUntil = 0;
  pump();
  await tick();
  assert.deepEqual(lookups, ['api:two', 'one', 'api:one']);
  assert.equal(ctx.avatarInflightSet.size, 0);
  setTabHidden(ctx, true);
  setTabHidden(ctx, false);
  assert.equal(timers.size, 0);
  assert.equal(rows, 1);
});

test('Поздний ответ моста или API откладывает поиск и FPP2, выключение сбрасывает ожидание (#116)', async () => {
  for (const stage of ['bridge', 'api', '404', 'list', 'disable']) {
    const calls = [];
    const ctx = profileContext({ fetch() {}, readFlarumInitialPayload: () => null });
    const bio = { hasBioField: true, bioText: 'FPP2:d:example', bio: 'FPP2:d:example', userId: '4' };
    ctx.core.extractFlarumUserBioRecord = data => data;
    ctx.core.extractProfileCodeFromBio = () => ({ needsRemote: true, remoteToken: 'd:example' });
    ctx.requestShortProfileResolve = async () => { calls.push('FPP2'); return { ok: false }; };
    ctx.requestUserBiosFromBridge = async () => ({ one: bio });
    ctx.readAvatarApi = async path => {
      if (path.startsWith('?filter')) {
        calls.push('list');
        if (stage === 'list') setTabHidden(ctx, true);
        return { data: [{ id: '4', type: 'users', attributes: { username: 'one' } }] };
      }
      calls.push(path);
      return path.includes('bySlug') && ['404', 'list'].includes(stage) ? null : bio;
    };
    const task = { username: 'one', key: 'one', slug: 'one' };
    if (stage === 'bridge') {
      ctx.avatarQueue.push(task);
      ctx.pumpAvatarFetchQueue();
    } else ctx.runHttpAvatarBatch([task]);
    if (stage !== 'list') setTabHidden(ctx, true);
    await tick();
    const started = stage === 'bridge' ? [] : ['/one?bySlug=true'];
    assert.deepEqual(calls, stage === 'list' ? [...started, 'list'] : started);
    if (stage === 'disable') {
      ctx.isProfileThemesActive = () => false;
      ctx.syncThreadAvatars();
      await tick();
      assert.equal(ctx.activeAvatarRequests, 0);
    }
    setTabHidden(ctx, false);
    await tick();
    const extra = ['404', 'list'].includes(stage) ? ['list', '/4'] : [];
    assert.deepEqual(calls, stage === 'disable' ? started : [...started, ...extra, 'FPP2']);
    assert.equal(ctx.activeAvatarRequests, 0);
    assert.equal(ctx.avatarInflightSet.size, 0);
  }
});

test('Автоматическое чтение FPP2 ждёт видимости до запуска worker и резервного запроса (#116)', async () => {
  for (const stage of ['start', 'worker', 'iframe']) {
    const calls = [];
    const frame = {
      isConnected: true, remove() { this.isConnected = false; },
      contentWindow: { postMessage(_token, _origin, [port]) {
        calls.push('read');
        port.postMessage('FPP1:example');
        port.close();
      } },
    };
    const ctx = profileContext({
      MessageChannel, chrome: { runtime: { getURL: () => 'chrome-extension://example/' } },
      safeStorageGet: async () => ({}),
    });
    ctx.core.decodeProfileCode = () => ({ ok: true });
    ctx.document.createElement = () => frame;
    ctx.document.documentElement = { appendChild() {
      calls.push('iframe');
      if (stage === 'iframe') setTabHidden(ctx, true);
      frame.onload();
    } };
    ctx.sendBgMessage = async () => {
      calls.push('worker');
      if (stage === 'worker') setTabHidden(ctx, true);
      return { unavailable: true };
    };
    if (stage === 'start') setTabHidden(ctx, true);
    const pending = ctx.requestShortProfileResolve('d:example', true);
    await tick();
    assert.deepEqual(calls, stage === 'start' ? [] : stage === 'worker' ? ['worker'] : ['worker', 'iframe']);
    setTabHidden(ctx, false);
    assert.equal((await pending).payload, 'FPP1:example');
    assert.deepEqual(calls, ['worker', 'iframe', 'read']);
    assert.equal(frame.isConnected, false);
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
