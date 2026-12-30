// @ts-nocheck
// Локальный мост к SoundCloud Widget API. Внешний код работает только в iframe сервиса.
function mountProfileWidget(player, link) {
  var origin = 'https://w.soundcloud.com';
  var frame = document.createElement('iframe');
  frame.title = 'SoundCloud';
  frame.hidden = true;
  frame.allow = 'autoplay; encrypted-media; fullscreen';
  frame.src = origin + '/player/?url=' + encodeURIComponent(link) +
    '&auto_play=false&single_active=false&show_comments=false';
  var logTag = '[Forum+ SoundCloud]';
  console.debug(logTag, 'iframe.src', frame.src);
  // Вне карточки, иначе при переносе из мини-профиля iframe перезагрузится.
  var ready = false, wanted = false, timer, boundary;
  var pausedByWidget = false, checkingPlay = false;
  var widget = player.widget = {
    duration: 0, currentTime: player.start || 0,
    seek: seek, play: play, pause: pause, destroy: destroy,
    volume: function (level) { send('setVolume', Math.round(level * 100)); }
  };
  function send(method, value) {
    if (ready) frame.contentWindow?.postMessage(JSON.stringify({ method: method, value: value ?? null }), origin);
  }
  function destroy() {
    clearTimeout(timer);
    clearTimeout(boundary);
    window.removeEventListener('message', receive);
    frame.remove();
    player.widget = null;
  }
  function error(response) {
    // Только данные события Widget API. Не записываем подписанные URL и токены.
    var detail = response?.error ?? response;
    var status = response?.status ?? response?.statusCode ?? detail?.status ?? detail?.code;
    var message = typeof detail === 'string' ? detail : detail?.message;
    var safeMessage = typeof message === 'string' ? message.slice(0, 300)
      .replace(/https?:\/\/\S+/gi, '[URL]')
      .replace(/(token|signature|authorization|client_id|secret)[\s:=]+\S+/gi, '[redacted]') : undefined;
    console.debug(logTag, 'widget.error', {
      status: /^\d{3}$/.test(String(status)) ? Number(status) : undefined,
      message: safeMessage, ready: ready
    });
    player.hlsFailure = { label: 'Виджет SoundCloud недоступен', detail: 'SoundCloud Widget' };
    failProfileMusic(player, 'widget');
  }
  function syncWidgetVolume() {
    player.volume = settings.ui.profileMusicVolume;
    widget.volume(profileMusicLevel(player));
  }
  function play() {
    if (!ready) return;
    wanted = true;
    pausedByWidget = checkingPlay = false;
    player.blocked = false;
    player.button.disabled = true;
    syncWidgetVolume();
    send('play');
    clearTimeout(timer);
    timer = setTimeout(function () {
      wanted = false;
      send('pause');
      player.blocked = true;
      showProfileMusicButton(player, false);
    }, 5000);
  }
  function pause() {
    wanted = false;
    checkingPlay = false;
    clearTimeout(timer);
    clearTimeout(boundary);
    send('pause');
    showProfileMusicButton(player, false);
  }
  function scheduleBoundary() {
    clearTimeout(boundary);
    if (!wanted || !player.playing || !player.end || player.end >= widget.duration) return;
    boundary = setTimeout(function () {
      send('getPosition');
    }, Math.max(30, (player.end - widget.currentTime) * 1000));
  }
  function seek(seconds) {
    widget.currentTime = seconds;
    send('seekTo', Math.round(seconds * 1000));
    scheduleBoundary();
  }
  function receive(event) {
    if (event.origin !== origin || event.source !== frame.contentWindow || !isCurrentMusicPlayer(player)) return;
    var msg;
    try { msg = JSON.parse(event.data); } catch (_) { return; }
    var value = msg?.value;
    switch (msg?.method) {
      case 'ready':
        if (ready) return;
        ready = true;
        ['play', 'pause', 'playProgress', 'finish', 'error'].forEach(function (name) {
          send('addEventListener', name);
        });
        send('getDuration');
        break;
      case 'getDuration':
        if (widget.duration || !Number.isFinite(value) || value <= 0) return;
        clearTimeout(timer);
        widget.duration = value / 1000;
        if (player === profileMusicPreview && player.end) {
          setProfileClipDuration(widget.duration);
          widget.currentTime = player.start;
        }
        if (player.start >= widget.duration) return failProfileMusic(player, 'clip');
        if (player.start) seek(player.start);
        if (player === profileMusic && navigator.userActivation?.hasBeenActive === false) {
          player.blocked = true;
          showProfileMusicButton(player, false);
        } else play();
        break;
      case 'play':
        if (!wanted) return send('pause');
        pausedByWidget = false;
        if (!player.playing) {
          // При запрете автозапуска даже play может прийти перед парой
          // pause и последним playProgress на прежней позиции.
          syncWidgetVolume();
          checkingPlay = true;
          send('isPaused');
        }
        break;
      case 'isPaused':
      case 'playProgress':
      case 'getPosition':
        if (!wanted || pausedByWidget) return;
        var ms = msg.method === 'getPosition' ? value : value?.currentPosition;
        if (msg.method === 'isPaused') {
          if (!checkingPlay) return;
          checkingPlay = false;
          if (value !== false) return;
        }
        if (!player.playing) {
          if (msg.method !== 'isPaused' &&
              (msg.method !== 'playProgress' || !Number.isFinite(ms) || ms <= Math.round(widget.currentTime * 1000))) return;
          checkingPlay = false;
          clearTimeout(timer);
          // Пока виджет запускался, пользователь мог включить или остановить предпрослушивание.
          syncWidgetVolume();
          player.started = true;
          showProfileMusicButton(player, true);
        }
        if (Number.isFinite(ms)) widget.currentTime = ms / 1000;
        if (player.end && widget.currentTime >= player.end) finishProfileMusic(player);
        else if (player.start && widget.currentTime < player.start - 0.1) seek(player.start);
        else scheduleBoundary();
        break;
      case 'pause':
        if (wanted && !pausedByWidget) {
          pausedByWidget = true;
          checkingPlay = false;
          clearTimeout(timer);
          clearTimeout(boundary);
          showProfileMusicButton(player, false);
        }
        break;
      case 'finish':
        if (wanted) finishProfileMusic(player);
        break;
      case 'error':
        error(value ?? msg.error);
    }
  }
  window.addEventListener('message', receive);
  timer = setTimeout(function () { error('Widget timeout'); }, 12000);
  document.body.appendChild(frame);
}
