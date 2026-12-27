// @ts-nocheck
// Один проигрыватель на открытую страницу профиля (syncProfileMusic).
// Часть общей области видимости content-скрипта, порядок файлов задаёт bundles.json.
var profileMusic = null;
var profileMusicPreview = null;

function isCurrentMusicPlayer(player) {
  return player === profileMusic || player === profileMusicPreview;
}

function profileMusicLevel(player) {
  return player === profileMusic && profileMusicPreview ? 0 : player.volume / 100;
}

function profileMusicUser() {
  var match = location.pathname.match(/^\/u\/([^/]+)/i);
  try { return match ? decodeURIComponent(match[1]).toLowerCase() : ''; }
  catch (_) { return ''; }
}

function isOpenMusicPopover(card) {
  return /^\/d\//.test(location.pathname) && card.isConnected &&
    card.matches('.PostUser .UserCard.in, .PostUser-card.UserCard.in') && !card.hidden;
}

function isMusicTargetActive(player) {
  if (!player.popover) return player.user === profileMusicUser();
  return isOpenMusicPopover(player.popover) &&
    location.pathname.split('/')[2] === player.thread;
}

function releaseProfileAudio(player) {
  clearTimeout(player.hoverDelay);
  player.visibility?.disconnect();
  cancelAnimationFrame(player.frame);
  player.resize?.disconnect();
  if (player.audio) player.audio.ondurationchange = null;
  player.analyser = player.spectrum = player.waveform = null;
  clearTimeout(player.clipTimer);
  clearTimeout(player.pauseTimer);
  if (player.audio) {
    player.audio.onloadedmetadata = player.audio.ontimeupdate = null;
    player.audio.onended = player.audio.onplaying = player.audio.onseeked = null;
    player.audio.onerror = null;
    player.audio.pause();
    player.hls?.destroy();
    player.audio.removeAttribute('src');
    player.audio.load();
    player.audio = null;
  }
  if (player.context) player.context.close().catch(function () {});
  player.context = player.gain = player.hls = null;
}

function stopProfileMusic() {
  var previous = profileMusic;
  profileMusic = null;
  if (!previous) return;
  previous.bar.remove();
  releaseProfileAudio(previous);
}

function checkProfileMusicRoute() {
  if (profileMusicPreview && profileMusicPreview.path !== location.pathname) stopMusicPreview();
  if (profileMusic && !isMusicTargetActive(profileMusic)) stopProfileMusic();
}

window.navigation?.addEventListener('currententrychange', checkProfileMusicRoute);
document.addEventListener('fpp-qr:route-change', checkProfileMusicRoute);
window.addEventListener('popstate', checkProfileMusicRoute);
window.addEventListener('pagehide', stopProfileMusic);
window.addEventListener('pagehide', function () { if (profileMusicPreview) stopMusicPreview(); });
window.addEventListener('pageshow', function (event) {
  if (event.persisted) syncProfilePageEnhancements(false);
});

function setProfileMusicGain(player, value, duration) {
  var param = player.gain.gain;
  var now = player.context.currentTime;
  var from = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(from, now);
  param.linearRampToValueAtTime(value, now + duration);
}

function updateProfileMusicVolume() {
  if (profileMusic) syncProfileBarLevel(profileMusic);
  [profileMusic, profileMusicPreview].forEach(function (player) {
    if (!player || !player.playing || player.volume === settings.ui.profileMusicVolume) return;
    player.volume = settings.ui.profileMusicVolume;
    setProfileMusicGain(player, profileMusicLevel(player), 0.06);
  });
}

function showProfileMusicButton(player, playing) {
  player.playing = playing;
  if (player === profileMusicPreview) {
    player.button.textContent = playing ? 'Ⅱ Пауза' : '▶ Продолжить';
    player.button.disabled = false;
    musicPreviewStatus.textContent = player.title;
    return;
  }
  var action = playing ? 'Пауза' : 'Включить трек';
  player.button.classList.toggle('is-playing', playing);
  player.button.textContent = player.blocked ? action + ' · ' + player.title : player.title;
  player.button.title = action + ' · ' + player.title;
  player.button.setAttribute('aria-label', player.button.title);
  player.bar.hidden = false;
  refreshProfileMusicBar(player);
}

