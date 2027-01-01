import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music-youtube.ts', import.meta.url), 'utf8');
const playback = fs.readFileSync(new URL('../src/modules/extension/content/theme-panel/profile-music.ts', import.meta.url), 'utf8');
const origin = 'https://www.youtube.com';

function setup(preview = false, start = 5, end = 15) {
  const commands = [], errors = [], frames = [], listeners = new Map(), timers = new Set();
  const events = {
    addEventListener(name, fn) { listeners.set(name, fn); },
    removeEventListener(name) { listeners.delete(name); }
  };
  const anchor = { after(frame) { frames.push(frame); } };
  const player = { button: {}, start, end, bar: preview ? undefined : anchor };
  const schedule = fn => { timers.add(fn); return fn; };
  const clear = fn => timers.delete(fn);
  let observe, finishes = 0;
  const ctx = { window: new EventTarget(), document: new EventTarget() };
  vm.runInNewContext(playback, ctx);
  Object.assign(ctx, {
    profileMusic: preview ? null : player, profileMusicPreview: preview ? player : null, musicPreviewStatus: preview ? anchor : null,
    window: events, location: { origin: 'https://forum.test' }, navigator: {},
    settings: { ui: { profileMusicVolume: 42 } },
    setInterval: schedule, setTimeout: schedule, clearInterval: clear, clearTimeout: clear,
    IntersectionObserver: class {
      constructor(fn) { observe = fn; }
      observe() {}
      disconnect() {}
    },
    document: {
      ...events,
      body: { appendChild(dock) { frames.push(dock.frame); } },
      createElement(tag) {
        if (tag === 'button') return { setAttribute() {}, addEventListener(_, fn) { this.click = fn; } };
        if (tag === 'div') return {
          classList: {
            toggle(name, on) { this.compact = on; },
            contains() { return this.compact; }
          },
          append(toggle, button, frame) {
            this.frame = frame;
            frame.close = button.click;
            frame.toggle = toggle;
          },
          remove() {}
        };
        assert.equal(tag, 'iframe');
        return {
          style: {}, remove() { this.removed = true; },
          contentWindow: { postMessage(data, target) {
            assert.equal(target, origin);
            commands.push(JSON.parse(data));
          } }
        };
      }
    },
    syncProfileBarLevel() {},
    showProfileMusicButton(p, playing) { p.playing = playing; },
    finishProfileMusic(p) { finishes++; p.widget.pause(); p.widget.seek(p.start); },
    failProfileMusic(p, reason) { errors.push(reason); p.widget.destroy(); }
  });
  vm.runInNewContext(source, ctx);
  ctx.mountProfileYouTube(player, 'https://youtu.be/psSxuSBCiiU');
  function emit(event, info, overrides) {
    listeners.get('message')({ origin, source: frames.at(-1).contentWindow, data: JSON.stringify({ event, info }), ...overrides });
  }
  function show() {
    observe([{ target: frames.at(-1), intersectionRatio: 1, isIntersecting: true }]);
  }
  return { ctx, player, commands, errors, frames, timers, listeners, emit, show, finishes: () => finishes };
}

test('Короткое видео использует исправленное начало предпрослушивания и до, и после готовности (#191)', () => {
  for (const early of [false, true]) {
    const { ctx, player, commands, errors, emit, show } = setup(true);
    ctx.setProfileClipDuration = () => { player.start = 0; player.end = 4; };
    show();
    if (!early) emit('onReady');
    emit(early ? 'initialDelivery' : 'infoDelivery', { duration: 4.5 });
    if (early && !errors.length) emit('onReady');
    assert.deepEqual(errors, []);
    assert.equal(player.widget.currentTime, 0);
    assert.deepEqual(commands.filter(c => c.func === 'seekTo').map(c => c.args[0]), [0]);
    emit('onStateChange', 1);
    emit('infoDelivery', { currentTime: 1, duration: 4.5 });
    assert.equal(player.widget.currentTime, 1);
  }
});

