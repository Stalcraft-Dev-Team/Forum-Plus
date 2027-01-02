import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// The bundles are built from src/modules/extension/core/ (see scripts/bundles.cjs).
const { buildBundles } = createRequire(import.meta.url)('../scripts/bundles.cjs');
const builtBundles = buildBundles(path.resolve(__dirname, '..'));
const bundleSource = (out) => builtBundles.find((b) => b.out === out).contents;
const coreSource = bundleSource('src/core.js');
const sandbox = { globalThis: {}, module: { exports: {} }, URL };
sandbox.globalThis = sandbox;
vm.runInNewContext(coreSource, sandbox);
const core = sandbox.EXBO_QR_CORE;

const profileModule = name => fs.readFileSync(path.resolve(__dirname, '../src/modules/extension/content/theme-panel/' + name + '.ts'), 'utf8');

test('Собранные скрипты не обращаются к именам из недоступной области видимости', () => {
  // В изолированных тестах setup-функции панели и хранилища могут оказаться
  // рядом. В расширении файлы theme-panel вложены в mountThemeEditor.
  const ts = createRequire(import.meta.url)('typescript');
  const options = {
    allowJs: true, checkJs: true, noEmit: true, skipLibCheck: true, types: ['chrome'],
    target: ts.ScriptTarget.ESNext, moduleDetection: ts.ModuleDetectionKind.Force
  };
  const scripts = new Map(builtBundles.filter(b => b.out.endsWith('.js')).map(b => [b.out, b.contents]));
  const host = ts.createCompilerHost(options);
  const readFile = host.readFile;
  host.readFile = file => scripts.get(file) ?? readFile(file);
  const program = ts.createProgram([...scripts.keys()], options, host);
  const missing = [];
  for (const [file, contents] of scripts) {
    const source = program.getSourceFile(file);
    assert.ok(source && source.text === contents, file);
    for (const error of program.getSemanticDiagnostics(source)) {
      // Только неизвестное имя, включая сокращённое свойство и подсказку похожего имени.
      if (![2304, 2552, 18004].includes(error.code)) continue;
      const { line } = source.getLineAndCharacterOfPosition(error.start);
      missing.push(file + ':' + (line + 1) + ' ' + ts.flattenDiagnosticMessageText(error.messageText, ' '));
    }
  }
  assert.deepEqual(missing, []);
});

test('FPP2 worker returns a profile even when rules, storage or cache writes hang (#84)', async () => {
  let handler;
  const never = new Promise(() => {});
  const code = core.encodeProfileCode({ avatarUrl: 'https://example.org/avatar.gif' });
  let reads = 0;
  const chrome = {
    runtime: { onInstalled: { addListener() {} }, onMessage: { addListener(fn) { handler = fn; } } },
    storage: { local: { get: () => (++reads === 1 ? never : {}), set: () => never } },
    declarativeNetRequest: { updateDynamicRules: () => never }
  };
  const urls = [];
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../src/background.js'), 'utf8'), {
    chrome, setTimeout: fn => setTimeout(fn, 1), clearTimeout, AbortSignal,
    fetch: async url => { urls.push(url); return { ok: true, text: async () => code }; }
  });
  const read = token => new Promise(resolve => handler({ type: 'FP_RESOLVE_SHORT_PROFILE', token }, {}, resolve));
  assert.equal((await read('d:Example')).payload, code);
  assert.equal((await read('d:Example')).payload, code);
  assert.equal((await read('d:../other')).ok, false);
  assert.deepEqual(urls, ['https://dpaste.org/Example/raw']);
});

test('FPP2 timeout uses local cache, releases inflight and ignores a late worker reply (#84)', async () => {
  const code = core.encodeProfileCode({ avatarUrl: 'https://example.org/avatar.gif' });
  let callback, timeout;
  const ctx = {
    core, chrome: { runtime: { sendMessage(_msg, cb) { callback = cb; } } },
    window: { setTimeout(fn, ms) { if (ms === 12000) timeout = fn; }, clearTimeout() {} },
    safeStorageGet: async () => ({ fpShortResolveCache: { 'd:Example': code } })
  };
  vm.runInNewContext(profileModule('profile-draft-and-short-codes'), ctx);
  const request = ctx.requestShortProfileResolve('d:Example');
  assert.equal(ctx.requestShortProfileResolve('d:Example'), request);
  timeout();
  assert.equal((await request).payload, code);
  callback({ ok: false });
  assert.equal(ctx.shortResolveInflight['d:Example'], undefined);
  assert.equal((await ctx.requestShortProfileResolve('d:Example')).payload, code);
  ctx.profileWorkerRetryAt = 0;
  ctx.chrome.runtime.sendMessage = (_msg, cb) => cb({ ok: false });
  assert.equal((await ctx.requestShortProfileResolve('b:failed')).ok, false);
  assert.ok(ctx.shortResolveRetryAt['b:failed'] > Date.now());
});

test('FPP2 cold cache uses the packaged reader and removes its frame after a reply (#84)', async () => {
  const code = core.encodeProfileCode({ avatarUrl: 'https://example.org/avatar.gif' });
  let removed = false;
  const frame = {
    remove() { removed = true; },
    contentWindow: {
      postMessage(token, origin, [port]) {
        assert.equal(token, 'd:Example');
        assert.equal(origin, 'chrome-extension://example/');
        port.postMessage(code);
        port.close();
      }
    }
  };
  const ctx = {
    core, MessageChannel, window: { setTimeout, clearTimeout },
    chrome: { runtime: { getURL: name => new URL(name, 'chrome-extension://example/').href, sendMessage() { throw new Error('No worker'); } } },
    document: { createElement: () => frame, documentElement: { appendChild: node => node.onload() } },
    safeStorageGet: async () => ({}), isForumPlusActive: () => true, detectSandboxEnv: () => false
  };
  vm.runInNewContext(profileModule('profile-draft-and-short-codes'), ctx);
  const result = await ctx.requestShortProfileResolve('d:Example');
  assert.equal(result.payload, code);
  assert.equal(frame.src, 'chrome-extension://example/profile-reader.html');
  assert.ok(removed);
});

test('fallback reader accepts one public token only from the forum parent (#84)', async () => {
  let listener;
  const window = { parent: {}, addEventListener(_type, fn) { listener = fn; }, removeEventListener() { listener = null; } };
  const calls = [], replies = [];
  const start = () => vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../src/pages/profile-reader.js'), 'utf8'), {
    window, AbortSignal, fetch: async (url, opts) => {
      calls.push([url, opts.credentials, opts.redirect]);
      return new Response('FPP1:eyJ2IjoxfQ');
    }
  });
  const origin = 'https://forum.exbo.net';
  const ports = [{ postMessage: value => replies.push(value), close() {} }];
  const event = { origin, source: window.parent, ports, data: 'd:Example' };
  start();
  await listener({ ...event, origin: 'https://example.org' });
  await listener({ ...event, data: 'd:../path' });
  assert.equal(listener, null);
  start();
  await listener(event);
  assert.equal(listener, null);
  assert.deepEqual(calls, [['https://dpaste.org/Example/raw', 'omit', 'error']]);
  assert.deepEqual(replies, [null, 'FPP1:eyJ2IjoxfQ']);
});

test('avatar queue prefers bridge and initial IDs even without bio and keeps pending batches (#85)', async () => {
  const urls = [], saved = [];
  const tasks = ['One', 'Two', 'Three'].map(username => ({ username, key: username.toLowerCase(), slug: username }));
  const ctx = {
    core, AbortSignal, isForumPlusActive: () => true, isProfileThemesActive: () => true, settings: { ui: {} }, detectSandboxEnv: () => false,
    document: new EventTarget(), window: { setTimeout: fn => setTimeout(fn, 0) }, avatarRateLimitedUntil: 0,
    userProfileCache: {}, USER_CACHE_TTL_MS: 900000, avatarQueue: tasks.slice(0, 2),
    avatarQueuedSet: new Set(), avatarInflightSet: new Set(), activeAvatarRequests: 0,
    readFlarumInitialPayload: () => ({ apiDocument: { included: [{ id: '2', type: 'users', attributes: { username: 'Two' } }] } }),
    getForumOrigin: () => 'https://forum.exbo.net', recordUserProfileCacheEntry: (key, profile) => saved.push([key, profile]),
    fetch: async url => {
      urls.push(url);
      const id = url.split('/').pop();
      const code = core.encodeProfileCode({ avatarUrl: 'https://example.org/' + id + '.gif' });
      return { ok: true, json: async () => ({ data: { id, type: 'users', attributes: { bioHtml: '<p>' + code + '</p>' } } }) };
    }
  };
  vm.runInNewContext(profileModule('avatar-fetch-queue'), ctx);
  ctx.requestUserBiosFromBridge = async () => ({ one: { id: '1', hasBioField: false }, three: { id: '3' } });
  ctx.pumpAvatarFetchQueue();
  ctx.avatarQueue.push(tasks[2]);
  ctx.pumpAvatarFetchQueue();
  for (let i = 0; i < 50 && saved.length < 3; i++) await new Promise(resolve => setTimeout(resolve, 2));
  assert.deepEqual(urls, [1, 2, 3].map(id => 'https://forum.exbo.net/api/users/' + id));
  assert.deepEqual(saved.map(([key, p]) => [key, p.avatarUrl]), tasks.map((t, i) => [t.key, 'https://example.org/' + (i + 1) + '.gif']));
});

test('avatar 404 fallback requires one exact match, respects 429 and never caches failed reads (#85)', async () => {
  const task = { username: 'Трава', slug: 'Трава', key: 'трава' };
  const urls = [], entries = [];
  const user = { type: 'users', id: '42', attributes: { username: 'Трава', bioHtml: '' } };
  const matches = [{ type: 'users', id: '43', attributes: { username: 'Трава2' } }, user];
  const ctx = {
    core, AbortSignal, document: new EventTarget(), avatarRateLimitedUntil: 0,
    getForumOrigin: () => 'https://forum.exbo.net', recordUserProfileCacheEntry: (...args) => entries.push(args),
    fetch: async url => {
      urls.push(url);
      if (url.includes('bySlug')) return { status: 404 };
      return { ok: true, json: async () => ({ data: url.includes('filter') ? matches : user }) };
    }
  };
  vm.runInNewContext(profileModule('avatar-fetch-queue'), ctx);
  await ctx.fetchSingleUserProfileViaApi(task);
  assert.equal(urls[2], 'https://forum.exbo.net/api/users/42');
  assert.equal(entries.length, 1);
  matches.push({ ...user, id: '44' });
  await ctx.fetchSingleUserProfileViaApi(task);
  assert.equal(urls.length, 5);
  ctx.fetch = async () => ({ status: 429, headers: { get: () => '60' } });
  await ctx.fetchSingleUserProfileViaApi(task);
  assert.ok(ctx.avatarRateLimitedUntil > Date.now() + 59000);
  ctx.requestShortProfileResolve = async () => ({ ok: false });
  await ctx.resolveExtractedBioAndCache(task.key, 'FPP2:d:Example', []);
  assert.equal(entries.length, 1);
});

test('open forum tabs keep a local settings edit when cloud sync is behind', async () => {
  const settingsKey = 'exboQrSettings';
  const gradientKey = 'forumPlusThemeGradient';
  const presetKey = 'forumPlusThemePresets';
  const makeSettings = (compactFeedEnabled, storageUpdatedAt) => ({
    ui: { compactFeedEnabled, cloudSyncEnabled: true },
    storageUpdatedAt,
  });
  const local = { [settingsKey]: makeSettings(false, 10) };
  const sync = structuredClone(local);
  const listeners = [];
  const timers = [];
  const changes = () => new Promise(resolve => setImmediate(resolve));
  const storageArea = (areaName, values) => ({
    async get() { return structuredClone(values); },
    async set(items) {
      const event = {};
      for (const [key, value] of Object.entries(structuredClone(items))) {
        event[key] = { oldValue: values[key], newValue: value };
        values[key] = value;
      }
      queueMicrotask(() => listeners.forEach(listener => listener(event, areaName)));
    },
  });
  const chrome = {
    runtime: { id: 'forum-plus', connect: sevenTvWorkerFixture(() => assert.fail('локальная запись')).connect },
    storage: {
      local: storageArea('local', local),
      sync: storageArea('sync', sync),
      onChanged: { addListener: listener => listeners.push(listener) },
    },
  };
  const readContent = file => fs.readFileSync(path.resolve(__dirname, '../src/modules/extension/content', file), 'utf8');
  const init = readContent('content-init.ts').split('// Fast non-blocking boot')[0];
  const save = readContent('theme-panel/panel-state-and-helpers.ts');
  const saveFunction = save.slice(save.indexOf('function saveStorage('), save.indexOf('function syncContrastIndicator()'));
  const scripts = [
    readContent('storage-self-write-tracking.ts'),
    readContent('storage-access.ts'),
    init,
    saveFunction,
    readContent('theme-panel/spa-navigation-and-panel-api.ts'),
  ].join('\n');

  function openTab(id) {
    const root = { compactFeedEnabled: local[settingsKey]?.ui.compactFeedEnabled ?? false };
    const tab = vm.createContext({
      chrome, core, TextEncoder, SETTINGS_KEY: settingsKey, GRADIENT_KEY: gradientKey, PRESET_KEY: presetKey, CLOUD_ACK_KEY: 'cloudAck',
      panel: { querySelector: () => null },
      GLOBAL_ENABLED_KEY: 'globalEnabled', ONBOARDING_KEY: 'onboarding', SEEN_BADGES_KEY: 'badges',
      THREADS_DATA_KEY: 'threads', USER_PROFILE_CACHE_KEY: 'profileCache',
      COMPOSER_TEMPLATES_KEY: 'templates', composerTemplates: [], refreshComposerTemplatesUiHook: null,
      WRITE_META_KEY: 'forumPlusWriteMeta', TAB_WRITE_TOKEN: id, writeSeqCounter: 0,
      pendingSelfWriteByKey: Object.create(null),
      window: { history: {}, addEventListener() {} },
      settings: core.normalizeSettings(local[settingsKey]),
      settingsStorageUpdatedAt: local[settingsKey]?.storageUpdatedAt ?? 0,
      gradient: core.normalizeGradient(null), presets: [], selectedPreset: -1, saveTimer: null,
      clone: structuredClone,
      clearTimeout(index) { delete timers[index]; },
      setTimeout(run) { return timers.push(run) - 1; },
      togglePanel() {}, syncLocalFontStorageChanges() {}, applyPostEnhancements() {},
      syncUiControls() {}, syncGradientControls() {}, renderColorControls() {}, refreshPresets() {},
    });
    tab.syncForumThemeRoot = () => { root.compactFeedEnabled = tab.settings.ui.compactFeedEnabled; };
    vm.runInContext(scripts, tab);
    tab.confirmedPanelBase = tab.capturePanelBase(tab.settings);
    return { tab, root };
  }

  const first = openTab('first').tab;
  const second = openTab('second');
  first.settings.ui.compactFeedEnabled = true;
  first.saveStorage();
  await changes();
  assert.equal(second.root.compactFeedEnabled, true);
  assert.equal(sync[settingsKey].ui.compactFeedEnabled, false);

  const reloaded = openTab('reloaded');
  assert.equal(await reloaded.tab.restoreCloudSettings(false), false);
  assert.equal(reloaded.root.compactFeedEnabled, true);
  assert.equal(local[settingsKey].ui.compactFeedEnabled, true);

  timers.forEach(run => run());
  await changes();
  assert.equal(sync[settingsKey].storageUpdatedAt, local[settingsKey].storageUpdatedAt);

  await chrome.storage.sync.set({ [settingsKey]: makeSettings(false, local[settingsKey].storageUpdatedAt + 1) });
  await changes();
  assert.equal(first.settings.ui.compactFeedEnabled, false);
  assert.equal(second.root.compactFeedEnabled, false);
  assert.equal(local[settingsKey].ui.compactFeedEnabled, false);
});

test('a visit synced from another tab does not trigger a return write or undo clearing history', () => {
  const tracking = fs.readFileSync(new URL('../src/modules/extension/content/thread-tracking-and-timestamps.ts', import.meta.url), 'utf8');
  const writes = [];
  function openTab(key, data) {
    const tab = vm.createContext({
      core, settings: core.normalizeSettings(null), isForumPlusActive: () => true,
      window: { location: { pathname: '/d/' + key } },
      lastRecordedHistoryKey: '', lastRecordedReadKey: '', lastCountedOpenKey: '',
      threadsData: structuredClone(data), THREADS_DATA_KEY: 'threads',
      safeStorageSet({ threads }) { writes.push(structuredClone(threads)); },
    });
    vm.runInContext(tracking, tab);
    tab.getCurrentThreadInfo = () => tab.window.location.pathname === '/' ? null
      : { key, title: 'Topic ' + key, url: '/d/' + key, ts: Date.now() };
    tab.recordCurrentThreadVisit();
    return tab;
  }
  const empty = { history: [], bookmarks: [], postBookmarks: [], readKeys: [], stats: { totalOpens: 0 } };
  const first = openTab('10', empty);
  const second = openTab('20', writes[0]);
  first.threadsData = structuredClone(writes[1]);
  first.recordCurrentThreadVisit();
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1].history.map(item => item.key), ['20', '10']);
  for (const tab of [first, second]) {
    tab.threadsData = structuredClone(empty);
    tab.recordCurrentThreadVisit();
  }
  assert.equal(writes.length, 2);
  first.window.location.pathname = '/';
  first.recordCurrentThreadVisit();
  first.window.location.pathname = '/d/10';
  first.recordCurrentThreadVisit();
  assert.equal(writes.length, 3);
  assert.equal(writes[2].history[0].key, '10');
  assert.equal(writes[2].stats.totalOpens, 1);
});

test('only installation and upgrade to 1.0.5 open the tour without reloading open forum tabs', () => {
  let onInstalled;
  let version = '1.0.5';
  const openedTabs = [];
  const stages = [];
  const chrome = {
    runtime: {
      getManifest: () => ({ version }),
      getURL: (file) => 'chrome-extension://forum-plus/' + file,
      onInstalled: { addListener(listener) { onInstalled = listener; } },
      onMessage: { addListener() {} }
    },
    storage: { local: { set(values, callback) { stages.push(values.forumPlusOnboardingPending); callback(); } } },
    tabs: {
      query(_options, callback) { callback([{ id: 1 }]); },
      reload() { assert.fail('an extension update must leave open forum tabs intact'); },
      create({ url }, callback) { openedTabs.push(url); callback(); }
    }
  };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../src/background.js'), 'utf8'), { chrome });
  const installTour = 'https://forum.exbo.net/?forumplus-welcome=1';
  const updateTour = 'https://forum.exbo.net/?forumplus-welcome=update';
  const changelog = 'chrome-extension://forum-plus/whats-new.html';
  onInstalled({ reason: 'install' });
  onInstalled({ reason: 'update', previousVersion: '1.0.4' });
  onInstalled({ reason: 'update', previousVersion: '1.0.5' });
  version = '1.0.6';
  onInstalled({ reason: 'update', previousVersion: '1.0.5' });
  assert.deepEqual(openedTabs, [installTour, updateTour, changelog, changelog]);
  assert.deepEqual(stages, ['welcome-pending', 'welcome-pending']);
});

test('Анонс функций срабатывает на переходе через 1.0.9, в том числе при пропуске версии (#135)', async () => {
  const listeners = [];
  let version = '1.0.9';
  const data = {};
  const chrome = {
    runtime: {
      getManifest: () => ({ version }),
      getURL: file => file,
      onInstalled: { addListener: fn => listeners.push(fn) },
      onMessage: { addListener() {} }
    },
    storage: { local: {
      get: async () => data,
      set(values, done) { Object.assign(data, values); done?.(); }
    } },
    tabs: { create(options, done) { done(); } }
  };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../src/background.js'), 'utf8'), { chrome });
  const notify = details => Promise.all(listeners.map(fn => fn(details)));
  await notify({ reason: 'update', previousVersion: version });
  assert.equal(data.fpp_7tv_intro_version, undefined);
  await notify({ reason: 'update', previousVersion: '1.0.8' });
  assert.equal(data.fpp_7tv_intro_version, version);
  assert.equal(data.fpp_last_seen_version, undefined);
  version = '1.0.10';
  await notify({ reason: 'update', previousVersion: '1.0.9' });
  assert.equal(data.fpp_7tv_intro_version, '1.0.9');
  delete data.fpp_7tv_intro_version;
  await notify({ reason: 'install' });
  version = '1.0.11';
  await notify({ reason: 'update', previousVersion: '1.0.10' });
  assert.notEqual(data.fpp_7tv_intro_version, version);
  await notify({ reason: 'update', previousVersion: '1.0.8' });
  assert.equal(data.fpp_7tv_intro_version, '1.0.11');
  delete data.fpp_7tv_intro_version;
  version = '1.0.8';
  await notify({ reason: 'update', previousVersion: '1.0.7' });
  assert.equal(data.fpp_7tv_intro_version, undefined);
});

test('7TV resolves only standalone codes in published comments and keeps previews local (#122)', () => {
  const { transformSync } = createRequire(import.meta.url)('esbuild');
  const code = ['seven-tv-renderer', 'seven-tv'].map(name => profileModule('../' + name)).join('\n');
  const ctx = { isForumPlusActive: () => false };
  vm.runInNewContext(transformSync(code, { loader: 'ts' }).code, ctx);
  assert.equal(ctx.startSevenTv(), null);
  const queries = [];
  let node;
  ctx.NodeFilter = { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 };
  ctx.document = {
    createTreeWalker(body, kind, filter) {
      let next = filter.acceptNode(node) === 1;
      return { currentNode: node, nextNode() { const hit = next; next = false; return hit; } };
    }
  };
  const render = ctx.createSevenTvPostRenderer(() => undefined, name => queries.push(name));
  const check = (data, published, preview = '') => {
    node = { data, nodeValue: data, parentElement: { closest(selector) {
      if (selector.includes('.PostStream-item')) return published;
      return preview && selector.includes(preview);
    } } };
    render({ isConnected: true, querySelector() { return null; } });
  };
  check('12:34:56 текст:Demo42:конец :34: :foo/bar: (:AYAYA:) :cat_JAM:', true);
  check(':Draft:', false);
  for (const selector of ['.Post-preview', '.Post--preview', '.Composer', '[data-fp-composer-preview]', '.fp-tp-body']) {
    check(':Secret:', true, selector);
  }
  assert.deepEqual(queries, ['AYAYA', 'cat_JAM']);
});

test('Вставка 7TV сохраняет ID и заменяет выделение одной нативной командой (#127, #119)', () => {
  const { transformSync } = createRequire(import.meta.url)('esbuild');
  const code = ['seven-tv-renderer', 'seven-tv-picker'].map(name => profileModule('../' + name)).join('\n');
  const calls = [];
  const document = {
    execCommand(...args) { calls.push(args); return true; },
    createElement() { return { dataset: {}, setAttribute() {}, addEventListener() {}, append(child) { this.child = child; } }; },
    createDocumentFragment() { return { parts: [], append(...parts) { this.parts.push(...parts); } }; },
    createTreeWalker(body) {
      let next = true;
      return { currentNode: body.node, nextNode() { const hit = next; next = false; return hit; } };
    }
  };
  const ctx = { document, NodeFilter: { SHOW_TEXT: 4 } };
  vm.runInNewContext(transformSync(code, { loader: 'ts' }).code, ctx);
  const field = {
    value: 'aXXXz', selectionStart: 1, selectionEnd: 4,
    focus() { document.activeElement = this; },
    setSelectionRange(start, end) { assert.deepEqual([start, end], [1, 4]); }
  };
  const a = 'a'.repeat(24), b = 'B'.repeat(26);
  for (const [name, id] of [['cat', a], ['cat', b], ['123', b], ['мяу_~%', a]]) {
    assert.equal(ctx.insertSevenTvEmote(field, { name, id }), true);
    const [[cmd, ui, text]] = calls;
    assert.equal(calls.length, 1);
    calls.length = 0;
    assert.equal(cmd, 'insertText');
    assert.equal(ui, false);
    assert.match(text, /^ :7tv~[A-Za-z0-9]{24,26}~[A-Za-z0-9%-]+: $/);
    // У читателя другое соответствие по имени либо совсем нет кэша.
    for (const cached of [undefined, a]) {
      let rendered;
      const body = { isConnected: true, querySelector() { return null; },
        node: { data: text, replaceWith(fragment) { rendered = fragment.parts[1].child.child; } } };
      ctx.createSevenTvPostRenderer(() => cached, () => assert.fail('выбранному смайлу не нужен поиск'))(body);
      assert.equal(rendered.alt, name);
      assert.equal(rendered.src, 'https://cdn.7tv.app/emote/' + id + '/1x.webp');
    }
  }
});

test('Резервная копия переносит только корректные уникальные избранные 7TV и читает старый формат (#143)', () => {
  const plain = value => JSON.parse(JSON.stringify(value));
  const a = 'a'.repeat(24), b = 'B'.repeat(26);
  const json = core.exportFullBackup({ ui: { sevenTvEnabled: false } }, null, [], [], [
    { name: 'Same', id: a, extra: true }, { name: 'Same', id: b }, { name: 'Same', id: a },
    { name: 'bad name', id: 'c'.repeat(24) }, { name: 'ok', id: 'short' }, null
  ]);
  const payload = JSON.parse(json);
  const valid = [{ name: 'Same', id: a }, { name: 'Same', id: b }];
  assert.deepEqual(payload.sevenTvFavorites, valid);
  assert.equal(payload.settings.ui.sevenTvEnabled, false);
  payload.sevenTvFavorites.push({ name: ':bad:', id: a }, { name: 'xyz', id: 123 });
  assert.deepEqual(plain(core.parseFullBackup(JSON.stringify(payload)).backup.sevenTvFavorites), valid);
  assert.deepEqual(plain(core.parseFullBackup('{"settings":{"ui":{"cardRadius":8}},"version":3}').backup.sevenTvFavorites), []);
});

test('Полный импорт отклоняет JSON темы, пустые настройки и повреждённые разделы (#153)', () => {
  const file = JSON.parse(core.exportFullBackup({ ui: { sevenTvEnabled: true } }));
  const parse = patch => core.parseFullBackup(JSON.stringify({ ...file, ...patch }));
  const theme = JSON.parse(core.exportThemeBundle({}, {}));
  theme.ui.sevenTvEnabled = true;
  assert.match(core.parseFullBackup(JSON.stringify(theme)).error, /JSON темы/);
  assert.equal(core.parseFullBackup(JSON.stringify({ customTheme: theme.customTheme })).ok, false);
  assert.equal(core.parseFullBackup('{"settings":"oops"}').ok, false);
  for (const patch of [
    { format: 'forum-plus-theme' }, { format: 'unknown' }, { version: undefined }, { version: '4' },
    { version: 5 }, { version: 0 }, { settings: [] }, { settings: {} }, { settings: { ui: {} } },
    { settings: { ui: { unknown: true } } }, { settings: { ui: { userNotes: [] } } },
    { settings: { ui: { sevenTvEnabled: 'yes' } } }, { settings: { ui: { userNotes: { foo: 1 } } } },
    { gradient: false }, { gradient: { enabled: 'yes' } }, { presets: {} }, { presets: [null] }, { templates: undefined },
    { settings: { ui: { vipUsers: [false] } } }, { settings: { ui: { panelLayout: [] } } },
    { templates: ['invalid'] }, { sevenTvFavorites: {} }, { sevenTvFavorites: undefined }
  ]) assert.equal(parse(patch).ok, false, JSON.stringify(patch));
});

test('Импорт распознаёт копии форматов 2–4 и отличает отсутствие шаблонов от пустого списка (#153)', () => {
  const file = JSON.parse(core.exportFullBackup({ ui: { userNotes: { tester: 'Текст' } } }, null, [], []));
  for (const version of [4, 3, 2]) {
    file.version = version;
    if (version < 4) delete file.sevenTvFavorites;
    if (version < 3) delete file.templates;
    const restored = core.parseFullBackup(JSON.stringify(file));
    assert.equal(restored.ok, true);
    assert.equal(restored.backup.hasTemplates, version >= 3);
    assert.equal(restored.backup.settings.ui.userNotes.tester, 'Текст');
    assert.equal(restored.backup.settings.ui.sevenTvEnabled, false);
  }
});

function sevenTvWorkerFixture(respond, data = {}, clock = { now: Date.UTC(2026, 0, 1) }) {
  let handler, onConnect, changed;
  const calls = [];
  const chrome = {
    runtime: {
      id: 'test', onInstalled: { addListener() {} }, onMessage: { addListener(fn) { handler = fn; } },
      onConnect: { addListener(fn) { onConnect = fn; } }
    },
    storage: {
      onChanged: { addListener(fn) { changed = fn; } },
      local: { get: async () => ({ exboQrSettings: { ui: { sevenTvEnabled: true } }, ...data }), set: async fields => Object.assign(data, fields) }
    }
  };
  const origin = clock.mono ?? clock.now;
  const performance = { timeOrigin: origin, now: () => (clock.mono ?? clock.now) - origin };
  class Clock extends Date { static now() { return clock.now; } }
  const fetch = async (url, options) => {
    const params = options.body ? JSON.parse(options.body).variables : { global: true };
    calls.push(params);
    return respond(params, options.signal);
  };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../src/background.js'), 'utf8'),
    { chrome, AbortController, AbortSignal, Date: Clock, performance, fetch });
  const send = msg => new Promise(resolve => handler(msg, {}, resolve));
  function connect({ name }) {
    let receive, close, deliver, disconnected;
    onConnect({
      name, sender: { id: 'test', url: 'https://forum.exbo.net/d/1' },
      onMessage: { addListener(fn) { receive = fn; } },
      onDisconnect: { addListener(fn) { close = fn; } },
      postMessage(value) { deliver(value); },
      disconnect() { disconnected?.(); }
    });
    return {
      onMessage: { addListener(fn) { deliver = fn; } },
      onDisconnect: { addListener(fn) { disconnected = fn; } },
      postMessage(msg) { receive(msg); },
      disconnect() { close?.(); }
    };
  }
  return {
    calls, clock, performance, connect, changed,
    lookup: (name, page = 1) => new Promise(resolve => {
      const port = connect({ name: 'FP_RESOLVE_7TV_EMOTE' });
      port.onMessage.addListener(resolve);
      port.postMessage({ name, page });
    }),
    search: query => send({ type: 'FP_SEARCH_7TV_EMOTES', query, page: 1 }),
    globals: () => send({ type: 'FP_GET_7TV_GLOBAL_EMOTES' })
  };
}

for (const name of ['FP_EDIT_7TV_FAVORITES', 'FP_EDIT_SETTINGS']) {
  test('Очередь ' + name + ' пропускает закрытые вкладки и допускает только одну запись (#153, #168)', async () => {
    const worker = sevenTvWorkerFixture(() => assert.fail('Запись настроек и избранного не требует сети'));
    const ready = [];
    function enqueue(id) {
      const port = worker.connect({ name });
      port.onMessage.addListener(value => { assert.equal(value, true); ready.push(id); });
      return port;
    }
    const first = enqueue(1), closed = enqueue(2), third = enqueue(3);
    await new Promise(setImmediate);
    assert.deepEqual(ready, [1]);
    closed.disconnect();
    await new Promise(setImmediate);
    assert.deepEqual(ready, [1]);
    first.disconnect();
    await new Promise(setImmediate);
    assert.deepEqual(ready, [1, 3]);
    third.disconnect();
    assert.deepEqual(worker.calls, []);
  });
}

function sevenTvPage(items = [], pageCount = 1) {
  return Response.json({ data: { emotes: { search: { items, pageCount } } } });
}

test('7TV ограничивает фоновые страницы, объединяет имена и пропускает ручной поиск (#128)', async () => {
  const id = 'a'.repeat(24);
  const w = sevenTvWorkerFixture(({ query, page }) =>
    sevenTvPage(query === 'Found' && page === 2 ? [{ id, defaultName: query }] : [], 200));
  assert.deepEqual(await Promise.all([w.lookup('Found'), w.lookup('Found')]), [id, id]);
  assert.equal(await w.lookup('Found'), id);
  assert.equal(w.calls.length, 2);
  await Promise.all(Array.from({ length: 48 }, (_, i) => w.lookup('Test' + i)));
  assert.equal(w.calls.length, 8);
  assert.ok(w.calls.every(({ page, exact }) => exact && page <= 2));
  const limited = await w.lookup('Next');
  assert.equal(limited.retryAt, w.clock.now + 10000);
  assert.ok(await w.search('manual'));
  assert.equal(w.calls.at(-1).exact, false);
  assert.equal(w.calls.length, 9);
  w.clock.now = limited.retryAt;
  assert.equal((await w.lookup('Next')).missing, true);
  assert.deepEqual(w.calls.slice(9).map(v => v.page), [1, 2]);
});

test('7TV соблюдает Retry-After для очереди и новых вкладок даже после перезапуска worker (#128)', async () => {
  const cache = 'fpp_mod_seven-tv_globalEmotes';
  for (const [header, delay] of [['45', 45000], ['Thu, 01 Jan 2026 00:01:30 GMT', 90000], [null, 60000], ['bad', 60000]]) {
    const data = { [cache]: { timestamp: 0, emotes: { Saved: 'a'.repeat(24) } } };
    const w = sevenTvWorkerFixture(() => new Response(null,
      { status: 429, headers: header ? { 'Retry-After': header } : {} }), data);
    const results = await Promise.all(Array.from({ length: 48 }, (_, i) => w.lookup('Test' + i)));
    assert.ok(w.calls.length > 0 && w.calls.length <= 2, 'после 429 очередь не отправляет новые запросы');
    const until = w.clock.now + delay;
    assert.ok(results.every(item => item.retryAt === until));
    const restarted = sevenTvWorkerFixture(() => sevenTvPage(), data);
    restarted.clock.now = until - 1;
    assert.equal((await restarted.search('Cat')).retryAt, until);
    assert.equal((await restarted.lookup('Other')).retryAt, until);
    const globals = await restarted.globals();
    assert.equal(globals.emotes.Saved, 'a'.repeat(24));
    assert.equal(globals.retryAt, until);
    assert.equal(restarted.calls.length, 0);
    restarted.clock.now++;
    await restarted.lookup('Other');
    assert.equal(restarted.calls.length, 1);
  }
});

for (const absolute of [false, true]) {
  for (const restart of [false, true]) {
    test(`7TV соблюдает ${absolute ? 'HTTP-дату' : 'число секунд'} при переводе часов ${restart ? 'с перезапуском' : 'без перезапуска'} (#177)`, async () => {
      for (const shift of [0, -3600000, 3600000]) {
        for (const elapsed of [12000, 4000]) {
          const start = Date.UTC(2026, 0, 1), data = {}, calls = [];
          const clock = { now: start, mono: start };
          const respond = ({ global, exact }) => {
            calls.push(global ? 'global' : exact ? 'auto' : 'manual');
            if (calls.length === 1) return new Response(null, { status: 429, headers: {
              'Retry-After': absolute ? new Date(start + 10000).toUTCString() : '10',
            } });
            return global ? Response.json({ emotes: [{ name: 'Global', id: 'a'.repeat(24) }] }) : sevenTvPage();
          };
          let worker = sevenTvWorkerFixture(respond, data, clock);
          assert.equal((await worker.globals()).retryAt, start + 10000);
          clock.now += elapsed + shift;
          clock.mono += elapsed;
          if (restart) worker = sevenTvWorkerFixture(respond, data, clock);
          if (elapsed < 10000) {
            for (const result of await Promise.all([worker.globals(), worker.search('Cat'), worker.lookup('Other')])) {
              assert.equal(result.retryAt - clock.now, 10000 - elapsed);
              assert.ok(!result.rateLimited);
            }
            assert.deepEqual(calls, ['global']);
            clock.now += 10000 - elapsed;
            clock.mono += 10000 - elapsed;
          }
          const manual = await worker.search('Cat');
          assert.equal(manual.retryAt ? manual.retryAt - clock.now : 0, 0);
          assert.equal(manual.hasMore, false);
          assert.equal((await worker.lookup('Other')).missing, true);
          assert.equal((await worker.globals()).emotes.Global, 'a'.repeat(24));
          assert.deepEqual(calls, ['global', 'manual', 'auto', 'global']);
        }
      }
    });
  }
}

test('7TV учитывает перевод часов во время запроса с HTTP-датой Retry-After без Date (#177)', async () => {
  const start = Date.UTC(2026, 0, 1);
  for (const shift of [-3600000, 3600000]) {
    const clock = { now: start, mono: start };
    const worker = sevenTvWorkerFixture(() => {
      clock.now += shift + 2000;
      clock.mono += 2000;
      return new Response(null, { status: 429, headers: {
        'Retry-After': new Date(start + 90000).toUTCString(),
      } });
    }, {}, clock);
    const result = await worker.search('Cat');
    assert.equal(result.retryAfterMs, 88000);
    assert.equal(result.retryAt, clock.now + 88000);
    assert.equal((await worker.globals()).retryUntil, start + 90000);
    assert.equal(worker.calls.length, 1);
  }
});

test('7TV учитывает исправление часов до запроса с HTTP-датой Retry-After без Date (#177)', async () => {
  const start = Date.UTC(2026, 0, 1);
  for (const offset of [-3600000, 3600000]) {
    // Браузер запущен с неверной датой, к началу запроса системные часы уже верны.
    const clock = { now: start + offset, mono: start + offset };
    const worker = sevenTvWorkerFixture(() => {
      if (worker.calls.length > 1) return sevenTvPage();
      clock.now += 2000;
      clock.mono += 2000;
      return new Response(null, { status: 429, headers: {
        'Retry-After': new Date(start + 90000).toUTCString(),
      } });
    }, {}, clock);
    clock.now = start;
    const result = await worker.globals();
    assert.equal(result.retryAfterMs, 88000);
    assert.equal(result.retryAt, start + 90000);
    clock.now += 87999;
    clock.mono += 87999;
    assert.equal((await worker.search('Cat')).retryAfterMs, 1);
    assert.equal(worker.calls.length, 1);
    clock.now++;
    clock.mono++;
    assert.equal((await worker.search('Cat')).hasMore, false);
    assert.equal(worker.calls.length, 2);
  }
});

test('7TV использует время сервера для HTTP-даты и сохраняет длинную паузу после перезапуска (#177)', async () => {
  const start = Date.UTC(2026, 0, 1), data = {};
  // Обе локальные шкалы отличаются от Date сервера.
  const clock = { now: start + 3600000, mono: start - 300000 };
  const worker = sevenTvWorkerFixture(() => new Response(null, { status: 429, headers: {
    Date: new Date(start).toUTCString(), 'Retry-After': new Date(start + 900000).toUTCString(),
  } }), data, clock);
  assert.equal((await worker.lookup('Other')).retryAfterMs, 900000);
  clock.now -= 3600000;
  clock.mono += 60000;
  const restored = sevenTvWorkerFixture(() => sevenTvPage(), data, clock);
  assert.equal((await restored.globals()).retryAfterMs, 840000);
  assert.equal(restored.calls.length, 0);
});

test('7TV восстанавливает старую запись с одним retryAt и сохраняет резервный набор после паузы (#177)', async () => {
  const key = 'fpp_mod_seven-tv_globalEmotes', start = Date.UTC(2026, 0, 1);
  const data = { [key]: { retryAt: start + 10000, timestamp: 0, emotes: { Old: 'a'.repeat(24) } } };
  const worker = sevenTvWorkerFixture(() => new Response(null, { status: 503 }), data);
  assert.equal((await worker.search('Cat')).retryAfterMs, 10000);
  assert.equal(worker.calls.length, 0);
  worker.clock.now += 10000;
  const fallback = await worker.globals();
  assert.equal(fallback.emotes.Old, 'a'.repeat(24));
  assert.equal(fallback.retryAt, undefined);
  assert.equal(worker.calls.length, 1);
  assert.equal(data[key].retryAt, undefined);
});

test('7TV после перевода часов не сбрасывает лимит очереди и не растягивает окно в 10 секунд (#177)', async () => {
  const start = Date.UTC(2026, 0, 1), clock = { now: start, mono: start };
  const worker = sevenTvWorkerFixture(() => sevenTvPage(), {}, clock);
  for (let i = 0; i < 8; i++) await worker.lookup('Name' + i);
  clock.now -= 3600000;
  clock.mono += 4000;
  const pending = await Promise.all(Array.from({ length: 30 }, (_, i) => worker.lookup('Other' + i)));
  assert.ok(pending.every(item => item.retryAt - clock.now === 6000 && !item.rateLimited));
  assert.equal(worker.calls.length, 8);
  clock.mono += 6000;
  clock.now += 6000;
  assert.equal((await worker.lookup('Other0')).missing, true);
  assert.equal(worker.calls.length, 9);
});

test('7TV после перезапуска браузера учитывает перевод часов до сохранения паузы (#177)', async () => {
  const start = Date.UTC(2026, 0, 1);
  for (const shift of [3600000, -3600000]) {
    for (const elapsed of [4000, 12000]) {
      const data = {}, clock = { now: start + shift, mono: start };
      const initial = sevenTvWorkerFixture(() => new Response(null, { status: 429, headers: { 'Retry-After': '10' } }), data, clock);
      assert.equal((await initial.search('Cat')).retryAfterMs, 10000);
      // После полного перезапуска timeOrigin заново привязан к системной дате.
      clock.now += elapsed;
      clock.mono = clock.now + 50; // Округление браузера не требует точного совпадения.
      const restored = sevenTvWorkerFixture(() => sevenTvPage(), data, clock);
      if (elapsed < 10000) {
        assert.equal((await restored.lookup('Other')).retryAfterMs, 6000);
        assert.equal(restored.calls.length, 0);
        clock.now += 6000;
        clock.mono += 6000;
      }
      assert.equal((await restored.search('Cat')).hasMore, false);
      assert.equal(restored.calls.length, 1);
    }
  }
});

test('7TV не сокращает паузу, когда после перезапуска оба срока выглядят действующими (#177)', async () => {
  const start = Date.UTC(2026, 0, 1);
  for (const fullRestart of [true, false]) {
    const data = {}, clock = { now: start + (fullRestart ? 4000 : -4000), mono: start };
    const initial = sevenTvWorkerFixture(() => new Response(null, { status: 429, headers: { 'Retry-After': '10' } }), data, clock);
    await initial.search('Cat');
    // В первом случае перезапущен браузер через 4 секунды. Во втором
    // часы вернули к исходной шкале и перезапустили только worker.
    clock.mono = clock.now = start + (fullRestart ? 8000 : 4000);
    const restored = sevenTvWorkerFixture(() => sevenTvPage(), data, clock);
    for (const reply of await Promise.all([restored.search('Cat'), restored.globals(), restored.lookup('Other')])) {
      assert.equal(reply.retryAfterMs, 6000);
    }
    assert.equal(restored.calls.length, 0);
    clock.now += 5999;
    clock.mono += 5999;
    const again = sevenTvWorkerFixture(() => sevenTvPage(), data, clock);
    assert.equal((await again.search('Cat')).retryAfterMs, 1);
    assert.equal(again.calls.length, 0);
    clock.now++;
    clock.mono++;
    assert.equal((await again.search('Cat')).hasMore, false);
    assert.equal(again.calls.length, 1);
  }
});

test('Округление времени после перезапуска не снимает паузу 7TV в последние миллисекунды (#177)', async () => {
  const start = Date.UTC(2026, 0, 1);
  const data = {}, clock = { now: start, mono: start };
  const initial = sevenTvWorkerFixture(() => new Response(null, { status: 429, headers: { 'Retry-After': '60' } }), data, clock);
  await initial.search('Cat');
  clock.now += 59960;
  clock.mono = clock.now + 50;
  const restored = sevenTvWorkerFixture(() => sevenTvPage(), data, clock);
  assert.equal((await restored.search('Cat')).retryAfterMs, 40);
  assert.equal(restored.calls.length, 0);
  clock.mono += 40;
  clock.now += 40;
  assert.equal((await restored.search('Cat')).hasMore, false);
  assert.equal(restored.calls.length, 1);
});

test('7TV сохраняет остаток паузы при выравнивании часов менее чем на секунду (#177)', async () => {
  const start = Date.UTC(2026, 0, 1);
  for (const [initialShift, wallShift, monoShift] of [
    [900, 900, 900], [900, 900, 950], [1000, 1000, 1000], // Перезапуск браузера.
    [80, 80, 170], // Округление монотонных часов на −80 мс до перезапуска и +90 мс после.
    [-900, 0, 0], [0, -900, 0], [0, 900, 0], // Перевод часов и перезапуск только worker.
  ]) {
    const data = {}, clock = { now: start + initialShift, mono: start };
    const initial = sevenTvWorkerFixture(() => new Response(null, { status: 429, headers: { 'Retry-After': '45' } }), data, clock);
    await initial.search('Cat');
    clock.now = start + 44900 + wallShift;
    clock.mono = start + 44900 + monoShift;
    const restored = sevenTvWorkerFixture(() => sevenTvPage(), data, clock);
    assert.equal((await restored.search('Cat')).retryAfterMs, 100);
    assert.equal(restored.calls.length, 0);
    clock.now += 100;
    clock.mono += 100;
    assert.equal((await restored.search('Cat')).hasMore, false);
    assert.equal(restored.calls.length, 1);
  }
});

test('7TV запоминает уточнённый срок паузы до полного перезапуска браузера (#177)', async () => {
  for (const shift of [3600000, -3600000]) {
    for (const restartWorker of [false, true]) {
      const start = Date.UTC(2026, 0, 1);
      const clock = { now: start, mono: start }, data = {};
      const first = sevenTvWorkerFixture(() => new Response(null,
        { status: 429, headers: { 'Retry-After': '10' } }), data, clock);
      await first.search('Busy');
      clock.now += 8000 + shift;
      clock.mono += 8000;
      const active = restartWorker ? sevenTvWorkerFixture(() => sevenTvPage(), data, clock) : first;
      const key = 'fpp_mod_seven-tv_globalEmotes';
      for (const response of await Promise.all([active.lookup('Other'), active.search('Cat'), active.globals()])) {
        assert.equal(response.retryAfterMs, 2000);
      }
      const saved = data[key];
      clock.now += 500;
      clock.mono += 500;
      assert.equal((await active.search('Cat')).retryAfterMs, 1500);
      assert.equal(data[key], saved, 'без нового сдвига не нужно переписывать кэш');
      clock.now += 500;
      clock.mono = clock.now;
      const restarted = sevenTvWorkerFixture(() => sevenTvPage(), data, clock);
      assert.equal((await restarted.search('Cat')).retryAfterMs, 1000);
      assert.equal(restarted.calls.length, 0);
      clock.now += 1000;
      clock.mono += 1000;
      assert.equal((await restarted.search('Cat')).hasMore, false);
      assert.equal(restarted.calls.length, 1);
    }
  }
});

test('Открытие свежего каталога 7TV уточняет срок паузы после поиска без сетевого запроса (#177)', async () => {
  const key = 'fpp_mod_seven-tv_globalEmotes', start = Date.UTC(2026, 0, 1);
  const id = 'a'.repeat(24);
  for (const shift of [3600000, -3600000]) {
    for (const restartWorker of [false, true]) {
      const clock = { now: start, mono: start };
      const data = { [key]: { timestamp: start - 7200000, emotes: { Cat: id } } };
      const first = sevenTvWorkerFixture(() => new Response(null,
        { status: 429, headers: { 'Retry-After': '60' } }), data, clock);
      assert.equal((await first.search('Busy')).retryAfterMs, 60000);
      clock.now += shift + 10000;
      clock.mono += 10000;
      const active = restartWorker ? sevenTvWorkerFixture(() => sevenTvPage(), data, clock) : first;
      const catalog = await active.globals();
      assert.equal(catalog.emotes.Cat, id);
      assert.equal(catalog.retryAt, undefined);
      assert.equal(catalog.retryUntil, undefined);
      const saved = data[key];
      await active.globals();
      assert.equal(data[key], saved, 'при прежнем сдвиге не записываем набор повторно');
      assert.equal(active.calls.length, restartWorker ? 0 : 1);
      clock.now += 10000;
      clock.mono = clock.now;
      const restarted = sevenTvWorkerFixture(() => sevenTvPage(), data, clock);
      assert.equal((await restarted.search('Try')).retryAfterMs, 40000);
      assert.equal(restarted.calls.length, 0);
      clock.now += 40000;
      clock.mono += 40000;
      assert.equal((await restarted.search('Try')).hasMore, false);
      assert.equal(restarted.calls.length, 1);
    }
  }
});

test('При выключенном 7TV или Forum+ чтение свежего каталога не обновляет паузу (#177)', async () => {
  const key = 'fpp_mod_seven-tv_globalEmotes', start = Date.UTC(2026, 0, 1);
  for (const disabled of [{ fpp_global_enabled: false }, { exboQrSettings: { ui: {} } }]) {
    const clock = { now: start + 3600000, mono: start };
    const entry = { timestamp: start, emotes: { Cat: 'a'.repeat(24) },
      retryAt: start + 60000, retryUntil: start + 60000, retryAfterMs: 60000 };
    const data = { ...disabled, [key]: entry };
    const worker = sevenTvWorkerFixture(() => sevenTvPage(), data, clock);
    await worker.globals();
    assert.equal(data[key], entry);
    assert.equal(worker.calls.length, 0);
  }
});

test('7TV после сброса обеих шкал заново отсчитывает не больше исходной паузы один раз (#177)', async () => {
  const data = {};
  const clock = { now: Date.UTC(2026, 0, 1) };
  const worker = sevenTvWorkerFixture(() => new Response(null, { status: 429, headers: { 'Retry-After': '10' } }), data, clock);
  await worker.search('Cat');
  clock.now -= 3600000;
  const restored = sevenTvWorkerFixture(() => sevenTvPage(), data, clock);
  assert.equal((await restored.lookup('Other')).retryAt - clock.now, 10000);
  assert.equal(restored.calls.length, 0);
  clock.now += 9999;
  const next = sevenTvWorkerFixture(() => sevenTvPage(), data, clock);
  assert.equal((await next.search('Cat')).retryAt - clock.now, 1);
  assert.equal(next.calls.length, 0);
  clock.now++;
  assert.equal((await next.lookup('Other')).missing, true);
});

function sevenTvTab(worker, names, options = {}) {
  const { transformSync } = createRequire(import.meta.url)('esbuild');
  const body = {
    isConnected: true, matches: () => true, names, id: '1',
    closest() { return this; }, getAttribute() { return this.id; }
  };
  const bodies = [body];
  const rendered = [];
  const document = Object.assign(new EventTarget(), {
    body, createTreeWalker() {}, getElementById() {},
    querySelectorAll: selector => selector.startsWith('.Post-body') ? bodies : []
  });
  let observe, openPicker, timer = null;
  const ctx = {
    document, isForumPlusActive: () => true, getExtensionStorage: () => null, safeStorageGet: async () => options.storage ?? {},
    Date: { now: () => worker.clock.now }, performance: options.performance ?? worker.performance,
    settings: { ui: { sevenTvEnabled: true } }, queueMicrotask,
    window: Object.assign(new EventTarget(), {
      location: { pathname: '/d/1' },
      setTimeout(fn, delay) { assert.ok(!timer); timer = { fn, delay }; return 1; },
      clearTimeout() { timer = null; }
    }),
    IntersectionObserver: class {
      constructor(callback) { observe = (isIntersecting, target = body) => callback([{ target, isIntersecting }]); }
      observe() {}
      disconnect() {}
    },
    chrome: { runtime: { sendMessage: () => options.loadCatalog?.() ?? options.catalog ?? null, connect: worker.connect } },
    createSevenTvPicker(load) { openPicker = load; return { mount() {}, destroy() {} }; },
    sevenTvThreadBody: '.fp-tp-body',
    refreshSevenTvShortCodes() {},
    createSevenTvPostRenderer: (getId, resolve) => post => post.names.forEach(name => {
      const id = getId(name);
      if (id) rendered.push([name, id]);
      else if (!post.editing) resolve(name, post);
    })
  };
  vm.runInNewContext(transformSync(profileModule('../seven-tv'), { loader: 'ts' }).code, ctx);
  const session = ctx.startSevenTv();
  async function drain(maxTimers = 100) {
    await new Promise(setImmediate);
    for (let i = 0; timer && i < maxTimers; i++) {
      const { fn, delay } = timer;
      timer = null;
      worker.clock.now += delay;
      if (worker.clock.mono !== undefined) worker.clock.mono += delay;
      fn();
      await new Promise(setImmediate);
    }
    assert.equal(timer, null);
  }
  return { document, window: ctx.window, bodies, rendered, observe, openPicker, session, drain, hasTimer: () => Boolean(timer) };
}

test('Открытие панели во время паузы самого каталога 7TV уточняет срок до перезапуска (#177)', async () => {
  const start = Date.UTC(2026, 0, 1), key = 'fpp_mod_seven-tv_globalEmotes';
  for (const shift of [3600000, -3600000]) {
    const clock = { now: start, mono: start };
    const data = { [key]: { timestamp: 0, emotes: { Old: 'a'.repeat(24) } } };
    const worker = sevenTvWorkerFixture(() => new Response(null,
      { status: 429, headers: { 'Retry-After': '60' } }), data, clock);
    let messages = 0;
    const tab = sevenTvTab(worker, ['Old'], { storage: data, loadCatalog() {
      messages++;
      return worker.globals();
    } });
    await new Promise(setImmediate);
    assert.ok(tab.hasTimer());
    await tab.openPicker();
    assert.equal(messages, 1, 'при прежнем времени фон не нужен');
    clock.now += shift + 10000;
    clock.mono += 10000;
    await tab.openPicker();
    await tab.openPicker();
    assert.equal(messages, 2, 'уточняем срок только один раз');
    assert.deepEqual(worker.calls, [{ global: true }]);
    tab.session.destroy();
    clock.now += 10000;
    clock.mono = clock.now;
    const restarted = sevenTvWorkerFixture(() => sevenTvPage(), data, clock);
    assert.equal((await restarted.search('Try')).retryAfterMs, 40000);
    assert.equal(restarted.calls.length, 0);
    clock.now += 40000;
    clock.mono += 40000;
    assert.equal((await restarted.search('Try')).hasMore, false);
    assert.equal(restarted.calls.length, 1);
  }
});

test('Вкладка 7TV сохраняет приоритет каталога при переводе часов в момент получения чужой паузы (#177)', async () => {
  for (const [shift, elapsed, offset = 0] of [
    [3600000, 0], [3600000, 2500], [-3600000, 2500], [0, 2500], [-3600000, 12000],
    // Разное округление timeOrigin вкладки и фона.
    [-3600000, 12000, 1], [3600000, 2500, 1], [3600000, 10000, 100],
  ]) {
    const start = Date.UTC(2026, 0, 1);
    const clock = { now: start, mono: start };
    const globalId = 'a'.repeat(24), otherId = 'b'.repeat(24);
    const worker = sevenTvWorkerFixture(({ global, query }) => {
      if (query === 'Other') return new Response(null, { status: 429, headers: { 'Retry-After': '10' } });
      return global ? Response.json({ emotes: [{ name: 'Cat', id: globalId }] })
        : sevenTvPage([{ defaultName: query, id: otherId }]);
    }, {}, clock);
    assert.equal((await worker.search('Other')).rateLimited, true);
    const tab = sevenTvTab(worker, ['Cat'], {
      performance: { timeOrigin: start + offset, now: worker.performance.now },
      async loadCatalog() {
        const response = await worker.globals();
        if (response.retryAt) {
          clock.now += shift + elapsed;
          clock.mono += elapsed;
        }
        return response;
      },
    });
    await new Promise(setImmediate);
    tab.observe(true);
    await tab.drain();
    assert.deepEqual(worker.calls.map(call => call.query || 'global'), ['Other', 'global']);
    assert.equal(clock.mono - start, Math.max(10000, elapsed));
    assert.ok(tab.rendered.some(([name, id]) => name === 'Cat' && id === globalId));
    assert.ok(!tab.rendered.some(([, id]) => id === otherId));
    tab.session.destroy();
  }
});

test('Округление часов вкладки 7TV не запускает заново паузу при задержке доставки (#177)', async () => {
  for (const [precision, delivered, offset, shift = 0] of [
    [2, 60001, 1], [100, 30050, 1],
    // Вкладка отстаёт от фона. Её срок может выглядеть допустимым даже после конца паузы.
    [2, 60001, -60000], [100, 60050, -60000], [2, 2001, -1500], [100, 2050, -1500],
    // Перевод системных часов во время доставки при округлении performance.now().
    [2, 60001, 1, 3600000], [100, 60050, 1, -3600000],
  ]) {
    const start = Date.UTC(2026, 0, 1), clock = { now: start, mono: start };
    const worker = sevenTvWorkerFixture(() => worker.calls.length === 1
      ? new Response(null, { status: 429, headers: { 'Retry-After': '60' } })
      : Response.json({ emotes: [{ name: 'Cat', id: 'a'.repeat(24) }] }), {}, clock);
    const tab = sevenTvTab(worker, ['Cat'], {
      performance: { timeOrigin: start + offset, now: () => Math.floor(worker.performance.now() / precision) * precision },
      async loadCatalog() {
        const reply = await worker.globals();
        if (reply.rateLimited) {
          clock.now += delivered + shift;
          clock.mono += delivered;
        }
        return reply;
      }
    });
    await tab.drain();
    assert.equal(clock.mono - start, Math.max(60000, delivered));
    assert.equal(worker.calls.length, 2);
    assert.ok(tab.rendered.some(([name]) => name === 'Cat'));
    tab.session.destroy();
  }
});

test('Небольшая коррекция часов и округление вкладки не удваивают паузу 7TV после HTTP 429 (#177)', async () => {
  for (const [delivery, offset, correction = -50, precision = 100, requestMs = 10, afterReply = false, phase = 0] of [
    [30040, 50], [60040, 50],
    // Сдвиг timeOrigin может быть больше погрешности округления самого таймера.
    [30040, 120], [60040, 120], [30040, 1500], [60040, 1500],
    // У отстающей вкладки монотонный срок ещё выглядит действующим.
    [30040, -1500], [30090, -1500], [60040, -30000],
    // Поправка вперёд и округление вместе дают расхождение больше 100 мс.
    [30070, 120, 50], [60070, 120, 50], [30070, -1500, 50], [60070, -30000, 50],
    [30030, 1500, 80, 50], [60030, -1500, 80, 50],
    [30070, 120, 50, 100, 200], [30070, -1500, 50, 100, 200],
    // Срок на 1 мс позже округлённой отметки не должен дать сотню пробуждений.
    [30000, -1500, 50, 100, 1],
    // Запрос начался перед границей округления. До срока фон не нужен.
    [5, -1, 0, 2, 100, false, 1], [1, -99, 0, 100, 100, false, 99],
    // Поправка могла произойти уже после 429. Не будим фон раньше срока.
    [30070, 1500, 50, 100, 10, true], [30070, 0, 120, 2, 200, true],
    [30070, 1500, 120, 2, 200, true], [30070, 90, 50, 100, 200, true],
  ]) {
    const start = Date.UTC(2026, 0, 1), clock = { now: start, mono: start };
    const worker = sevenTvWorkerFixture(() => {
      if (worker.calls.length > 1) return Response.json({ emotes: [{ name: 'Cat', id: 'a'.repeat(24) }] });
      clock.mono += requestMs;
      clock.now += requestMs + (afterReply ? 0 : correction);
      return new Response(null, { status: 429, headers: { 'Retry-After': '60' } });
    }, {}, clock);
    const messages = [];
    const tab = sevenTvTab(worker, ['Cat'], {
      performance: { timeOrigin: start + offset, now: () => Math.floor((worker.performance.now() + phase) / precision) * precision },
      async loadCatalog() {
        messages.push(clock.mono - start);
        const reply = await worker.globals();
        if (reply.rateLimited) {
          clock.now += delivery + (afterReply ? correction : 0);
          clock.mono += delivery;
        }
        return reply;
      },
    });
    try {
      await tab.drain(8);
      const waited = clock.mono - start - requestMs;
      // Поправка до ответа и округление таймера могут складываться.
      const tolerance = correction > 0 && !afterReply ? precision + correction : 100;
      assert.ok(waited >= Math.max(60000, delivery) && waited <= Math.max(60000, delivery) + tolerance,
        JSON.stringify({ delivery, offset, correction, precision, requestMs, afterReply, waited }));
      assert.deepEqual(messages, [0, waited + requestMs]);
      assert.equal(worker.calls.length, 2);
    } finally { tab.session.destroy(); }
  }
});

test('Задержка ответа 7TV при переводе часов и разных timeOrigin не перезапускает паузу (#177)', async t => {
  for (const [offset, shift, delivery, beforeReply] of [
    [1500, 3600000, 30070, false], [-1500, -3600000, 60070, false],
    [-30000, 3600000, 30070, true], [1500, -3600000, 60070, true],
    [1500, -50, 0, false], [-30000, 180, 30070, true], [-1500, 50, 30000, false],
  ]) await t.test([offset, shift, delivery, beforeReply].join(' / '), async () => {
    const start = Date.UTC(2026, 0, 1), clock = { now: start, mono: start };
    const worker = sevenTvWorkerFixture(() => {
      if (worker.calls.length > 1) return Response.json({ emotes: [{ name: 'Cat', id: 'a'.repeat(24) }] });
      clock.mono += 3000;
      clock.now += 3000 + (beforeReply ? shift : 0);
      return new Response(null, { status: 429, headers: { 'Retry-After': '60' } });
    }, {}, clock);
    const messages = [];
    const tab = sevenTvTab(worker, ['Cat'], {
      performance: { timeOrigin: start + offset, now: worker.performance.now },
      async loadCatalog() {
        messages.push(clock.mono - start);
        const reply = await worker.globals();
        if (reply.rateLimited) {
          clock.mono += delivery;
          clock.now += delivery + (beforeReply ? 0 : shift);
        }
        return reply;
      },
    });
    try {
      await tab.drain();
      assert.deepEqual(messages, [0, 3000 + Math.max(60000, delivery)]);
      assert.equal(worker.calls.length, 2);
    } finally { tab.session.destroy(); }
  });
});

test('Ручной поиск 7TV вычитает доставку ответа после перевода часов при разных timeOrigin (#175)', async () => {
  const { transformSync } = createRequire(import.meta.url)('esbuild');
  const source = transformSync(profileModule('../seven-tv'), { loader: 'ts' }).code;
  for (const shift of [3600000, -3600000]) {
    const start = Date.UTC(2026, 0, 1), clock = { now: start, mono: start }, data = {};
    const worker = sevenTvWorkerFixture(() => new Response(null,
      { status: 429, headers: { 'Retry-After': '60' } }), data, clock);
    const tab = { Date: { now: () => clock.now }, performance: { timeOrigin: start - 30000, now: worker.performance.now } };
    vm.runInNewContext(source, tab);
    const started = tab.sevenTvMessageTime();
    const result = await worker.search('Cat');
    clock.mono += 30000;
    clock.now += shift + 30000;
    assert.equal(tab.sevenTvWaitMs(result, started), 30000);
    assert.equal((await worker.search('Cat')).retryAfterMs, 30000);
    assert.equal(worker.calls.length, 1);
    assert.equal(Object.hasOwn(data['fpp_mod_seven-tv_globalEmotes'], 'retryAtRequest'), false);
  }
});

test('Общий запрос 7TV возвращает срок по часам каждого клиента без изменения кэша (#177)', async () => {
  for (const catalog of [true, false]) {
    const start = Date.UTC(2026, 0, 1), clock = { now: start, mono: start }, data = {};
    const gate = Promise.withResolvers();
    const worker = sevenTvWorkerFixture(() => gate.promise, data, clock);
    const request = () => catalog ? worker.globals() : worker.lookup('Cat');
    const first = request();
    await new Promise(setImmediate);
    clock.mono += 1200;
    clock.now += 1200 - 3600000;
    const second = request();
    gate.resolve(new Response(null, { status: 429, headers: { 'Retry-After': '60' } }));
    const [a, b] = await Promise.all([first, second]);
    assert.equal(worker.calls.length, 1);
    assert.equal(a.retryAtRequest, start + 61200);
    assert.equal(b.retryAtRequest, clock.now + 60000);
    assert.equal(a.retryUntil, b.retryUntil);
    assert.equal(Object.hasOwn(data['fpp_mod_seven-tv_globalEmotes'], 'retryAtRequest'), false);
  }
});

test('Вкладка 7TV при расхождении шкал с фоном ждёт остаток паузы без цикла мгновенных повторов (#177)', async () => {
  for (const [offset, shift] of [[3600000, 0], [-3600000, 0], [3600000, -3600000], [0, 50]]) {
    for (const catalog of [true, false]) {
      const start = Date.UTC(2026, 0, 1), clock = { now: start, mono: start };
      const id = 'a'.repeat(24);
      const worker = sevenTvWorkerFixture(({ global, query }) => {
        if (worker.calls.length === 1) return new Response(null, { status: 429, headers: { 'Retry-After': '10' } });
        return global ? Response.json({ emotes: [{ name: 'Cat', id }] }) : sevenTvPage([{ defaultName: query, id }]);
      }, {}, clock);
      let messages = 0;
      const tab = sevenTvTab(worker, ['Cat'], {
        performance: { timeOrigin: start + offset, now: worker.performance.now },
        loadCatalog: catalog ? async () => {
          messages++;
          const result = await worker.globals();
          if (messages === 1) {
            // Если обе шкалы разошлись, ждём переданный фоном интервал.
            clock.now += shift || 2500;
            if (!shift) clock.mono += 2500;
          }
          return result;
        } : undefined,
      });
      await new Promise(setImmediate);
      tab.observe(true);
      await tab.drain();
      assert.equal(clock.mono - start, 10000);
      assert.equal(messages, catalog ? 2 : 0);
      assert.equal(worker.calls.length, 2);
      assert.ok(tab.rendered.some(([name]) => name === 'Cat'));
      tab.session.destroy();
    }
  }
});

test('Вкладка 7TV отличает небольшое расхождение часов от задержки доставки после долгого запроса (#177)', async () => {
  for (const offset of [1500, -1500]) {
    const start = Date.UTC(2026, 0, 1), clock = { now: start, mono: start };
    const worker = sevenTvWorkerFixture(() => {
      if (worker.calls.length > 1) return Response.json({ emotes: [{ name: 'Cat', id: 'a'.repeat(24) }] });
      clock.now += 3000;
      clock.mono += 3000;
      return new Response(null, { status: 429, headers: { 'Retry-After': '10' } });
    }, {}, clock);
    const messages = [];
    const tab = sevenTvTab(worker, ['Cat'], {
      performance: { timeOrigin: start + offset, now: worker.performance.now },
      async loadCatalog() {
        messages.push(clock.mono - start);
        const reply = await worker.globals();
        if (messages.length === 1) {
          clock.now += 2000;
          clock.mono += 2000;
        }
        return reply;
      },
    });
    await tab.drain();
    assert.deepEqual(messages, [0, 13000]);
    assert.ok(tab.rendered.some(([name]) => name === 'Cat'));
    tab.session.destroy();
  }
});

test('Вкладка 7TV получает 429 после перевода часов и повторяет запрос уже в новом worker (#177)', async () => {
  const start = Date.UTC(2026, 0, 1), data = {};
  const clock = { now: start, mono: start };
  const initial = sevenTvWorkerFixture(() => new Response(null, { status: 429, headers: {
    'Retry-After': new Date(start + 10000).toUTCString(),
  } }), data, clock);
  let restored;
  const tab = sevenTvTab(initial, ['Cat'], { async loadCatalog() {
    if (restored) return restored.globals();
    const response = await initial.globals();
    clock.now -= 3600000;
    restored = sevenTvWorkerFixture(() => Response.json({ emotes: [{ name: 'Cat', id: 'a'.repeat(24) }] }), data, clock);
    return response;
  } });
  await tab.drain();
  assert.equal(clock.mono - start, 10000);
  assert.equal(initial.calls.length, 1);
  assert.equal(restored.calls.length, 1);
  assert.ok(tab.rendered.some(([name]) => name === 'Cat'));
  tab.session.destroy();
});

test('Открытая вкладка 7TV повторяет каталог и имя без часовой задержки и лишних запросов (#177)', async () => {
  for (const catalog of [true, false]) {
    const start = Date.UTC(2026, 0, 1);
    const clock = { now: start, mono: start };
    const times = [];
    const worker = sevenTvWorkerFixture(({ global, query }) => {
      times.push(clock.mono - start);
      if (times.length === 1) return new Response(null, { status: 429, headers: { 'Retry-After': '10' } });
      const id = 'a'.repeat(24);
      return global ? Response.json({ emotes: [{ name: 'Cat', id }] }) : sevenTvPage([{ defaultName: query, id }]);
    }, {}, clock);
    const tab = sevenTvTab(worker, ['Cat'], { loadCatalog: catalog ? worker.globals : undefined });
    await new Promise(setImmediate);
    tab.observe(true);
    await new Promise(setImmediate);
    assert.ok(tab.hasTimer());
    clock.now -= 3600000;
    await tab.drain();
    assert.deepEqual(times, [0, 10000]);
    assert.ok(tab.rendered.some(([name]) => name === 'Cat'));
    tab.session.destroy();
  }
});

test('После 429 вкладка повторяет загрузку каталога 7TV до поиска по имени, в том числе со старым набором', async () => {
  const globalId = 'a'.repeat(24), fallback = 'b'.repeat(24);
  for (const stale of [false, true]) {
    const storage = stale ? { 'fpp_mod_seven-tv_globalEmotes': { timestamp: 0, emotes: { Old: fallback } } } : {};
    const worker = sevenTvWorkerFixture(({ global, query }) => {
      if (!global) return sevenTvPage([{ defaultName: query, id: fallback }]);
      if (worker.calls.length === 1) return new Response(null, { status: 429, headers: { 'Retry-After': '45' } });
      return Response.json({ emotes: [{ name: 'AYAYA', id: globalId }] });
    }, storage);
    const started = worker.clock.now;
    const tab = sevenTvTab(worker, ['AYAYA', 'Other'], { loadCatalog: worker.globals, storage });
    await new Promise(setImmediate);
    tab.observe(true);
    await new Promise(setImmediate);
    assert.deepEqual(worker.calls, [{ global: true }]);
    assert.deepEqual(tab.rendered, []);
    await tab.drain();
    assert.equal(worker.clock.now, started + 45000);
    assert.deepEqual(worker.calls.map(call => call.query ?? 'global'), ['global', 'global', 'Other']);
    assert.ok(tab.rendered.some(([name, id]) => name === 'AYAYA' && id === globalId));
    assert.ok(!tab.rendered.some(([name, id]) => name === 'AYAYA' && id === fallback));
    tab.session.destroy();
  }
});

test('Загрузка каталога 7TV и её повтор после 429 ждут открытия вкладки и отменяются при выключении', async () => {
  for (const disable of [true, false]) {
    const worker = sevenTvWorkerFixture(() => worker.calls.length === 1
      ? new Response(null, { status: 429 }) : Response.json({ emotes: [{ name: 'Cat', id: 'a'.repeat(24) }] }));
    const tab = sevenTvTab(worker, ['Cat'], { loadCatalog: worker.globals });
    tab.document.hidden = true;
    await tab.drain();
    assert.equal(worker.calls.length, 0);
    tab.document.hidden = false;
    tab.document.dispatchEvent(new Event('visibilitychange'));
    await new Promise(setImmediate);
    tab.observe(true);
    assert.ok(tab.hasTimer());
    if (disable) tab.session.destroy();
    else {
      tab.document.hidden = true;
      tab.document.dispatchEvent(new Event('visibilitychange'));
    }
    await tab.drain();
    assert.equal(worker.calls.length, 1);
    if (!disable) {
      tab.document.hidden = false;
      tab.document.dispatchEvent(new Event('visibilitychange'));
      await tab.drain();
      assert.deepEqual(worker.calls, [{ global: true }, { global: true }]);
      assert.ok(tab.rendered.some(([name]) => name === 'Cat'));
      tab.session.destroy();
    }
  }
});

test('После двух 429 глобальный набор восстанавливается без прокрутки до поиска неизвестных имён (#163)', async () => {
  const times = [], id = 'a'.repeat(24);
  const worker = sevenTvWorkerFixture(({ global }) => {
    times.push(worker.clock.now);
    if (!global) return sevenTvPage();
    if (times.length <= 2) return new Response(null, { status: 429, headers: { 'Retry-After': '1' } });
    return Response.json({ emotes: [{ name: 'Global', id }] });
  });
  const tab = sevenTvTab(worker, ['Global', 'Other'], { loadCatalog: worker.globals });
  await new Promise(setImmediate);
  tab.observe(true);
  await tab.drain();
  assert.deepEqual(worker.calls.map(call => call.query || 'global'), ['global', 'global', 'global', 'Other']);
  assert.ok(times[1] - times[0] >= 1000 && times[2] - times[1] >= 2000);
  assert.ok(tab.rendered.some(([name, value]) => name === 'Global' && value === id));
  tab.session.destroy();
});

test('7TV сбрасывает растущую паузу только при успехе запроса, начатого после 429 (#177)', async () => {
  const catalog = Promise.withResolvers(), retry = Promise.withResolvers();
  const limited = () => new Response(null, { status: 429, headers: { 'Retry-After': '1' } });
  const worker = sevenTvWorkerFixture(({ global, query }) => {
    if (global) return catalog.promise;
    if (query === 'Retry') return retry.promise;
    return query === 'Success' ? sevenTvPage() : limited();
  });
  const old = worker.globals();
  await new Promise(setImmediate);
  assert.equal((await worker.search('Busy')).retryAfterMs, 1000);
  worker.clock.now += 1000;
  const next = worker.search('Retry');
  await new Promise(setImmediate);
  // Первая пауза уже снята, но второй отказ ещё не пришёл.
  catalog.resolve(Response.json({ emotes: [{ name: 'Cat', id: 'a'.repeat(24) }] }));
  await old;
  retry.resolve(limited());
  assert.equal((await next).retryAfterMs, 2000);
  worker.clock.now += 2000;
  assert.equal((await worker.search('Success')).hasMore, false);
  assert.equal((await worker.search('Busy')).retryAfterMs, 1000);
});

test('Постоянные 429 каталога 7TV останавливают повторы, новый пост восстанавливает очередь после паузы (#163)', async () => {
  let busy = true;
  const worker = sevenTvWorkerFixture(({ global }) => busy ? new Response(null, { status: 429 })
    : global ? Response.json({ emotes: [{ name: 'AYAYA', id: 'b'.repeat(24) }] }) : sevenTvPage());
  const tab = sevenTvTab(worker, ['AYAYA'], { loadCatalog: worker.globals });
  await new Promise(setImmediate);
  tab.observe(true);
  await tab.drain();
  assert.deepEqual(worker.calls, [{ global: true }, { global: true }, { global: true }]);
  assert.equal(tab.hasTimer(), false);
  const last = worker.clock.now;
  busy = false;
  // Flarum переиспользовал уже наблюдаемый узел для следующего поста.
  tab.observe(false);
  Object.assign(tab.bodies[0], { id: '2', names: ['AYAYA', 'NewName'] });
  tab.observe(true);
  await tab.drain();
  assert.ok(worker.clock.now >= last + 60000);
  assert.deepEqual(worker.calls.slice(3).map(call => call.query || 'global'), ['global', 'NewName']);
  assert.ok(tab.rendered.some(([name]) => name === 'AYAYA'));
  tab.session.destroy();
});

test('HTTP 429 одного имени 7TV даёт один повтор, а соседнее имя не теряет свою попытку (#163)', async () => {
  const worker = sevenTvWorkerFixture(({ query }) => {
    if (query === 'Busy' || worker.calls.filter(call => call.query === query).length === 1) {
      return new Response(null, { status: 429, headers: { 'Retry-After': '2' } });
    }
    return sevenTvPage([{ defaultName: query, id: 'a'.repeat(24) }]);
  });
  const tab = sevenTvTab(worker, ['Busy', 'Next']);
  await new Promise(setImmediate);
  tab.observe(true);
  await tab.drain();
  assert.equal(worker.calls.filter(call => call.query === 'Busy').length, 2);
  assert.equal(worker.calls.filter(call => call.query === 'Next').length, 2);
  assert.ok(tab.rendered.some(([name]) => name === 'Next'));
  tab.observe(true);
  await tab.drain();
  assert.equal(worker.calls.length, 4);
  tab.session.destroy();
});

test('Пауза 7TV без запроса не расходует попытку, при отказе на второй странице повторяется вторая (#163)', async () => {
  const worker = sevenTvWorkerFixture(({ query, page }) => {
    if (query === 'Start' || (page === 2 && worker.calls.filter(call => call.page === 2).length === 1)) {
      return new Response(null, { status: 429, headers: { 'Retry-After': '3' } });
    }
    return page === 1 ? sevenTvPage([], 2) : sevenTvPage([{ defaultName: query, id: 'b'.repeat(24) }], 2);
  });
  const limit = await worker.lookup('Start');
  assert.equal(limit.rateLimited, true);
  const paused = await worker.lookup('Later');
  assert.equal(paused.retryAt, limit.retryAt);
  assert.ok(!paused.rateLimited);
  const tab = sevenTvTab(worker, ['Later']);
  await new Promise(setImmediate);
  tab.observe(true);
  await tab.drain();
  assert.deepEqual(worker.calls.slice(1).map(call => call.page), [1, 2, 2]);
  assert.ok(tab.rendered.some(([name]) => name === 'Later'));
  tab.session.destroy();
});

test('Невалидный ответ 7TV не вытесняет исправный каталог, испорченный старый кэш обновляется (#163)', async () => {
  const cache = 'fpp_mod_seven-tv_globalEmotes', good = 'a'.repeat(24);
  for (const bad of [[], [{ name: 'Global', id: 'broken' }], [{ name: 'x'.repeat(101), id: good }],
    [{ name: 'Good', id: good }, { name: 'Global', id: 'broken' }]]) {
    const data = { [cache]: { timestamp: 0, emotes: { Global: good } } };
    const worker = sevenTvWorkerFixture(() => Response.json({ emotes: bad }), data);
    const globals = await worker.globals();
    assert.equal(globals.emotes.Global, good);
    assert.equal(data[cache].timestamp, 0);
    assert.equal(await worker.lookup('Global'), good);
    assert.equal(worker.calls.length, 1);
  }
  const data = {};
  const worker = sevenTvWorkerFixture(() => Response.json({ emotes: [{ name: 'Global', id: good }] }), data);
  data[cache] = { timestamp: worker.clock.now - 100, emotes: { Global: 'broken' } };
  assert.equal((await worker.globals()).emotes.Global, good);
  assert.equal(data[cache].emotes.Global, good);
  assert.equal(worker.calls.length, 1);
});

test('Кэш 7TV после перевода часов и частично повреждённый набор не подменяют новый ответ (#163)', async () => {
  const key = 'fpp_mod_seven-tv_globalEmotes', saved = 'b'.repeat(24), fresh = 'a'.repeat(24);
  for (const kind of ['clock', 'invalid']) {
    const data = {};
    const worker = sevenTvWorkerFixture(params => params.global
      ? Response.json({ emotes: [{ name: 'Global', id: fresh }] })
      : sevenTvPage([{ defaultName: 'Global', id: fresh }]), data);
    const cached = { timestamp: worker.clock.now + (kind === 'clock' ? 3600000 : 0), emotes: { Global: saved } };
    if (kind === 'invalid') cached.emotes.Oops = 'broken';
    data[key] = cached;
    const tab = sevenTvTab(worker, ['Global'], { storage: { [key]: cached }, loadCatalog: () => worker.globals() });
    await new Promise(setImmediate);
    assert.deepEqual(tab.rendered, [['Global', fresh]], kind);
    assert.equal(data[key].emotes.Global, fresh);
    assert.equal(worker.calls.length, 1);
    tab.session.destroy();
    if (kind === 'invalid') {
      data[key] = cached;
      assert.equal(await worker.lookup('Global'), fresh);
      assert.equal(worker.calls.length, 2);
    }
  }
});

test('После второго 429 скрытие вкладки и выключение 7TV отменяют следующую попытку (#163)', async () => {
  const worker = sevenTvWorkerFixture(() => new Response(null, { status: 429, headers: { 'Retry-After': '1' } }));
  const tab = sevenTvTab(worker, ['AYAYA'], { loadCatalog: async () => {
    const response = await worker.globals();
    if (worker.calls.length === 2) {
      tab.document.hidden = true;
      tab.document.dispatchEvent(new Event('visibilitychange'));
    }
    return response;
  } });
  await new Promise(setImmediate);
  tab.observe(true);
  await tab.drain();
  assert.equal(worker.calls.length, 2);
  tab.document.hidden = false;
  tab.document.dispatchEvent(new Event('visibilitychange'));
  assert.ok(tab.hasTimer());
  tab.session.destroy();
  await tab.drain();
  assert.equal(worker.calls.length, 2);
});

test('После 503 поиск 7TV повторяется один раз без прокрутки, пропускает пустую выдачу и не мешает остальным', async () => {
  const id = 'a'.repeat(24);
  const worker = sevenTvWorkerFixture(({ query }) => {
    if (query === 'Empty' || query === 'Other') return sevenTvPage();
    if (query === 'Found' && worker.calls.filter(call => call.query === query).length === 2) {
      return sevenTvPage([{ defaultName: query, id }]);
    }
    return new Response(null, { status: 503 });
  });
  const started = worker.clock.now;
  const tab = sevenTvTab(worker, ['Found', 'Empty', 'Offline', 'Other', 'Last']);
  await new Promise(setImmediate);
  tab.observe(true);
  await tab.drain();
  assert.equal(worker.clock.now, started + 60_000);
  assert.deepEqual(worker.calls.map(call => call.query), ['Found', 'Empty', 'Offline', 'Other', 'Last', 'Found', 'Offline', 'Last']);
  assert.ok(tab.rendered.some(([name, value]) => name === 'Found' && value === id));
  tab.session.destroy();
});

test('Повтор поиска 7TV после сбоя требует видимый опубликованный код и активную вкладку', async () => {
  for (const action of ['hide', 'scroll', 'removed', 'edit', 'disable', 'route']) {
    const worker = sevenTvWorkerFixture(() => new Response(null, { status: 503 }));
    const tab = sevenTvTab(worker, ['AYAYA']);
    await new Promise(setImmediate);
    tab.observe(true);
    await new Promise(setImmediate);
    assert.ok(tab.hasTimer());
    if (action === 'hide') {
      tab.document.hidden = true;
      tab.document.dispatchEvent(new Event('visibilitychange'));
    } else if (action === 'scroll') tab.observe(false);
    else if (action === 'removed') tab.bodies[0].names = [];
    else if (action === 'edit') tab.bodies[0].editing = true;
    else if (action === 'disable') tab.session.destroy();
    else {
      tab.window.location.pathname = '/d/2';
      tab.document.dispatchEvent(new Event('fpp-qr:route-change'));
    }
    await tab.drain();
    assert.equal(worker.calls.length, 1, action);
    if (action !== 'disable') tab.session.destroy();
  }
});

test('Официальный ID 7TV приоритетнее кэша имён и раннего поиска при любом порядке ответов (#139)', async () => {
  const globalId = 'a'.repeat(24), cachedId = 'b'.repeat(24);
  const globals = { emotes: { AYAYA: globalId }, timestamp: 2 };
  const storage = { 'fpp_mod_seven-tv_knownNames': [{ name: 'AYAYA', id: cachedId }] };
  const worker = sevenTvWorkerFixture(() => sevenTvPage(), { ...storage, 'fpp_mod_seven-tv_globalEmotes': globals });
  assert.equal(await worker.lookup('AYAYA'), globalId);
  for (const slow of ['catalog', 'storage']) {
    const pending = Promise.withResolvers();
    const tab = sevenTvTab(worker, ['AYAYA'], { catalog: globals, storage, [slow]: pending.promise });
    await tab.drain();
    tab.observe(true);
    await tab.drain();
    assert.deepEqual(tab.rendered, []);
    pending.resolve(slow === 'catalog' ? globals : storage);
    await tab.drain();
    assert.deepEqual(tab.rendered, [['AYAYA', globalId]]);
    tab.session.destroy();
  }
  assert.equal(worker.calls.length, 0);
});

test('После ошибки каталога остаются локальные имена и точный поиск неизвестных смайлов (#139)', async () => {
  const worker = sevenTvWorkerFixture(() => sevenTvPage());
  const id = 'a'.repeat(24);
  const pending = Promise.withResolvers();
  const tab = sevenTvTab(worker, ['Cached', 'Unknown'], {
    catalog: pending.promise, storage: { 'fpp_mod_seven-tv_knownNames': [{ name: 'Cached', id }] }
  });
  await tab.drain();
  tab.observe(true);
  await tab.drain();
  assert.equal(worker.calls.length, 0);
  pending.reject(new Error('offline'));
  await tab.drain();
  tab.observe(true);
  await tab.drain();
  assert.deepEqual(tab.rendered[0], ['Cached', id]);
  assert.deepEqual(worker.calls.map(call => call.query), ['Unknown']);
  tab.session.destroy();
});

test('Поздний ответ после перехода не возвращает старые посты в очередь 7TV (#139)', async () => {
  for (const slow of ['catalog', 'storage']) {
    const worker = sevenTvWorkerFixture(() => sevenTvPage());
    const pending = Promise.withResolvers();
    const tab = sevenTvTab(worker, ['OldTopic'], { [slow]: pending.promise });
    await tab.drain();
    tab.window.location.pathname = '/d/2-test/7';
    tab.document.dispatchEvent(new Event('fpp-qr:route-change'));
    const next = { ...tab.bodies[0], id: '2', names: ['NewTopic'] };
    tab.bodies.push(next);
    pending.resolve({});
    await tab.drain();
    tab.document.dispatchEvent(new Event('visibilitychange'));
    tab.observe(true);
    tab.observe(true, next);
    await tab.drain();
    assert.deepEqual(worker.calls.map(call => call.query), ['NewTopic']);
    Object.assign(tab.bodies[0], { id: '3', names: ['ReusedPost'] });
    tab.document.dispatchEvent(new Event('visibilitychange'));
    tab.observe(true);
    await tab.drain();
    assert.deepEqual(worker.calls.map(call => call.query), ['NewTopic', 'ReusedPost']);
    tab.session.destroy();
  }
});

test('Автоцвет и градиент не разрывают разметку и адреса после двоеточия (#137)', () => {
  const url = 'https://forum-cdn.exbo.net/screen.png';
  for (const link of ['[img]' + url + '[/img]', '[media]' + url + '[/media]',
    '[url=' + url + ']сайт[/url]', '[url]' + url + '[/url]', '![фото](' + url + ')', '[сайт](' + url + ')', url]) {
    const text = 'Фото:' + link + ' ещё';
    for (const result of [core.applyAutoSolidColorToComposerText(text, '#ff0000'),
      core.applyAutoGradientToComposerText(text, '#ff0000', '#ffff00')]) {
      assert.ok(result.includes(link), result);
      assert.match(result, /\[color=/);
      assert.equal(result.replace(/\[\/?color(?:=#[a-f0-9]{6})?\]/gi, ''), text);
    }
  }
});

test('Коды 7TV не влияют на выбор раскладки и сохраняются при частичном выделении (#138)', () => {
  const code = ':7tv~' + 'a'.repeat(24) + '~Cat%5FJAM:';
  const text = code + ' руддщ :Texas.Time:';
  assert.equal(core.convertKeyboardLayout(text), code + ' hello :Texas.Time:');
  assert.equal(core.convertKeyboardLayout(text, 'auto', 9, text.length - 2), (code + ' hello :Texas.Time:').slice(9, -2));
  assert.equal(core.convertKeyboardLayout('ghbdtn :AYAYA: ' + code), 'привет :AYAYA: ' + code);
  assert.equal(core.convertKeyboardLayout(code, 'en-to-ru'), code);
});

test('Регистр и типографика в Студии сохраняют смайлы и пробелы перед кодами (#141)', () => {
  const codes = ':7tv~' + 'b'.repeat(24) + '~AYAYA: :PepeLaugh:';
  assert.equal(core.cycleComposerTextCase('привет ' + codes), 'ПРИВЕТ ' + codes);
  assert.equal(core.cycleComposerTextCase('ПРИВЕТ ' + codes), 'Привет ' + codes);
  assert.equal(core.cycleComposerTextCase('Привет ' + codes), 'привет ' + codes);
  assert.equal(core.cycleComposerTextCase(codes), codes);
  const mention = '@"Имя"#p45 \uE0000\uE001';
  assert.equal(core.cycleComposerTextCase(mention + ' да ' + codes), mention + ' ДА ' + codes);
  assert.equal(core.applyComposerTypography('Привет :AYAYA:'), 'Привет :AYAYA:');
  assert.equal(core.applyComposerTypography('"Привет ' + codes + '"... Да !'), '«Привет ' + codes + '»… Да!');
  assert.equal(core.applyComposerTypography('Стоп : всё...'), 'Стоп: всё…');
});

test('Частичное выделение в Студии сохраняет края кодов и меняет только обычный текст (#141)', () => {
  const left = ':7tv~' + 'b'.repeat(24) + '~AYAYA:';
  const right = ':PepeLaugh:';
  const text = left + ' привет... ' + right;
  const start = 10;
  const end = text.length - 4;
  const selected = (plain) => left.slice(start) + plain + right.slice(0, -4);
  assert.equal(core.cycleComposerTextCase(text, start, end), selected(' ПРИВЕТ... '));
  assert.equal(core.applyComposerTypography(text, start, end), selected(' привет… '));
  assert.equal(core.cycleComposerTextCase(text, start, start + 5), 'bbbbb');
  const gradient = core.buildComposerGradientBbcode(text, ['#000000', '#ffffff'], undefined, start, end);
  assert.equal(gradient, selected(' ' + core.buildComposerGradientBbcode('привет...', '#000000', '#ffffff') + ' '));

  const calls = [];
  const document = { execCommand(...args) { calls.push(args); return true; } };
  const field = {
    value: text, selectionStart: start, selectionEnd: end,
    setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; },
    focus() { document.activeElement = this; }
  };
  const ctx = { core, document };
  vm.runInNewContext(profileModule('composer-text-tools'), ctx);
  assert.equal(ctx.applyComposerRangeTransform(field, core.applyComposerTypography), true);
  assert.deepEqual(calls, [['insertText', false, selected(' привет… ')]]);
  assert.deepEqual([field.selectionStart, field.selectionEnd], [start, end - 2]);
});

test('Ручной градиент окрашивает выделение в цитатах и подписях ссылок (#148)', () => {
  const stops = ['#000000', '#ffffff'];
  const url = 'https://forum.exbo.net/';
  for (const [text, word] of [
    ['> ответ на вопрос', 'ответ'],
    ['[quote]Да[/quote]', 'Да'],
    ['[подпись](' + url + ')', 'подпись'],
    ['[url=' + url + ']моя ссылка[/url]', 'ссылка'],
    ['[quote="Автор"][quote]Да[/quote][/quote]', 'Да'],
    ['> [**текст**](' + url + ')', 'текст']
  ]) {
    const start = text.indexOf(word);
    const result = core.buildComposerGradientBbcode(text, stops, undefined, start, start + word.length);
    assert.equal(result, core.buildComposerGradientBbcode(word, stops), text);
    assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, 0, text.length), text);
    assert.equal(core.applyAutoGradientToComposerText(text, stops), text);
  }
});

test('В цитатах и ссылках градиент сохраняет разметку, адреса и части смайлов (#148)', () => {
  const url = 'https://forum.exbo.net/';
  const left = '__:Kappa:__ ';
  const right = ' _:7tv~' + 'a'.repeat(24) + '~Cat%5FJAM:_';
  const body = left + '**Да**' + right;
  const selected = (text, start, end) => core.buildComposerGradientBbcode(text, '#000000', '#ffffff', start, end);
  for (const text of ['> ' + body, '[quote]' + body + '[/quote]', '[' + body + '](' + url + ')']) {
    const start = text.indexOf(body);
    assert.equal(selected(text, start + 5, start + body.length - 7),
      left.slice(5) + '**[color=#000000]Д[/color][color=#ffffff]а[/color]**' + right.slice(0, -7));
  }
  for (const text of ['> ' + url, '[quote]' + url + '[/quote]', '[текст](' + url + ')',
    '[url=' + url + ']текст[/url]', '[url]' + url + '[/url]', '![фото](' + url + ')']) {
    const start = text.indexOf('forum');
    assert.equal(selected(text, start, start + 5), 'forum', text);
  }
  const link = '[Да](' + url + ')';
  assert.equal(selected(link, 1, link.length - 1), '[color=#000000]Д[/color][color=#ffffff]а[/color]](' + url);
});

test('Студия сохраняет ссылку после ручного градиента подписи и пропускает её при автоцвете (#151)', () => {
  const url = 'https://forum.exbo.net/';
  const stops = ['#000000', '#ffffff'];
  const original = '[Да](' + url + ')';
  const label = core.buildComposerGradientBbcode(original, stops, undefined, 1, 3);
  const link = original.replace('Да', label);
  const anchor = '<a class="fp-prev-link" href="' + url + '" target="_blank" rel="noopener noreferrer">';
  const spans = '<span style="color:#000000">Д</span><span style="color:#ffffff">а</span>';
  assert.equal(core.renderComposerMarkupPreview(link), anchor + spans + '</a>');
  assert.equal(core.renderComposerMarkupPreview('[url=' + url + ']' + label + '[/url]'), anchor + spans + '</a>');
  for (const item of [link, '[ещё **' + label + '**](' + url + 'a_b?x=1&y=2)']) {
    const text = 'А ' + item + ' Б';
    const gradient = '[color=#000000]А[/color] ' + item + ' [color=#ffffff]Б[/color]';
    assert.equal(core.applyAutoGradientToComposerText(text, stops), gradient);
    assert.equal(core.applyAutoSolidColorToComposerText(text, '#000000'),
      '[color=#000000]А[/color] ' + item + ' [color=#000000]Б[/color]');
    const start = item.indexOf('forum');
    assert.equal(core.buildComposerGradientBbcode(item, stops, undefined, start, start + 5), 'forum');
  }
  assert.equal(core.renderComposerMarkupPreview('[<script>' + label + '](' + url + ')'),
    anchor + '&lt;script&gt;' + spans + '</a>');
  assert.doesNotMatch(core.renderComposerMarkupPreview('[' + label + '](javascript:alert(1))'), /<a\b/);
});

test('Студия сохраняет многострочную подпись ссылки при просмотре и окраске (#119, #151)', () => {
  const url = 'https://forum.exbo.net/a_b?x=1&y=2';
  const stops = ['#000000', '#ffffff'];
  const anchor = '<a class="fp-prev-link" href="https://forum.exbo.net/a_b?x=1&amp;y=2" target="_blank" rel="noopener noreferrer">';
  for (const newline of ['\n', '\r\n']) {
    const label = 'А' + newline + 'Б';
    const link = '[' + label + '](' + url + ')';
    const colored = core.buildComposerGradientBbcode(link, stops, undefined, 1, 1 + label.length);
    const coloredLink = link.replace(label, colored);
    assert.equal(core.renderComposerMarkupPreview(link), anchor + 'А<br>Б</a>');
    assert.equal(core.renderComposerMarkupPreview(coloredLink),
      anchor + '<span style="color:#000000">А</span><br><span style="color:#ffffff">Б</span></a>');
    for (const item of [link, coloredLink]) {
      const text = 'Я ' + item + ' Ю';
      assert.equal(core.applyAutoGradientToComposerText(text, stops),
        '[color=#000000]Я[/color] ' + item + ' [color=#ffffff]Ю[/color]');
      assert.equal(core.applyAutoSolidColorToComposerText(text, '#000000'),
        '[color=#000000]Я[/color] ' + item + ' [color=#000000]Ю[/color]');
    }
  }
  assert.doesNotMatch(core.renderComposerMarkupPreview('[А\nБ](javascript:alert(1))'), /<a\b/);
});

test('Окраска и предпросмотр сохраняют ссылку с экранированными скобками в подписи (#157)', () => {
  const render = core.renderComposerMarkupPreview;
  const url = 'https://forum.exbo.net/';
  const anchor = '<a class="fp-prev-link" href="' + url + '" target="_blank" rel="noopener noreferrer">';
  const stops = ['#000000', '#ffffff'];
  for (const [label, expected] of [
    ['Клавиша \\[', 'Клавиша ['],
    ['Клавиша \\]', 'Клавиша ]'],
    ['А\\[Б\\]\r\n[В\\]Г]', 'А[Б]<br>[В]Г]'],
    ['[color=#000000]А[/color]\n\\[', '<span style="color:#000000">А</span><br>['],
    ['\\[b\\]текст\\[/b\\]', '[b]текст[/b]'],
    ['Слеш \\\\', 'Слеш \\']
  ]) {
    const link = '[' + label + '](' + url + ')';
    const text = 'А ' + link + ' Б';
    const gradient = '[color=#000000]А[/color] ' + link + ' [color=#ffffff]Б[/color]';
    assert.equal(core.applyAutoSolidColorToComposerText(text, stops[0]), gradient.replace('#ffffff', '#000000'));
    assert.equal(core.applyAutoGradientToComposerText(text, stops), gradient);
    assert.equal(core.buildComposerGradientBbcode(text, stops), gradient);
    assert.equal(render(link), anchor + expected + '</a>');
  }
});

test('Ручной градиент меняет только буквы, даже если выделение захватывает конец подписи и URL (#157)', () => {
  const render = core.renderComposerMarkupPreview;
  const url = 'https://forum.exbo.net/';
  const anchor = '<a class="fp-prev-link" href="' + url + '" target="_blank" rel="noopener noreferrer">';
  const stops = ['#000000', '#ffffff'];
  const link = '[Да\\[](' + url + ')';
  const part = core.buildComposerGradientBbcode(link, stops, undefined, 1, link.length);
  assert.equal(part, '[color=#000000]Д[/color][color=#ffffff]а[/color]\\[](' + url + ')');
  assert.equal(render('[' + part), anchor + '<span style="color:#000000">Д</span><span style="color:#ffffff">а</span>[</a>');
});

test('Окраска и предпросмотр не обрезают вложенные и экранированные скобки в адресах (#164)', () => {
  const stops = ['#000000', '#ffffff'];
  for (const [path, expected] of [
    ['wiki/Zone_(Game)/Map', 'wiki/Zone_(Game)/Map'],
    ['a(b(c(d)))?x=(1)&y=2', 'a(b(c(d)))?x=(1)&amp;y=2'],
    ['a\\(b\\)/file\\).png', 'a(b)/file).png'],
    ['img(1)/a_(b)~~c~~.png', 'img(1)/a_(b)~~c~~.png']
  ]) {
    const url = 'https://example.org/' + path;
    for (const image of [true, false]) {
      const link = (image ? '!' : '') + '[Карта [День]](' + url + ')';
      const sample = 'А ' + link + ' Б';
      const gradient = '[color=#000000]А[/color] ' + link + ' [color=#ffffff]Б[/color]';
      assert.equal(core.applyAutoSolidColorToComposerText(sample, stops[0]), gradient.replace('#ffffff', '#000000'));
      assert.equal(core.applyAutoGradientToComposerText(sample, stops), gradient);
      assert.equal(core.buildComposerGradientBbcode(sample, stops), gradient);
      const start = sample.indexOf(path);
      assert.equal(core.buildComposerGradientBbcode(sample, stops, undefined, start, start + path.length), path);
      const preview = core.renderComposerMarkupPreview(link);
      assert.ok(preview.includes((image ? 'src' : 'href') + '="https://example.org/' + expected + '"'), preview);
      assert.ok(preview.endsWith(image ? 'referrerpolicy="no-referrer">' : '>Карта [День]</a>'));
    }
  }
});

function studioSelectionFixture(value, start = 0, end = value.length) {
  const field = {
    value, selectionStart: start, selectionEnd: end,
    setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; },
    focus() { document.activeElement = this; }
  };
  const document = {
    execCommand(cmd, _show, inserted) {
      assert.equal(cmd, 'insertText');
      field.value = field.value.slice(0, field.selectionStart) + inserted + field.value.slice(field.selectionEnd);
      return true;
    },
    createElement() {
      return { value: '', setAttribute() {}, addEventListener(name, callback) { this[name] = callback; } };
    }
  };
  const ctx = { core, document, syncComposerHelpers() {} };
  vm.runInNewContext(profileModule('composer-text-tools') + '\n' + profileModule('composer-extra-inline-forms'), ctx);
  ctx.findActiveAnyComposer = () => ({ textarea: field });
  const buttons = [];
  const form = { append(...items) { buttons.push(...items); }, appendChild(item) { buttons.push(item); } };
  return { ctx, field, buttons, open(mode) { ctx.openComposerExtraInlineForm(form, null, mode); } };
}

test('Текст в опубликованном спойлере скрыт только до снятия класса EXBO (#180)', () => {
  const styles = bundleSource('src/styles.css');
  const rule = styles.match(/html:not\(\.fp-global-disabled\) \.Post-body span\.spoiler \*\s*\{([^}]+)\}/);
  assert.ok(rule);
  assert.match(rule[1], /\bcolor:\s*transparent\s*!important/);
  assert.match(rule[1], /-webkit-text-fill-color:\s*transparent\s*!important/);
  assert.match(rule[1], /text-shadow:\s*none\s*!important/);
  assert.doesNotMatch(styles, /details\.spoiler\s+\*\s*\{[^}]*color:\s*transparent/);
});

test('Студия не вставляет цвет в часть спойлера и скрывает выделение с градиентом целиком (#180)', () => {
  for (const source of ['>!ответ!<', '||ответ||']) {
    const { ctx, field } = studioSelectionFixture(source, 2, 7);
    const hint = {};
    assert.ok(ctx.prepareComposerColorSelection(field, hint));
    assert.deepEqual([field.selectionStart, field.selectionEnd], [0, source.length]);
    field.setSelectionRange(3, 5);
    assert.equal(ctx.prepareComposerColorSelection(field, hint), false);
    assert.match(hint.textContent, /целиком/);
    field.setSelectionRange(3, 3);
    assert.equal(ctx.prepareComposerColorSelection(field, hint), false);
    field.setSelectionRange(0, 0);
    assert.ok(ctx.prepareComposerColorSelection(field, hint));
    assert.equal(field.value, source);
  }
  const gradient = core.buildComposerGradientBbcode('секрет', ['#000000', '#ffffff']);
  const link = '[метка](https://ex.bo)';
  for (const [source, expected] of [['текст', '>!текст!<'], [link, '>! ' + link + '!<'],
    [gradient, '>! ' + gradient + '\n\n'], ['А\nБ', '>! А\n>! Б\n\n']]) {
    const fixture = studioSelectionFixture(source);
    fixture.open('spoiler');
    fixture.buttons.find(b => b.textContent === 'Скрыть текст').click();
    assert.equal(fixture.field.value, expected);
    assert.match(core.renderComposerMarkupPreview(expected), /fp-prev-spoiler/);
  }
});

test('Скрыть текст захватывает крайние цветовые теги градиента без разрыва разметки (#180)', () => {
  const first = '[color=#00f]первая[/color]';
  const second = '[color=#f00]вторая[/color]';
  const text = 'До ' + first + ' ' + second + ' после';
  const start = text.indexOf('первая'), end = text.lastIndexOf('[/color]');
  function apply(from, to) {
    const sample = studioSelectionFixture(text, from, to);
    sample.open('spoiler');
    sample.buttons.find(button => button.textContent === 'Скрыть текст').click();
    return sample;
  }
  assert.equal(apply(start, end).field.value, 'До \n\n>! ' + first + ' ' + second + '\n\n после');
  assert.equal(apply(start + 1, start + 4).field.value, text.replace('ерв', '>!ерв!<'));
  for (const [from, to] of [[start + 1, end], [start, end - 1], [start - 2, start + 1], [end + 1, end + 1]]) {
    const sample = apply(from, to);
    assert.equal(sample.field.value, text);
    assert.deepEqual([sample.field.selectionStart, sample.field.selectionEnd], [from, to]);
    assert.match(sample.buttons.find(item => item.className === 'fp-cs-grad-hint').textContent, /целиком/);
  }
});

test('Студия не вставляет спойлер внутрь адреса, сохраняя выделение и исходный текст (#180)', () => {
  const url = 'https://forum.exbo.net/d/199412';
  for (const raw of [url, 'См. ' + url + '?tag[]=один', '<' + url + '>', '[Тема](' + url + ')',
    '[Тема](' + url + ' "Подсказка")', '[url=' + url + ']Тема[/url]', '[url]' + url + '[/url]']) {
    const at = raw.indexOf('199412');
    for (const [a, b] of [[at, at + 6], [at, at], [0, at + 3], [at + 1, raw.length]]) {
      const { field, open, buttons } = studioSelectionFixture(raw, a, b);
      open('spoiler');
      buttons[1].click();
      assert.equal(field.value, raw);
      assert.deepEqual([field.selectionStart, field.selectionEnd], [a, b]);
      assert.match(buttons.at(-1).textContent, /ссылку целиком/);
    }
  }
  const link = '[Тема](' + url + ')';
  for (const [raw, from, to] of [[url, 0, url.length], ['См. ' + url + '.', 4, 4 + url.length],
    [link, 0, link.length], [link, 1, 5], ['После ' + link + ' ответ', link.length + 7, link.length + 12]]) {
    const { field, open, buttons } = studioSelectionFixture(raw, from, to);
    open('spoiler');
    buttons[1].click();
    assert.match(core.renderComposerMarkupPreview(field.value), /fp-prev-spoiler/, field.value);
    assert.ok(field.value.includes(url));
  }
});

test('Подпись-цитата не объединяется со скрытым текстом. Конечный > не скрывает остаток строки (#180)', () => {
  for (const raw of ['один\nдва', '[color=#123456]три[/color]', '<ответ>']) {
    for (const title of ['> Подсказка', 'Подсказка', '']) {
      const { field, open, buttons } = studioSelectionFixture(raw + ' хвост', 0, raw.length);
      open('spoiler');
      buttons[0].value = title;
      buttons[1].click();
      const lead = title ? title + (title.startsWith('>') ? '\n\n\n' : '\n\n') : '';
      assert.equal(field.value, lead + '>! ' + raw.replace('\n', '\n>! ') + '\n\n хвост');
      const html = core.renderComposerMarkupPreview(field.value);
      assert.doesNotMatch(html, /fp-prev-warning/);
      assert.match(html, /fp-prev-spoiler.*<\/details>.* хвост$/);
    }
  }
});

test('Ручное выделение не раскрывает строчный спойлер перед >!< (#180)', () => {
  const raw = 'Ответ: >!<секрет>!< конец';
  const start = raw.indexOf('секрет');
  const { field, ctx } = studioSelectionFixture(raw, start, start + 6);
  const hint = {};
  assert.equal(ctx.applyComposerSolidSelection(field, '#123456', hint), false);
  assert.match(hint.textContent, /целиком/);
  assert.equal(field.value, raw);
  field.setSelectionRange(start - 1, start + 7);
  assert.equal(ctx.applyComposerSolidSelection(field, '#123456', hint), true);
  assert.equal(field.value, 'Ответ: [color=#123456]>!<секрет>!<[/color] конец');
});

test('Блочный спойлер и соседняя цитата остаются разными блоками EXBO (#180)', () => {
  const secret = '[color=#00f]скрыто[/color]';
  for (const [prefix, suffix] of [['> цитата', ''], ['> цитата\nпродолжение', ''], ['', '> цитата']]) {
    const raw = prefix + secret + suffix;
    const { field, open, buttons } = studioSelectionFixture(raw, prefix.length, prefix.length + secret.length);
    open('spoiler');
    buttons.find(button => button.textContent === 'Скрыть текст').click();
    assert.equal(field.value, (prefix ? prefix + '\n\n\n' : '') + '>! ' + secret + '\n\n' + (suffix ? '\n' + suffix : ''));
    const html = core.renderComposerMarkupPreview(field.value);
    assert.match(html, /fp-prev-spoiler/);
    assert.match(html, /fp-prev-quote/);
    assert.doesNotMatch(html, /fp-prev-warning/);
  }
  for (const gap of ['\n', '\n\n']) {
    const merged = core.renderComposerMarkupPreview('> цитата' + gap + '>! открыто');
    assert.match(merged, /Текст после цитаты виден/);
    assert.doesNotMatch(merged, /fp-prev-spoiler/);
    assert.equal((core.renderComposerMarkupPreview('>! один' + gap + '>! два').match(/fp-prev-spoiler/g) || []).length, 1);
  }
  assert.equal((core.renderComposerMarkupPreview('>! один\n\n\n>! два').match(/fp-prev-spoiler/g) || []).length, 2);
  assert.match(core.renderComposerMarkupPreview('> цитата\n\n>!строчный!<'), /fp-prev-spoiler/);
});

test('Студия не вставляет маркеры спойлера в код и оставляет выделение для исправления (#180)', () => {
  for (const raw of ['    отступ Метка', '\tМетка', '`Метка`',
    '``Метка `пример` ``', '`код\nМетка`', '```js\nМетка\n```', '~~~\nМетка\n~~~',
    '[code]Метка[/code]', '[code=js]Метка[/code]', '[code="js"]Метка[/code]',
    '[code]Метка', '```js\nМетка', '~~~\nМетка', 'текст\n\n    Метка']) {
    const start = raw.indexOf('Метка');
    for (const [a, b] of [[start, start + 5], [start + 1, start + 1], [0, start + 2], [start + 2, raw.length]]) {
      const { field, buttons, open } = studioSelectionFixture(raw, a, b);
      open('spoiler');
      buttons.find(button => button.textContent === 'Скрыть текст').click();
      assert.equal(field.value, raw, raw);
      assert.deepEqual([field.selectionStart, field.selectionEnd], [a, b]);
      assert.match(buttons.at(-1).textContent, /код.*целиком/);
    }
  }
  const normal = studioSelectionFixture('`пример` и текст', 11, 16);
  normal.open('spoiler');
  normal.buttons.find(button => button.textContent === 'Скрыть текст').click();
  assert.equal(normal.field.value, '`пример` и >!текст!<');
});

test('Студия оставляет вложенные примеры и кавычки внутри блока кода (#223)', () => {
  const stops = ['#000000', '#ffffff'];
  for (const [open, body, close] of [
    ['````md', '```js\n**пример**\n```\nТАЙНА', '````'],
    ['```md', '``` текст после кавычек\nТАЙНА', '```'],
    ['~~~~~md', '~~~~js\n```\n~~~~\n~~~~~~\nТАЙНА', '~~~~~'],
    ['```js test', '````\nТАЙНА', '```'],
    ['~~~js test', 'ТАЙНА', '~~~'],
    ['```c++', 'const a = "```";\nТАЙНА', '```'],
    ['~~~c#', 'const a = "~~~";\nТАЙНА', '~~~']
  ]) {
    const block = open + '\n' + body + '\n' + close;
    const text = block + '\nПосле';
    const start = text.indexOf('ТАЙНА'), end = start + 5;
    const { ctx, field, buttons, open: show } = studioSelectionFixture(text, start, end);
    show('spoiler');
    buttons.find(button => button.textContent === 'Скрыть текст').click();
    assert.equal(field.value, text);
    assert.deepEqual([field.selectionStart, field.selectionEnd], [start, end]);
    assert.match(buttons.at(-1).textContent, /код.*целиком/);
    assert.equal(ctx.applyComposerSolidSelection(field, '#123456', {}), false);
    assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, start, end), 'ТАЙНА');
    assert.equal(core.stripComposerFormatting(text), text);
    assert.equal(core.classifyComposerCodeSelection(text, 0, block.length), 'block');
    for (const format of [s => core.applyAutoSolidColorToComposerText(s, '#123456'),
      s => core.applyAutoGradientToComposerText(s, stops)]) {
      assert.equal(format(text), block + '\n' + format('После'));
      assert.match(format('После'), /\[color=/);
      assert.equal(format(format(text)), format(text));
    }
    assert.equal(core.renderComposerMarkupPreview(block),
      '<pre class="fp-prev-code"><code>' + body.replaceAll('"', '&quot;') + '</code></pre>');
  }
});

test('Цитата и список не разрешают скрывать фрагмент незакрытого блока кода (#223)', () => {
  for (const raw of ['> ```\n> ТАЙНА', '>! ~~~~c++\n>! ТАЙНА', '- ```js\n  ТАЙНА',
    '1. ~~~\n   ТАЙНА', '````\n```\nТАЙНА']) {
    const start = raw.indexOf('ТАЙНА');
    const { field, buttons, open } = studioSelectionFixture(raw, start, raw.length);
    open('spoiler');
    buttons.find(button => button.textContent === 'Скрыть текст').click();
    assert.equal(field.value, raw);
    assert.match(buttons.at(-1).textContent, /код.*целиком/);
    assert.equal(core.applyAutoSolidColorToComposerText(raw, '#123456'), raw);
    assert.equal(core.applyAutoGradientToComposerText(raw, ['#000000', '#ffffff']), raw);
    assert.equal(core.buildComposerSolidColorBbcode(raw, '#123456', start, raw.length), 'ТАЙНА');
  }
  for (const prefix of ['> ', '  > ', '>! > ']) {
    const raw = ['```c++', 'Пример', '> внутри', '```'].map(line => prefix + line).join('\n');
    const html = core.renderComposerMarkupPreview(raw);
    assert.match(html, /fp-prev-quote/);
    assert.ok(html.includes('<code>Пример\n&gt; внутри</code>'), html);
    assert.equal(core.applyAutoSolidColorToComposerText(raw + '\nПосле', '#123456'), raw + '\n[color=#123456]После[/color]');
  }
});

test('Буквальный [code] в ссылке и после экранирования не мешает вставке спойлера (#220)', () => {
  for (const before of ['[code](https://forum.exbo.net/)', '\\[code]', 'https://forum.exbo.net/?filter[code]=1',
    '[ответ](https://forum.exbo.net/a/[code])', 'https://forum.exbo.net/[code]']) {
    const text = before + ' ТАЙНА';
    const { field, buttons, open } = studioSelectionFixture(text, before.length + 1, text.length);
    open('spoiler');
    buttons.find(button => button.textContent === 'Скрыть текст').click();
    assert.equal(field.value, before + ' >!ТАЙНА!<');
    assert.match(core.renderComposerMarkupPreview(field.value), /fp-prev-spoiler/);
    assert.equal(core.classifyComposerCodeSelection(text + ' [code]пример[/code]', before.length + 1, text.length), '');
  }
  const incomplete = '[code](https://ex.bo/\nТАЙНА\n[/code]';
  const atSecret = incomplete.indexOf('ТАЙНА');
  assert.equal(core.classifyComposerCodeSelection(incomplete, atSecret, atSecret + 5), 'partial');
  assert.equal(core.applyAutoSolidColorToComposerText(incomplete, '#123456'), incomplete);
  for (const secret of ['||ТАЙНА||', '>!ТАЙНА!<']) {
    const raw = '[code](https://ex.bo/) ' + secret + ' [code]пример[/code]';
    const from = raw.indexOf(secret);
    assert.equal(core.collectComposerInlineSpoilers(raw).get(from), from + secret.length);
    for (const output of [core.applyAutoSolidColorToComposerText(raw, '#123456'),
      core.applyAutoGradientToComposerText(raw, ['#000000', '#ffffff'])]) {
      assert.ok(output.includes(secret), output);
      assert.match(core.renderComposerMarkupPreview(output), /fp-prev-spoiler/);
    }
  }
  const escapedSlash = '\\\\[code]ТАЙНА';
  assert.equal(core.classifyComposerCodeSelection(escapedSlash, escapedSlash.indexOf('ТАЙНА'), escapedSlash.length), 'partial');
  for (const prefix of ['https://ex.bo', '[ссылка](https://ex.bo)']) {
    const raw = prefix + '[code]ТАЙНА[/code]';
    const at = raw.indexOf('ТАЙНА');
    assert.equal(core.classifyComposerCodeSelection(raw, at, at + 5), 'partial');
    assert.equal(core.applyAutoSolidColorToComposerText(raw, '#123456'), raw);
  }
});

test('Студия не добавляет цвет внутрь кода, начавшегося на другой строке цитаты (#180, #220)', () => {
  for (const raw of ['>     Пример\n    Метка', '>     Пример\n>     Метка', '>! >     Пример\n    Метка',
    '> Цитата [code]\nМетка\n[/code]', '> `один\nМетка`', '> ```js\nМетка\n```']) {
    const at = raw.indexOf('Метка');
    const { ctx, field } = studioSelectionFixture(raw, at, at + 5);
    const hint = {};
    assert.equal(ctx.applyComposerSolidSelection(field, '#123456', hint), false, raw);
    assert.equal(field.value, raw);
    assert.match(hint.textContent, /разметк/);
    assert.equal(core.buildComposerGradientBbcode(raw, ['#000000', '#ffffff'], undefined, at, at + 5), 'Метка');
    assert.equal(core.applyAutoSolidColorToComposerText(raw, '#123456'), raw);
    assert.equal(core.applyAutoGradientToComposerText(raw, ['#000000', '#ffffff']), raw);
  }
});

test('Целый блок кода скрывается снаружи, маркеры спойлера не попадают в пример (#180)', () => {
  for (const [source, expected] of [
    ['[code]пример[/code]', 'пример'],
    ['[code=js]первая\nвторая[/code]', 'первая\nвторая'],
    ['```js\nпервая\n    вторая\n```', 'первая\n    вторая'],
    ['~~~\n>! это часть кода\n~~~', '&gt;! это часть кода'],
    ['    раз\n    #### два\n    ||три||', 'раз\n#### два\n||три||'],
    ['\tодин\n\tдва', 'один\nдва']
  ]) {
    const { field, buttons, open } = studioSelectionFixture(source);
    open('spoiler');
    buttons.find(button => button.textContent === 'Скрыть текст').click();
    assert.equal(field.value, source.split('\n').map(line => '>! ' + line).join('\n') + '\n\n');
    assert.equal(core.applyAutoSolidColorToComposerText(field.value, '#123456'), field.value);
    assert.equal(core.applyAutoGradientToComposerText(field.value, ['#123456', '#789abc']), field.value);
    const html = core.renderComposerMarkupPreview(field.value);
    assert.equal((html.match(/fp-prev-spoiler/g) || []).length, 1);
    assert.ok(html.includes('<code>' + expected + '</code>'), html);
    assert.doesNotMatch(html, /fp-prev-h|fp-prev-warning/);
  }
});

test('Метка !< в коде не создаёт ложное впечатление, что весь абзац скрыт (#180)', () => {
  for (const raw of ['[color=#00f]текст[/color] `!<`', 'строка `!<`\nследующая', '[code]пример !< хвост[/code]']) {
    const { field, buttons, open } = studioSelectionFixture(raw);
    open('spoiler');
    buttons.find(button => button.textContent === 'Скрыть текст').click();
    assert.equal(field.value, raw);
    assert.match(buttons.at(-1).textContent, /!</);
  }
  const render = core.renderComposerMarkupPreview;
  for (const mode of [text => text, text => core.applyAutoSolidColorToComposerText(text, '#123456'),
    text => core.applyAutoGradientToComposerText(text, ['#000000', '#ffffff'])]) {
    const spaces = render(mode('>!     слово!<'));
    assert.match(spaces, /fp-prev-spoiler/);
    assert.doesNotMatch(spaces, /fp-prev-code|fp-prev-warning/);
    for (const raw of ['>! Текст\n>!\n>!     #### Код', '>!     одна\n    #### Код']) {
      const code = render(mode(raw));
      assert.match(code, /#### Код<\/code>/);
      assert.doesNotMatch(code, /fp-prev-h/);
    }
    const visible = render(mode('>! Пример `!<` хвост'));
    assert.match(visible, /fp-prev-warning/);
    assert.doesNotMatch(visible, /fp-prev-spoiler/);
    const hidden = render(mode('>! Пример `!<` хвост!<'));
    assert.match(hidden, /fp-prev-spoiler/);
    assert.doesNotMatch(hidden, /fp-prev-warning/);
  }
});

test('Кнопка спойлера не оставляет открытый хвост после буквального !< (#180)', () => {
  for (const text of ['первая !< вторая', '[color=#000]А!< Б[/color]', 'один\nдва !< три']) {
    const { field, buttons, open } = studioSelectionFixture(text);
    open('spoiler');
    buttons.find(button => button.textContent === 'Скрыть текст').click();
    assert.equal(field.value, text);
    assert.match(buttons.find(item => item.className === 'fp-cs-grad-hint').textContent, /!</);
  }
});

test('Студия не вставляет маркеры сразу за одиночной обратной косой чертой (#220)', () => {
  const path = 'C:\\путь\\';
  const { ctx, field } = studioSelectionFixture(path, 3, path.length);
  const hint = {};
  assert.ok(ctx.prepareComposerColorSelection(field, hint));
  assert.deepEqual([field.selectionStart, field.selectionEnd], [2, path.length - 1]);
  field.setSelectionRange(3, 3);
  assert.equal(ctx.prepareComposerColorSelection(field, hint), false);
  field.setSelectionRange(2, 3);
  assert.equal(ctx.prepareComposerColorSelection(field, hint), false);
  assert.equal(ctx.hasComposerEscapeAt('две\\\\', 5), false);
  const sample = studioSelectionFixture(path);
  sample.open('spoiler');
  sample.buttons.find(button => button.textContent === 'Скрыть текст').click();
  assert.equal(sample.field.value, '>! ' + path + '\n\n');
});

test('При ручной окраске Студия не ставит цветовой тег перед открывающей скобкой (#220)', () => {
  for (const [source, start, end, expected] of [['(А)', 0, 3, 'А)'], ['А(Б)', 0, 1, 'А('],
    ['((А))', 0, 5, 'А))'], ['||Тайна||(Б)', 2, 7, '||Тайна||(']]) {
    const { ctx, field } = studioSelectionFixture(source, start, end);
    assert.ok(ctx.prepareComposerColorSelection(field, {}));
    assert.equal(source.slice(field.selectionStart, field.selectionEnd), expected);
    assert.equal(field.value, source);
  }
  const { ctx, field } = studioSelectionFixture('А(Б)', 1, 1);
  const hint = {};
  assert.equal(ctx.prepareComposerColorSelection(field, hint), false);
  assert.match(hint.textContent, /скобк/);
});

test('К выделению окрашивает содержимое блока и сохраняет маркеры спойлера и заголовка (#180, #220)', () => {
  for (const [source, expected] of [
    ['>! Секрет', '>! [color=#112233]Секрет[/color]'],
    ['>! Первая\n>! Вторая', '>! [color=#112233]Первая[/color]\n>! [color=#112233]Вторая[/color]'],
    ['#### Глава', '#### [color=#112233]Глава[/color]'],
    ['>! #### Глава', '>! #### [color=#112233]Глава[/color]'],
    ['## Глава\n\n>! Да', '## [color=#112233]Глава[/color]\n\n>! [color=#112233]Да[/color]'],
    ['>!Секрет!<', '[color=#112233]>!Секрет!<[/color]'],
    ['||Секрет||', '[color=#112233]||Секрет||[/color]']
  ]) {
    const { ctx, field } = studioSelectionFixture(source);
    const hint = {};
    assert.ok(ctx.applyComposerSolidSelection(field, '#112233', hint));
    assert.equal(field.value, expected);
    assert.equal(hint.textContent, '');
    assert.equal(core.renderComposerMarkupPreview(field.value).replace(/<\/?span[^>]*>/g, ''), core.renderComposerMarkupPreview(source));
  }
});

test('Курсор и край выделения внутри служебного маркера не делают секрет видимым (#180)', () => {
  const source = '>! Тайна';
  for (const [start, end] of [[0, 0], [1, 1], [0, 1], [1, 2]]) {
    const { ctx, field } = studioSelectionFixture(source, start, end);
    const hint = {};
    assert.equal(ctx.applyComposerSolidSelection(field, '#123456', hint), false);
    assert.match(hint.textContent, /маркер/);
    assert.equal(field.value, source);
    assert.deepEqual([field.selectionStart, field.selectionEnd], [start, end]);
  }
  const { ctx, field } = studioSelectionFixture(source, 1, 5);
  assert.ok(ctx.applyComposerSolidSelection(field, '#123456', {}));
  assert.equal(field.value, '>! [color=#123456]Та[/color]йна');
  assert.equal(core.buildComposerSolidColorBbcode('А  Б', '#123456', 1, 3), '  ');
  assert.equal(core.buildComposerSolidColorBbcode('  ', '#123456', 0, 1), ' ');
  for (const [source, a, b] of [['>! Важно\n>! ----', 12, 13], ['Тема\n===', 6, 8],
    ['* * *', 2, 3], ['_ _ _', 4, 5], ['1) текст', 0, 2],
    ['>! [b]секрет[/b]', 3, 4], ['Текст\n#### Заголовок ###', 22, 24]]) {
    const sample = studioSelectionFixture(source, a, b);
    assert.equal(sample.ctx.applyComposerSolidSelection(sample.field, '#123456', {}), false);
    assert.equal(sample.field.value, source);
  }
  const heading = studioSelectionFixture('#### Заголовок ###', 5, 16);
  assert.ok(heading.ctx.applyComposerSolidSelection(heading.field, '#123456', {}));
  assert.equal(heading.field.value, '#### [color=#123456]Заголовок[/color] ###');
});

test('Цвет и градиент захватывают многоточие на краю выделения целиком (#180)', () => {
  for (const [a, b] of [[3, 4], [4, 5], [5, 6], [3, 5]]) {
    const sample = studioSelectionFixture('>! ...', a, b);
    assert.ok(sample.ctx.applyComposerSolidSelection(sample.field, '#123456', {}));
    assert.equal(sample.field.value, '>! [color=#123456]...[/color]');
    const { ctx, field } = studioSelectionFixture('>! ...', a, b);
    assert.ok(ctx.prepareComposerColorSelection(field, {}));
    assert.ok(ctx.applyComposerRangeTransform(field, (value, from, to) =>
      core.buildComposerGradientBbcode(value, ['#123456', '#789abc'], undefined, from, to)));
    assert.equal(field.value, '>! [color=#123456]...[/color]');
  }
  const pair = studioSelectionFixture('..', 1, 2);
  assert.ok(pair.ctx.applyComposerSolidSelection(pair.field, '#123456', {}));
  assert.equal(pair.field.value, '.[color=#123456].[/color]');
});

test('Окраска и предпросмотр сохраняют парные индексы внутри блока и заголовка (#180, #220)', () => {
  for (const [source, index, tag] of [
    ['>! H~2~O', '~2~', 'sub'], ['#### м^2^', '^2^', 'sup'],
    ['>! ~текст~', '~текст~', 'sub'], ['>! ### x^Ё2^', '^Ё2^', 'sup']
  ]) {
    const preview = core.renderComposerMarkupPreview(source);
    assert.ok(preview.includes('<' + tag + '>' + index.slice(1, -1) + '</' + tag + '>'), source);
    for (const formatted of [
      core.applyAutoSolidColorToComposerText(source, '#123456'),
      core.applyAutoGradientToComposerText(source, ['#123456', '#789abc'])
    ]) {
      assert.ok(formatted.includes(']' + index + '[/color]'), formatted);
      assert.equal(core.renderComposerMarkupPreview(formatted).replace(/<\/?span[^>]*>/g, ''), preview);
      assert.equal(core.stripComposerFormatting(formatted), source.replace(index, index.slice(1, -1)));
    }
    const start = source.indexOf(index) + 1;
    const { ctx, field } = studioSelectionFixture(source, start, start + 1);
    assert.equal(ctx.applyComposerSolidSelection(field, '#123456', {}), false);
    assert.equal(field.value, source);
    assert.equal(core.buildComposerGradientBbcode(source, ['#123456', '#789abc'], undefined, start, start + 1),
      source[start]);
  }
});

test('Парные индексы не затрагивают зачёркивание, цену, код, 7TV и адреса (#220)', () => {
  assert.equal(core.renderComposerMarkupPreview('~~Цена ~500~~'), '<del>Цена ~500</del>');
  assert.equal(core.stripComposerFormatting('~~Цена ~500~~'), 'Цена ~500');
  assert.equal(core.stripComposerFormatting('~~слово~~', 1, 8), '~слово~');
  for (const literal of ['`~код~`', '[code]^2^[/code]', ':7tv~ABCDEFGHIJKLMNOPQRSTUVWXYZ~Hi:',
    'https://ex.bo/~abc~', '[сайт](https://ex.bo/~abc~)']) {
    assert.doesNotMatch(core.renderComposerMarkupPreview(literal), /<su[bp]>/);
    assert.equal(core.stripComposerFormatting(literal), literal);
    assert.equal(core.applyAutoGradientToComposerText(literal, ['#000000', '#ffffff']), literal);
  }
});

test('Обе панели используют один предпросмотр после паузы и не смешивают черновики (#221)', () => {
  let renders = 0, pending, delay;
  const ctx = {
    core: { ...core, renderComposerMarkupPreview(text) { renders++; return core.renderComposerMarkupPreview(text); } },
    isForumPlusActive: () => true, settings: { ui: { composerPreviewEnabled: true } },
    markFeatureSeen() {}, ResizeObserver: class {},
    window: {
      __FORUM_PLUS_COMPOSER_HOOKED: true, addEventListener() {},
      setTimeout(fn, ms) { pending = fn; delay = ms; return 1; },
      clearTimeout() { pending = null; }
    }
  };
  for (const file of ['composer-auto-color-and-gradient', 'composer-studio-panel', 'composer-toolbar-and-sync']) {
    vm.runInNewContext(profileModule(file), ctx);
  }
  const makePanel = () => {
    const scroll = { scrollTop: 0, scrollLeft: 0 }, stats = {}, title = { classList: { toggle() {} } };
    const body = {
      set innerHTML(html) { this.html = html; scroll.scrollTop = scroll.scrollLeft = 0; }
    };
    const nodes = {
      '[data-fp-composer-stats]': stats, '[data-fp-composer-tags]': { replaceChildren() {} },
      '[data-fp-composer-title]': title, '[data-fp-composer-preview]': body,
      '#forumplus-composer-studio-content, .fp-topic-preview-body-wrap': scroll
    };
    return { body, stats, scroll, classList: { contains: () => false }, querySelector: selector => nodes[selector] };
  };
  const side = makePanel(), above = makePanel();
  const draft = '**Начало**\n' + 'Текст.\n'.repeat(1800);
  const active = { composer: {}, textarea: { value: draft } };
  ctx.findActiveAnyComposer = () => active;
  ctx.syncComposerPanels = () => [side, above].forEach(panel => ctx.updateComposerPreview(panel, active));
  ctx.composerAutoGradState = { enabled: true, mode: 'solid', solidColor: '#112233' };
  ctx.syncComposerPanels();
  assert.equal(renders, 1);
  assert.equal(side.body.html, above.body.html);
  assert.equal(side.body.html, core.renderComposerMarkupPreview(core.applyAutoSolidColorToComposerText(draft, '#112233')));
  assert.ok(side.stats.textContent.startsWith(draft.length + ' симв.'));
  assert.equal(active.textarea.value, draft);
  side.scroll.scrollTop = 850;
  above.scroll.scrollTop = 420;
  for (const suffix of ['А', 'АБ', 'АБВ']) {
    active.textarea.value = draft + suffix;
    ctx.scheduleComposerInputSync(active.textarea, false);
    ctx.syncComposerPanels();
  }
  assert.equal(delay, 280);
  assert.equal(renders, 1);
  pending();
  assert.equal(renders, 2);
  assert.ok(side.body.html.endsWith('АБВ</span>'));
  assert.deepEqual([side.scroll.scrollTop, above.scroll.scrollTop], [850, 420]);
  ctx.composerAutoGradState = { enabled: true, mode: 'gradient', colors: ['#ffaa00', '#0099ff'] };
  ctx.syncComposerPanels();
  assert.equal(renders, 3);
  assert.match(above.body.html, /color:#0099ff/);
  side.classList.contains = above.classList.contains = () => true;
  active.textarea.value = draft + 'Ещё';
  ctx.syncComposerPanels();
  assert.equal(renders, 3);
  assert.ok(side.stats.textContent.startsWith((draft.length + 3) + ' симв.'));
  side.classList.contains = () => false;
  ctx.syncComposerPanels();
  assert.equal(renders, 4);
  assert.ok(side.body.html.endsWith('Ещё</span>'));
  ctx.scheduleComposerInputSync(active.textarea, false);
  active.textarea = { value: 'Новый' };
  ctx.syncComposerPanels();
  pending();
  assert.equal(renders, 5);
  assert.equal(side.scroll.scrollTop, 0);
  assert.equal(side.body.html.replace(/<[^>]+>/g, ''), 'Новый');
  // Копирование элемента не переносит слушатели, даже если его dataset совпадает.
  const field = dataset => ({
    value: 'Смена', dataset, events: [],
    addEventListener(name, fn) { this.events.push([name, fn]); }
  });
  const original = field({});
  ctx.bindComposerFieldSync(original, true);
  active.textarea = field({ ...original.dataset });
  ctx.bindComposerFieldSync(active.textarea, true);
  ctx.bindComposerFieldSync(active.textarea, true);
  assert.deepEqual(active.textarea.events.map(([name]) => name), ['input', 'change', 'paste']);
  active.textarea.value = '**Обновлён**';
  active.textarea.events.find(([name]) => name === 'input')[1]();
  pending();
  assert.equal(side.body.html.replace(/<[^>]+>/g, ''), 'Обновлён');
});

test('Кнопки заголовков вставляют H1–H6, код и семь решёток остаются текстом (#220)', () => {
  for (let level = 1; level <= 6; level++) {
    const { field, buttons, open } = studioSelectionFixture('ДоТема', 2, 6);
    open('heading');
    assert.equal(buttons.length, 6);
    buttons.find(btn => btn.textContent.startsWith('H' + level + ' ')).click();
    assert.equal(field.value, 'До\n' + '#'.repeat(level) + ' Тема');
    assert.equal(field.value.slice(field.selectionStart, field.selectionEnd), 'Тема');
    const raw = field.value + '\n**после**';
    const heading = '<div class="fp-prev-h fp-prev-h' + level + '">';
    for (const value of [raw, core.applyAutoSolidColorToComposerText(raw, '#123456'),
      core.applyAutoGradientToComposerText(raw, ['#112233', '#445566'])]) {
      const html = core.renderComposerMarkupPreview(value);
      assert.equal(html.split(heading).length, 2);
      assert.equal(html.replace(/<[^>]+>/g, ''), 'ДоТемапосле');
      assert.match(html, /<\/div><strong>/);
    }
  }
  for (const text of ['####### Нет', '####Слитно', 'до #### слово', '`#### Код`',
    '~~~\n##### Код\n~~~', '[code]\n###### Пример\n[/code]']) {
    assert.doesNotMatch(core.renderComposerMarkupPreview(text), /fp-prev-h\d/);
  }
});

test('Окраска различает ссылку и картинку сразу после открытия спойлера', () => {
  const stops = ['#000000', '#ffffff'];
  const link = '[сайт](https://site.ru)';
  const image = '![сайт](https://site.ru/map.png)';
  for (const body of [link, image, '[Карта [b]зоны[/b]](https://site.ru/a_(b) "Карта)")',
    '[' + image + '](https://site.ru)', link + image, 'https://site.ru' + image]) {
    const spoiler = '>!' + body + '!<';
    const sample = 'А' + spoiler + 'Б';
    const expected = '[color=#000000]А[/color]' + spoiler + '[color=#ffffff]Б[/color]';
    assert.equal(core.applyAutoSolidColorToComposerText(sample, stops[0]), expected.replace('#ffffff', '#000000'));
    assert.equal(core.applyAutoGradientToComposerText(sample, stops), expected);
    assert.equal(core.buildComposerGradientBbcode(sample, stops), expected);
    const start = sample.indexOf('site.ru');
    assert.equal(core.buildComposerGradientBbcode(sample, stops, undefined, start, start + 7), 'site.ru');
  }
  const selectLabel = body => {
    const text = '>!' + body + '!<';
    const start = text.indexOf('сайт');
    return core.buildComposerGradientBbcode(text, stops, undefined, start, start + 4);
  };
  // Даже у обычной ссылки внутренний цвет раскрывает подпись до клика (#180).
  assert.equal(selectLabel(link), 'сайт');
  assert.equal(selectLabel(image), 'сайт');
  const ambiguous = core.renderComposerMarkupPreview('>!' + link + '!<');
  assert.match(ambiguous, /Ссылка не скрыта/);
  assert.doesNotMatch(ambiguous, /<img|fp-prev-spoiler/);
  assert.match(core.renderComposerMarkupPreview('>! ' + link + '!<'), /<div> <a [^>]+>сайт<\/a><\/div>/);
  assert.match(core.renderComposerMarkupPreview('>!' + image + '!<'), /<div><img [^>]+><\/div>/);
});

test('Окраска сохраняет границы спойлера после обычного URL и знаки внутри адреса', () => {
  const stops = ['#000000', '#ffffff'];
  for (const spoiler of ['>!https://site.ru!<', '>!https://site.ru/a!b_(c)?x=1&y=2!!<',
    '>!https://site.ru...!<', '||https://site.ru||']) {
    const text = 'А' + spoiler + 'Б';
    const expected = '[color=#000000]А[/color]' + spoiler + '[color=#ffffff]Б[/color]';
    assert.equal(core.applyAutoGradientToComposerText(text, stops), expected);
    assert.equal(core.applyAutoSolidColorToComposerText(text, stops[0]), expected.replace('#ffffff', '#000000'));
    assert.equal(core.buildComposerGradientBbcode(text, stops), expected);
  }
});

test('Окраска отличает конец автоссылки перед картинкой от открытия спойлера', () => {
  const stops = ['#000000', '#ffffff'];
  const pair = '<https://a.ru>![фото](https://b.ru/x.jpg)';
  for (const body of [pair, '>!' + pair + '!<', '||' + pair + '||', '[url=https://c.ru]' + pair + '[/url]']) {
    const text = 'А' + body + 'Б';
    const expected = '[color=#000000]А[/color]' + body + '[color=#ffffff]Б[/color]';
    assert.equal(core.applyAutoSolidColorToComposerText(text, stops[0]), expected.replace('#ffffff', '#000000'));
    assert.equal(core.applyAutoGradientToComposerText(text, stops), expected);
    assert.equal(core.buildComposerGradientBbcode(text, stops), expected);
    const start = text.indexOf('фото');
    assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, start, start + 4), 'фото');
  }
  const link = '>![url=https://a.ru](текст)[/url]!<';
  const start = link.indexOf('текст');
  assert.equal(core.buildComposerGradientBbcode(link, stops, undefined, start, start + 5), 'текст');
});

test('Разделитель завершает обычный URL только внутри соответствующего спойлера на той же строке', () => {
  const stops = ['#000000', '#ffffff'];
  const query = 'https://site.ru/?query=A||B&foo=true';
  const adjacent = 'https://site.ru!<https://site2.ru>';
  for (const body of [query, adjacent, '>!' + query + '!<', '||' + adjacent + '||',
    '||https://site.ru||' + query, '||\n' + query, '>!\n' + adjacent,
    query + '![фото](https://site.ru/pic.jpg)']) {
    assert.equal(core.applyAutoSolidColorToComposerText(body, stops[0]), body);
    assert.equal(core.applyAutoGradientToComposerText(body, stops), body);
    assert.equal(core.buildComposerGradientBbcode(body, stops), body);
    const word = body.includes('foo') ? 'foo' : 'site2';
    const start = body.indexOf(word);
    assert.equal(core.buildComposerGradientBbcode(body, stops, undefined, start, start + word.length), word);
  }
});

test('Парный спойлер сразу после URL окрашивается целиком и не разрывает следующий запрос', () => {
  const stops = ['#000000', '#ffffff'];
  const url = 'https://site.ru';
  const query = 'https://site.ru/?query=A||B&foo=true';
  for (const body of ['секрет', 'секрет в тексте']) {
    const text = url + '||' + body + '||Б ' + query;
    const solid = url + '[color=#000000]||' + body + '||[/color][color=#000000]Б[/color] ' + query;
    assert.equal(core.applyAutoSolidColorToComposerText(text, stops[0]), solid);
    const gradient = url + core.buildComposerGradientBbcode('||' + body + '||Б', stops) + ' ' + query;
    assert.equal(core.applyAutoGradientToComposerText(text, stops), gradient);
    assert.equal(core.buildComposerGradientBbcode(text, stops), gradient);
    const start = text.indexOf('секрет');
    assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, start, start + body.length), body);
  }
  for (const text of [query + '||C', url + '/a||b\n' + url + '/c||d']) {
    assert.equal(core.applyAutoSolidColorToComposerText(text, stops[0]), text);
    assert.equal(core.applyAutoGradientToComposerText(text, stops), text);
  }
});

test('Градиент внутри вложенной подписи не разрывает ссылку при отправке (#164)', () => {
  const stops = ['#000000', '#ffffff'];
  const url = 'https://example.org/path_(one)/Map';
  for (const label of ['Путь [Да]', 'Путь [Раз [Да]]', 'Текст \\[ [Да] :Kappa:\nдальше']) {
    const link = '[' + label + '](' + url + ')';
    const i = link.indexOf('Да');
    const selection = core.buildComposerGradientBbcode(link, stops, undefined, i, i + 2);
    assert.equal(selection, core.buildComposerGradientBbcode('Да', stops));
    const colored = link.replace('Да', selection);
    assert.equal(core.applyAutoSolidColorToComposerText(colored, '#abcdef'), colored);
    assert.equal(core.applyAutoGradientToComposerText(colored, stops), colored);
    const preview = core.renderComposerMarkupPreview(colored);
    assert.ok(preview.startsWith('<a class="fp-prev-link" href="' + url + '"'), preview);
    assert.ok(preview.includes('[<span style="color:#000000">Д</span><span style="color:#ffffff">а</span>]'));
    assert.ok(preview.endsWith('</a>'));
  }
});

test('Соседние Markdown-ссылки, код и обычный текст сохраняют свои границы (#164)', () => {
  const a = '[A](https://example.org/a_(x))', b = '[Б](https://example.org/(b))';
  const value = a + b + ' конец';
  assert.equal(core.applyAutoSolidColorToComposerText(value, '#abcdef'), a + b + ' [color=#abcdef]конец[/color]');
  assert.equal(core.renderComposerMarkupPreview(value).match(/<a class=/g).length, 2);
  const escaped = '[\\[color=red\\]слово\\[/color\\]](https://example.org/a_(x))';
  assert.ok(core.renderComposerMarkupPreview(escaped).endsWith('>[color=red]слово[/color]</a>'));
  const standalone = '[Карта](https://example.org/wiki/Zone_(Game)/Map)';
  assert.equal(core.applyAutoSolidColorToComposerText(standalone, '#abcdef'), standalone);
  assert.match(core.renderComposerMarkupPreview(standalone), /href="https:\/\/example\.org\/wiki\/Zone_\(Game\)\/Map"/);
  assert.equal(core.renderComposerMarkupPreview('[[А](https://example.org/a)'), '[<a class="fp-prev-link" href="https://example.org/a" target="_blank" rel="noopener noreferrer">А</a>');
  assert.doesNotMatch(core.renderComposerMarkupPreview('[Текст](javascript:alert(1))'), /<a\b/);
  assert.doesNotMatch(core.renderComposerMarkupPreview('![Текст](file:///a_(b).png)'), /<img\b/);
  assert.doesNotMatch(core.renderComposerMarkupPreview('[Текст](https://example.org/a_(b)'), /<a\b/);
  assert.equal(core.renderComposerMarkupPreview('\x60' + a + '\x60'), '<code class="fp-prev-inline-code">' + a + '</code>');
});

test('Скобки в коде и заголовке Markdown-ссылки не обрывают её при обработке и предпросмотре (#164)', () => {
  const stops = ['#000000', '#ffffff'];
  const url = 'https://site.ru/wiki_(zone)/map?a=1&b=2';
  for (const [label, title] of [
    ['Кнопка \x60]\x60 внутри', ''],
    ['Открыть \x60[\x60', ' "Отсюда (карта)"'],
    ['Карта [Да]', ' "Указатель ) здесь"'],
    ['Да', " 'Подсказка (здесь'"]
  ]) {
    for (const prefix of ['', '!']) {
      const link = prefix + '[' + label + '](' + url + title + ')';
      const text = 'А ' + link + ' Б';
      const expected = '[color=#000000]А[/color] ' + link + ' [color=#ffffff]Б[/color]';
      assert.equal(core.applyAutoGradientToComposerText(text, stops), expected, link);
      assert.equal(core.applyAutoSolidColorToComposerText(text, stops[0]), expected.replace('#ffffff', '#000000'));
      const start = link.indexOf('wiki');
      assert.equal(core.buildComposerGradientBbcode(link, stops, undefined, start, link.length), link.slice(start));
      const preview = core.renderComposerMarkupPreview(link);
      assert.ok(preview.includes((prefix ? 'src' : 'href') + '="' + url.replace('&', '&amp;') + '"'), preview);
      if (title) assert.ok(preview.includes('title="' + title.trim().slice(1, -1) + '"'), preview);
      assert.ok(preview.endsWith(prefix ? 'referrerpolicy="no-referrer">' : '</a>'), preview);
    }
  }
  const link = '[x](https://site.ru/a "Карта)") [y](https://site.ru/b)';
  assert.equal(core.renderComposerMarkupPreview(link).match(/<a class=/g).length, 2);
});

test('Выделение внутри [OK] в подписи работает и сохраняет настоящие теги BBCode (#164)', () => {
  const text = '[Путь [OK], [b]да[/b], [color=red]нет[/color], \x60]\x60](https://site.ru/one)';
  const grad = (value, word) => core.buildComposerGradientBbcode(value, '#000000', '#ffffff', value.indexOf(word), value.indexOf(word) + word.length);
  assert.equal(grad(text, 'OK'), '[color=#000000]O[/color][color=#ffffff]K[/color]');
  assert.equal(grad(text, 'да'), '[color=#000000]д[/color][color=#ffffff]а[/color]');
  for (const word of ['[b]', '[/b]', '[color=red]', '[/color]', '\x60]\x60', 'site.ru']) assert.equal(grad(text, word), word);
  assert.equal(grad('[custom]текст[/custom]', 'custom'), 'custom');
});

test('Предпросмотр не форматирует URL как Markdown, ссылка может находиться внутри курсива или жирного текста (#164, #119)', () => {
  const url = 'https://site.ru/u~~page~~/__dir__/a_(b)?a=1&b=2';
  const safe = url.replace('&', '&amp;');
  const src = 'https://site.ru/pic.png';
  for (const token of ['[url=' + url + ']Подпись[/url]', '[url]' + url + '[/url]',
    '[Подпись](' + url + ')', '[![Карта](' + src + ')](' + url + ')']) {
    const html = core.renderComposerMarkupPreview('___Текст ' + token + '___');
    assert.ok(html.startsWith('<em><strong>Текст <a class="fp-prev-link" href="' + safe + '"'), html);
    assert.ok(html.endsWith('</a></strong></em>'), html);
    assert.doesNotMatch(html, /<del>|FPINLINE/);
    if (token.startsWith('[url]')) assert.ok(html.includes('>' + safe + '</a>'), html);
    if (token.includes('![')) assert.ok(html.includes('src="' + src + '"'), html);
  }
  const link = core.renderComposerMarkupPreview('[__сайт__](https://site.ru/)');
  assert.match(link, /<strong>сайт<\/strong><\/a>$/);
});

test('Кавычки в полях вложения и фрагменты кода не искажают атрибуты картинок (#119)', () => {
  const render = core.renderComposerMarkupPreview;
  const url = 'https://site.ru/a_(b).png?x=3&y=4';
  for (const quote of ['"', "'", '']) {
    const result = render('__Фото [upl-image-preview url=' + quote + url + quote + ' alt=' + quote + 'Фото дня' + quote + ']__');
    assert.equal(result, '<strong>Фото <img class="fp-prev-img" src="https://site.ru/a_(b).png?x=3&amp;y=4" alt="Фото дня" referrerpolicy="no-referrer"></strong>');
  }
  const img = render('![\x60Фото\x60 и \x60"А"\x60](https://site.ru/a.png)');
  assert.equal(img, '<img class="fp-prev-img" src="https://site.ru/a.png" alt="Фото и &quot;А&quot;" referrerpolicy="no-referrer">');
  assert.equal(render('@@FPCODE0@@ \x60текст\x60'), '@@FPCODE0@@ <code class="fp-prev-inline-code">текст</code>');
  assert.equal(render('\x60@@FPCODE1@@\x60 \x60x\x60'), '<code class="fp-prev-inline-code">@@FPCODE1@@</code> <code class="fp-prev-inline-code">x</code>');
});

test('Ручной градиент действует внутри цвета, автоматическое оформление оставляет весь блок как есть (#119)', () => {
  const stops = ['#000000', '#ffffff'];
  const sample = '[color=#00ff00]Ещё Да :Kappa: [А](https://example.org/(a)) здесь[/color]';
  const apply = word => core.buildComposerGradientBbcode(sample, stops, undefined, sample.indexOf(word), sample.indexOf(word) + word.length);
  const inner = apply('Да');
  assert.equal(inner, '[color=#000000]Д[/color][color=#ffffff]а[/color]');
  for (const part of ['#00ff00', 'app', 'example', '(a)', '/color']) assert.equal(apply(part), part);
  const nested = sample.replace('Да', inner);
  for (const text of [sample, nested]) {
    assert.equal(core.applyAutoGradientToComposerText(text, stops), text);
    assert.equal(core.applyAutoSolidColorToComposerText(text, stops[0]), text);
    assert.equal(core.buildComposerGradientBbcode(text, stops), text);
  }
  const preview = core.renderComposerMarkupPreview(nested);
  assert.ok(preview.startsWith('<span style="color:#00ff00">Ещё <span style="color:#000000">Д</span><span style="color:#ffffff">а</span> :Kappa: '), preview);
  assert.ok(preview.endsWith(' здесь</span>'));
  assert.equal(core.renderComposerMarkupPreview('[color=red]Нет конца'), '[color=red]Нет конца');
});

test('Курсив и жирный текст в предпросмотре могут включать фото Markdown, BBCode и вложения форума (#119)', () => {
  const url = 'https://site.ru/a_(b)~~c~~.png';
  for (const image of ['![Фото](' + url + ')', '[img]' + url + '[/img]', '[upl-image-preview url=' + url + ' alt={TEXT?}]']) {
    for (const [marks, open, close] of [['_', '<em>', '</em>'], ['__', '<strong>', '</strong>'], ['___', '<em><strong>', '</strong></em>']]) {
      const preview = core.renderComposerMarkupPreview(marks + 'Текст ' + image + marks);
      assert.ok(preview.startsWith(open + 'Текст <img class="fp-prev-img" src="' + url + '"'), preview);
      assert.ok(preview.endsWith('referrerpolicy="no-referrer">' + close), preview);
    }
  }
  assert.equal(core.renderComposerMarkupPreview('&#FPINLINE0;'), '&amp;#FPINLINE0;');
  assert.match(core.renderComposerMarkupPreview('__Текст ![Фото](https://site.ru/a.png)__'), /^<strong>Текст <img .*><\/strong>$/);
});

test('Предпросмотр совмещает выделение с нижним и верхним индексом (#119)', () => {
  const render = core.renderComposerMarkupPreview;
  assert.equal(render('__H~(2)O__ и __м^(2)__'), '<strong>H<sub>2</sub>O</strong> и <strong>м<sup>2</sup></strong>');
  assert.equal(render('___м^(2)___ H~(__2__)O'), '<em><strong>м<sup>2</sup></strong></em> H<sub><strong>2</strong></sub>O');
  assert.equal(render('[sub]A~(B)[/sub]'), '<sub>A<sub>B</sub></sub>');
});

test('Предпросмотр отделяет знаки Markdown от коротких имён и кодов каталога 7TV (#119)', () => {
  const render = core.renderComposerMarkupPreview;
  assert.equal(render('_:cat_:_ и __:cat__:__'), '<em>:cat_:</em> и <strong>:cat__:</strong>');
  for (const code of [':7tv~' + 'a'.repeat(24) + '~AYAYA:', ':7tv~01FEJ586700007WK8WM6W04KQN~Cat%5FJAM:']) {
    assert.equal(render('~~текст ' + code + '~~'), '<del>текст ' + code + '</del>');
    assert.equal(render('__~~' + code + '~~__'), '<strong><del>' + code + '</del></strong>');
  }
  assert.equal(render('&#95; &#126; &#91; &#92; &#93;'), '&amp;#95; &amp;#126; &amp;#91; &amp;#92; &amp;#93;');
});

test('Предпросмотр сохраняет подчёркивания в упоминаниях и именах авторов цитат (#119)', () => {
  const render = core.renderComposerMarkupPreview;
  for (const mention of ['@"_Player_"#p123', '@"_Player_"', '@_Player_', '@&_Player_#g1',
    '@&"_Player_"#g1', '#"_Player_"#3', '#&_Player_#u2', '#_Player_#4', '#&"__Игрок__"#g1']) {
    const escaped = mention.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
    assert.equal(render(mention + ' _курсив_'), '<span class="fp-prev-mention">' + escaped + '</span> <em>курсив</em>');
  }
  assert.equal(render('[quote="_Player_"]Ответ[/quote]'),
    '<blockquote class="fp-prev-quote"><div class="fp-prev-quote-author">_Player_</div>Ответ</blockquote>');
  assert.equal(render('[quote=__Игрок__]_:cat_JAM:_ и __текст__[/quote]'),
    '<blockquote class="fp-prev-quote"><div class="fp-prev-quote-author">__Игрок__</div><em>:cat_JAM:</em> и <strong>текст</strong></blockquote>');
  assert.equal(render('_@Player_ _@"_Player_"#p123_ &#95;'),
    '<em><span class="fp-prev-mention">@Player</span></em> <em><span class="fp-prev-mention">@&quot;_Player_&quot;#p123</span></em> &amp;#95;');
  assert.match(render('[upl-image-preview url=https://forum.exbo.net/@_Player_#p123 alt={TEXT?}]'),
    /src="https:\/\/forum\.exbo\.net\/@_Player_#p123"/);
});

test('Предпросмотр Студии отделяет подчёркивания Markdown от имён 7TV (#119)', () => {
  const render = core.renderComposerMarkupPreview;
  assert.equal(render('_:Kappa:_ __:cat_JAM:__ (___:Texas.Time:___)'),
    '<em>:Kappa:</em> <strong>:cat_JAM:</strong> (<em><strong>:Texas.Time:</strong></em>)');
  assert.equal(render('__привет :cat_JAM:__ и _:cat_JAM:_!'),
    '<strong>привет :cat_JAM:</strong> и <em>:cat_JAM:</em>!');
  assert.equal(render('_:Kappa:_host _:cat_JAM:_'), '_:Kappa:_host <em>:cat_JAM:</em>');
  for (const plain of ['snake_case', 'имя__:Kappa:__2', 'a_b_c', 'host_:Kappa:_', '_:Kappa:_host',
    ':_cat_JAM_:', '\\_:Kappa:\\_', 'https://forum.exbo.net/__example__/a_b']) {
    assert.equal(render(plain), plain);
  }
  assert.equal(render('`_:Kappa:_`'), '<code class="fp-prev-inline-code">_:Kappa:_</code>');
  assert.equal(render('[__сайт__](https://forum.exbo.net/__example__/_a_b_)'),
    '<a class="fp-prev-link" href="https://forum.exbo.net/__example__/_a_b_" target="_blank" rel="noopener noreferrer"><strong>сайт</strong></a>');
});

test('Двоеточие перед скобкой не отнимает начало смайла у цвета, градиента и Alt+R (#141)', () => {
  for (const code of [':AYAYA:', ':Texas.Time:', ':7tv~' + 'b'.repeat(24) + '~AYAYA:']) {
    const text = 'Ответ:(' + code + ')';
    for (const result of [core.applyAutoSolidColorToComposerText(text, '#ff0000'),
      core.applyAutoGradientToComposerText(text, '#ff0000', '#ffff00'),
      core.buildComposerGradientBbcode(text, '#ff0000', '#ffff00')]) {
      assert.ok(result.includes('[/color]' + code + '[color='), result);
      assert.equal(result.replace(/\[\/?color(?:=#[a-f0-9]{6})?\]/gi, ''), text);
    }
    assert.equal(core.convertKeyboardLayout('ghbdtn:(' + code + ')'), 'приветЖ(' + code + ')');
    assert.equal(core.convertKeyboardLayout('руддщ:(' + code + ')'), 'hello:(' + code + ')');
  }
});

test('Градиент, цвет, раскладка и регистр сохраняют смайлы внутри Markdown (#146)', () => {
  const codes = '__:AYAYA:__ _:Kappa:_ __:smile:__ _:cat_JAM:_ __:Texas.Time:__ ___:wave:___ __:7tv~' + 'a'.repeat(24) + '~Cat%5FJAM:__';
  const text = 'А ' + codes + ' Б';
  const gradient = '[color=#000000]А[/color] ' + codes + ' [color=#ffffff]Б[/color]';
  assert.equal(core.applyAutoGradientToComposerText(text, '#000000', '#ffffff'), gradient);
  assert.equal(core.buildComposerGradientBbcode(text, '#000000', '#ffffff'), gradient);
  assert.equal(core.applyAutoSolidColorToComposerText(text, '#000000'), gradient.replace('#ffffff', '#000000'));
  assert.equal(core.convertKeyboardLayout('руддщ ' + codes), 'hello ' + codes);
  assert.equal(core.convertKeyboardLayout(codes + ' ghbdtn'), codes + ' привет');
  assert.equal(core.cycleComposerTextCase('да ' + codes), 'ДА ' + codes);
  assert.equal(core.cycleComposerTextCase('__:Kappa: да :smile:__'), '__:Kappa: ДА :smile:__');
  assert.equal(core.stripComposerFormatting('__:cat_JAM:__'), ':cat_JAM:');
});

test('Выделение внутри смайлов в Markdown сохраняет их части по краям (#146)', () => {
  const text = '__:Kappa:__ ghbdtn _:smile:_';
  const start = 4;
  const end = text.length - 3;
  const selected = (word) => ('__:Kappa:__ ' + word + ' _:smile:_').slice(start, -3);
  assert.equal(core.convertKeyboardLayout(text, 'auto', start, end), selected('привет'));
  assert.equal(core.cycleComposerTextCase(text, start, end), selected('GHBDTN'));
  assert.equal(core.buildComposerGradientBbcode(text, '#000000', '#ffffff', start, end),
    selected(core.buildComposerGradientBbcode('ghbdtn', '#000000', '#ffffff')));
});

test('Подчёркивания в словах не создают смайлы и не разрывают ссылки (#146)', () => {
  for (const word of ['host_:Demo42:', ':Demo42:_host', 'имя__:Demo42:', ':Demo42:__2', 'a:Demo42:b']) {
    assert.equal(core.cycleComposerTextCase(word), word.toUpperCase());
    assert.ok(!core.applyAutoGradientToComposerText(word, '#000000', '#ffffff').includes(':Demo42:'), word);
  }
  assert.equal(core.applyAutoSolidColorToComposerText('snake_case', '#000000'), '[color=#000000]snake_case[/color]');
  const url = 'https://forum.exbo.net/a_b/:Demo42:_host';
  for (const link of [url, '[сайт](' + url + ')', '[url=' + url + ']сайт[/url]']) {
    const text = '_:' + link + ' рядом';
    assert.ok(core.buildComposerGradientBbcode(text, '#000000', '#ffffff').includes(link), text);
  }
});

test('Отложенный поиск 7TV читает только видимые посты и завершает длинную очередь без повторов (#128)', async () => {
  const worker = sevenTvWorkerFixture(() => sevenTvPage());
  const names = Array.from({ length: 60 }, (_, i) => 'Name' + i);
  const { document, observe, session, drain, hasTimer } = sevenTvTab(worker, names);
  await new Promise(setImmediate);
  observe(false);
  assert.equal(worker.calls.length, 0);
  observe(true);
  await new Promise(setImmediate);
  assert.equal(worker.calls.length, 4);
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(hasTimer(), false);
  names.pop(); // последний код удалён до возобновления
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  await drain();
  session.destroy();
  assert.deepEqual(worker.calls.map(call => call.query), names);
});

test('Один переключатель 7TV выключен на чистой установке и при обновлении, хост 7TV не запрашивается (#129)', async () => {
  for (const previous of [null, { ui: { composerTemplatesEnabled: true } }, { ui: { sevenTvEnabled: 'true' } }]) {
    assert.equal(core.normalizeSettings(previous).ui.sevenTvEnabled, false);
  }
  assert.equal(core.normalizeUiConfig({ sevenTvEnabled: true }).sevenTvEnabled, true);
  for (const file of ['base', 'chrome', 'firefox']) {
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../manifests/' + file + '.json')));
    assert.ok(!manifest.host_permissions?.some(host => host.includes('7tv.app')));
  }
  const data = { exboQrSettings: {} };
  const w = sevenTvWorkerFixture(() => sevenTvPage(), data);
  await Promise.all([w.globals(), w.lookup('Test'), w.search('Test')]);
  assert.equal(w.calls.length, 0);
  data.exboQrSettings = { ui: { sevenTvEnabled: true } };
  await w.search('Test');
  assert.equal(w.calls.length, 1);
  data.exboQrSettings.ui.sevenTvEnabled = false;
  await Promise.all([w.globals(), w.lookup('Another'), w.search('Another')]);
  assert.equal(w.calls.length, 1);
});

test('Выключение 7TV отменяет начатый поиск даже при активном Forum+ (#129)', async () => {
  let running;
  const w = sevenTvWorkerFixture((_, signal) => {
    running = signal;
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  });
  const lookup = w.lookup('Stop');
  await new Promise(setImmediate);
  assert.equal(running.aborted, false);
  w.changed({ exboQrSettings: { newValue: { ui: { sevenTvEnabled: false } } } }, 'local');
  assert.equal(running.aborted, true);
  assert.equal(await lookup, null);
});

test('7TV не повторяет промахи при поздних совпадениях после истечения минутного кэша (#130)', async () => {
  for (const count of [60, 80, 100]) {
    const names = Array.from({ length: count }, (_, i) => 'Name' + i);
    const worker = sevenTvWorkerFixture(({ query }) => {
      const i = Number(query.slice(4));
      const found = count === 60 ? i === 54 : count === 80 ? i % 10 === 8 : i > 46;
      return sevenTvPage(found ? [{ id: 'a'.repeat(24), defaultName: query }] : []);
    });
    const tab = sevenTvTab(worker, names);
    await new Promise(setImmediate);
    tab.observe(true);
    await tab.drain();
    assert.deepEqual(worker.calls.map(x => x.query).sort(), names.slice().sort());
    tab.session.destroy();
  }
});

test('7TV продолжает со второй страницы при исчерпании лимита между страницами (#130)', async () => {
  const worker = sevenTvWorkerFixture(({ query }) => sevenTvPage([], query === 'TwoPages' ? 2 : 1));
  for (let i = 0; i < 7; i++) await worker.lookup('Other' + i);
  const tab = sevenTvTab(worker, ['TwoPages']);
  await new Promise(setImmediate);
  tab.observe(true);
  await tab.drain();
  assert.deepEqual(worker.calls.slice(7).map(x => x.page), [1, 2]);
  tab.session.destroy();
});

test('7TV снимает запросы при скрытии, закрытии, смене темы или уходе за экран (#130)', async () => {
  for (const action of ['hide', 'close', 'route', 'scroll']) {
    const signals = [];
    const worker = sevenTvWorkerFixture((params, signal) => {
      if (signals.length >= 2) return sevenTvPage();
      signals.push(signal);
      return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    });
    const tab = sevenTvTab(worker, ['First', 'Second', 'Third', 'Fourth', 'Fifth']);
    await new Promise(setImmediate);
    tab.observe(true);
    await new Promise(setImmediate);
    assert.equal(worker.calls.length, 2);
    if (action === 'hide') {
      tab.document.hidden = true;
      tab.document.dispatchEvent(new Event('visibilitychange'));
    } else if (action === 'route') {
      tab.window.location.pathname = '/d/1-first/2';
      tab.document.dispatchEvent(new Event('fpp-qr:route-change'));
      assert.ok(signals.every(s => !s.aborted));
      tab.window.location.pathname = '/d/2';
      tab.document.dispatchEvent(new Event('fpp-qr:route-change'));
    } else if (action === 'scroll') tab.observe(false);
    else tab.window.dispatchEvent(new Event('pagehide'));
    if (action === 'route' || action === 'close') tab.observe(true); // запоздалая запись старой страницы
    await tab.drain();
    assert.ok(signals.every(s => s.aborted), action);
    assert.equal(worker.calls.length, 2, action);
    if (action === 'hide' || action === 'close') {
      if (action === 'hide') {
        tab.document.hidden = false;
        tab.document.dispatchEvent(new Event('visibilitychange'));
      } else {
        tab.window.dispatchEvent(new Event('pageshow'));
        tab.observe(true);
      }
      await tab.drain();
      assert.equal(worker.calls.length, 7);
    }
    tab.session.destroy();
  }
});

test('Уход одной вкладки не прерывает общий запрос 7TV другой вкладки (#130)', async () => {
  let complete, signal;
  const worker = sevenTvWorkerFixture((_, sig) => {
    signal = sig;
    return new Promise(resolve => { complete = resolve; });
  });
  const tabs = [sevenTvTab(worker, ['Same']), sevenTvTab(worker, ['Same'])];
  await new Promise(setImmediate);
  tabs.forEach(tab => tab.observe(true));
  await new Promise(setImmediate);
  assert.equal(worker.calls.length, 1);
  tabs[0].session.destroy();
  assert.equal(signal.aborted, false);
  complete(sevenTvPage([{ defaultName: 'Same', id: 'b'.repeat(24) }]));
  await tabs[1].drain();
  assert.equal(await worker.lookup('Same'), 'b'.repeat(24));
  assert.equal(worker.calls.length, 1);
  tabs[1].session.destroy();
});

test('7TV worker honours a disabled startup, cancels requests and resumes after re-enabling (#122)', async () => {
  let handler, changed, signal;
  let enabled = false;
  const chrome = {
    runtime: { onInstalled: { addListener() {} }, onMessage: { addListener(fn) { handler = fn; } } },
    storage: {
      onChanged: { addListener(fn) { changed = fn; } },
      local: { get: async () => ({ fpp_global_enabled: enabled, exboQrSettings: { ui: { sevenTvEnabled: true } } }) }
    }
  };
  const fetch = async (url, opts) => {
    signal = opts.signal;
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../src/background.js'), 'utf8'),
    { chrome, AbortController, AbortSignal, fetch });
  const run = type => new Promise(resolve => handler({ type, name: 'AYAYA', query: 'cat', page: 1 }, {}, resolve));
  await Promise.all(['FP_GET_7TV_GLOBAL_EMOTES', 'FP_SEARCH_7TV_EMOTES'].map(run));
  assert.equal(signal, undefined);
  for (let i = 0; i < 2; i++) {
    enabled = true;
    const pending = run('FP_SEARCH_7TV_EMOTES');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(signal.aborted, false);
    enabled = false;
    changed({ fpp_global_enabled: { newValue: false } }, 'local');
    assert.equal(signal.aborted, true);
    assert.equal(await pending, null);
  }
});

test('Стартовые наборы и отключение функций сохраняют выбор облака из другой вкладки (#169)', async () => {
  for (const type of ['FP_SAVE_STARTER_SELECTION', 'FP_UPDATE_MODULE_SELECTION']) {
    for (const enabled of [false, true]) {
      const local = { exboQrSettings: { ui: { cloudSyncEnabled: enabled, userNotes: { bob: 'Свежая' } } } };
      let handler;
      const chrome = {
        runtime: { id: 'forum-plus', onInstalled: { addListener() {} }, onMessage: { addListener(fn) { handler = fn; } } },
        storage: { local: {
          async get(keys) { return Object.fromEntries(keys.map(key => [key, local[key]])); },
          async set(values) { Object.assign(local, values); },
        } }
      };
      vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../src/background.js'), 'utf8'), { chrome });
      const values = {
        fpp_enabled_modules: {},
        exboQrSettings: { ui: { cloudSyncEnabled: !enabled }, cloudWriteId: 'stale' }
      };
      const result = await new Promise(resolve => handler(
        { type, values, stage: 'complete', writeMeta: { writeId: 'new' } },
        { id: chrome.runtime.id, url: 'https://forum.exbo.net/' }, resolve
      ));
      assert.equal(result.cloudSyncEnabled, enabled);
      assert.equal(result.userNotes.bob, 'Свежая');
      assert.equal(local.exboQrSettings.ui.userNotes.bob, 'Свежая');
      assert.equal(local.exboQrSettings.ui.cloudSyncEnabled, enabled);
      assert.equal(local.exboQrSettings.cloudWriteId, enabled ? 'new' : undefined);
    }
  }
});

test('starter selection can retry a failed write and competing tabs apply only one preset', async () => {
  const qrKey = 'fpp_mod_exbo-quick-reaction_settings';
  const stored = { forumPlusOnboardingPending: true, [qrKey]: { favorite: 'saved' } };
  let handler;
  let writes = 0;
  const chrome = {
    runtime: {
      id: 'forum-plus',
      onInstalled: { addListener() {} },
      onMessage: { addListener(listener) { handler = listener; } }
    },
    storage: { local: {
      async get() { return { ...stored }; },
      async set(values) {
        if (++writes === 1) throw new Error('Storage unavailable');
        Object.assign(stored, values);
      }
    } }
  };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../src/background.js'), 'utf8'), { chrome });
  const send = (values, includesQol) => new Promise(resolve => {
    assert.equal(handler(
      { type: 'FP_SAVE_STARTER_SELECTION', stage: 'guide-pending', values, includesQol, writeMeta: {} },
      { id: 'forum-plus', url: 'https://forum.exbo.net/' },
      resolve
    ), true);
  });
  const values = {
    exboQrSettings: core.buildStarterForumSettings({}, 'qol'),
    forumPlusThemeGradient: { enabled: false },
    fpp_global_enabled: true,
    fpp_enabled_modules: { 'exbo-quick-reaction': true }
  };
  assert.equal(await send(values, true), null);
  assert.equal(stored.forumPlusOnboardingPending, true);
  const results = await Promise.all([send(values, true), send(null, false)]);
  assert.deepEqual(results.map(result => result.stage), ['guide-pending', 'guide-pending']);
  assert.deepEqual(results.map(result => result.applied), [true, false]);
  assert.equal(writes, 2);
  assert.equal(stored.exboQrSettings.ui.postBookmarksEnabled, true);
  assert.deepEqual({ ...stored[qrKey] }, { favorite: 'saved', enabled: true, showQuickReplyButton: false });

  stored.forumPlusOnboardingPending = 'reset-pending';
  const disabled = core.buildStarterForumSettings({}, 'off');
  const afterReset = await send({ ...values, exboQrSettings: disabled }, false);
  assert.equal(afterReset.applied, true);
  assert.equal(stored.exboQrSettings.ui.postBookmarksEnabled, false);
});

test('Первое подтверждение побеждает в гонке вкладок, а ручная смена набора возможна позже (#178)', async () => {
  const local = {
    forumPlusOnboardingPending: 'welcome-pending',
    exboQrSettings: core.normalizeSettings({ ui: { cloudSyncEnabled: true, userNotes: { bob: 'Заметка' } } })
  };
  let handler;
  const chrome = {
    runtime: { id: 'forum-plus', onInstalled: { addListener() {} }, onMessage: { addListener(fn) { handler = fn; } } },
    storage: { local: { get: async () => structuredClone(local), set: async patch => Object.assign(local, patch) } }
  };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../src/background.js'), 'utf8'), { chrome });
  const choose = (preset, reselect = false) => new Promise(resolve => handler({
    type: 'FP_SAVE_STARTER_SELECTION', stage: 'complete', reselect, includesQol: preset !== 'off',
    values: {
      exboQrSettings: core.buildStarterForumSettings({}, preset, true),
      fpp_enabled_modules: { 'true-ignore': preset !== 'off' }
    }
  }, { id: 'forum-plus', url: 'https://forum.exbo.net/' }, resolve));
  const results = await Promise.all([choose('off'), choose('qol-visual')]);
  assert.deepEqual(results.map(r => r.applied), [true, false]);
  assert.equal(local.forumPlusOnboardingPending, 'complete');
  assert.equal(local.exboQrSettings.ui.sevenTvEnabled, false);
  assert.equal(local.fpp_enabled_modules['true-ignore'], false);
  assert.equal((await choose('qol-visual', true)).applied, true);
  assert.equal(local.exboQrSettings.ui.sevenTvEnabled, true);
  assert.equal(local.fpp_enabled_modules['true-ignore'], true);
  assert.equal(local.exboQrSettings.ui.userNotes.bob, 'Заметка');
  assert.equal(local.exboQrSettings.ui.cloudSyncEnabled, true);
  local.forumPlusOnboardingPending = 'reset-pending';
  const delayed = await choose('off', true);
  assert.equal(delayed.applied, false);
  assert.equal(delayed.stage, 'reset-pending');
  assert.equal(local.exboQrSettings.ui.sevenTvEnabled, true);
  assert.equal((await choose('off')).applied, true);
  // В старой версии набор уже применён. Если завершение обзора не записалось,
  // ручная смена набора должна остаться доступной, запоздалый первый выбор — нет.
  local.forumPlusOnboardingPending = 'guide-pending';
  assert.equal((await choose('qol-visual')).applied, false);
  assert.equal((await choose('qol-visual', true)).applied, true);
  assert.equal(local.forumPlusOnboardingPending, 'complete');
});

test('disabling forum enhancements preserves saved data and allows individual opt-in', () => {
  const existing = core.normalizeSettings({
    forumTheme: 'custom',
    customTheme: { bg: '#654321' },
    ui: {
      hoverHighlight: true,
      launcherVisible: false,
      cloudSyncEnabled: true,
      bgImageUrl: 'https://example.com/background.png',
      bgImageEnabled: true,
      vipUsers: ['Player'],
      postFontFamily: 'verdana'
    }
  });
  const disabled = core.disableForumEnhancements(existing);
  assert.equal(existing.forumTheme, 'custom');
  assert.equal(disabled.forumTheme, 'default');
  assert.deepEqual(disabled.customTheme, existing.customTheme);
  assert.equal(disabled.highlightHoveredPost, false);
  assert.equal(disabled.ui.launcherVisible, false);
  assert.equal(disabled.ui.cloudSyncEnabled, true);
  assert.deepEqual(disabled.ui.vipUsers, existing.ui.vipUsers);
  assert.equal(disabled.ui.bgImageUrl, existing.ui.bgImageUrl);
  assert.equal(disabled.ui.postFontFamily, 'system');
  assert.equal(disabled.ui.bgImageEnabled, false);
  assert.equal(disabled.ui.mediaLightboxEnabled, false);
  assert.equal(disabled.ui.postBookmarksEnabled, false);
  assert.equal(disabled.ui.customPostLineHeightEnabled, false);
  assert.equal(disabled.ui.profileThemesEnabled, false);
  const selected = core.normalizeSettings({ ...disabled, ui: { ...disabled.ui, mediaLightboxEnabled: true } });
  assert.equal(selected.ui.mediaLightboxEnabled, true);
  assert.equal(selected.ui.postBookmarksEnabled, false);
});

test('starter settings enable exactly the features shown in each preset', () => {
  const saved = { forumTheme: 'custom', ui: { postFontFamily: 'verdana' } };
  const off = core.buildStarterForumSettings(saved, 'off');
  const qol = core.buildStarterForumSettings(saved, 'qol');
  const visual = core.buildStarterForumSettings(saved, 'qol-visual');
  const enabledDiff = (settings) => Object.keys(off.ui).filter((key) => off.ui[key] === false && settings.ui[key] === true).sort();
  assert.deepEqual(enabledDiff(qol), Object.keys(core.STARTER_QOL_FEATURES).sort());
  assert.deepEqual(enabledDiff(visual), Object.keys({ ...core.STARTER_QOL_FEATURES, ...core.STARTER_VISUAL_FEATURES }).sort());
  assert.equal(visual.highlightHoveredPost, true);
  assert.equal(qol.highlightHoveredPost, false);
  assert.equal(qol.forumTheme, 'default');
  for (const { ui } of [qol, visual]) {
    assert.ok(ui.forumSearchEnabled && ui.liveDiscussionEnabled && ui.sidebarCollapseEnabled && ui.composerTemplatesEnabled);
    assert.equal(ui.hideProfileControls, false);
    assert.equal(ui.hideProfileBioChip, false);
    assert.equal(ui.sevenTvEnabled, false);
  }
  assert.equal(visual.ui.notificationCountMode, 'forum-plus');
  assert.equal(visual.ui.hideRegionBadges, true);
  for (const { ui } of [off, qol]) {
    assert.equal(ui.notificationCountMode, 'standard');
    assert.equal(ui.hideRegionBadges, false);
  }
  for (const preset of ['qol-visual', 'qol', 'off']) {
    const enabled = core.buildStarterForumSettings(saved, preset, true);
    assert.equal(enabled.ui.sevenTvEnabled, preset === 'qol-visual');
    assert.equal(core.buildStarterForumSettings(enabled, preset, false).ui.sevenTvEnabled, false);
    assert.equal(enabled.ui.cloudSyncEnabled, false);
  }
});

test('two-row composer toolbar is opt-in for every starter preset', () => {
  assert.equal(core.normalizeUiConfig({}).composerTwoRowsEnabled, false);
  assert.equal(core.normalizeUiConfig({ composerTwoRowsEnabled: 'true' }).composerTwoRowsEnabled, false);
  assert.equal(core.NEW_FEATURE_BADGES['f-composer-two-rows'].tab, 'features');
  const saved = core.normalizeSettings({ ui: { composerTwoRowsEnabled: true } });
  assert.equal(saved.ui.composerTwoRowsEnabled, true);
  for (const preset of ['off', 'qol', 'qol-visual']) {
    assert.equal(core.buildStarterForumSettings(saved, preset).ui.composerTwoRowsEnabled, false);
  }
});

test('Копии до объединения панели редактора и музыки профиля сохраняют независимые настройки (#175)', () => {
  const history = [{ user: 'example', title: 'Track', url: 'https://soundcloud.com/example/track', time: 123 }];
  const settings = { ui: { composerTwoRowsEnabled: true, profileMusicEnabled: false, profileMusicVolume: 31 } };
  const current = JSON.parse(core.exportFullBackup(settings, null, [], [], [], false, history));
  for (const hasToolbar of [false, true]) {
    for (const hasMusic of [false, true]) {
      const file = structuredClone(current);
      const ui = file.settings.ui;
      if (!hasToolbar) {
        delete ui.composerTwoRowsEnabled;
        ui.panelLayout.postFeaturesOrder = ui.panelLayout.postFeaturesOrder.filter(key => key !== 'composerTwoRowsEnabled');
      }
      if (!hasMusic) {
        delete file.musicHistory;
        delete ui.profileBannerDim;
        for (const key of Object.keys(ui)) if (key.startsWith('profileMusic')) delete ui[key];
      }
      const result = core.parseFullBackup(JSON.stringify(file));
      assert.equal(result.ok, true);
      const restored = result.backup.settings.ui;
      assert.equal(restored.composerTwoRowsEnabled, hasToolbar);
      assert.equal(restored.panelLayout.postFeaturesOrder.filter(key => key === 'composerTwoRowsEnabled').length, 1);
      if (hasMusic) {
        assert.equal(restored.profileMusicEnabled, false);
        assert.equal(restored.profileMusicVolume, 31);
      }
      assert.deepEqual(structuredClone(result.backup.musicHistory), hasMusic ? history : null);
    }
  }
});

test('normalizeSettings applies 8-color defaults and clamps extended UI config cleanly', () => {
  const def = structuredClone(core.normalizeSettings(null));
  assert.equal(def.enabled, true);
  assert.equal(def.forumTheme, 'default');
  assert.equal(def.highlightHoveredPost, false);
  assert.equal(def.ui.hoverHighlight, false);
  assert.equal(core.normalizeSettings({ highlightHoveredPost: true }).ui.hoverHighlight, true);
  assert.equal(core.normalizeSettings({ ui: { hoverHighlight: true } }).ui.hoverHighlight, true);
  assert.deepEqual(def.customTheme, structuredClone(core.DEFAULT_CUSTOM_THEME));
  assert.deepEqual(def.ui, structuredClone(core.DEFAULT_UI_CONFIG));
  assert.equal(def.ui.customPostFontSizeEnabled, false);
  assert.equal(core.normalizeUiConfig({ postFontSize: 15 }).customPostFontSizeEnabled, false);
  assert.equal(core.normalizeUiConfig({ postFontSize: 17 }).customPostFontSizeEnabled, true);
  assert.equal(core.normalizeUiConfig({ postFontSize: 15, customPostFontSizeEnabled: true }).customPostFontSizeEnabled, true);
  assert.equal(core.normalizeUiConfig({ postFontSize: 17, customPostFontSizeEnabled: false }).customPostFontSizeEnabled, false);

  const clamped = structuredClone(core.normalizeSettings({
    enabled: false,
    forumTheme: 'invalid-theme',
    highlightHoveredPost: false,
    customTheme: {
      bg: '#ABC',
      surface: 'not-a-hex',
      text: '#112233',
      accent: '#fff',
      header: '#0a0b0c',
      control: '#123',
      border: 'bad',
      muted: '#99aabb'
    },
    ui: {
      smoothAnimations: false,
      cardRadius: 99,
      cardOpacity: 10,
      cardBlur: -5,
      postFontSize: 28,
      postFontFamily: 'jetbrains',
      postLineHeight: 250,
      feedWidthEnabled: true,
      feedMaxWidth: 2000,
      compactHeader: true,
      panelSide: 'left',
      panelWidth: 800,
      launcherVisible: false,
      launcherPosition: 'top-right',
      collapseLongPosts: true,
      longPostMaxHeight: 999,
      autoOpenSpoilers: true,
      threadCustomAvatarsEnabled: false,
      highlightOp: false,
      vipUsers: [' @artimns ', 'ARTIMNS', 'arti_mnstr'],
      showUserNotes: false,
      userNotes: { ' @arti_mnstr ': '  Проверенный автор  ' },
      feedStopWordsEnabled: false,
      feedStopWords: 'спойлер, продам, СПОЙЛЕР',
      jumpToMyPostsEnabled: false,
      safeLinksEnabled: false,
      threadHistoryEnabled: false,
      composerPreviewEnabled: false,
      postBookmarksEnabled: false,
      opOnlyFilterEnabled: false,
      dimReadThreadsEnabled: false,
      threadGalleryEnabled: false,
      mediaLightboxEnabled: false,
      inlineBadgesEnabled: false,
      compactFeedEnabled: true,
      highlightKeywordsEnabled: false,
      highlightKeywords: ['Патч', 'баг', ' патч ', '[c++]'],
      hidePinnedEnabled: true,
      exactPostTimeEnabled: true,
      localTimeAndAgeEnabled: false,
      threadSnoozeEnabled: false,
      hotThreadIndicatorEnabled: false,
      composerLayoutFixEnabled: false,
      postScreenshotEnabled: false,
      bgImageEnabled: true,
      bgImageUrl: 'javascript:alert(1)',
      bgImageDim: 120,
      bgImageBlur: -3,
      bgAutoPaletteEnabled: false,
      ambientEffect: 'rain',
      ambientIntensity: 150,
      rainFps: 'display',
      liquidGlassMode: 'light',
      cloudSyncEnabled: true,
      extensionTheme: 'newyear',
      installedCatalogFonts: ['gf-rubik', 'gf-rubik', 'unknown-font', 'gf-fira-code'],
      newYearMode: true,
      newYearSnow: false,
      newYearGarland: false,
      newYearGlow: false,
      newYearAutoStopJan11: false
    }
  }));

  assert.equal(clamped.enabled, false);
  assert.equal(clamped.forumTheme, 'default');
  assert.equal(clamped.highlightHoveredPost, false);
  assert.deepEqual(clamped.customTheme, {
    bg: '#aabbcc',
    surface: core.DEFAULT_CUSTOM_THEME.surface,
    text: '#112233',
    accent: '#ffffff',
    header: '#0a0b0c',
    control: '#112233',
    border: core.DEFAULT_CUSTOM_THEME.border,
    muted: '#99aabb'
  });
  assert.deepEqual(clamped.ui, {
    smoothAnimations: false,
    cardRadius: 24,
    cardOpacity: 20,
    cardBlur: 0,
    postFontSize: 18,
    customPostFontSizeEnabled: true,
    postFontFamily: 'jetbrains',
    customPostLineHeightEnabled: true,
    postLineHeight: 200,
    feedWidthEnabled: true,
    feedMaxWidth: 1400,
    compactHeader: true,
    notificationCountMode: 'forum-plus',
    hoverHighlight: false,
    scrubberTransparent: true,
    panelSide: 'left',
    panelWidth: 440,
    launcherVisible: false,
    launcherPosition: 'top-right',
    collapseLongPosts: true,
    longPostMaxHeight: 700,
    collapseOverquotesEnabled: true,
    autoOpenSpoilers: true,
    gifAvatarFreezeOnHover: false,
    highlightOp: false,
    vipHighlightEnabled: true,
    vipUsers: ['artimns', 'arti_mnstr'],
    showUserNotes: false,
    userNotes: { arti_mnstr: 'Проверенный автор' },
    feedStopWordsEnabled: false,
    feedStopWords: ['спойлер', 'продам'],
    jumpToMyPostsEnabled: false,
    safeLinksEnabled: false,
    threadHistoryEnabled: false,
    threadStatsEnabled: true,
    forumShortcutsEnabled: true,
    composerPreviewEnabled: false,
    composerLayoutFixEnabled: false,
    composerTwoRowsEnabled: false,
    composerTemplatesEnabled: true,
    sevenTvEnabled: false,
    postBookmarksEnabled: false,
    postScreenshotEnabled: false,
    opOnlyFilterEnabled: false,
    dimReadThreadsEnabled: false,
    threadGalleryEnabled: false,
    mediaLightboxEnabled: false,
    inlineBadgesEnabled: false,
    showDevBadges: true,
    hideRegionBadges: false,
    profileMusicEnabled: false,
    profileMusicLoop: false,
    profileBannerDim: 40,
    profileMusicVolume: 20,
    profileMusicIntensity: 50,
    profileMusicStyle: 'bars',
    profileMusicHistory: false,
    profileThemesEnabled: true,
    profileEditButtonVisible: true,
    hideProfileBioChip: false,
    hideProfileControls: false,
    compactFeedEnabled: true,
    sidebarCollapseEnabled: true,
    sidebarCollapsed: false,
    highlightKeywordsEnabled: false,
    highlightKeywords: ['Патч', 'баг', '[c++]'],
    hidePinnedEnabled: true,
    liveDiscussionEnabled: false,
    forumSearchEnabled: true,
    exactPostTimeEnabled: true,
    localTimeAndAgeEnabled: false,
    threadSnoozeEnabled: false,
    hotThreadIndicatorEnabled: false,
    bgImageEnabled: true,
    bgImageUrl: '',
    bgImageDim: 92,
    bgImageBlur: 0,
    bgAutoPaletteEnabled: false,
    ambientEffect: 'rain',
    ambientEffects: ['rain'],
    ambientIntensity: 100,
    rainFps: 'display',
    liquidGlassMode: 'light',
    cloudSyncEnabled: true,
    extensionTheme: 'newyear',
    installedCatalogFonts: ['gf-rubik', 'gf-fira-code'],
    newYearMode: true,
    newYearSnow: false,
    newYearGarland: false,
    newYearGlow: false,
    newYearAutoStopJan11: false,
    panelLayout: structuredClone(core.normalizePanelLayout(null))
  });
});

test('color helpers convert HSL/HEX, check WCAG contrast, and resolve translucent surface RGBA', () => {
  const hsl = core.hexToHsl('#34d399');
  assert.ok(hsl.h >= 150 && hsl.h <= 165);
  assert.equal(core.hslToHex(0, 100, 50), '#ff0000');
  assert.equal(core.mixHexColors('#000000', '#ffffff', 0.5), '#808080');

  assert.equal(core.getContrastRatio('#ffffff', '#000000'), 21);
  const goodSummary = core.getThemeContrastSummary({ text: '#f8fafc', surface: '#0f172a', bg: '#090d16', muted: '#94a3b8' });
  assert.equal(goodSummary.level, 'AAA');
  const poorSummary = core.getThemeContrastSummary({ text: '#222222', surface: '#252525', bg: '#202020', muted: '#333333' });
  assert.equal(poorSummary.level, 'LOW');

  assert.equal(core.resolveForumTheme(core.normalizeSettings(null)), null);

  const customDark = core.resolveForumTheme({
    forumTheme: 'custom',
    customTheme: {
      bg: '#0b1110',
      surface: '#131d1b',
      text: '#e5f2ee',
      accent: '#34d399',
      header: '#090e0d',
      control: '#1b2b27',
      border: '#253934',
      muted: '#8ea8a1'
    },
    ui: { cardOpacity: 80 }
  });
  assert.ok(customDark);
  assert.equal(customDark.isLight, false);
  assert.equal(customDark.accent, '#34d399');
  assert.equal(customDark.surfaceRgb, '19, 29, 27');
  assert.equal(customDark.surfaceRgba, 'rgba(19, 29, 27, 0.8)');
  assert.equal(customDark.textRgb, '229, 242, 238');
  assert.equal(customDark.controlRgb, '27, 43, 39');
  assert.equal(customDark.borderRgb, '37, 57, 52');
});

test('normalizeBackgroundUrl, normalizeGradient, and getFontFamilyStack sanitize safely', () => {
  assert.equal(core.normalizeBackgroundUrl('https://example.com/bg.jpg'), 'https://example.com/bg.jpg');
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  assert.equal(core.normalizeBackgroundUrl(tinyPng), tinyPng);
  assert.equal(core.normalizeBackgroundUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), '');
  assert.equal(core.normalizeBackgroundUrl('data:text/html;base64,PHNjcmlwdD4='), '');
  assert.equal(core.normalizeBackgroundUrl('javascript:alert(1)'), '');
  assert.equal(core.normalizeBackgroundUrl('not a url'), '');
  assert.ok(core.getFontFamilyStack('jetbrains').includes('JetBrains Mono'));
  assert.ok(core.getFontFamilyStack('times').includes('Times New Roman'));
  assert.ok(core.getFontFamilyStack('comic').includes('Comic Sans MS'));
  assert.ok(core.getFontFamilyStack('impact').includes('Impact'));
  assert.ok(core.getFontFamilyStack('unknown').includes('sans-serif'));
  assert.equal(Array.isArray(core.FONT_OPTIONS), true);
  assert.equal(core.FONT_OPTIONS.length, Object.keys(core.FONT_FAMILY_STACKS).length);
  for (const opt of core.FONT_OPTIONS) {
    assert.ok(Object.prototype.hasOwnProperty.call(core.FONT_FAMILY_STACKS, opt.id));
    assert.ok(typeof opt.label === 'string' && opt.label.length > 0);
  }

  const g = structuredClone(core.normalizeGradient({
    enabled: true,
    color: '#F0A',
    angle: 480,
    intensity: -20
  }));
  assert.deepEqual(g, {
    enabled: true,
    color: '#ff00aa',
    angle: 360,
    intensity: 0
  });
});

test('local font selections stay on the device when themes are exported', () => {
  const localId = 'fp-local-font-' + 'a'.repeat(32);
  const settings = core.normalizeSettings({ ui: { postFontFamily: localId } });
  assert.equal(settings.ui.postFontFamily, localId);
  assert.match(core.getFontFamilyStack(localId), new RegExp('^"' + localId + '",'));
  for (const invalid of [localId + '\n', localId + '"', 'fp-local-font-pretend']) {
    assert.equal(core.normalizeUiConfig({ postFontFamily: invalid }).postFontFamily, 'system');
  }
  const gradient = core.normalizeGradient(null);
  assert.equal(JSON.parse(core.exportThemeBundle(settings, gradient)).ui.postFontFamily, 'system');
  assert.equal(JSON.parse(core.exportFullBackup(settings, gradient, [])).settings.ui.postFontFamily, 'system');
  assert.equal(core.decodeShareCode(core.encodeShareCode(settings, gradient)).bundle.ui.postFontFamily, 'system');
});

test('exportThemeBundle, parseImportedThemeBundle, and full backup export/import validate cleanly', () => {
  const settings = core.normalizeSettings({
    forumTheme: 'custom',
    customTheme: { bg: '#111827', surface: '#1f2937', accent: '#38bdf8' },
    ui: {
      cardRadius: 16,
      cardOpacity: 85,
      smoothAnimations: true,
      postFontFamily: 'inter',
      vipUsers: ['artimns'],
      bgImageUrl: 'https://example.com/zone.jpg',
      bgImageEnabled: true
    }
  });
  const gradient = core.normalizeGradient({ enabled: true, color: '#312e81', angle: 135, intensity: 70 });
  const json = core.exportThemeBundle(settings, gradient);

  const imported = core.parseImportedThemeBundle(json);
  assert.equal(imported.ok, true);
  assert.equal(imported.bundle.customTheme.bg, '#111827');
  assert.equal(imported.bundle.ui.cardRadius, 16);
  assert.equal(imported.bundle.ui.postFontFamily, 'inter');
  assert.equal(imported.bundle.ui.customPostFontSizeEnabled, false);
  const legacyTheme = core.parseImportedThemeBundle(JSON.stringify({ customTheme: settings.customTheme, ui: { postFontSize: 17 } }));
  assert.equal(legacyTheme.bundle.ui.customPostFontSizeEnabled, true);

  const backupJson = core.exportFullBackup(settings, gradient, [
    { name: 'Мой пресет', theme: settings.customTheme, gradient }
  ]);
  const restored = core.parseFullBackup(backupJson);
  assert.equal(restored.ok, true);
  assert.deepEqual(structuredClone(restored.backup.settings.ui.vipUsers), ['artimns']);
  assert.equal(restored.backup.settings.ui.bgImageUrl, 'https://example.com/zone.jpg');
  assert.equal(restored.backup.presets.length, 1);
  assert.equal(restored.backup.presets[0].name, 'Мой пресет');

  assert.equal(core.parseFullBackup('').ok, false);
  assert.equal(core.parseFullBackup('{bad').ok, false);
  assert.equal(core.parseFullBackup('{"foo": 1}').ok, false);

  const plumThemeJson = JSON.stringify({
    format: 'forum-plus-theme',
    version: 1,
    forumTheme: 'custom',
    customTheme: {
      bg: '#21121d',
      surface: '#2b1727',
      header: '#351d30',
      control: '#22111e',
      text: '#c2c2c2',
      muted: '#806f6f',
      border: '#76416c',
      accent: '#af74a0'
    },
    gradient: { enabled: false, color: '#a64fc7', angle: 90, intensity: 100 }
  });
  const parsedPlum = core.parseImportedThemeBundle(plumThemeJson);
  assert.equal(parsedPlum.ok, true);
  assert.equal(parsedPlum.bundle.customTheme.bg, '#21121d');
  assert.equal(parsedPlum.bundle.customTheme.accent, '#af74a0');
});

test('extension themes, lazy free font catalog, and New Year Jan 11 countdown behave cleanly', () => {
  assert.ok(Array.isArray(core.EXTENSION_THEMES));
  assert.equal(core.EXTENSION_THEMES.length, 9);
  for (const id of ['classic', 'midnight', 'graphite', 'light', 'newyear', 'sakura', 'zone', 'sunset', 'cyberpunk']) {
    assert.ok(core.EXTENSION_THEMES.some((t) => t.id === id));
  }
  assert.ok(Array.isArray(core.AMBIENT_EFFECTS));
  assert.equal(core.AMBIENT_EFFECTS.length, 11);
  for (const eff of ['none', 'liquid-glass', 'sakura', 'snow', 'fireflies', 'aurora', 'rain', 'sparks', 'stars', 'leaves', 'bubbles']) {
    assert.ok(core.AMBIENT_EFFECTS.some((e) => e.id === eff));
  }
  assert.ok(Array.isArray(core.FREE_FONT_CATALOG));
  assert.ok(core.FREE_FONT_CATALOG.length >= 30);

  const ids = new Set(core.FREE_FONT_CATALOG.map((f) => f.id));
  assert.equal(ids.size, core.FREE_FONT_CATALOG.length);
  for (const font of core.FREE_FONT_CATALOG) {
    assert.ok(core.getCatalogFontUrl(font.id).startsWith('https://fonts.googleapis.com/css2?family='));
    assert.ok(core.getFontFamilyStack(font.id).includes(font.name));
  }

  const rubikUrl = core.getCatalogFontUrl('gf-rubik');
  assert.ok(rubikUrl.startsWith('https://fonts.googleapis.com/css2?family=Rubik'));
  assert.equal(core.getCatalogFontUrl('non-existent'), '');
  assert.ok(core.getFontFamilyStack('gf-rubik').includes('Rubik'));
  assert.ok(core.getFontFamilyStack('gf-exo-2').includes('Exo 2'));
  assert.ok(core.getFontFamilyStack('gf-jetbrains-mono').includes('JetBrains Mono'));
  assert.ok(core.getFontFamilyStack('gf-russo-one').includes('Russo One'));
  assert.ok(core.getFontFamilyStack('gf-marck-script').includes('Marck Script'));

  const holidayCd = core.getNewYearCountdown(new Date(2026, 10, 28, 12, 0, 0));
  assert.equal(holidayCd.isHolidaySeason, true);
  assert.equal(holidayCd.targetYear, 2027);
  assert.ok(holidayCd.days >= 43 && holidayCd.remainingMs > 0);

  const jan5Cd = core.getNewYearCountdown(new Date(2027, 0, 5, 0, 0, 0));
  assert.equal(jan5Cd.isHolidaySeason, true);
  assert.equal(jan5Cd.targetYear, 2027);
  assert.equal(jan5Cd.days, 6);

  const jan11After = core.getNewYearCountdown(new Date(2027, 0, 11, 12, 0, 0));
  assert.equal(jan11After.isHolidaySeason, false);
  assert.equal(jan11After.targetYear, 2028);
});

test('share codes (FP1:...), user notes, thread records, link inspection, and reading stats work cleanly', () => {
  const s = core.normalizeSettings({
    forumTheme: 'custom',
    customTheme: { bg: '#111827', surface: '#1e293b', text: '#f1f5f9', accent: '#38bdf8' },
    ui: { cardRadius: 14, ambientEffect: 'liquid-glass', ambientIntensity: 75, postFontFamily: 'gf-rubik' }
  });
  const g = core.normalizeGradient({ enabled: true, color: '#312e81', angle: 120, intensity: 65 });
  const code = core.encodeShareCode(s, g);
  assert.ok(code.startsWith('FP1:'));

  const decoded = core.decodeShareCode(code);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.bundle.customTheme.bg, '#111827');
  assert.equal(decoded.bundle.customTheme.accent, '#38bdf8');
  assert.equal(decoded.bundle.gradient.enabled, true);
  assert.equal(decoded.bundle.gradient.angle, 120);
  assert.equal(decoded.bundle.ui.ambientEffect, 'liquid-glass');
  assert.equal(decoded.bundle.ui.ambientIntensity, 75);
  assert.equal(decoded.bundle.ui.customPostFontSizeEnabled, false);
  const sizeCode = core.encodeShareCode({ ...s, ui: { ...s.ui, postFontSize: 15, customPostFontSizeEnabled: true } }, g);
  const decodedSizeCode = core.decodeShareCode(sizeCode);
  assert.equal(decodedSizeCode.bundle.ui.postFontSize, 15);
  assert.equal(decodedSizeCode.bundle.ui.customPostFontSizeEnabled, true);
  assert.equal(core.decodeShareCode('bad!code').ok, false);

  const sakuraShare = core.encodeShareCode(
    core.normalizeSettings({ forumTheme: 'custom', ui: { ambientEffect: 'sakura', ambientIntensity: 85 } }),
    g
  );
  const decodedSakura = core.decodeShareCode(sakuraShare);
  assert.equal(decodedSakura.ok, true);
  assert.equal(decodedSakura.bundle.ui.ambientEffect, 'sakura');
  assert.deepEqual(structuredClone(decodedSakura.bundle.ui.ambientEffects), ['sakura']);
  assert.equal(decodedSakura.bundle.ui.ambientIntensity, 85);

  const dualNorm = structuredClone(core.normalizeAmbientEffectsList(['liquid-glass', 'rain', 'snow', 'liquid-glass']));
  assert.deepEqual(dualNorm, ['liquid-glass', 'rain']);
  const dualShare = core.encodeShareCode(
    core.normalizeSettings({ forumTheme: 'custom', ui: { ambientEffects: ['liquid-glass', 'rain'], ambientIntensity: 90 } }),
    g
  );
  const decodedDual = core.decodeShareCode(dualShare);
  assert.equal(decodedDual.ok, true);
  assert.equal(decodedDual.bundle.ui.ambientEffect, 'liquid-glass');
  assert.deepEqual(structuredClone(decodedDual.bundle.ui.ambientEffects), ['liquid-glass', 'rain']);
  assert.equal(decodedDual.bundle.ui.ambientIntensity, 90);

  const notes = structuredClone(core.normalizeUserNotesMap({
    '@artimns': 'Дружелюбный автор',
    'ARTI_MNSTR': '  Помогает   с багами  ',
    empty: '   '
  }));
  assert.deepEqual(notes, {
    artimns: 'Дружелюбный автор',
    arti_mnstr: 'Помогает с багами'
  });

  const threads = structuredClone(core.normalizeThreadRecords([
    { key: '198440', title: 'Тест тема', url: '/d/198440-test', tag: 'Общее', ts: 1000 },
    { key: '198440', title: 'Дубль', url: '/d/198440-test' },
    { key: 'bad', title: 'XSS', url: 'javascript:alert(1)' }
  ], 25));
  assert.equal(threads.length, 1);
  assert.equal(threads[0].title, 'Тест тема');

  const safeCheck = core.inspectExternalLink('https://forum.exbo.net/news', 'Новость дня', 'forum.exbo.net');
  assert.equal(safeCheck.isExternal, false);
  assert.equal(safeCheck.isMismatch, false);

  const phishCheck = core.inspectExternalLink('https://evil-site.example/login', 'https://exbo.net/auth', 'forum.exbo.net');
  assert.equal(phishCheck.isExternal, true);
  assert.equal(phishCheck.isMismatch, true);
  assert.equal(phishCheck.host, 'evil-site.example');
  assert.equal(phishCheck.claimedHost, 'exbo.net');

  const stats = core.estimateReadingStats('один '.repeat(360), 2);
  assert.equal(stats.words, 360);
  assert.equal(stats.mediaCount, 2);
  assert.equal(stats.minutes, 2);
});

test('post permalinks, bookmark feed, seen badges, search filters, and composer preview (#49, #55) work safely', () => {
  const firstPostLink = core.buildPostPermalink('/d/198484-gotovimsya-k-morozam/12', 1, 'https://forum.exbo.net');
  assert.equal(firstPostLink.threadKey, '198484');
  assert.equal(firstPostLink.path, '/d/198484-gotovimsya-k-morozam/1');
  assert.equal(firstPostLink.originalUrl, 'https://forum.exbo.net/d/198484-gotovimsya-k-morozam/1');

  const sixtyFifthLink = core.buildPostPermalink('https://forum.exbo.net/d/198484-gotovimsya-k-morozam/65?sort=top', 65, 'https://forum.exbo.net');
  assert.equal(sixtyFifthLink.path, '/d/198484-gotovimsya-k-morozam/65');
  assert.equal(sixtyFifthLink.originalUrl, 'https://forum.exbo.net/d/198484-gotovimsya-k-morozam/65');

  const postBookmarks = structuredClone(core.normalizePostBookmarks([
    {
      key: '198484:65',
      postId: 'p65',
      postNumber: 65,
      threadKey: '198484',
      threadTitle: 'Готовимся к морозам',
      author: 'arti_mnstr',
      createdAt: '2 ч. назад',
      excerpt: 'Совет по сборке на мороз',
      path: '/d/198484-gotovimsya-k-morozam/65',
      originalUrl: 'https://forum.exbo.net/d/198484-gotovimsya-k-morozam/65',
      ts: 5000
    },
    {
      key: '198484:65',
      postNumber: 65,
      threadKey: '198484',
      path: '/d/198484-gotovimsya-k-morozam/65'
    },
    {
      key: 'bad',
      postNumber: 1,
      path: 'javascript:alert(1)'
    }
  ], 10));
  assert.equal(postBookmarks.length, 1);
  assert.equal(postBookmarks[0].author, 'arti_mnstr');
  assert.equal(postBookmarks[0].postNumber, 65);
  assert.equal(postBookmarks[0].originalUrl, 'https://forum.exbo.net/d/198484-gotovimsya-k-morozam/65');

  const seenBadges = structuredClone(core.normalizeSeenFeatures(['f-composer-preview', 'f-composer-preview', '', 'f-post-bookmarks']));
  assert.deepEqual(seenBadges, ['f-composer-preview', 'f-post-bookmarks']);
  assert.ok(core.NEW_FEATURE_BADGES && core.NEW_FEATURE_BADGES['f-composer-preview']);
  assert.ok(core.NEW_FEATURE_BADGES['f-post-bookmarks']);

  const filteredPosts = core.filterBookmarkFeed(postBookmarks, '#65');
  assert.equal(filteredPosts.length, 1);
  assert.equal(core.filterBookmarkFeed(postBookmarks, 'несуществующее').length, 0);

  const filteredNotes = structuredClone(core.filterUserNotes({ arti_mnstr: 'Гайды', artimns: 'Тесты' }, 'гайд'));
  assert.deepEqual(filteredNotes, [['arti_mnstr', 'Гайды']]);

  const compStats = core.countComposerStats('Привет, @artimns!\n[b]Важно[/b]');
  assert.equal(compStats.lines, 2);
  assert.equal(compStats.words, 3);
  assert.ok(compStats.chars > compStats.charsNoSpaces);

  const rendered = core.renderComposerMarkupPreview('[b]Жирный[/b] **MD** @arti_mnstr <script>alert(1)</script> [url=javascript:alert(2)]bad[/url] [url=https://forum.exbo.net]ok[/url]');
  assert.ok(rendered.includes('<strong>Жирный</strong>'));
  assert.ok(rendered.includes('<strong>MD</strong>'));
  assert.ok(rendered.includes('fp-prev-mention'));
  assert.ok(!rendered.includes('<script>'));
  assert.ok(rendered.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!rendered.includes('href="javascript:'));
  assert.ok(rendered.includes('href="https://forum.exbo.net"'));

  assert.ok(core.NEW_FEATURE_BADGES['f-op-only']);
  assert.ok(core.NEW_FEATURE_BADGES['f-dim-read']);
  assert.equal(core.NEW_FEATURE_BADGES['f-reading-time'], undefined);

  const bbListRendered = core.renderComposerMarkupPreview('[quote="Пользователь"]Цитата[/quote]\n[color=#ff4444]Красный[/color]\n[list]\n[*] Пункт 1\n[*] Пункт 2\n[/list]');
  assert.ok(bbListRendered.includes('<div class="fp-prev-quote-author">Пользователь</div>'));
  assert.ok(bbListRendered.includes('<ul class="fp-prev-list">'));
  assert.ok(bbListRendered.includes('<li>Пункт 1</li>'));
  assert.ok(bbListRendered.includes('style="color:#ff4444"'));

  const tableAndMdQuote = core.renderComposerMarkupPreview(
    '> Первая строка\n> Вторая строка\n\n| Колонка 1 | Колонка 2 |\n| --- | --- |\n| Данные A | Данные B |'
  );
  assert.ok(tableAndMdQuote.includes('<blockquote class="fp-prev-quote">Первая строка<br>Вторая строка</blockquote>'));
  assert.ok(tableAndMdQuote.includes('<table class="fp-prev-table">'));
  assert.ok(tableAndMdQuote.includes('<th>Колонка 1</th>'));
  assert.ok(tableAndMdQuote.includes('<td>Данные A</td>'));

  assert.equal(core.normalizeUiConfig({}).collapseOverquotesEnabled, true);
  assert.equal(core.normalizeUiConfig({ collapseOverquotesEnabled: false }).collapseOverquotesEnabled, false);
  assert.ok(core.NEW_FEATURE_BADGES['f-collapse-overquotes']);
  assert.ok(core.PANEL_LAYOUT_IDS.postFeatures.includes('collapseOverquotesEnabled'));

  const richRendered = core.renderComposerMarkupPreview('[center][size=20][u]Важно[/u][/size][/center]\nH[sub]2[/sub]O x[sup]2[/sup]\n---\n***\n- [ ] Задача');
  assert.ok(richRendered.includes('<div class="fp-prev-center"><span style="font-size:20px"><u>Важно</u></span></div>'));
  assert.ok(richRendered.includes('fp-prev-h2">H<sub>2</sub>O x<sup>2</sup></div>'));
  assert.ok(richRendered.includes('<hr class="fp-prev-hr">'));
  assert.ok(richRendered.includes('<div class="fp-prev-task"><span class="fp-prev-task-box">☐</span> Задача</div>'));

  assert.equal(core.applyComposerTypography('Тест "привет" -- ок... Да !'), 'Тест «привет» — ок… Да!');
  assert.equal(core.cleanupComposerWhitespace('Привет   мир  \n\n\n\nПока'), 'Привет мир\n\nПока');
  assert.equal(core.cycleComposerTextCase('привет мир'), 'ПРИВЕТ МИР');
  assert.equal(core.cycleComposerTextCase('ПРИВЕТ МИР'), 'Привет Мир');
  assert.equal(core.cycleComposerTextCase('Привет Мир'), 'привет мир');
  const gradBb = core.buildComposerGradientBbcode('ABC', '#000000', '#ffffff');
  assert.ok(gradBb.includes('[color=#000000]A[/color]'));
  assert.ok(gradBb.includes('[color=#808080]B[/color]'));
  assert.ok(gradBb.includes('[color=#ffffff]C[/color]'));

  const emote = ':7tv~01FEJ586700007WK8WM6W04KQN~ThighHigh:';
  const namedEmote = ':Texas.Time:';
  const coloredEmote = `[color=#00ff00]${emote}[/color]`;
  for (const applyColor of [
    (text) => core.buildComposerGradientBbcode(text, '#000000', '#ffffff'),
    (text) => core.applyAutoGradientToComposerText(text, '#000000', '#ffffff'),
    (text) => core.applyAutoSolidColorToComposerText(text, '#ff0000'),
  ]) {
    const result = applyColor(`a ${emote} b ${namedEmote} c ${coloredEmote}`);
    assert.ok(result.includes(` ${emote} `), result);
    assert.ok(result.includes(` ${namedEmote} `), result);
    assert.ok(result.endsWith(coloredEmote), result);
    assert.ok(result.startsWith('[color='), result);
  }

  const autoGrad = core.applyAutoGradientToComposerText(
    'Привет @artimns [color=#112233]готово[/color] https://exbo.net `code` мир',
    '#000000',
    '#ffffff'
  );
  assert.ok(autoGrad.includes('[color=#000000]П[/color]'));
  assert.ok(autoGrad.includes('@artimns'));
  assert.ok(autoGrad.includes('[color=#112233]готово[/color]'));
  assert.ok(autoGrad.includes('https://exbo.net'));
  assert.ok(autoGrad.includes('`code`'));
  assert.ok(autoGrad.includes('[color=#ffffff]р[/color]'));
  const longAutoGrad = core.applyAutoGradientToComposerText('А'.repeat(120), '#38bdf8', '#f472b6');
  assert.ok(longAutoGrad.includes('[color=#38bdf8]') && longAutoGrad.includes('[color=#f472b6]'));

  const uplTag = '[upl-image-preview uuid=7709c096-8eab-45c1-9f1c-0f815a190a8 url=https://forum-cdn.exbo.net/2026-11-29/1795960469-149651-image.png alt={TEXT?}]';
  const autoGradWithUpl = core.applyAutoGradientToComposerText(`Привет ${uplTag} пока`, '#000000', '#ffffff');
  assert.ok(autoGradWithUpl.includes(uplTag));
  assert.ok(!autoGradWithUpl.includes('[upl-image-preview [/color]'));
  assert.ok(autoGradWithUpl.includes('[color=#000000]П[/color]') && autoGradWithUpl.includes('[color=#ffffff]а[/color]'));

  const manualGradWithUpl = core.buildComposerGradientBbcode(`АБ ${uplTag} ВГ![фото](https://cdn.exbo.net/p.png)`, '#000000', '#ffffff');
  assert.ok(manualGradWithUpl.includes(uplTag));
  assert.ok(manualGradWithUpl.includes('![фото](https://cdn.exbo.net/p.png)'));
  assert.equal(core.applyAutoGradientToComposerText(uplTag, '#000000', '#ffffff'), uplTag);
  assert.equal(core.buildComposerGradientBbcode(uplTag, '#000000', '#ffffff'), uplTag);

  const previewWithUpl = core.renderComposerMarkupPreview(uplTag);
  assert.ok(previewWithUpl.includes('<img class="fp-prev-img" src="https://forum-cdn.exbo.net/2026-11-29/1795960469-149651-image.png"'));

  assert.equal(core.extractThreadKeyFromPath('/d/198484-gotovimsya-k-morozam/65'), '198484');
  assert.equal(core.extractThreadKeyFromPath('https://forum.exbo.net/d/198440-patchnote?page=2'), '198440');
  assert.equal(core.extractThreadKeyFromPath('/tags'), '');
  assert.deepEqual(
    structuredClone(core.normalizeReadKeys(['198484', '198484', '', '198440'], 10)),
    ['198484', '198440']
  );

  assert.equal(core.NEW_FEATURE_BADGES['f-bookmarks-feed'].tab, 'bookmarks');
  assert.equal(core.NEW_FEATURE_BADGES['f-search-saved'].tab, 'bookmarks');
  assert.ok(core.NEW_FEATURE_BADGES['f-thread-gallery']);
  assert.equal(core.NEW_FEATURE_BADGES['f-thread-gallery'].tab, 'features');
  assert.ok(core.NEW_FEATURE_BADGES['f-compact-feed']);
  assert.equal(core.NEW_FEATURE_BADGES['f-compact-feed'].tab, 'features');

  assert.equal(core.sanitizeGalleryImageUrl('https://cdn.exbo.net/a.png'), 'https://cdn.exbo.net/a.png');
  assert.equal(
    core.sanitizeGalleryImageUrl('data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C/svg%3E'),
    'data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C/svg%3E'
  );
  assert.equal(core.sanitizeGalleryImageUrl('javascript:alert(1)'), '');
  assert.equal(core.sanitizeGalleryImageUrl('data:text/html;base64,PHNjcmlwdD4='), '');

  assert.equal(core.isLikelyEmojiOrIconImage('https://forum.exbo.net/assets/twemoji/1f525.svg', ''), true);
  assert.equal(core.isLikelyEmojiOrIconImage('https://cdn.exbo.net/icon.png', 'emoji Avatar'), true);
  assert.equal(core.isLikelyEmojiOrIconImage('https://cdn.exbo.net/shot.png', 'FoFUpload--Upl-Image-Preview'), false);
});

test('deriveThemePaletteFromPixels detects monochrome vs chromatic images cleanly (#bg palette fix)', () => {
  const pxCount = 120;
  const monoBuf = new Uint8ClampedArray(pxCount * 4);
  for (let i = 0; i < pxCount; i++) {
    const base = 28 + (i % 7) * 18;
    const o = i * 4;
    // Slight JPEG chroma compression noise (+1 R, -1 B) that previously fooled grayscale detection
    monoBuf[o] = Math.min(255, base + (i % 2));
    monoBuf[o + 1] = base;
    monoBuf[o + 2] = Math.max(0, base - (i % 2));
    monoBuf[o + 3] = 255;
  }
  const monoRes = structuredClone(core.deriveThemePaletteFromPixels(monoBuf));
  assert.ok(monoRes);
  assert.equal(monoRes.isMonochrome, true);
  assert.equal(monoRes.isLightPhoto, false);
  assert.equal(monoRes.gradient.enabled, false);
  const bgHsl = core.hexToHsl(monoRes.theme.bg);
  assert.ok(bgHsl.s <= 10);
  const accHsl = core.hexToHsl(monoRes.theme.accent);
  assert.ok(accHsl.h >= 195 && accHsl.h <= 230);

  const lightMonoBuf = new Uint8ClampedArray(40 * 4);
  for (let i = 0; i < 40; i++) {
    const o = i * 4;
    lightMonoBuf[o] = 232;
    lightMonoBuf[o + 1] = 232;
    lightMonoBuf[o + 2] = 232;
    lightMonoBuf[o + 3] = 255;
  }
  const lightMonoRes = structuredClone(core.deriveThemePaletteFromPixels(lightMonoBuf));
  assert.equal(lightMonoRes.isMonochrome, true);
  assert.equal(lightMonoRes.isLightPhoto, true);
  assert.equal(lightMonoRes.theme.surface, '#ffffff');

  // Blue sky/water dominant background + vivid orange accent cluster
  const chromaBuf = new Uint8ClampedArray(100 * 4);
  for (let i = 0; i < 100; i++) {
    const o = i * 4;
    if (i < 82) {
      chromaBuf[o] = 26;
      chromaBuf[o + 1] = 74;
      chromaBuf[o + 2] = 152;
    } else {
      chromaBuf[o] = 238;
      chromaBuf[o + 1] = 124;
      chromaBuf[o + 2] = 32;
    }
    chromaBuf[o + 3] = 255;
  }
  const chromaRes = structuredClone(core.deriveThemePaletteFromPixels(chromaBuf));
  assert.equal(chromaRes.isMonochrome, false);
  assert.equal(chromaRes.gradient.enabled, true);
  const domBgHsl = core.hexToHsl(chromaRes.theme.bg);
  assert.ok(domBgHsl.h >= 200 && domBgHsl.h <= 235);

  // Bright photo with active 60% dark scrim stays a dark readable theme rather than blinding #ffffff
  const dimmedLightRes = structuredClone(
    core.deriveThemePaletteFromPixels(lightMonoBuf, { bgDimPct: 60, bgEnabled: true })
  );
  assert.equal(dimmedLightRes.isLightPhoto, false);
  assert.ok(core.getContrastRatio(dimmedLightRes.theme.text, dimmedLightRes.theme.surface) >= 7);

  // Dark image with small neon green patch should not turn whole theme neon green, and should keep WCAG contrast
  const smallNeonBuf = new Uint8ClampedArray(100 * 4);
  for (let i = 0; i < 100; i++) {
    const o = i * 4;
    if (i < 92) {
      smallNeonBuf[o] = 24;
      smallNeonBuf[o + 1] = 28;
      smallNeonBuf[o + 2] = 36;
    } else {
      smallNeonBuf[o] = 20;
      smallNeonBuf[o + 1] = 255;
      smallNeonBuf[o + 2] = 60;
    }
    smallNeonBuf[o + 3] = 255;
  }
  const smallNeonRes = structuredClone(core.deriveThemePaletteFromPixels(smallNeonBuf, { bgDimPct: 50, bgEnabled: true }));
  assert.ok(core.hexToHsl(smallNeonRes.theme.bg).s <= 20);
  assert.ok(core.getContrastRatio(smallNeonRes.theme.text, smallNeonRes.theme.surface) >= 7);
  assert.ok(core.getContrastRatio(smallNeonRes.theme.accent, smallNeonRes.theme.surface) >= 4);
});

test('keyword highlight regex, exact datetime formatter, activity stats (#81, #83, #86, #94) and badges work', () => {
  const rx = core.buildKeywordHighlightRegex(['a', 'патч', '[c++]', 'ПАТЧ']);
  assert.ok(rx && typeof rx.test === 'function');
  assert.deepEqual(Array.from('Вышел Патч для [C++] версии'.match(rx) || []), ['Патч', '[C++]']);
  assert.equal(core.buildKeywordHighlightRegex(['x']), null);

  const localSample = new Date(2026, 10, 28, 9, 5, 0);
  assert.equal(core.formatExactDateTime(localSample), '28.11.2026 09:05');
  assert.equal(core.formatExactDateTime('not-a-date'), '');
  assert.equal(core.formatExactDateTime(''), '');

  const settings = core.normalizeSettings({
    ui: {
      userNotes: { arti_mnstr: 'Админ', artimns: 'Тест' },
      vipUsers: ['arti_mnstr'],
      highlightKeywords: ['патч', 'баланс'],
      feedStopWords: ['оффтоп'],
      installedCatalogFonts: ['gf-rubik']
    }
  });
  const summary = structuredClone(core.computeActivitySummary(
    settings,
    {
      readKeys: ['198440', '198484'],
      history: [{ key: '198440', title: 'T', url: '/d/198440' }],
      bookmarks: [{ key: '198484', title: 'B', url: '/d/198484' }],
      postBookmarks: [
        { key: '198484:1', postNumber: 1, threadKey: '198484', path: '/d/198484/1' },
        { key: '198484:2', postNumber: 2, threadKey: '198484', path: '/d/198484/2' }
      ],
      stats: { totalOpens: 12 }
    },
    [{ name: 'P1' }]
  ));
  assert.equal(summary.totalOpens, 12);
  assert.equal(summary.uniqueRead, 2);
  assert.equal(summary.historyCount, 1);
  assert.equal(summary.threadBookmarksCount, 1);
  assert.equal(summary.postBookmarksCount, 2);
  assert.equal(summary.notesCount, 2);
  assert.equal(summary.vipCount, 1);
  assert.equal(summary.keywordsCount, 2);
  assert.equal(summary.stopWordsCount, 1);
  assert.equal(summary.catalogFontsCount, 1);
  assert.equal(summary.presetsCount, 1);

  assert.equal(core.NEW_FEATURE_BADGES['f-user-notes'].tab, 'notes');
  assert.equal(core.NEW_FEATURE_BADGES['f-highlight-keywords'].tab, 'features');
  assert.equal(core.NEW_FEATURE_BADGES['f-hide-pinned'].tab, 'features');
  assert.equal(core.NEW_FEATURE_BADGES['f-exact-time'].tab, 'features');
  assert.equal(core.NEW_FEATURE_BADGES['f-activity-stats'].tab, 'stats');
});

test('hot thread evaluation, local TZ/age, and keyboard layout fixer (#12, #19) work', () => {
  const nowMs = Date.UTC(2026, 10, 28, 12, 0, 0);
  const recentIso = new Date(nowMs - 20 * 60000).toISOString();
  const staleIso = new Date(nowMs - 48 * 3600000).toISOString();

  const createdTodayIso = new Date(nowMs - 6 * 3600000).toISOString();
  const createdOldIso = new Date(nowMs - 10 * 86400000).toISOString();

  assert.equal(core.evaluateHotDiscussion({ replyCount: 52, lastPostedIso: recentIso, nowMs }).isHot, true);
  assert.equal(core.evaluateHotDiscussion({ replyCount: 52, lastPostedIso: staleIso, nowMs }).isHot, false);
  assert.equal(core.evaluateHotDiscussion({ replyCount: 16, createdIso: createdTodayIso, lastPostedIso: recentIso, nowMs }).isHot, true);
  assert.equal(core.evaluateHotDiscussion({ replyCount: 30, recentReplies24h: 15, lastPostedIso: recentIso, nowMs }).isHot, true);
  assert.equal(core.evaluateHotDiscussion({ replyCount: 28, createdIso: createdOldIso, lastPostedIso: recentIso, nowMs }).isHot, false);
  assert.equal(core.evaluateHotDiscussion({ replyCount: 28, lastPostedIso: recentIso, nowMs }).isHot, false);
  assert.equal(core.evaluateHotDiscussion({ replyCount: 14, createdIso: createdTodayIso, lastPostedIso: recentIso, nowMs }).isHot, false);
  assert.equal(core.evaluateHotDiscussion({ replyCount: 4, hasHotBadge: true, nowMs }).isHot, true);

  const tzLabel = core.getLocalTimezoneLabel(new Date(2026, 10, 28, 12, 0, 0));
  assert.ok(/^UTC[+-]\d+(?::\d{2})?$/.test(tzLabel));
  const exactWithTz = core.formatExactDateTime(new Date(2026, 10, 28, 9, 5, 0), { includeTz: true });
  assert.equal(exactWithTz, '28.11.2026 09:05 (' + tzLabel + ')');

  const ageMin = structuredClone(core.formatThreadAge(new Date(nowMs - 25 * 60000).toISOString(), nowMs));
  assert.equal(ageMin.label, '25 мин');
  const ageHours = structuredClone(core.formatThreadAge(new Date(nowMs - 5 * 3600000).toISOString(), nowMs));
  assert.equal(ageHours.label, '5 ч');
  const ageDays = structuredClone(core.formatThreadAge(new Date(nowMs - 14 * 86400000).toISOString(), nowMs));
  assert.equal(ageDays.label, '14 дн.');
  const ageMonths = structuredClone(core.formatThreadAge(new Date(nowMs - 95 * 86400000).toISOString(), nowMs));
  assert.equal(ageMonths.label, '3 мес.');
  assert.equal(core.formatThreadAge('invalid-date', nowMs), null);

  assert.equal(core.convertKeyboardLayout('ghbdtn'), 'привет');
  assert.equal(core.convertKeyboardLayout('Ghbdtn? Vbh!'), 'Привет, Мир!');
  assert.equal(core.convertKeyboardLayout('Ghbdtn/ Vbh!'), 'Привет. Мир!');
  assert.equal(core.convertKeyboardLayout('[kt,'), 'хлеб');
  assert.equal(core.convertKeyboardLayout('руддщ'), 'hello');
  assert.equal(core.convertKeyboardLayout('@user ghbdtn'), '@гыук привет');
  assert.equal(core.convertKeyboardLayout(''), '');

  assert.ok(core.NEW_FEATURE_BADGES['f-local-time-age']);
  assert.equal(core.NEW_FEATURE_BADGES['f-personal-pins'], undefined);
  assert.equal(core.NEW_FEATURE_BADGES['f-staff-filter'], undefined);
  assert.ok(core.NEW_FEATURE_BADGES['f-hot-flame']);
  assert.equal(core.NEW_FEATURE_BADGES['f-feed-peek'], undefined);
  assert.ok(core.NEW_FEATURE_BADGES['f-post-screenshot']);
  assert.ok(core.NEW_FEATURE_BADGES['f-composer-layout']);
});

test('normalizePanelLayout reorders, appends new IDs, strips unknowns, keeps >=1 tab, and survives backup', () => {
  const layout = structuredClone(core.normalizePanelLayout({
    primaryTabsOrder: ['features', 'colors', 'unknown-tab', 'features'],
    primaryTabsHidden: ['colors', 'presets', 'look', 'features', 'settings'],
    quickTabsHidden: ['bookmarks', 'history', 'notes', 'stats'],
    fastButtonsOrder: ['openFeed', 'forumTheme'],
    fastButtonsHidden: ['extractBg', 'bogus'],
    heroButtonsOrder: ['exactTime', 'bookmark'],
    postButtonsOrder: ['postBookmark'],
    postButtonsHidden: ['postShot'],
    panelExtraHidden: ['randomTheme'],
    postFeaturesOrder: ['safeLinksEnabled', 'collapseLongPosts'],
    authorFeaturesHidden: ['openNotesBtn'],
    featureSectionsOrder: ['syncSection', 'postsSection']
  }));

  assert.deepEqual(layout.primaryTabsOrder, ['features', 'colors', 'presets', 'look', 'settings']);
  assert.equal(layout.primaryTabsOrder.length, core.PANEL_LAYOUT_IDS.primaryTabs.length);
  assert.equal(core.PANEL_LAYOUT_IDS.primaryTabs.includes('modules'), false);
  assert.deepEqual(layout.fastButtonsOrder.slice(0, 2), ['openFeed', 'forumTheme']);
  assert.equal(layout.fastButtonsOrder.length, core.PANEL_LAYOUT_IDS.fastButtons.length);
  assert.deepEqual(layout.fastButtonsHidden, ['extractBg']);
  assert.deepEqual(layout.heroButtonsOrder.slice(0, 2), ['exactTime', 'bookmark']);
  assert.deepEqual(layout.postButtonsOrder, ['postBookmark', 'postShot']);
  assert.deepEqual(layout.postButtonsHidden, ['postShot']);
  assert.deepEqual(layout.panelExtraHidden, ['randomTheme']);
  assert.deepEqual(layout.postFeaturesOrder.slice(0, 2), ['safeLinksEnabled', 'collapseLongPosts']);
  assert.equal(layout.postFeaturesOrder.length, core.PANEL_LAYOUT_IDS.postFeatures.length);
  assert.deepEqual(layout.authorFeaturesHidden, ['openNotesBtn']);
  assert.deepEqual(layout.featureSectionsOrder, ['syncSection', 'postsSection', 'authorsSection', 'panelSection']);

  // At least 1 tab across primary + quick must remain visible
  const visibleCount =
    (core.PANEL_LAYOUT_IDS.primaryTabs.length - layout.primaryTabsHidden.length) +
    (core.PANEL_LAYOUT_IDS.quickTabs.length - layout.quickTabsHidden.length);
  assert.ok(visibleCount >= 1);

  const sWithLayout = core.normalizeSettings({
    ui: {
      panelLayout: {
        primaryTabsOrder: ['settings', 'colors'],
        postButtonsHidden: ['postBookmark'],
        postFeaturesHidden: ['safeLinksEnabled']
      }
    }
  });
  const backupJson = core.exportFullBackup(sWithLayout, core.normalizeGradient(null), []);
  const restored = core.parseFullBackup(backupJson);
  assert.equal(restored.ok, true);
  assert.deepEqual(structuredClone(restored.backup.settings.ui.panelLayout.primaryTabsOrder.slice(0, 2)), ['settings', 'colors']);
  assert.deepEqual(structuredClone(restored.backup.settings.ui.panelLayout.postButtonsHidden), ['postBookmark']);
  assert.deepEqual(structuredClone(restored.backup.settings.ui.panelLayout.postFeaturesHidden), ['safeLinksEnabled']);
});

test('sanitizeProfileUrl & normalizeProfileCustomization enforce https/http URLs and safe defaults', () => {
  assert.equal(core.sanitizeProfileUrl('javascript:alert(1)'), '');
  assert.equal(core.sanitizeProfileUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(core.sanitizeProfileUrl('  https://example.com/banner.png  '), 'https://example.com/banner.png');

  const norm = core.normalizeProfileCustomization({
    bannerUrl: 'https://cdn.example.com/cover.gif',
    avatarUrl: 'javascript:evil()',
    frameUrl: 'https://cdn.example.com/frame.png',
    bgUrl: 'https://cdn.example.com/bg.jpg',
    accentColor: '#abc',
    surfaceColor: 'bad-hex',
    cardOpacity: 12,
    cardBlur: 99,
    radius: 2,
    frameStyle: 'glow',
    status: '  Искатель   артефактов  ',
    links: [
      { label: 'Discord', url: 'https://discord.gg/exbo' },
      { label: 'Bad', url: 'javascript:alert(1)' },
      { label: '', url: 'https://youtube.com/@exbo' },
      { label: 'Dup', url: 'https://discord.gg/exbo' },
      { label: 'Three', url: 'https://t.me/exbo' },
      { label: 'Four', url: 'https://twitch.tv/exbo' },
      { label: 'FiveOverflow', url: 'https://example.org/overflow' }
    ]
  });

  assert.equal(norm.bannerUrl, 'https://cdn.example.com/cover.gif');
  assert.equal(norm.avatarUrl, '');
  assert.equal(norm.frameUrl, 'https://cdn.example.com/frame.png');
  assert.equal(norm.bgUrl, 'https://cdn.example.com/bg.jpg');
  assert.equal(norm.accentColor, '#aabbcc');
  assert.equal(norm.surfaceColor, core.DEFAULT_PROFILE_THEME.surfaceColor);
  assert.equal(norm.cardOpacity, 35);
  assert.equal(norm.cardBlur, 24);
  assert.equal(norm.radius, 4);
  assert.equal(norm.frameStyle, 'glow');
  assert.equal(norm.status, 'Искатель артефактов');
  assert.equal(norm.links.length, 4);
  assert.equal(norm.links[1].label, 'youtube.com');
});

test('encodeProfileCode, buildProfileShareLink, decodeProfileCode, and extractProfileCodeFromBio round-trip Cyrillic and links', () => {
  const input = {
    bannerUrl: 'https://cdn.example.com/b.png',
    bannerPosX: 35,
    bannerPosY: 12,
    avatarUrl: 'https://cdn.example.com/a.png',
    frameUrl: 'https://cdn.example.com/f.png',
    bgUrl: 'https://cdn.example.com/bg.webp',
    accentColor: '#fb7185',
    surfaceColor: '#1f1224',
    textColor: '#fdf2f8',
    cardOpacity: 82,
    cardBlur: 12,
    radius: 20,
    frameStyle: 'gradient',
    status: 'Ночной рейд · Зона',
    links: [
      { label: 'Телеграм', url: 'https://t.me/exbo' },
      { label: 'Стим', url: 'https://steamcommunity.com/id/test' }
    ]
  };

  const code = core.encodeProfileCode(input);
  assert.ok(code.startsWith('FPP1:'));
  const link = core.buildProfileShareLink(input, 'https://forum.exbo.net');
  assert.ok(link.startsWith('https://forum.exbo.net/?fpp='));

  const decodedCode = core.decodeProfileCode(code);
  assert.equal(decodedCode.ok, true);
  assert.deepEqual(structuredClone(decodedCode.profile), structuredClone(core.normalizeProfileCustomization(input)));

  const decodedLink = core.decodeProfileCode(link);
  assert.equal(decodedLink.ok, true);
  assert.equal(decodedLink.profile.status, 'Ночной рейд · Зона');
  assert.equal(decodedLink.profile.links.length, 2);

  // Extract from plain bio text with code
  const fromText = core.extractProfileCodeFromBio(`Привет! Моя карточка: ${code} — заходите!`, []);
  assert.equal(fromText.found, true);
  assert.equal(fromText.profile.accentColor, '#fb7185');

  // Extract from auto-linked <a> href inside .UserBio
  const fromHref = core.extractProfileCodeFromBio('Мой профиль: [Forum+](...)', [link]);
  assert.equal(fromHref.found, true);
  assert.equal(fromHref.source, 'href');
  assert.equal(fromHref.profile.bannerUrl, 'https://cdn.example.com/b.png');

  // Invalid inputs fail safely
  assert.equal(core.decodeProfileCode('not-a-valid-code').ok, false);
  assert.equal(core.extractProfileCodeFromBio('Обычное описание без кода', ['https://forum.exbo.net/']).found, false);

  // Built-in presets compress into short codes well under bio limits
  const cyberPresetCode = core.encodeProfileCode(core.PROFILE_PRESETS.cyber);
  assert.ok(cyberPresetCode.length < 40, `Expected compact preset code, got length ${cyberPresetCode.length}`);
  const decodedCyber = core.decodeProfileCode(cyberPresetCode);
  assert.equal(decodedCyber.ok, true);
  assert.equal(decodedCyber.profile.bannerUrl, core.PROFILE_PRESETS.cyber.bannerUrl);

  // Truncated/broken FPP1 token reports brokenToken for user feedback
  const broken = core.extractProfileCodeFromBio('FPP1:eyJ2IjoxLCJiIjoiaHR0cHM6Ly9pbWFnZXMudW5zcGxhc2guY29tL3Bob3Rv', []);
  assert.equal(broken.found, false);
  assert.ok(broken.brokenToken && broken.brokenToken.startsWith('FPP1:'));

  // FPP2 short-code tokens stay <= 65 chars (including full share links) and trigger remote resolution
  assert.equal(core.MAX_PROFILE_BIO_CHARS, 65);
  assert.equal(core.parseShortProfileToken('FPP2:d:xW9aB'), 'd:xW9aB');
  assert.equal(core.parseShortProfileToken('https://forum.exbo.net/?fpp=FPP2:b:ARXUG'), 'b:ARXUG');
  const shortCode = core.buildShortProfileCode('d:xW9aB');
  const shortLink = core.buildShortProfileLink('d:xW9aB', 'https://forum.exbo.net');
  assert.equal(shortCode, 'FPP2:d:xW9aB');
  assert.equal(shortLink, 'https://forum.exbo.net/?fpp=FPP2:d:xW9aB');
  assert.ok(shortCode.length <= 65 && shortLink.length <= 65);

  const remoteFromText = core.extractProfileCodeFromBio(`Оформление: ${shortCode}`, []);
  assert.equal(remoteFromText.found, false);
  assert.equal(remoteFromText.needsRemote, true);
  assert.equal(remoteFromText.remoteToken, 'd:xW9aB');

  const remoteFromHref = core.extractProfileCodeFromBio('Профиль', [shortLink]);
  assert.equal(remoteFromHref.found, false);
  assert.equal(remoteFromHref.needsRemote, true);
  assert.equal(remoteFromHref.source, 'href');
  assert.equal(remoteFromHref.remoteToken, 'd:xW9aB');
});

test('version matches package.json and composer gradient supports RGB, >2 stops, Flarum #p mentions, quotes, spoilers, and Markdown', () => {
  assert.equal(core.EXTENSION_VERSION, createRequire(import.meta.url)('../package.json').version);

  // RGB & HEX parsing + multi-stop (>2 colors) normalization and interpolation
  assert.equal(core.parseColorInputToHex('rgb(255, 0, 128)', ''), '#ff0080');
  assert.equal(core.parseColorInputToHex('10, 20, 30', ''), '#0a141e');
  assert.equal(core.parseColorInputToHex('rgba(255, 255, 255, 0.5)', ''), '#ffffff');
  assert.equal(core.parseColorInputToHex('rgb(300, 0, 0)', 'fallback'), 'fallback');

  const multiStops = Array.from(core.normalizeComposerGradientStops(['rgb(255, 0, 0)', '#00ff00', '0, 0, 255']));
  assert.deepEqual(multiStops, ['#ff0000', '#00ff00', '#0000ff']);

  const triGrad = core.buildComposerGradientBbcode('ABC', multiStops);
  assert.ok(triGrad.includes('[color=#ff0000]A[/color]'));
  assert.ok(triGrad.includes('[color=#00ff00]B[/color]'));
  assert.ok(triGrad.includes('[color=#0000ff]C[/color]'));

  const fourGrad = core.applyAutoGradientToComposerText('ABCD', ['rgb(255, 0, 0)', '#ffff00', '#00ff00', 'rgb(0, 0, 255)']);
  assert.ok(fourGrad.includes('[color=#ff0000]A[/color]'));
  assert.ok(fourGrad.includes('[color=#ffff00]B[/color]'));
  assert.ok(fourGrad.includes('[color=#00ff00]C[/color]'));
  assert.ok(fourGrad.includes('[color=#0000ff]D[/color]'));

  // Flarum post reply mention @"..."#p12345 stays untouched (digits and #p never colored)
  const replyTxt = '@"tплюсТет"#p4789394 Привет!';
  const replyGrad = core.applyAutoGradientToComposerText(replyTxt, ['#000000', '#ffffff']);
  assert.ok(replyGrad.startsWith('@"tплюсТет"#p4789394 '), `Expected untouched reply mention, got: ${replyGrad}`);
  assert.ok(!replyGrad.includes('#p[/color]') && !replyGrad.includes('4789394[/color]'));
  assert.ok(replyGrad.includes('[color=#000000]П[/color]') && replyGrad.includes('[color=#ffffff]![/color]'));

  // Quotes (> ... and [quote]...[/quote]) stay completely uncolored, while text outside quotes gets colored
  const quoteTxt = '> @"Twilyphilia"#p4789392 обще выглядит прикольно\n[quote="Author"]Чужая цитата тоже не красится[/quote]\nА вот мой текст';
  const quoteGrad = core.buildComposerGradientBbcode(quoteTxt, ['#000000', '#ffffff']);
  assert.ok(quoteGrad.includes('> @"Twilyphilia"#p4789392 обще выглядит прикольно\n'));
  assert.ok(quoteGrad.includes('[quote="Author"]Чужая цитата тоже не красится[/quote]\n'));
  assert.ok(!quoteGrad.includes('[color=#000000]о[/color]'));
  assert.ok(quoteGrad.includes('[color=#000000]') && quoteGrad.includes('[color=#ffffff]'));

  // 17 words should use adaptive larger chunks so output stays compact (well under 650 chars, not 1700)
  const seventeenWords = 'Семнадцать простых русских слов для проверки компактности градиентного текста на форуме без раздувания длины всего сообщения сейчас';
  const compactGrad = core.applyAutoGradientToComposerText(seventeenWords, ['#38bdf8', '#f472b6']);
  const colorTagCount = (compactGrad.match(/\[color=/g) || []).length;
  assert.ok(colorTagCount <= 14, `Expected <= 14 [color=] tags, got ${colorTagCount}`);
  assert.ok(compactGrad.length < 650, `Expected compact BBCode under 650 chars, got ${compactGrad.length}`);

  // One outer color keeps the entire spoiler hidden until the reader clicks it.
  const spoilerGrad = core.buildComposerGradientBbcode('>!текст!<', ['#000000', '#ffffff']);
  assert.equal(spoilerGrad, '[color=#000000]>!текст!<[/color]');

  // Other Markdown structures stay intact (headings, bold, italic, strikethrough, lists, tables)
  const mdSample = '# Заголовок **жирный** *курсив* ~~зачерк~~\n- [ ] пункт\n| A | B |\n| --- | --- |';
  const mdGrad = core.applyAutoGradientToComposerText(mdSample, ['#112233', '#445566']);
  assert.ok(mdGrad.startsWith('# [color='));
  assert.ok(mdGrad.includes('**[color=') && mdGrad.includes('[/color]**'));
  assert.ok(mdGrad.includes('*[color=') && mdGrad.includes('[/color]*'));
  assert.ok(mdGrad.includes('~~[color=') && mdGrad.includes('[/color]~~'));
  assert.ok(mdGrad.includes('\n- [ ] [color='));
  assert.ok(mdGrad.includes('\n| --- | --- |'));

  // Preview renders >!spoiler!< as <details class="fp-prev-spoiler">, not blockquote
  const spoilerPrev = core.renderComposerMarkupPreview('>!секрет!<');
  assert.ok(spoilerPrev.includes('fp-prev-spoiler'));
  assert.ok(!spoilerPrev.includes('fp-prev-quote'));
});

test('media URL inspection and cursor-anchored zoom/pan math work cleanly', () => {
  assert.equal(core.isDirectImageUrl('https://forum-cdn.exbo.net/2026/shot.webp?v=2'), true);
  assert.equal(core.isDirectImageUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(core.isDirectImageUrl('https://forum.exbo.net/d/198440-topic'), false);

  assert.equal(core.isDirectVideoUrl('https://cdn.exbo.net/clip.mp4?t=10'), true);
  assert.equal(core.isDirectVideoUrl('https://cdn.exbo.net/clip.webm'), true);
  assert.equal(core.isDirectVideoUrl('https://cdn.exbo.net/shot.png'), false);

  assert.equal(core.extractYouTubeEmbedId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(core.extractYouTubeEmbedId('https://youtu.be/dQw4w9WgXcQ?t=42'), 'dQw4w9WgXcQ');
  assert.equal(core.extractYouTubeEmbedId('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(core.extractYouTubeEmbedId('https://example.com/video'), '');

  assert.equal(core.inspectMediaUrlKind('https://cdn.exbo.net/demo.mp4'), 'video');
  assert.equal(core.inspectMediaUrlKind('https://youtu.be/dQw4w9WgXcQ'), 'youtube');
  assert.equal(core.inspectMediaUrlKind('https://cdn.exbo.net/pic.jpg'), 'image');
  assert.equal(core.inspectMediaUrlKind('https://forum.exbo.net/'), '');

  assert.equal(core.normalizeUiConfig({}).mediaLightboxEnabled, true);
  assert.equal(core.normalizeUiConfig({ mediaLightboxEnabled: false }).mediaLightboxEnabled, false);
  assert.ok(core.NEW_FEATURE_BADGES['f-media-lightbox']);
  assert.ok(core.PANEL_LAYOUT_IDS.postFeatures.includes('mediaLightboxEnabled'));

  // Fit metrics compute exact base dimensions, native 1:1 scale, and unrestricted zoom headroom
  const metrics4k = core.computeMediaFitMetrics(3840, 2160, 1280, 720);
  assert.ok(metrics4k.baseWidth <= 1216 && metrics4k.baseHeight <= 560);
  assert.ok(metrics4k.nativeScale > 3);
  assert.ok(metrics4k.maxScale >= 12);

  const metricsFallback = core.computeMediaFitMetrics(0, 0, 1280, 720);
  assert.equal(metricsFallback.baseWidth, 760);
  assert.equal(metricsFallback.baseHeight, 480);

  // Cursor-anchored zoom keeps the world coordinate under (focalX, focalY) invariant
  const state0 = { scale: 1, tx: 0, ty: 0 };
  const centerX = 640;
  const centerY = 360;
  const focalX = 820;
  const focalY = 240;
  const zoomed = core.computeZoomAtFocalPoint(state0, 3.5, focalX, focalY, centerX, centerY, 0.25, 16);
  assert.equal(zoomed.scale, 3.5);
  const worldBeforeX = ((focalX - centerX) - state0.tx) / state0.scale;
  const worldBeforeY = ((focalY - centerY) - state0.ty) / state0.scale;
  const worldAfterX = ((focalX - centerX) - zoomed.tx) / zoomed.scale;
  const worldAfterY = ((focalY - centerY) - zoomed.ty) / zoomed.scale;
  assert.ok(Math.abs(worldBeforeX - worldAfterX) < 1e-6);
  assert.ok(Math.abs(worldBeforeY - worldAfterY) < 1e-6);

  // Double-click zooms in when near 1x, and resets cleanly back to fit (1x) when zoomed
  const dblIn = core.computeDoubleClickMediaZoom(state0, focalX, focalY, centerX, centerY, metrics4k);
  assert.ok(dblIn.scale >= 2.5);
  const dblOut = core.computeDoubleClickMediaZoom(dblIn, focalX, focalY, centerX, centerY, metrics4k);
  assert.equal(dblOut.scale, 1);
  assert.equal(dblOut.tx, 0);
  assert.equal(dblOut.ty, 0);
});

test('QR sandboxBridge ignores ISOLATED-world DOM #app element and page-bridge handles react cleanly', async () => {
  const { transformSync } = await import('esbuild');
  const sbTs = fs.readFileSync(
    path.resolve(__dirname, '../src/modules/extension/plugins/quick-reaction/sandboxBridge.ts'),
    'utf8'
  );
  const sbJs = transformSync(sbTs, { loader: 'ts', format: 'cjs', target: 'es2020' }).code;

  function makeEventBus() {
    const listeners = new Map();
    return {
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatchEvent(ev) {
        const list = listeners.get(ev.type) || [];
        for (const fn of list) fn(ev);
      },
      listenerCount(type) {
        return (listeners.get(type) || []).length;
      },
      querySelector() {
        return null;
      },
    };
  }

  class FakeCustomEvent {
    constructor(type, init) {
      this.type = type;
      this.detail = init?.detail;
    }
  }

  // Case 1: Chrome MV3 ISOLATED world on forum.exbo.net where <div id="app"> shadows window.app
  const isolatedDoc = makeEventBus();
  const isolatedExports = {};
  const isolatedCtx = {
    exports: isolatedExports,
    module: { exports: isolatedExports },
    window: null,
    document: isolatedDoc,
    CustomEvent: FakeCustomEvent,
    setTimeout,
    clearTimeout,
  };
  isolatedCtx.window = {
    app: { nodeType: 1, tagName: 'DIV', id: 'app' },
    chrome: { runtime: { id: 'real-chrome-extension-id-123456' } },
    setTimeout,
    clearTimeout,
  };
  vm.runInNewContext(sbJs, isolatedCtx);
  isolatedCtx.module.exports.ensureInPageBridgeIfAppPresent();
  assert.equal(isolatedDoc.listenerCount('fpp-qr:request'), 0);

  // Also ensure even without chrome.runtime.id, a DOM Element window.app never installs bridge
  isolatedCtx.window.chrome = undefined;
  isolatedCtx.module.exports.ensureInPageBridgeIfAppPresent();
  assert.equal(isolatedDoc.listenerCount('fpp-qr:request'), 0);

  // Case 1b: React sandbox (chrome.runtime.id === 'forum-plus-theme-sandbox' + real Flarum mock) DOES install
  isolatedCtx.window.chrome = { runtime: { id: 'forum-plus-theme-sandbox' } };
  isolatedCtx.window.app = {
    forum: { reactions: () => [{ id: () => '89', identifier: () => 'snowman', type: () => 'emoji', enabled: () => true }] },
    session: { user: { id: () => '90412' } },
    store: { getById: () => null },
  };
  isolatedCtx.module.exports.ensureInPageBridgeIfAppPresent();
  assert.equal(isolatedDoc.listenerCount('fpp-qr:request'), 1);

  // Case 2: Page-bridge MAIN world handles get-context (including false userReaction) and react
  const pageBridgeSource = bundleSource('src/page-bridge.js');
  const mainDoc = makeEventBus();
  let currentReaction = false;
  const postModel = {
    id: () => '4789394',
    contentType: () => 'comment',
    canReact: () => true,
    canReply: () => true,
    userReaction: () => currentReaction,
    user: () => ({ id: () => '777' }),
    discussion: () => ({ canReply: () => true }),
    save: async (attrs) => {
      currentReaction = currentReaction === String(attrs.reaction) ? false : String(attrs.reaction);
      // Simulate Flarum Mithril redraw throwing after server save succeeded
      throw new Error('Mithril redraw skipped');
    },
  };
  const mainCtx = {
    window: {
      location: { origin: 'https://forum.exbo.net', href: 'https://forum.exbo.net/d/198440' },
      history: { pushState: () => {}, replaceState: () => {} },
      addEventListener: () => {},
      app: {
        forum: {
          attribute: () => false,
          reactions: () => [{ id: () => '89', identifier: 'snowman', display: () => '⛄', type: () => 'emoji', enabled: () => true }],
        },
        session: { user: { id: () => '90412' } },
        store: {
          getById: (type, id) => (type === 'posts' && String(id) === '4789394' ? postModel : null),
          all: () => [],
        },
      },
    },
    document: mainDoc,
    CustomEvent: FakeCustomEvent,
    setTimeout,
    clearTimeout,
  };
  vm.runInNewContext(pageBridgeSource, mainCtx);

  const responses = [];
  mainDoc.addEventListener('fpp-qr:response', (ev) => {
    responses.push(JSON.parse(ev.detail));
  });

  mainDoc.dispatchEvent(new FakeCustomEvent('fpp-qr:request', {
    detail: JSON.stringify({ requestId: 'ctx-1', action: 'get-context', payload: { postIds: ['4789394'] } }),
  }));
  assert.equal(responses[0].result.ok, true);
  assert.equal(responses[0].result.posts['4789394'].userReaction, null);

  mainDoc.dispatchEvent(new FakeCustomEvent('fpp-qr:request', {
    detail: JSON.stringify({ requestId: 'react-1', action: 'react', payload: { postId: '4789394', reactionId: '89', trigger: 'button' } }),
  }));
  await new Promise((r) => setTimeout(r, 20));
  const reactRes = responses.find((r) => r.requestId === 'react-1');
  assert.equal(reactRes.result.ok, true);
  assert.equal(reactRes.result.action, 'added');
  assert.equal(reactRes.result.nextReactionId, '89');
});

test('forum search uses server relevance and filters author posts by an inclusive date range', async () => {
  const document = new EventTarget();
  document.createElement = () => ({
    content: { querySelectorAll: () => [], textContent: '' },
    set innerHTML(value) { this.content.textContent = value; },
  });
  const location = new URL('https://forum.exbo.net/');
  const discussion = { type: 'discussions', id: '32', attributes: { title: 'Тема' } };
  const posts = ['2026-12-12', '2026-12-11', '2026-12-10'].map((day, i) => ({
    type: 'posts', id: String(i + 100),
    attributes: { createdAt: day + 'T00:00:00Z', number: 10 - i, contentHtml: 'Текст поиска' },
    relationships: { discussion: { data: { id: '32' } } },
  }));
  const calls = [];
  let throttled = false;
  const app = {
    forum: { attribute: () => 'https://forum.exbo.net/api' },
    request: async (request) => {
      calls.push(request);
      if (throttled) {
        request.config({ getResponseHeader: () => '15' });
        throw { status: 429 };
      }
      return request.url.endsWith('/posts')
        ? { data: posts, included: [discussion], links: { next: 'example' } }
        : { data: [discussion], links: {} };
    },
  };
  vm.runInNewContext(bundleSource('src/page-bridge.js'), {
    document, location, URL, CustomEvent, window: { app, history: {}, addEventListener() {}, setTimeout: (callback) => callback() },
  });
  const request = (payload) => new Promise((resolve) => {
    document.addEventListener('fpp-qr:response', ({ detail }) => resolve(JSON.parse(detail).result), { once: true });
    document.dispatchEvent(new CustomEvent('fpp-qr:request', {
      detail: JSON.stringify({ requestId: 'search', action: 'forum-search', payload }),
    }));
  });
  const general = await request({ query: 'запрос' });
  assert.equal(general.rows[0].path, '/d/32');
  assert.equal(calls[0].url, 'https://forum.exbo.net/api/discussions');
  assert.equal(calls[0].params.filter.q, 'запрос');
  const byAuthor = await request({
    author: '@user', query: 'поиска', from: Date.parse('2026-12-11'), until: Date.parse('2026-12-12'),
  });
  assert.equal(calls[1].params.filter.author, 'user');
  assert.equal(calls[1].params.sort, '-createdAt');
  assert.deepEqual(byAuthor.rows.map((row) => row.path), ['/d/32/9']);
  assert.equal(byAuthor.next, null);
  const probe = await request({ author: 'user', until: Date.parse('2026-12-11'), offset: 75, probe: true });
  assert.equal(calls[2].params.page.limit, 1);
  assert.equal(calls[2].params.fields.posts, 'createdAt');
  assert.equal(probe.date, Date.parse('2026-12-12'));

  throttled = true;
  const cached = await request({ author: 'user' });
  assert.equal(cached.ok, true);
  assert.equal(calls.length, 3, 'a date change can reuse the same author page');
  const limited = await request({ author: 'user', offset: 50 });
  assert.equal(limited.ok, false);
  assert.ok(limited.retryAt > Date.now());
  assert.equal(typeof calls[3].errorHandler, 'function');
  assert.equal((await request({ author: 'user', offset: 50 })).retryAt, limited.retryAt);
  assert.equal(calls.length, 4);
});

test('Подсказки ников используют локальные имена для гостя и учитывают лимит каталога после входа', async () => {
  const document = new EventTarget();
  const calls = [];
  const app = {
    session: {},
    forum: { attribute: () => '/api' },
    store: { all: () => ['Other', 'Test', 'myTester'].map(username => ({ data: { attributes: { username } } })) },
    request: async request => {
      calls.push(request);
      if (calls.length > 1) {
        request.config({ getResponseHeader: () => '30' });
        throw { status: 429 };
      }
      const users = ['Tester', 'test', 'bad test', 'unrelated', 'Test1', 'Test2', 'Test3', 'Test4', 'Test5'];
      return { data: users.map(username => ({ type: 'users', attributes: { username } })) };
    },
  };
  vm.runInNewContext(bundleSource('src/page-bridge.js'), {
    document, location: new URL('https://forum.exbo.net/'), URL, CustomEvent,
    window: { app, history: {}, addEventListener() {} },
  });
  const suggest = prefix => new Promise(resolve => {
    document.addEventListener('fpp-qr:response', ({ detail }) => resolve(JSON.parse(detail).result), { once: true });
    document.dispatchEvent(new CustomEvent('fpp-qr:request', {
      detail: JSON.stringify({ requestId: 'nick', action: 'forum-search-users', payload: { prefix } }),
    }));
  });
  assert.deepEqual((await suggest('@Te')).rows.map(row => row.author), ['Test', 'myTester']);
  app.session.user = { id: () => '1' };
  for (const prefix of ['@T', 'T e', 'T,e', '@@Test']) assert.equal((await suggest(prefix)).ok, false);
  assert.equal(calls.length, 0);
  const signedIn = await suggest('@TEST');
  assert.deepEqual(signedIn.rows.map(row => row.author), ['test', 'Tester', 'Test1', 'Test2', 'Test3', 'Test4']);
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].url, 'https://forum.exbo.net/api/users');
  assert.equal(calls[0].params.filter.q, 'TEST');
  assert.equal((await suggest('Tes')).local, true);
  assert.deepEqual((await suggest('Test')).rows.map(row => row.author), ['Test', 'myTester']);
  assert.equal(calls.length, 2, 'при ограничении частоты запросов используем загруженные имена');
});

test('Лента повторно запрашивает запоздавшие даты один раз и только для оставшихся строк на видимой вкладке', async () => {
  const document = new EventTarget();
  document.querySelector = () => null;
  document.querySelectorAll = () => [{ key: '1' }, { key: '2' }, { key: '3' }];
  const timers = [];
  const requests = [];
  const iso = '2026-12-01T10:00:00Z';
  let updates = 0;
  const ctx = vm.createContext({
    document, queueMicrotask, window: { setTimeout: fn => timers.push(fn) },
    settings: { ui: { localTimeAndAgeEnabled: true } }, isForumPlusActive: () => true,
    threadCreatedCache: {}, readFlarumInitialPayload: () => null, getFeedItemMeta: item => item,
    applyDiscussionFeedFilter: () => { updates++; },
    requestForumRead: async (action, { ids }) => {
      assert.equal(action, 'feed-discussion-dates');
      requests.push([...ids]);
      return { ok: true, rows: requests.length === 2 ? { 1: iso } : {} };
    },
  });
  vm.runInContext(fs.readFileSync(new URL('../src/modules/extension/content/thread-tracking-and-timestamps.ts', import.meta.url), 'utf8'), ctx);
  for (const id of ['1', '2', '3', '4']) ctx.getDiscussionCreatedIso(id);
  await new Promise(setImmediate);
  assert.equal(timers.length, 1);
  ctx.getDiscussionCreatedIso('1');
  ctx.threadCreatedCache['3'] = iso;
  document.hidden = true;
  timers.shift()();
  await new Promise(setImmediate);
  assert.deepEqual(requests, [['1', '2', '3', '4']]);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  await new Promise(setImmediate);
  assert.deepEqual(requests[1], ['1', '2']);
  assert.equal(ctx.getDiscussionCreatedIso('1'), iso);
  assert.equal(ctx.getDiscussionCreatedIso('2'), '');
  assert.equal(updates, 1);
  await new Promise(setImmediate);
  assert.equal(requests.length, 2);
  assert.equal(timers.length, 0, 'отсутствие модели не запускает бесконечные повторы');
  document.hidden = true;
  document.querySelectorAll = () => [{ key: '5' }];
  ctx.getDiscussionCreatedIso('5');
  await new Promise(setImmediate);
  assert.equal(requests.length, 2, 'скрытая вкладка не запрашивает новые даты');
  ctx.settings.ui.localTimeAndAgeEnabled = false;
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  await new Promise(setImmediate);
  assert.equal(requests.length, 2, 'отложенная работа отменяется после отключения модуля');
});

// Все сообщения принадлежат одной теме. Тест передаёт структуру фрагмента
// отдельно от HTML, чтобы не подменять браузерный парсер регулярными выражениями.
function forumPostSearchFixture(rows, pageSize = rows.length) {
  const document = new EventTarget();
  let now = Date.now();
  class SearchClock extends Date { static now() { return now; } }
  const fragments = new Map();
  document.createElement = () => ({
    set innerHTML(html) { this.content = fragments.get(html); },
  });
  const imageSrc = 'https://forum-cdn.exbo.net/shot.png';
  const linkHref = 'https://example.org/';
  const img = { className: 'FoFUpload--Upl-Image-Preview', closest: () => null, getAttribute: key => key === 'src' ? imageSrc : null };
  const link = { className: '', textContent: 'Источник', closest: () => null, getAttribute: key => key === 'href' ? linkHref : null };
  const posts = rows.map(({ number, text, image, url, hidden, other, day = 12 }, i) => {
    const contentHtml = '<p data-post="' + i + '">' + text +
      (image ? '<img class="' + img.className + '" src="' + imageSrc + '">' : '') +
      (url ? ' <a href="' + linkHref + '">Источник</a>' : '') + '</p>';
    fragments.set(contentHtml, {
      textContent: text + (url ? ' Источник' : ''),
      querySelectorAll: selector => selector === 'img' && image ? [img] : selector === 'a[href]' && url ? [link] : [],
    });
    return {
      type: 'posts', id: String(100 + i),
      attributes: { number, contentHtml, isHidden: Boolean(hidden), createdAt: '2026-12-' + day + 'T00:00:00Z' },
      relationships: { discussion: { data: { id: '32' } }, user: { data: { id: other ? '2' : '1' } } },
    };
  });
  const included = [
    { type: 'discussions', id: '32', attributes: { title: 'Новая броня' } },
    { type: 'users', id: '1', attributes: { username: 'Tester' } },
    { type: 'users', id: '2', attributes: { username: 'Other' } },
  ];
  const calls = [];
  const location = new URL('https://forum.exbo.net/');
  const app = {
    forum: { attribute: () => '/api' },
    request: async request => {
      calls.push(request);
      const { offset, limit } = request.params.page;
      const data = posts.slice(offset, offset + Math.min(limit, pageSize));
      return { data, included, links: { next: offset + data.length < posts.length ? 'next' : null } };
    },
  };
  vm.runInNewContext(bundleSource('src/page-bridge.js'), {
    document, location, URL, CustomEvent, Date: SearchClock, window: { app, history: {}, addEventListener() {}, setTimeout: fn => fn() },
  });
  const search = payload => new Promise(resolve => {
    document.addEventListener('fpp-qr:response', ({ detail }) => resolve(JSON.parse(detail).result), { once: true });
    document.dispatchEvent(new CustomEvent('fpp-qr:request', {
      detail: JSON.stringify({ requestId: 'filter', action: 'forum-search', payload }),
    }));
  });
  return { search, calls, posts, advance(ms) { now += ms; } };
}

test('Обновление общего поиска учитывает новые сообщения и сбрасывает старые смещения страниц и дат', async () => {
  const { search, calls, posts, advance } = forumPostSearchFixture([
    { number: 4, text: 'Новый пост', day: 14 },
    { number: 3, text: 'Пост с фото', image: true, day: 13 },
    { number: 2, text: 'Второй пост', day: 12 },
    { number: 1, text: 'Первый пост', day: 11 },
  ], 2);
  const fresh = posts.shift();
  const filters = { keywords: 'пост' };
  const probe = { ...filters, until: Date.parse('2026-12-14'), probe: true, offset: 2 };
  const numbers = async payload => (await search(payload)).rows.map(row => row.number);
  assert.deepEqual(await numbers(filters), [3, 2]);
  assert.deepEqual(await numbers({ ...filters, offset: 2 }), [1]);
  assert.equal((await search(probe)).date, Date.parse('2026-12-11'));
  await search({ author: 'Tester' });
  advance(1000);
  assert.deepEqual(await numbers({ ...filters, images: true }), [3]);
  assert.equal(calls.length, 4, 'быстрая смена фильтров повторно использует первую страницу');
  posts.unshift(fresh);
  advance(15000);
  assert.deepEqual(await numbers({ keywords: 'новый' }), [4]);
  assert.deepEqual(await numbers({ ...filters, offset: 2 }), [2, 1]);
  assert.equal((await search(probe)).date, Date.parse('2026-12-12'));
  await search({ author: 'Tester' });
  assert.equal(calls.length, 7, 'обновление общего поиска сохраняет кеш поиска по автору');
});

test('Поиск проверяет ключевые слова и вложения в одном сообщении при всех комбинациях И и ИЛИ', async () => {
  const { search, calls } = forumPostSearchFixture([
    { number: 11, text: 'Новая броня и перезарядка', image: true, url: true },
    { number: 10, text: 'Перезарядил. НОВАЯ БРОНЯ', image: true },
    { number: 9, text: 'Новая броня при ПЕРЕЗАРЯДКЕ' },
    { number: 8, text: 'Перезарядка', image: true, url: true },
    { number: 7, text: 'Новая броня', image: true },
    { number: 6, text: 'перезарядил', url: true },
    { number: 5, text: 'НОВАЯ БРОНЯ' },
    { number: 4, text: 'Описание', image: true, url: true },
    { number: 3, text: 'Снимок', image: true },
    { number: 2, text: 'Инструкция', url: true },
    { number: 1, text: 'Броня новая' },
  ]);
  const keywords = ' переЗАРЯ, новая   броня , , перезаря, НОВАЯ БРОНЯ,';
  const media = { images: true, links: true };
  const both = { keywords, ...media };
  for (const [filters, expected] of [
    [{ keywords }, [11, 10, 9, 8, 7, 6, 5]],
    [{ keywords, keywordMode: 'and' }, [11, 10, 9]],
    [{ keywords, keywordMode: 'and', contentMode: 'and', filterMode: 'or' }, [11, 10, 9]],
    [{ images: true }, [11, 10, 8, 7, 4, 3]],
    [{ links: true }, [11, 8, 6, 4, 2]],
    [media, [11, 10, 8, 7, 6, 4, 3, 2]],
    [{ ...media, contentMode: 'and' }, [11, 8, 4]],
    [{ ...media, keywords: ' , , ', keywordMode: 'or', filterMode: 'and' }, [11, 10, 8, 7, 6, 4, 3, 2]],
    [{ ...media, keywords: ' , , ', keywordMode: 'and', filterMode: 'or' }, [11, 10, 8, 7, 6, 4, 3, 2]],
    [both, [11, 10, 8, 7, 6]],
    [{ ...both, keywordMode: 'or',  contentMode: 'or',  filterMode: 'and' }, [11, 10, 8, 7, 6]],
    [{ ...both, keywordMode: 'or',  contentMode: 'and', filterMode: 'and' }, [11, 8]],
    [{ ...both, keywordMode: 'and', contentMode: 'or',  filterMode: 'and' }, [11, 10]],
    [{ ...both, keywordMode: 'and', contentMode: 'and', filterMode: 'and' }, [11]],
    [{ ...both, keywordMode: 'or',  contentMode: 'or',  filterMode: 'or' }, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]],
    [{ ...both, keywordMode: 'or',  contentMode: 'and', filterMode: 'or' }, [11, 10, 9, 8, 7, 6, 5, 4]],
    [{ ...both, keywordMode: 'and', contentMode: 'or',  filterMode: 'or' }, [11, 10, 9, 8, 7, 6, 4, 3, 2]],
    [{ ...both, keywordMode: 'and', contentMode: 'and', filterMode: 'or' }, [11, 10, 9, 8, 4]],
  ]) {
    const page = await search(filters);
    assert.equal(page.ok, true, JSON.stringify(filters));
    assert.deepEqual(page.rows.map(row => row.path), expected.map(number => '/d/32/' + number), JSON.stringify(filters));
  }
  assert.equal((await search({ keywords: ', , ', keywordMode: 'and' })).ok, false);
  assert.equal(calls.length, 1, 'режимы меняются локально на той же странице сообщений');
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].url, 'https://forum.exbo.net/api/posts');
  assert.equal(calls[0].params.sort, '-createdAt');
  assert.deepEqual({ ...calls[0].params.filter }, { type: 'comment' });
});

test('Поиск с ИЛИ сохраняет автора, даты и основной запрос, не возвращает скрытые посты и ссылки на тему', async () => {
  const { search, calls } = forumPostSearchFixture([
    { number: 9, text: 'Ствол', url: true, day: 13 },
    { number: 8, text: 'Ствол', url: true, other: true },
    { number: 7, text: 'Ствол', url: true, hidden: true },
    { text: 'Ствол', url: true },
    { number: 6, text: 'Огонь', url: true },
    { number: 5, text: 'Ствол и огонь' },
    { number: 4, text: 'Ствол и огонь на поражение' },
    { number: 3, text: 'Ствол', url: true },
    { number: 2, text: 'Ствол и огонь на поражение', day: 11 },
  ]);
  for (const author of ['Tester', '@Tester']) {
    const page = await search({
      author, query: 'ствол', keywords: 'огонь, на поражение', keywordMode: 'and', links: true, filterMode: 'or',
      from: Date.parse('2026-12-12'), until: Date.parse('2026-12-13'),
    });
    assert.equal(page.ok, true);
    assert.deepEqual(page.rows.map(row => row.path), ['/d/32/4', '/d/32/3']);
  }
  assert.equal(calls.length, 1);
  assert.equal(calls[0].params.filter.author, 'Tester');
  assert.equal(calls[0].params.filter.q, undefined);
});

test('Поиск без автора учитывает период и продолжает с позиции в исходной выдаче после пустой страницы', async () => {
  const { search, calls } = forumPostSearchFixture([
    { number: 5, text: 'Детали', day: 14 },
    { number: 4, text: 'Пример', day: 13 },
    { number: 3, text: 'Деталь', day: 12 },
    { number: 2, text: 'Детали', day: 11 },
    { number: 1, text: 'Детали', day: 10 },
  ], 2);
  const filters = { keywords: 'детал', from: Date.parse('2026-12-12'), until: Date.parse('2026-12-14') };
  const first = await search(filters);
  assert.deepEqual(first.rows, []);
  assert.equal(first.next, 2);
  const last = await search({ ...filters, offset: first.next });
  assert.deepEqual(last.rows.map(row => row.path), ['/d/32/3']);
  assert.equal(last.next, null, 'достигнута нижняя граница дат');
  const probe = await search({ ...filters, offset: 2, probe: true });
  assert.equal(probe.date, Date.parse('2026-12-12'));
  assert.equal(calls.at(-1).params.page.limit, 1);
  assert.ok(calls.every(call => call.url.endsWith('/posts') && call.params.filter.author === undefined));
});

test('forum date search jumps over newer pages, resumes long searches and stops when cancelled', async () => {
  const source = fs.readFileSync(new URL('../src/modules/extension/content/forum-search-and-live-thread.ts', import.meta.url), 'utf8');
  const ctx = vm.createContext({ document: new EventTarget() });
  vm.runInContext(source, ctx);
  const query = { author: 'user', until: Date.parse('2026-10-12') };
  const probes = [];
  const pages = [];
  ctx.requestForumRead = async (_action, { offset, probe }) => {
    if (probe) {
      probes.push(offset);
      return { ok: true, date: offset < 6312 ? query.until + 1000 : query.until - 1000 };
    }
    pages.push(offset);
    return offset === 6300
      ? { ok: true, rows: [{ path: '/d/32/5' }], next: null }
      : { ok: true, rows: [], next: offset + 50, newer: true };
  };
  let results = await ctx.findForumSearchPage(query, { offset: 0, scanned: 0 }, () => true, () => {});
  assert.ok(results.next.seek, 'resume date probes across batches');
  for (let batch = 1; batch < ctx.forumSearchBatchLimit && results.next; batch++) {
    results = await ctx.findForumSearchPage(query, results.next, () => true, () => {});
  }
  assert.deepEqual(pages, [0, 6300]);
  assert.ok(probes.length <= 14);
  assert.equal(results.rows[0].path, '/d/32/5');
  assert.equal(results.next, null);

  ctx.requestForumRead = async (_action, { offset }) => offset
    ? { ok: true, rows: [{ path: '/d/32/22' }], next: null }
    : { ok: true, rows: [], next: 50 };
  for (const filters of [{ keywords: 'образец' }, { images: true }, { links: true }]) {
    const found = await ctx.findForumSearchPage(filters, { offset: 0, scanned: 0 }, () => true, () => {});
    assert.equal(found.rows[0].path, '/d/32/22', 'поиск без автора пропускает пустую страницу');
  }

  ctx.requestForumRead = async (_action, { offset }) => ({ ok: true, rows: [], next: offset + 50 });
  const paused = await ctx.findForumSearchPage(query, { offset: 0 }, () => true, () => {});
  assert.equal(paused.next.offset, 200);

  const offsets = [];
  let release;
  let current = true;
  ctx.requestForumRead = (_action, { offset }) => {
    offsets.push(offset);
    return new Promise((resolve) => { release = resolve; });
  };
  const progress = [];
  const pending = ctx.findForumSearchPage(query, { offset: 0, scanned: 0 }, () => current, (...step) => progress.push(step));
  assert.deepEqual(progress, [[false, 1]]);
  current = false;
  release({ ok: true, rows: [], next: 120 });
  assert.equal(await pending, null);
  assert.deepEqual(progress, [[false, 1]], 'cancelled requests must not report additional progress');
  assert.deepEqual(offsets, [0]);
});

test('forum search ships in every build and can be turned off in settings', () => {
  const root = path.resolve(__dirname, '..');
  const contentFor = (options) => buildBundles(root, options).find((bundle) => bundle.out === 'src/content.js').contents;
  assert.match(contentFor(), /settings\.ui\.forumSearchEnabled/);
  assert.doesNotMatch(contentFor(), /__FP_TEST_BUILD__/);
  assert.doesNotMatch(contentFor({ test: true }), /__FP_TEST_BUILD__/);
  assert.equal(core.DEFAULT_UI_CONFIG.forumSearchEnabled, true);
  assert.equal(core.normalizeUiConfig({}).forumSearchEnabled, true);
  assert.equal(core.normalizeUiConfig({ forumSearchEnabled: false }).forumSearchEnabled, false);
  assert.equal(core.normalizeUiConfig({ forumSearchEnabled: 'off' }).forumSearchEnabled, true);
  assert.equal(core.NEW_FEATURE_BADGES['f-forum-search'].tab, 'features');
});

test('a hung forum search request times out and does not block the next search', async () => {
  const document = new EventTarget();
  document.createElement = () => ({
    content: { querySelectorAll: () => [], textContent: '' },
    set innerHTML(value) { this.content.textContent = value; },
  });
  const location = new URL('https://forum.exbo.net/');
  let now = 1_000_000;
  let calls = 0;
  let xhrTimeout = 0;
  let release;
  const app = {
    forum: { attribute: () => 'https://forum.exbo.net/api' },
    request: (request) => {
      calls++;
      const xhr = { status: 0, getResponseHeader: () => null, timeout: 0 };
      request.config(xhr);
      xhrTimeout = xhr.timeout;
      if (calls === 1) return new Promise((resolve) => { release = resolve; });
      return Promise.resolve({ data: [], included: [], links: {} });
    },
  };
  vm.runInNewContext(bundleSource('src/page-bridge.js'), {
    document, location, URL, CustomEvent,
    Date: class extends Date { static now() { return now; } },
    window: { app, history: {}, addEventListener() {}, setTimeout: (callback) => callback() },
  });
  let requestId = 0;
  const request = (payload) => new Promise((resolve) => {
    const id = 'hung-' + ++requestId;
    const onResponse = ({ detail }) => {
      const response = JSON.parse(detail);
      if (response.requestId !== id) return;
      document.removeEventListener('fpp-qr:response', onResponse);
      resolve(response.result);
    };
    document.addEventListener('fpp-qr:response', onResponse);
    document.dispatchEvent(new CustomEvent('fpp-qr:request', {
      detail: JSON.stringify({ requestId: id, action: 'forum-search', payload }),
    }));
  });
  const hung = request({ query: 'запрос' });
  await new Promise(setImmediate);
  assert.equal(calls, 1, 'the first request hangs waiting for the server');
  assert.equal(xhrTimeout, 15000, 'the bridge request gets an XHR timeout');
  const busy = await request({ query: 'запрос' });
  assert.deepEqual({ ok: busy.ok, busy: busy.busy }, { ok: false, busy: true });
  assert.equal(calls, 1, 'a parallel request is rejected while the first one is still fresh');
  now += 15001;
  const resumed = await request({ query: 'запрос' });
  assert.equal(calls, 2, 'a request hung past the timeout is replaced by a new one');
  assert.equal(resumed.ok, true);
  release({ data: [], included: [], links: {} });
  await hung;
});

test('thread post pages are scoped to the current topic and can jump to an unloaded post', async () => {
  const document = new EventTarget();
  const location = new URL('https://forum.exbo.net/d/32-topic/311');
  const calls = [];
  const jumps = [];
  const app = {
    forum: { attribute: () => '/api' },
    current: { get: () => ({
      discussion: { id: () => '32' },
      goToNumber: async (number) => jumps.push(number),
    }) },
    request: async ({ params }) => {
      calls.push(params);
      const end = params.page.offset > 0;
      const post = (number, isHidden) => ({
        type: 'posts', id: String(100 + number),
        attributes: { number, contentHtml: '<img src="/image.png">', isHidden },
        relationships: { user: { data: { id: '18' } } },
      });
      return {
        data: end ? [post(300)] : [post(2), post(3, true)],
        included: [{ type: 'users', id: '18', attributes: { username: 'Author' } }],
        links: end ? {} : { next: 'next-page' },
      };
    },
  };
  vm.runInNewContext(bundleSource('src/page-bridge.js'), {
    document, location, URL, CustomEvent, window: { app, history: {}, addEventListener() {}, setTimeout: (callback) => callback() },
  });
  const request = (action, payload) => new Promise((resolve) => {
    document.addEventListener('fpp-qr:response', ({ detail }) => resolve(JSON.parse(detail).result), { once: true });
    document.dispatchEvent(new CustomEvent('fpp-qr:request', {
      detail: JSON.stringify({ requestId: 'thread', action, payload }),
    }));
  });
  const first = await request('thread-post-page', { id: '32', offset: 0 });
  assert.equal(calls[0].filter.discussion, '32');
  assert.equal(calls[0].sort, 'number');
  assert.equal(first.next, 2);
  assert.deepEqual(first.rows.map((row) => [row.number, row.author]), [[2, 'Author']]);
  const last = await request('thread-post-page', { id: '32', offset: first.next });
  assert.equal(last.next, null);
  assert.equal(last.rows[0].number, 300);
  assert.equal((await request('thread-post-page', { id: '99', offset: 0 })).ok, false);
  assert.equal(calls.length, 2);
  assert.equal((await request('thread-post-jump', { id: '32', number: 2 })).ok, true);
  assert.deepEqual(jumps, [2]);
});

test('thread gallery shows progress and adds new pages while the same modal stays open', async () => {
  const content = new URL('../src/modules/extension/content/', import.meta.url);
  const read = (file) => fs.readFileSync(new URL(file, content), 'utf8');
  class GalleryElement extends EventTarget {
    hidden = true;
    children = [];
    attrs = new Map();
    style = { setProperty() {}, removeProperty() {} };
    set innerHTML(_value) { this.children = []; }
    setAttribute(name, value) { this.attrs.set(name, value); }
    getAttribute(name) { return this.attrs.get(name); }
    removeAttribute(name) { this.attrs.delete(name); }
    append(...children) { this.children.push(...children); }
    appendChild(child) { this.append(child); }
    focus() {}
  }
  const elements = new Map();
  const modal = new GalleryElement();
  modal.querySelector = (selector) => {
    if (!elements.has(selector)) elements.set(selector, new GalleryElement());
    return elements.get(selector);
  };
  const document = new EventTarget();
  document.createElement = (tag) => tag === 'template' ? {
    content: {},
    set innerHTML(value) { this.content.src = value; },
  } : new GalleryElement();
  const requests = [];
  const timers = new Map();
  let nextTimer = 0;
  let now = Date.now();
  const ctx = vm.createContext({
    document, galleryModal: modal, knownOpByThread: {},
    Date: class extends Date { static now() { return now; } },
    mediaLightbox: { hidden: true },
    applyExtensionThemeAttrs() {},
    window: {
      location: { pathname: '/d/32/311' },
      setTimeout(fn) { timers.set(++nextTimer, fn); return nextTimer; },
      clearTimeout(timer) { timers.delete(timer); },
    },
    requestForumRead(action, payload) {
      return new Promise((resolve) => requests.push({ action, payload, resolve }));
    },
  });
  vm.runInContext(read('shared-state-and-hooks.ts').match(/var (?:openThreadGalleryHook|syncThreadGalleryHook) = null;/g).join('\n'), ctx);
  vm.runInContext(read('thread-posts-and-hero-bar.ts'), ctx);
  vm.runInContext('(function () {\n' + read('theme-panel/thread-gallery-modal.ts') + '\n})();', ctx);
  ctx.collectThreadGalleryImages = () => [];
  ctx.collectPostGalleryImages = (body, post) => [{ ...post, src: body.src }];
  ctx.syncDiscussionHeroBar = () => {};
  const index = vm.runInContext("threadPostIndex = { id: '32', me: '', offset: 0, scanned: 0, posts: new Map() };", ctx);
  const progress = elements.get('[data-gal-progress]');
  const grid = elements.get('[data-gal-grid]');
  const flush = () => new Promise(setImmediate);
  const page = (number, scanned, next) => ({
    ok: true, rows: [{ id: String(number), number, author: 'user', html: '/image-' + number + '.png' }],
    scanned, lastNumber: number, total: 311, next,
  });

  ctx.openThreadGalleryHook([], index);
  assert.equal(modal.hidden, false);
  assert.equal(progress.hidden, false);
  assert.equal(progress.getAttribute('aria-valuenow'), undefined);
  requests[0].resolve(page(2, 50, 50));
  await flush();
  assert.equal(requests[1].payload.offset, 50);
  assert.equal(progress.getAttribute('aria-valuenow'), '16');
  assert.equal(grid.children.length, 1);
  requests[1].resolve({ ok: false, retryAt: now + 30000 });
  await flush();
  assert.equal(grid.children.length, 1);
  assert.equal(progress.hidden, false);
  assert.equal(progress.getAttribute('aria-valuenow'), '16');
  assert.match(elements.get('[data-gal-sub]').textContent, /продолжится автоматически/);
  now += 30000;
  Array.from(timers.values())[0]();
  assert.equal(requests[2].payload.offset, 50);
  requests[2].resolve(page(311, 311, null));
  await flush();
  assert.equal(modal.hidden, false);
  assert.equal(progress.hidden, true);
  assert.equal(grid.children.length, 2);

  Array.from(timers.values())[0]();
  assert.equal(requests[3].payload.offset, 311);
  requests[3].resolve(page(312, 312, null));
  await flush();
  assert.equal(grid.children.length, 3);

  Array.from(timers.values())[0]();
  requests[4].resolve({ ok: false, temporary: false });
  await flush();
  const retry = elements.get('[data-gal-retry]');
  assert.equal(retry.hidden, false);
  retry.dispatchEvent(new Event('click'));
  assert.equal(requests[5].payload.offset, 312);
  requests[5].resolve(page(313, 313, null));
  await flush();
  assert.equal(retry.hidden, true);
  assert.equal(grid.children.length, 4);
  elements.get('[data-gal-close]').dispatchEvent(new Event('click'));
  assert.equal(timers.size, 0);
  assert.equal(grid.children.length, 0);

  // Closing mid-scan finishes the current page and defers the next one until reopening.
  ctx.openThreadGalleryHook([], index);
  elements.get('[data-gal-close]').dispatchEvent(new Event('click'));
  requests[6].resolve(page(314, 314, 314));
  await flush();
  assert.equal(requests.length, 7);
  assert.equal(grid.children.length, 0);
  ctx.openThreadGalleryHook([], index);
  assert.equal(requests[7].payload.offset, 314);
  requests[7].resolve(page(315, 315, null));
  await flush();
  assert.equal(grid.children.length, 6);
  elements.get('[data-gal-close]').dispatchEvent(new Event('click'));
});

test('live refresh appends posts and refreshes the reply list on originals already in the stream', async () => {
  const document = new EventTarget();
  document.querySelectorAll = () => [{ getAttribute: () => '8' }];
  const location = new URL('https://forum.exbo.net/d/32');
  const history = { pushState() {}, replaceState() {} };
  const loaded = [];
  const refreshed = [];
  let number = 12;
  let streamCount = 12;
  let redraws = 0;
  const stream = {
    discussion: { id: () => '32', lastPostNumber: () => number },
    visibleEnd: 12, count: () => streamCount, viewingEnd: () => stream.visibleEnd === streamCount,
    loadRange: async (from, to) => { loaded.push([from, to]); },
  };
  const app = {
    current: { get: () => stream },
    forum: { attribute: () => 'https://forum.exbo.net/api' },
    request: async ({ url, params }) => {
      if (url.endsWith('/posts')) {
        assert.equal(params.filter.id, '8', 'only loaded original posts are refreshed');
        assert.match(params.include, /mentionedBy\.user/);
        return { data: [{ type: 'posts', id: '8' }] };
      }
      return {
        data: { attributes: { lastPostNumber: 14 }, relationships: { posts: { data: [] } } },
        included: [{
          type: 'posts', id: '14', attributes: { number: 14 },
          relationships: { mentionsPosts: { data: [{ id: '8' }, { id: '9' }] } }
        }]
      };
    },
    store: { pushPayload(payload) {
      if (Array.isArray(payload.data)) refreshed.push(...payload.data.map(post => post.id));
      else { number = 14; streamCount = 14; }
    } },
  };
  vm.runInNewContext(bundleSource('src/page-bridge.js'), {
    document, location, URL, CustomEvent,
    window: { app, history, addEventListener() {}, m: { redraw() { redraws++; } } },
  });
  const result = await new Promise((resolve) => {
    document.addEventListener('fpp-qr:response', ({ detail }) => resolve(JSON.parse(detail).result), { once: true });
    document.dispatchEvent(new CustomEvent('fpp-qr:request', {
      detail: JSON.stringify({ requestId: 'refresh', action: 'refresh-discussion', payload: { id: '32' } }),
    }));
  });
  assert.equal(result.ok, true);
  assert.deepEqual(loaded, [[12, 14]]);
  assert.equal(stream.visibleEnd, 14);
  assert.deepEqual(refreshed, ['8']);
  assert.equal(redraws, 1);
});

test('content.js captures rich post as PNG (clipboard, download & toDataURL fallbacks, pop button)', async () => {
  const contentSource = bundleSource('src/content.js');

  const makeEl = (tag) => {
    const classes = new Set();
    const children = [];
    const listeners = {};
    const attrs = {};
    const el = {
      nodeType: 1,
      tagName: String(tag || 'DIV').toUpperCase(),
      style: { setProperty() {}, removeProperty() {}, getPropertyValue() { return ''; } },
      dataset: {},
      children,
      childNodes: children,
      isConnected: true,
      parentNode: null,
      get parentElement() { return el.parentNode && el.parentNode.nodeType === 1 ? el.parentNode : null; },
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        contains: (c) => classes.has(c),
        toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
      },
      setAttribute(k, v) {
        attrs[k] = String(v);
        if (k === 'class') {
          classes.clear();
          String(v).split(/\s+/).filter(Boolean).forEach((x) => classes.add(x));
        }
        if (k === 'id') el.id = String(v);
      },
      getAttribute(k) { return attrs[k] ?? null; },
      hasAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k); },
      removeAttribute(k) { delete attrs[k]; },
      appendChild(c) { c.parentNode = el; children.push(c); return c; },
      append(...nodes) {
        nodes.forEach((n) => (typeof n === 'string' ? children.push({ nodeType: 3, nodeValue: n, parentNode: el }) : el.appendChild(n)));
      },
      prepend(...nodes) {
        nodes.slice().reverse().forEach((n) => { n.parentNode = el; children.unshift(n); });
      },
      insertBefore(c, ref) {
        c.parentNode = el;
        const i = children.indexOf(ref);
        if (i >= 0) children.splice(i, 0, c);
        else children.push(c);
        return c;
      },
      insertAdjacentElement(pos, node) {
        if (el.parentNode && pos === 'afterend') {
          const i = el.parentNode.children.indexOf(el);
          el.parentNode.children.splice(i + 1, 0, node);
          node.parentNode = el.parentNode;
        }
        return node;
      },
      remove() {
        if (el.parentNode) {
          const i = el.parentNode.children.indexOf(el);
          if (i >= 0) el.parentNode.children.splice(i, 1);
          el.parentNode = null;
        }
      },
      contains(target) {
        if (target === el) return true;
        return children.some((c) => c === target || (c.contains && c.contains(target)));
      },
      matches(sel) {
        return sel.split(',').some((raw) => {
          const s = raw.trim();
          if (!s) return false;
          if (s.startsWith('.')) return classes.has(s.slice(1).split(/[\s.:[\]]/)[0]);
          if (s.startsWith('#')) return el.id === s.slice(1);
          return el.tagName.toLowerCase() === s.toLowerCase();
        });
      },
      addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
      removeEventListener(t, fn) { listeners[t] = (listeners[t] || []).filter((x) => x !== fn); },
      dispatchEvent(ev) { (listeners[ev.type] || []).forEach((fn) => fn(ev)); },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
        const matchOne = (node, s) => {
          if (!node || node.nodeType !== 1) return false;
          const clean = s.replace(/^:scope\s*>\s*/, '');
          if (clean.includes(' ')) {
            const segs = clean.split(/\s+/);
            return matchOne(node, segs[segs.length - 1]);
          }
          if (clean.startsWith('.')) return node.classList && node.classList.contains(clean.slice(1).split(/[\s.:[\]]/)[0]);
          if (clean.startsWith('#')) return node.id === clean.slice(1);
          if (clean === '[data-shot-lbl]') return node.hasAttribute('data-shot-lbl');
          if (clean.startsWith('[') && clean.endsWith(']')) return node.hasAttribute(clean.slice(1, -1).split('=')[0]);
          return node.tagName && node.tagName.toLowerCase() === clean.toLowerCase();
        };
        const walk = (node, directOnly) => {
          for (const ch of (node.children || [])) {
            if (parts.some((p) => matchOne(ch, p))) out.push(ch);
            if (!directOnly) walk(ch, false);
          }
        };
        const directOnly = parts.every((p) => p.startsWith(':scope >'));
        walk(el, directOnly);
        return out;
      },
      closest(sel) {
        let cur = el;
        while (cur && cur.nodeType === 1) {
          if (cur.matches(sel)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      getBoundingClientRect() { return { top: 0, left: 0, width: 100, height: 30, right: 100, bottom: 30 }; },
      get innerHTML() { return el._innerHTML || ''; },
      set innerHTML(v) { el._innerHTML = String(v); },
      get textContent() {
        return el._text !== undefined
          ? el._text
          : children.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
      },
      set textContent(v) { el._text = String(v); },
      get className() { return Array.from(classes).join(' '); },
      set className(v) {
        classes.clear();
        String(v).split(/\s+/).filter(Boolean).forEach((x) => classes.add(x));
      },
    };
    return el;
  };

  const doc = makeEl('document');
  doc.body = makeEl('body');
  doc.head = makeEl('head');
  doc.documentElement = makeEl('html');
  doc.appendChild(doc.documentElement);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  let forceNullToBlob = false;
  const downloads = [];
  const drawnEntries = [];
  doc.createElement = (t) => {
    const e = makeEl(t);
    if (t === 'a') {
      e.click = () => downloads.push({ href: e.href, download: e.download });
    }
    if (t === 'canvas') {
      e.width = 0;
      e.height = 0;
      e.getContext = () => {
        const cCtx = {
          fillStyle: '',
          strokeStyle: '',
          lineWidth: 1,
          font: '',
          textAlign: 'left',
          textBaseline: 'alphabetic',
          globalAlpha: 1,
          save() {},
          restore() {},
          scale() {},
          beginPath() {},
          moveTo() {},
          lineTo() {},
          arc() {},
          quadraticCurveTo() {},
          closePath() {},
          fill() {},
          stroke() {},
          fillRect() {},
          clip() {},
          drawImage() {},
          createLinearGradient() { return { addColorStop() {} }; },
          measureText(str) { return { width: String(str || '').length * 7 }; },
          fillText(txt) { drawnEntries.push({ text: String(txt || ''), fillStyle: cCtx.fillStyle, font: cCtx.font }); },
        };
        return cCtx;
      };
      e.toBlob = (cb) => cb(forceNullToBlob ? null : new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' }));
      e.toDataURL = () => 'data:image/png;base64,iVBORw0KGgo=';
    }
    return e;
  };
  doc.createTextNode = (t) => ({ nodeType: 3, nodeValue: String(t) });
  doc.getElementById = (id) => {
    let found = null;
    const walk = (n) => {
      for (const c of (n.children || [])) {
        if (c.id === id) found = c;
        walk(c);
      }
    };
    walk(doc);
    return found;
  };

  let shouldRejectClipboard = false;
  const clipboardWrites = [];
  const storage = {
    forumPlusOnboardingPending: 'complete',
    fpp_enabled_modules: { 'true-ignore': false, 'thread-preview': false, 'exbo-quick-reaction': false },
  };
  const win = {
    location: { host: 'forum.exbo.net', origin: 'https://forum.exbo.net', pathname: '/d/198484-test/12', href: 'https://forum.exbo.net/d/198484-test/12' },
    history: { pushState() {}, replaceState() {} },
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval() {},
    requestAnimationFrame: () => 0,
    cancelAnimationFrame() {},
    getComputedStyle: (node) => ({
      color: (node && node.style && node.style.color) || 'rgb(229, 231, 235)',
      backgroundColor: 'rgb(17, 24, 39)',
      fontWeight: node && node.tagName === 'STRONG' ? '700' : '400',
      fontStyle: 'normal',
      textDecorationLine: 'none',
      textDecoration: 'none',
    }),
    innerWidth: 1280,
    innerHeight: 800,
    ClipboardItem: function (d) { this.data = d; },
    MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
    XMLSerializer: function () { this.serializeToString = () => '<svg></svg>'; },
    Image: function () { setTimeout(() => this.onerror && this.onerror(), 0); },
    localStorage: { getItem: () => null, setItem() {} },
    chrome: {
      runtime: { id: 'test-ext', getURL: (p) => 'chrome-extension://test/' + p, sendMessage: (_m, cb) => cb && cb(null), lastError: null },
      storage: {
        local: { get: async () => storage, set: (v, cb) => { Object.assign(storage, v); cb && cb(); } },
        sync: { get: async () => ({}), set: (_v, cb) => cb && cb() },
        onChanged: { addListener() {} },
      },
    },
  };
  const nav = {
    clipboard: {
      write: async (items) => {
        if (shouldRejectClipboard) throw new Error('Clipboard permission denied');
        clipboardWrites.push(items[0].data['image/png']);
      },
    },
  };

  const ctx = {
    globalThis: null,
    window: win,
    document: doc,
    navigator: nav,
    location: win.location,
    history: win.history,
    chrome: win.chrome,
    localStorage: win.localStorage,
    MutationObserver: win.MutationObserver,
    XMLSerializer: win.XMLSerializer,
    Image: win.Image,
    URL,
    Blob,
    CustomEvent: function (t, i) { this.type = t; this.detail = i && i.detail; },
    setTimeout,
    clearTimeout,
    setInterval: win.setInterval,
    clearInterval: win.clearInterval,
    requestAnimationFrame: win.requestAnimationFrame,
    cancelAnimationFrame: win.cancelAnimationFrame,
    getComputedStyle: win.getComputedStyle,
    atob,
    console,
  };
  ctx.globalThis = ctx;
  win.window = win;
  win.document = doc;
  win.navigator = nav;

  // Build realistic Flarum post DOM (quote + styled orange bold span + video embed)
  const stream = makeEl('div');
  stream.classList.add('PostStream');
  const postItem = makeEl('div');
  postItem.classList.add('PostStream-item');
  postItem.setAttribute('data-number', '12');
  postItem.setAttribute('data-id', '999');
  const article = makeEl('article');
  article.classList.add('CommentPost', 'Post');
  const header = makeEl('header');
  header.classList.add('Post-header');
  const user = makeEl('span');
  user.classList.add('username');
  user.appendChild(doc.createTextNode('TestUser'));
  const meta = makeEl('div');
  meta.classList.add('PostMeta');
  const timeEl = makeEl('time');
  timeEl.setAttribute('datetime', '2026-11-29T10:00:00Z');
  timeEl.appendChild(doc.createTextNode('29.11.2026'));
  meta.appendChild(timeEl);
  header.appendChild(user);
  header.appendChild(meta);

  const body = makeEl('div');
  body.classList.add('Post-body');
  const bq = makeEl('blockquote');
  const qP = makeEl('p');
  const mention = makeEl('a');
  mention.classList.add('PostMention');
  mention.appendChild(doc.createTextNode('Author1'));
  qP.appendChild(mention);
  qP.appendChild(doc.createTextNode(' цитата с текстом'));
  bq.appendChild(qP);
  body.appendChild(bq);

  const p = makeEl('p');
  const colored = makeEl('strong');
  colored.style.color = 'rgb(255, 85, 0)';
  colored.appendChild(doc.createTextNode('Цветной'));
  p.appendChild(colored);
  p.appendChild(doc.createTextNode(' и обычный текст.'));
  body.appendChild(p);

  const vidWrap = makeEl('div');
  const vid = makeEl('video');
  vid.setAttribute('src', 'https://cdn.exbo.net/clip.mp4');
  vidWrap.appendChild(vid);
  body.appendChild(vidWrap);

  article.appendChild(header);
  article.appendChild(body);
  postItem.appendChild(article);
  stream.appendChild(postItem);
  doc.body.appendChild(stream);

  // Панель уже смонтирована. Заглушка DOM для PNG не разбирает её HTML.
  const launch = makeEl('button');
  launch.id = 'exbo-qr-theme-launch';
  doc.documentElement.appendChild(launch);

  vm.runInNewContext(coreSource, ctx);
  ctx.window.EXBO_QR_CORE = ctx.EXBO_QR_CORE;
  vm.runInNewContext(contentSource, ctx);

  await new Promise((r) => setTimeout(r, 80));

  const shotBtn = doc.querySelector('.fp-post-shot-btn');
  assert.ok(shotBtn, 'Expected .fp-post-shot-btn to mount in Post-header');
  assert.ok(doc.querySelector('.fp-media-pop-btn'), 'Expected .fp-media-pop-btn to mount via 13d-content.js');

  // 1) Normal click copies PNG to clipboard with styled colored text + quote + video card
  shotBtn.dispatchEvent({ type: 'click', target: shotBtn, shiftKey: false, preventDefault() {}, stopPropagation() {} });
  await new Promise((r) => setTimeout(r, 80));

  assert.equal(clipboardWrites.length, 1);
  assert.equal(clipboardWrites[0].type, 'image/png');
  assert.equal(shotBtn.querySelector('[data-shot-lbl]')?.textContent, '✓');
  assert.equal(shotBtn.classList.contains('is-copied'), true);

  const coloredDraw = drawnEntries.find((d) => d.text.includes('Цветной'));
  assert.ok(coloredDraw, 'Expected styled run text to render onto canvas');
  assert.equal(coloredDraw.fillStyle, '#ff5500');
  assert.ok(drawnEntries.some((d) => d.text.includes('Цитата · @Author1')));
  assert.ok(drawnEntries.some((d) => d.text.includes('▶ ВИДЕО')));

  // 2) Shift+click forces PNG download
  shotBtn.dispatchEvent({ type: 'click', target: shotBtn, shiftKey: true, preventDefault() {}, stopPropagation() {} });
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0].download, 'post-198484-12.png');
  assert.ok(String(downloads[0].href).startsWith('blob:'));
  assert.equal(shotBtn.querySelector('[data-shot-lbl]')?.textContent, '↓');

  // 3) Clipboard write rejection + null toBlob seamlessly falls back to toDataURL + download
  shouldRejectClipboard = true;
  forceNullToBlob = true;
  shotBtn.dispatchEvent({ type: 'click', target: shotBtn, shiftKey: false, preventDefault() {}, stopPropagation() {} });
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(downloads.length, 2);
  assert.equal(shotBtn.querySelector('[data-shot-lbl]')?.textContent, '↓');
});

test('thread custom avatar cache enforces 15-min TTL, visited skip, pruning, and bio HTML link extraction', () => {
  const now = 1_700_000_000_000;
  assert.equal(core.USER_PROFILE_CACHE_TTL_MS, 15 * 60 * 1000);
  assert.equal(core.normalizeProfileCacheUsername(' @TestUser '), 'testuser');

  const entry = core.buildUserProfileCacheEntry({
    avatarUrl: 'https://cdn.example.com/av.gif',
    frameUrl: 'https://cdn.example.com/fr.png',
    frameStyle: 'glow',
    accentColor: '#38bdf8',
  }, now, true);
  assert.equal(entry.hasProfile, true);
  assert.equal(entry.visited, true);
  assert.equal(entry.avatarUrl, 'https://cdn.example.com/av.gif');
  assert.equal(entry.frameStyle, 'glow');

  const emptyVisited = core.buildUserProfileCacheEntry(null, now, true);
  assert.equal(emptyVisited.hasProfile, false);
  assert.equal(emptyVisited.visited, true);

  // Within 15 min -> skip fetch (both visited and non-visited); at >= 15 min -> allow fetch
  assert.equal(core.shouldSkipUserProfileFetch(emptyVisited, now + 14 * 60 * 1000), true);
  assert.equal(core.shouldSkipUserProfileFetch(emptyVisited, now + 15 * 60 * 1000), false);
  assert.equal(core.shouldSkipUserProfileFetch(null, now), false);

  // Prune expired and enforce max entries keeping newest
  const pruned = core.pruneUserProfileCacheMap({
    oldUser: { ts: now - 16 * 60 * 1000, hasProfile: false },
    olderUser: { ts: now - 5 * 60 * 1000, hasProfile: false },
    newestUser: { ts: now - 1 * 60 * 1000, hasProfile: true, avatarUrl: 'https://cdn.example.com/new.gif' },
  }, now, core.USER_PROFILE_CACHE_TTL_MS, 1);
  assert.deepEqual(Object.keys(pruned), ['newestuser']);
  assert.equal(pruned.newestuser.avatarUrl, 'https://cdn.example.com/new.gif');

  // Bio HTML extraction & Flarum user record parsing
  const htmlInfo = core.extractBioLinksFromHtml('<p>Профиль: <a href="https://forum.exbo.net/?fpp=FPP2:d:abc12&amp;x=1">ссылка</a></p>');
  assert.equal(htmlInfo.hrefs[0], 'https://forum.exbo.net/?fpp=FPP2:d:abc12&x=1');
  assert.ok(htmlInfo.plainText.includes('Профиль: ссылка'));

  const bioRec = core.extractFlarumUserBioRecord({
    data: {
      type: 'users',
      attributes: {
        username: 'Stalker',
        slug: 'stalker',
        bio: 'FPP2:d:xyz99',
        bioHtml: '<p><a href="https://forum.exbo.net/?fpp=FPP2:d:xyz99">link</a></p>',
      },
    },
  });
  assert.equal(bioRec.hasBioField, true);
  assert.equal(bioRec.username, 'Stalker');
  assert.ok(bioRec.bioText.includes('FPP2:d:xyz99'));
  assert.equal(bioRec.hrefs[0], 'https://forum.exbo.net/?fpp=FPP2:d:xyz99');

  assert.equal(Object.hasOwn(core.normalizeUiConfig({ threadCustomAvatarsEnabled: false }), 'threadCustomAvatarsEnabled'), false);
  assert.equal(core.PANEL_LAYOUT_IDS.authorFeatures.includes('threadCustomAvatarsEnabled'), false);
  assert.equal(core.extractFlarumUserBioRecord({ data: { type: 'users', attributes: { username: 'U', bio: null } } }).hasBioField, false);
});

test('thread custom avatars sit at mountThemeEditor top level and replace post avatars in DOM', async () => {
  const contentSource = bundleSource('src/content.js');
  const posAvatarCacheInit = contentSource.indexOf('syncProfileCacheStatsHook = syncProfileCacheStats;');
  const posPreviewFn = contentSource.indexOf('function renderProfilePreviewAndCode()');
  assert.ok(posAvatarCacheInit > 0 && posPreviewFn > 0 && posAvatarCacheInit < posPreviewFn, 'user-profile-cache-and-post-avatars.ts must execute before renderProfilePreviewAndCode, not inside it');

  const modAvatarCache = fs.readFileSync(path.resolve(__dirname, '../src/modules/extension/content/theme-panel/user-profile-cache-and-post-avatars.ts'), 'utf8');
  const modAvatarQueue = fs.readFileSync(path.resolve(__dirname, '../src/modules/extension/content/theme-panel/avatar-fetch-queue.ts'), 'utf8');

  const makeEl = (tag) => {
    const classes = new Set();
    const children = [];
    const attrs = {};
    const el = {
      nodeType: 1,
      tagName: String(tag || 'DIV').toUpperCase(),
      style: {
        setProperty(k, v) { this[k] = String(v); },
        removeProperty(k) { delete this[k]; },
        getPropertyValue(k) { return this[k] || ''; },
      },
      dataset: {},
      children,
      childNodes: children,
      isConnected: true,
      parentNode: null,
      get parentElement() { return el.parentNode && el.parentNode.nodeType === 1 ? el.parentNode : null; },
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        contains: (c) => classes.has(c),
      },
      setAttribute(k, v) { attrs[k] = String(v); },
      getAttribute(k) { return attrs[k] ?? null; },
      appendChild(c) { c.parentNode = el; children.push(c); return c; },
      insertAdjacentElement(pos, node) {
        if (el.parentNode && pos === 'afterend') {
          const i = el.parentNode.children.indexOf(el);
          el.parentNode.children.splice(i + 1, 0, node);
          node.parentNode = el.parentNode;
        }
        return node;
      },
      remove() {
        if (el.parentNode) {
          const i = el.parentNode.children.indexOf(el);
          if (i >= 0) el.parentNode.children.splice(i, 1);
          el.parentNode = null;
        }
      },
      matches(sel) {
        return sel.split(',').some((raw) => {
          const s = raw.trim();
          if (s.startsWith('.')) return classes.has(s.slice(1).split(/[\s.:[\]]/)[0]);
          return false;
        });
      },
      closest(sel) {
        let cur = el;
        while (cur && cur.nodeType === 1) {
          if (cur.matches(sel)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      addEventListener() {},
      getBoundingClientRect: () => ({ width: 64, height: 64 }),
      get textContent() {
        return el._text !== undefined ? el._text : children.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
      },
      set textContent(v) { el._text = String(v); },
      get className() { return Array.from(classes).join(' '); },
      set className(v) {
        classes.clear();
        String(v).split(/\s+/).filter(Boolean).forEach((x) => classes.add(x));
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
        const walk = (node) => {
          for (const ch of (node.children || [])) {
            if (parts.some((p) => {
              const last = p.split(/\s+/).pop();
              if (last.startsWith('.')) return ch.classList && ch.classList.contains(last.slice(1).split(/[\s.:[\]]/)[0]);
              if (last.startsWith('[')) return ch.hasAttribute ? ch.hasAttribute(last.slice(1, -1)) : (last.slice(1, -1) in attrs);
              return false;
            })) out.push(ch);
            walk(ch);
          }
        };
        walk(el);
        return out;
      },
    };
    return el;
  };

  const doc = makeEl('document');
  doc.createElement = (t) => makeEl(t);
  doc.createTextNode = (t) => ({ nodeType: 3, nodeValue: String(t) });
  const cacheBadge = makeEl('span');
  const panel = {
    querySelector: (s) => (s === '[data-profile-cache-count]' ? cacheBadge : null),
  };

  const postItem = makeEl('div');
  postItem.classList.add('PostStream-item');
  postItem.setAttribute('data-type', 'comment');
  const article = makeEl('article');
  article.classList.add('CommentPost');
  const header = makeEl('header');
  header.classList.add('Post-header');
  const postUser = makeEl('div');
  postUser.classList.add('PostUser');
  const userLink = makeEl('a');
  userLink.setAttribute('href', '/u/Arti_Mnstr');
  const origAv = makeEl('img');
  origAv.classList.add('Avatar', 'PostUser-avatar');
  origAv.setAttribute('src', 'https://forum.exbo.net/assets/avatars/default.png');
  const uname = makeEl('span');
  uname.classList.add('username');
  uname.textContent = 'Arti_Mnstr';
  userLink.appendChild(origAv);
  userLink.appendChild(uname);
  postUser.appendChild(userLink);
  header.appendChild(postUser);
  article.appendChild(header);
  postItem.appendChild(article);
  doc.appendChild(postItem);

  // The "write a reply" placeholder at the end of a thread: your own 64 px avatar.
  const placeholderItem = makeEl('div');
  placeholderItem.classList.add('PostStream-item');
  const placeholderBtn = makeEl('button');
  placeholderBtn.classList.add('Post', 'ReplyPlaceholder');
  const placeholderHeader = makeEl('span');
  placeholderHeader.classList.add('Post-header');
  const placeholderAv = makeEl('img');
  placeholderAv.classList.add('Avatar', 'PostUser-avatar');
  placeholderAv.setAttribute('src', 'https://forum.exbo.net/assets/avatars/ZyYhSeW8ciHnzRPT.png');
  placeholderHeader.appendChild(placeholderAv);
  placeholderBtn.appendChild(placeholderHeader);
  placeholderItem.appendChild(placeholderBtn);
  doc.appendChild(placeholderItem);

  // The opened reply composer: its own 64 px avatar of the current user.
  const composerBody = makeEl('div');
  composerBody.classList.add('ComposerBody');
  const composerAv = makeEl('img');
  composerAv.classList.add('Avatar', 'ComposerBody-avatar');
  composerAv.setAttribute('src', 'https://forum.exbo.net/assets/avatars/ZyYhSeW8ciHnzRPT.png');
  const composerContent = makeEl('div');
  composerContent.classList.add('ComposerBody-content');
  composerBody.appendChild(composerAv);
  composerBody.appendChild(composerContent);
  doc.appendChild(composerBody);

  // Profile > "Discussions" tab: the topic author's 50 px avatar.
  const discPage = makeEl('div');
  discPage.classList.add('DiscussionsUserPage');
  const discItem = makeEl('div');
  discItem.classList.add('DiscussionListItem');
  const discAuthor = makeEl('a');
  discAuthor.classList.add('DiscussionListItem-author');
  discAuthor.setAttribute('href', '/u/NewGrafon');
  const discAv = makeEl('img');
  discAv.classList.add('Avatar');
  discAv.setAttribute('alt', 'NewGrafon');
  discAv.setAttribute('src', 'https://forum.exbo.net/assets/avatars/ZyYhSeW8ciHnzRPT.png');
  discAuthor.appendChild(discAv);
  discItem.appendChild(discAuthor);
  discPage.appendChild(discItem);
  doc.appendChild(discPage);

  // Main page feed: the topic author's 50 px avatar inside the author link.
  const feedItem = makeEl('div');
  feedItem.classList.add('DiscussionListItem');
  const feedAuthor = makeEl('a');
  feedAuthor.classList.add('DiscussionListItem-author');
  feedAuthor.setAttribute('href', '/u/Arti_Mnstr');
  const feedAv = makeEl('img');
  feedAv.classList.add('Avatar');
  feedAv.setAttribute('alt', 'Arti_Mnstr');
  feedAv.setAttribute('src', 'https://forum.exbo.net/assets/avatars/default.png');
  feedAuthor.appendChild(feedAv);
  feedItem.appendChild(feedAuthor);
  doc.appendChild(feedItem);

  const rafQueue = [];
  const ctx = {
    core,
    document: doc,
    window: {
      setTimeout,
      clearTimeout,
      requestAnimationFrame: (cb) => rafQueue.push(cb),
      getComputedStyle: () => ({ width: '64px', height: '64px', borderRadius: '50%', position: 'static', backgroundColor: 'rgba(0, 0, 0, 0)' }),
    },
    panel,
    settings: { enabled: true, ui: { profileThemesEnabled: true } },
    userProfileCache: {},
    USER_PROFILE_CACHE_KEY: 'forumPlusUserProfileCache',
    isForumPlusActive: () => true,
    isTouchLayout: () => false,
    isProfileThemesActive: () => Boolean(ctx.settings.ui && ctx.settings.ui.profileThemesEnabled),
    safeStorageSet: () => {},
    detectSandboxEnv: () => false,
    readFlarumInitialPayload: () => null,
    getForumOrigin: () => 'https://forum.exbo.net',
    syncProfileCacheStatsHook: null,
    recordUserProfileCacheHook: null,
    invalidateUserProfileCacheHook: null,
    syncThreadAvatarsHook: null,
    openProfileEditorHook: null,
    syncProfileEnhancementsHook: null,
    requestShortProfileResolve: null,
    setStatus: () => {},
    getCurrentSessionUsername: () => 'NewGrafon',
    setTimeout, clearTimeout,
    Set,
    Date,
    Promise,
    JSON,
    String,
    Boolean,
    Object,
    Array,
    Math,
    parseFloat,
    encodeURIComponent,
    decodeURIComponent,
    CustomEvent: function (t, i) { this.type = t; this.detail = i && i.detail; },
  };
  ctx.window.window = ctx.window;

  vm.runInNewContext(modAvatarCache + '\n' + modAvatarQueue, ctx);
  assert.equal(typeof ctx.recordUserProfileCacheHook, 'function');
  assert.equal(typeof ctx.syncThreadAvatarsHook, 'function');

  ctx.recordUserProfileCacheHook('Arti_Mnstr', {
    avatarUrl: 'https://cdn.example.com/anime.gif',
    frameStyle: 'dashed',
    accentColor: '#38bdf8',
  }, true);
  // Posts are updated once per frame for all users whose cache entry changed.
  // Сравниваем булево, а не сам объект-заглушку с null: при падении node:assert делает
  // глубокий inspect аргумента, и на циклической заглушке это раздувает память на гигабайты.
  assert.ok(!postItem.querySelector('.fp-post-avatar-host'), 'no host before the profile arrives');
  rafQueue.splice(0).forEach((cb) => cb(0));

  const host = postItem.querySelector('.fp-post-avatar-host');
  assert.ok(host, 'Expected .fp-post-avatar-host to mount next to PostUser-avatar');
  assert.equal(host.classList.contains('fp-frame-dashed'), true);
  assert.equal(origAv.style.display, 'none');
  const img = host.querySelector('.fp-post-avatar-img');
  assert.ok(img && img.src === 'https://cdn.example.com/anime.gif');
  assert.equal(cacheBadge.textContent, '1 в кэше · 1 оформ.');

  // Your own avatar in the reply placeholder gets the Forum+ avatar like a post avatar.
  assert.ok(!placeholderBtn.querySelector('.fp-post-avatar-host'), 'no host in the reply placeholder before the profile arrives');
  ctx.recordUserProfileCacheHook('NewGrafon', {
    avatarUrl: 'https://cdn.example.com/me.png',
    frameStyle: 'gradient',
    accentColor: '#f59e0b',
  }, true);
  rafQueue.splice(0).forEach((cb) => cb(0));
  const phHost = placeholderBtn.querySelector('.fp-post-avatar-host');
  assert.ok(phHost, 'the reply placeholder avatar must be replaced with the Forum+ avatar');
  assert.equal(phHost.classList.contains('fp-frame-gradient'), true);
  assert.equal(placeholderAv.style.display, 'none');
  assert.equal(phHost.querySelector('.fp-post-avatar-img').src, 'https://cdn.example.com/me.png');

  // Same for the avatar inside the opened reply composer (the same frame refresh covers it).
  const cHost = composerBody.querySelector('.fp-post-avatar-host');
  assert.ok(cHost, 'the reply composer avatar must be replaced with the Forum+ avatar');
  assert.equal(composerAv.style.display, 'none');
  assert.equal(cHost.querySelector('.fp-post-avatar-img').src, 'https://cdn.example.com/me.png');

  // Same for the topic author avatar in the profile's "Discussions" tab.
  const dHost = discItem.querySelector('.fp-post-avatar-host');
  assert.ok(dHost, 'the discussion list author avatar must be replaced with the Forum+ avatar');
  assert.equal(discAv.style.display, 'none');
  assert.equal(dHost.querySelector('.fp-post-avatar-img').src, 'https://cdn.example.com/me.png');

  // And the author avatar in the main page feed (not only the profile's "Discussions" tab).
  const fHost = feedItem.querySelector('.fp-post-avatar-host');
  assert.ok(fHost, 'аватар автора в ленте тем тоже получает аватар Forum+');
  assert.equal(feedAv.style.display, 'none');
  assert.equal(fHost.querySelector('.fp-post-avatar-img').src, 'https://cdn.example.com/anime.gif');

  // Тумблер «Показывать оформление профилей Forum+» выключает аватары Forum+ везде и возвращает штатные.
  ctx.settings.ui.profileThemesEnabled = false;
  ctx.syncThreadAvatarsHook();
  assert.ok(!postItem.querySelector('.fp-post-avatar-host'), 'пост: аватар Forum+ убирается при выключенном оформлении');
  assert.ok(!origAv.style.display, 'пост: возвращается штатный аватар');
  assert.ok(!placeholderBtn.querySelector('.fp-post-avatar-host'), 'кнопка «Написать ответ…»: возвращается штатный аватар');
  assert.ok(!placeholderAv.style.display, 'кнопка «Написать ответ…»: штатный аватар виден');
  assert.ok(!composerBody.querySelector('.fp-post-avatar-host'), 'редактор ответа: возвращается штатный аватар');
  assert.ok(!composerAv.style.display, 'редактор ответа: штатный аватар виден');
  assert.ok(!discItem.querySelector('.fp-post-avatar-host'), 'список «Темы» профиля: возвращается штатный аватар');
  assert.ok(!discAv.style.display, 'список «Темы» профиля: штатный аватар виден');
  assert.ok(!feedItem.querySelector('.fp-post-avatar-host'), 'лента тем: возвращается штатный аватар');
  assert.ok(!feedAv.style.display, 'лента тем: штатный аватар виден');

  // Включили обратно — аватары Forum+ возвращаются.
  ctx.settings.ui.profileThemesEnabled = true;
  ctx.syncThreadAvatarsHook();
  rafQueue.splice(0).forEach((cb) => cb(0));
  assert.ok(postItem.querySelector('.fp-post-avatar-host'), 'после включения аватар Forum+ возвращается в пост');
  assert.ok(composerBody.querySelector('.fp-post-avatar-host'), 'после включения аватар Forum+ возвращается в редактор ответа');
  assert.ok(feedItem.querySelector('.fp-post-avatar-host'), 'после включения аватар Forum+ возвращается в ленту тем');
});


test('PNG card gallery: rows are justified to one height and fill the width without letterboxing', () => {
  // The images of post #1525: 932x146 is a separate single image, these three form the gallery.
  const aspects = [1076 / 2060, 1231 / 710, 1192 / 308];
  // Results come from the VM realm: clone them so deepEqual can compare plain arrays.
  const rows = structuredClone(core.planJustifiedRows(aspects, 652, 10, 248, 360, 3));
  assert.equal(rows.length, 2, 'a portrait + a landscape in one row, the panorama alone');
  assert.deepEqual(rows.map((r) => r.cells.map((c) => c.index)), [[0, 1], [2]]);
  // First row: both images at the same height, together exactly the row width.
  const first = rows[0];
  assert.ok(first.h >= 270 && first.h <= 300, 'row height ' + first.h);
  assert.equal(first.cells[0].x, 0);
  assert.equal(first.cells[1].x, first.cells[0].w + 10);
  assert.equal(first.cells[1].x + first.cells[1].w, 652);
  for (const cell of first.cells) {
    const ratio = cell.w / first.h;
    assert.ok(Math.abs(ratio - aspects[cell.index]) / aspects[cell.index] < 0.02, 'aspect of image ' + cell.index + ' is kept');
  }
  // The panorama alone fills the row width at its own proportions.
  assert.equal(rows[1].cells[0].w, 652);
  assert.ok(Math.abs(rows[1].h - 652 / aspects[2]) <= 1);
});

test('PNG card gallery: tall rows are capped and small images are not blown up', () => {
  const single = structuredClone(core.planJustifiedRows([1.6], 652, 10, 248, 360, 3));
  assert.equal(single[0].h, 360, 'a lone landscape image is capped by maxH');
  assert.ok(single[0].cells[0].w < 652, 'a capped row is left-aligned and narrower than the row');

  const small = structuredClone(core.planJustifiedRows([1.5, 1.5], 652, 10, 248, 360, 3, [60, 60]));
  assert.ok(small[0].h <= 60, 'hard height limit of small images is respected');

  assert.deepEqual(structuredClone(core.planJustifiedRows([], 652, 10, 248, 360, 3)), []);
  const many = structuredClone(core.planJustifiedRows(new Array(7).fill(1.5), 652, 10, 248, 360, 3));
  assert.equal(many.reduce((n, r) => n + r.cells.length, 0), 7, 'every image lands in exactly one row');
  assert.ok(many.every((r) => r.cells.length <= 3));
});

test('PNG card columns: balanced split keeps reading order and leaves no empty column', () => {
  // Heights of the real post: text, wide image, text, gallery rows, text.
  const heights = [56, 102, 25, 285, 168, 56];
  const gaps = heights.map(() => 14);
  const three = structuredClone(core.partitionIntoColumns(heights, gaps, 3));
  assert.equal(three.groups.length, 3);
  assert.ok(three.groups.every(([from, to]) => to > from), 'no empty column');
  assert.deepEqual(three.groups.map(([from]) => from).sort((x, y) => x - y), three.groups.map(([from]) => from), 'order is kept');
  assert.equal(three.groups[0][0], 0);
  assert.equal(three.groups[2][1], heights.length);
  for (let i = 1; i < three.groups.length; i++) assert.equal(three.groups[i][0], three.groups[i - 1][1], 'columns are contiguous');

  const colH = ([from, to]) => heights.slice(from, to).reduce((s, h, i) => s + h + (i < to - from - 1 ? 14 : 0), 0);
  const worst = Math.max(...three.groups.map(colH));
  assert.equal(Math.round(three.maxH), Math.round(worst), 'reported height is the tallest column');
  assert.ok(worst <= 285 + 14 + 168 + 14, 'the tallest item pair is the lower bound region');

  // Fewer items than columns: only as many columns as items (the caller then rejects the wide layout).
  const two = structuredClone(core.partitionIntoColumns([100, 40], [14, 14], 4));
  assert.equal(two.groups.length, 2);
  assert.equal(structuredClone(core.partitionIntoColumns([], [], 3)).groups.length, 0);
  const one = structuredClone(core.partitionIntoColumns([100, 40, 60], [14, 14, 14], 1));
  assert.deepEqual(one.groups, [[0, 3]]);
  assert.equal(one.maxH, 100 + 14 + 40 + 14 + 60);
});


// The PNG card layout and mention chips live in content/*.ts as plain functions: load just those files
// into a sandbox with the built core, a fake text measurer and fake loaded images.
function loadPngLayoutFunctions(extra = {}) {
  const dir = path.resolve(__dirname, '../src/modules/extension/content/');
  const source = ['canvas-rich-text.ts', 'canvas-images-and-badges.ts', 'png-styled-text-runs.ts', 'png-card-layout.ts',
    'png-node-text-and-media.ts', 'png-post-blocks.ts', 'png-image-loading.ts']
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n?/g, '\n'))
    .join('\n');
  const ctx = { core, window: {}, document: {}, Array, Math, Number, String, Boolean, Object, parseFloat, URL, ...extra };
  vm.runInNewContext(source, ctx);
  return ctx;
}
const pngFn = loadPngLayoutFunctions();
const fakeMeasure = { font: '', measureText: (t) => ({ width: String(t).length * 8 }) };
const pngFonts = { bodyFont: '400 16px sans-serif', quoteFont: '400 14px sans-serif', quoteAuthorFont: '600 12px sans-serif', bodyLineHeight: 25, quoteLineHeight: 22 };
const textBlock = (text) => ({ type: 'text', text, runs: [{ text, color: '', bold: false, italic: false, bg: '' }] });
const imageBlock = (w, h) => ({ type: 'image', loadedImg: { naturalWidth: w, naturalHeight: h }, alt: '' });
const planPng = (blocks) => pngFn.planAdaptivePostCardLayout(fakeMeasure, blocks, pngFonts, false, 250, 14);

test('PNG card: 7TV остаётся в строке поста и цитаты, при ошибке виден код (#136)', async () => {
  const requests = [];
  const id = 'a'.repeat(24);
  const src = 'https://cdn.7tv.app/emote/' + id + '/1x.webp';
  const original = ':7tv~' + id + '~Cat:';
  const settings = { ui: { sevenTvEnabled: true } };
  const sevenTvOriginals = new WeakMap();
  const png = loadPngLayoutFunctions({
    settings, sevenTvOriginals, isForumPlusActive: () => true,
    window: { setTimeout, clearTimeout, getComputedStyle: () => ({}) },
    chrome: { runtime: { sendMessage(msg, done) {
      requests.push(structuredClone(msg));
      done({ ok: true, dataUrl: 'data:image/webp;base64,AA==' });
    } } },
    Image: class {
      naturalWidth = 56;
      naturalHeight = 28;
      set src(value) { this.onload(); }
    }
  });
  const text = nodeValue => ({ nodeType: 3, nodeValue });
  const element = (tagName, ...childNodes) => ({ nodeType: 1, tagName, childNodes, querySelector: () => null });
  const emote = (url = src) => {
    const img = element('IMG');
    const span = element('SPAN', element('BUTTON', img));
    sevenTvOriginals.set(span, original);
    img.className = 'emoji fp-7tv-emote';
    img.classList = { contains: cls => img.className.split(' ').includes(cls) };
    img.getAttribute = key => ({ src: url, alt: 'Cat' })[key];
    img.closest = selector => selector === '.fp-7tv-text' ? span : null;
    return span;
  };
  const quote = element('BLOCKQUOTE', emote());
  quote.querySelectorAll = () => [quote.childNodes[0].childNodes[0].childNodes[0]];
  const body = element('DIV', text('A'), emote(), emote(), text('B'), quote);
  const raw = png.extractPostBlocksForPng(body);
  const { blocks } = await png.loadPngImagesForBlocks(raw);
  assert.deepEqual(requests, [{ type: 'FP_FETCH_IMAGE_DATA_URL', url: src, sevenTv: true }]);
  assert.equal(raw[0].runs[1].loadedImg, undefined, 'исходные блоки пригодны для повтора без изображений');
  for (const wide of [false, true]) {
    const [post, cited] = png.buildSingleColumnLayoutBlocks(fakeMeasure, blocks, 240, pngFonts, wide);
    assert.equal(post.textH, 28);
    assert.equal(cited.boxH, 2 * cited.padY + 28);
    assert.equal(cited.images.length, 0);
    assert.ok(cited.lines[0][0].loadedImg);
    const calls = [];
    const ctx = { ...fakeMeasure, fillText: (s, x) => calls.push([s, x]),
      drawImage: (img, ...rect) => calls.push(rect) };
    const y = png.drawCanvasRichLines(ctx, post.lines, 0, 0, 16, post.lineH, 13, pngFonts.bodyFont, '#fff');
    assert.equal(y, post.textH);
    assert.deepEqual(calls, [['A', 0], [8, 0, 56, 28], [64, 0, 56, 28], ['B', 120]]);
  }
  const wrapped = png.wrapCanvasRichLines(fakeMeasure, blocks[0].runs, pngFonts.bodyFont, 64, 5);
  assert.equal(wrapped.length, 2);
  assert.equal(wrapped[1][0].drawW, 56);

  png.chrome.runtime.sendMessage = (msg, done) => { requests.push(msg); done({ ok: false }); };
  const failed = await png.loadPngImagesForBlocks(raw);
  assert.equal(planPng(failed.blocks).columns[0][0].lines[0][0].text, 'A:Cat::Cat:B');
  await png.loadPngImagesForBlocks(png.extractPostBlocksForPng(element('DIV', emote(src + '?private'))));
  settings.ui.sevenTvEnabled = false;
  const disabled = await png.loadPngImagesForBlocks(png.extractPostBlocksForPng(body));
  assert.equal(disabled.blocks[0].runs[0].text, 'A' + original + original + 'B');
  await png.loadPngImagesForBlocks(raw);
  assert.equal(requests.length, 2, 'при ошибке нет запроса прав, изменённый URL и выключенный 7TV не загружаются');
});

test('PNG card layout: a post that fits stays a portrait card, pictures alone do not widen it', () => {
  // Post #1525: text, a wide image, text, three images in a row, text. Four pictures used to force the wide layout.
  const post = [
    textBlock('Так, котятки, наткнувшись в очередной раз на те псиопы, что выдают рупоры'),
    imageBlock(932, 146),
    textBlock('В очередной раз хочу напомнить всем и каждому'),
    imageBlock(1076, 2060),
    imageBlock(1231, 710),
    imageBlock(1192, 308),
    textBlock('А так же на всякий случай, мало ли позиция поменялась. @Команда EXENS позиция прежняя?'),
  ];
  const plan = planPng(post);
  assert.equal(plan.width, 760, 'portrait card');
  assert.equal(plan.cols, 1);
  assert.ok(plan.contentH <= 960, 'content height ' + plan.contentH);
  assert.ok(plan.columns[0].some((item) => item.type === 'mediaRow'), 'tall stack of images became a gallery');

  // Four small pictures and one line of text: stacked they are tall, as a gallery they fit one card.
  const small = planPng([textBlock('Скрины'), imageBlock(400, 300), imageBlock(400, 300), imageBlock(400, 300), imageBlock(400, 300)]);
  assert.equal(small.width, 760);

  // No media at all: always the portrait card.
  assert.equal(planPng([textBlock('Короткое сообщение')]).width, 760);
});

test('PNG card layout: a really long or tall post gets balanced columns and none of them is empty', () => {
  const longText = [];
  for (let i = 0; i < 12; i++) longText.push(textBlock('Абзац номер ' + i + '. ' + 'слово '.repeat(60)));
  const wide = planPng(longText);
  assert.equal(wide.isWide, true);
  assert.ok(wide.cols >= 2);
  assert.equal(wide.columns.length, wide.cols);
  assert.ok(wide.columns.every((col) => col.length > 0), 'every column has content');

  const manyShots = [textBlock('Много скриншотов')];
  for (let i = 0; i < 14; i++) manyShots.push(imageBlock(1920, 1080));
  const gallery = planPng(manyShots);
  assert.equal(gallery.isWide, true);
  assert.ok(gallery.columns.every((col) => col.length > 0), 'every column has content');
  // Every picture is drawn exactly once, in gallery rows that fill the column width.
  const rows = gallery.columns.flat().filter((item) => item.type === 'mediaRow');
  assert.equal(rows.reduce((n, row) => n + row.cells.length, 0), 14);
  for (const row of rows) {
    const last = row.cells[row.cells.length - 1];
    assert.ok(row.cells.every((cell) => cell.metric.drawH === row.totalH), 'all pictures of a row have the row height');
    if (row.cells.length > 1) assert.equal(last.x + last.w, gallery.colW, 'a full row ends at the column edge');
  }
});

test('PNG card text: mention chips keep their own background and stay readable on it', () => {
  const red = pngFn.parsePngChipBackground('rgb(230, 76, 60)');
  assert.equal(red.css, '#e64c3c');
  assert.equal(pngFn.parsePngChipBackground('rgba(0, 0, 0, 0)'), null, 'transparent is no chip');
  assert.equal(pngFn.parsePngChipBackground('transparent'), null);
  assert.ok(String(pngFn.parsePngChipBackground('rgba(129, 140, 248, 0.2)').css).startsWith('rgba(129, 140, 248'), 'translucent chip keeps its alpha');

  // White on the red role chip reads well: kept. Dark text on a dark chip does not: replaced by white.
  assert.equal(pngFn.pickReadablePngChipText('#ffffff', red), '#ffffff');
  const dark = pngFn.parsePngChipBackground('rgb(27, 34, 50)');
  assert.equal(pngFn.pickReadablePngChipText('#1b2232', dark), '#ffffff');
  const light = pngFn.parsePngChipBackground('rgb(188, 198, 247)');
  assert.equal(pngFn.pickReadablePngChipText('#f5f5f5', light), '#10131c', 'light text on a light chip becomes dark');

  const runs = [
    { text: 'Привет ', color: '', bold: false, italic: false, bg: '' },
    { text: '@Команда EXENS', color: '#ffffff', bold: true, italic: false, bg: '#e64c3c' },
    { text: ' позиция прежняя?', color: '', bold: false, italic: false, bg: '' },
  ];
  const oneLine = pngFn.wrapCanvasRichLines(fakeMeasure, runs, '400 16px sans-serif', 2000, 10);
  assert.equal(oneLine.length, 1);
  const chip = Array.from(oneLine[0]).find((seg) => seg.bg === '#e64c3c');
  assert.ok(chip && chip.text === '@Команда EXENS', 'the chip stays one segment with its background');
  assert.equal(Array.from(oneLine[0]).filter((seg) => seg.bg).length, 1, 'text around the chip has no background');

  // A chip that has to wrap keeps its background on both lines, and no line exceeds the width.
  const narrow = pngFn.wrapCanvasRichLines(fakeMeasure, runs, '400 16px sans-serif', 200, 10);
  assert.ok(narrow.length >= 2);
  const lineWidth = (line) => Array.from(line).reduce((w, seg) => w + seg.text.length * 8 + (seg.bg ? 12 : 0), 0);
  for (const line of narrow) assert.ok(lineWidth(line) <= 200, 'line fits: ' + lineWidth(line));
  const chipLines = narrow.filter((line) => Array.from(line).some((seg) => seg.bg === '#e64c3c'));
  assert.ok(chipLines.length >= 1);
});

test('every new-feature badge in the registry can actually be marked as seen', () => {
  const content = bundleSource('src/content.js');
  Object.keys(core.NEW_FEATURE_BADGES).forEach((id) => {
    assert.ok(
      content.includes('data-new-badge="' + id + '"') || content.includes('data-new-target="' + id + '"') || content.includes("markFeatureSeen('" + id + "')"),
      'badge ' + id + ' is registered but never rendered, so its tab "!" would never go away'
    );
  });
});

test('missing numbers fall back to defaults, code keeps $ signs, thread age never shows 12 months', () => {
  assert.equal(core.clampNumber(null, 20, 100, 96), 96);
  assert.equal(core.clampNumber('', 20, 100, 96), 96);
  assert.equal(core.clampNumber('  ', 20, 100, 96), 96);
  assert.equal(core.clampNumber(0, 20, 100, 96), 20);
  assert.equal(core.clampNumber('50', 20, 100, 96), 50);
  assert.equal(core.normalizeUiConfig({ cardOpacity: null }).cardOpacity, core.normalizeUiConfig({}).cardOpacity);

  const preview = core.renderComposerMarkupPreview("```\necho $$ $& $' $`\n```");
  assert.ok(preview.includes("echo $$ $&amp; $&#39; $`") || preview.includes("echo $$ $&amp; $' $`"), preview);

  const nowMs = Date.UTC(2026, 11, 8, 12, 0, 0);
  const age = core.formatThreadAge(new Date(nowMs - (365 + 362) * 86400000).toISOString(), nowMs);
  assert.equal(age.label, '1 г. 11 мес.');
});

test('post hover highlight has one switch: Forum+ "Вид", not Quick Reaction', () => {
  const contentSource = bundleSource('src/content.js');
  const stylesSource = bundleSource('src/styles.css');
  assert.ok(!contentSource.includes('exbo-qr-plugin-hover'), 'Quick Reaction must not draw its own hover highlight');
  assert.ok(!contentSource.includes('Подсвечивать сообщение под курсором'), 'Quick Reaction panel must not offer a second highlight switch');
  assert.ok(stylesSource.includes('html.exbo-qr-hover-enabled .PostStream-item[data-type="comment"]:hover > .CommentPost'));
  assert.ok(stylesSource.includes('html.exbo-qr-hover-enabled .PostsUserPage-list > li:hover > .CommentPost'));
});

test('dev and region badges and the profile edit button can be hidden; all are shown by default', () => {
  const def = core.normalizeUiConfig({});
  assert.equal(def.showDevBadges, true);
  assert.equal(def.hideRegionBadges, false);
  assert.equal(def.profileEditButtonVisible, true);
  const off = core.normalizeUiConfig({ showDevBadges: false, profileEditButtonVisible: false });
  assert.equal(off.showDevBadges, false);
  assert.equal(off.profileEditButtonVisible, false);
  assert.equal(core.normalizeUiConfig({ showDevBadges: 'no' }).showDevBadges, true);
  assert.equal(core.normalizeUiConfig({ hideRegionBadges: true }).hideRegionBadges, true);
  assert.equal(core.normalizeUiConfig({ hideRegionBadges: 'true' }).hideRegionBadges, false);

  const markup = fs.readFileSync(path.resolve(__dirname, '../src/modules/extension/content/theme-panel/launcher-and-panel-markup.ts'), 'utf8');
  assert.ok(markup.includes('data-ui-toggle="showDevBadges"'));
  assert.ok(markup.includes('data-ui-toggle="hideRegionBadges"'));
  assert.ok(markup.includes('data-ui-toggle="profileEditButtonVisible"'));
  assert.ok(markup.includes('data-ui-toggle="showUserNotes"'), 'notes must keep their on/off switch');
  assert.ok(markup.includes('id="fp-forum-search"') && markup.includes('data-ui-toggle="forumSearchEnabled"'), 'search filters must keep their on/off switch');
  assert.ok(markup.includes('data-new-badge="f-forum-search"'));
});

test('Кнопки предпрослушивания могут переходить на новую строку независимо от полей времени (#175)', () => {
  const markup = profileModule('popups-and-modals-markup');
  const actions = markup.match(/<div class="fp-pe-listen-actions">([\s\S]*?)<\/div>/)?.[1];
  assert.ok(actions && actions.includes('data-pe-listen') && actions.includes('data-pe-stop'));
  assert.doesNotMatch(actions, /id="fp-pe-(?:start|end)"/);
  const css = profileModule('panel-styles');
  const row = css.match(/\.fp-pe-listen-actions\{([^}]+)\}/)?.[1] || '';
  assert.match(row, /display:flex;/);
  assert.match(row, /flex-wrap:wrap;/);
  const button = css.match(/\.fp-pe-listen-actions \.fp-pe-btn\{([^}]+)\}/)?.[1] || '';
  assert.match(button, /max-width:100%;/);
  assert.match(button, /white-space:normal;/);
  assert.match(button, /overflow-wrap:anywhere;/);
});

test('Профили сохраняют два независимых переключателя скрытия и показывают новинки (#133, #134)', () => {
  const markup = profileModule('launcher-and-panel-markup');
  const profiles = markup.split('data-view="profiles"')[1].split('data-view=')[0];
  assert.ok(markup.includes('data-tab-bang="profiles"'));
  for (const [key, badge] of [['hideProfileBioChip', 'f-hide-profile-bio-chip'], ['hideProfileControls', 'f-hide-profile-controls']]) {
    assert.equal(core.normalizeUiConfig({})[key], false);
    assert.equal(core.normalizeUiConfig({ [key]: 'true' })[key], false);
    const saved = core.normalizeSettings({ ui: { [key]: true } });
    const loaded = core.normalizeSettings(JSON.parse(JSON.stringify(saved)));
    assert.equal(loaded.ui[key], true);
    assert.equal(loaded.ui.profileEditButtonVisible, true);
    assert.equal(loaded.ui.profileThemesEnabled, true);
    assert.equal(core.disableForumEnhancements(loaded).ui[key], false);
    assert.equal(core.NEW_FEATURE_BADGES[badge].tab, 'profiles');
    assert.ok(profiles.includes('data-new-target="' + badge + '"'));
    assert.ok(profiles.includes('data-new-badge="' + badge + '"'));
    assert.ok(profiles.includes('data-ui-toggle="' + key + '"'));
  }
});

test('a media button follows the current player when Flarum reuses its container', () => {
  const source = fs.readFileSync(new URL('../src/modules/extension/content/lightbox-media-collection.ts', import.meta.url), 'utf8');
  let button, frame, opened;
  const host = {
    classList: { toggle() {}, contains() { return false; } },
    querySelector() { return button; },
    querySelectorAll(selector) {
      if (selector.includes('iframe')) return frame ? [frame] : [];
      return selector === '.fp-media-pop-btn' && button ? [button] : [];
    },
    appendChild(el) { button = el; button.parentElement = host; },
  };
  const context = vm.createContext({
    core, openMediaLightboxHook(items, i) { opened = items[i].src; },
    document: {
      querySelector() { return null; },
      createElement() {
        return { setAttribute() {}, addEventListener(name, fn) { this[name] = fn; }, remove() { button = null; } };
      },
    },
  });
  vm.runInContext(source, context);
  const player = src => ({ tagName: 'IFRAME', parentElement: host, closest() { return null; }, src });
  frame = player('https://forum.exbo.net/first');
  context.syncPostMediaPopButtons(host, true);
  frame = player('https://forum.exbo.net/second');
  button.click({ currentTarget: button, preventDefault() {}, stopPropagation() {} });
  assert.equal(opened, frame.src);
  frame = null;
  context.syncPostMediaPopButtons(host, true);
  assert.ok(button === null, 'pop button must be removed when the player is gone');
});

test('True Ignore keeps ignored users but drops visited profiles and late post lookups on navigation', async () => {
  const { buildSync } = await import('esbuild');
  const out = buildSync({
    entryPoints: [path.resolve(__dirname, '../src/modules/extension/plugins/true-ignore/matcher.ts')],
    bundle: true, write: false, format: 'cjs', platform: 'neutral', logLevel: 'silent',
  }).outputFiles[0].text;
  const mod = { exports: {} };
  const document = new EventTarget();
  let requestId;
  document.addEventListener('fpp-qr:request', e => { requestId = JSON.parse(e.detail).requestId; });
  const reply = result => document.dispatchEvent(new CustomEvent('fpp-qr:response', {
    detail: JSON.stringify({ requestId, result: { ok: true, ...result } }),
  }));
  vm.runInNewContext(out, { module: mod, exports: mod.exports, document, CustomEvent, window: { setTimeout() {} } });
  const api = mod.exports;
  const users = ['id:10'];
  const matcher = api.buildIgnoredMatcher(users);
  api.requestIgnoredMetaFromBridge(api.collectUnresolvedIdsFromDom(matcher, [], ['12'], 'Visitor'), () => {});
  reply({ usersById: { 10: { id: '10', username: 'Ignored' }, 11: { id: '11', username: 'Visitor' } },
    postAuthors: { 12: { id: '10' } } });
  assert.equal(api.isPostIdIgnored(matcher, '12'), true);
  api.requestIgnoredMetaFromBridge(api.collectUnresolvedIdsFromDom(matcher, [], ['13']), () => assert.fail('late result'));
  api.resetIgnoredRouteCache(users);
  reply({ postAuthors: { 13: { id: '10' } } });
  assert.equal(api.isPostIdIgnored(matcher, '12'), false);
  assert.equal(api.isPostIdIgnored(matcher, '13'), false);
  assert.equal(api.buildIgnoredMatcher(users).names.has('ignored'), true);
  assert.equal(api.resolvedUsersById.has('11'), false);
  assert.equal(api.collectUnresolvedIdsFromDom(matcher, [], [], 'Visitor').profileSlug, 'Visitor');
});

test('True Ignore waits for loading posts instead of rescheduling the same batch every frame', async () => {
  const { buildSync } = await import('esbuild');
  const out = buildSync({
    entryPoints: [path.resolve(__dirname, '../src/modules/extension/plugins/true-ignore/ignoreMessages.ts')],
    bundle: true, write: false, format: 'cjs', platform: 'neutral', logLevel: 'silent',
  }).outputFiles[0].text;
  const mod = { exports: {} };
  let loading = true;
  const rows = Array.from({ length: 35 }, (_, i) => ({
    nodeType: 1, dataset: { id: String(i + 1) }, style: {},
    querySelector() { return null; },
    getElementsByClassName(name) {
      if (name === 'Post' || name === (loading ? 'Post--loading' : 'Post-header')) return [{}];
      return [];
    },
    getBoundingClientRect() { return { top: i * 50 }; },
  }));
  const stream = { childNodes: rows };
  const document = {
    querySelector() { return null; },
    querySelectorAll() { return [stream]; },
    getElementsByClassName(name) { return name === 'PostStream' ? [stream] : []; },
  };
  vm.runInNewContext(out, { module: mod, exports: mod.exports, document });
  const scan = () => mod.exports.hideIgnoredMessagesInStream([]);
  assert.equal(scan().hasMore, false);
  loading = false;
  const first = scan();
  assert.equal(first.hasMore, true);
  const second = scan();
  assert.equal(second.hasMore, false);
  assert.equal(new Set([...first.postIds, ...second.postIds]).size, rows.length);
  assert.equal(scan().postIds.length, 0);
});

test('Quick Reaction ignores editor updates and recovers removed actions and newly loaded posts', async () => {
  const { buildSync } = await import('esbuild');
  const out = buildSync({
    entryPoints: [path.resolve(__dirname, '../src/modules/extension/plugins/quick-reaction/domSyncWatchers.ts')],
    bundle: true, write: false, format: 'cjs', platform: 'neutral', logLevel: 'silent',
  }).outputFiles[0].text;
  class Element {
    constructor(name) {
      this.nodeType = 1;
      this.name = name;
      this.isConnected = true;
      this.classList = { contains: cls => name === cls };
    }
    hasAttribute() { return false; }
    matches(selector) { return selector.split(', ').includes('.' + this.name); }
    closest(selector) { return this.matches(selector) ? this : null; }
    querySelector() { return null; }
  }
  const mod = { exports: {} };
  vm.runInNewContext(out, { module: mod, exports: mod.exports, Element, HTMLElement: Element });
  const sync = (target, added = [], removed = []) => mod.exports.shouldSyncQrFromMutations([{
    target: new Element(target), addedNodes: added.map(cls => new Element(cls)), removedNodes: removed.map(cls => new Element(cls)),
  }]);
  assert.equal(sync('MentionsDropdown', ['username']), false);
  assert.equal(sync('Post-body', ['UserMention', 'iframe']), false);
  assert.equal(sync('Post-actions', ['item-exbo-qr']), false);
  assert.equal(sync('Post-actions', [], ['item-exbo-qr']), true);
  assert.equal(sync('PostStream', ['PostStream-item']), true);
  assert.equal(sync('Reactions', ['Reaction']), true);
});

test('Quick Reaction quick reply defaults to the ZIV mention and replaces the old default', async () => {
  const { buildSync } = await import('esbuild');
  const out = buildSync({
    entryPoints: [path.resolve(__dirname, '../src/modules/extension/plugins/quick-reaction/coreLogic.ts')],
    bundle: true, write: false, format: 'cjs', platform: 'neutral', logLevel: 'silent',
  }).outputFiles[0].text;
  const mod = { exports: {} };
  vm.runInNewContext(out, { module: mod, exports: mod.exports, document: undefined, window: undefined });
  const { normalizeSettings, DEFAULT_QUICK_REPLY_TEXT } = mod.exports;
  assert.equal(DEFAULT_QUICK_REPLY_TEXT, '@"ZIV"#4 при-и-и-и-вет!!!');
  assert.equal(normalizeSettings({}).quickReplyText, DEFAULT_QUICK_REPLY_TEXT);
  assert.equal(normalizeSettings({ quickReplyText: '@ZIV при-и-и-и-вет!!!' }).quickReplyText, DEFAULT_QUICK_REPLY_TEXT);
  assert.equal(normalizeSettings({ quickReplyText: 'Свой текст' }).quickReplyText, 'Свой текст');
  assert.ok(bundleSource('src/page-bridge.js').includes('@"ZIV"#4 при-и-и-и-вет!!!'));
});

test('Forum+ avatars reach reply previews, profile post lists and the header; the anonymizer covers previews', () => {
  // esbuild rewrites quotes, so the built code is compared with quotes normalised.
  const contentSource = bundleSource('src/content.js').replace(/"/g, "'");
  const stylesSource = bundleSource('src/styles.css');
  assert.ok(contentSource.includes("document.querySelectorAll('.PostStream-item, .PostsUserPage-list > li')"), 'profile post list must get thread avatars');
  assert.ok(contentSource.includes("document.querySelectorAll('.PostPreview')"), 'reply previews must get avatars');
  assert.ok(contentSource.includes('.SessionDropdown .Button--user'), 'header account button must get the avatar');
  assert.ok(contentSource.includes("document.querySelectorAll('.Notification')"), 'notification rows must get Forum+ avatars');
  assert.ok(stylesSource.includes('.Notification > .fp-post-avatar-host--mini'), 'notification avatar host must align like the native avatar');
  assert.ok(contentSource.includes("mention.closest('.PostPreview')"), 'anonymizer must replace preview avatars');
  assert.ok(contentSource.includes("comment.classList.contains('LoadingPost')"), 'loading placeholders get no post buttons');
  assert.ok(stylesSource.includes('.IndexPage-toolbar:has(.fp-feed-toolbar)'), 'phone toolbar must contain its float');
  assert.ok(stylesSource.includes('#app-navigation .Button'), 'phone top bar buttons stay unfilled');
});

test('Свёрнутый пост Flarum скрывает и аватар Forum+ до раскрытия', () => {
  const styles = bundleSource('src/styles.css');
  assert.match(styles, /\.Post--hidden:not\(\.revealContent\) \.Post-header \.PostUser-avatar\.fp-post-avatar-host[^{]*\{\s*display:\s*none\s*!important/);
});

test('Forum+ профиль учитывается в окнах лайков и реакций и на скриншоте поста', () => {
  const contentSource = bundleSource('src/content.js').replace(/"/g, "'");
  assert.ok(contentSource.includes(".ReactionsModal-user, .PostLikesModal-list > li > a[href*='/u/']"), 'обе разновидности списка получают аватары');
  assert.ok(contentSource.includes('.ReactionsModal, .ReactionsModal-user,'), 'открытие окна реакций запускает синхронизацию');
  assert.ok(contentSource.includes('.PostLikesModal, .PostLikesModal-list, .PostLikesModal-list .Avatar'), 'открытие окна лайков и догрузка строк запускают синхронизацию');
  assert.ok(contentSource.includes('.fp-post-avatar-host'), 'шапка PNG-карточки берёт аватар из Forum+ профиля');
  assert.ok(contentSource.includes('fpAvCrop'), 'PNG-карточка берёт кроп аватара Forum+');
  assert.ok(contentSource.includes('getBitmap(clean, 0)'), 'GIF-аватар на скриншоте берётся с первого кадра');
  assert.ok(contentSource.includes('loadPngAvatarImage'), 'загрузка аватара PNG идёт через первый кадр');
});

test('Сталкерская анонимизация привязывает позывной к аккаунту, а не к теме', async () => {
  const { buildSync } = await import('esbuild');
  const out = buildSync({
    entryPoints: [path.resolve(__dirname, '../src/modules/extension/plugins/zone-anonymizer/domEngine.ts')],
    bundle: true, write: false, format: 'cjs', platform: 'neutral', logLevel: 'silent',
  }).outputFiles[0].text;
  const mod = { exports: {} };
  vm.runInNewContext(out, { module: mod, exports: mod.exports, document: undefined, window: undefined });
  const { buildZaPersonaKey } = mod.exports;
  const key = buildZaPersonaKey(42, '  Med0nt ');
  assert.equal(key, '42/med0nt');
  assert.equal(buildZaPersonaKey(42, 'Med0nt'), key, 'сид один на весь форум — ключ не зависит от темы');
  assert.notEqual(buildZaPersonaKey(43, 'Med0nt'), key, 'перегенерация меняет ключ аккаунта');
  assert.equal(buildZaPersonaKey(0, 'Кто-то'), '0/кто-то');
});

test('снег падает по времени кадра, а не по числу кадров', () => {
  const contentSource = bundleSource('src/content.js');
  assert.ok(contentSource.includes('f.y += f.vy * frameScale'), 'скорость снега должна масштабироваться временем кадра');
  assert.ok(contentSource.includes('f.phase += 0.018 * frameScale'), 'фаза покачивания тоже зависит от времени кадра');
  assert.ok(/snowFrameInterval,\s*0\),\s*3\)/.test(contentSource), 'шаг времени ограничен, чтобы хлопья не прыгали после паузы');
});

test('значок forum+ dev стоит на одном уровне со штатными значками и берёт их размер', () => {
  const stylesSource = bundleSource('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(stylesSource, /\.fp-dev-badge-item\s*\{[^}]*vertical-align:\s*baseline/, 'значок forum+ dev выравнивается как штатные значки');
  const devBadge = stylesSource.match(/\.Badge\.fp-dev-badge\s*\{([^}]*)\}/);
  assert.ok(devBadge, 'есть правило .Badge.fp-dev-badge');
  assert.ok(!/(^|[;\s])(min-)?(width|height)\s*:/.test(devBadge[1]), 'размер значка наследуется у штатного .Badge (--size), а не задаётся в пикселях');
  assert.match(stylesSource, /\.fp-dev-badge-svg\s*\{[^}]*width:\s*100%\s*!important/, 'SVG растягивается на весь значок');
});

test('автообновление темы опрашивает форум каждые 5–10 секунд со случайным разбросом', () => {
  const contentSource = bundleSource('src/content.js');
  assert.ok(contentSource.includes('var liveDiscussionMinDelay = 5e3;'), 'нижняя граница интервала — 5 секунд');
  assert.ok(contentSource.includes('var liveDiscussionMaxDelay = 1e4;'), 'верхняя граница интервала — 10 секунд');
  assert.ok(contentSource.includes('return liveDiscussionMinDelay + Math.floor(Math.random() * (liveDiscussionMaxDelay - liveDiscussionMinDelay + 1));'), 'интервал каждый раз случайный');
  assert.ok(contentSource.includes('liveDiscussionDelay = response.ok ? nextLiveDiscussionDelay() : Math.min(liveDiscussionDelay * 2, 12e4);'), 'после ошибки интервал удваивается до 2 минут');
});

test('шаблоны сообщений: нормализация, добавление, изменение, удаление и лимит', () => {
  const plain = (value) => JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(core.normalizeComposerTemplates(null)), []);
  const normalized = core.normalizeComposerTemplates([
    { id: 'a', name: '  Привет   всем  ', body: 'Первая строка\r\nВторая' },
    { id: 'a', name: '', body: 'Дубль идентификатора' },
    { id: 'bad id!', name: 'Имя', body: '   ' },
    'не объект'
  ]);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].name, 'Привет всем');
  assert.equal(normalized[0].body, 'Первая строка\nВторая');
  assert.notEqual(normalized[1].id, normalized[0].id, 'повторяющийся идентификатор заменяется');
  assert.equal(normalized[1].name, 'Шаблон 2', 'пустое название получает номер');

  const added = core.upsertComposerTemplate([], { name: 'Таблица', body: '| a | b |' });
  assert.equal(added.length, 1);
  assert.ok(added[0].id);
  assert.equal(added[0].body, '| a | b |');

  const renamed = core.upsertComposerTemplate(added, { id: added[0].id, name: 'Новое имя', body: 'Другой текст' });
  assert.equal(renamed.length, 1);
  assert.equal(renamed[0].id, added[0].id, 'изменение сохраняет идентификатор');
  assert.equal(renamed[0].name, 'Новое имя');
  assert.equal(renamed[0].body, 'Другой текст');
  assert.equal(core.upsertComposerTemplate(added, { name: 'Пустой', body: '   ' }).length, 1, 'пустой текст не добавляется');

  const full = Array.from({ length: core.COMPOSER_TEMPLATES_LIMIT }, (_, i) => ({ name: 'Ш ' + i, body: 'Текст ' + i }));
  const normalizedFull = core.normalizeComposerTemplates(full);
  assert.equal(normalizedFull.length, core.COMPOSER_TEMPLATES_LIMIT);
  assert.equal(normalizedFull[0].id, 't1');
  assert.equal(core.upsertComposerTemplate(normalizedFull, { name: 'Лишний', body: 'Не влезает' }).length, core.COMPOSER_TEMPLATES_LIMIT, 'сверх лимита шаблон не добавляется');
  assert.equal(core.upsertComposerTemplate(normalizedFull, { id: 't2', name: 'Правка', body: 'Обновлённый текст' })[1].body, 'Обновлённый текст', 'существующий шаблон меняется и при полном списке');

  assert.deepEqual(plain(core.removeComposerTemplate(renamed, added[0].id)), []);
  assert.deepEqual(plain(core.filterComposerTemplates(normalized, 'дубль').map((item) => item.id)), [normalized[1].id]);
  assert.equal(core.filterComposerTemplates(normalized, '').length, 2);
});

test('шаблоны сообщений входят в полный бэкап и восстанавливаются из него', () => {
  const plain = (value) => JSON.parse(JSON.stringify(value));
  const settings = core.normalizeSettings(null);
  const templates = [{ id: 't1', name: 'Приветствие', body: 'Здравствуйте!' }];
  const json = core.exportFullBackup(settings, core.normalizeGradient(null), [], templates);
  const restored = core.parseFullBackup(json);
  assert.equal(restored.ok, true);
  assert.deepEqual(plain(restored.backup.templates), templates);
  assert.deepEqual(plain(core.parseFullBackup(JSON.stringify({ settings: { ui: { compactHeader: false } } })).backup.templates), [], 'старый бэкап без шаблонов не ломает импорт');
});

test('сворачиваемое меню разделов и шаблоны сообщений включаются по умолчанию и выключаются тумблерами', () => {
  const def = core.normalizeUiConfig({});
  assert.equal(def.sidebarCollapseEnabled, true);
  assert.equal(def.sidebarCollapsed, false);
  assert.equal(def.composerTemplatesEnabled, true);
  const off = core.normalizeUiConfig({ sidebarCollapseEnabled: false, sidebarCollapsed: true, composerTemplatesEnabled: false });
  assert.equal(off.sidebarCollapseEnabled, false);
  assert.equal(off.sidebarCollapsed, true);
  assert.equal(off.composerTemplatesEnabled, false);
  assert.equal(core.NEW_FEATURE_BADGES['f-sidebar-collapse'].tab, 'features');
  assert.equal(core.NEW_FEATURE_BADGES['f-composer-templates'].tab, 'features');
  assert.ok(core.PANEL_LAYOUT_IDS.postFeatures.includes('sidebarCollapseEnabled'));
  assert.ok(core.PANEL_LAYOUT_IDS.postFeatures.includes('composerTemplatesEnabled'));
  const contentSource = bundleSource('src/content.js');
  assert.match(contentSource, /classList\.toggle\((['"])fp-sidebar-collapsed\1/, 'состояние меню разделов задаёт класс на html');
  assert.ok(contentSource.includes('data-ct-insert'), 'в панели шаблонов есть кнопка вставки');
  const stylesSource = bundleSource('src/styles.css');
  assert.ok(stylesSource.includes('html.fp-sidebar-collapsed .IndexPage-nav.sideNav'), 'свёрнутое меню разделов сжимается в полосу');
});

test('оформление профилей Forum+ везде зависит от тумблера profileThemesEnabled', () => {
  const read = (name) => fs.readFileSync(path.resolve(__dirname, '../src/modules/extension/content/theme-panel/' + name + '.ts'), 'utf8');
  assert.match(read('profile-page-enhancements'), /function isProfileThemesActive\(\)\s*\{[^}]*profileThemesEnabled/);
  assert.ok(read('profile-card-application').includes('if (!isProfileThemesActive() || !extracted'));
  assert.ok(read('profile-editor-output').includes('if (!tok || !isProfileThemesActive()) return;'));
  assert.ok(read('profile-editor-output').includes('if (!isProfileThemesActive()) return;'), 'отложенный ответ FPP2 не применяется при выключенном оформлении');
  const guard = read('global-toggle-and-profile-style-guard');
  assert.ok(guard.includes('if (!card || !prof || !isProfileThemesActive()) return;'));
  assert.ok(guard.includes('if (!cardEl || !cardEl.isConnected || !isProfileThemesActive()) return;'));
  const queue = read('avatar-fetch-queue');
  assert.equal((queue.match(/isForumPlusActive\(\)/g) || []).length, 0, 'очередь аватаров не должна смотреть только на общий выключатель');
  assert.ok(queue.includes('var active = isProfileThemesActive();'));
  assert.ok(read('user-profile-cache-and-post-avatars').includes('var active = isProfileThemesActive();'));
});

test('profile banner dimming defaults to 40 percent and allows an undimmed banner', () => {
  for (const [value, expected] of [[undefined, 40], [null, 40], [NaN, 40], ['70', 40], [20, 20], [-1, 0], [0, 0], [55, 55], [101, 100]]) {
    assert.equal(core.normalizeUiConfig({ profileBannerDim: value }).profileBannerDim, expected);
  }
});

test('Музыка и история после обновления выключены, явный выбор сохраняется (#183)', () => {
  for (const enabled of [undefined, 'true', false, true]) {
    for (const history of [undefined, false, true]) {
      const ui = { profileMusicEnabled: enabled, profileMusicHistory: history, profileMusicVolume: 31 };
      const next = core.normalizeSettings({ ui }).ui;
      assert.equal(next.profileMusicEnabled, enabled === true);
      assert.equal(next.profileMusicHistory, history === true);
      assert.equal(next.profileMusicVolume, 31);
    }
  }
  const file = JSON.parse(core.exportFullBackup({}, null, [], []));
  delete file.settings.ui.profileMusicEnabled;
  delete file.settings.ui.profileMusicHistory;
  delete file.musicHistory;
  const restored = core.parseFullBackup(JSON.stringify(file)).backup;
  assert.equal(restored.settings.ui.profileMusicEnabled, false);
  assert.equal(restored.settings.ui.profileMusicHistory, false);
  assert.equal(restored.musicHistory, null);
});

test('Панель музыки попадает в сборку как статическая разметка с доступными регуляторами (#175)', () => {
  const content = bundleSource('src/content.js');
  const literal = content.match(/bar\.innerHTML\s*=\s*'([^'\r\n]+)';/);
  assert.ok(literal, 'Ожидается одна строковая константа без вычислений и подстановок в innerHTML');
  assert.match(literal[1], /<button type="button" class="fp-music-play">/);
  assert.match(literal[1], /<input type="range" min="0" max="1000" value="0" aria-label="Перемотка">/);
  assert.match(literal[1], /<input type="range" min="0" max="100" aria-label="Громкость музыки в профилях">/);
});

test('profile music links are canonical, optional and survive FPP1', () => {
  const ui = core.normalizeUiConfig({});
  assert.equal(ui.profileMusicEnabled, false);
  assert.equal(ui.profileMusicLoop, false);
  assert.equal(core.normalizeUiConfig({ profileMusicLoop: true }).profileMusicLoop, true);
  assert.equal(core.normalizeUiConfig({ profileMusicLoop: 'false' }).profileMusicLoop, false);
  assert.equal(ui.profileMusicVolume, 20);
  assert.equal(ui.profileMusicIntensity, 50);
  for (const [value, expected] of [[-1, 0], [0, 0], [75, 75], [101, 100], [NaN, 50], ['10', 50]]) {
    const config = core.normalizeUiConfig({ profileMusicIntensity: value });
    assert.equal(config.profileMusicIntensity, expected);
    assert.equal(config.profileMusicVolume, 20);
  }
  assert.equal(core.normalizeUiConfig({ profileMusicEnabled: false }).profileMusicEnabled, false);
  for (const [value, expected] of [[-1, 0], [0, 0], [101, 100], [NaN, 20], ['50', 20]]) {
    assert.equal(core.normalizeUiConfig({ profileMusicVolume: value }).profileMusicVolume, expected);
  }
  for (const [link, expected] of [
    ['https://www.youtube.com/watch?v=abcdefghijk&t=2', 'https://youtu.be/abcdefghijk'],
    ['https://youtu.be/abcdefghijk?si=test', 'https://youtu.be/abcdefghijk'],
    ['https://soundcloud.com/artist/track?utm_source=abc', 'https://soundcloud.com/artist/track'],
    ['https://on.soundcloud.com/gpuv6n3q503dlJVgnZ?si=abc', 'https://on.soundcloud.com/gpuv6n3q503dlJVgnZ'],
    ['https://on.soundcloud.com.evil.test/abcd', ''], ['https://on.soundcloud.com/abc/def', ''],
    ['https://soundcloud.com.evil.test/a/b', ''], ['https://soundcloud.com/user/sets/test?si=abc', 'https://soundcloud.com/user/sets/test'],
    ['https://soundcloud.com/user/sets/', ''], ['https://soundcloud.com/user/sets/test/private', ''],
    ['https://youtu.be/no', ''], ['https://user@youtube.com/watch?v=abcdefghijk', ''], ['', '']
  ]) {
    const code = core.encodeProfileCode({ musicUrl: link });
    assert.equal(core.decodeProfileCode(code).profile.musicUrl, expected);
    if (!expected) assert.equal(code, core.encodeProfileCode({}));
  }
});

test('profile music clips round-trip in seconds and invalid intervals revert to full playback', () => {
  const musicUrl = 'https://soundcloud.com/user/track';
  function roundTrip(musicStart, musicEnd, url = musicUrl) {
    const code = core.encodeProfileCode({ musicUrl: url, musicStart, musicEnd });
    const { profile } = core.decodeProfileCode(code);
    return [profile.musicStart, profile.musicEnd];
  }
  assert.deepEqual(roundTrip(15, 80), [15, 80]);
  assert.deepEqual(roundTrip(0, 30), [0, 30]);
  assert.deepEqual(roundTrip(1, 5, ''), [0, 0]);
  for (const pair of [[-1, 10], [2, 2], [6, 5], [0, 86401], ['1', 5], [1.5, 6]]) {
    assert.deepEqual(roundTrip(...pair), [0, 0]);
  }
});

test('Импорт истории прослушивания отклоняет повреждённые полные и частичные копии (#182)', () => {
  const track = { user: 'user', url: 'https://soundcloud.com/user/song', title: 'Track', time: 123 };
  const full = JSON.parse(core.exportFullBackup({}));
  for (const file of [{ settings: { ui: { compactFeedEnabled: true } } }, ...[2, 3, 4].map(version => ({ ...full, version }))]) {
    const parse = musicHistory => core.parseFullBackup(JSON.stringify({ ...file, musicHistory }));
    assert.equal(parse(undefined).backup.musicHistory, null);
    assert.deepEqual(structuredClone(parse([]).backup.musicHistory), []);
    assert.deepEqual(structuredClone(parse([track]).backup.musicHistory), [track]);
    for (const broken of [
      [null], null, {}, 'oops', [track, null], [track, { ...track, url: 'javascript:1' }],
      [{ ...track, user: '' }], [{ ...track, title: 'x'.repeat(161) }], [{ ...track, time: 0 }],
      [track, track], Array.from({ length: 51 }, (_, i) => ({ ...track, user: String(i) }))
    ]) {
      assert.equal(parse(broken).ok, false);
    }
  }
});

test('Profile music styles and local listening history survive backup', () => {
  for (const style of ['bars', 'wave', 'minimal', 'spectrum']) {
    assert.equal(core.normalizeUiConfig({ profileMusicStyle: style }).profileMusicStyle, style);
  }
  assert.equal(core.normalizeUiConfig({ profileMusicStyle: 'other' }).profileMusicStyle, 'bars');
  assert.equal(core.normalizeUiConfig({ profileMusicHistory: false }).profileMusicHistory, false);
  const a = { user: 'user', url: 'https://soundcloud.com/user/song', title: 'Track', time: 123 };
  const rows = core.normalizeMusicHistory([null, { ...a, url: 'javascript:1' }, a, a, { ...a, user: 'other' }]);
  assert.equal(rows.length, 2);
  assert.equal(core.normalizeMusicHistory(Array.from({ length: 60 }, (_, i) => ({ ...a, user: String(i) }))).length, 50);
  const backup = core.exportFullBackup({}, {}, [], [], [], false, rows);
  assert.deepEqual(core.parseFullBackup(backup).backup.musicHistory, rows);
  const old = JSON.parse(backup);
  delete old.musicHistory;
  delete old.settings.ui.profileMusicStyle;
  delete old.settings.ui.profileMusicHistory;
  assert.equal(core.parseFullBackup(JSON.stringify(old)).backup.musicHistory, null);
});