function failProfileMusic(player, reason) {
  if (!isCurrentMusicPlayer(player) || player.failed) return;
  var service = player.url.startsWith('https://youtu.be/') ? 'YouTube' : 'SoundCloud';
  var messages = {
    login: 'YouTube требует входа. Прямой поток недоступен.',
    format: service + ' не предоставил поддерживаемый аудиопоток.',
    track: 'SoundCloud не разрешил воспроизведение этой записи.',
    share: 'Не удалось раскрыть короткую ссылку. Вставьте полный адрес трека.',
    client: 'Не удалось подключиться к SoundCloud.',
    network: 'Не удалось получить данные от ' + service + '.',
    timeout: service + ' не ответил вовремя.',
    clip: 'Начало отрезка выходит за пределы записи.',
    hls: 'Не удалось загрузить HLS-поток ' + service + '.',
    media: 'Браузер не смог воспроизвести аудиопоток ' + service + '.'
  };
  var message = messages[reason] || 'Запись недоступна на ' + service + '.';
  if (player === profileMusicPreview) {
    stopMusicPreview();
    musicPreviewStatus.textContent = message + ' ';
    var link = document.createElement('a');
    link.href = player.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Открыть в ' + service;
    musicPreviewStatus.appendChild(link);
    return;
  }
  player.failed = true;
  player.playing = false;
  releaseProfileAudio(player);
  player.button.classList.remove('is-playing');
  player.button.removeAttribute('aria-label');
  player.button.textContent = reason === 'login' ? 'YouTube требует входа' : 'Трек недоступен';
  player.button.title = message + ' Нажмите для повтора.';
  player.bar.classList.add('is-failed');
  player.bar.hidden = false;
}

// Повторяем только заблокированный автозапуск. Ручная пауза сохраняется.
function retryBlockedProfileMusic(event) {
  var player = profileMusic;
  if (!event.isTrusted || !player?.blocked || player.failed || profileMusicPreview ||
      player.bar.contains(event.target) || !isMusicTargetActive(player)) return;
  if (event.target.closest?.('input, textarea, select, [contenteditable], [role="dialog"], a[href]')) return;
  startProfileAudio(player);
}

document.addEventListener('click', retryBlockedProfileMusic, true);

async function startProfileAudio(player) {
  player.blocked = false;
  clearTimeout(player.pauseTimer);
  var attempt = ++player.attempt;
  try {
    // Оба вызова должны попасть в тот же пользовательский жест. resume иногда остаётся pending.
    var resumed = player.context.resume().catch(function () {});
    await player.audio.play();
    if (player.context && player.context.state !== 'running') {
      // play() может завершиться раньше, чем Web Audio перейдёт в running.
      await Promise.race([resumed, new Promise(function (done) { setTimeout(done, 600); })]);
    }
    if (!isCurrentMusicPlayer(player) || player.failed || attempt !== player.attempt) return;
    if (player.context.state !== 'running') {
      player.audio.pause();
      player.blocked = true;
      showProfileMusicButton(player, false);
      return;
    }
    player.volume = settings.ui.profileMusicVolume;
    setProfileMusicGain(player, profileMusicLevel(player), 1.5);
    showProfileMusicButton(player, true);
  } catch (error) {
    if (!isCurrentMusicPlayer(player) || player.failed || attempt !== player.attempt) return;
    if (error.name === 'NotAllowedError') {
      player.blocked = true;
      showProfileMusicButton(player, false);
    } else failProfileMusic(player, 'media');
  }
}

function configureProfileClip(player, audio) {
  audio.loop = !player.end;
  if (!player.end) return;
  audio.onloadedmetadata = function () {
    if (player.start >= audio.duration) return failProfileMusic(player, 'clip');
    audio.currentTime = player.start;
  };
  // timeupdate страхует таймер в неактивных вкладках, ended — отрезок до конца записи.
  function checkBoundary() {
    clearTimeout(player.clipTimer);
    if (audio.seeking || player.audio !== audio) return;
    if (audio.ended || audio.currentTime >= player.end) {
      var restart = audio.ended && player.playing;
      audio.currentTime = player.start;
      if (restart) audio.play().catch(function () { failProfileMusic(player); });
    } else if (!audio.paused) {
      player.clipTimer = setTimeout(checkBoundary, Math.max(20, (player.end - audio.currentTime) * 1000));
    }
  }
  audio.onplaying = audio.ontimeupdate = audio.onseeked = audio.onended = checkBoundary;
}

