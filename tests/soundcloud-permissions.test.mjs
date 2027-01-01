import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const origins = [
  'https://on.soundcloud.com/*', 'https://soundcloud.com/*', 'https://api-v2.soundcloud.com/*',
  'https://a-v2.sndcdn.com/*', 'https://wave.sndcdn.com/*'
];
const images = ['https://*/*', 'http://*/*'];
const forum = { id: 'forum-plus', url: 'https://forum.exbo.net/u/example' };
const track = 'https://soundcloud.com/example/song';
const resolve = 'FP_RESOLVE_PROFILE_MUSIC';
const info = 'FP_PROFILE_MUSIC_INFO';
const request = 'FP_REQUEST_SOUNDCLOUD_ACCESS';

test('SoundCloud does not add required hosts or change the optional host patterns', () => {
  const manifest = JSON.parse(read('manifests/base.json'));
  assert.deepEqual(manifest.host_permissions.filter(host => /soundcloud|sndcdn/.test(host)), []);
  assert.deepEqual(manifest.optional_host_permissions, images);
});

function worker() {
  let handler, removed;
  const changes = [];
  const state = {
    granted: [], checks: [], tabs: [], calls: [], messages: [],
    local: { exboQrSettings: { ui: { profileMusicEnabled: true } },
      fpSoundCloudClient: { id: '0'.repeat(32), until: Date.now() + 86400000 } }
  };
  const chrome = {
    runtime: {
      id: forum.id, onMessage: { addListener(fn) { handler = fn; } }, onInstalled: { addListener() {} },
      getURL: path => 'chrome-extension://forum-plus/' + path
    },
    storage: {
      local: { async get() {
        const snapshot = structuredClone(state.local);
        if (state.readDelay) await state.readDelay;
        return snapshot;
      } },
      onChanged: { addListener(fn) { changes.push(fn); } }
    },
    tabs: {
      create({ url }, done) { state.tabs.push(url); done({ id: 1 }); },
      async query(filter) { state.filter = filter.url; return [{ id: 1 }, { id: 2 }]; },
      async sendMessage(id, message) {
        state.messages.push([id, message.type]);
        if (id === 1) throw new Error('Вкладка закрыта');
        state.receive?.(message, { id: forum.id });
      }
    },
    permissions: {
      contains({ origins }, done) {
        state.checks.push([...origins]);
        done(origins.every(origin => state.granted.includes(origin) || state.granted.includes('https://*/*')));
      },
      onRemoved: { addListener(fn) { removed = fn; } }
    }
  };
  state.send = (type, url = track, sender = forum) => new Promise(reply => {
    if (!handler({ type, url }, sender, data => reply(structuredClone(data)))) reply(undefined);
  });
  state.revoke = () => {
    state.granted = origins.slice(1);
    removed?.({ origins: origins.slice(0, 1) });
  };
  state.disable = (musicOnly = false) => {
    if (musicOnly) {
      state.local.exboQrSettings.ui.profileMusicEnabled = false;
      for (const listener of changes) listener({ exboQrSettings: { newValue: state.local.exboQrSettings } }, 'local');
      return;
    }
    state.local.fpp_global_enabled = false;
    for (const listener of changes) listener({ fpp_global_enabled: { newValue: false } }, 'local');
  };
  const fetch = async (url, options) => {
    state.calls.push(url);
    state.onFetch?.(options.signal);
    if (state.reply) return state.reply(url);
    return Response.json({ kind: 'track', duration: 42000,
      media: { transcodings: [{ format: { protocol: 'cbc-encrypted-hls' },
        url: 'https://api-v2.soundcloud.com/media/test' }] } });
  };
  const ctx = { URL, chrome, AbortController, AbortSignal, fetch };
  state.now = Date.now();
  ctx.Date = class extends Date { static now() { return state.now; } };
  vm.runInNewContext(read('src/modules/extension/core/profile-music-url.ts'), ctx);
  vm.runInNewContext(read('src/background.js'), ctx);
  return state;
}

