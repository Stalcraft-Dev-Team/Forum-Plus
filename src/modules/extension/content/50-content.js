    void initThreadSnoozes();
    var rawThreads = (localData && localData[THREADS_DATA_KEY]) || {};
    threadsData = {
      bookmarks: core.normalizeThreadRecords(rawThreads.bookmarks, 40),
      postBookmarks: core.normalizePostBookmarks(rawThreads.postBookmarks, 100),
      personalPins: core.normalizeThreadRecords(rawThreads.personalPins, 30),
      history: core.normalizeThreadRecords(rawThreads.history, 25),
      readKeys: core.normalizeReadKeys(rawThreads.readKeys, 200),
      stats: {
        totalOpens: core.clampNumber(rawThreads.stats && rawThreads.stats.totalOpens, 0, 1000000, 0)
      }
    };
    seenFeaturesSet = new Set(core.normalizeSeenFeatures(localData && localData[SEEN_BADGES_KEY]));

    if (settings.ui.newYearMode && settings.ui.newYearAutoStopJan11) {
      var cdInit = core.getNewYearCountdown();
      if (!cdInit.isHolidaySeason || cdInit.remainingMs <= 0) {
        settings.ui.newYearMode = false;
        if (settings.ui.extensionTheme === 'newyear') {
          settings.ui.extensionTheme = 'classic';
        }
        safeStorageSet({ [SETTINGS_KEY]: settings }, 'local');
      }
    }

    syncForumThemeRoot();
    mountThemeEditor();
    if (window.__FPP_PLUGIN_SYSTEM__ && typeof window.__FPP_PLUGIN_SYSTEM__.initAll === 'function') {
      window.__FPP_PLUGIN_SYSTEM__.initAll({
        anchorPanel: document.getElementById('exbo-qr-theme-panel'),
        onStatus: function (msg) {
          var statusEl = document.querySelector('#exbo-qr-theme-panel [data-status]');
          if (statusEl && msg) statusEl.textContent = msg;
        }
      }).then(function () {
        if (typeof syncModulesUiHook === 'function') syncModulesUiHook();
      }).catch(function () {});
    }
    if (typeof syncGlobalToggleUiHook === 'function') {
      syncGlobalToggleUiHook();
    }
    if (typeof syncBadgesUiHook === 'function') {
      syncBadgesUiHook();
    }
    applyPostEnhancements(false);
    if (typeof syncProfileEnhancementsHook === 'function') {
      syncProfileEnhancementsHook(true);
      [140, 480].forEach(function (delayMs) {
        window.setTimeout(function () {
          if (isForumPlusActive() && typeof syncProfileEnhancementsHook === 'function') {
            syncProfileEnhancementsHook(true);
          }
        }, delayMs);
      });
    }
    if (localData && localData[ONBOARDING_KEY] === true && typeof startOnboardingGuideHook === 'function') {
      startOnboardingGuideHook();
    }
    if (extensionStorageUnavailable) {
      showStorageUnavailable();
    }

    // A fresh device may restore settings from an opted-in browser profile.
    if (settings.ui.cloudSyncEnabled || !hasLocal) {
      safeStorageGet([SETTINGS_KEY, GRADIENT_KEY, PRESET_KEY], 'sync').then(function (syncData) {
        if (!syncData || !syncData[SETTINGS_KEY]) {
          return;
        }
        var synced = core.normalizeSettings(syncData[SETTINGS_KEY]);
        if (synced.ui.cloudSyncEnabled || settings.ui.cloudSyncEnabled) {
          // Preserve local data:image background if present on this device
          if (!synced.ui.bgImageUrl && settings.ui.bgImageUrl && settings.ui.bgImageUrl.indexOf('data:') === 0) {
            synced.ui.bgImageUrl = settings.ui.bgImageUrl;
            synced.ui.bgImageEnabled = settings.ui.bgImageEnabled;
          }
          settings = synced;
          settings.enabled = true;
          if (syncData[GRADIENT_KEY]) {
            gradient = core.normalizeGradient(syncData[GRADIENT_KEY]);
          }
          if (Array.isArray(syncData[PRESET_KEY])) {
            presets = core.normalizePresetsArray(syncData[PRESET_KEY]);
          }
          syncForumThemeRoot();
          if (typeof syncGlobalToggleUiHook === 'function') {
            syncGlobalToggleUiHook();
          }
          if (typeof syncPanelUiAfterSyncHook === 'function') {
            syncPanelUiAfterSyncHook();
          }
          applyPostEnhancements(false);
          if (typeof syncProfileEnhancementsHook === 'function') {
            syncProfileEnhancementsHook(true);
          }
          safeStorageSet({
            [SETTINGS_KEY]: settings,
            [GRADIENT_KEY]: gradient,
            [PRESET_KEY]: presets
          }, 'local');
        }
      }).catch(function () {});
    }
  }).catch(function () {
    settings = core.normalizeSettings(null);
    settings.enabled = true;
    gradient = core.normalizeGradient(null);
    syncForumThemeRoot();
    mountThemeEditor();
    applyPostEnhancements(false);
    showStorageUnavailable();
  });
})();