async function loadProfileMusic(player) {
  try {
    var stream = await chrome.runtime.sendMessage({ type: 'FP_RESOLVE_PROFILE_MUSIC', url: player.url });
    if (!isCurrentMusicPlayer(player)) return;
    if (player === profileMusic && !isMusicTargetActive(player)) return stopProfileMusic();
    if (!stream?.url) return failProfileMusic(player, stream?.error);
    player.title = stream.title;
    var audio = player.audio = new Audio();
    audio.crossOrigin = 'anonymous';
    configureProfileClip(player, audio);
    audio.onerror = function () { failProfileMusic(player, 'media'); };
    var context = player.context = player.context || new AudioContext();
    var limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 12;
    var gain = player.gain = context.createGain();
    gain.gain.value = 0;
    context.createMediaElementSource(audio).connect(limiter);
    if (player.bar) {
      player.analyser = context.createAnalyser();
      player.analyser.fftSize = 512;
      player.analyser.smoothingTimeConstant = 0.72;
      player.spectrum = new Uint8Array(player.analyser.frequencyBinCount);
      player.waveform = new Float32Array(player.analyser.fftSize);
      limiter.connect(player.analyser).connect(gain);
      audio.ondurationchange = function () { if (!player.bar.hidden) paintProfileMusic(player); };
    } else limiter.connect(gain);
    gain.connect(context.destination);
    if (stream.hls && !audio.canPlayType('application/vnd.apple.mpegurl')) {
      if (!Hls.isSupported()) return failProfileMusic(player, 'hls');
      var hls = player.hls = new Hls({ enableWorker: false, startPosition: player.start });
      hls.on(Hls.Events.ERROR, function (_, data) { if (data.fatal) failProfileMusic(player, 'hls'); });
      hls.attachMedia(audio);
      hls.loadSource(stream.url);
    } else {
      audio.src = stream.url;
    }
    startProfileAudio(player);
  } catch (_) { failProfileMusic(player); }
}

function toggleProfileAudio(player) {
  if (!player.playing) return startProfileAudio(player);
  showProfileMusicButton(player, false);
  setProfileMusicGain(player, 0, 0.08);
  player.pauseTimer = setTimeout(function () { player.audio?.pause(); }, 90);
}

function syncProfileMusic(card, popoverUser) {
  if (profileMusicPreview && !isForumPlusActive()) stopMusicPreview();
  var user = popoverUser || profileMusicUser();
  var popover = popoverUser ? card : null;
  var url = user && isProfileThemesActive() && settings.ui.profileMusicEnabled && card?._fpAppliedProfile?.musicUrl;
  if (!url) return stopProfileMusic();
  var start = card._fpAppliedProfile.musicStart || 0;
  var end = card._fpAppliedProfile.musicEnd || 0;
  if (profileMusic && profileMusic.popover === popover && profileMusic.user === user && profileMusic.url === url &&
      profileMusic.start === start && profileMusic.end === end) {
    if (profileMusic.bar.parentElement !== card) card.appendChild(profileMusic.bar);
    updateProfileMusicVolume();
    return;
  }
  stopProfileMusic();
  var player = profileMusic = { user: user, url: url, start: start, end: end, attempt: 0 };
  player.popover = popover;
  mountProfileMusicBar(player, card);
  player.button.addEventListener('click', function (event) {
    event.stopPropagation();
    event.preventDefault();
    if (profileMusic !== player) return;
    if (player.failed) {
      stopProfileMusic();
      syncProfilePageEnhancements(false);
    } else toggleProfileAudio(player);
  });
  if (!popover) return loadProfileMusic(player);

  player.thread = location.pathname.split('/')[2];
  player.bar.classList.add('fp-music-mini');
  player.visibility = new IntersectionObserver(function (entries) {
    if (profileMusic === player && !entries[entries.length - 1].isIntersecting) stopProfileMusic();
  });
  player.visibility.observe(popover);
  player.hoverDelay = setTimeout(function () {
    if (player !== profileMusic) return;
    if (!isMusicTargetActive(player) || !popover.getClientRects().length) return stopProfileMusic();
    loadProfileMusic(player);
  }, 450);
}