test('visible embed waits for visibility, honours Forum+ controls and finishes a clip once', () => {
  const { player, frames, commands, emit, show, finishes, timers, listeners } = setup();
  assert.equal(frames.length, 1);
  const url = new URL(frames[0].src);
  assert.equal(url.origin + url.pathname, origin + '/embed/psSxuSBCiiU');
  assert.equal(url.searchParams.get('origin'), 'https://forum.test');
  assert.equal(url.searchParams.get('start'), '5');
  assert.equal(url.searchParams.get('controls'), '1');
  emit('onReady');
  assert.equal(commands.some(c => c.func === 'playVideo'), false);
  show();
  assert.equal(commands.at(-1).func, 'playVideo');
  emit('onStateChange', 1);
  emit('infoDelivery', { duration: 60, currentTime: 9 });
  assert.equal(player.widget.duration, 60);
  assert.equal(player.widget.currentTime, 9);
  player.widget.volume(0.35);
  assert.deepEqual(commands.at(-1).args, [35]);
  player.widget.seek(12);
  assert.deepEqual(commands.at(-1).args, [12, true]);
  emit('infoDelivery', { currentTime: 15 });
  emit('onStateChange', 0);
  assert.equal(finishes(), 1);
  assert.equal(player.widget.currentTime, 5);
  player.widget.destroy();
  assert.ok(frames[0].removed);
  assert.equal(timers.size + listeners.size, 0);
});

test('Позднее название видео уточняет исходное прослушивание даже на паузе, без повторов (#175)', () => {
  for (const timing of ['before', 'playing', 'paused', 'disabled']) {
    const { ctx, player, emit, show } = setup();
    const writes = [];
    Object.assign(ctx, {
      saveMusicListen: (...args) => { writes.push(structuredClone(args)); }, refreshProfileMusicBar() {}
    });
    vm.runInNewContext(playback.slice(playback.indexOf('function showProfileMusicButton'),
      playback.indexOf('function profileHlsFailure')), ctx);
    ctx.settings.ui.profileMusicHistory = true;
    Object.assign(player, {
      title: 'YouTube', user: 'example', url: 'https://youtu.be/0123456789A',
      button: { classList: { toggle() {} }, setAttribute() {} }, seek: {}
    });
    const metadata = { videoData: { title: '   Пример   ' } };
    if (timing === 'before') emit('initialDelivery', metadata);
    show();
    emit('onReady');
    emit('onStateChange', 1);
    const initial = writes[0][0];
    assert.equal(initial.title, timing === 'before' ? 'Пример' : 'YouTube');
    if (timing === 'paused') emit('onStateChange', 2);
    if (timing === 'disabled') ctx.settings.ui.profileMusicHistory = false;
    emit('infoDelivery', metadata);
    emit('infoDelivery', metadata);
    assert.equal(player.title, 'Пример');
    assert.equal(player.playing, timing !== 'paused');
    if (timing === 'playing' || timing === 'paused') {
      assert.deepEqual(writes, [[initial], [{ ...initial, title: 'Пример' }, initial]]);
    } else assert.equal(writes.length, 1);
    player.widget.destroy();
  }
});

test('closing and reopening resumes from last position and rejects stale or foreign errors', () => {
  const { player, frames, emit, errors, show } = setup();
  show();
  emit('onReady');
  emit('infoDelivery', { playerState: 1, currentTime: 11, videoData: { title: 'Song', author: 'Artist' } });
  assert.equal(player.title, 'Song');
  player.button.focus = () => {};
  frames[0].close();
  player.widget.play();
  assert.ok(frames[0].removed);
  assert.equal(new URL(frames[1].src).searchParams.get('start'), '11');
  emit('onError', 150, { source: frames[0].contentWindow });
  emit('onError', 150, { origin: 'https://example.test' });
  assert.deepEqual(errors, []);
  emit('onError', 150);
  assert.deepEqual(errors, ['youtubeEmbed']);
  assert.ok(frames[1].removed);
});

