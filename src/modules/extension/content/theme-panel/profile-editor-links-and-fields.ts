// @ts-nocheck
// Редактор профиля: поля и кнопки ссылок (`renderProfileLinksInputs`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function renderProfileLinksInputs() {
  var listEl = profileEditorModal.querySelector('[data-pe-links-list]');
  if (!listEl) return;
  listEl.innerHTML = '';
  var links = Array.isArray(profileDraft.links) ? profileDraft.links : [];
  if (!links.length) {
    var emptyHint = document.createElement('div');
    emptyHint.className = 'fp-pe-hint';
    emptyHint.textContent = 'Пока нет кнопок. Нажмите «+ Ссылка» для URL или «+ Текст» для копируемой кнопки (напр. discord | nick).';
    listEl.appendChild(emptyHint);
    return;
  }
  links.forEach(function (lnk, idx) {
    var isText = Boolean(lnk && lnk.kind === 'text');
    var row = document.createElement('div');
    row.className = 'fp-pe-link-item';

    var kindBtn = document.createElement('button');
    kindBtn.type = 'button';
    kindBtn.className = 'fp-pe-link-kind';
    kindBtn.textContent = isText ? '📋' : '🔗';
    kindBtn.title = isText ? 'Копируемый текст (нажмите для смены на URL)' : 'Ссылка URL (нажмите для смены на текст)';

    var lblInput = document.createElement('input');
    lblInput.type = 'text';
    lblInput.maxLength = 28;
    lblInput.className = 'fp-pe-input';
    lblInput.placeholder = isText ? 'Метка (discord)' : 'Название';
    lblInput.value = lnk.label || '';

    var valInput = document.createElement('input');
    valInput.type = isText ? 'text' : 'url';
    if (isText) valInput.maxLength = 80;
    valInput.className = 'fp-pe-input';
    valInput.placeholder = isText ? 'Текст (напр. nick)' : 'https://...';
    valInput.value = isText ? (lnk.text || '') : (lnk.url || '');

    var delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'fp-pe-del';
    delBtn.title = 'Удалить';
    delBtn.textContent = '✕';

    kindBtn.addEventListener('click', function () {
      var cur = profileDraft.links[idx];
      if (!cur) return;
      if (cur.kind === 'text') {
        profileDraft.links[idx] = { label: cur.label || '', url: /^https?:\/\//i.test(cur.text || '') ? cur.text : '' };
      } else {
        profileDraft.links[idx] = { kind: 'text', label: cur.label || '', text: cur.url || '' };
      }
      renderProfileLinksInputs();
      renderProfilePreviewAndCode();
    });
    lblInput.addEventListener('input', function () {
      if (!profileDraft.links[idx]) return;
      profileDraft.links[idx].label = lblInput.value.slice(0, 28);
      renderProfilePreviewAndCode();
    });
    valInput.addEventListener('input', function () {
      if (!profileDraft.links[idx]) return;
      if (isText) {
        profileDraft.links[idx].text = valInput.value.slice(0, 80);
      } else {
        profileDraft.links[idx].url = valInput.value.trim();
      }
      renderProfilePreviewAndCode();
    });
    delBtn.addEventListener('click', function () {
      profileDraft.links.splice(idx, 1);
      renderProfileLinksInputs();
      renderProfilePreviewAndCode();
    });

    row.append(kindBtn, lblInput, valInput, delBtn);
    listEl.appendChild(row);
  });
}

var musicModeField = profileEditorModal.querySelector('#fp-pe-music-mode');
var musicStartField = profileEditorModal.querySelector('#fp-pe-start');
var musicEndField = profileEditorModal.querySelector('#fp-pe-end');
var musicTimeError = profileEditorModal.querySelector('#fp-pe-time-error');
var musicUrlInvalid = false;
var previousMusicSelection = null;

