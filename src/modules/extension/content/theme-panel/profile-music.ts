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

function releaseProfileAudio(player) {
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
  previous.button.remove();
  releaseProfileAudio(previous);
}

function checkProfileMusicRoute() {
  if (profileMusicPreview && profileMusicPreview.path !== location.pathname) stopMusicPreview();
  if (profileMusic && profileMusic.user !== profileMusicUser()) stopProfileMusic();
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
  player.button.textContent = (playing ? 'Ⅱ Пауза · ' : '▶ Включить трек · ') + player.title;
  player.button.title = player.button.textContent;
  player.button.hidden = false;
}

function failProfileMusic(player) {
  if (!isCurrentMusicPlayer(player) || player.failed) return;
  if (player === profileMusicPreview) {
    stopMusicPreview();
    musicPreviewStatus.textContent = 'Трек недоступен. Проверьте ссылку и границы отрезка.';
    return;
  }
  player.failed = true;
  player.playing = false;
  releaseProfileAudio(player);
  player.button.textContent = 'Трек недоступен';
  player.button.title = 'Попробовать снова';
  player.button.hidden = false;
}

async function startProfileAudio(player) {
  clearTimeout(player.pauseTimer);
  var attempt = ++player.attempt;
  try {
    // Оба вызова должны попасть в тот же пользовательский жест. resume иногда остаётся pending.
    player.context.resume().catch(function () {});
    await player.audio.play();
    if (!isCurrentMusicPlayer(player) || player.failed || attempt !== player.attempt) return;
    if (player.context.state !== 'running') {
      player.audio.pause();
      showProfileMusicButton(player, false);
      return;
    }
    player.volume = settings.ui.profileMusicVolume;
    setProfileMusicGain(player, profileMusicLevel(player), 1.5);
    showProfileMusicButton(player, true);
  } catch (error) {
    if (!isCurrentMusicPlayer(player) || player.failed || attempt !== player.attempt) return;
    if (error.name === 'NotAllowedError') showProfileMusicButton(player, false);
    else failProfileMusic(player);
  }
}

function configureProfileClip(player, audio) {
  audio.loop = !player.end;
  if (!player.end) return;
  audio.onloadedmetadata = function () {
    if (player.start >= audio.duration) return failProfileMusic(player);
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
    if (player === profileMusic && profileMusicUser() !== player.user) return stopProfileMusic();
    if (!stream?.url) return failProfileMusic(player);
    player.title = stream.title;
    var audio = player.audio = new Audio();
    audio.crossOrigin = 'anonymous';
    configureProfileClip(player, audio);
    audio.onerror = function () { failProfileMusic(player); };
    var context = player.context = player.context || new AudioContext();
    var limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 12;
    var gain = player.gain = context.createGain();
    gain.gain.value = 0;
    context.createMediaElementSource(audio).connect(limiter).connect(gain).connect(context.destination);
    if (stream.hls && !audio.canPlayType('application/vnd.apple.mpegurl')) {
      if (!Hls.isSupported()) return failProfileMusic(player);
      var hls = player.hls = new Hls({ enableWorker: false, startPosition: player.start });
      hls.on(Hls.Events.ERROR, function (_, data) { if (data.fatal) failProfileMusic(player); });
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

function syncProfileMusic(card) {
  if (profileMusicPreview && !isForumPlusActive()) stopMusicPreview();
  var user = profileMusicUser();
  var url = user && isProfileThemesActive() && settings.ui.profileMusicEnabled && card?._fpAppliedProfile?.musicUrl;
  if (!url) return stopProfileMusic();
  var host = card.querySelector('.UserCard-profile') || card;
  var start = card._fpAppliedProfile.musicStart || 0;
  var end = card._fpAppliedProfile.musicEnd || 0;
  if (profileMusic && profileMusic.user === user && profileMusic.url === url &&
      profileMusic.start === start && profileMusic.end === end) {
    if (profileMusic.button.parentElement !== host) host.appendChild(profileMusic.button);
    updateProfileMusicVolume();
    return;
  }
  stopProfileMusic();
  var button = document.createElement('button');
  button.type = 'button';
  button.className = 'Button Button--small fp-profile-music';
  button.hidden = true;
  host.appendChild(button);
  var player = profileMusic = { button: button, user: user, url: url, start: start, end: end, attempt: 0 };
  button.addEventListener('click', function (event) {
    event.stopPropagation();
    event.preventDefault();
    if (profileMusic !== player) return;
    if (player.failed) {
      stopProfileMusic();
      syncProfilePageEnhancements(false);
    } else toggleProfileAudio(player);
  });
  loadProfileMusic(player);
}
