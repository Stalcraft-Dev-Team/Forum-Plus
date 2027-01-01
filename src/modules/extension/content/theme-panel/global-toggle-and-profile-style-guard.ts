// @ts-nocheck
// Глобальный выключатель Forum+ и защита стилей карточки профиля (`setGlobalEnabled`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function syncGlobalToggleUi() {
  var isOn = Boolean(globalEnabled);
  var toggleInput = panel.querySelector('[data-global-toggle]');
  if (toggleInput) {
    toggleInput.checked = isOn || Boolean(pendingGlobalEnable);
  }
  var toggleLbl = panel.querySelector('[data-global-lbl]');
  if (toggleLbl) {
    toggleLbl.textContent = isOn ? 'Вкл' : 'Выкл';
  }
  var sub = panel.querySelector('.qr-theme-sub');
  if (sub) {
    sub.textContent = isOn ? 'Живой предпросмотр изменений' : 'Расширение отключено на странице';
    sub.title = sub.textContent;
  }
  panel.classList.toggle('fp-is-disabled', !isOn);
  launch.classList.toggle('is-global-off', !isOn);
}

function setGlobalEnabled(nextEnabled, shouldPersist, announce) {
  // Запрос трека проверяется ещё и фоном. До подтверждения записи он
  // видит прежнее «выключено». Отключение, в том числе из другой вкладки,
  // действует сразу и отменяет ожидающий запуск.
  pendingGlobalEnable = null;
  if (nextEnabled && !globalEnabled && shouldPersist !== false) return enableAfterGlobalSave(announce);
  // Отзыв из другой вкладки может ещё не дойти до нас при снятии паузы.
  if (nextEnabled && !globalEnabled && settings.ui.sevenTvEnabled) {
    settings.ui.sevenTvEnabled = false;
    checkSevenTvBeforeStart(++sevenTvConsentRevision);
  }
  globalEnabled = Boolean(nextEnabled);
  if (typeof syncMusicEditorAccess === 'function') syncMusicEditorAccess();
  if (!globalEnabled) {
    if (galleryModal && !galleryModal.hidden) closeThreadGalleryModal();
    if (mediaLightbox && !mediaLightbox.hidden) closeMediaLightbox();
    clearHoveredPostHighlight();
    if (typeof clearHoveredGifAvatarFreezeHook === 'function') clearHoveredGifAvatarFreezeHook();
    var hoverCardEl = document.getElementById('forumplus-hover-card');
    if (hoverCardEl) hoverCardEl.hidden = true;
  }
  syncForumThemeRoot();
  syncLauncherAndPanelLayout();
  applyPostEnhancements(true);
  if (typeof syncProfileEnhancementsHook === 'function') {
    syncProfileEnhancementsHook(true);
  }
  if (typeof syncThreadAvatarsHook === 'function') {
    syncThreadAvatarsHook();
  }
  if (shouldPersist !== false) {
    safeStorageSet({ [GLOBAL_ENABLED_KEY]: globalEnabled }, 'local');
  }
  if (announce) {
    setStatus(globalEnabled ? 'Forum+ включён' : 'Forum+ выключен — оформление снято');
  }
}

var pendingGlobalEnable = null;
async function enableAfterGlobalSave(announce) {
  var saving = safeStorageSet({ [GLOBAL_ENABLED_KEY]: true }, 'local');
  pendingGlobalEnable = saving;
  var saved = await saving;
  if (pendingGlobalEnable !== saving) return;
  pendingGlobalEnable = null;
  if (saved) return setGlobalEnabled(true, false, announce);
  syncGlobalToggleUi();
  if (announce) setStatus('Не удалось включить Forum+. Попробуйте ещё раз.');
}

syncGlobalToggleUiHook = syncGlobalToggleUi;
var globalToggleInputEl = panel.querySelector('[data-global-toggle]');
if (globalToggleInputEl) {
  globalToggleInputEl.addEventListener('change', function () {
    setGlobalEnabled(globalToggleInputEl.checked, true, true);
  });
}

function normalizeCssPosPair(raw) {
  var s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  var parts = s.split(' ');
  return parts.length === 1 ? (parts[0] + ' 50%') : (parts[0] + ' ' + parts[1]);
}

