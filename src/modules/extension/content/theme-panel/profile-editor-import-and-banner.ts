// @ts-nocheck
// Редактор профиля: импорт кода, перетаскивание баннера, открытие и закрытие (`openProfileEditorModal`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var peImportBtn = profileEditorModal.querySelector('[data-pe-import-btn]');
var peImportInput = profileEditorModal.querySelector('[data-pe-import-input]');
if (peImportBtn && peImportInput) {
  // Ввод и перетаскивание могут менять поля ещё до первого сохранения черновика.
  profileEditorModal.addEventListener('input', cancelProfileImport, true);
  profileEditorModal.querySelectorAll('[data-pe-banner-crop], [data-pe-av-crop]').forEach(function (crop) {
    crop.addEventListener('pointerdown', cancelProfileImport);
  });
  peImportBtn.addEventListener('click', function () {
    cancelProfileImport();
    cancelProfileCopy();
    var rawImport = peImportInput.value;
    var shortTok = typeof core.parseShortProfileToken === 'function' ? core.parseShortProfileToken(rawImport) : '';
    if (shortTok) {
      // Несколько импортов одного кода могут использовать один и тот же Promise.
      var attempt = {};
      pendingProfileImport = attempt;
      setProfileEditorStatus('Загружаем короткий код профиля...', false);
      requestShortProfileResolve(shortTok).then(function (r) {
        if (pendingProfileImport !== attempt) return;
        pendingProfileImport = null;
        if (!r || !r.ok || !r.payload) {
          setProfileEditorStatus('Не удалось загрузить короткий код (' + shortTok + ').', true);
          return;
        }
        var decodedShort = core.decodeProfileCode(r.payload);
        if (!decodedShort.ok) {
          setProfileEditorStatus(decodedShort.error || 'Повреждённый код профиля.', true);
          return;
        }
        profileDraft = decodedShort.profile;
        syncProfileEditorFieldsFromDraft();
        peImportInput.value = '';
        setProfileEditorStatus('Оформление загружено из короткого кода!', false);
      });
      return;
    }
    var res = core.decodeProfileCode(rawImport);
    if (!res.ok) {
      setProfileEditorStatus(res.error || 'Некорректный код или ссылка.', true);
      return;
    }
    profileDraft = res.profile;
    syncProfileEditorFieldsFromDraft();
    peImportInput.value = '';
    setProfileEditorStatus('Оформление загружено из кода!', false);
  });
}

profileEditorModal.querySelectorAll('[data-pe-copy]').forEach(function (copyBtn) {
  copyBtn.addEventListener('click', function () {
    cancelProfileCopy();
    if (profileEditorModal.hidden) return;
    if (musicUrlInvalid) {
      setProfileEditorStatus('Исправьте ссылку на запись или очистите поле.', true);
      profileEditorModal.querySelector('#fp-pe-music').focus();
      return;
    }
    if (profileDraft.musicUrl && !musicTimeError.hidden) {
      setProfileEditorStatus('Проверьте начало и конец отрезка.', true);
      musicStartField.focus();
      return;
    }
    var mode = copyBtn.getAttribute('data-pe-copy');
    var labelNoun = mode === 'code' ? 'Код' : 'Ссылка';
    var targetField = profileEditorModal.querySelector(mode === 'code' ? '[data-pe-out-code]' : '[data-pe-out-link]');
    var maxBio = core.MAX_PROFILE_BIO_CHARS || 65;
    var origin = getForumOrigin();
    var rawCode = core.encodeProfileCode(profileDraft);
    var rawLink = core.buildProfileShareLink(profileDraft, origin);
    var attempt = pendingProfileCopy = {};
    var syncOwnCache = function () {
      var ownName = getCurrentSessionUsername();
      if (ownName && typeof recordUserProfileCacheHook === 'function') {
        recordUserProfileCacheHook(ownName, profileDraft, true);
      }
    };
    if (rawCode.length <= maxBio && rawLink.length <= maxBio) {
      syncOwnCache();
      copyTextValueToField(mode === 'code' ? rawCode : rawLink, targetField, labelNoun, attempt);
      return;
    }
    var tokReady = getCachedDpasteProfileToken(rawCode);
    if (tokReady) {
      syncOwnCache();
      var valReady = mode === 'code' ? core.buildShortProfileCode(tokReady) : core.buildShortProfileLink(tokReady, origin);
      applyPublishedFieldsToEditor(core.buildShortProfileCode(tokReady), core.buildShortProfileLink(tokReady, origin), maxBio);
      copyTextValueToField(valReady, targetField, labelNoun, attempt);
      return;
    }
    if (shortPublishTimer) {
      clearTimeout(shortPublishTimer);
      shortPublishTimer = null;
    }
    setProfileEditorStatus('Сжимаем код до ≤ ' + maxBio + ' симв...', false);
    requestShortProfilePublish(rawCode).then(function (res) {
      // Два нажатия могут ждать один и тот же код, но копировать разные поля.
      if (pendingProfileCopy !== attempt || profileEditorModal.hidden || latestWantedFpp1 !== rawCode) return;
      if (!res || !res.ok || !res.token) {
        pendingProfileCopy = null;
        setProfileEditorStatus((res && res.error) || 'Не удалось сжать код онлайн.', true);
        return;
      }
      syncOwnCache();
      var sCode = core.buildShortProfileCode(res.token);
      var sLink = core.buildShortProfileLink(res.token, origin);
      applyPublishedFieldsToEditor(sCode, sLink, maxBio);
      copyTextValueToField(mode === 'code' ? sCode : sLink, targetField, labelNoun, attempt);
    });
  });
});