var musicPreviewButton = profileEditorModal.querySelector('[data-pe-listen]');
var musicStopButton = profileEditorModal.querySelector('[data-pe-stop]');
var musicPreviewStatus = profileEditorModal.querySelector('[data-pe-track-status]');

function canLoadProfileMusic() {
  return isForumPlusActive() && settings.ui.profileMusicEnabled === true && !pendingProfileMusicEnable;
}

function stopMusicPreview() {
  var preview = profileMusicPreview;
  if (preview && profileMusic && !canLoadProfileMusic()) stopProfileMusic();
  profileMusicPreview = null;
  if (preview) {
    releaseProfileAudio(preview);
    if (profileMusic?.playing || profileMusic?.widget) {
      profileMusic.volume = settings.ui.profileMusicVolume;
      setProfileMusicGain(profileMusic, profileMusicLevel(profileMusic), 0.25);
    }
  }
  musicPreviewButton.textContent = '▶ Предпрослушать';
  syncMusicPreviewButton();
  musicStopButton.disabled = true;
  musicPreviewStatus.textContent = '';
}

function syncMusicPreviewButton() {
  musicPreviewButton.disabled = musicUrlInvalid || !canLoadProfileMusic() || !core.normalizeProfileMusicUrl(profileDraft.musicUrl) ||
    !musicTimeError.hidden;
}

musicStopButton.addEventListener('click', stopMusicPreview);
musicPreviewButton.addEventListener('click', toggleProfileMusicPreview);
function toggleProfileMusicPreview(event) {
  if (!event.isTrusted || musicPreviewButton.disabled || profileEditorModal.hidden || !canLoadProfileMusic()) return;
  if (profileMusicPreview) return toggleProfileAudio(profileMusicPreview);
  var draft = core.normalizeProfileCustomization(profileDraft);
  if (!draft.musicUrl) return;
  var preview = profileMusicPreview = {
    button: musicPreviewButton, url: draft.musicUrl, trackId: draft.musicTrackId, start: draft.musicStart,
    end: draft.musicEnd, path: location.pathname, attempt: 0
  };
  if (profileMusic?.playing || profileMusic?.widget) setProfileMusicGain(profileMusic, 0, 0.08);
  musicPreviewButton.disabled = true;
  musicStopButton.disabled = false;
  musicPreviewStatus.textContent = 'Загрузка трека…';
  try {
    // Активируем контекст в обработчике клика до асинхронного запроса потока.
    if (!draft.musicUrl.startsWith('https://youtu.be/')) {
      preview.context = new AudioContext();
      preview.context.resume().catch(function () {});
    }
    loadProfileMusic(preview);
  } catch (_) { failProfileMusic(preview); }
}