function getExpectedProfileStyleMap(prof) {
  var accentTuple = core.hexToRgbTuple(prof.accentColor);
  var surfaceTuple = core.hexToRgbTuple(prof.surfaceColor);
  var alpha = (core.clampNumber(prof.cardOpacity, 35, 100, 88) / 100).toFixed(2);
  var bx = core.clampNumber(prof.bannerPosX, 0, 100, 50);
  var by = core.clampNumber(prof.bannerPosY, 0, 100, 50);
  var bz = (core.clampNumber(prof.bannerZoom == null ? 100 : prof.bannerZoom, 100, 300, 100) / 100).toFixed(2);
  var ax = core.clampNumber(prof.avatarPosX == null ? 50 : prof.avatarPosX, 0, 100, 50);
  var ay = core.clampNumber(prof.avatarPosY == null ? 50 : prof.avatarPosY, 0, 100, 50);
  var az = (core.clampNumber(prof.avatarZoom == null ? 110 : prof.avatarZoom, 100, 300, 110) / 100).toFixed(2);
  return {
    bx: bx,
    by: by,
    posStr: bx + '% ' + by + '%',
    vars: {
      '--fp-prof-accent': prof.accentColor,
      '--fp-prof-accent-rgb': accentTuple.join(','),
      '--fp-prof-surface': prof.surfaceColor,
      '--fp-prof-surface-rgba': 'rgba(' + surfaceTuple.join(',') + ',' + alpha + ')',
      '--fp-prof-text': prof.textColor,
      '--fp-prof-radius': prof.radius + 'px',
      '--fp-prof-blur': prof.cardBlur + 'px',
      '--fp-prof-banner-x': bx + '%',
      '--fp-prof-banner-y': by + '%',
      '--fp-prof-banner-zoom': bz,
      '--fp-prof-av-x': ax + '%',
      '--fp-prof-av-y': ay + '%',
      '--fp-prof-av-zoom': az
    }
  };
}

function isProfileCardStylesIntact(card, prof) {
  if (!card || !prof) return true;
  if (!card.classList.contains('fp-profile-customized')) return false;
  if (!card.querySelector('.fp-profile-bg-layer')) return false;
  var spec = getExpectedProfileStyleMap(prof);
  var keys = Object.keys(spec.vars);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if ((card.style.getPropertyValue(k) || '').trim() !== String(spec.vars[k]).trim()) {
      return false;
    }
  }
  if (normalizeCssPosPair(card.style.getPropertyValue('background-position')) !== spec.posStr) {
    return false;
  }
  if (profileBannerNeedsLayer(card, prof)) {
    if (!card.classList.contains('fp-has-profile-banner')) return false;
    var bannerImg = card.querySelector('.fp-profile-banner img');
    if (!bannerImg) return false;
    if (normalizeCssPosPair(bannerImg.style.getPropertyValue('object-position')) !== spec.posStr) {
      return false;
    }
  }
  return true;
}

function applyCardPositionAndColorGuard(card, prof) {
  if (!card || !prof || !isProfileThemesActive()) return;
  var now = Date.now();
  if (!card._fpRestoreTs || now - card._fpRestoreTs > 500) {
    card._fpRestoreTs = now;
    card._fpRestoreCount = 0;
  }
  if (card._fpRestoreCount >= 12) return;
  card._fpRestoreCount++;

  var spec = getExpectedProfileStyleMap(prof);
  var prevRestoring = isRestoringProfileCardStyles;
  isRestoringProfileCardStyles = true;
  try {
    if (!card.classList.contains('fp-profile-customized')) {
      card.classList.add('fp-profile-customized');
    }
    var bannerImg = card.querySelector('.fp-profile-banner img');
    if (prof.bannerUrl && bannerImg && !card.classList.contains('fp-has-profile-banner')) {
      card.classList.add('fp-has-profile-banner');
    }
    if (!card.style.getPropertyValue('--fp-prof-ink')) applyProfileTextContrast(card, prof);
    Object.keys(spec.vars).forEach(function (prop) {
      var expected = String(spec.vars[prop]);
      if ((card.style.getPropertyValue(prop) || '').trim() !== expected.trim()) {
        card.style.setProperty(prop, expected);
      }
    });
    if (normalizeCssPosPair(card.style.getPropertyValue('background-position')) !== spec.posStr) {
      card.style.setProperty('background-position', spec.posStr);
    }
    if (bannerImg && normalizeCssPosPair(bannerImg.style.getPropertyValue('object-position')) !== spec.posStr) {
      bannerImg.style.setProperty('object-position', spec.posStr);
    }
  } finally {
    if (typeof discardObserverRecordsHook === 'function') {
      discardObserverRecordsHook();
    }
    isRestoringProfileCardStyles = prevRestoring;
  }
}

function restoreProfileCardIfReset(cardEl) {
  if (!cardEl || !cardEl.isConnected || !isProfileThemesActive()) return;
  var prof = cardEl._fpAppliedProfile;
  if (!prof) {
    var codeAttr = cardEl.getAttribute('data-fp-profile-code') || '';
    if (codeAttr && typeof core.decodeProfileCode === 'function') {
      var dec = core.decodeProfileCode(codeAttr);
      if (dec && dec.ok) {
        prof = dec.profile;
        cardEl._fpAppliedProfile = prof;
      }
    }
  }
  if (!prof) {
    return;
  }
  var hasLayers = Boolean(cardEl.querySelector('.fp-profile-bg-layer')) && (!profileBannerNeedsLayer(cardEl, prof) || Boolean(cardEl.querySelector('.fp-profile-banner img')));
  if (!hasLayers) {
    if (typeof syncProfileEnhancementsHook === 'function') {
      syncProfileEnhancementsHook(false);
    }
    return;
  }
  if (!isProfileCardStylesIntact(cardEl, prof)) {
    applyCardPositionAndColorGuard(cardEl, prof);
  }
}

isProfileCardStylesIntactHook = isProfileCardStylesIntact;
syncProfileCardStyleGuardHook = applyCardPositionAndColorGuard;
restoreProfileCardIfResetHook = restoreProfileCardIfReset;