test('Ограничение SoundCloud учитывает обе формы Retry-After для треков, коротких ссылок и редактора (#194)', async () => {
  for (const [status, header, wait] of [[429, '12', 12000], [503, 'Thu, 01 Jan 1970 00:01:00 GMT', 60000], [429, '', 60000]]) {
    const state = worker();
    state.granted = origins;
    state.reply = () => new Response('', { status, headers: {
      'Retry-After': header, Date: 'Thu, 01 Jan 1970 00:00:00 GMT'
    } });
    const retryAt = state.now + wait;
    for (const url of [track, 'https://on.soundcloud.com/test123']) {
      assert.deepEqual(await state.send(resolve, url), { error: 'rateLimit', retryAt });
    }
    state.now = retryAt - 1;
    assert.deepEqual(await state.send(info), { error: 'rateLimit', retryAt });
    assert.equal(state.calls.length, 1);
    assert.equal((await state.send(resolve, 'https://youtu.be/0123456789A')).youtube, true);
    state.reply = null;
    state.now++;
    assert.equal((await state.send(resolve)).widget, true);
    assert.equal(state.calls.length, 2);
  }
});

test('Ошибки короткой ссылки, пропавшего трека и временного сбоя различаются (#194)', async () => {
  for (const [url, status, error] of [
    ['https://on.soundcloud.com/test123', 404, 'share'],
    ['https://on.soundcloud.com/test123', 502, 'network'],
    [track, 410, 'track'], [track, 503, 'network']
  ]) {
    const state = worker();
    state.granted = origins;
    state.reply = () => new Response('', { status });
    assert.deepEqual(await state.send(resolve, url), { error });
  }
});

test('Временная ошибка при получении списка или потока не превращается в пустой список и неподдерживаемый формат (#194)', async () => {
  for (const playlist of [true, false]) {
    const state = worker();
    state.granted = origins;
    state.reply = url => url.includes('/resolve?')
      ? Response.json(playlist ? { kind: 'playlist', tracks: [{ id: 1 }] } : {
        kind: 'track', media: { transcodings: [{ format: { protocol: 'progressive', mime_type: 'audio/mpeg' },
          url: 'https://api-v2.soundcloud.com/media/test' }] }
      })
      : new Response('', { status: 503 });
    assert.deepEqual(await state.send(resolve), { error: 'network' });
    assert.equal(state.calls.length, 2);
  }
});

test('Music info and playback never prompt or fetch without complete access and explicit opt-in', async () => {
  const state = worker();
  state.granted = origins.slice(0, -1);
  for (const type of [resolve, info]) {
    assert.deepEqual(await state.send(type, 'https://on.soundcloud.com/test123'), { error: 'permission' });
  }
  assert.deepEqual(state.checks[0], origins);
  state.granted = origins;
  for (const settings of [{}, { profileMusicEnabled: false }, { profileMusicEnabled: 'true' }]) {
    state.local.exboQrSettings.ui = settings;
    for (const type of [resolve, info]) assert.deepEqual(await state.send(type), { error: 'disabled' });
  }
  state.local.exboQrSettings.ui = { profileMusicEnabled: true };
  state.local.fpp_global_enabled = false;
  for (const type of [resolve, info]) assert.deepEqual(await state.send(type), { error: 'disabled' });
  assert.deepEqual(state.calls, []);
  assert.deepEqual(state.tabs, []);
});

test('Отключение до ответа хранилища отменяет запрос SoundCloud даже после нового включения (#185)', async () => {
  for (const type of [resolve, info]) for (const musicOnly of [true, false]) {
    const state = worker();
    state.granted = origins;
    const gate = Promise.withResolvers();
    state.readDelay = gate.promise;
    const pending = state.send(type);
    state.disable(musicOnly);
    state.local.exboQrSettings.ui.profileMusicEnabled = true;
    state.local.fpp_global_enabled = true;
    gate.resolve();
    assert.deepEqual(await pending, { error: 'disabled' });
    assert.equal(state.calls.length, 0);
    assert.equal((await state.send(type)).error, undefined);
    assert.equal(state.calls.length, 1);
  }
});