test('Перемотка в YouTube на паузе обновляет шкалу и позицию при повторном открытии (#175)', () => {
  for (const playerState of [2, undefined]) {
    const { ctx, player, frames, emit, show, finishes } = setup();
    const positions = [];
    ctx.refreshProfileMusicBar = p => positions.push(p.widget.currentTime);
    player.button.focus = () => {};
    show();
    emit('onReady');
    emit('infoDelivery', { playerState: 1, duration: 60, currentTime: 8 });
    emit('onStateChange', 2);
    emit('infoDelivery', { playerState, currentTime: 12 });
    assert.equal(player.playing, false);
    assert.deepEqual(positions, [12]);
    frames[0].close();
    player.widget.play();
    assert.equal(new URL(frames[1].src).searchParams.get('start'), '12');
    show();
    emit('onReady');
    emit('infoDelivery', { playerState: 1, currentTime: 15 });
    emit('infoDelivery', { playerState: 2, currentTime: 14 });
    assert.equal(finishes(), 1);
    assert.equal(player.widget.currentTime, player.start);
    player.widget.destroy();
  }
});

test('После возврата к началу отрезка YouTube запоминает перемотку на паузе до повторного открытия', () => {
  for (const playerState of [2, undefined]) {
    const { ctx, player, frames, emit, show, finishes } = setup();
    const positions = [];
    ctx.refreshProfileMusicBar = p => positions.push(p.widget.currentTime);
    player.button.focus = () => {};
    show();
    emit('onReady');
    emit('onStateChange', 1);
    emit('infoDelivery', { currentTime: 8 });
    emit('infoDelivery', { playerState: 1, currentTime: 15.01 });
    emit('onStateChange', 2);
    emit('infoDelivery', { playerState, currentTime: 14 });
    assert.equal(player.widget.currentTime, 5);
    emit('infoDelivery', { playerState, currentTime: playerState === 2 ? 5 : 5.04 });
    emit('infoDelivery', { playerState, currentTime: 12 });
    emit('onStateChange', 0);
    emit('infoDelivery', { playerState: 2, currentTime: 15.01 });
    assert.equal(finishes(), 1);
    assert.equal(player.playing, false);
    assert.deepEqual(positions, [12]);
    frames[0].close();
    player.widget.play();
    assert.equal(new URL(frames[1].src).searchParams.get('start'), '12');
    player.widget.destroy();
  }
});

test('Запоздавший пакет с концом отрезка не запускает YouTube и не мешает следующему проходу', () => {
  const { player, emit, show, finishes } = setup();
  show();
  emit('onReady');
  for (const count of [1, 2]) {
    emit('infoDelivery', { playerState: 1, currentTime: 8 });
    emit('infoDelivery', { playerState: 1, currentTime: 15 });
    emit('infoDelivery', { playerState: 1, currentTime: 15.01 });
    assert.equal(player.playing, false);
    emit('infoDelivery', { playerState: 2, currentTime: 5 });
    emit('onStateChange', 0);
    assert.equal(finishes(), count);
    assert.equal(player.playing, false);
    assert.equal(player.widget.currentTime, 5);
  }
  player.widget.destroy();
});

test('Поздний прогресс на конце всего видео не возобновляет YouTube, даже если отрезок длиннее записи', () => {
  for (const end of [0, 30]) {
    const { player, emit, show, finishes, commands } = setup(false, end ? 5 : 0, end);
    show();
    emit('onReady');
    emit('infoDelivery', { duration: 20, playerState: 1, currentTime: 8 });
    emit('onStateChange', 0);
    const count = commands.length;
    emit('infoDelivery', { playerState: 1, currentTime: 20 });
    assert.equal(player.playing, false);
    assert.equal(commands.length, count);
    assert.equal(finishes(), 1);
    emit('infoDelivery', { playerState: 2, currentTime: player.start });
    emit('infoDelivery', { playerState: 2, currentTime: 20 });
    assert.equal(player.widget.currentTime, player.start);
    emit('infoDelivery', { playerState: 1, currentTime: 20.01 });
    assert.equal(player.playing, false);
    emit('onStateChange', 1);
    emit('infoDelivery', { playerState: 1, currentTime: 7 });
    assert.equal(player.playing, true);
    assert.equal(player.widget.currentTime, 7);
    emit('onStateChange', 0);
    assert.equal(finishes(), 2);
    player.widget.destroy();
  }
});

