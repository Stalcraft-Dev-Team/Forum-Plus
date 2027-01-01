import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const worker = fs.readFileSync(new URL('../src/background.js', import.meta.url), 'utf8');

function musicDraft(enabled, reply = async () => ({ duration: 123 })) {
  const elements = new Map(), sent = [], timers = new Set(), previews = [];
  function element(selector) {
    if (selector === '[data-pe-links-list]' || selector === '[data-pe-preview]') return null;
    if (!elements.has(selector)) {
      const handlers = {};
      elements.set(selector, {
        value: '', tagName: 'INPUT', disabled: false,
        getAttribute: key => key === 'data-pe-field' ? 'musicUrl' : null,
        setAttribute() {}, setCustomValidity() {}, replaceChildren() {}, add() {},
        addEventListener(name, fn) { handlers[name] = fn; },
        fire(name, isTrusted = true) { return handlers[name]?.({ isTrusted }); },
        click() { if (!this.disabled) return this.fire('click'); }
      });
    }
    return elements.get(selector);
  }
  const input = element('#fp-pe-music'), status = element('[data-pe-field="status"]');
  status.getAttribute = () => 'status';
  const ctx = {
    URL, location: { pathname: '/u/example' }, core: { normalizeProfileCustomization: x => ({ ...x }) },
    profileEditorModal: {
      hidden: false, querySelector: element,
      querySelectorAll: s => s === '[data-pe-field]' ? [input, status] : []
    },
    settings: { ui: { profileMusicEnabled: enabled } }, isForumPlusActive: () => true,
    profileDraft: { musicUrl: '' }, profileMusicPreview: null, profileMusic: null, pendingProfileMusicEnable: null,
    renderProfilePreviewAndCode() {}, releaseProfileAudio() {},
    loadProfileMusic: player => previews.push(player.url),
    Option: class {}, MutationObserver: class { observe() {} },
    AudioContext: class { async resume() {} },
    chrome: { runtime: { sendMessage(msg) { sent.push(msg); return reply(msg); } } },
    setTimeout(fn) { timers.add(fn); return fn; }, clearTimeout(fn) { timers.delete(fn); }
  };
  const run = name => vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/' + name + '.ts', import.meta.url), 'utf8'), ctx);
  run('core/profile-music-url');
  ctx.core.normalizeProfileMusicUrl = ctx.normalizeProfileMusicUrl;
  run('content/theme-panel/profile-editor-links-and-fields');
  run('content/theme-panel/profile-clip-picker');
  ctx.syncProfileEditorFieldsFromDraft();
  return {
    ctx, element, sent, previews, run,
    type(url) { input.value = url; input.fire('input'); },
    async flush() { for (const fn of timers) { timers.delete(fn); await fn(); } }
  };
}

test('Ввод и восстановление черновика не запрашивают данные SoundCloud (#183)', async () => {
  for (const enabled of [false, true]) {
    const d = musicDraft(enabled);
    for (const url of ['https://soundcloud.com/user/song', 'https://on.soundcloud.com/test123', 'https://soundcloud.com/user/sets/list']) {
      d.type(url);
      await d.flush();
      d.ctx.syncProfileEditorFieldsFromDraft();
      await d.flush();
      assert.equal(d.sent.length, 0);
      assert.equal(d.element('[data-pe-listen]').disabled, !enabled);
      if (!enabled) {
        await d.element('[data-pe-load-music]').click();
        d.element('[data-pe-listen]').click();
        assert.equal(d.sent.length + d.previews.length, 0);
      }
    }
  }
});

test('Запрос шкалы только по кнопке, после смены ссылки и закрытия устаревшие ответы игнорируются (#183)', async () => {
  let finish;
  const d = musicDraft(true, () => new Promise(resolve => { finish = resolve; }));
  const load = d.element('[data-pe-load-music]');
  d.type('https://soundcloud.com/user/song?si=discard');
  const pending = load.click();
  assert.equal(d.sent[0]?.type, 'FP_PROFILE_MUSIC_INFO');
  assert.equal(d.sent[0].url, 'https://soundcloud.com/user/song');
  d.type('https://soundcloud.com/user/sets/list');
  finish({ duration: 99 });
  await pending;
  assert.equal(d.ctx.clipDuration, 0);
  const album = load.click();
  assert.equal(d.sent[1].type, 'FP_PROFILE_MUSIC_INFO');
  d.ctx.cancelProfileMusicInfo();
  d.ctx.profileEditorModal.hidden = true;
  finish({ playlist: true, tracks: [{ id: 8, url: 'https://soundcloud.com/user/song' }] });
  await album;
  assert.equal(d.ctx.editorAlbum, null);
  assert.equal(d.sent.length, 2);
});

test('Отключение музыки при открытом редакторе блокирует загрузку и отбрасывает запоздалый ответ (#183)', async () => {
  let finish;
  const d = musicDraft(true, () => new Promise(resolve => { finish = resolve; }));
  const load = d.element('[data-pe-load-music]');
  d.type('https://soundcloud.com/user/song');
  for (const selector of ['[data-pe-load-music]', '[data-pe-listen]', '.fp-clip-play']) {
    await d.element(selector).fire('click', false);
  }
  assert.equal(d.previews.length + d.sent.length, 0);
  const pending = load.click();
  d.ctx.settings.ui.profileMusicEnabled = false;
  d.ctx.syncMusicEditorAccess();
  finish({ duration: 54 });
  await pending;
  assert.equal(d.ctx.clipDuration, 0);
  assert.equal(load.disabled, true);
  assert.equal(d.element('[data-pe-listen]').disabled, true);
  d.ctx.settings.ui.profileMusicEnabled = true;
  d.ctx.syncMusicEditorAccess();
  assert.equal(load.disabled, false);
  assert.equal(d.sent.length, 1);
  d.element('.fp-clip-play').click();
  assert.equal(d.previews.length, 1);
});

function musicGlobalToggle(enabled) {
  const d = musicDraft(true);
  const { ctx } = d, started = [], writes = [], statuses = [];
  Object.assign(ctx, {
    globalEnabled: enabled, isForumPlusActive: () => ctx.globalEnabled,
    GLOBAL_ENABLED_KEY: 'global', galleryModal: null, mediaLightbox: null,
    clearHoveredPostHighlight() {}, document: { getElementById() {} },
    syncGlobalToggleUi() {}, syncForumThemeRoot() {}, syncLauncherAndPanelLayout() {},
    applyPostEnhancements() {}, setStatus(text) { statuses.push(text); },
    syncProfileEnhancementsHook() { if (ctx.canLoadProfileMusic()) started.push(writes.length); },
    safeStorageSet(values, area) {
      assert.equal(area, 'local');
      return new Promise(resolve => writes.push({ enabled: values.global, resolve }));
    }
  });
  const file = new URL('../src/modules/extension/content/theme-panel/global-toggle-and-profile-style-guard.ts', import.meta.url);
  const source = fs.readFileSync(file, 'utf8');
  vm.runInNewContext(source.slice(source.indexOf('function setGlobalEnabled'), source.indexOf('syncGlobalToggleUiHook =')), ctx);
  return { ...d, started, writes, statuses };
}

test('На открытом профиле общий переключатель запускает музыку только после подтверждения записи (#190)', async () => {
  for (const result of ['saved', 'rejected', 'cancelled', 'another-tab']) {
    const { ctx, writes, started, statuses } = musicGlobalToggle(false);
    const pending = ctx.setGlobalEnabled(true, true, true);
    assert.equal(writes[0].enabled, true);
    assert.equal(ctx.globalEnabled, false);
    assert.equal(statuses.length + started.length, 0);
    if (result === 'cancelled' || result === 'another-tab') {
      ctx.setGlobalEnabled(false, result === 'cancelled', false);
      if (result === 'cancelled') {
        assert.equal(writes[1].enabled, false);
        writes[1].resolve(true);
      } else assert.equal(writes.length, 1);
    }
    writes[0].resolve(result !== 'rejected');
    await pending;
    assert.equal(ctx.globalEnabled, result === 'saved');
    assert.deepEqual(started, result === 'saved' ? [1] : []);
    if (result === 'rejected') assert.match(statuses.at(-1), /не удалось/i);
    if (result === 'cancelled' || result === 'another-tab') assert.equal(statuses.length, 0);
  }
});

test('Переключение Forum+ в другой вкладке возвращает предпрослушивание без изменения ссылки (#175)', () => {
  const d = musicGlobalToggle(true);
  const listen = d.element('[data-pe-listen]'), load = d.element('[data-pe-load-music]');
  d.type('https://soundcloud.com/user/song');
  listen.click();
  assert.equal(d.previews.length, 1);
  d.ctx.setGlobalEnabled(false, false, false);
  assert.equal(d.ctx.profileMusicPreview, null);
  assert.equal(listen.disabled && load.disabled, true);
  d.ctx.setGlobalEnabled(true, false, false);
  assert.equal(listen.disabled || load.disabled, false);
  assert.equal(d.previews.length, 1);
  listen.click();
  assert.equal(d.previews.length, 2);
  assert.equal(d.writes.length + d.sent.length, 0);
});