profileEditorModal.querySelectorAll('[data-pe-pos-preset]').forEach(function (posBtn) {
  posBtn.addEventListener('click', function () {
    var mode = posBtn.getAttribute('data-pe-pos-preset');
    var nextY = mode === 'top' ? 0 : (mode === 'bottom' ? 100 : 50);
    syncBannerPositionLive(profileDraft.bannerPosX, nextY, true);
  });
});

var peCropStrip = profileEditorModal.querySelector('[data-pe-banner-crop]');
if (peCropStrip) {
  var dragState = null;
  peCropStrip.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    if (typeof peCropStrip.setPointerCapture === 'function') {
      try { peCropStrip.setPointerCapture(e.pointerId); } catch (_err) { /* ignore */ }
    }
    peCropStrip.classList.add('is-dragging');
    dragState = {
      startX: e.clientX,
      startY: e.clientY,
      initX: Number(profileDraft.bannerPosX) || 50,
      initY: Number(profileDraft.bannerPosY) || 50
    };
  });
  peCropStrip.addEventListener('pointermove', function (e) {
    if (!dragState) return;
    var rect = peCropStrip.getBoundingClientRect();
    var w = Math.max(80, rect.width || 300);
    var h = Math.max(48, rect.height || 80);
    var nx = Math.round(dragState.initX - ((e.clientX - dragState.startX) / w) * 100);
    var ny = Math.round(dragState.initY - ((e.clientY - dragState.startY) / h) * 100);
    syncBannerPositionLive(nx, ny, false);
  });
  var finishBannerDrag = function () {
    if (!dragState) return;
    dragState = null;
    peCropStrip.classList.remove('is-dragging');
    syncBannerPositionLive(profileDraft.bannerPosX, profileDraft.bannerPosY, true);
  };
  peCropStrip.addEventListener('pointerup', finishBannerDrag);
  peCropStrip.addEventListener('pointercancel', finishBannerDrag);
  peCropStrip.addEventListener('wheel', function (e) {
    e.preventDefault();
    var delta = e.deltaY < 0 ? 10 : -10;
    var nextZoom = core.clampNumber((profileDraft.bannerZoom || 100) + delta, 100, 300, 100);
    syncBannerPositionLive(profileDraft.bannerPosX, profileDraft.bannerPosY, true, nextZoom);
  }, { passive: false });
}

function readOwnPublishedProfile() {
  var ctx = getActiveProfilePageContext();
  if (!ctx || !ctx.isOwn || !ctx.isProfilePage || !ctx.card) return null;
  var activeCode = ctx.card.getAttribute('data-fp-profile-code');
  var decoded = activeCode && core.decodeProfileCode(activeCode);
  return decoded && decoded.ok ? decoded : null;
}

var peDraftConflict = profileEditorModal.querySelector('[data-pe-draft-conflict]');
profileEditorModal.querySelector('[data-pe-load-published]').addEventListener('click', function () {
  var published = readOwnPublishedProfile();
  if (!published) {
    setProfileEditorStatus('Откройте редактор на странице своего профиля после загрузки оформления.', true);
    return;
  }
  if (!window.confirm('Заменить черновик оформлением из вашего профиля? Изменения в черновике будут потеряны.')) return;
  profileDraft = published.profile;
  syncProfileEditorFieldsFromDraft();
  peDraftConflict.hidden = true;
  setProfileEditorStatus('Оформление загружено из вашего профиля.', false);
});

function openProfileEditorModal() {
  if (!profileEditorModal.hidden) return;
  applyExtensionThemeAttrs();
  var draft = readProfileDraftLocal();
  var published = readOwnPublishedProfile();
  profileDraft = draft || (published && published.profile) || core.normalizeProfileCustomization(null);
  peDraftConflict.hidden = !draft || !published || published.code === core.encodeProfileCode(draft);
  setProfileEditorStatus('', false);
  syncProfileEditorFieldsFromDraft();
  profileEditorModal.hidden = false;
}

function closeProfileEditorModal() {
  cancelProfileCopy();
  cancelProfileImport();
  cancelProfileMusicInfo();
  stopMusicPreview();
  profileEditorModal.hidden = true;
  setProfileEditorStatus('', false);
  if (typeof closePeAvDecoderHook === 'function') {
    closePeAvDecoderHook();
  }
}

openProfileEditorHook = openProfileEditorModal;
