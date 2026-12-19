// @ts-nocheck
// Применение кода профиля к карточке `.UserCard` (`applyParsedProfileToCard`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Не путать ошибку загрузки со сбросом DOM со стороны Flarum. Смена URL или сброс кэша разрешают повтор.
var failedProfileBanners = new WeakMap();
function profileBannerNeedsLayer(card, prof) {
  return Boolean(prof.bannerUrl && failedProfileBanners.get(card) !== prof.bannerUrl);
}

function applyParsedProfileToCard(ctx, extracted, forceReapply) {
  var card = ctx.card;
  if (!isProfileThemesActive() || !extracted || !extracted.found || !extracted.profile) {
    resetProfileCardVisuals(card);
    return;
  }
  var prof = extracted.profile;
  var sig = extracted.code || '';
  var sigMatch = card.getAttribute('data-fp-profile-sig') === sig && card.classList.contains('fp-profile-customized');
  if (!forceReapply && sigMatch) {
    var intact = typeof isProfileCardStylesIntactHook === 'function' ? isProfileCardStylesIntactHook(card, prof) : true;
    if (intact) return;
    var hasLayers = Boolean(card.querySelector('.fp-profile-bg-layer')) && (!profileBannerNeedsLayer(card, prof) || Boolean(card.querySelector('.fp-profile-banner img')));
    if (hasLayers && typeof syncProfileCardStyleGuardHook === 'function') {
      card._fpAppliedProfile = prof;
      syncProfileCardStyleGuardHook(card, prof);
      return;
    }
  }
  resetProfileCardVisuals(card);
  card._fpAppliedProfile = prof;
  card.setAttribute('data-fp-profile-code', sig);
  card.setAttribute('data-fp-profile-sig', sig);
  card.classList.add('fp-profile-customized');
  applyProfileVisualProps(card, prof);

  var bgLayer = document.createElement('div');
  bgLayer.className = 'fp-profile-bg-layer';
  if (prof.bgUrl) {
    var bgImg = document.createElement('img');
    bgImg.className = 'fp-profile-bg-img';
    bgImg.src = prof.bgUrl;
    bgImg.alt = '';
    bgImg.referrerPolicy = 'no-referrer';
    bgImg.addEventListener('error', function () {
      bgImg.remove();
    });
    bgLayer.appendChild(bgImg);
  }
  var bgTint = document.createElement('div');
  bgTint.className = 'fp-profile-bg-tint';
  bgLayer.appendChild(bgTint);
  card.insertBefore(bgLayer, card.firstChild);

  if (profileBannerNeedsLayer(card, prof)) {
    failedProfileBanners.delete(card);
    card.classList.add('fp-has-profile-banner');
    var bannerDiv = document.createElement('div');
    bannerDiv.className = 'fp-profile-banner';
    var bannerImg = document.createElement('img');
    bannerImg.src = prof.bannerUrl;
    bannerImg.alt = 'Обложка профиля';
    bannerImg.referrerPolicy = 'no-referrer';
    bannerImg.addEventListener('error', function () {
      if (bannerDiv.parentNode !== card) return;
      failedProfileBanners.set(card, prof.bannerUrl);
      bannerDiv.remove();
      card.classList.remove('fp-has-profile-banner');
    });
    bannerDiv.appendChild(bannerImg);
    bgLayer.insertAdjacentElement('afterend', bannerDiv);
  }

  var avatarWrap = card.querySelector('.UserCard-avatar');
  if (avatarWrap) {
    if (prof.frameStyle && prof.frameStyle !== 'none') {
      avatarWrap.classList.add('fp-frame-' + prof.frameStyle);
    }
    if (prof.avatarUrl) {
      var origAv = avatarWrap.querySelector('.Avatar:not(.fp-profile-custom-avatar)');
      var avClip = document.createElement('span');
      avClip.className = 'fp-av-clip';
      var customAv = document.createElement('img');
      customAv.className = 'fp-profile-custom-avatar';
      customAv.src = prof.avatarUrl;
      customAv.alt = ctx.username;
      customAv.referrerPolicy = 'no-referrer';
      if (origAv) {
        var avCs = window.getComputedStyle(origAv);
        var avRect = origAv.getBoundingClientRect();
        var avW = avRect.width > 0 ? Math.round(avRect.width) + 'px' : (avCs.width && avCs.width !== 'auto' ? avCs.width : '96px');
        var avH = avRect.height > 0 ? Math.round(avRect.height) + 'px' : (avCs.height && avCs.height !== 'auto' ? avCs.height : '96px');
        avClip.style.width = avW;
        avClip.style.height = avH;
        avClip.style.minWidth = avW;
        avClip.style.minHeight = avH;
        avClip.style.maxWidth = avW;
        avClip.style.maxHeight = avH;
        avClip.style.borderRadius = avCs.borderRadius || '9999px';
        origAv.style.display = 'none';
      } else {
        avClip.style.width = '96px';
        avClip.style.height = '96px';
        avClip.style.borderRadius = '9999px';
      }
      customAv.addEventListener('error', function () {
        avClip.remove();
        if (origAv) origAv.style.removeProperty('display');
      });
      avClip.appendChild(customAv);
      avatarWrap.appendChild(avClip);
    }
    if (prof.frameUrl) {
      var frameImg = document.createElement('img');
      frameImg.className = 'fp-profile-avatar-frame';
      frameImg.src = prof.frameUrl;
      frameImg.alt = '';
      frameImg.referrerPolicy = 'no-referrer';
      frameImg.addEventListener('error', function () {
        frameImg.remove();
      });
      avatarWrap.appendChild(frameImg);
    }
  }

  var infoEl = card.querySelector('.UserCard-info') || card.querySelector('.UserCard-identity') || card.querySelector('.UserCard-profile');
  if (prof.status && infoEl) {
    var identityEl = card.querySelector('.UserCard-identity');
    var badgesEl = card.querySelector('.UserCard-badges');
    var statusRow = document.createElement(infoEl.tagName === 'UL' && (!identityEl || !infoEl.contains(identityEl)) ? 'li' : 'div');
    statusRow.className = 'fp-profile-status-row';
    var statusPill = document.createElement('div');
    statusPill.className = 'fp-profile-status-pill';
    statusPill.textContent = prof.status;
    statusRow.appendChild(statusPill);
    if (infoEl.classList.contains('UserCard-info') && (!identityEl || !infoEl.contains(identityEl))) {
      infoEl.insertBefore(statusRow, infoEl.firstChild);
    } else {
      var anchorEl = (badgesEl && badgesEl.parentElement) ? badgesEl : identityEl;
      if (anchorEl && anchorEl.parentElement) {
        anchorEl.insertAdjacentElement('afterend', statusRow);
      } else {
        infoEl.appendChild(statusRow);
      }
    }
  }

  if (prof.links && prof.links.length > 0 && infoEl) {
    var linksBar = document.createElement('div');
    linksBar.className = 'fp-profile-links-bar';
    prof.links.forEach(function (lnk) {
      linksBar.appendChild(createProfileActionButton(lnk));
    });
    infoEl.appendChild(linksBar);
  }
  if (typeof syncProfileCardStyleGuardHook === 'function') {
    syncProfileCardStyleGuardHook(card, prof);
  }
}