test('Явная загрузка альбома возвращает выбор и шкалу без автозапуска (#183)', async () => {
  const track = { id: 8, title: 'Test', url: 'https://soundcloud.com/user/song', duration: 67 };
  const d = musicDraft(true, async msg => msg.url.startsWith('https://on.soundcloud.com/')
    ? { playlist: true, tracks: [track] } : { duration: 67, samples: [0.5] });
  d.type('https://on.soundcloud.com/test123');
  await d.element('[data-pe-load-music]').click();
  assert.equal(d.element('#fp-pe-album').hidden, false);
  assert.equal(d.ctx.clipDuration, 67);
  assert.deepEqual(d.sent.map(m => m.type), ['FP_PROFILE_MUSIC_INFO', 'FP_PROFILE_MUSIC_INFO']);
  assert.equal(d.previews.length, 0);
  d.element('[data-pe-listen]').click();
  assert.equal(d.previews.length, 1);
  d.type('https://youtu.be/0123456789a');
  assert.equal(d.element('[data-pe-load-music]').hidden, true);
  assert.equal(d.sent.length, 2);
});

function draftWithClip(url, start, end) {
  const d = musicDraft(true, async () => ({ duration: 8.5, samples: [] }));
  const { ctx } = d;
  ctx.clipRail.style = { setProperty() {} };
  ctx.clipRail.querySelector = () => ({ getContext: () => ({ clearRect() {}, fillRect() {} }) });
  ctx.profileDraft = { musicUrl: url, musicStart: start, musicEnd: end };
  ctx.syncProfileEditorFieldsFromDraft();
  return d;
}

function profileMusicEditor() {
  const read = path => fs.readFileSync(new URL('../src/modules/extension/' + path, import.meta.url), 'utf8');
  const bundle = JSON.parse(read('bundles.json')).core;
  const scope = vm.createContext({ URL, atob, btoa, TextEncoder, TextDecoder });
  vm.runInContext(bundle.open + bundle.files.map(read).join('\n') + bundle.close, scope);
  const musicUrl = 'https://soundcloud.com/user/sets/list';
  const { ctx, element, sent, previews, run, type } = draftWithClip(musicUrl, 2, 6);
  let saved;
  Object.assign(ctx, {
    core: scope.EXBO_QR_CORE, PROFILE_DRAFT_KEY: 'draft',
    window: { localStorage: { getItem: () => saved, setItem(_key, value) { saved = value; } } },
    getActiveProfilePageContext: () => null, applyExtensionThemeAttrs() {}, getForumOrigin: () => '',
    updateProfileOutputFields() {}
  });
  element('[data-pe-status]').classList = { toggle() {} };
  element('[data-pe-len]').classList = { remove() {} };
  element('#fp-pe-music').focus = () => {};
  element('#fp-pe-start').focus = () => {};
  const copy = element('[data-pe-copy]');
  copy.getAttribute = () => 'code';
  const fields = ctx.profileEditorModal.querySelectorAll;
  ctx.profileEditorModal.querySelectorAll = s => s === '[data-pe-copy]' ? [copy] : fields(s);
  ctx.profileEditorModal.addEventListener = () => {};
  for (const file of ['profile-draft-and-short-codes', 'profile-page-enhancements', 'profile-editor-output', 'profile-editor-import-and-banner']) {
    run('content/theme-panel/' + file);
  }
  const start = element('#fp-pe-start'), end = element('#fp-pe-end'), mode = element('#fp-pe-music-mode');
  const status = element('[data-pe-field="status"]');
  const reopen = () => { ctx.closeProfileEditorModal(); ctx.openProfileEditorModal(); };
  const change = (field, value) => { field.value = value; field.fire(field === mode ? 'change' : 'input'); };
  element('[data-pe-import-input]').value = ctx.core.encodeProfileCode({ musicUrl, musicTrackId: 7, musicStart: 2, musicEnd: 6 });
  element('[data-pe-import-btn]').click();
  return { ctx, element, sent, previews, type, copy, musicUrl, start, end, mode, status, reopen, change };
}

test('Ошибка времени не стирает отрезок при автосохранении, но блокирует копирование и прослушивание', () => {
  const { ctx, element, sent, previews, type, copy, musicUrl, start, end, mode, status, reopen, change } = profileMusicEditor();
  for (const invalid of ['0:09', '0:']) {
    change(start, invalid);
    change(status, 'Статус ' + invalid);
    copy.click();
    element('[data-pe-listen]').click();
    element('.fp-clip-play').click();
    assert.match(element('[data-pe-status]').textContent, /Проверьте начало/);
    assert.equal(sent.length + previews.length, 0);
    reopen();
    assert.deepEqual([mode.value, start.value, end.value], ['clip', '0:02', '0:06']);
    assert.equal(ctx.profileDraft.musicTrackId, 7);
    assert.equal(status.value, 'Статус ' + invalid);
  }
  change(start, '0:03');
  change(end, '0:');
  type(musicUrl + '?si=discard');
  reopen();
  assert.deepEqual([ctx.profileDraft.musicTrackId, start.value, end.value], [7, '0:03', '0:06']);
  change(end, '0:');
  type('https://soundcloud.com/user/another');
  reopen();
  assert.deepEqual([mode.value, ctx.profileDraft.musicTrackId], ['full', 0]);
  change(mode, 'clip');
  change(start, '0:02');
  type('https://soundcloud.com/user/third');
  assert.deepEqual([mode.value, start.value, end.value], ['full', '0:00', '0:30']);
  change(mode, 'clip');
  change(end, '0:');
  change(mode, 'full');
  reopen();
  assert.equal(mode.value, 'full');
});

test('Возврат к той же ссылке восстанавливает песню и отрезок, очистка удаляет их', () => {
  const { ctx, element, sent, previews, type, copy, musicUrl, start, end, mode, status, reopen, change } = profileMusicEditor();
  const interval = () => [ctx.profileDraft.musicTrackId, mode.value, start.value, end.value];
  const original = [7, 'clip', '0:02', '0:06'];
  type('https://soundcloud.com/user/sets/');
  change(status, 'новый статус');
  copy.click();
  element('[data-pe-listen]').click();
  element('[data-pe-load-music]').click();
  assert.equal(sent.length + previews.length, 0);
  assert.match(element('[data-pe-status]').textContent, /ссылку/);
  type(musicUrl);
  assert.deepEqual(interval(), original);
  type(musicUrl.slice(0, -1));
  assert.equal(mode.value, 'full');
  type(musicUrl);
  assert.deepEqual(interval(), original);
  type('https://soundcloud.com/user/sets/');
  reopen();
  assert.equal(ctx.profileDraft.musicUrl, musicUrl);
  assert.equal(status.value, 'новый статус');
  assert.deepEqual(interval(), original);
  type('');
  reopen();
  assert.equal(ctx.profileDraft.musicUrl, '');
  type(musicUrl);
  assert.deepEqual(interval(), [0, 'full', '0:00', '0:30']);
  assert.equal(sent.length + previews.length, 0);
});

test('После возврата к ссылке выбор «Целиком» отменяет восстановление прежнего отрезка', () => {
  const { ctx, type, start, end, mode, change, reopen } = profileMusicEditor();
  const url = 'https://soundcloud.com/user/song';
  type(url);
  change(mode, 'clip');
  change(start, '0:02');
  change(end, '0:06');
  type(url.slice(0, -1));
  type(url);
  assert.equal(mode.value, 'clip');
  assert.equal(ctx.profileDraft.musicEnd, 6);
  change(mode, 'full');
  type(url.slice(0, -1));
  type(url);
  reopen();
  assert.equal(mode.value, 'full');
  assert.equal(ctx.profileDraft.musicEnd, 0);
});

test('Копирование кода профиля учитывает порядок запросов, изменение полей и закрытие', async () => {
  for (const action of ['copy', 'edit', 'close', 'same', 'error']) {
    const { ctx, element, copy, change, start, reopen } = profileMusicEditor();
    const pending = [], clipboard = [], cached = [];
    Object.assign(ctx, {
      getCurrentSessionUsername: () => 'tester',
      navigator: { clipboard: { async writeText(value) { clipboard.push(value); } } },
      recordUserProfileCacheHook: (_, profile) => cached.push(profile.musicStart),
      sendBgMessage: () => new Promise(resolve => pending.push(resolve))
    });
    change(start, '0:03');
    copy.click();
    if (action === 'close') reopen();
    else if (action !== 'same') change(start, '0:04');
    if (action === 'copy' || action === 'error') {
      copy.click();
      pending[1]({ ok: true, token: 'd:second' });
      await new Promise(resolve => setImmediate(resolve));
    }
    if (action === 'same') {
      copy.getAttribute = () => 'link';
      copy.click();
      assert.equal(pending.length, 1);
    }
    pending[0](action === 'error' ? { ok: false, error: 'Старый отказ' } : { ok: true, token: 'd:first' });
    await new Promise(resolve => setImmediate(resolve));
    if (action === 'same') {
      assert.deepEqual(clipboard, [element('[data-pe-out-link]').value]);
      assert.deepEqual(cached, [3]);
    } else if (action === 'copy' || action === 'error') {
      assert.deepEqual(clipboard, ['FPP2:d:second']);
      assert.equal(element('[data-pe-out-code]').value, clipboard[0]);
      assert.deepEqual(cached, [4]);
    } else {
      assert.deepEqual(clipboard, []);
      assert.deepEqual(cached, []);
    }
    assert.doesNotMatch(element('[data-pe-status]').textContent, /Старый отказ|Сжимаем/);
  }
});

