    function copyTextValueToField(val, targetField, labelNoun) {
      var doneMsg = labelNoun + ' скопирован(а)! Вставьте в «Описание профиля» на форуме.';
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(val).then(function () {
          setProfileEditorStatus(doneMsg, false);
        }).catch(function () {
          if (targetField) {
            targetField.focus();
            targetField.select();
            try {
              document.execCommand('copy');
              setProfileEditorStatus(doneMsg, false);
              return;
            } catch (_err) {
              // ignore
            }
          }
          setProfileEditorStatus('Выделено в поле — нажмите Ctrl+C.', false);
        });
        return;
      }
      if (targetField) {
        targetField.focus();
        targetField.select();
        try {
          document.execCommand('copy');
          setProfileEditorStatus(doneMsg, false);
          return;
        } catch (_e) {
          // ignore
        }
      }
      setProfileEditorStatus('Выделено в поле — нажмите Ctrl+C.', false);
    }

    function applyPublishedFieldsToEditor(codeStr, linkStr, maxBio) {
      var outLinkEl = profileEditorModal.querySelector('[data-pe-out-link]');
      var outCodeEl = profileEditorModal.querySelector('[data-pe-out-code]');
      var lenBadge = profileEditorModal.querySelector('[data-pe-len]');
      if (outLinkEl) {
        outLinkEl.placeholder = '';
        outLinkEl.value = linkStr;
      }
      if (outCodeEl) {
        outCodeEl.placeholder = '';
        outCodeEl.value = codeStr;
      }
      if (lenBadge) {
        lenBadge.textContent = 'Код: ' + codeStr.length + ' / ' + maxBio + ' симв.';
        lenBadge.classList.remove('is-warn');
        lenBadge.title = 'Длина кода гарантированно укладывается в лимит описания (' + maxBio + ' симв.)';
      }
    }

    function updateProfileOutputFields(rawCode, rawLink, origin) {
      var maxBio = core.MAX_PROFILE_BIO_CHARS || 65;
      latestWantedFpp1 = rawCode;
      if (shortPublishTimer) {
        clearTimeout(shortPublishTimer);
        shortPublishTimer = null;
      }
      if (rawCode.length <= maxBio && rawLink.length <= maxBio) {
        applyPublishedFieldsToEditor(rawCode, rawLink, maxBio);
        return;
      }
      var cachedTok = shortPublishCache[rawCode];
      if (cachedTok) {
        applyPublishedFieldsToEditor(
          core.buildShortProfileCode(cachedTok),
          core.buildShortProfileLink(cachedTok, origin),
          maxBio
        );
        return;
      }
      // The short code is published to dpaste.org only when the user presses «Копировать»,
      // never while the draft is being edited.
      var outLinkEl = profileEditorModal.querySelector('[data-pe-out-link]');
      var outCodeEl = profileEditorModal.querySelector('[data-pe-out-code]');
      var lenBadge = profileEditorModal.querySelector('[data-pe-len]');
      if (outLinkEl) {
        outLinkEl.value = '';
        outLinkEl.placeholder = 'Нажмите «Копировать», чтобы получить короткую ссылку';
      }
      if (outCodeEl) {
        outCodeEl.value = '';
        outCodeEl.placeholder = 'Нажмите «Копировать», чтобы получить короткий код';
      }
      if (lenBadge) {
        lenBadge.textContent = 'Длиннее ' + maxBio + ' симв.';
        lenBadge.classList.remove('is-warn');
        lenBadge.title = 'При нажатии «Копировать» код сократится через dpaste.org до ≤ ' + maxBio + ' символов';
      }
    }

    function handleBioRemoteExtraction(ctx, bioEl, extracted, forceReapply) {
      var tok = extracted && extracted.remoteToken ? extracted.remoteToken : '';
      if (!tok || !isForumPlusActive()) return;
      var cachedFpp1 = shortResolveCache[tok];
      if (cachedFpp1) {
        var decoded = core.decodeProfileCode(cachedFpp1);
        if (decoded && decoded.ok) {
          if (typeof recordUserProfileCacheHook === 'function') {
            recordUserProfileCacheHook(ctx.username, decoded.profile, true);
          }
          applyParsedProfileToCard(ctx, {
            found: true,
            source: extracted.source,
            rawMatch: extracted.rawMatch,
            profile: decoded.profile,
            code: decoded.code,
            link: decoded.link
          }, Boolean(forceReapply));
          if (extracted.rawMatch) {
            maskBioProfileToken(bioEl, extracted.rawMatch);
          }
          if (!profileEditorModal.hidden && ctx.isOwn && ctx.isProfilePage && typeof syncBannerPositionLiveHook === 'function') {
            syncBannerPositionLiveHook(null, null, false);
          }
          return;
        }
      }
      if (!shortResolveInflight[tok]) {
        resetProfileCardVisuals(ctx.card);
      }
      if (shortResolveFailed[tok]) {
        if (ctx.isOwn) {
          var warnEl = document.createElement('div');
          warnEl.className = 'fp-profile-bio-warn';
          warnEl.textContent = '⚠ Не удалось загрузить профиль (' + tok + '). Проверьте сеть или пересоздайте код в редакторе.';
          bioEl.insertAdjacentElement('afterend', warnEl);
        }
        return;
      }
      requestShortProfileResolve(tok).then(function (res) {
        if (!isForumPlusActive()) return;
        if (res && res.ok && res.payload && typeof core.decodeProfileCode === 'function') {
          var resolved = core.decodeProfileCode(res.payload);
          if (resolved && resolved.ok) {
            if (typeof recordUserProfileCacheHook === 'function') {
              recordUserProfileCacheHook(ctx.username, resolved.profile, true);
            }
            if (ctx && ctx.card && ctx.card.isConnected) {
              applyParsedProfileToCard(ctx, {
                found: true,
                source: extracted.source,
                rawMatch: extracted.rawMatch,
                profile: resolved.profile,
                code: resolved.code,
                link: resolved.link
              }, true);
              if (extracted.rawMatch && bioEl && bioEl.isConnected) {
                maskBioProfileToken(bioEl, extracted.rawMatch);
              }
            }
          }
        }
        if (typeof syncProfileEnhancementsHook === 'function') {
          syncProfileEnhancementsHook(true);
        }
        if (!profileEditorModal.hidden && typeof syncBannerPositionLiveHook === 'function') {
          syncBannerPositionLiveHook(null, null, false);
        }
        window.setTimeout(function () {
          if (isForumPlusActive() && typeof syncProfileEnhancementsHook === 'function') {
            syncProfileEnhancementsHook(true);
          }
        }, 100);
      });
    }

    function syncBannerPositionLive(bx, by, commitCode, bz) {
      var cleanX = core.clampNumber(bx == null ? profileDraft.bannerPosX : bx, 0, 100, 50);
      var cleanY = core.clampNumber(by == null ? profileDraft.bannerPosY : by, 0, 100, 50);
      var cleanZ = core.clampNumber(bz == null ? (profileDraft.bannerZoom == null ? 100 : profileDraft.bannerZoom) : bz, 100, 300, 100);
      profileDraft.bannerPosX = cleanX;
      profileDraft.bannerPosY = cleanY;
      profileDraft.bannerZoom = cleanZ;
      var zoomFactor = (cleanZ / 100).toFixed(2);

      var prevCard = profileEditorModal.querySelector('[data-pe-preview]');
      var cropStrip = profileEditorModal.querySelector('[data-pe-banner-crop]');
      if (prevCard) {
        prevCard.style.setProperty('--fp-prof-banner-x', cleanX + '%');
        prevCard.style.setProperty('--fp-prof-banner-y', cleanY + '%');
        prevCard.style.setProperty('--fp-prof-banner-zoom', zoomFactor);
      }
      if (cropStrip) {
        cropStrip.style.setProperty('--fp-prof-banner-x', cleanX + '%');
        cropStrip.style.setProperty('--fp-prof-banner-y', cleanY + '%');
        cropStrip.style.setProperty('--fp-prof-banner-zoom', zoomFactor);
      }
      var xInput = profileEditorModal.querySelector('[data-pe-field="bannerPosX"]');
      var yInput = profileEditorModal.querySelector('[data-pe-field="bannerPosY"]');
      var zInput = profileEditorModal.querySelector('[data-pe-field="bannerZoom"]');
      var xVal = profileEditorModal.querySelector('[data-pe-val="bannerPosX"]');
      var yVal = profileEditorModal.querySelector('[data-pe-val="bannerPosY"]');
      var zVal = profileEditorModal.querySelector('[data-pe-val="bannerZoom"]');
      var coordsEl = profileEditorModal.querySelector('[data-pe-crop-coords]');
      if (xInput && Number(xInput.value) !== cleanX) xInput.value = String(cleanX);
      if (yInput && Number(yInput.value) !== cleanY) yInput.value = String(cleanY);
      if (zInput && Number(zInput.value) !== cleanZ) zInput.value = String(cleanZ);
      if (xVal) xVal.textContent = cleanX + '%';
      if (yVal) yVal.textContent = cleanY + '%';
      if (zVal) zVal.textContent = cleanZ + '%';
      if (coordsEl) coordsEl.textContent = 'X ' + cleanX + '% · Y ' + cleanY + '% · ' + cleanZ + '%';

      profileEditorModal.querySelectorAll('[data-pe-pos-preset]').forEach(function (btn) {
        var mode = btn.getAttribute('data-pe-pos-preset');
        var active = (mode === 'top' && cleanY === 0) || (mode === 'center' && cleanY === 50) || (mode === 'bottom' && cleanY === 100);
        btn.classList.toggle('is-active', active);
      });

      if (commitCode) {
        saveProfileDraftLocal();
        var origin = getForumOrigin();
        updateProfileOutputFields(
          core.encodeProfileCode(profileDraft),
          core.buildProfileShareLink(profileDraft, origin),
          origin
        );
      }
    }

    syncBannerPositionLiveHook = syncBannerPositionLive;

    function renderProfileCropStrip(bannerUrl, cardAspectRatio) {
      var wrap = profileEditorModal.querySelector('[data-pe-crop-wrap]');
      var strip = profileEditorModal.querySelector('[data-pe-banner-crop]');
      if (!wrap || !strip) return;
      if (!bannerUrl) {
        wrap.hidden = true;
        strip.innerHTML = '';
        return;
      }
      wrap.hidden = false;
      var ratio = Math.max(2.2, Math.min(8, Number(cardAspectRatio) || 5.4));
      strip.style.setProperty('--fp-prev-card-ratio', ratio.toFixed(2));
      strip.style.setProperty('--fp-prof-radius', (profileDraft.radius || 16) + 'px');
      var curImg = strip.querySelector('img');
      if (!curImg || curImg.getAttribute('src') !== bannerUrl) {
        strip.innerHTML = '';
        var cImg = document.createElement('img');
        cImg.src = bannerUrl;
        cImg.alt = 'Обрезка баннера';
        cImg.referrerPolicy = 'no-referrer';
        cImg.addEventListener('error', function () {
          wrap.hidden = true;
        });
        var badge = document.createElement('span');
        badge.className = 'fp-pe-crop-badge';
        badge.textContent = '⇅ Перетащите кадр';
        strip.append(cImg, badge);
      }
      syncBannerPositionLive(profileDraft.bannerPosX, profileDraft.bannerPosY, false);
    }