test('YouTube needs no SoundCloud access', async () => {
  const state = worker();
  for (const type of [resolve, info]) {
    assert.equal((await state.send(type, 'https://youtu.be/0123456789A')).youtube, true);
  }
  assert.deepEqual(state.checks, []);
  assert.deepEqual(state.calls, []);
});

test('Music cache is inaccessible after permission withdrawal or disabling music', async () => {
  const state = worker();
  state.granted = images;
  assert.equal((await state.send(info)).duration, 42);
  assert.equal((await state.send(resolve)).widget, true);
  assert.equal((await state.send(resolve)).widget, true);
  state.granted = [];
  assert.deepEqual(await state.send(resolve), { error: 'permission' });
  state.granted = origins;
  state.local.exboQrSettings.ui.profileMusicEnabled = false;
  assert.deepEqual(await state.send(resolve), { error: 'disabled' });
  assert.equal(state.calls.length, 2);
  assert.deepEqual(state.tabs, []);
});

test('Removing access cancels an active SoundCloud request and blocks a late result', async () => {
  const state = worker();
  state.granted = origins;
  let signal;
  state.onFetch = active => { signal = active; state.revoke(); };
  assert.deepEqual(await state.send(resolve), { error: 'permission' });
  assert.equal(signal.aborted, true);
  assert.equal(state.calls.length, 1);
});

function forumPlayer(state, url = track) {
  const ctx = {
    chrome: { runtime: {
      id: forum.id, onMessage: { addListener(fn) { state.receive = fn; } },
      sendMessage: msg => state.send(msg.type, msg.url)
    } },
    window: new EventTarget(), document: new EventTarget(), location: new URL(forum.url),
    navigator: { userActivation: { hasBeenActive: false } },
    core: { normalizeProfileMusicUrl: value => value }, settings: { ui: { profileMusicVolume: 20 } },
    profileEditorModal: { hidden: true }, clearTimeout, setTimeout, cancelAnimationFrame() {},
    refreshProfileMusicBar() {}, setProfileMusicGain() {}
  };
  vm.runInNewContext(read('src/modules/extension/content/theme-panel/profile-music.ts'), ctx);
  const cls = { add() {}, remove() {}, toggle() {} };
  ctx.profileMusic = {
    attempt: 0, url, user: 'example', bar: { classList: cls, contains: () => false },
    button: { classList: cls, setAttribute() {}, removeAttribute() {} }, seek: {}
  };
  ctx.createProfileAudio = player => {
    player.context = { state: 'running', async close() {} };
    player.audio = { pause() {}, async play() {}, removeAttribute() {}, load() {} };
  };
  state.attached = [];
  ctx.attachProfileStream = (_player, stream) => state.attached.push(stream.url);
  return ctx;
}

test('Отложенный запуск заново проверяет доступ до подключения источника даже до события отзыва (#185)', async () => {
  for (const granted of [false, true]) {
    const state = worker();
    state.granted = origins;
    const ctx = forumPlayer(state), player = ctx.profileMusic;
    const stream = { title: 'Test', url: 'https://test.invalid/audio' };
    ctx.chrome.runtime.sendMessage = async msg => {
      const result = await state.send(msg.type, msg.url);
      return result?.error ? result : stream;
    };
    await ctx.loadProfileMusic(player);
    assert.equal(player.blocked, true);
    assert.deepEqual(state.attached, []);
    if (!granted) state.granted = [];
    ctx.navigator.userActivation.hasBeenActive = true;
    ctx.retryBlockedProfileMusic({ isTrusted: true, target: {} });
    await new Promise(setImmediate);
    assert.deepEqual(state.attached, granted ? [stream.url] : []);
    assert.equal(state.calls.length, 1, 'при подтверждённом доступе используем кэш фона');
    if (!granted) {
      assert.equal(player.button.textContent, 'Нет доступа к SoundCloud');
      state.granted = origins;
      player.failed = false;
      await ctx.loadProfileMusic(player);
      assert.deepEqual(state.attached, [stream.url]);
    }
  }
});