test('Запоздалый отказ буфера не копирует другое поле и не перетирает статус', async () => {
  for (const action of ['copy', 'edit', 'close', 'denied']) {
    const { ctx, element, copy, change, start, reopen } = profileMusicEditor();
    const first = Promise.withResolvers();
    let attempts = 0, selected = 0;
    const status = element('[data-pe-status]');
    const field = element('[data-pe-out-code]');
    field.select = () => { selected++; };
    field.focus = () => {};
    Object.assign(ctx, {
      getCurrentSessionUsername: () => '',
      navigator: { clipboard: { writeText: () => ++attempts === 1 ? first.promise : Promise.resolve() } },
      document: { execCommand: () => false },
      sendBgMessage: async () => ({ ok: true, token: 'd:first' })
    });
    copy.click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(attempts, 1);
    if (action === 'copy') {
      copy.getAttribute = () => 'link';
      copy.click();
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(attempts, 2);
    } else if (action === 'edit') change(start, '0:04');
    else if (action === 'close') reopen();
    const before = status.textContent;
    first.reject(new Error('Нет доступа к буферу'));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(selected, action === 'denied' ? 1 : 0);
    if (action === 'denied') assert.match(status.textContent, /Ctrl\+C/);
    else assert.equal(status.textContent, before);
  }
});

test('После уточнения длительности проверяем исправленный интервал, не принимаем незавершённый ввод (#191)', async () => {
  for (const [start, valid] of [['0:21', true], ['0:', false]]) {
    const { ctx, element } = draftWithClip('https://soundcloud.com/user/song', 1, 19);
    const field = element('#fp-pe-start');
    field.value = start;
    field.fire('input');
    const listen = element('[data-pe-listen]');
    assert.equal(listen.disabled, true);
    await element('[data-pe-load-music]').click();
    assert.equal(element('#fp-pe-end').value, '0:08');
    assert.equal(field.value, valid ? '0:00' : start);
    assert.equal(element('#fp-pe-time-error').hidden, valid);
    assert.equal(listen.disabled, !valid);
    assert.deepEqual([ctx.profileDraft.musicStart, ctx.profileDraft.musicEnd], [0, valid ? 8 : 0]);
  }
});

test('Первое предпрослушивание альбома получает уточнённый отрезок, следующие песни его не наследуют (#191)', async () => {
  const { ctx, element } = draftWithClip('https://soundcloud.com/user/sets/list', 20, 30);
  element('[data-pe-listen]').click();
  const preview = ctx.profileMusicPreview;
  const track = { id: 8, title: 'First', url: 'https://soundcloud.com/user/song', duration: 8.5 };
  preview.album = { playlist: true, tracks: [track] };
  ctx.showAlbumTrackPicker(preview.album);
  await new Promise(setImmediate);
  assert.equal(ctx.profileMusicPreview, preview);
  assert.deepEqual([preview.start, preview.end], [0, 8]);
  assert.deepEqual([ctx.profileDraft.musicStart, ctx.profileDraft.musicEnd], [0, 8]);
  Object.assign(preview, { trackIndex: 1, albumStartIndex: 0, start: 0, end: 0, configStart: 0, configEnd: 8 });
  ctx.setProfileClipDuration(6);
  assert.deepEqual([preview.start, preview.end, preview.configStart, preview.configEnd], [0, 0, 0, 6]);
});

test('Недоступная стартовая запись не заменяет границы черновика длительностью другой песни (#191)', async () => {
  const album = 'https://soundcloud.com/user/sets/list';
  const first = { id: 8, title: 'First', url: 'https://soundcloud.com/user/song', duration: 8 };
  const chosen = { id: 9, title: 'Chosen', url: 'https://soundcloud.com/user/chosen', duration: 150 };
  let tracks = [first, chosen], finishWave;
  const d = musicDraft(true, async msg => {
    if (msg.url === album) return { playlist: true, tracks };
    if (msg.url === chosen.url) return new Promise(resolve => { finishWave = resolve; });
    return { duration: 8 };
  });
  const { ctx, element } = d;
  ctx.clipRail.style = { setProperty() {} };
  ctx.clipRail.querySelector = () => ({ getContext: () => ({ clearRect() {}, fillRect() {} }) });
  const select = element('#fp-pe-first');
  ctx.Option = class { constructor(text, value) { this.text = text; this.value = value; } };
  select.add = option => { if (option.selected) select.value = option.value; };
  const load = () => element('[data-pe-load-music]').click();
  const clip = () => [ctx.profileDraft.musicTrackId, ctx.profileDraft.musicStart, ctx.profileDraft.musicEnd];
  const saved = [];
  ctx.renderProfilePreviewAndCode = () => saved.push(clip());
  ctx.profileDraft = { musicUrl: album, musicTrackId: 9, musicStart: 60, musicEnd: 120 };
  ctx.syncProfileEditorFieldsFromDraft();
  await load();
  assert.equal(ctx.clipDuration, 150);
  tracks = [first, { ...chosen, url: '' }];
  await load();
  finishWave({ duration: 5, samples: [0.2] });
  await new Promise(setImmediate);
  assert.deepEqual(clip(), [9, 60, 120]);
  assert.equal(ctx.clipDuration, 0);
  assert.equal(d.sent.length, 3);
  assert.equal(element('#fp-pe-start').value, '1:00');
  assert.equal(element('#fp-pe-end').value, '2:00');
  ctx.syncProfileEditorFieldsFromDraft();
  tracks = [first];
  await load();
  assert.equal(select.value, '9');
  assert.equal(ctx.clipDuration, 0);
  assert.deepEqual(saved.at(-1), [9, 60, 120]);
  assert.match(element('#fp-pe-music-info').textContent, /недоступна/);
  element('[data-pe-listen]').click();
  assert.equal(ctx.profileMusicPreview.trackId, 9);
  assert.equal(ctx.profileMusicPreview.start, 60);
  assert.equal(ctx.profileMusicPreview.end, 120);
  select.value = '0';
  select.fire('change');
  await new Promise(setImmediate);
  assert.equal(ctx.clipDuration, 8);
  assert.deepEqual(clip(), [0, 0, 8]);
  assert.deepEqual(saved.at(-1), [0, 0, 8]);
});

test('Отказ в доступе не открывает окно и позволяет повторить загрузку вручную (#183)', async () => {
  const d = musicDraft(true, async () => ({ error: 'permission' }));
  d.type('https://soundcloud.com/user/song');
  await d.element('[data-pe-load-music]').click();
  assert.equal(d.sent.length, 1);
  assert.match(d.element('#fp-pe-music-info').textContent, /Доступ к SoundCloud/);
  assert.equal(d.element('[data-pe-load-music]').disabled, false);
});

function resolver(fetch) {
  const storage = {};
  const local = { get: async () => storage, set: async value => Object.assign(storage, value) };
  const ctx = { URL, AbortSignal, chrome: { storage: { local } }, fetch };
  vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/core/profile-music-url.ts', import.meta.url), 'utf8'), ctx);
  vm.runInNewContext(worker.slice(worker.indexOf('const profileMusicCache')), ctx);
  return ctx.resolveProfileMusic;
}

test('SoundCloud resolves short album links and hydrates unique IDs in batches of 50 in playlist order', async () => {
  const batches = [];
  const full = id => ({
    id, title: 'Track ' + id, duration: 61001, media: { transcodings: [] },
    permalink_url: 'https://soundcloud.com/test/track-' + id + '?si=discard',
    policy: id === 4 ? 'BLOCK' : 'ALLOW'
  });
  const resolve = resolver(async (url, opts) => {
    if (url.startsWith('https://on.soundcloud.com/')) {
      assert.equal(opts.method, 'HEAD');
      return { ok: true, url: 'https://soundcloud.com/test/sets/album?si=test' };
    }
    if (url === 'https://soundcloud.com/') return new Response('https://a-v2.sndcdn.com/assets/test.js');
    if (url.endsWith('.js')) return new Response('client_id:"01234567890123456789012345678901"');
    const endpoint = new URL(url);
    if (endpoint.pathname === '/resolve') {
      assert.equal(endpoint.searchParams.get('url'), 'https://soundcloud.com/test/sets/album');
      return Response.json({
        kind: 'playlist', title: 'Album', user: { username: 'Artist' },
        artwork_url: 'https://i1.sndcdn.com/art.jpg',
        tracks: [full(1), ...Array.from({ length: 102 }, (_, i) => ({ id: i + 2 })), { id: 2 }]
      });
    }
    assert.equal(endpoint.origin + endpoint.pathname, 'https://api-v2.soundcloud.com/tracks');
    const ids = endpoint.searchParams.get('ids').split(',').map(Number);
    batches.push(ids.length);
    return Response.json(ids.reverse().filter(id => id !== 5).map(full));
  });
  const result = await resolve('https://on.soundcloud.com/test123');
  assert.deepEqual(batches, [50, 50, 2]);
  assert.equal(result.playlist, true);
  assert.equal(result.artist, 'Artist');
  assert.equal(result.artwork, 'https://i1.sndcdn.com/art.jpg');
  assert.equal(result.tracks.length, 104);
  assert.equal(result.tracks[0].duration, 61);
  assert.equal(result.tracks[3].url, '');
  assert.equal(result.tracks[4].url, '');
  assert.equal(result.tracks[101].title, 'Track 102');
  assert.equal(result.tracks[102].url, 'https://soundcloud.com/test/track-103');
  assert.deepEqual(result.tracks.at(-1), result.tracks[1]);
  assert.equal(result.tracks[1].media, undefined);
});

test('Playlist queue skips unavailable rows, stops at the end and wraps only when enabled', () => {
  const ctx = {};
  vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music-album.ts', import.meta.url), 'utf8'), ctx);
  ctx.selectProfileTrack = (player, index) => { player.trackIndex = index; };
  const player = { trackIndex: -1, album: { tracks: [{}, { url: 'a' }, {}, { url: 'b' }] } };
  assert.equal(ctx.nextProfileTrack(player, false), true);
  assert.equal(player.trackIndex, 1);
  assert.equal(ctx.nextProfileTrack(player, false), true);
  assert.equal(player.trackIndex, 3);
  assert.equal(ctx.nextProfileTrack(player, false), false);
  assert.equal(ctx.nextProfileTrack(player, true), true);
  assert.equal(player.trackIndex, 1);
  player.album.tracks = [{}];
  assert.equal(ctx.nextProfileTrack(player, true), false);
});

