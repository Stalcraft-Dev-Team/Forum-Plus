    function closeLayoutEditorModal() {
      layoutEditorModal.hidden = true;
      showLayoutEditorNote('');
    }

    panel.querySelectorAll('[data-open-layout-editor]').forEach(function (btn) {
      btn.addEventListener('click', openLayoutEditorModal);
    });
    if (leCloseBtn) {
      leCloseBtn.addEventListener('click', closeLayoutEditorModal);
    }
    if (leResetBtn) {
      leResetBtn.addEventListener('click', function () {
        var defaultLayout = typeof core.normalizePanelLayout === 'function'
          ? core.normalizePanelLayout(null)
          : clone(core.DEFAULT_UI_CONFIG.panelLayout);
        updatePanelLayoutSetting(defaultLayout, 'Расположение кнопок и функций сброшено');
        renderLayoutEditorModal();
        showLayoutEditorNote('Стандартный порядок и видимость восстановлены.');
      });
    }
    layoutEditorModal.querySelectorAll('[data-le-tab]').forEach(function (tabBtn) {
      tabBtn.addEventListener('click', function () {
        leActiveSection = tabBtn.dataset.leTab || 'buttons';
        renderLayoutEditorModal();
      });
    });
    layoutEditorModal.addEventListener('click', function (e) {
      if (e.target === layoutEditorModal) {
        closeLayoutEditorModal();
      }
    });

    // Forum+ Own-Profile Button, Bio Profile Renderer & Overlay Profile Editor Modal
    var profileDraft = typeof core.normalizeProfileCustomization === 'function'
      ? core.normalizeProfileCustomization(null)
      : {};
    var profilePresets = core.PROFILE_PRESETS || {};

    try {
      var savedProfileDraftRaw = window.localStorage.getItem(PROFILE_DRAFT_KEY);
      if (savedProfileDraftRaw && typeof core.decodeProfileCode === 'function') {
        var decodedSaved = core.decodeProfileCode(savedProfileDraftRaw);
        if (decodedSaved.ok) {
          profileDraft = decodedSaved.profile;
        }
      }
    } catch (_err) {
      // ignore localStorage access failures
    }

    function saveProfileDraftLocal() {
      try {
        if (typeof core.encodeProfileCode === 'function') {
          window.localStorage.setItem(PROFILE_DRAFT_KEY, core.encodeProfileCode(profileDraft));
        }
      } catch (_err) {
        // ignore
      }
    }

    function setProfileEditorStatus(msg, isError) {
      var el = profileEditorModal.querySelector('[data-pe-status]');
      if (!el) return;
      el.textContent = msg || '';
      el.classList.toggle('is-err', Boolean(isError));
    }

    var shortPublishCache = {};
    var shortPublishInflight = {};
    var shortResolveCache = {};
    var shortResolveInflight = {};
    var shortResolveFailed = {};
    var shortPublishTimer = null;
    var latestWantedFpp1 = '';

    function sendBgMessage(msg) {
      return new Promise(function (resolve) {
        if (!chrome || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
          resolve({ ok: false });
          return;
        }
        try {
          chrome.runtime.sendMessage(msg, function (res) {
            if (chrome.runtime.lastError || !res) {
              resolve({ ok: false });
              return;
            }
            resolve(res);
          });
        } catch (_err) {
          resolve({ ok: false });
        }
      });
    }

    function requestShortProfilePublish(fpp1Code) {
      if (shortPublishCache[fpp1Code]) {
        return Promise.resolve({ ok: true, token: shortPublishCache[fpp1Code] });
      }
      if (shortPublishInflight[fpp1Code]) {
        return shortPublishInflight[fpp1Code];
      }
      var p = sendBgMessage({ type: 'FP_PUBLISH_SHORT_PROFILE', payload: fpp1Code }).then(function (res) {
        delete shortPublishInflight[fpp1Code];
        if (res && res.ok && res.token) {
          shortPublishCache[fpp1Code] = res.token;
          return { ok: true, token: res.token };
        }
        return { ok: false, error: (res && res.error) || 'Не удалось сократить код до 65 симв.' };
      });
      shortPublishInflight[fpp1Code] = p;
      return p;
    }

    function requestShortProfileResolve(remoteToken) {
      if (shortResolveCache[remoteToken]) {
        return Promise.resolve({ ok: true, payload: shortResolveCache[remoteToken] });
      }
      if (shortResolveInflight[remoteToken]) {
        return shortResolveInflight[remoteToken];
      }
      var p = sendBgMessage({ type: 'FP_RESOLVE_SHORT_PROFILE', token: remoteToken }).then(function (res) {
        delete shortResolveInflight[remoteToken];
        if (res && res.ok && res.payload) {
          shortResolveCache[remoteToken] = res.payload;
          delete shortResolveFailed[remoteToken];
          return { ok: true, payload: res.payload };
        }
        shortResolveFailed[remoteToken] = true;
        return { ok: false };
      });
      shortResolveInflight[remoteToken] = p;
      return p;
    }
