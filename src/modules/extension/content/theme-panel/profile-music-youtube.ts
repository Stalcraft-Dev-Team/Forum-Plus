// @ts-nocheck
// Управляем встроенным плеером через postMessage, без внешнего скрипта в расширении.
function mountProfileYouTube(player, link) {
  var match = /^https:\/\/youtu\.be\/([\w-]{11})$/.exec(link);
  if (!match) return failProfileMusic(player, 'youtubeEmbed');
  var origin = 'https://www.youtube.com';
  var frame, dock, handshake, timeout, ready, visible, requested, finishState;
  var compactButton, compactTimer;
  var start = player.start || 0;
  var seekOnReady = false;
  var observer = new IntersectionObserver(function (entries) {
    var entry = entries[entries.length - 1];
    // При SPA-переходе удаление старой карточки не является ручной паузой.
    if (!frame || entry.target !== frame || frame.isConnected === false || !active()) return;
    visible = entry.intersectionRatio >= 0.5;
    if (visible && requested && ready && !document.hidden) play();
    else if (!entry.isIntersecting && player.playing) pause();
  }, { threshold: [0, 0.5, 1] });
  var widget = player.widget = {
    duration: 0, currentTime: start, play: play, pause: pause, seek: seek,
    volume: volume, close: closeVideo, syncAccent: syncAccent, destroy: destroy
  };
  function syncAccent() {
    var card = player.bar?.parentElement;
    if (!dock || !card) return;
    var accent = card.style.getPropertyValue('--fp-prof-accent') || card._fpAppliedProfile?.accentColor || '';
    if (dock.style.getPropertyValue('--fp-prof-accent') !== accent) dock.style.setProperty('--fp-prof-accent', accent);
  }
  function active() {
    return player.widget === widget && isCurrentMusicPlayer(player);
  }
  function send(message) {
    frame?.contentWindow?.postMessage(JSON.stringify({ ...message, id: frame.id, channel: 'widget' }), origin);
  }
  function command(name, ...args) {
    if (ready) send({ event: 'command', func: name, args: args });
  }
  function volume(level) {
    command('setVolume', Math.round(Math.max(0, Math.min(1, level)) * 100));
  }
  function syncYouTubeVolume() {
    player.volume = settings.ui.profileMusicVolume;
    volume(profileMusicLevel(player));
  }
  function seek(seconds) {
    widget.currentTime = seconds;
    command('seekTo', seconds, true);
  }
  function play() {
    if (!frame) {
      player.button.disabled = true;
      mount();
      return;
    }
    requested = true;
    if (!ready || !visible || document.hidden) return;
    requested = false;
    player.blocked = false;
    syncYouTubeVolume();
    command('playVideo');
  }
  function setCompact(compact) {
    clearTimeout(compactTimer);
    if (!dock) return;
    dock.classList.toggle('is-compact', compact);
    compactButton.textContent = compact ? 'Развернуть' : 'Свернуть';
    compactButton.setAttribute('aria-expanded', String(!compact));
  }
  function closeVideo() {
    player.blocked = false;
    pause();
    detach();
    player.button.focus({ preventScroll: true });
  }
  function pause() {
    clearTimeout(compactTimer);
    requested = false;
    command('pauseVideo');
    showProfileMusicButton(player, false);
  }
  function visibilityChanged() {
    if (!active()) return;
    // Сохраняем запрос старта, если профиль открыт в фоновой вкладке.
    if (document.hidden) {
      if (player.playing) pause();
    } else if (requested) play();
  }
  function finish() {
    if (finishState) return;
    finishState = 'rewinding';
    finishProfileMusic(player);
  }
  function receive(event) {
    if (!frame || event.origin !== origin || event.source !== frame.contentWindow || !active()) return;
    var msg;
    try { msg = JSON.parse(event.data); } catch (_) { return; }
    if (msg?.event === 'onError') return failProfileMusic(player, 'youtubeEmbed');
    if (msg?.event === 'onReady' && !ready) {
      ready = true;
      clearInterval(handshake);
      clearTimeout(timeout);
      ['onStateChange', 'onError', 'onAutoplayBlocked'].forEach(function (name) {
        command('addEventListener', name);
      });
      syncYouTubeVolume();
      if (seekOnReady) {
        seekOnReady = false;
        seek(start);
      }
      player.blocked = false;
      showProfileMusicButton(player, false);
      if (requested) play();
      return;
    }
    if (msg?.event === 'onAutoplayBlocked') {
      requested = false;
      setCompact(false);
      player.blocked = true;
      return showProfileMusicButton(player, false);
    }
    var info = msg?.event === 'infoDelivery' || msg?.event === 'initialDelivery' ? msg.info : null;
    if (typeof info?.videoData?.title === 'string' && info.videoData.title.trim()) {
      var title = info.videoData.title.trim();
      if (player.title !== title.slice(0, 160)) {
        player.title = title.slice(0, 160);
        // Состояние «играет» может прийти раньше названия видео.
        if (player.logged?.title === 'YouTube' && settings.ui.profileMusicHistory) {
          var previous = player.logged;
          player.logged = Object.assign({}, previous, { title: player.title });
          saveMusicListen(player.logged, previous);
        }
        if (ready) showProfileMusicButton(player, !!player.playing);
      }
    }
    if (Number.isFinite(info?.duration) && info.duration > 0) {
      widget.duration = info.duration;
      if (player === profileMusicPreview) {
        setProfileClipDuration(info.duration);
        // Адрес iframe уже сформирован со старым началом. Длительность
        // приходит как до onReady, так и после него.
        if (start !== player.start) {
          start = player.start;
          if (ready) seek(start);
          else seekOnReady = true;
          return;
        }
      }
      if (start >= widget.duration) return failProfileMusic(player, 'clip');
    }
    if (!ready) return;
    var state = msg?.event === 'onStateChange' ? msg.info : info?.playerState;
    if (state === 0) return finish();
    // У целого видео нет player.end. Отрезок тоже может заканчиваться позже самой записи.
    var limit = Math.min(player.end || Infinity, widget.duration || Infinity);
    if (finishState && state === 1 && info?.currentTime >= limit) return;
    // На паузе YouTube передаёт перемотку без нового события запуска.
    if ((state === 2 || (!player.playing && state == null)) && player.started && Number.isFinite(info?.currentTime)) {
      // До подтверждения seekTo игнорируем старую позицию. Дубли конца
      // отсекаем дольше, до подтверждения нового запуска.
      if (finishState === 'rewinding') {
        if (Math.abs(info.currentTime - start) <= 0.1) finishState = 'rewound';
      } else if (info.currentTime >= start && info.currentTime < limit &&
          info.currentTime !== widget.currentTime) {
        widget.currentTime = info.currentTime;
        if (!player.playing && player === profileMusic) refreshProfileMusicBar(player);
      }
    }
    if (state === 2 && player.playing) {
      setCompact(false);
      showProfileMusicButton(player, false);
    }
    if (state === 1 && !player.playing) {
      if (document.hidden || !visible) return pause();
      // После перемотки в самом YouTube первый прогресс уже может быть
      // за границей отрезка. onStateChange(1) начинает новый проход.
      finishState = null;
      // Запуск из интерфейса YouTube обходит play(). Не отменяем выключение звука в самом видео.
      syncYouTubeVolume();
      player.blocked = false;
      player.started = true;
      showProfileMusicButton(player, true);
      if (dock) {
        clearTimeout(compactTimer);
        compactTimer = setTimeout(function () {
          if (active() && player.playing && !document.fullscreenElement) setCompact(true);
        }, 1500);
      }
    }
    if (!player.playing || !Number.isFinite(info?.currentTime)) return;
    if (player.end && info.currentTime >= player.end) return finish();
    finishState = null;
    if (info.currentTime < start - 0.1) seek(start);
    else widget.currentTime = info.currentTime;
  }
  function detach() {
    clearTimeout(compactTimer);
    compactButton = null;
    clearTimeout(timeout);
    clearInterval(handshake);
    observer.disconnect();
    frame?.remove();
    dock?.remove();
    frame = dock = null;
    ready = requested = visible = false;
  }
  function destroy() {
    detach();
    window.removeEventListener('message', receive);
    document.removeEventListener('visibilitychange', visibilityChanged);
    if (player.widget === widget) player.widget = null;
  }
  function mount() {
    ready = visible = false;
    finishState = null;
    requested = true;
    frame = document.createElement('iframe');
    frame.id = player.bar ? 'fp-profile-video' : 'fp-preview-video';
    frame.title = 'Видеоплеер';
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';

    frame.src = origin + '/embed/' + match[1] + '?enablejsapi=1&playsinline=1&controls=1&origin=' +
      encodeURIComponent(location.origin) + '&start=' + Math.floor(widget.currentTime);
    if (player.bar) {
      dock = document.createElement('div');
      dock.className = 'fp-profile-video-dock';
      syncAccent();
      compactButton = document.createElement('button');
      compactButton.type = 'button';
      compactButton.setAttribute('aria-controls', frame.id);
      compactButton.addEventListener('click', function () {
        setCompact(!dock.classList.contains('is-compact'));
      });
      setCompact(false);
      var close = document.createElement('button');
      close.type = 'button';
      close.textContent = '×';
      close.title = 'Закрыть';
      close.setAttribute('aria-label', close.title);
      close.addEventListener('click', closeVideo);
      dock.append(compactButton, close, frame);
      document.body.appendChild(dock);
    } else {
      frame.style.cssText = 'display:block;width:100%;max-width:480px;min-width:200px;' +
        'aspect-ratio:16/9;height:auto;min-height:200px;margin:8px auto;border:0';
      musicPreviewStatus.after(frame);
    }
    observer.observe(frame);
    handshake = setInterval(function () { send({ event: 'listening' }); }, 250);
    timeout = setTimeout(function () {
      if (active() && !ready) failProfileMusic(player, 'youtubeEmbed');
    }, 15000);
  }
  window.addEventListener('message', receive);
  document.addEventListener('visibilitychange', visibilityChanged);
  // Готовим iframe сразу. playVideo отправляем после onReady и проверки видимости,
  // чтобы задать громкость до первого звука и сохранить первый клик для старта.
  mount();
}