test('SoundCloud caches client and stream, prefers MP3 and falls back to HLS', async () => {
  const calls = [];
  const resolve = resolver(async (url, opts) => {
    calls.push(url);
    assert.equal(opts.credentials, 'omit');
    const api = 'https://api-v2.soundcloud.com/media/';
    if (url === 'https://on.soundcloud.com/test123') {
      assert.equal(opts.method, 'HEAD');
      return { ok: true, url: 'https://soundcloud.com/user/first?si=test' };
    }
    if (url === 'https://soundcloud.com/') return new Response('<script src="https://a-v2.sndcdn.com/assets/test.js"></script>');
    if (url.endsWith('.js')) return new Response('client_id:"01234567890123456789012345678901"');
    assert.match(url, /client_id=01234567890123456789012345678901/);
    if (url.includes('/resolve?')) {
      const formats = url.includes('second') ? ['hls', 'hls'] : ['hls', 'progressive'];
      return Response.json({ kind: 'track', title: 'Track', media: { transcodings: formats.map((protocol, index) => ({
        format: { protocol, mime_type: protocol === 'hls' ? 'audio/mp4; codecs="mp4a.40.2"' : 'audio/mpeg' },
        url: api + (protocol === 'hls' ? 'hls' + index : protocol)
      })) } });
    }
    if (url.includes('/hls0')) return Response.json({ url: 'https://media-streaming.soundcloud.cloud.evil.test/a' });
    if (url.includes('/hls1')) return Response.json({ url: 'https://playback.media-streaming.soundcloud.cloud/a' });
    return Response.json({ url: 'https://test.sndcdn.com/' + new URL(url).pathname.slice(7) });
  });
  const first = 'https://on.soundcloud.com/test123';
  assert.equal((await resolve(first)).url, 'https://test.sndcdn.com/progressive');
  assert.equal((await resolve(first)).hls, false);
  assert.equal((await resolve('https://soundcloud.com/user/second')).hls, true);
  assert.equal(calls.length, 8);
  assert.equal(new URL(calls[3]).searchParams.get('url'), 'https://soundcloud.com/user/first');
});

test('SoundCloud routes both protected formats to the official widget without requesting media', async () => {
  for (const protocol of ['cbc-encrypted-hls', 'ctr-encrypted-hls']) {
    const resolve = resolver(async url => {
      if (url === 'https://soundcloud.com/') return new Response('https://a-v2.sndcdn.com/assets/test.js');
      if (url.endsWith('.js')) return new Response('client_id:"01234567890123456789012345678901"');
      if (url.includes('/resolve?')) return Response.json({
        kind: 'track', policy: 'MONETIZE', title: 'Track',
        user: { username: 'Channel' },
        publisher_metadata: protocol === 'cbc-encrypted-hls' ? { artist: 'Artist' } : {},
        permalink_url: protocol === 'cbc-encrypted-hls'
          ? 'https://soundcloud.com/artist/song?si=abc&utm_source=share#t=1'
          : 'https://soundcloud.com.evil.test/artist/song',
        media: { transcodings: [{
          format: { protocol, mime_type: 'audio/mp4; codecs="mp4a.40.2"' },
          url: 'https://api-v2.soundcloud.com/media/test'
        }] }
      });
      assert.fail('Unexpected media request');
    });
    const link = 'https://soundcloud.com/user/track';
    const result = await resolve(link);
    assert.equal(result.widget, true);
    assert.equal(result.title, protocol === 'cbc-encrypted-hls' ? 'Artist — Track' : 'Channel — Track');
    assert.equal(result.url, protocol === 'cbc-encrypted-hls' ? 'https://soundcloud.com/artist/song' : link);
  }
});

test('SoundCloud keeps an existing artist prefix in a track title', () => {
  const ctx = {};
  vm.runInNewContext(worker.slice(worker.indexOf('function soundCloudTrackTitle'), worker.indexOf('async function resolveSoundCloud')), ctx);
  for (const title of ['Artist - Song', 'ARTIST — Song', 'Artist: Song']) {
    assert.equal(ctx.soundCloudTrackTitle({ title, user: { username: 'Artist' } }), title);
  }
});

test('SoundCloud prefers plain HLS and falls back to the cached official widget', async () => {
  const resolve = resolver(async url => {
    if (url === 'https://soundcloud.com/') return new Response('https://a-v2.sndcdn.com/assets/test.js');
    if (url.endsWith('.js')) return new Response('client_id:"01234567890123456789012345678901"');
    if (url.includes('/resolve?')) return Response.json({
      kind: 'track', title: 'Track', media: { transcodings:
        ['cbc-encrypted-hls', 'hls'].flatMap(protocol =>
          ['audio/mp4', 'audio/mpegurl'].map((mime_type, index) => ({
            format: { protocol, mime_type },
            url: 'https://api-v2.soundcloud.com/media/' + protocol + index
          })))
      }
    });
    return Response.json({ url: 'https://test.sndcdn.com' + new URL(url).pathname });
  });
  const url = 'https://soundcloud.com/user/track';
  const first = await resolve(url);
  assert.equal(first.hasAlternative, true);
  assert.equal(first.url, 'https://test.sndcdn.com/media/hls0');
  assert.equal(first.publicUrl, url);
  assert.equal(first.hasWidget, true);
  const next = await resolve(url, [first.variant]);
  assert.equal(next.url, 'https://test.sndcdn.com/media/hls1');
  const widget = await resolve(url, [first.variant, next.variant]);
  assert.equal(widget.widget, true);
  assert.equal(await resolve(url), widget);
});

test('Отзыв доступа при повторном запросе формата важнее ошибки потока и не переключает трек (#183)', async () => {
  for (const reason of ['permission', 'disabled']) {
    const ctx = musicPlayer();
    const player = ctx.profileMusicPreview = {
      album: {}, attempt: 1, url: 'https://soundcloud.com/user/song', hlsFailure: { label: 'HLS', detail: 'сеть' }
    };
    let skips = 0;
    ctx.chrome = { runtime: { sendMessage: async () => ({ error: reason }) } };
    ctx.core = { normalizeProfileMusicUrl: () => '' };
    ctx.stopMusicPreview = () => {};
    ctx.musicPreviewStatus = {};
    ctx.nextProfileTrack = () => { skips++; return true; };
    await ctx.loadProfileMusic(player, 'hls');
    assert.equal(skips, 0);
    assert.match(ctx.musicPreviewStatus.textContent, reason === 'permission' ? /Доступ к SoundCloud/ : /Включите/);
  }
});

function musicPlayer() {
  const ctx = { window: new EventTarget(), document: new EventTarget(), clearTimeout };
  vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music.ts', import.meta.url), 'utf8'), ctx);
  return ctx;
}

test('Пауза у границы отрезка останавливает альбом, даже если во время затухания пришли timeupdate и ended (#184)', async () => {
  for (const remaining of [0.2, 0.036]) {
    const ctx = musicPlayer();
    const timers = new Map();
    let advances = 0;
    Object.assign(ctx, {
      settings: { ui: { profileMusicLoop: true, profileMusicVolume: 20 } },
      setTimeout(fn, ms) { timers.set(fn, ms); return fn; },
      clearTimeout(fn) { timers.delete(fn); },
      musicPreviewStatus: {}, updateProfileAlbum() {}, setProfileMusicGain() {},
      nextProfileTrack() { advances++; return true; }
    });
    const audio = {
      duration: 30, currentTime: 5 - remaining, paused: false,
      pause() { this.paused = true; }, async play() { this.paused = false; }
    };
    const player = ctx.profileMusicPreview = {
      audio, context: { state: 'running' }, start: 2, end: 5, attempt: 1,
      playing: true, started: true, album: {}, button: {}
    };
    ctx.configureProfileClip(player, audio);
    audio.onplaying();
    const boundary = player.clipTimer;
    ctx.toggleProfileAudio(player);
    assert.equal(player.playing, false);
    assert.equal(audio.paused, remaining < 0.1);
    audio.currentTime = 5;
    boundary();
    audio.ontimeupdate();
    audio.onseeked();
    audio.ended = true;
    audio.onended();
    for (const [fn, ms] of timers) if (ms === 90) fn();
    audio.ontimeupdate();
    assert.equal(advances, 0);
    assert.equal(audio.paused, true);
    audio.ended = false;
    audio.currentTime = 4;
    await ctx.toggleProfileAudio(player);
    assert.equal(player.playing, true);
    audio.currentTime = 5;
    audio.ontimeupdate();
    assert.equal(advances, 1);
  }
});

test('Внешняя перемотка прямого потока не выводит звук за начало отрезка', () => {
  const ctx = musicPlayer();
  const timers = new Map();
  Object.assign(ctx, {
    setTimeout(fn, ms) { timers.set(fn, ms); return fn; },
    clearTimeout(fn) { timers.delete(fn); }
  });
  const audio = { currentTime: 0, paused: false, duration: 120 };
  const player = ctx.profileMusic = { audio, start: 60, end: 75, started: true, playing: true };
  ctx.configureProfileClip(player, audio);
  audio.onloadedmetadata();
  audio.onplaying();
  assert.equal(audio.currentTime, 60);
  audio.currentTime = 20;
  audio.onseeked();
  audio.ontimeupdate();
  assert.equal(audio.currentTime, 60);
  assert.deepEqual([...timers.values()], [15000]);
  audio.paused = true;
  audio.currentTime = 0;
  audio.onseeked();
  assert.equal(audio.currentTime, 60);
  assert.equal(timers.size, 0);
  audio.paused = false;
  audio.currentTime = 10;
  audio.onplaying();
  assert.equal(audio.currentTime, 60);
  audio.currentTime = 65;
  audio.onseeked();
  assert.deepEqual([...timers.values()], [10000]);
  player.audio = null;
  audio.currentTime = 0;
  audio.onseeked();
  assert.equal(audio.currentTime, 0);
});

