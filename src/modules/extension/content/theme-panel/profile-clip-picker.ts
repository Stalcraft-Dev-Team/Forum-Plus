// @ts-nocheck
// Поля времени и маркеры используют одни и те же целые секунды.
var clipIn = profileEditorModal.querySelector('#fp-clip-in');
var clipOut = profileEditorModal.querySelector('#fp-clip-out');
var clipRail = profileEditorModal.querySelector('.fp-clip-rail');
var clipListen = profileEditorModal.querySelector('.fp-clip-play');
var albumStartSelect = profileEditorModal.querySelector('#fp-pe-first');
var albumStartBox = profileEditorModal.querySelector('#fp-pe-album');
var clipInfo = profileEditorModal.querySelector('#fp-pe-music-info');
var musicDetailsButton = profileEditorModal.querySelector('[data-pe-load-music]');
var clipDuration = 0, clipSamples = [], clipRequest = 0;
var lastMusicEditorEnabled;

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
  }
  if (musicModeField.value !== 'clip') return;
  var oldStart = profileDraft.musicStart, oldEnd = profileDraft.musicEnd;
  syncProfileClipFields();
  var preview = profileMusicPreview;
  if (!preview) syncMusicPreviewButton();
  else if (profileDraft.musicEnd) {
    // Метаданные могут прийти во время запуска. У следующей песни или
    // замены недоступного трека end = 0, ей границы первой песни не нужны.
    if (preview.album) {
      preview.configStart = profileDraft.musicStart;
      preview.configEnd = profileDraft.musicEnd;
    }
    if (preview.end) {
      preview.start = profileDraft.musicStart;
      preview.end = profileDraft.musicEnd;
    }
  }
  if (oldStart !== profileDraft.musicStart || oldEnd !== profileDraft.musicEnd) renderProfilePreviewAndCode();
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
clipListen.addEventListener('click', toggleProfileMusicPreview);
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
  clipRequest++;
  clipWaveRequest++;
}

var editorAlbum = null;
var clipWaveRequest = 0;

function showAlbumTrackPicker(info) {
  if (!info?.playlist || info === editorAlbum || profileEditorModal.hidden || !canLoadProfileMusic()) return;
  editorAlbum = info;
  albumStartBox.hidden = false;
  albumStartSelect.replaceChildren();
  var first = info.tracks.find(function (track) { return !!track.url; });
  var initial = new Option(first ? 'Первый доступный · ' + first.title : 'Нет доступных треков', '0');
  albumStartSelect.add(initial);
  var chosen = null, listed = false;
  info.tracks.forEach(function (track, index) {
    var option = new Option((index + 1) + '. ' + track.title, String(track.id));
    option.disabled = !track.url || !track.id;
    if (track.id && track.id === profileDraft.musicTrackId) {
      listed = true;
      option.selected = true;
      if (!option.disabled) chosen = track;
    }
    albumStartSelect.add(option);
  });
  albumStartSelect.disabled = !first;
  if (profileDraft.musicTrackId && !listed) {
    var missing = new Option('Выбранная запись недоступна', String(profileDraft.musicTrackId));
    missing.disabled = missing.selected = true;
    albumStartSelect.add(missing);
  }
  clipInfo.textContent = profileDraft.musicTrackId && !chosen
    ? 'Выбранная запись недоступна. Её отрезок сохранён.' + (first ? ' Альбом начнётся с первого доступного трека.' : '') : '';
  // Плеер может пропустить недоступную песню, но отрезок принадлежит её ID.
  loadAlbumClipInfo(profileDraft.musicTrackId ? chosen : first);
}

function loadAlbumClipInfo(track) {
  var request = ++clipWaveRequest;
  clipDuration = 0;
  clipSamples = [];
  if (track) setProfileClipDuration(track.duration);
  drawProfileClip();
  if (!track?.url || profileEditorModal.hidden || !canLoadProfileMusic()) return;
  chrome.runtime.sendMessage({ type: 'FP_PROFILE_MUSIC_INFO', url: track.url }).then(function (info) {
    if (request !== clipWaveRequest || !info?.duration || profileEditorModal.hidden || !canLoadProfileMusic()) return;
    clipSamples = info.samples || [];
    setProfileClipDuration(info.duration);
    drawProfileClip();
  }).catch(function () { /* Оставляем шкалу по длительности из альбома. */ });
}

