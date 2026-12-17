// @ts-nocheck
// Страница профиля Flarum: карточка, превью и кнопка заметки (`syncProfilePageEnhancements`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Flarum's phone layout starts below 768 px.
var profilePhoneLayoutQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 767.98px)') : null;
if (profilePhoneLayoutQuery && typeof profilePhoneLayoutQuery.addEventListener === 'function') {
  profilePhoneLayoutQuery.addEventListener('change', function () {
    syncProfilePageEnhancements(false);
  });
}

// Forum+ оформление профилей: карточка, аватары и обводки в темах, уведомлениях, превью и шапке.
// Всё это включает один тумблер profileThemesEnabled («Показывать оформление профилей Forum+»).
function isProfileThemesActive() {
  return Boolean(isForumPlusActive() && settings.ui && settings.ui.profileThemesEnabled);
}

var fpForumCoverCache = {};
function applyForumCoverToCard(card, username, coverUrl) {
  if (!card || !coverUrl || !card.isConnected) return;
  var nameEl = card.querySelector('.UserCard-identity .username, .UserCard-profile .username, .username');
  var currentName = (nameEl && nameEl.textContent ? nameEl.textContent : '').trim();
  if (currentName && username && currentName.toLowerCase() !== username.toLowerCase()) return;
  if (!card.style.getPropertyValue('--background-image')) {
    card.style.setProperty('--background-image', 'url("' + String(coverUrl).replace(/"/g, '%22') + '")');
    card.setAttribute('data-fp-forum-cover', '1');
  }
  card.classList.add('fp-has-forum-cover');
}
function syncForumProfileCover(ctx) {
  if (!ctx || !ctx.card || !ctx.isProfilePage || !ctx.username) return;
  if (!isForumPlusActive()) return;
  var key = String(ctx.username).toLowerCase();
  var entry = fpForumCoverCache[key];
  if (entry && entry.pending) return;
  if (entry && entry.done) {
    applyForumCoverToCard(ctx.card, ctx.username, entry.cover);
    return;
  }
  if (typeof requestUserBiosFromBridge !== 'function') return;
  fpForumCoverCache[key] = { pending: true };
  requestUserBiosFromBridge([ctx.username]).then(function (users) {
    var rec = users && (users[key] || users[String(ctx.username).toLowerCase()]);
    var cover = rec && (rec.cover || rec.coverThumbnail) ? (rec.cover || rec.coverThumbnail) : '';
    fpForumCoverCache[key] = { done: true, cover: cover };
    if (!cover) return;
    var card = ctx.card && ctx.card.isConnected ? ctx.card : document.querySelector('.UserCard:not(.UserCard--popover)');
    applyForumCoverToCard(card, ctx.username, cover);
  });
}

function syncProfileNoteButton(ctx) {
  var button = ctx.card.querySelector('.fp-profile-note-btn');
  // Notes are about other people: your own profile gets no note button.
  if (!ctx.isProfilePage || !settings.ui.showUserNotes || ctx.isOwn) {
    button?.remove();
    return;
  }
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'fp-user-note-btn fp-profile-note-btn';
    button.textContent = '✎ Заметка';
    button.title = 'Личная заметка о пользователе';
    button.addEventListener('click', function (e) {
      e.stopPropagation();
      openNotePopover(button.dataset.username, button);
    });
    var host = ctx.card.querySelector('.UserCard-identity, .UserCard-profile') || ctx.card;
    host.appendChild(button);
  }
  button.dataset.username = ctx.username;
}

