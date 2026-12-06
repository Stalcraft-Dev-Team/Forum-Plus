      var isLastStep = currentTourIdx === tourSteps.length - 1;
      if (tourCard) {
        var guideBtn = tourCard.querySelector('[data-tour-guide]');
        if (guideBtn) {
          guideBtn.hidden = !isLastStep;
        }
        var prevBtn = tourCard.querySelector('[data-tour-prev]');
        if (prevBtn) {
          prevBtn.disabled = currentTourIdx === 0;
        }
        var nextBtn = tourCard.querySelector('[data-tour-next]');
        if (nextBtn) {
          nextBtn.textContent = isLastStep ? 'Готово!' : 'Далее →';
        }
        tourCard.hidden = false;
      }
      step.action();
    }

    function setActiveOnboardingTile(choice) {
      if (!onboardingOverlay) return;
      onboardingOverlay.querySelectorAll('.fp-ob-tile').forEach(function (tile) {
        tile.classList.toggle('is-active', tile.dataset.obChoice === choice);
      });
    }

    if (onboardingOverlay) {
      onboardingOverlay.querySelectorAll('.fp-ob-tile').forEach(function (tile) {
        tile.addEventListener('pointerenter', function () {
          setActiveOnboardingTile(tile.dataset.obChoice);
        });
        tile.addEventListener('focus', function () {
          setActiveOnboardingTile(tile.dataset.obChoice);
        });
      });
    }

    function startOnboardingGuide() {
      if (tourCard) tourCard.hidden = true;
      clearTourHighlights();
      setActiveOnboardingTile('novice');
      if (onboardingOverlay) onboardingOverlay.hidden = false;
    }

    startOnboardingGuideHook = startOnboardingGuide;
    finishOnboardingHook = finishOnboarding;
    window.__FORUM_PLUS_START_ONBOARDING = startOnboardingGuide;

    function onRootClick(root, sel, fn) {
      var el = root && root.querySelector(sel);
      if (el) el.addEventListener('click', fn);
    }

    onRootClick(onboardingOverlay, '[data-ob-choice="veteran"]', function () {
      setActiveOnboardingTile('veteran');
      finishOnboarding();
      setStatus('Обучение пропущено — панель готова к работе');
    });

    onRootClick(onboardingOverlay, '[data-ob-choice="novice"]', function () {
      setActiveOnboardingTile('novice');
      if (onboardingOverlay) onboardingOverlay.hidden = true;
      renderTourStep(0);
    });

    function openFullHelpPage() {
      sendBgMessage({ type: 'FP_OPEN_HELP' }).then(function (res) {
        if (!res || !res.ok) {
          var link = document.createElement('a');
          link.href = getExtensionAssetUrl('help.html');
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          document.body.appendChild(link);
          link.click();
          link.remove();
        }
      });
    }

    panel.querySelectorAll('[data-open-help]').forEach(function (helpBtn) {
      helpBtn.addEventListener('click', function () {
        openFullHelpPage();
        setStatus('Открыт полный гайд по настройкам Forum+');
      });
    });

    onRootClick(tourCard, '[data-tour-guide]', function () {
      openFullHelpPage();
      finishOnboarding();
      setStatus('Открыт полный гайд по настройкам Forum+');
    });

    onRootClick(tourCard, '[data-tour-prev]', function () {
      if (currentTourIdx > 0) {
        renderTourStep(currentTourIdx - 1);
      }
    });

    onRootClick(tourCard, '[data-tour-next]', function () {
      if (currentTourIdx < tourSteps.length - 1) {
        renderTourStep(currentTourIdx + 1);
      } else {
        finishOnboarding();
        setStatus('Инструкция пройдена — приятного общения!');
      }
    });

    onRootClick(tourCard, '[data-tour-skip]', function () {
      finishOnboarding();
    });

    // SPA history listeners for thread switching & bookmarks/history bar
    if (!window.__FORUM_PLUS_SPA_HOOKED) {
      window.__FORUM_PLUS_SPA_HOOKED = true;
      var origPushState = window.history.pushState;
      if (typeof origPushState === 'function') {
        window.history.pushState = function () {
          var res = origPushState.apply(this, arguments);
          jumpMatchIndex = -1;
          schedulePostEnhancements(false);
          return res;
        };
      }
      window.addEventListener('popstate', function () {
        jumpMatchIndex = -1;
        schedulePostEnhancements(false);
      });
    }


    // Multi-tab / external storage sync
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged &&
          typeof chrome.storage.onChanged.addListener === 'function') {
        chrome.storage.onChanged.addListener(function (changes, area) {
          if (area === 'local' && changes[GLOBAL_ENABLED_KEY] && !isSelfStorageWrite(area, GLOBAL_ENABLED_KEY, changes)) {
            globalEnabled = changes[GLOBAL_ENABLED_KEY].newValue !== false;
            if (!globalEnabled) {
              clearHoveredPostHighlight();
              var hc = document.getElementById('forumplus-hover-card');
              if (hc) hc.hidden = true;
            }
            syncForumThemeRoot();
            syncLauncherAndPanelLayout();
            applyPostEnhancements(true);
            if (typeof syncProfileEnhancementsHook === 'function') {
              syncProfileEnhancementsHook(true);
            }
          }
          if (area === 'local' && changes[ONBOARDING_KEY] && !isSelfStorageWrite(area, ONBOARDING_KEY, changes) &&
              changes[ONBOARDING_KEY].newValue === true) {
            startOnboardingGuide();
          }
          if (area === 'local' && changes[SEEN_BADGES_KEY] && !isSelfStorageWrite(area, SEEN_BADGES_KEY, changes)) {
            seenFeaturesSet = new Set(core.normalizeSeenFeatures(changes[SEEN_BADGES_KEY].newValue));
            syncNewFeatureBadges();
            syncDiscussionHeroBar(true);
            applyPostEnhancements(false);
          }
          if (area === 'local' && changes[THREADS_DATA_KEY] && !isSelfStorageWrite(area, THREADS_DATA_KEY, changes)) {
            var td = changes[THREADS_DATA_KEY].newValue || {};
            threadsData = {
              bookmarks: core.normalizeThreadRecords(td.bookmarks, 40),
              postBookmarks: core.normalizePostBookmarks(td.postBookmarks, 100),
              personalPins: core.normalizeThreadRecords(td.personalPins, 30),
              history: core.normalizeThreadRecords(td.history, 25),
              readKeys: core.normalizeReadKeys(td.readKeys, 200),
              stats: {
                totalOpens: core.clampNumber(td.stats && td.stats.totalOpens, 0, 1000000, 0)
              }
            };
            renderThreadsList();
            if (typeof syncBookmarksFeedModalHook === 'function') {
              syncBookmarksFeedModalHook();
            }
            if (typeof syncStatsUiHook === 'function') {
              syncStatsUiHook();
            }
            syncDiscussionHeroBar(true);
            applyPostEnhancements(false);
          }
          if (area === 'local' && changes[USER_PROFILE_CACHE_KEY] && !isSelfStorageWrite(area, USER_PROFILE_CACHE_KEY, changes)) {
            userProfileCache = typeof core.pruneUserProfileCacheMap === 'function'
              ? core.pruneUserProfileCacheMap(changes[USER_PROFILE_CACHE_KEY].newValue, Date.now())
              : {};
            if (typeof syncThreadAvatarsHook === 'function') {
              syncThreadAvatarsHook();
            }
            if (typeof syncProfileCacheStatsHook === 'function') {
              syncProfileCacheStatsHook();
            }
          }
          if (area !== 'local' && !(area === 'sync' && settings.ui.cloudSyncEnabled)) {
            return;
          }
          var dirty = false;
          if (changes[SETTINGS_KEY] && !isSelfStorageWrite(area, SETTINGS_KEY, changes)) {
            settings = core.normalizeSettings(changes[SETTINGS_KEY].newValue);
            settings.enabled = true;
            dirty = true;
          }
          if (changes[GRADIENT_KEY] && !isSelfStorageWrite(area, GRADIENT_KEY, changes)) {
            gradient = core.normalizeGradient(changes[GRADIENT_KEY].newValue);
            dirty = true;
          }
          if (changes[PRESET_KEY] && !isSelfStorageWrite(area, PRESET_KEY, changes)) {
            presets = core.normalizePresetsArray(changes[PRESET_KEY].newValue);
            refreshPresets();
          }
          if (dirty) {
            syncForumThemeRoot();
            syncUiControls();
            syncGradientControls();
            renderColorControls();
            applyPostEnhancements(false);
            if (typeof syncProfileEnhancementsHook === 'function') {
              syncProfileEnhancementsHook(true);
            }
          }
        });
      }
    } catch (_error) {
      // ignore outside extension storage
    }

    syncPanelUiAfterSyncHook = function () {
      if (!panel || !panel.classList.contains('open')) return;
      syncUiControls();
      syncGradientControls();
      renderColorControls();
      refreshPresets();
    };

    // Expose safe toggle hook for sandbox button
    window.__FORUM_PLUS_TOGGLE_PANEL = togglePanel;
  }

  // Fast non-blocking boot: apply local settings immediately without awaiting network/sync storage
  safeStorageGet([SETTINGS_KEY, GRADIENT_KEY, PRESET_KEY, ONBOARDING_KEY, THREADS_DATA_KEY, SEEN_BADGES_KEY, GLOBAL_ENABLED_KEY, USER_PROFILE_CACHE_KEY], 'local').then(function (localData) {
    var hasLocal = Boolean(localData && localData[SETTINGS_KEY]);
    globalEnabled = (localData && Object.prototype.hasOwnProperty.call(localData, GLOBAL_ENABLED_KEY))
      ? localData[GLOBAL_ENABLED_KEY] !== false
      : true;
    settings = core.normalizeSettings(localData && localData[SETTINGS_KEY]);
    settings.enabled = true;
    gradient = core.normalizeGradient(localData && localData[GRADIENT_KEY]);
    presets = core.normalizePresetsArray(localData && localData[PRESET_KEY]);
    userProfileCache = typeof core.pruneUserProfileCacheMap === 'function'
      ? core.pruneUserProfileCacheMap(localData && localData[USER_PROFILE_CACHE_KEY], Date.now())
      : {};