// Ввод, восстановление и импорт кода меняют только форму. Ссылку отправляем по кнопке.
function resetProfileMusicInfo(url) {
  cancelProfileMusicInfo();
  clipDuration = 0;
  clipSamples = [];
  editorAlbum = null;
  albumStartBox.hidden = true;
  albumStartSelect.disabled = true;
  albumStartSelect.replaceChildren();
  clipInfo.textContent = '';
  var enabled = canLoadProfileMusic();
  lastMusicEditorEnabled = enabled;
  var soundCloud = url && !url.startsWith('https://youtu.be/');
  musicDetailsButton.hidden = !soundCloud;
  musicDetailsButton.disabled = !enabled || !soundCloud;
  profileEditorModal.querySelector('#fp-pe-music-hint').textContent = !enabled
    ? 'Для загрузки и предпрослушивания включите «Музыка в профилях» на вкладке «Профили».'
    : soundCloud
    ? '«Загрузить данные» отправит ссылку в SoundCloud для получения шкалы и списка треков без запуска музыки.'
    : 'Ввод ссылки ничего не отправляет. Для проверки нажмите «Предпрослушать».';
  drawProfileClip();
}

function syncMusicEditorAccess() {
  if (!musicDetailsButton || profileEditorModal.hidden || lastMusicEditorEnabled === canLoadProfileMusic()) return;
  resetProfileMusicInfo(musicUrlInvalid ? '' : core.normalizeProfileMusicUrl(profileDraft.musicUrl));
  stopMusicPreview();
}

musicDetailsButton.addEventListener('click', async function (event) {
  if (!event.isTrusted || musicUrlInvalid || musicDetailsButton.disabled || profileEditorModal.hidden || !canLoadProfileMusic()) return;
  var url = core.normalizeProfileMusicUrl(profileDraft.musicUrl);
  if (!url || url.startsWith('https://youtu.be/')) return;
  var request = ++clipRequest;
  var isSet = url.includes('/sets/');
  musicDetailsButton.disabled = true;
  clipInfo.textContent = 'Загрузка данных SoundCloud…';
  try {
    var info = await chrome.runtime.sendMessage({ type: 'FP_PROFILE_MUSIC_INFO', url: url });
    if (request !== clipRequest || profileEditorModal.hidden || !canLoadProfileMusic()) return;
    if (info?.error === 'permission') {
      clipInfo.textContent = 'Откройте «Профили» → «Доступ к SoundCloud», затем повторите загрузку.';
      return;
    }
    if (info?.error === 'rateLimit') {
      clipInfo.textContent = 'SoundCloud временно ограничил запросы. Повторите после ' +
        new Date(info.retryAt).toLocaleTimeString() + '.';
      return;
    }
    if (!info || info.error || (isSet && !info.playlist)) throw new Error('metadata');
    if (info.playlist) return showAlbumTrackPicker(info);
    clipSamples = info.samples || [];
    setProfileClipDuration(info.duration);
    drawProfileClip();
    clipInfo.textContent = 'Данные трека загружены.';
  } catch (_) {
    if (request === clipRequest) clipInfo.textContent = 'Не удалось получить данные SoundCloud. Повторите загрузку.';
  } finally {
    if (request === clipRequest) musicDetailsButton.disabled = !canLoadProfileMusic();
  }
});

albumStartSelect.addEventListener('change', function (event) {
  if (!event.isTrusted || !editorAlbum || profileEditorModal.hidden || !canLoadProfileMusic()) return;
  profileDraft.musicTrackId = +albumStartSelect.value;
  var track = editorAlbum.tracks.find(function (item) {
    return item.url && (!profileDraft.musicTrackId || item.id === profileDraft.musicTrackId);
  });
  clipInfo.textContent = '';
  musicStartField.value = '0:00';
  musicEndField.value = musicTimeText(Math.min(30, track?.duration || 30));
  loadAlbumClipInfo(track);
  changeProfileClip();
});
