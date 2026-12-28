// @ts-nocheck
// Поля времени и маркеры используют одни и те же целые секунды.
var clipIn = profileEditorModal.querySelector('#fp-clip-in');
var clipOut = profileEditorModal.querySelector('#fp-clip-out');
var clipRail = profileEditorModal.querySelector('.fp-clip-rail');
var clipListen = profileEditorModal.querySelector('.fp-clip-play');
var albumStartSelect = profileEditorModal.querySelector('#fp-pe-first');
var albumStartBox = profileEditorModal.querySelector('#fp-pe-album');
var clipInfo = profileEditorModal.querySelector('#fp-pe-music-info');
var clipDuration = 0, clipSamples = [], clipTimerId, clipRequest = 0;

function drawProfileClip() {
  if (!clipRail || musicModeField.value !== 'clip') return;
  var start = musicTimeSeconds(musicStartField.value);
  var end = musicTimeSeconds(musicEndField.value);
  var max = clipDuration || Math.max(240, end || 0, start || 0);
  start = Math.min(max - 1, start || 0);
  end = Math.max(start + 1, Math.min(max, end || 30));
  clipIn.max = clipOut.max = String(max);
  clipIn.value = String(start);
  clipOut.value = String(end);
  clipIn.setAttribute('aria-valuetext', musicTimeText(start));
  clipOut.setAttribute('aria-valuetext', musicTimeText(end));
  clipRail.style.setProperty('--from', (start * 100 / max) + '%');
  clipRail.style.setProperty('--to', (end * 100 / max) + '%');
  var canvas = clipRail.querySelector('canvas');
  var ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  var count = 140;
  for (var i = 0; i < count; i++) {
    var peak = 0;
    for (var j = Math.floor(i * clipSamples.length / count); j < (i + 1) * clipSamples.length / count; j++) {
      peak = Math.max(peak, clipSamples[j]);
    }
    // Без данных SoundCloud показываем равномерную шкалу делений.
    var height = clipSamples.length ? 6 + 94 * peak : (i % 5 ? 26 : 52);
    var sec = (i + 0.5) * max / count;
    ctx.fillStyle = sec >= start && sec <= end ? '#f5efff' : '#887e94';
    ctx.fillRect(i * 6 + 1, (112 - height) / 2, 3, height);
  }
}

function setProfileClipDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 1) return;
  var next = Math.min(86400, Math.floor(seconds));
  if (next === clipDuration) return;
  clipDuration = next;
  if (musicTimeSeconds(musicEndField.value) > next) {
    musicEndField.value = musicTimeText(next);
    if (musicTimeSeconds(musicStartField.value) >= next) musicStartField.value = '0:00';
    if (musicModeField.value === 'clip') {
      profileDraft.musicStart = musicTimeSeconds(musicStartField.value);
      profileDraft.musicEnd = next;
      renderProfilePreviewAndCode();
    }
  }
  drawProfileClip();
}

function moveProfileClip(handle, seconds) {
  var max = +clipOut.max;
  var start = +clipIn.value, end = +clipOut.value;
  if (handle === clipIn) start = Math.max(0, Math.min(seconds, end - 1));
  else end = Math.min(max, Math.max(seconds, start + 1));
  musicStartField.value = musicTimeText(start);
  musicEndField.value = musicTimeText(end);
  changeProfileClip();
}

[clipIn, clipOut].forEach(function (handle) {
  handle.addEventListener('input', function () { moveProfileClip(handle, +handle.value); });
});
var draggedClipHandle;
function moveOnRail(event) {
  var rect = clipRail.getBoundingClientRect();
  var seconds = Math.round((event.clientX - rect.left) / rect.width * +clipOut.max);
  if (!draggedClipHandle) {
    draggedClipHandle = seconds < (+clipIn.value + +clipOut.value) / 2 ? clipIn : clipOut;
    draggedClipHandle.focus({ preventScroll: true });
  }
  moveProfileClip(draggedClipHandle, seconds);
}
clipRail.addEventListener('pointerdown', function (event) {
  if (!event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  clipRail.setPointerCapture(event.pointerId);
  moveOnRail(event);
});
clipRail.addEventListener('pointermove', function (event) {
  if (clipRail.hasPointerCapture(event.pointerId)) moveOnRail(event);
});
clipRail.addEventListener('lostpointercapture', function () { draggedClipHandle = null; });
clipListen.addEventListener('click', function () { musicPreviewButton.click(); });
function syncClipListen() {
  clipListen.disabled = musicPreviewButton.disabled;
  var playing = !!profileMusicPreview?.playing;
  clipListen.textContent = playing ? 'Ⅱ' : '▶';
  clipListen.setAttribute('aria-label', playing ? 'Пауза' : 'Прослушать отрезок');
}
new MutationObserver(syncClipListen).observe(musicPreviewButton, {
  childList: true, attributes: true, attributeFilter: ['disabled']
});

function cancelProfileMusicInfo() {
  clearTimeout(clipTimerId);
  clipRequest++;
}

function setAlbumMode(enabled) {
  musicModeField.disabled = enabled;
  if (enabled && musicModeField.value === 'clip') {
    musicModeField.value = 'full';
    changeProfileClip();
  }
}

function loadProfileMusicInfo(url) {
  cancelProfileMusicInfo();
  var request = clipRequest;
  clipDuration = 0;
  clipSamples = [];
  albumStartBox.hidden = true;
  clipInfo.textContent = '';
  setAlbumMode(url.includes('/sets/'));
  drawProfileClip();
  if (!url || url.startsWith('https://youtu.be/')) return;
  clipTimerId = setTimeout(async function () {
    clipInfo.textContent = 'Загрузка данных SoundCloud…';
    try {
      var info = await chrome.runtime.sendMessage({ type: 'FP_PROFILE_MUSIC_INFO', url: url });
      if (request !== clipRequest) return;
      if (!info || info.error) throw new Error('metadata');
      clipInfo.textContent = '';
      if (!info.playlist) {
        clipSamples = info.samples || [];
        setProfileClipDuration(info.duration);
        drawProfileClip();
        return;
      }
      setAlbumMode(true);
      albumStartSelect.replaceChildren(new Option('Первый доступный трек', '0'));
      info.tracks.forEach(function (track, index) {
        var option = new Option((index + 1) + '. ' + track.title, String(track.id));
        option.disabled = !track.url || !track.id;
        option.selected = !option.disabled && track.id === profileDraft.musicTrackId;
        albumStartSelect.add(option);
      });
      albumStartBox.hidden = false;
      if (profileDraft.musicTrackId && !+albumStartSelect.value) {
        clipInfo.textContent = 'Выбранная запись недоступна. Альбом начнётся с первого доступного трека.';
      }
    } catch (_) {
      if (request === clipRequest) clipInfo.textContent = 'Не удалось получить данные SoundCloud. Проверьте ссылку.';
    }
  }, 400);
}

albumStartSelect.addEventListener('change', function () {
  stopMusicPreview();
  profileDraft.musicTrackId = +albumStartSelect.value;
  clipInfo.textContent = '';
  renderProfilePreviewAndCode();
});