function syncSingleProfileCard(ctx, forceReapply) {
  syncProfileNoteButton(ctx);
  if (!ctx || !ctx.card) return;
  syncForumProfileCover(ctx);
  var existingBtns = ctx.card.querySelectorAll('.fp-profile-edit-btn[data-fp-profile-edit-btn]');
  var bioEl = ctx.card.querySelector('.UserBio') || (!ctx.isPopover && ctx.userPage && ctx.userPage.querySelector('.UserBio'));
  if (!isForumPlusActive()) {
    existingBtns.forEach(function (b) { b.remove(); });
    resetProfileCardVisuals(ctx.card);
    if (bioEl) restoreBioTokenChips(bioEl);
    return;
  }
  if (ctx.isOwn && ctx.isProfilePage && settings.ui.profileEditButtonVisible !== false) {
    // On a phone Flarum pins .UserCard-controls to the top bar, where the wide button would cover
    // the "⋮" menu: there it goes under the profile details instead.
    var phoneLayout = profilePhoneLayoutQuery ? profilePhoneLayoutQuery.matches : false;
    var targetHost = (!phoneLayout && ctx.card.querySelector('.UserCard-controls')) ||
      ctx.card.querySelector('.UserCard-profile') ||
      ctx.card.querySelector('.UserCard-identity') ||
      ctx.card;
    existingBtns.forEach(function (b) {
      if (b.parentElement !== targetHost) targetHost.appendChild(b);
      b.classList.toggle('fp-profile-edit-btn--phone', phoneLayout);
    });
    if (!existingBtns.length) {
      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'fp-profile-edit-btn';
      editBtn.setAttribute('data-fp-profile-edit-btn', '1');
      editBtn.title = 'Настроить оформление профиля Forum+ с живым предпросмотром';
      editBtn.textContent = '✦ Редактировать профиль (Forum+)';
      editBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof openProfileEditorHook === 'function') {
          openProfileEditorHook();
        }
      });
      editBtn.classList.toggle('fp-profile-edit-btn--phone', phoneLayout);
      targetHost.appendChild(editBtn);
    }
  } else {
    existingBtns.forEach(function (b) {
      b.remove();
    });
  }

  if (!isProfileThemesActive() || !bioEl || typeof core.extractProfileCodeFromBio !== 'function') {
    resetProfileCardVisuals(ctx.card);
    if (bioEl) restoreBioTokenChips(bioEl);
    ctx.card.querySelectorAll('.fp-profile-bio-warn').forEach(function (w) { w.remove(); });
    return;
  }
  if (bioEl.querySelector('textarea, input')) {
    restoreBioTokenChips(bioEl);
    return;
  }

  var bioRawParts = [bioEl.textContent || ''];
  var hrefs = [];
  bioEl.querySelectorAll('.fp-profile-bio-chip[data-fp-raw-token]').forEach(function (chip) {
    var tok = chip.getAttribute('data-fp-raw-token') || '';
    if (tok) bioRawParts.push(tok);
  });
  bioEl.querySelectorAll('a[href]').forEach(function (a) {
    var h = a.getAttribute('href') || '';
    if (h) hrefs.push(h);
  });
  var extracted = core.extractProfileCodeFromBio(bioRawParts.join(' '), hrefs);
  ctx.card.querySelectorAll('.fp-profile-bio-warn').forEach(function (w) { w.remove(); });
  if (extracted && extracted.found) {
    if (typeof recordUserProfileCacheHook === 'function') {
      recordUserProfileCacheHook(ctx.username, extracted.profile, true);
    }
    applyParsedProfileToCard(ctx, extracted, forceReapply);
    if (extracted.rawMatch) {
      maskBioProfileToken(bioEl, extracted.rawMatch);
    }
  } else if (extracted && extracted.needsRemote && extracted.remoteToken) {
    handleBioRemoteExtraction(ctx, bioEl, extracted, forceReapply);
  } else {
    if (typeof recordUserProfileCacheHook === 'function') {
      recordUserProfileCacheHook(ctx.username, null, true);
    }
    resetProfileCardVisuals(ctx.card);
    if (extracted && extracted.brokenToken && ctx.isOwn && ctx.isProfilePage) {
      var warnEl = document.createElement('div');
      warnEl.className = 'fp-profile-bio-warn';
      warnEl.textContent = '⚠ Код профиля Forum+ обрезан или повреждён (' + extracted.brokenToken.length + ' симв.) — откройте «Редактировать профиль (Forum+)» и нажмите кнопку «Копировать».';
      bioEl.insertAdjacentElement('afterend', warnEl);
    }
  }
}

