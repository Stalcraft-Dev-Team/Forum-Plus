
    function syncProfileNoteButton(ctx) {
      var button = ctx.card.querySelector('.fp-profile-note-btn');
      if (!ctx.isProfilePage || !settings.ui.showUserNotes) {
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
      var existingBtns = ctx.card.querySelectorAll('.fp-profile-edit-btn[data-fp-profile-edit-btn]');
      var bioEl = ctx.card.querySelector('.UserBio') || (!ctx.isPopover && ctx.userPage && ctx.userPage.querySelector('.UserBio'));
      if (!isForumPlusActive()) {
        existingBtns.forEach(function (b) { b.remove(); });
        resetProfileCardVisuals(ctx.card);
        if (bioEl) restoreBioTokenChips(bioEl);
        return;
      }
      if (ctx.isOwn && ctx.isProfilePage) {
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
          var controlsHost = ctx.card.querySelector('.UserCard-controls') ||
            ctx.card.querySelector('.UserCard-identity') ||
            ctx.card.querySelector('.UserCard-profile') ||
            ctx.card;
          controlsHost.appendChild(editBtn);
        }
      } else {
        existingBtns.forEach(function (b) {
          b.remove();
        });
      }

      if (!bioEl || typeof core.extractProfileCodeFromBio !== 'function') {
        resetProfileCardVisuals(ctx.card);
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
