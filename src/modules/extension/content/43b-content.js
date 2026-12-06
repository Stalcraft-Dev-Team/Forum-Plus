    var peImportBtn = profileEditorModal.querySelector('[data-pe-import-btn]');
    var peImportInput = profileEditorModal.querySelector('[data-pe-import-input]');
    if (peImportBtn && peImportInput) {
      peImportBtn.addEventListener('click', function () {
        var rawImport = peImportInput.value;
        var shortTok = typeof core.parseShortProfileToken === 'function' ? core.parseShortProfileToken(rawImport) : '';
        if (shortTok) {
          setProfileEditorStatus('Загружаем короткий код профиля...', false);
          requestShortProfileResolve(shortTok).then(function (r) {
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
        var mode = copyBtn.getAttribute('data-pe-copy');
        var labelNoun = mode === 'code' ? 'Код' : 'Ссылка';
        var targetField = profileEditorModal.querySelector(mode === 'code' ? '[data-pe-out-code]' : '[data-pe-out-link]');
        var maxBio = core.MAX_PROFILE_BIO_CHARS || 65;
        var origin = getForumOrigin();
        var rawCode = core.encodeProfileCode(profileDraft);
        var rawLink = core.buildProfileShareLink(profileDraft, origin);
        var syncOwnCache = function () {
          var ownName = getCurrentSessionUsername();
          if (ownName && typeof recordUserProfileCacheHook === 'function') {
            recordUserProfileCacheHook(ownName, profileDraft, true);
          }
        };
        if (rawCode.length <= maxBio && rawLink.length <= maxBio) {
          syncOwnCache();
          copyTextValueToField(mode === 'code' ? rawCode : rawLink, targetField, labelNoun);
          return;
        }
        if (shortPublishCache[rawCode]) {
          syncOwnCache();
          var tokReady = shortPublishCache[rawCode];
          var valReady = mode === 'code' ? core.buildShortProfileCode(tokReady) : core.buildShortProfileLink(tokReady, origin);
          applyPublishedFieldsToEditor(core.buildShortProfileCode(tokReady), core.buildShortProfileLink(tokReady, origin), maxBio);
          copyTextValueToField(valReady, targetField, labelNoun);
          return;
        }
        if (shortPublishTimer) {
          clearTimeout(shortPublishTimer);
          shortPublishTimer = null;
        }
        setProfileEditorStatus('Сжимаем код до ≤ ' + maxBio + ' симв...', false);
        requestShortProfilePublish(rawCode).then(function (res) {
          if (!res || !res.ok || !res.token) {
            setProfileEditorStatus((res && res.error) || 'Не удалось сжать код онлайн.', true);
            return;
          }
          syncOwnCache();
          var sCode = core.buildShortProfileCode(res.token);
          var sLink = core.buildShortProfileLink(res.token, origin);
          if (latestWantedFpp1 === rawCode) {
            applyPublishedFieldsToEditor(sCode, sLink, maxBio);
          }
          copyTextValueToField(mode === 'code' ? sCode : sLink, targetField, labelNoun);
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

    function openProfileEditorModal() {
      applyExtensionThemeAttrs();
      var ctx = getActiveProfilePageContext();
      if (ctx && ctx.card) {
        var activeCode = ctx.card.getAttribute('data-fp-profile-code');
        if (activeCode) {
          var parsedActive = core.decodeProfileCode(activeCode);
          if (parsedActive.ok) {
            profileDraft = parsedActive.profile;
          }
        }
      }
      setProfileEditorStatus('', false);
      syncProfileEditorFieldsFromDraft();
      profileEditorModal.hidden = false;
    }

    function closeProfileEditorModal() {
      profileEditorModal.hidden = true;
      setProfileEditorStatus('', false);
      if (typeof closePeAvDecoderHook === 'function') {
        closePeAvDecoderHook();
      }
    }

    openProfileEditorHook = openProfileEditorModal;