function syncProfilePageEnhancements(forceReapply) {
  var prevRestoring = isRestoringProfileCardStyles;
  isRestoringProfileCardStyles = true;
  try {
    var userPage = document.querySelector('.UserPage');
    var cards = document.querySelectorAll('.UserCard');
    if (!isForumPlusActive()) {
      document.querySelectorAll('.fp-profile-edit-btn[data-fp-profile-edit-btn], .fp-profile-note-btn').forEach(function (b) { b.remove(); });
      cards.forEach(function (cardEl) { resetProfileCardVisuals(cardEl); });
      document.querySelectorAll('.UserBio').forEach(function (bioNode) { restoreBioTokenChips(bioNode); });
      document.querySelectorAll('.fp-profile-bio-warn').forEach(function (w) { w.remove(); });
      return;
    }
    if (!cards.length) {
      document.querySelectorAll('.fp-profile-edit-btn[data-fp-profile-edit-btn]').forEach(function (b) {
        b.remove();
      });
      return;
    }
    cards.forEach(function (cardEl) {
      var ctx = buildProfileCardContext(cardEl, userPage);
      if (ctx) {
        syncSingleProfileCard(ctx, forceReapply);
      } else {
        cardEl.querySelector('.fp-profile-note-btn')?.remove();
      }
    });
    if (typeof syncDevBadgesHook === 'function') {
      syncDevBadgesHook(true, true);
    }
  } finally {
    if (typeof discardObserverRecordsHook === 'function') {
      discardObserverRecordsHook();
    }
    isRestoringProfileCardStyles = prevRestoring;
  }
}

syncProfileEnhancementsHook = syncProfilePageEnhancements;

