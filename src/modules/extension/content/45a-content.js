    // New feature (!) badge visibility, view-to-dismiss & persistence
    var badgeDwellTimers = {};

    function clearBadgeDwellTimer(featureId) {
      if (badgeDwellTimers[featureId]) {
        window.clearTimeout(badgeDwellTimers[featureId]);
        delete badgeDwellTimers[featureId];
      }
    }

    function clearAllBadgeDwellTimers() {
      Object.keys(badgeDwellTimers).forEach(function (id) {
        clearBadgeDwellTimer(id);
      });
    }

    function syncNewFeatureBadges() {
      document.querySelectorAll('[data-new-badge]').forEach(function (badgeEl) {
        var id = badgeEl.getAttribute('data-new-badge');
        badgeEl.hidden = Boolean(id && seenFeaturesSet.has(id));
      });
      var registry = core.NEW_FEATURE_BADGES || {};
      var unseenTabs = {};
      Object.keys(registry).forEach(function (fid) {
        if (!seenFeaturesSet.has(fid)) {
          var tabName = registry[fid] && registry[fid].tab;
          if (tabName) unseenTabs[tabName] = true;
        }
      });
      panel.querySelectorAll('[data-tab-bang]').forEach(function (tabBang) {
        var tabName = tabBang.getAttribute('data-tab-bang');
        tabBang.hidden = !unseenTabs[tabName];
      });
    }

    function markFeatureSeen(featureId) {
      if (!featureId || seenFeaturesSet.has(featureId)) {
        return;
      }
      seenFeaturesSet.add(featureId);
      clearBadgeDwellTimer(featureId);
      syncNewFeatureBadges();
      safeStorageSet({ [SEEN_BADGES_KEY]: Array.from(seenFeaturesSet) }, 'local');
    }

    syncBadgesUiHook = syncNewFeatureBadges;
    markFeatureSeenHook = markFeatureSeen;

    panel.querySelectorAll('[data-new-target]').forEach(function (targetEl) {
      var fid = targetEl.getAttribute('data-new-target');
      if (!fid) return;
      targetEl.addEventListener('click', function () {
        markFeatureSeen(fid);
      }, true);
      targetEl.addEventListener('change', function () {
        markFeatureSeen(fid);
      }, true);
      targetEl.addEventListener('focusin', function () {
        markFeatureSeen(fid);
      }, true);
      var hoverTimer = null;
      targetEl.addEventListener('pointerenter', function () {
        if (seenFeaturesSet.has(fid)) return;
        hoverTimer = window.setTimeout(function () {
          markFeatureSeen(fid);
        }, 550);
      });
      targetEl.addEventListener('pointerleave', function () {
        if (hoverTimer) {
          window.clearTimeout(hoverTimer);
          hoverTimer = null;
        }
      });
    });