test('Прямой поток учитывает внешнюю паузу и возобновление, включая паузу кнопкой Forum+ (#175)', async () => {
  for (const end of [0, 5]) {
    const ctx = musicPlayer(), levels = [], timers = new Map();
    let advances = 0;
    Object.assign(ctx, {
      settings: { ui: { profileMusicVolume: 20 } }, musicPreviewStatus: {}, updateProfileAlbum() {},
      setTimeout(fn, ms) { timers.set(fn, ms); return fn; }, clearTimeout(fn) { timers.delete(fn); },
      setProfileMusicGain(_, level) { levels.push(level); }, nextProfileTrack() { advances++; return true; },
      cancelAnimationFrame() {}
    });
    const audio = {
      paused: false, duration: 30, currentTime: 3,
      pause() { this.paused = true; this.onpause?.(); },
      async play() { this.paused = false; this.onplaying(); },
      load() {}, removeAttribute() {}
    };
    const player = ctx.profileMusicPreview = {
      audio, context: { state: 'running', async close() {} }, start: end ? 2 : 0, end,
      playing: true, started: true, attempt: 1, album: {}, button: {}
    };
    ctx.configureProfileClip(player, audio);
    audio.onplaying();
    audio.pause();
    assert.equal(player.button.textContent, '▶ Продолжить');
    assert.equal(timers.size, 0);
    if (end) {
      audio.currentTime = end;
      audio.ontimeupdate();
      assert.equal(advances, 0);
      audio.currentTime = 3;
    }
    await ctx.toggleProfileAudio(player);
    assert.equal(audio.paused, false);
    assert.deepEqual(levels, [0, 0.2]);
    ctx.toggleProfileAudio(player);
    audio.onplaying();
    assert.equal(player.playing, false);
    player.pauseTimer();
    ctx.settings.ui.profileMusicVolume = 43;
    await audio.play();
    assert.equal(player.button.textContent, 'Ⅱ Пауза');
    assert.deepEqual(levels, [0, 0.2, 0, 0.43]);
    audio.onpause(); // Запоздалое событие после возобновления.
    assert.equal(player.playing, true);
    audio.ended = true;
    audio.pause();
    audio.onended();
    assert.equal(advances, 1);
    ctx.releaseDirectAudio(player);
    assert.equal(audio.onpause, null);
    assert.equal(audio.onplaying, null);
  }
});

function soundCloudWidget() {
  const origin = 'https://w.soundcloud.com';
  const player = { button: {}, start: 2, end: 5 };
  const sent = [], debug = [];
  let receive, removed = false;
  const frame = {
    contentWindow: { postMessage(data, target) {
      assert.equal(target, origin);
      sent.push(JSON.parse(data));
    } },
    remove() { removed = true; }
  };
  const ctx = {
    console: { debug: (...args) => debug.push(args) }, failProfileMusic() {},
    setTimeout, clearTimeout, profileMusic: player,
    settings: { ui: { profileMusicVolume: 20 } }, navigator: { userActivation: { hasBeenActive: false } },
    document: { createElement: () => frame, body: { appendChild() {} } },
    window: {
      addEventListener(_, fn) { receive = fn; },
      removeEventListener(_, fn) { assert.equal(receive, fn); receive = null; }
    },
    profileMusicPreview: null,
    showProfileMusicButton(p, playing) { p.playing = playing; }
  };
  vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music-widget.ts', import.meta.url), 'utf8'), ctx);
  const source = fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music.ts', import.meta.url), 'utf8');
  vm.runInNewContext(source.slice(source.indexOf('function isCurrentMusicPlayer'), source.indexOf('function profileMusicUser')), ctx);
  vm.runInNewContext(source.slice(source.indexOf('function finishProfileMusic'), source.indexOf('function configureProfileClip')), ctx);
  const link = 'https://soundcloud.com/user/title';
  ctx.mountProfileWidget(player, link);
  const emit = (method, value, from = origin, source = frame.contentWindow) =>
    receive({ origin: from, source, data: JSON.stringify({ method, value }) });
  return { ctx, player, frame, link, origin, sent, debug, emit, removed: () => removed, receiver: () => receive };
}

test('Прямой поток и виджет проверяют начало после пересчёта, только для предпрослушивания (#191)', () => {
  for (const preview of [true, false]) {
    for (const widget of [false, true]) {
      const fixture = widget && soundCloudWidget();
      const ctx = widget ? fixture.ctx : musicPlayer();
      const player = widget ? fixture.player : { start: 2, end: 5 };
      ctx.profileMusic = preview ? null : player;
      ctx.profileMusicPreview = preview ? player : null;
      const errors = [], durations = [];
      ctx.failProfileMusic = (_p, reason) => errors.push(reason);
      ctx.setProfileClipDuration = seconds => { durations.push(seconds); player.start = 0; player.end = 1; };
      try {
        if (widget) {
          fixture.emit('ready');
          fixture.emit('getDuration', 1500);
          if (preview) assert.equal(player.widget.currentTime, 0);
        } else {
          player.audio = { duration: 1.5 };
          ctx.configureProfileClip(player, player.audio);
          player.audio.onloadedmetadata();
          if (preview) assert.equal(player.audio.currentTime, 0);
        }
        assert.deepEqual(errors, preview ? [] : ['clip']);
        assert.deepEqual(durations, preview ? [1.5] : []);
      } finally { player.widget?.destroy(); }
    }
  }
});

test('Widget accepts only its own messages, respects activation, loops clips and cleans up', () => {
  const { ctx, player, frame, link, origin, sent, debug, emit, removed, receiver } = soundCloudWidget();
  try {
    assert.equal(frame.allow, 'autoplay; encrypted-media; fullscreen');
    assert.equal(debug[0][2], frame.src);
    assert.ok(frame.src.includes('?url=' + encodeURIComponent(link) + '&'));
    assert.equal(new URL(frame.src).searchParams.get('url'), link);
    emit('ready', null, 'https://example.org');
    emit('ready', null, origin, {});
    assert.equal(sent.length, 0);
    emit('ready');
    emit('getDuration', 8000);
    assert.equal(player.blocked, true);
    assert.equal(sent.some(m => m.method === 'play'), false);
    player.widget.play();
    assert.deepEqual(sent.at(-2), { method: 'setVolume', value: 20 });
    emit('playProgress', { currentPosition: 5100 });
    assert.equal(player.playing, false);
    assert.deepEqual(sent.at(-1), { method: 'seekTo', value: 2000 });
    ctx.settings.ui.profileMusicLoop = true;
    player.widget.play();
    emit('playProgress', { currentPosition: 5100 });
    assert.equal(sent.at(-1).method, 'play');
    emit('play');
    emit('isPaused', false);
    assert.equal(player.playing, true);
    player.widget.pause();
    emit('playProgress', { currentPosition: 2400 });
    assert.equal(player.playing, false);
    emit('error', { status: 400, message: 'Bad Request https://example.org/?si=secretValue' });
    assert.equal(debug.at(-1)[2].status, 400);
    assert.equal(debug.at(-1)[2].message, 'Bad Request [URL]');
  } finally { player.widget.destroy(); }
  assert.equal(removed(), true);
  assert.equal(receiver(), null);
});

test('Пауза SoundCloud не снимается поздним прогрессом, перемоткой или ответом предыдущего запуска (#190)', () => {
  const { player, emit, sent } = soundCloudWidget();
  try {
    emit('ready');
    emit('getDuration', 8000);
    player.widget.play();
    emit('playProgress', { currentPosition: 2000 });
    assert.equal(player.playing, false);
    emit('play', { currentPosition: 2000 });
    emit('pause', { currentPosition: 2000 });
    emit('pause', { currentPosition: 2000 });
    emit('isPaused', false);
    emit('playProgress', { currentPosition: 2000 });
    emit('getPosition', 5001);
    assert.equal(player.playing, false);
    assert.equal(player.started, undefined);
    assert.equal(sent.filter(m => m.method === 'play').length, 1);
    player.widget.play();
    emit('play', { currentPosition: 2000 });
    assert.equal(sent.at(-1).method, 'isPaused');
    emit('isPaused', false);
    emit('playProgress', { currentPosition: 2400 });
    assert.equal(player.playing, true);
    emit('pause');
    emit('playProgress', { currentPosition: 2450 });
    assert.equal(player.playing, false);
    player.widget.play();
    emit('play');
    emit('isPaused', true);
    assert.equal(player.playing, false);
    emit('playProgress', { currentPosition: 2520 });
    assert.equal(player.playing, true);
    player.widget.pause();
    emit('play');
    emit('isPaused', false);
    assert.equal(player.playing, false);
    assert.equal(sent.at(-1).method, 'pause');
  } finally { player.widget.destroy(); }
});