function musicTimeText(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function musicTimeSeconds(value) {
  var match = value.trim().match(/^(\d{1,4}):([0-5]\d)$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
}

function syncProfileClipFields() {
  var clip = musicModeField.value === 'clip';
  var start = musicTimeSeconds(musicStartField.value);
  var end = musicTimeSeconds(musicEndField.value);
  var valid = start >= 0 && end > start && end <= (clipDuration || 86400);
  profileEditorModal.querySelector('#fp-pe-clip').hidden = !clip;
  musicTimeError.hidden = !clip || valid;
  // Пока ввод не закончен, в черновике остаётся последний допустимый отрезок.
  if (clip && valid) {
    profileDraft.musicStart = start;
    profileDraft.musicEnd = end;
  } else if (!clip || (clipDuration && profileDraft.musicEnd > clipDuration)) {
    profileDraft.musicStart = profileDraft.musicEnd = 0;
  }
  drawProfileClip();
}

function readProfileClip() {
  syncProfileClipFields();
  stopMusicPreview();
}

function changeProfileClip() {
  readProfileClip();
  renderProfilePreviewAndCode();
}

musicModeField.addEventListener('change', changeProfileClip);
musicStartField.addEventListener('input', changeProfileClip);
musicEndField.addEventListener('input', changeProfileClip);

function validateProfileMusicField(input) {
  var normalized = core.normalizeProfileMusicUrl(input.value);
  musicUrlInvalid = Boolean(input.value.trim() && !normalized);
  resetProfileMusicInfo(normalized);
  var error = profileEditorModal.querySelector('#fp-pe-music-error');
  error.hidden = !musicUrlInvalid;
  input.setCustomValidity(musicUrlInvalid ? error.textContent : '');
  input.setAttribute('aria-invalid', String(musicUrlInvalid));
  return normalized;
}

function syncProfileClipInputs() {
  musicModeField.value = profileDraft.musicEnd ? 'clip' : 'full';
  musicStartField.value = musicTimeText(profileDraft.musicStart);
  musicEndField.value = musicTimeText(profileDraft.musicEnd || 30);
}

function syncProfileEditorFieldsFromDraft() {
  profileDraft = core.normalizeProfileCustomization(profileDraft);
  previousMusicSelection = null;
  musicUrlInvalid = false;
  clipDuration = 0;
  syncProfileClipInputs();
  readProfileClip();
  profileEditorModal.querySelectorAll('[data-pe-field]').forEach(function (input) {
    var key = input.getAttribute('data-pe-field');
    if (!key || !Object.prototype.hasOwnProperty.call(profileDraft, key)) return;
    input.value = String(profileDraft[key] == null ? '' : profileDraft[key]);
    if (key === 'musicUrl') validateProfileMusicField(input);
  });
  profileEditorModal.querySelectorAll('[data-pe-color]').forEach(function (cInput) {
    var key = cInput.getAttribute('data-pe-color');
    if (!key || !Object.prototype.hasOwnProperty.call(profileDraft, key)) return;
    cInput.value = String(profileDraft[key] || '#38bdf8');
  });
  [
    ['bannerPosX', '%'], ['bannerPosY', '%'], ['bannerZoom', '%'],
    ['avatarPosX', '%'], ['avatarPosY', '%'], ['avatarZoom', '%'],
    ['cardOpacity', '%'], ['cardBlur', 'px'], ['radius', 'px']
  ].forEach(function (pair) {
    var badgeEl = profileEditorModal.querySelector('[data-pe-val="' + pair[0] + '"]');
    if (badgeEl) badgeEl.textContent = profileDraft[pair[0]] + pair[1];
  });

  renderProfileLinksInputs();
  renderProfilePreviewAndCode();
}

profileEditorModal.querySelectorAll('[data-pe-field]').forEach(function (input) {
  var key = input.getAttribute('data-pe-field');
  var evtName = input.tagName === 'SELECT' ? 'change' : 'input';
  input.addEventListener(evtName, function () {
    if (!key) return;
    if (input.type === 'range') {
      if (key === 'bannerPosX' || key === 'bannerPosY' || key === 'bannerZoom') {
        var nextBx = key === 'bannerPosX' ? Number(input.value) : profileDraft.bannerPosX;
        var nextBy = key === 'bannerPosY' ? Number(input.value) : profileDraft.bannerPosY;
        var nextBz = key === 'bannerZoom' ? Number(input.value) : profileDraft.bannerZoom;
        syncBannerPositionLive(nextBx, nextBy, true, nextBz);
        return;
      }
      if (key === 'avatarPosX' || key === 'avatarPosY' || key === 'avatarZoom') {
        var nextAx = key === 'avatarPosX' ? Number(input.value) : profileDraft.avatarPosX;
        var nextAy = key === 'avatarPosY' ? Number(input.value) : profileDraft.avatarPosY;
        var nextAz = key === 'avatarZoom' ? Number(input.value) : profileDraft.avatarZoom;
        if (typeof syncAvatarCropLiveHook === 'function') {
          syncAvatarCropLiveHook(nextAx, nextAy, nextAz, true, false);
        }
        return;
      }
      profileDraft[key] = Number(input.value);
      var badge = profileEditorModal.querySelector('[data-pe-val="' + key + '"]');
      if (badge) {
        badge.textContent = key === 'cardOpacity' ? (input.value + '%') : (input.value + 'px');
      }
    } else if (key === 'accentColor' || key === 'surfaceColor' || key === 'textColor') {
      var normalizedHex = core.normalizeHexColor(input.value, '');
      if (normalizedHex) {
        profileDraft[key] = normalizedHex;
        var picker = profileEditorModal.querySelector('[data-pe-color="' + key + '"]');
        if (picker) picker.value = normalizedHex;
      } else {
        return;
      }
    } else if (key === 'musicUrl') {
      var url = validateProfileMusicField(input);
      // Незаконченный ввод не удаляет последний корректный источник.
      // Даже промежуточный адрес SoundCloud может быть формально допустимым.
      if (!musicUrlInvalid) {
        if (profileDraft.musicUrl && profileDraft.musicUrl !== url) {
          var restore = previousMusicSelection?.url === url ? previousMusicSelection : null;
          // После возврата выбор снова хранится в самом черновике.
          // Старый снимок не должен отменять последующее «Целиком».
          if (!url || restore) previousMusicSelection = null;
          if (url && (profileDraft.musicTrackId || profileDraft.musicEnd)) {
            previousMusicSelection = {
              url: profileDraft.musicUrl, track: profileDraft.musicTrackId,
              start: profileDraft.musicStart, end: profileDraft.musicEnd
            };
          }
          profileDraft.musicTrackId = restore?.track || 0;
          profileDraft.musicStart = restore?.start || 0;
          profileDraft.musicEnd = restore?.end || 0;
          syncProfileClipInputs();
        }
        profileDraft.musicUrl = url;
      }
      readProfileClip();
    } else {
      profileDraft[key] = input.value;
      if (key === 'avatarUrl') {
        profileDraft.avatarFreezeFrame = -1;
      }
    }
    renderProfilePreviewAndCode();
  });
});

profileEditorModal.querySelectorAll('[data-pe-color]').forEach(function (cInput) {
  var key = cInput.getAttribute('data-pe-color');
  cInput.addEventListener('input', function () {
    if (!key) return;
    profileDraft[key] = cInput.value;
    var textField = profileEditorModal.querySelector('[data-pe-field="' + key + '"]');
    if (textField) textField.value = cInput.value;
    renderProfilePreviewAndCode();
  });
});

profileEditorModal.querySelectorAll('[data-pe-preset]').forEach(function (pBtn) {
  pBtn.addEventListener('click', function () {
    var pid = pBtn.getAttribute('data-pe-preset');
    if (!pid || !profilePresets[pid]) return;
    profileDraft = core.normalizeProfileCustomization(Object.assign({}, profileDraft, profilePresets[pid]));
    syncProfileEditorFieldsFromDraft();
    setProfileEditorStatus('Шаблон применён в предпросмотре.', false);
  });
});

profileEditorModal.querySelector('[data-pe-go-to-publish]')?.addEventListener('click', function () {
  profileEditorModal.querySelector('[data-pe-copy="link"]')?.focus();
});

profileEditorModal.querySelectorAll('[data-pe-add-link]').forEach(function (addBtn) {
  addBtn.addEventListener('click', function () {
    if (!Array.isArray(profileDraft.links)) profileDraft.links = [];
    if (profileDraft.links.length >= 4) {
      setProfileEditorStatus('Можно добавить максимум 4 кнопки.', true);
      return;
    }
    var kind = addBtn.getAttribute('data-pe-add-link') === 'text' ? 'text' : 'url';
    cancelProfileImport();
    profileDraft.links.push(kind === 'text' ? { kind: 'text', label: '', text: '' } : { label: '', url: '' });
    renderProfileLinksInputs();
  });
});