test('Новый запуск YouTube после перемотки сразу за конец отрезка снова останавливает видео', () => {
  for (const entry of ['native', 'bar', 'ended']) {
    const { player, emit, show, finishes, commands } = setup();
    show();
    emit('onReady');
    emit('infoDelivery', { playerState: 1, currentTime: 8 });
    emit('infoDelivery', { playerState: 1, currentTime: 15 });
    emit('infoDelivery', { playerState: 2, currentTime: 5 });
    emit('infoDelivery', { playerState: 1, currentTime: 15.01 });
    assert.equal(finishes(), 1);
    assert.equal(player.playing, false);
    if (entry === 'bar') {
      player.widget.seek(14.99);
      player.widget.play();
    } else {
      emit('infoDelivery', { playerState: 2, currentTime: 30 });
    }
    emit('onStateChange', 1);
    if (entry !== 'ended') emit('infoDelivery', { playerState: 1, currentTime: entry === 'bar' ? 15.1 : 30 });
    else emit('onStateChange', 0);
    assert.equal(finishes(), 2);
    assert.equal(player.playing, false);
    assert.equal(player.widget.currentTime, 5);
    assert.deepEqual(commands.slice(-2).map(c => c.func), ['pauseVideo', 'seekTo']);
    emit('onStateChange', 0);
    assert.equal(finishes(), 2);
    player.widget.destroy();
  }
});

test('profile requests autoplay and retries a blocked start in the same iframe', () => {
  const { player, frames, commands, emit, show } = setup();
  show();
  emit('onReady');
  assert.equal(commands.at(-1).func, 'playVideo');
  emit('onAutoplayBlocked');
  assert.equal(player.blocked, true);
  player.widget.play();
  assert.equal(frames.length, 1);
  assert.equal(commands.filter(c => c.func === 'playVideo').length, 2);
  emit('onStateChange', 1);
  assert.equal(player.playing, true);
  assert.equal(player.blocked, false);
  player.widget.destroy();
});

test('preview handles blocked autoplay, native play and natural end', () => {
  const { player, emit, show, finishes } = setup(true);
  show();
  emit('onReady');
  emit('onAutoplayBlocked');
  assert.ok(player.blocked);
  emit('onStateChange', 1);
  assert.ok(player.playing);
  emit('onStateChange', 0);
  assert.equal(finishes(), 1);
  assert.equal(player.playing, false);
});

test('Громкость меняется до возобновления в YouTube, включая ноль и заблокированный автозапуск (#184)', () => {
  for (const preview of [false, true]) {
    for (const blocked of [false, true]) {
      for (const volume of [0, 27]) {
        const { ctx, player, commands, emit, show } = setup(preview);
        show();
        emit('onReady');
        if (blocked) emit('onAutoplayBlocked');
        else {
          emit('onStateChange', 1);
          emit('onStateChange', 2);
        }
        commands.length = 0;
        ctx.settings.ui.profileMusicVolume = volume;
        ctx.updateProfileMusicVolume();
        assert.equal(player.playing, false);
        assert.deepEqual(commands.map(c => [c.func, ...c.args]), [['setVolume', volume]]);
        commands.length = 0;
        emit('infoDelivery', { playerState: 1, muted: true });
        assert.equal(player.playing, true);
        assert.equal(player.blocked, false);
        assert.deepEqual(commands.map(c => [c.func, ...c.args]), [['setVolume', volume]]);
        player.widget.destroy();
      }
    }
  }
});

test('При запуске в самом YouTube учитываются предпрослушивание и последняя настройка (#184)', () => {
  const { ctx, commands, emit, show } = setup();
  show();
  emit('onReady');
  emit('onAutoplayBlocked');
  ctx.profileMusicPreview = {};
  emit('onStateChange', 1);
  assert.deepEqual(commands.at(-1).args, [0]);
  emit('onStateChange', 2);
  ctx.profileMusicPreview = null;
  ctx.settings.ui.profileMusicVolume = 13;
  emit('onStateChange', 1);
  assert.deepEqual(commands.at(-1).args, [13]);
});