test('Виджет учитывает начало и конец предпрослушивания между запросом и фактическим стартом (#189)', () => {
  for (const before of [false, true]) {
    const { ctx, player, emit, sent } = soundCloudWidget();
    try {
      ctx.settings.ui.profileMusicVolume = 42;
      ctx.profileMusicPreview = before ? {} : null;
      emit('ready');
      emit('getDuration', 8000);
      player.widget.play();
      const level = () => sent.findLast(m => m.method === 'setVolume').value;
      assert.equal(level(), before ? 0 : 42);
      ctx.profileMusicPreview = before ? null : {};
      emit('play');
      emit('isPaused', false);
      assert.equal(level(), before ? 42 : 0);
      assert.equal(player.playing, true);
    } finally { player.widget.destroy(); }
  }
});

test('Громкость предпрослушивания из другой вкладки обновляется и без основного трека (#189)', () => {
  const ctx = musicPlayer(), levels = [];
  Object.assign(ctx, {
    location: { pathname: '/u/example' }, isProfileThemesActive: () => true, canLoadProfileMusic: () => true,
    settings: { ui: { profileMusicVolume: 0 } },
    profileMusicPreview: { playing: true, volume: 42, widget: { volume: level => levels.push(level) } }
  });
  ctx.syncProfileMusic(null);
  ctx.syncProfileMusic(null);
  assert.deepEqual(levels, [0]);
  ctx.settings.ui.profileMusicVolume = 25;
  ctx.isProfileThemesActive = () => false;
  ctx.syncProfileMusic(null);
  assert.deepEqual(levels, [0, 0.25]);
});

test('Громкость меняется и между закрытием мини-профиля и появлением основной карточки (#189)', () => {
  for (const phase of ['link', 'transfer']) {
    const ctx = musicPlayer(), levels = [];
    Object.assign(ctx, {
      location: { pathname: phase === 'link' ? '/d/123-topic' : '/u/example' },
      settings: { ui: { profileMusicVolume: 0 } },
      canLoadProfileMusic: () => true, isProfileThemesActive: () => true,
      profileMusic: {
        user: 'example', thread: '123-topic', playing: true, volume: 42, widget: { volume: level => levels.push(level) },
        ...(phase === 'link' ? { linkTimer: 1, popover: {} } : { transferTimer: 1 })
      }
    });
    const player = ctx.profileMusic;
    ctx.syncProfileMusic(null);
    ctx.syncProfileMusic(null);
    assert.equal(ctx.profileMusic, player);
    assert.deepEqual(levels, [0]);
    ctx.settings.ui.profileMusicVolume = 20;
    ctx.syncProfileMusic(null);
    assert.deepEqual(levels, [0, 0.2]);
  }
});

test('Открытая карточка за экраном не пересоздаёт мини-плеер, при возврате снова ждёт наведения и передаёт трек в профиль', () => {
  const ctx = musicPlayer();
  vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-page-enhancements.ts', import.meta.url), 'utf8'), ctx);
  const profile = { musicUrl: 'https://soundcloud.com/user/song' };
  const card = { _fpAppliedProfile: profile, isConnected: true, matches: () => true, getClientRects: () => [{}] };
  const full = { _fpAppliedProfile: profile, appendChild(bar) { bar.parentElement = full; } };
  const timers = new Map(), watched = new Set();
  let cards = [card], mounts = 0, releases = 0, loads = 0, intersect;
  ctx.document.querySelector = () => null;
  ctx.document.querySelectorAll = selector => selector === '.UserCard' ? cards : [];
  Object.assign(ctx, {
    location: { pathname: '/d/topic', origin: 'https://forum.exbo.net' },
    isRestoringProfileCardStyles: false, settings: { ui: { profileThemesEnabled: true } },
    isForumPlusActive: () => true, canLoadProfileMusic: () => true,
    buildProfileCardContext: el => ({ username: 'Example', isPopover: el === card, isProfilePage: el === full }),
    syncSingleProfileCard() {}, mountProfileAlbum() {}, removeProfileAlbum() {}, updateProfileMusicVolume() {},
    setTimeout(fn, ms) { timers.set(fn, ms); return fn; }, clearTimeout(fn) { timers.delete(fn); },
    IntersectionObserver: class {
      constructor(fn) { intersect = visible => fn([{ target: card, isIntersecting: visible }]); }
      observe(el) { watched.add(el); }
      unobserve(el) { watched.delete(el); }
    },
    mountProfileMusicBar(player, parent) {
      mounts++;
      player.button = new EventTarget();
      player.bar = { parentElement: parent, classList: { add() {}, remove() {} }, remove() { this.parentElement = null; } };
    },
    loadProfileMusic(player) { loads++; player.audio = { currentTime: 9 }; },
    releaseProfileTrack() { releases++; }
  });
  function hover() {
    const timer = ctx.profileMusic.hoverDelay;
    assert.equal(timers.get(timer), 450);
    timers.delete(timer);
    timer();
  }
  const sync = () => ctx.syncProfilePageEnhancements(false);
  sync();
  intersect(false);
  assert.equal(mounts, 0);
  intersect(true);
  hover();
  intersect(false);
  // Повторные обходы после удаления панели и посторонних изменений в теме.
  for (let i = 0; i < 10; i++) sync();
  assert.equal(ctx.profileMusic, null);
  assert.deepEqual([mounts, loads, releases, watched.size], [1, 1, 1, 1]);
  intersect(true);
  assert.equal(loads, 1);
  intersect(false);
  assert.equal(timers.size, 0);
  intersect(true);
  hover();
  const player = ctx.profileMusic;
  ctx.document.closest = () => ({ origin: ctx.location.origin, pathname: '/u/example' });
  ctx.document.dispatchEvent(Object.assign(new Event('click'), { button: 0 }));
  cards = [];
  sync();
  assert.equal(watched.size, 0);
  assert.equal(ctx.profileMusic, player);
  ctx.location.pathname = '/u/example';
  ctx.checkProfileMusicRoute();
  cards = [full];
  sync();
  assert.equal(ctx.profileMusic, player);
  assert.equal(player.audio.currentTime, 9);
  assert.equal(player.bar.parentElement, full);
  assert.deepEqual([mounts, loads, releases, timers.size], [3, 2, 2, 0]);
});

test('При уходе со страницы во время предпрослушивания плеер не получает команду вернуть звук (#189)', () => {
  for (const exit of ['route', 'pagehide', 'disable', 'stop-preview']) {
    const { ctx } = musicDraft(true);
    const levels = [], released = [];
    Object.assign(ctx, {
      window: new EventTarget(), document: new EventTarget(), cancelAnimationFrame() {},
      performance, removeProfileAlbum() {}, setInterval() { levels.push('fade'); }
    });
    vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music.ts', import.meta.url), 'utf8'), ctx);
    ctx.releaseProfileAudio = p => released.push(p);
    ctx.settings.ui.profileMusicVolume = 42;
    const player = ctx.profileMusic = {
      user: 'example', bar: { remove() {} }, playing: true, volume: 42,
      widget: { volume: value => levels.push(value) }
    };
    const preview = ctx.profileMusicPreview = { path: '/u/example' };
    if (exit === 'route') {
      ctx.location.pathname = '/';
      ctx.checkProfileMusicRoute();
    } else if (exit === 'pagehide') ctx.window.dispatchEvent(new Event('pagehide'));
    else if (exit === 'disable') {
      ctx.settings.ui.profileMusicEnabled = false;
      ctx.syncMusicEditorAccess();
      ctx.syncProfileMusic(null);
    } else ctx.stopMusicPreview();
    assert.deepEqual(levels, exit === 'stop-preview' ? [0.42] : [], exit);
    assert.ok(released.includes(preview), exit);
    assert.equal(released.includes(player), exit !== 'stop-preview', exit);
  }
});

test('HLS diagnostics identify the stage without exposing signed links', () => {
  const { profileHlsFailure } = musicPlayer();
  for (const [details, stage] of [
    ['manifestLoadError', 'Плейлист HLS'], ['keyLoadError', 'Защищённый поток'], ['fragLoadError', 'Фрагмент HLS']
  ]) {
    const info = profileHlsFailure({ details, response: { code: 403, url: 'https://example.org/?secret' } });
    assert.equal(info.label, stage + ' · HTTP 403');
    assert.equal(info.detail, details);
  }
  const unavailable = profileHlsFailure({ details: 'keyLoadError', type: 'networkError', response: { code: 0 } });
  assert.equal(unavailable.label, 'Защищённый поток · не удалось загрузить ключ');
  assert.equal(profileHlsFailure({ details: 'https://example.org/?secret' }).detail, 'HLS');
});

test('Key failure on unmarked HLS switches to the widget using only the public link', () => {
  const ctx = musicPlayer();
  const stream = { publicUrl: 'https://soundcloud.com/user/title', url: 'https://test.sndcdn.com/private' };
  const player = ctx.profileMusic = { stream, hlsFailure: { detail: 'keyLoadError' } };
  let link;
  ctx.useProfileWidget = (_, url) => { link = url; };
  ctx.handleProfileStreamError(player, stream, 'hls');
  assert.equal(link, stream.publicUrl);
});

test('HLS ignores late errors and stops after two alternative streams', () => {
  const ctx = musicPlayer();
  const stream = { hasAlternative: true, variant: 1 };
  const player = ctx.profileMusic = {
    stream, skipped: [0], attempt: 1, button: {}, audio: { removeAttribute() {}, load() {} }
  };
  let retries = 0, failures = 0;
  ctx.loadProfileMusic = () => retries++;
  ctx.failProfileMusic = () => failures++;
  ctx.handleProfileStreamError(player, stream, 'hls');
  ctx.handleProfileStreamError(player, stream, 'hls');
  assert.deepEqual(player.skipped, [0, 1]);
  assert.equal(retries, 1);
  assert.equal(failures, 0);
  player.stream = { hasAlternative: true, variant: 2 };
  ctx.handleProfileStreamError(player, player.stream, 'timeout');
  assert.equal(retries, 1);
  assert.equal(failures, 1);
});

