        box.appendChild(b);
      });
    }

    function applyPreset(p) {
      if (!p || typeof p !== 'object') {
        return;
      }
      var nextUi = p.ui && typeof p.ui === 'object'
        ? Object.assign({}, settings.ui, p.ui)
        : settings.ui;

      settings = core.normalizeSettings(Object.assign({}, settings, {
        forumTheme: 'custom',
        customTheme: clone(p.theme),
        ui: nextUi,
        enabled: true
      }));
      gradient = core.normalizeGradient(p.gradient);
      syncForumThemeRoot();
      syncUiControls();
      syncGradientControls();
      applyPostEnhancements();
      saveStorage();
      renderColorControls();
      setStatus('Шаблон «' + (p.name || 'Без названия') + '» применён');
    }

    function switchTab(tab) {
      var safeTab = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(String(tab || '')) : String(tab || '');
      var viewExists = Boolean(panel.querySelector('[data-view="' + safeTab + '"]'));
      if (tabOrder.indexOf(tab) === -1 && !viewExists) {
        return;
      }
      if (tab !== 'look' && typeof closeFontPopover === 'function') {
        closeFontPopover();
      }
      activeTab = tab;
      var idx = primaryTabOrder.indexOf(tab);
      var pill = panel.querySelector('[data-tab-pill]');
      if (pill) {
        if (idx >= 0) {
          pill.classList.remove('is-hidden');
          pill.style.transform = 'translateX(' + (idx * 100) + '%)';
        } else {
          pill.classList.add('is-hidden');
        }
      }
      panel.querySelectorAll('[data-tab]').forEach(function (b) {
        b.setAttribute('aria-selected', String(b.dataset.tab === tab));
      });
      panel.querySelectorAll('[data-view]').forEach(function (v) {
        v.hidden = v.dataset.view !== tab;
      });
      if (tab === 'modules' && typeof syncModulesUiHook === 'function') {
        syncModulesUiHook();
      }
      if (tab === 'profiles' && typeof syncProfileCacheStatsHook === 'function') {
        syncProfileCacheStatsHook();
      }
      if (typeof syncCountdownTimerState === 'function') {
        syncCountdownTimerState();
      }
      if (typeof scheduleVisibleBadgeAutoSeen === 'function') {
        scheduleVisibleBadgeAutoSeen();
      }
    }

    function openPanel() {
      panel.classList.add('open');
      panel.setAttribute('aria-hidden', 'false');
      launch.setAttribute('aria-expanded', 'true');
      launch.classList.add('is-panel-open');
      switchTab('modules');
    }

    function closePanel() {
      if (typeof clearAllBadgeDwellTimers === 'function') {
        clearAllBadgeDwellTimers();
      }
      if (typeof closeColorPopover === 'function') {
        closeColorPopover();
      }
      if (typeof closeFontPopover === 'function') {
        closeFontPopover();
      }
      if (typeof hideFontPreviewPopup === 'function') {
        hideFontPreviewPopup();
      }
      panel.classList.remove('open');
      panel.setAttribute('aria-hidden', 'true');
      launch.setAttribute('aria-expanded', 'false');
      launch.classList.remove('is-panel-open');
      if (window.__FPP_PLUGIN_SYSTEM__ && typeof window.__FPP_PLUGIN_SYSTEM__.closeModulePanel === 'function') {
        window.__FPP_PLUGIN_SYSTEM__.closeModulePanel();
      }
      if (typeof syncCountdownTimerState === 'function') {
        syncCountdownTimerState();
      }
    }

    function togglePanel() {
      if (panel.classList.contains('open')) {
        closePanel();
      } else {
        openPanel();
      }
    }

    if (launch) launch.addEventListener('click', togglePanel);
    var closePanelBtn = panel.querySelector('[data-close]');
    if (closePanelBtn) closePanelBtn.addEventListener('click', closePanel);

    panel.querySelectorAll('[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () {
        switchTab(b.dataset.tab);
      });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (cpPopover && !cpPopover.hidden) {
          closeColorPopover();
          return;
        }
        if (typeof fontPopover !== 'undefined' && fontPopover && !fontPopover.hidden) {
          closeFontPopover();
          return;
        }
        if (fontPreviewPopup && !fontPreviewPopup.hidden) {
          hideFontPreviewPopup();
          return;
        }
        if (fontCatalogModal && !fontCatalogModal.hidden && typeof closeFontCatalogModal === 'function') {
          closeFontCatalogModal();
          return;
        }
        if (bookmarksFeedModal && !bookmarksFeedModal.hidden && typeof closeBookmarksFeedModal === 'function') {
          closeBookmarksFeedModal();
          return;
        }
        if (galleryModal && !galleryModal.hidden && typeof closeThreadGalleryModal === 'function') {
          closeThreadGalleryModal();
          return;
        }
        if (profileEditorModal && !profileEditorModal.hidden && typeof closeProfileEditorModal === 'function') {
          closeProfileEditorModal();
          return;
        }
        if (layoutEditorModal && !layoutEditorModal.hidden && typeof closeLayoutEditorModal === 'function') {
          closeLayoutEditorModal();
          return;
        }
        if (((onboardingOverlay && !onboardingOverlay.hidden) || (tourCard && !tourCard.hidden)) && typeof finishOnboardingHook === 'function') {
          finishOnboardingHook();
          return;
        }
        var modSideEl = document.getElementById('forumplus-plugin-side-panel');
        if (modSideEl && !modSideEl.hidden && window.__FPP_PLUGIN_SYSTEM__ && typeof window.__FPP_PLUGIN_SYSTEM__.closeModulePanel === 'function') {
          window.__FPP_PLUGIN_SYSTEM__.closeModulePanel();
          if (typeof syncModulesUiHook === 'function') syncModulesUiHook();
          return;
        }
        if (panel.classList.contains('open')) {
          closePanel();
          if (settings.ui.launcherVisible && launch) {
            launch.focus();
          }
          return;
        }
      }
      if (e.altKey && e.shiftKey && (e.code === 'KeyT' || (e.key && e.key.toLowerCase() === 't'))) {
        var el = document.activeElement;
        var tag = el && el.tagName ? el.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el && el.isContentEditable)) {
          return;
        }
        e.preventDefault();
        togglePanel();
      }
    });

    // Full-zone LMB drag for ALL sliders inside Forum+ panel (works anywhere on screen until mouse up)
    function updateRangeFromClientX(range, clientX) {
      var rect = range.getBoundingClientRect();
      if (!rect || rect.width <= 0) {
        return;
      }
      var pad = 9;
      var span = Math.max(1, rect.width - pad * 2);
      var ratio = Math.max(0, Math.min(1, (clientX - (rect.left + pad)) / span));
      var min = isFinite(Number(range.min)) ? Number(range.min) : 0;
      var max = isFinite(Number(range.max)) ? Number(range.max) : 100;
      if (max <= min) max = min + 100;
      var step = Number(range.step) > 0 ? Number(range.step) : 1;
      var raw = min + ratio * (max - min);
      var snapped = Math.round((raw - min) / step) * step + min;
      snapped = Math.max(min, Math.min(max, Number(snapped.toFixed(4))));
      var pct = ((snapped - min) / (max - min)) * 100;
      range.style.setProperty('--fp-pct', pct.toFixed(2) + '%');
      if (String(snapped) !== range.value) {
        range.value = String(snapped);
        range.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }

    panel.addEventListener('pointerdown', function (e) {
      var t = e.target;
      if (!t || !t.matches || !t.matches('input[type="range"]') || e.button !== 0) {
        return;
      }
      e.preventDefault();
      var activeRange = t;
      activeRange.classList.add('is-dragging');
      if (typeof activeRange.focus === 'function') {
        activeRange.focus();
      }
      updateRangeFromClientX(activeRange, e.clientX);

      var onMove = function (ev) {
        updateRangeFromClientX(activeRange, ev.clientX);
      };
      var onUp = function () {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
        activeRange.classList.remove('is-dragging');
        suppressOutsideCloseUntil = Date.now() + 220;
        activeRange.dispatchEvent(new Event('change', { bubbles: true }));
      };
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
    });

    panel.addEventListener('input', function (e) {
      var t = e.target;
      if (t && t.matches && t.matches('input[type="range"]')) {
        var min = isFinite(Number(t.min)) ? Number(t.min) : 0;
        var max = isFinite(Number(t.max)) ? Number(t.max) : 100;
        if (max > min) {
          var pct = Math.max(0, Math.min(100, ((Number(t.value) - min) / (max - min)) * 100));
          t.style.setProperty('--fp-pct', pct.toFixed(2) + '%');
        }
      }
    });

    // Non-closing custom Color Picker Popover (stays open after choosing colors until explicitly closed)
    var cpPopover = panel.querySelector('[data-cp-popover]');
    var cpTitle = panel.querySelector('[data-cp-title]');
    var cpSv = panel.querySelector('[data-cp-sv]');
    var cpSvDot = panel.querySelector('[data-cp-sv-dot]');
    var cpHueRange = panel.querySelector('[data-cp-hue]');
    var cpPreview = panel.querySelector('[data-cp-preview]');
    var cpHexInput = panel.querySelector('[data-cp-hex]');
    var cpTargetKey = null; // theme key ('bg', ...) or '__gradient__'
    var cpHsv = { h: 0, s: 100, v: 100 };

