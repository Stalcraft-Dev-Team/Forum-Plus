// @ts-nocheck
// Один проигрыватель на открытую страницу профиля (syncProfileMusic).
// Часть общей области видимости content-скрипта, порядок файлов задаёт bundles.json.
var profileMusic = null;
var profileMusicPreview = null;
var profileSoundCloudRetryAt = 0;

function isCurrentMusicPlayer(player) {
  return player === profileMusic || player === profileMusicPreview;
}

function profileMusicLevel(player) {
  return player === profileMusic && profileMusicPreview ? 0 : player.volume / 100;
}

function profileMusicUser(path) {
  var match = (path || location.pathname).match(/^\/u\/([^/]+)/i);
  try { return match ? decodeURIComponent(match[1]).toLowerCase() : ''; }
  catch (_) { return ''; }
}

function isOpenMusicPopover(card) {
  return /^\/d\//.test(location.pathname) && card.isConnected &&
    card.matches('.PostUser .UserCard.in, .PostUser-card.UserCard.in') && !card.hidden;
}

// Карточка может оставаться открытой за экраном. Наблюдаем её независимо
// от плеера, чтобы удаление панели не запускало повторный монтаж.
var musicPopoverVisibility = new Map();
var musicPopoverObserver = null;
function syncMusicPopoverVisibility(popovers) {
  musicPopoverVisibility.forEach(function (_, card) {
    if (popovers?.has(card)) return;
    musicPopoverObserver.unobserve(card);
    musicPopoverVisibility.delete(card);
  });
  if (!popovers?.size) return null;
  if (!musicPopoverObserver) {
    musicPopoverObserver = new IntersectionObserver(function (entries) {
      var changed = false;
      entries.forEach(function (entry) {
        if (!musicPopoverVisibility.has(entry.target) || musicPopoverVisibility.get(entry.target) === entry.isIntersecting) return;
        musicPopoverVisibility.set(entry.target, entry.isIntersecting);
        changed = true;
      });
      if (changed) syncProfilePageEnhancements(false);
    });
  }
  var visible = null;
  popovers.forEach(function (_, card) {
    if (!musicPopoverVisibility.has(card)) {
      musicPopoverVisibility.set(card, false);
      musicPopoverObserver.observe(card);
    }
    if (musicPopoverVisibility.get(card)) visible = card;
  });
  return visible;
}

// Flarum может удалить всплывающую карточку до смены адреса.
document.addEventListener('click', function (event) {
  var player = profileMusic;
  if (!player?.popover || !(player.audio || player.widget) || event.button !== 0 || event.ctrlKey ||
      event.metaKey || event.shiftKey || event.altKey) return;
  var link = event.target.closest?.('a[href]');
  if (!link || link.origin !== location.origin || (link.target && link.target !== '_self') ||
      profileMusicUser(link.pathname) !== player.user) return;
  clearTimeout(player.linkTimer);
  player.linkTimer = setTimeout(function () {
    player.linkTimer = null;
    if (profileMusic === player) checkProfileMusicRoute();
  }, 1500);
}, true);

function transferProfileMusic(player) {
  if (!player?.popover || !(player.audio || player.widget) || profileMusicUser() !== player.user) return;
  clearTimeout(player.linkTimer);
  player.linkTimer = null;
  player.popover = null;
  player.bar.remove();
  player.bar.classList.remove('fp-music-mini');
  // Оставляем тот же audio и HLS, пока загружаются описание и короткий код.
  player.transferTimer = setTimeout(function () {
    if (profileMusic === player) stopProfileMusic();
  }, 12000);
}

function isMusicTargetActive(player) {
  if (!player.popover) return player.user === profileMusicUser();
  return (player.linkTimer || (isOpenMusicPopover(player.popover) && musicPopoverVisibility.get(player.popover))) &&
    location.pathname.split('/')[2] === player.thread;
}

function releaseProfileAudio(player) {
  player.barObserver?.disconnect();
  clearTimeout(player.linkTimer);
  clearTimeout(player.transferTimer);
  clearTimeout(player.hoverDelay);
  player.resize?.disconnect();
  releaseProfileTrack(player);
}