test('YouTube returns only a canonical embed link without network requests', async () => {
  const resolve = resolver(() => assert.fail('unexpected fetch'));
  const url = 'https://youtu.be/psSxuSBCiiU';
  assert.deepEqual({ ...await resolve(url + '?si=test') }, { youtube: true, url, title: 'YouTube' });
  await assert.rejects(resolve('https://youtu.be/invalid'), /youtubeEmbed/);
});

test('Shuffle plays each available song once and avoids immediate repetition on wrap', () => {
  const ctx = {};
  vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music-album.ts', import.meta.url), 'utf8'), ctx);
  ctx.selectProfileTrack = (player, index) => { player.trackIndex = index; };
  const player = { trackIndex: 2, queuePos: 0, album: { tracks: [{ url: 'a' }, {}, { url: 'b' }, { url: 'c' }] } };
  player.queue = ctx.shuffledAlbumOrder(player);
  const played = [2];
  for (let i = 0; i < 2; i++) {
    assert.equal(ctx.nextProfileTrack(player, false), true);
    played.push(player.trackIndex);
  }
  assert.deepEqual(played.sort(), [0, 2, 3]);
  assert.equal(ctx.nextProfileTrack(player, false), false);
  const last = player.trackIndex;
  assert.equal(ctx.nextProfileTrack(player, true), true);
  assert.notEqual(player.trackIndex, last);
});

test('Перемешивание учитывает старт, ручной выбор, повторное включение и новый круг альбома (#184)', () => {
  const ctx = musicPlayer();
  vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music-album.ts', import.meta.url), 'utf8'), ctx);
  ctx.musicPreviewStatus = {};
  ctx.loadProfileMusic = ctx.cancelAnimationFrame = () => {};
  const player = ctx.profileMusicPreview = {
    attempt: 0, button: {}, albumStartIndex: 2, trackId: 3, trackIndex: -1, configStart: 2, configEnd: 5,
    album: { tracks: ['a', '', 'c', 'd', 'e', 'f'].map((url, i) => ({ url, id: i + 1 })) }
  };
  function shuffle() {
    player.queue = ctx.shuffledAlbumOrder(player);
    player.queuePos = 0;
  }
  ctx.selectProfileTrack(player, 2);
  assert.equal(player.end, 5);
  ctx.nextProfileTrack(player, false);
  ctx.nextProfileTrack(player, false);
  assert.equal(player.trackIndex, 4);
  assert.equal(player.end, 0);
  shuffle();
  assert.deepEqual([...player.queue].slice(1).sort(), [0, 5]);
  ctx.selectProfileTrack(player, 2);
  assert.equal(player.end, 5);
  assert.deepEqual([...player.queue].slice(player.queuePos + 1).sort(), [0, 5]);
  ctx.selectProfileTrack(player, 5);
  assert.deepEqual([...player.queue].slice(player.queuePos + 1), [0]);
  player.queue = null;
  shuffle();
  assert.deepEqual([...player.queue], [5, 0]);
  assert.equal(ctx.nextProfileTrack(player, false), true);
  assert.equal(ctx.nextProfileTrack(player, false), false);
  assert.equal(ctx.nextProfileTrack(player, true), true);
  assert.notEqual(player.trackIndex, 0);
  const cycle = [player.trackIndex];
  for (let i = 1; i < 5; i++) {
    assert.equal(ctx.nextProfileTrack(player, false), true);
    cycle.push(player.trackIndex);
  }
  assert.deepEqual(cycle.sort(), [0, 2, 3, 4, 5]);
  assert.equal(ctx.nextProfileTrack(player, false), false);
  player.queue = null;
  ctx.selectProfileTrack(player, 5);
  ctx.nextProfileTrack(player, true);
  shuffle();
  assert.deepEqual([...player.queue].slice(1).sort(), [2, 3, 4, 5]);
  player.album.tracks = [{ url: 'a', id: 1 }];
  shuffle();
  assert.equal(ctx.nextProfileTrack(player, false), false);
  assert.equal(ctx.nextProfileTrack(player, true), true);
  assert.equal(player.trackIndex, 0);
});

test('Редактор показывает время повтора при ограничении запросов SoundCloud (#194)', async () => {
  const retryAt = Date.now() + 12000;
  const d = musicDraft(true, async () => ({ error: 'rateLimit', retryAt }));
  d.type('https://soundcloud.com/user/song');
  const button = d.element('[data-pe-load-music]');
  await button.click();
  assert.ok(d.element('#fp-pe-music-info').textContent.includes(new Date(retryAt).toLocaleTimeString()));
  assert.equal(button.disabled, false);
  assert.equal(d.sent.length, 1);
});

test('До запуска альбом сохраняет трек при временных ошибках и пропускает только недоступные записи (#194)', async () => {
  for (const reason of ['network', 'timeout', 'rateLimit', 'client', 'hls', 'track', 'format', 'fallback']) {
    const ctx = musicPlayer();
    const player = ctx.profileMusic = {
      url: 'https://soundcloud.com/test/sets/list', trackUrl: 'https://soundcloud.com/test/6',
      trackIndex: 5, start: 10, end: 23, queue: [5, 1, 2], queuePos: 0, album: {}, attempt: 0,
      button: { removeAttribute() {}, classList: { remove() {} } }, seek: {}, bar: { classList: { add() {} } }
    };
    let skips = 0, calls = 0;
    Object.assign(ctx, {
      core: { normalizeProfileMusicUrl: () => '' }, isMusicTargetActive: () => true, settings: { ui: {} },
      updateProfileAlbum() {}, cancelAnimationFrame() {},
      nextProfileTrack() { skips++; return true; },
      chrome: { runtime: { async sendMessage() {
        calls++;
        return { error: reason === 'fallback' ? 'format' : reason, retryAt: Date.now() + 60000 };
      } } }
    });
    await ctx.loadProfileMusic(player, reason === 'fallback' ? 'network' : undefined);
    if (reason === 'track' || reason === 'format') {
      assert.equal(skips, 1);
      continue;
    }
    assert.equal(skips, 0);
    assert.equal(player.failed, true);
    assert.equal(player.button.disabled, false);
    assert.deepEqual([player.trackIndex, player.start, player.end, player.queuePos], [5, 10, 23, 0]);
    if (reason === 'rateLimit') {
      assert.match(player.button.textContent, /Повтор после/);
      player.failed = false;
      await ctx.loadProfileMusic(player);
      assert.equal(calls, 1);
    }
  }
});

test('Недоступная стартовая песня запускает один поиск с начала альбома без переноса отрезка', async () => {
  for (const [chosen, reason, available, expected] of [
    [12, 'track', 2, [12, 2]],
    [7, 'format', 2, [7, 2]],
    [3, 'format', 5, [3, 2, 4, 5]],
    [3, 'track', 0, [3, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
    [12, 'network', 2, [12]],
    [12, 'rateLimit', 2, [12]]
  ]) {
    const ctx = musicPlayer();
    vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music-album.ts', import.meta.url), 'utf8'), ctx);
    const url = 'https://soundcloud.com/test/sets/list', requests = [];
    const tracks = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, url: i ? 'https://soundcloud.com/test/' + (i + 1) : '' }));
    const card = { _fpAppliedProfile: { musicUrl: url, musicTrackId: chosen, musicStart: 10, musicEnd: 23 } };
    const classList = { add() {}, remove() {} };
    Object.assign(ctx, {
      location: { pathname: '/u/example' }, settings: { ui: { profileMusicLoop: true } }, navigator: {},
      canLoadProfileMusic: () => true, isProfileThemesActive: () => true,
      core: { normalizeProfileMusicUrl: () => '' }, cancelAnimationFrame() {},
      mountProfileMusicBar(player) {
        player.bar = { classList, querySelector: () => null };
        player.button = Object.assign(new EventTarget(), { classList, removeAttribute() {} });
        player.seek = {}; player.clock = {}; player.canvas = { getContext: () => ({ clearRect() {} }) };
      },
      startProfileAudio(player) { player.started = true; },
      chrome: { runtime: { async sendMessage(message) {
        if (message.url === url) return { playlist: true, tracks };
        const id = tracks.find(track => track.url === message.url).id;
        requests.push(id);
        if (requests.length > tracks.length) throw new Error('Повторный обход альбома');
        const error = requests.length === 1 ? reason : 'track';
        return id === available ? { url: 'stream' } : { error, retryAt: Date.now() + 60000 };
      } } }
    });
    await ctx.syncProfileMusic(card);
    await new Promise(setImmediate);
    const player = ctx.profileMusic;
    assert.deepEqual(requests, expected);
    assert.deepEqual([player.configStart, player.configEnd], [10, 23]);
    assert.deepEqual([player.start, player.end], expected.length === 1 ? [10, 23] : [0, 0]);
    assert.equal(player.started, expected.at(-1) === available);
    assert.equal(player.failed, !player.started);
    if (expected.length === 1) {
      ctx.profileSoundCloudRetryAt = 0;
      if (reason === 'network') ctx.selectProfileTrack(player, player.trackIndex);
      else player.button.dispatchEvent(new Event('click'));
      await new Promise(setImmediate);
      assert.deepEqual(requests, [chosen, chosen, available]);
      assert.deepEqual([player.start, player.end], [0, 0]);
    }
  }
});