test('Отзыв SoundCloud после перезапуска фона останавливает вкладки, не затрагивая YouTube (#185)', async () => {
  for (const youtube of [false, true]) {
    const state = worker();
    const ctx = forumPlayer(state, youtube ? 'https://youtu.be/0123456789A' : track);
    const player = ctx.profileMusic;
    let stopped = 0;
    player.widget = { destroy() { stopped++; } };
    player.playing = true;
    state.revoke();
    await new Promise(setImmediate);
    assert.equal(state.filter, 'https://forum.exbo.net/*');
    assert.deepEqual(state.messages.map(([id]) => id), [1, 2]);
    assert.equal(stopped, youtube ? 0 : 1);
    assert.equal(player.playing, youtube);
    assert.equal(state.calls.length, 0);
  }
});

test('Отзыв доступа исключает запоздалый результат в плеере и освобождает прямой поток (#185)', async () => {
  const state = worker();
  const ctx = forumPlayer(state), player = ctx.profileMusic;
  const pending = Promise.withResolvers();
  ctx.chrome.runtime.sendMessage = () => pending.promise;
  const loading = ctx.loadProfileMusic(player);
  ctx.createProfileAudio(player);
  let paused = false;
  player.audio.pause = () => { paused = true; };
  state.revoke();
  await new Promise(setImmediate);
  pending.resolve({ title: 'Late', url: 'https://test.invalid/stale' });
  await loading;
  assert.equal(paused, true);
  assert.equal(player.audio, null);
  assert.equal(player.failed, true);
  assert.equal(player.button.textContent, 'Нет доступа к SoundCloud');
  assert.deepEqual(state.attached, []);
});

test('Music info respects a delayed permission event and disabling Forum+ in flight', async () => {
  const state = worker();
  state.granted = origins;
  state.onFetch = () => { state.granted = []; };
  assert.deepEqual(await state.send(info), { error: 'permission' });
  state.granted = origins;
  state.onFetch = state.disable;
  assert.deepEqual(await state.send(info), { error: 'disabled' });
});

test('Only a dedicated request from our forum script opens the SoundCloud page', async () => {
  const state = worker();
  await state.send(request, track, { ...forum, id: 'other' });
  await state.send(request, track, { ...forum, url: 'https://forum.exbo.net.example/' });
  assert.deepEqual(state.tabs, []);
  assert.deepEqual(await state.send(request), { ok: true, opened: true });
  state.granted = images;
  assert.deepEqual(await state.send(request), { ok: true, granted: true });
  assert.deepEqual(state.tabs, ['chrome-extension://forum-plus/permissions.html?reason=soundcloud']);
  assert.deepEqual(state.calls, []);
});

test('Permission page only requests the indicated origins on click and keeps image access separate', () => {
  const html = read('src/pages/permissions.html');
  for (const reason of ['soundcloud', 'palette', 'save', 'png']) {
    const soundCloud = reason === 'soundcloud';
    const elements = {};
    for (const [, id] of html.matchAll(/ id="([^"]+)"/g)) {
      elements[id] = { classList: { toggle() {} }, addEventListener(type, fn) { this[type] = fn; } };
    }
    const hosts = [];
    elements.hosts.appendChild = item => hosts.push(item.textContent);
    const document = { getElementById: id => elements[id], createElement: () => ({}) };
    const checks = [], requests = [];
    const chrome = { runtime: {}, permissions: {
      contains({ origins }, done) { checks.push([...origins]); done(false); },
      request({ origins }, done) { requests.push([...origins]); done(false); }
    } };
    const window = { location: { search: '?reason=' + reason } };
    vm.runInNewContext(read('src/pages/permissions.js'), { chrome, document, window, URL, URLSearchParams });
    assert.equal(elements.images.hidden, soundCloud);
    assert.equal(elements.soundcloud.hidden, !soundCloud);
    assert.deepEqual(hosts, soundCloud ? origins.map(origin => new URL(origin).hostname) : []);
    assert.deepEqual(checks, [soundCloud ? origins : images]);
    assert.deepEqual(requests, []);
    elements.grant.click();
    assert.deepEqual(requests, checks);
    assert.match(elements.status.textContent, /Доступ не выдан/);
  }
});