// При смене записи сохраняем панель, наблюдатели и очередь.
function releaseProfileTrack(player) {
  player.attempt++;
  player.stream = player.streamUrl = null;
  player.pendingSource = player.blocked = false;
  clearTimeout(player.startTimer);
  cancelAnimationFrame(player.frame);
  player.widget?.destroy();
  releaseDirectAudio(player);
}

function releaseDirectAudio(player) {
  if (player.audio) player.audio.ondurationchange = null;
  player.analyser = player.spectrum = player.waveform = null;
  clearTimeout(player.clipTimer);
  clearTimeout(player.pauseTimer);
  player.pauseRequested = false;
  player.nativePaused = false;
  if (player.audio) {
    player.audio.onloadedmetadata = player.audio.ontimeupdate = null;
    player.audio.onended = player.audio.onplaying = player.audio.onseeked = null;
    player.audio.onpause = player.audio.onerror = null;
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
  removeProfileAlbum(previous);
  previous.bar.remove();
  // При предпрослушивании основной трек уже приглушён. Затухание с
  // выбранной в настройках громкости на мгновение вернуло бы ему звук.
  if (profileMusicPreview || !previous.playing || !previous.volume || (!previous.widget && !previous.gain)) {
    return releaseProfileAudio(previous);
  }
  // Новый плеер уже независим. Завершаем только старый источник.
  previous.barObserver?.disconnect();
  previous.resize?.disconnect();
  cancelAnimationFrame(previous.frame);
  clearTimeout(previous.clipTimer);
  var timer;
  if (previous.widget) {
    var level = profileMusicLevel(previous);
    var started = performance.now();
    timer = setInterval(function () {
      var remaining = Math.max(0, 1 - (performance.now() - started) / 320);
      previous.widget?.volume(level * remaining);
    }, 32);
  } else setProfileMusicGain(previous, 0, 0.32);
  setTimeout(function () {
    clearInterval(timer);
    releaseProfileAudio(previous);
  }, 340);
}

function checkProfileMusicRoute() {
  transferProfileMusic(profileMusic);
  if (profileMusic && !isMusicTargetActive(profileMusic)) stopProfileMusic();
  if (profileMusicPreview && profileMusicPreview.path !== location.pathname) stopMusicPreview();
}

window.navigation?.addEventListener('currententrychange', checkProfileMusicRoute);
document.addEventListener('fpp-qr:route-change', checkProfileMusicRoute);
window.addEventListener('popstate', checkProfileMusicRoute);
window.addEventListener('pagehide', function () {
  syncMusicPopoverVisibility(null);
  stopProfileMusic();
});
window.addEventListener('pagehide', function () { if (profileMusicPreview) stopMusicPreview(); });
window.addEventListener('pageshow', function (event) {
  if (event.persisted) syncProfilePageEnhancements(false);
});

function setProfileMusicGain(player, value, duration) {
  if (player.widget) return player.widget.volume(value);
  var param = player.gain.gain;
  var now = player.context.currentTime;
  var from = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(from, now);
  param.linearRampToValueAtTime(value, now + duration);
}

function syncProfilePlayerVolume(player) {
  // Встроенное видео можно запустить прямо в iframe, минуя startProfileAudio.
  if (!player || (!player.playing && !player.widget) || player.volume === settings.ui.profileMusicVolume) return;
  player.volume = settings.ui.profileMusicVolume;
  setProfileMusicGain(player, profileMusicLevel(player), 0.06);
}

function updateProfileMusicVolume() {
  if (profileMusic) syncProfileBarLevel(profileMusic);
  syncProfilePlayerVolume(profileMusic);
  syncProfilePlayerVolume(profileMusicPreview);
}

function showProfileMusicButton(player, playing) {
  player.playing = playing;
  if (player.album) updateProfileAlbum(player);
  if (playing) {
    player.finished = false;
    player.findingAlbumStart = false;
    player.unavailableTracks = null;
  }
  if (player === profileMusicPreview) {
    player.button.textContent = playing ? 'Ⅱ Пауза' : player.finished ? '▶ Сначала' : '▶ Продолжить';
    player.button.disabled = false;
    musicPreviewStatus.textContent = player.title;
    return;
  }
  if (playing && !player.logged && settings.ui.profileMusicHistory) {
    player.logged = { user: player.user, title: player.title, url: player.trackUrl || player.url, time: Date.now() };
    saveMusicListen(player.logged);
  }
  var action = playing ? 'Пауза' : 'Включить трек';
  player.button.disabled = false;
  player.seek.disabled = !player.started;
  player.button.classList.toggle('is-playing', playing);
  player.button.textContent = player.blocked ? action + ' · ' + player.title : player.title;
  player.button.title = action + ' · ' + player.title;
  player.button.setAttribute('aria-label', player.button.title);
  player.bar.hidden = false;
  refreshProfileMusicBar(player);
}

// Сохраняем только этап и код ошибки. URL и заголовки могут содержать подписи.
function profileHlsFailure(data) {
  var detail = String(data.details || '');
  var code = Number(data.response?.code || data.networkDetails?.status);
  var stage = 'Поток HLS';
  if (/^(manifest|level|audioTrack)/i.test(detail)) stage = 'Плейлист HLS';
  else if (/^key|^fragDecrypt/i.test(detail)) stage = 'Защищённый поток';
  else if (/^frag/i.test(detail)) stage = 'Фрагмент HLS';
  else if (/^buffer|^remux/i.test(detail)) stage = 'Буфер аудио';
  var cause = '';
  if (code >= 400 && code <= 599) cause = 'HTTP ' + code;
  else if (/timeout/i.test(detail)) cause = 'истекло время ожидания';
  else if (/parsing|empty/i.test(detail)) cause = 'ошибка формата';
  else if (/codec/i.test(detail)) cause = 'кодек не поддерживается';
  else if (/^keyLoad/i.test(detail)) cause = 'не удалось загрузить ключ';
  else if (data.type === 'networkError') cause = 'ответ недоступен';
  var label = stage + (cause ? ' · ' + cause : '');
  return { label: label, detail: /^[a-zA-Z0-9]{1,60}$/.test(detail) ? detail : 'HLS' };
}

function isMusicAccessError(reason) {
  return reason === 'permission' || reason === 'disabled';
}

if (typeof chrome !== 'undefined') {
  chrome.runtime?.onMessage?.addListener(function (message, sender) {
    if (message?.type !== 'FP_SOUNDCLOUD_ACCESS_REMOVED' || sender.id !== chrome.runtime.id) return;
    [profileMusic, profileMusicPreview].forEach(function (player) {
      if (player && !player.url.startsWith('https://youtu.be/')) failProfileMusic(player, 'permission');
    });
    if (!profileEditorModal.hidden) {
      var url = core.normalizeProfileMusicUrl(profileDraft.musicUrl);
      if (url && !url.startsWith('https://youtu.be/')) resetProfileMusicInfo(url);
    }
  });
}

function failProfileMusic(player, reason) {
  if (!isCurrentMusicPlayer(player) || player.failed) return;
  var service = player.url.startsWith('https://youtu.be/') ? 'YouTube' : 'SoundCloud';
  var messages = {
    permission: 'Откройте «Профили» → «Доступ к SoundCloud» и разрешите подключение.',
    disabled: 'Включите «Музыка в профилях» на вкладке «Профили».',
    youtubeEmbed: 'Не удалось воспроизвести видео YouTube в профиле.',
    login: 'YouTube требует входа. Прямой поток недоступен.',
    format: service + ' не предоставил поддерживаемый аудиопоток.',
    track: 'SoundCloud не разрешил воспроизведение этой записи.',
    share: 'Не удалось раскрыть короткую ссылку. Вставьте полный адрес трека.',
    client: 'Не удалось подключиться к SoundCloud.',
    network: 'Не удалось получить данные от ' + service + '.',
    rateLimit: 'SoundCloud временно ограничил запросы. Повторите после ' +
      new Date(profileSoundCloudRetryAt).toLocaleTimeString() + '.',
    timeout: service + ' не ответил вовремя.',
    clip: 'Начало отрезка выходит за пределы записи.',
    hls: 'Не удалось загрузить HLS-поток ' + service + '.',
    decode: 'Браузер не смог декодировать аудио ' + service + '.',
    source: 'Браузер не поддерживает предложенный формат ' + service + '.',
    audioContext: 'Браузер не смог запустить Web Audio.',
    media: 'Браузер не смог воспроизвести аудиопоток ' + service + '.'
  };
  var message = messages[reason] || 'Запись недоступна на ' + service + '.';
  var diagnostic = isMusicAccessError(reason) || reason === 'rateLimit' ? null : player.hlsFailure;
  if (diagnostic) message = diagnostic.label + ' (' + diagnostic.detail + ').';
  if (['hls', 'media', 'decode', 'source', 'network', 'timeout'].includes(reason) && player.streamUrl) {
    // При повторном нажатии запросить свежую ссылку вместо сбойной из кэша.
    chrome.runtime.sendMessage({
      type: 'FP_PROFILE_MUSIC_FAILED', url: player.trackUrl || player.url, streamUrl: player.streamUrl
    }).catch(function () {});
  }
  // Временный отказ сервиса относится ко всей очереди. Повтор должен сохранить выбор.
  if (player.album && !player.started && (reason === 'track' || reason === 'format')) {
    // После последней песни повтор может перейти через конец очереди.
    // До успешного запуска не запрашиваем одну запись дважды, даже при перемешивании.
    var unavailable = player.unavailableTracks || new Set();
    unavailable.add(player.trackIndex);
    if (nextProfileTrack(player, !player.findingAlbumStart && settings.ui.profileMusicLoop,
        player.findingAlbumStart, unavailable)) return;
  }
  var publicUrl = core.normalizeProfileMusicUrl(player.trackUrl || player.url);
  var link;
  if (publicUrl && (player === profileMusicPreview || diagnostic || reason === 'youtubeEmbed')) {
    link = document.createElement('a');
    link.className = 'fp-music-external';
    link.href = publicUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Открыть в ' + service;
  }
  if (player === profileMusicPreview) {
    stopMusicPreview();
    musicPreviewStatus.textContent = message + ' ';
    if (link) musicPreviewStatus.appendChild(link);
    return;
  }
  player.failed = true;
  player.playing = false;
  if (player.album) {
    releaseProfileTrack(player);
    updateProfileAlbum(player);
  } else releaseProfileAudio(player);
  player.button.classList.remove('is-playing');
  player.button.removeAttribute('aria-label');
  var labels = {
    permission: 'Нет доступа к SoundCloud', disabled: 'Музыка выключена',
    youtubeEmbed: 'Видео недоступно для встраивания',
    login: 'YouTube требует входа', format: 'Нет подходящего формата',
    hls: 'Ошибка загрузки HLS', media: 'Ошибка воспроизведения',
    decode: 'Ошибка декодирования', source: 'Формат не поддерживается', audioContext: 'Ошибка Web Audio',
    share: 'Ошибка короткой ссылки', network: 'Ошибка подключения',
    rateLimit: 'Повтор после ' + new Date(profileSoundCloudRetryAt).toLocaleTimeString(),
    timeout: 'Сервис не ответил', clip: 'Проверьте границы отрезка'
  };
  player.button.textContent = diagnostic?.label || labels[reason] || 'Трек недоступен';
  player.button.title = reason === 'rateLimit' ? message : message + ' Нажмите для повтора.';
  player.button.disabled = false;
  if (link) player.bar.appendChild(link);
  player.bar.classList.add('is-failed');
  player.bar.hidden = false;
}

// Повторяем только заблокированный автозапуск. Ручная пауза сохраняется.
function retryBlockedProfileMusic(event) {
  var player = profileMusic;
  if (!event.isTrusted || !player?.blocked || player.failed || profileMusicPreview ||
      player.albumPanel?.contains(event.target) || player.bar.contains(event.target) || !isMusicTargetActive(player)) return;
  if (event.target.closest?.('.fp-profile-video-dock, input, textarea, select, [contenteditable], [role="dialog"], a[href]')) return;
  startProfileAudio(player);
}

document.addEventListener('click', retryBlockedProfileMusic, true);

async function startProfileAudio(player) {
  if (player.widget) return player.widget.play();
  player.blocked = false;
  clearTimeout(player.pauseTimer);
  player.pauseRequested = false;
  player.nativePaused = false;
  var attempt = ++player.attempt;
  try {
    // Оба вызова должны попасть в тот же пользовательский жест. resume иногда остаётся pending.
    if (!player.audio) createProfileAudio(player);
    var resumed = player.context.state === 'running' ? Promise.resolve() : player.context.resume().catch(function () {});
    if (player.pendingSource) {
      player.button.disabled = true;
      if (player === profileMusic && !player.skipped.length) {
        player.button.textContent = 'Загрузка · ' + player.title;
        player.button.title = player.button.textContent;
        player.button.removeAttribute('aria-label');
      }
      player.pendingSource = false;
      // После ожидания клика доступ мог измениться. Даже для кэша фон заново проверяет права.
      if (!player.stream) return loadProfileMusic(player);
      var source = player.stream;
      var hlsClass = source.hls ? await loadProfileHls() : null;
      if (attempt !== player.attempt || source !== player.stream || !isCurrentMusicPlayer(player)) return;
      if (source.hls && player === profileMusic && !isMusicTargetActive(player)) return stopProfileMusic();
      attachProfileStream(player, source, hlsClass);
      if (attempt !== player.attempt) return;
    }
    var currentStream = player.stream;
    clearTimeout(player.startTimer);
    player.startTimer = setTimeout(function () {
      if (attempt !== player.attempt) return;
      handleProfileStreamError(player, currentStream, 'timeout');
    }, 12000);
    await player.audio.play();
    if (attempt !== player.attempt) return;
    clearTimeout(player.startTimer);
    if (player.context && player.context.state !== 'running') {
      // play() может завершиться раньше, чем Web Audio перейдёт в running.
      await Promise.race([resumed, new Promise(function (done) { setTimeout(done, 600); })]);
    }
    if (!isCurrentMusicPlayer(player) || player.failed || attempt !== player.attempt || player.nativePaused) return;
    if (player.context.state !== 'running') {
      player.audio.pause();
      player.blocked = true;
      showProfileMusicButton(player, false);
      return;
    }
    player.hlsFailure = null;
    player.started = true;
    player.volume = settings.ui.profileMusicVolume;
    setProfileMusicGain(player, profileMusicLevel(player), 1.5);
    showProfileMusicButton(player, true);
  } catch (error) {
    if (!isCurrentMusicPlayer(player) || player.failed || attempt !== player.attempt) return;
    clearTimeout(player.startTimer);
    if (error.name === 'NotAllowedError') {
      player.blocked = true;
      showProfileMusicButton(player, false);
    } else if (!player.context) failProfileMusic(player, 'audioContext');
    else handleProfileStreamError(player, player.stream, error.name === 'NotSupportedError' ? 'source' : 'media');
  }
}

// Общий конец записи и отрезка. Настройку читаем в момент окончания.
function finishProfileMusic(player) {
  if (!isCurrentMusicPlayer(player) || player.failed || player.pauseRequested) return;
  var start = player.start || 0;
  if (player.album && nextProfileTrack(player, settings.ui.profileMusicLoop)) return;
  var repeat = settings.ui.profileMusicLoop && !player.album;
  player.finished = !repeat;
  if (player.widget) {
    player.widget.pause();
    player.widget.seek(start);
    if (repeat) player.widget.play();
    else showProfileMusicButton(player, false);
    return;
  }
  var audio = player.audio;
  if (!audio) return;
  clearTimeout(player.clipTimer);
  if (!repeat) {
    player.nativePaused = true;
    audio.pause();
  }
  audio.currentTime = start;
  if (repeat && audio.paused) startProfileAudio(player);
  else if (!repeat) showProfileMusicButton(player, false);
}

function configureProfileClip(player, audio) {
  audio.loop = false;
  // Системные медиакнопки работают в обход toggleProfileAudio. Ждём фактической
  // паузы, чтобы событие playing во время затухания не вернуло звук.
  audio.onpause = function () {
    if (player.audio !== audio || !isCurrentMusicPlayer(player) || !player.started ||
        !audio.paused || audio.ended || audio.error || player.finished) return;
    clearTimeout(player.pauseTimer);
    clearTimeout(player.clipTimer);
    player.nativePaused = player.pauseRequested = true;
    if (player.playing) {
      // Пока трек на паузе, пользователь может включить предпрослушивание.
      setProfileMusicGain(player, 0, 0.06);
      showProfileMusicButton(player, false);
    }
  };
  audio.onplaying = function () {
    if (player.audio !== audio || !isCurrentMusicPlayer(player) || audio.paused) return;
    if (player.nativePaused) {
      player.nativePaused = player.pauseRequested = false;
      player.volume = settings.ui.profileMusicVolume;
      setProfileMusicGain(player, profileMusicLevel(player), 0.06);
      showProfileMusicButton(player, true);
    }
    if (player.end) checkBoundary();
  };
  audio.onended = function () {
    if (player.audio === audio && audio.ended) finishProfileMusic(player);
  };
  audio.onseeked = function () {
    if (player.audio !== audio) return;
    if (player.end) checkBoundary();
    // На паузе нет цикла отрисовки. Системная перемотка не проходит через input.
    if (audio.paused && !audio.seeking && player.audio === audio && player === profileMusic &&
        player.bar && !player.bar.hidden) paintProfileMusic(player);
  };
  if (!player.end) return;
  audio.onloadedmetadata = function () {
    if (player === profileMusicPreview && player.audio === audio) setProfileClipDuration(audio.duration);
    if (player.start >= audio.duration) return failProfileMusic(player, 'clip');
    audio.currentTime = player.start;
  };
  // timeupdate страхует таймер в неактивных вкладках, ended — отрезок до конца записи.
  function checkBoundary() {
    if (player.audio !== audio) return;
    clearTimeout(player.clipTimer);
    if (audio.seeking || audio.readyState === 0) return;
    // Внешняя перемотка обходит шкалу Forum+, в том числе на паузе.
    if (!audio.ended && audio.currentTime < player.start) audio.currentTime = player.start;
    if (audio.paused && !audio.ended) return;
    if (audio.currentTime >= player.end) {
      finishProfileMusic(player);
    } else if (!audio.paused) {
      player.clipTimer = setTimeout(checkBoundary, Math.max(20, (player.end - audio.currentTime) * 1000));
    }
  }
  audio.ontimeupdate = checkBoundary;
}

function createProfileAudio(player) {
  var audio = player.audio = new Audio();
  audio.crossOrigin = 'anonymous';
  configureProfileClip(player, audio);
  var context = player.context = player.context || new AudioContext();
  var limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 12;
  var gain = player.gain = context.createGain();
  gain.gain.value = 0;
  context.createMediaElementSource(audio).connect(limiter);
  if (player.bar) {
    player.analyser = context.createAnalyser();
    player.analyser.fftSize = 1024;
    player.analyser.minDecibels = -82;
    player.analyser.maxDecibels = -14;
    player.analyser.smoothingTimeConstant = 0.38;
    player.spectrum = new Uint8Array(player.analyser.frequencyBinCount);
    player.waveform = new Float32Array(player.analyser.fftSize);
    limiter.connect(player.analyser).connect(gain);
    audio.ondurationchange = function () { if (!player.bar.hidden) paintProfileMusic(player); };
  } else limiter.connect(gain);
  gain.connect(context.destination);
}

function handleProfileStreamError(player, stream, reason) {
  if (!isCurrentMusicPlayer(player) || player.failed || !stream || stream !== player.stream) return;
  // Иногда сервис маркирует защищённый плейлист обычным HLS.
  var exhausted = !stream.hasAlternative || player.skipped.length >= 2;
  if (!player.started && stream.publicUrl && (player.hlsFailure?.detail === 'keyLoadError' ||
      (exhausted && stream.hasWidget))) {
    return useProfileWidget(player, stream.publicUrl);
  }
  if (player.started || exhausted) {
    return failProfileMusic(player, reason);
  }
  // Меняем источник до первого старта, не создавая второй AudioContext.
  clearTimeout(player.startTimer);
  player.skipped.push(stream.variant);
  player.attempt++;
  player.stream = null;
  player.blocked = false;
  player.button.disabled = true;
  player.audio.onerror = null;
  player.hls?.destroy();
  player.hls = null;
  player.audio.removeAttribute('src');
  player.audio.load();
  if (player === profileMusicPreview) musicPreviewStatus.textContent = 'Пробуем другой формат…';
  loadProfileMusic(player, reason);
}

// import() кэширует модуль в изолированном контексте вкладки. Обычным трекам он не нужен.
async function loadProfileHls() {
  try {
    var module = await import(chrome.runtime.getURL('src/hls.min.js'));
    return module.default;
  } catch (_) {
    // Если браузер не загрузил библиотеку, остаются нативное HLS и резервные форматы.
    return null;
  }
}

function attachProfileStream(player, stream, Hls) {
  var audio = player.audio;
  audio.onerror = function () {
    var code = audio.error?.code;
    if (!code || code === 1) return;
    handleProfileStreamError(player, stream, ({ 2: 'network', 3: 'decode', 4: 'source' })[code] || 'media');
  };
  if (stream.hls && Hls?.isSupported()) {
    var hls = player.hls = new Hls({ enableWorker: false, startPosition: player.start });
    hls.on(Hls.Events.ERROR, function (_, data) {
      if (player.stream !== stream || player.hls !== hls) return;
      // Некоторые отказы CDN считаются нефатальными и повторяются до таймаута.
      var status = Number(data.response?.code || data.networkDetails?.status);
      if (!data.fatal && ![401, 403, 404, 410].includes(status)) return;
      player.hlsFailure = profileHlsFailure(data);
      var reason = data.type === Hls.ErrorTypes.MEDIA_ERROR ? 'decode' : 'hls';
      // Закрываем экземпляр после завершения рассылки события самой библиотекой.
      queueMicrotask(function () { handleProfileStreamError(player, stream, reason); });
    });
    hls.loadSource(stream.url);
    hls.attachMedia(audio);
  } else {
    if (stream.hls && !audio.canPlayType('application/vnd.apple.mpegurl')) {
      throw new DOMException('HLS', 'NotSupportedError');
    }
    audio.src = stream.url;
  }
}

function useProfileWidget(player, url) {
  var link = core.normalizeProfileMusicUrl(url);
  if (!link.startsWith('https://soundcloud.com/')) return failProfileMusic(player, 'format');
  player.attempt++;
  player.stream = null;
  player.hlsFailure = null;
  player.pendingSource = player.blocked = false;
  clearTimeout(player.startTimer);
  releaseDirectAudio(player);
  player.button.disabled = true;
  if (player.bar) {
    player.button.textContent = 'Загрузка · ' + player.title;
    player.button.title = player.button.textContent;
    player.button.removeAttribute('aria-label');
  }
  mountProfileWidget(player, link);
}

async function loadProfileMusic(player, previousError) {
  var request = player.attempt;
  if (player === profileMusic) {
    player.button.disabled = true;
    player.seek.disabled = true;
    player.button.textContent = previousError ? 'Пробуем другой формат…' : 'Загрузка трека…';
    player.button.removeAttribute('aria-label');
    player.button.title = player.button.textContent;
    player.bar.hidden = false;
  }
  try {
    player.skipped = player.skipped || [];
    if (!player.url.startsWith('https://youtu.be/') && profileSoundCloudRetryAt > Date.now()) {
      return failProfileMusic(player, 'rateLimit');
    }
    var stream = await chrome.runtime.sendMessage({
      type: 'FP_RESOLVE_PROFILE_MUSIC', url: player.trackUrl || player.url, skipped: player.skipped
    });
    if (!isCurrentMusicPlayer(player) || request !== player.attempt) return;
    if (player === profileMusic && !isMusicTargetActive(player)) return stopProfileMusic();
    if (stream?.playlist) {
      if (player.album) return failProfileMusic(player, 'track');
      player.album = stream;
      if (player === profileMusicPreview && !editorAlbum) showAlbumTrackPicker(stream);
      player.trackIndex = -1;
      player.configStart = player.start;
      player.configEnd = player.end;
      player.start = player.end = 0;
      mountProfileAlbum(player, player.bar?.parentElement);
      var selected = player.trackId ? stream.tracks.findIndex(function (item) {
        return item.id === player.trackId && item.url;
      }) : -1;
      player.albumStartIndex = selected >= 0 ? selected : stream.tracks.findIndex(function (item) { return !!item.url; });
      if (player.albumStartIndex >= 0) selectProfileTrack(player, player.albumStartIndex, true);
      else failProfileMusic(player, 'track');
      return;
    }
    if (isMusicAccessError(stream?.error)) return failProfileMusic(player, stream.error);
    if (stream?.error === 'rateLimit') {
      profileSoundCloudRetryAt = Math.max(profileSoundCloudRetryAt, stream.retryAt);
      return failProfileMusic(player, 'rateLimit');
    }
    // У запасных форматов мог закончиться список после временной ошибки основного.
    if (!stream?.url) return failProfileMusic(player, previousError || stream?.error);
    player.title = stream.title;
    if (stream.youtube) {
      releaseDirectAudio(player);
      return mountProfileYouTube(player, stream.url);
    }
    if (stream.widget) return useProfileWidget(player, stream.url);
    player.hlsFailure = null;
    player.pendingSource = true;
    // До первого жеста не сохраняем адрес потока во вкладке и не создаём контекст.
    if (player === profileMusic && !player.context && navigator.userActivation?.hasBeenActive === false) {
      player.blocked = true;
      showProfileMusicButton(player, false);
      return;
    }
    player.stream = stream;
    player.streamUrl = stream.url;
    startProfileAudio(player);
  } catch (_) {
    if (request === player.attempt) failProfileMusic(player, previousError || 'network');
  }
}

function toggleProfileAudio(player) {
  if (!player.playing) return startProfileAudio(player);
  if (player.widget?.close && player === profileMusic) return player.widget.close();
  if (player.widget) return player.widget.pause();
  // Пока затихает звук, таймер отрезка, timeupdate и ended ещё могут сработать.
  player.pauseRequested = true;
  showProfileMusicButton(player, false);
  setProfileMusicGain(player, 0, 0.08);
  var audio = player.audio;
  var end = Math.min(player.end || Infinity, audio.duration || Infinity);
  if (end - audio.currentTime <= 0.1) return audio.pause();
  player.pauseTimer = setTimeout(function () { player.audio?.pause(); }, 90);
}

function syncProfileMusic(card, popoverUser) {
  if (!canLoadProfileMusic()) {
    stopProfileMusic();
    if (profileMusicPreview) stopMusicPreview();
    return;
  }
  // Настройки из другой вкладки приходят и в редактор на странице без трека.
  if (profileMusicPreview) syncProfilePlayerVolume(profileMusicPreview);
  var user = popoverUser || profileMusicUser();
  var popover = popoverUser ? card : null;
  if (!isProfileThemesActive()) return stopProfileMusic();
  transferProfileMusic(profileMusic);
  if ((profileMusic?.linkTimer && !card && isMusicTargetActive(profileMusic)) ||
      (profileMusic?.transferTimer && profileMusic.user === user && !card?._fpAppliedProfile)) {
    // Панель временно снята, источник продолжает играть до появления карточки.
    syncProfilePlayerVolume(profileMusic);
    return;
  }
  var url = user && card?._fpAppliedProfile?.musicUrl;
  if (!url) return stopProfileMusic();
  var trackId = card._fpAppliedProfile.musicTrackId || 0;
  var start = card._fpAppliedProfile.musicStart || 0;
  var end = card._fpAppliedProfile.musicEnd || 0;
  if (profileMusic && profileMusic.popover === popover && profileMusic.user === user && profileMusic.url === url && profileMusic.trackId === trackId &&
      (profileMusic.configStart ?? profileMusic.start) === start && (profileMusic.configEnd ?? profileMusic.end) === end) {
    clearTimeout(profileMusic.transferTimer);
    profileMusic.transferTimer = null;
    if (profileMusic.bar.parentElement !== card) {
      card.appendChild(profileMusic.bar);
    }
    mountProfileAlbum(profileMusic, card);
    updateProfileMusicVolume();
    return;
  }
  stopProfileMusic();
  var player = profileMusic = { user: user, url: url, trackId: trackId, start: start, end: end, attempt: 0 };
  player.popover = popover;
  mountProfileMusicBar(player, card);
  player.button.addEventListener('click', function (event) {
    event.stopPropagation();
    event.preventDefault();
    if (profileMusic !== player) return;
    if (player.failed) {
      if (player.album && player.trackIndex >= 0) return selectProfileTrack(player, player.trackIndex);
      stopProfileMusic();
      syncProfilePageEnhancements(false);
    } else toggleProfileAudio(player);
  });
  if (!popover) return loadProfileMusic(player);

  player.thread = location.pathname.split('/')[2];
  player.bar.classList.add('fp-music-mini');
  player.hoverDelay = setTimeout(function () {
    if (player !== profileMusic) return;
    if (!isMusicTargetActive(player) || !popover.getClientRects().length) return stopProfileMusic();
    loadProfileMusic(player);
  }, 450);
}