test('Повтор пропускает недоступный хвост альбома и останавливается после одного полного обхода (#205)', async () => {
  for (const shuffle of [false, true]) {
    const cases = [[true, [1]], [true, []], [false, [1]]];
    if (shuffle) cases.push([true, [0, 1], 3], [true, [1], 3], [true, [0, 2]]);
    for (const [loop, available, count = 4] of cases) {
      const ctx = musicPlayer(), requests = [];
      vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music-album.ts', import.meta.url), 'utf8'), ctx);
      vm.runInNewContext('Math.random = () => 0.03', ctx);
      const order = Array.from({ length: count }, (_, i) => i);
      const tracks = order.map(id => ({ id, url: 'https://soundcloud.com/test/' + id }));
      const player = ctx.profileMusicPreview = {
        url: 'https://soundcloud.com/test/sets/list', album: { tracks }, trackIndex: count - 2, attempt: 1,
        albumStartIndex: 1, configStart: 3, configEnd: 8, playing: true, started: true, button: {},
        queue: shuffle ? order : null, queuePos: count - 2, playedAlbumTracks: new Set(order.slice(0, -1))
      };
      Object.assign(ctx, {
        settings: { ui: { profileMusicLoop: loop } }, core: { normalizeProfileMusicUrl: () => '' },
        musicPreviewStatus: {}, navigator: {}, cancelAnimationFrame() {},
        startProfileAudio(p) { p.started = true; ctx.showProfileMusicButton(p, true); },
        stopMusicPreview() { ctx.profileMusicPreview = null; },
        chrome: { runtime: { async sendMessage(message) {
          const index = tracks.findIndex(track => track.url === message.url);
          requests.push(index);
          if (requests.length > tracks.length) throw new Error('Повторный обход альбома');
          return available.includes(index) ? { url: 'stream' } : { error: index === count - 1 ? 'track' : 'format' };
        } } }
      });
      ctx.finishProfileMusic(player);
      await new Promise(setImmediate);
      assert.equal(requests[0], count - 1);
      assert.equal(new Set(requests).size, requests.length);
      if (!loop || !available.length) {
        assert.equal(requests.length, loop ? tracks.length : 1);
        assert.equal(ctx.profileMusicPreview, null);
      } else {
        if (count === 3) assert.deepEqual(requests, available.length === 2 ? [2, 0] : [2, 0, 1]);
        assert.equal(requests.at(-1), available[0]);
        assert.deepEqual([player.trackIndex, player.start, player.end], available[0] === 1 ? [1, 3, 8] : [0, 0, 0]);
        assert.equal(player.playing, true);
        assert.equal(player.unavailableTracks, null);
      }
    }
  }
});

test('HLS упакован локально для форума и не входит в стартовые скрипты (#197)', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('../manifests/base.json', import.meta.url), 'utf8'));
  const asset = 'src/hls.min.js';
  assert(!manifest.content_scripts.some(entry => entry.js?.includes(asset)));
  const resources = manifest.web_accessible_resources.filter(entry => entry.resources.includes(asset));
  assert.deepEqual(resources.map(entry => entry.matches), [['https://forum.exbo.net/*']]);
  assert.match(fs.readFileSync(new URL('../webpack.config.js', import.meta.url), 'utf8'),
    /'node_modules\/hls\.js\/dist\/hls\.min\.mjs': 'src\/hls\.min\.js'/);
});

test('Библиотека требуется только HLS, поздний импорт не запускает старую песню (#197)', async () => {
  for (const mode of ['progressive', 'hls', 'changed', 'closed']) {
    const ctx = musicPlayer();
    const stream = { hls: mode !== 'progressive' };
    let resolve, imports = 0, attached = 0, plays = 0;
    const player = ctx.profileMusicPreview = {
      context: { state: 'running' }, audio: { async play() { plays++; } },
      attempt: 0, pendingSource: true, stream, button: {}
    };
    const ctor = class {};
    Object.assign(ctx, {
      settings: { ui: { profileMusicVolume: 0 } }, setTimeout, setProfileMusicGain() {},
      showProfileMusicButton() {},
      loadProfileHls() { imports++; return new Promise(done => { resolve = done; }); },
      attachProfileStream(_player, input, Hls) {
        assert.equal(input, stream);
        assert.equal(Hls, stream.hls ? ctor : null);
        attached++;
      }
    });
    const result = ctx.startProfileAudio(player);
    if (mode === 'changed') { player.attempt++; player.stream = {}; }
    if (mode === 'closed') ctx.profileMusicPreview = null;
    resolve?.(ctor);
    await result;
    assert.equal(imports, Number(stream.hls));
    assert.equal(plays, Number(mode === 'hls' || mode === 'progressive'));
    assert.equal(attached, plays);
  }
});

test('При недоступности модуля HLS сохраняется нативный путь или переход на запасной источник (#197)', () => {
  const ctx = musicPlayer();
  const audio = { canPlayType: () => 'maybe' };
  const stream = { hls: true, url: 'https://test.sndcdn.com/test.m3u8' };
  ctx.DOMException = DOMException;
  ctx.attachProfileStream({ audio }, stream, null);
  assert.equal(audio.src, stream.url);
  audio.canPlayType = () => '';
  assert.throws(() => ctx.attachProfileStream({ audio }, stream, null), { name: 'NotSupportedError' });
});

test('На паузе системная перемотка обновляет шкалу и часы без следующего запуска', () => {
  for (const clip of [false, true]) {
    const ctx = musicPlayer();
    vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music-bar.ts', import.meta.url), 'utf8'), ctx);
    ctx.musicTimeText = String;
    const audio = { currentTime: 5.5, paused: true, duration: 10 };
    const player = ctx.profileMusic = {
      audio, bar: {}, start: clip ? 3 : 0, end: clip ? 7 : 0, started: true, playing: false,
      clock: {}, seek: { setAttribute() {} }, canvas: { clientWidth: 0 }
    };
    ctx.configureProfileClip(player, audio);
    audio.onseeked();
    assert.equal(+player.seek.value, clip ? 625 : 550);
    assert.equal(player.clock.textContent, clip ? '2 / 4' : '5 / 10');
    audio.currentTime = 9;
    audio.onseeked();
    assert.equal(player.clock.textContent, clip ? '4 / 4' : '9 / 10');
    assert.equal(player.playing, false);
    assert.equal(player.clipTimer, undefined);
    player.audio = null;
    audio.onseeked();
  }
});

test('На паузе изменение стиля в другой вкладке перерисовывает шкалу один раз', () => {
  const ctx = musicPlayer();
  vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music-bar.ts', import.meta.url), 'utf8'), ctx);
  const card = { classList: { contains: () => false } };
  const player = ctx.profileMusic = { bar: { parentElement: card }, widget: {}, playing: false };
  const paints = [];
  ctx.settings = { ui: { profileMusicStyle: 'bars' } };
  ctx.paintProfileMusic = () => paints.push(ctx.settings.ui.profileMusicStyle);
  ctx.syncProfileMusicColor(player);
  ctx.settings.ui.profileMusicStyle = 'minimal';
  ctx.syncProfileMusicColor(player);
  ctx.syncProfileMusicColor(player);
  assert.deepEqual(paints, ['bars', 'minimal']);
});

test('За экраном шкала не запрашивает кадры и при возврате сразу показывает текущую позицию (#175)', () => {
  const ctx = musicPlayer();
  const frames = new Set(), positions = [];
  let intersect, disconnected = false;
  const control = { addEventListener() {} };
  const bar = { setAttribute() {}, querySelector: () => control };
  Object.assign(ctx, {
    profileMusic: { audio: { currentTime: 3 }, playing: true, volume: 0 },
    performance, settings: { ui: { profileMusicIntensity: 50 } },
    requestAnimationFrame(fn) { frames.add(fn); return fn; }, cancelAnimationFrame(fn) { frames.delete(fn); },
    ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class {
      constructor(fn) { intersect = visible => fn([{ isIntersecting: visible }]); }
      observe(target) { assert.equal(target, bar); }
      disconnect() { disconnected = true; }
    }
  });
  ctx.document.createElement = () => bar;
  ctx.window.matchMedia = () => ({ matches: false });
  vm.runInNewContext(fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music-bar.ts', import.meta.url), 'utf8'), ctx);
  ctx.paintProfileMusic = player => positions.push(player.audio.currentTime);
  ctx.syncProfileBarLevel = () => {};
  const player = ctx.profileMusic;
  ctx.mountProfileMusicBar(player, { appendChild() {} });
  intersect(true);
  assert.equal(frames.size, 1);
  intersect(false);
  assert.equal(frames.size, 0);
  player.audio.currentTime = 7;
  ctx.refreshProfileMusicBar(player);
  assert.deepEqual(positions, [3]);
  assert.equal(player.playing, true);
  intersect(true);
  assert.deepEqual(positions, [3, 7]);
  assert.equal(frames.size, 1);
  ctx.releaseProfileTrack = () => {};
  ctx.releaseProfileAudio(player);
  assert.equal(disconnected, true);
});

test('Closing a playing profile fades the old source and leaves a new player alone', () => {
  const ctx = musicPlayer();
  let cleanup, released, ramp;
  const old = ctx.profileMusic = { bar: { remove() {} }, playing: true, volume: 20, gain: {} };
  ctx.removeProfileAlbum = ctx.cancelAnimationFrame = () => {};
  ctx.clearInterval = () => {};
  ctx.setTimeout = cb => { cleanup = cb; };
  ctx.setProfileMusicGain = (...args) => { ramp = args; };
  ctx.releaseProfileAudio = p => { released = p; };
  ctx.stopProfileMusic();
  assert.deepEqual(ramp, [old, 0, 0.32]);
  assert.equal(released, undefined);
  const next = ctx.profileMusic = {};
  cleanup();
  assert.equal(released, old);
  assert.equal(ctx.profileMusic, next);
});