function renderProfilePreviewAndCode() {
  var rawDraftLinks = Array.isArray(profileDraft && profileDraft.links) ? profileDraft.links.slice(0, 4) : [];
  var normProf = core.normalizeProfileCustomization(profileDraft);
  profileDraft = Object.assign({}, normProf, { links: rawDraftLinks });
  saveProfileDraftLocal();

  var origin = getForumOrigin();
  var codeStr = core.encodeProfileCode(normProf);
  var linkStr = core.buildProfileShareLink(normProf, origin);
  updateProfileOutputFields(codeStr, linkStr, origin);

  var prevCard = profileEditorModal.querySelector('[data-pe-preview]');
  if (!prevCard) return;
  prevCard.innerHTML = '';
  applyProfileVisualProps(prevCard, normProf);

  var liveCtx = getActiveProfilePageContext();
  var origAvSize = 96;
  var origCardHeight = 184;
  var origCardRatio = 5.4;
  var fallbackNativeAvatarUrl = '';
  if (liveCtx && liveCtx.card) {
    var cardRect = liveCtx.card.getBoundingClientRect();
    if (cardRect.height >= 120) {
      origCardHeight = Math.round(cardRect.height);
      if (cardRect.width >= 300) {
        origCardRatio = cardRect.width / cardRect.height;
      }
    }
    var liveOrigAv = liveCtx.card.querySelector('.UserCard-avatar .Avatar:not(.fp-profile-custom-avatar)');
    if (liveOrigAv) {
      var prevDisp = liveOrigAv.style.display;
      if (prevDisp === 'none') liveOrigAv.style.removeProperty('display');
      var liveAvRect = liveOrigAv.getBoundingClientRect();
      if (liveAvRect.width >= 32) {
        origAvSize = Math.round(liveAvRect.width);
      }
      if (liveOrigAv.tagName === 'IMG' && liveOrigAv.getAttribute('src')) {
        fallbackNativeAvatarUrl = liveOrigAv.getAttribute('src') || '';
      }
      if (prevDisp === 'none') liveOrigAv.style.display = 'none';
    }
  }
  prevCard.style.setProperty('--fp-prev-avatar-size', origAvSize + 'px');
  prevCard.style.setProperty('--fp-prev-card-height', origCardHeight + 'px');
  renderProfileCropStrip(profileDraft.bannerUrl, origCardRatio);

  var bgLayer = document.createElement('div');
  bgLayer.className = 'fp-profile-bg-layer';
  if (profileDraft.bgUrl) {
    var bgImg = document.createElement('img');
    bgImg.className = 'fp-profile-bg-img';
    bgImg.src = profileDraft.bgUrl;
    bgImg.alt = '';
    bgImg.referrerPolicy = 'no-referrer';
    bgImg.addEventListener('error', function () { bgImg.remove(); });
    bgLayer.appendChild(bgImg);
  }
  var bgTint = document.createElement('div');
  bgTint.className = 'fp-profile-bg-tint';
  bgLayer.appendChild(bgTint);
  prevCard.appendChild(bgLayer);

  if (profileDraft.bannerUrl) {
    var bannerBox = document.createElement('div');
    bannerBox.className = 'fp-pe-prev-banner';
    var bImg = document.createElement('img');
    bImg.src = profileDraft.bannerUrl;
    bImg.alt = '';
    bImg.referrerPolicy = 'no-referrer';
    bImg.addEventListener('error', function () {
      bannerBox.remove();
    });
    bannerBox.appendChild(bImg);
    prevCard.appendChild(bannerBox);
  }
  var inner = document.createElement('div');
  inner.className = 'fp-pe-prev-inner';

  var topRow = document.createElement('div');
  topRow.className = 'fp-pe-prev-top';

  var avWrap = document.createElement('div');
  avWrap.className = 'fp-prev-avatar-wrap' + (profileDraft.frameStyle !== 'none' ? (' fp-frame-' + profileDraft.frameStyle) : '');
  var uname = (liveCtx && liveCtx.username) || getCurrentSessionUsername() || 'artimnstr';
  var previewAvatarSrc = profileDraft.avatarUrl || fallbackNativeAvatarUrl;
  var avClipPrev = document.createElement('span');
  avClipPrev.className = 'fp-av-clip';
  if (previewAvatarSrc) {
    var avImg = document.createElement('img');
    avImg.className = 'fp-prev-avatar';
    avImg.src = previewAvatarSrc;
    avImg.alt = uname;
    avImg.referrerPolicy = 'no-referrer';
    avImg.addEventListener('error', function () {
      var fallbackAv = document.createElement('div');
      fallbackAv.className = 'fp-prev-avatar';
      fallbackAv.textContent = uname.slice(0, 2).toUpperCase();
      avImg.replaceWith(fallbackAv);
    });
    avClipPrev.appendChild(avImg);
  } else {
    var avFallback = document.createElement('div');
    avFallback.className = 'fp-prev-avatar';
    avFallback.textContent = uname.slice(0, 2).toUpperCase();
    avClipPrev.appendChild(avFallback);
  }
  avWrap.appendChild(avClipPrev);
  if (typeof syncAvatarCropLiveHook === 'function') {
    syncAvatarCropLiveHook(profileDraft.avatarPosX, profileDraft.avatarPosY, profileDraft.avatarZoom, false, false);
  }
  if (profileDraft.frameUrl) {
    var fImg = document.createElement('img');
    fImg.className = 'fp-profile-avatar-frame';
    fImg.src = profileDraft.frameUrl;
    fImg.alt = '';
    fImg.referrerPolicy = 'no-referrer';
    fImg.addEventListener('error', function () { fImg.remove(); });
    avWrap.appendChild(fImg);
  }

  var infoCol = document.createElement('div');
  infoCol.className = 'fp-pe-prev-info';

  var titleCol = document.createElement('div');
  var nameEl = document.createElement('div');
  nameEl.className = 'fp-pe-prev-name';
  nameEl.textContent = uname;
  titleCol.appendChild(nameEl);

  var metaRow = document.createElement('div');
  metaRow.className = 'fp-pe-prev-meta';
  if (profileDraft.status) {
    var stPill = document.createElement('span');
    stPill.className = 'fp-profile-status-pill';
    stPill.textContent = profileDraft.status;
    metaRow.appendChild(stPill);
  } else {
    var roleMuted = document.createElement('span');
    roleMuted.style.fontSize = '11px';
    roleMuted.style.opacity = '0.72';
    roleMuted.textContent = 'Предпросмотр профиля Forum+';
    metaRow.appendChild(roleMuted);
  }
  titleCol.appendChild(metaRow);
  infoCol.appendChild(titleCol);

  var bioPrev = document.createElement('div');
  bioPrev.className = 'fp-pe-prev-bio';
  bioPrev.textContent = 'Описание профиля на форуме автоматически подхватит ваш код/ссылку Forum+ и оформит карточку.';
  infoCol.appendChild(bioPrev);

  var cleanPreviewLinks = typeof core.normalizeProfileLinks === 'function'
    ? core.normalizeProfileLinks(profileDraft.links)
    : [];
  if (cleanPreviewLinks.length > 0) {
    var linksPrev = document.createElement('div');
    linksPrev.className = 'fp-profile-links-bar';
    cleanPreviewLinks.forEach(function (lnk) {
      linksPrev.appendChild(createProfileActionButton(lnk));
    });
    infoCol.appendChild(linksPrev);
  }

  topRow.append(avWrap, infoCol);
  inner.appendChild(topRow);
  prevCard.appendChild(inner);
}
