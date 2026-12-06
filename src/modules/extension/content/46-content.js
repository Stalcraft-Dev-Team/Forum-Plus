    var panelScrollEl = panel.querySelector('.fp-scroll');
    var visibleBadgeObserver = typeof IntersectionObserver === 'function' && panelScrollEl
      ? new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            var fid = entry.target.getAttribute('data-new-target');
            if (!fid || seenFeaturesSet.has(fid)) return;
            var viewEl = entry.target.closest('.fp-view');
            var canAutoDismiss = panel.classList.contains('open') && (!viewEl || !viewEl.hidden) && entry.isIntersecting;
            if (canAutoDismiss) {
              if (!badgeDwellTimers[fid]) {
                badgeDwellTimers[fid] = window.setTimeout(function () {
                  delete badgeDwellTimers[fid];
                  if (panel.classList.contains('open') && (!viewEl || !viewEl.hidden)) {
                    markFeatureSeen(fid);
                  }
                }, 1200);
              }
            } else {
              clearBadgeDwellTimer(fid);
            }
          });
        }, { root: panelScrollEl, threshold: 0.55 })
      : null;

    if (visibleBadgeObserver) {
      panel.querySelectorAll('[data-new-target]').forEach(function (el) {
        visibleBadgeObserver.observe(el);
      });
    }

    function scheduleVisibleBadgeAutoSeen() {
      if (!panelScrollEl) return;
      var rootRect = panelScrollEl.getBoundingClientRect();
      panel.querySelectorAll('[data-new-target]').forEach(function (el) {
        var fid = el.getAttribute('data-new-target');
        if (!fid || seenFeaturesSet.has(fid)) return;
        var viewEl = el.closest('.fp-view');
        if (!panel.classList.contains('open') || (viewEl && viewEl.hidden)) {
          clearBadgeDwellTimer(fid);
          return;
        }
        var rect = el.getBoundingClientRect();
        var visible = rect.height > 0 && rect.bottom > rootRect.top + 12 && rect.top < rootRect.bottom - 12;
        if (visible) {
          if (!badgeDwellTimers[fid]) {
            badgeDwellTimers[fid] = window.setTimeout(function () {
              delete badgeDwellTimers[fid];
              if (panel.classList.contains('open') && (!viewEl || !viewEl.hidden)) {
                markFeatureSeen(fid);
              }
            }, 1200);
          }
        } else {
          clearBadgeDwellTimer(fid);
        }
      });
    }

    syncNewFeatureBadges();
    syncComposerHelpers();

    // #32 Anti-phishing link hover card (reply/mention hover uses native forum popup only)
    var hoverTargetEl = null;

    function hideHoverCard() {
      hoverTargetEl = null;
      if (!hoverCard) return;
      hoverCard.hidden = true;
      hoverCard.innerHTML = '';
    }

    function positionHoverCard(clientX, clientY) {
      if (!hoverCard) return;
      var cardW = Math.min(360, window.innerWidth - 24);
      var x = Math.max(12, Math.min(window.innerWidth - cardW - 12, clientX + 14));
      var y = clientY + 18;
      if (y + 160 > window.innerHeight) {
        y = Math.max(12, clientY - 150);
      }
      hoverCard.style.left = x + 'px';
      hoverCard.style.top = y + 'px';
    }

    document.addEventListener('pointerover', function (e) {
      var target = e.target && e.target.nodeType === 3 ? e.target.parentElement : e.target;
      if (!target || typeof target.closest !== 'function') return;

      if (!isForumPlusActive()) {
        if (hoverTargetEl || (hoverCard && !hoverCard.hidden)) hideHoverCard();
        return;
      }
      var postLink = settings.ui.safeLinksEnabled
        ? target.closest('.Post-body a[href]:not(.PostMention):not(.UserMention):not(.GroupMention)')
        : null;
      if (hoverCard && postLink && typeof core.inspectExternalLink === 'function') {
        var info = core.inspectExternalLink(postLink.getAttribute('href'), postLink.textContent, window.location.hostname);
        if (info && (info.isExternal || info.isMismatch)) {
          hoverTargetEl = postLink;
          applyExtensionThemeAttrs();
          hoverCard.innerHTML = '';
          var lHd = document.createElement('div');
          lHd.className = 'fp-hc-head';
          var lTitle = document.createElement('span');
          lTitle.className = 'fp-hc-author';
          lTitle.textContent = info.isMismatch ? 'Внимание: домен не совпадает' : 'Внешняя ссылка';
          var lHost = document.createElement('span');
          lHost.textContent = info.host;
          lHd.append(lTitle, lHost);
          var lBody = document.createElement('div');
          lBody.className = 'fp-hc-body';
          lBody.textContent = 'Ведёт на: ' + info.host;
          hoverCard.append(lHd, lBody);
          if (info.isMismatch) {
            var warn = document.createElement('div');
            warn.className = 'fp-hc-warn';
            warn.textContent = 'В тексте указан домен «' + info.claimedHost + '», но ссылка ведёт на «' + info.host + '»!';
            hoverCard.appendChild(warn);
          }
          positionHoverCard(e.clientX, e.clientY);
          hoverCard.hidden = false;
          return;
        }
      }

      if (hoverTargetEl && !hoverTargetEl.contains(target)) {
        hideHoverCard();
      }
    }, true);

    document.addEventListener('pointerout', function (e) {
      if (hoverTargetEl && (!e.relatedTarget || !hoverTargetEl.contains(e.relatedTarget))) {
        hideHoverCard();
      }
    }, true);

    // VIP, muted, keyword & stop-word lists
    panel.querySelectorAll('[data-user-list]').forEach(function (input) {
      input.addEventListener('input', function () {
        var key = input.dataset.userList;
        var limit = key === 'vipUsers' || key === 'highlightKeywords' ? 30 : key === 'feedStopWords' ? 40 : 50;
        var parsed = core.parseUserListInput(input.value, limit);
        var nextUi = Object.assign({}, settings.ui, { [key]: parsed });
        settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
        applyPostEnhancements(true);
        if (typeof syncStatsUiHook === 'function') syncStatsUiHook();
        saveStorage();
        var msg = key === 'feedStopWords'
          ? 'Стоп-слова обновлены'
          : key === 'highlightKeywords'
            ? 'Ключевые слова обновлены'
            : 'Список пользователей обновлён';
        setStatus(msg);
      });
    });

    // Appearance & Feature toggles / ranges / segmented controls
    panel.querySelectorAll('[data-ui-toggle]').forEach(function (input) {
      input.addEventListener('change', function () {
        var key = input.dataset.uiToggle;
        var nextUi = Object.assign({}, settings.ui, { [key]: input.checked });
        settings = core.normalizeSettings(Object.assign({}, settings, {
          ui: nextUi,
          highlightHoveredPost: key === 'hoverHighlight' ? input.checked : settings.highlightHoveredPost
        }));
        syncForumThemeRoot();
        syncUiControls();
        if ((key === 'gifAvatarFreezeOnHover' || key === 'threadCustomAvatarsEnabled') && !input.checked && typeof clearHoveredGifAvatarFreezeHook === 'function') {
          clearHoveredGifAvatarFreezeHook();
        }
        if (key === 'showUserNotes') {
          if (!input.checked) closeNotePopover();
          syncProfilePageEnhancements(false);
        }
        applyPostEnhancements(true);
        saveStorage();

        if (key === 'cloudSyncEnabled' && input.checked) {
          safeStorageGet([SETTINGS_KEY, GRADIENT_KEY, PRESET_KEY], 'sync').then(function (syncData) {
            if (syncData && syncData[SETTINGS_KEY]) {
              setStatus('Синхронизация включена и связана с Chrome Sync');
            } else {
              setStatus('Текущие настройки сохранены в Chrome Sync');
            }
          });
        } else {
          setStatus('Настройка обновлена');
        }
      });
    });

    panel.querySelectorAll('[data-ui-range]').forEach(function (range) {
      range.addEventListener('input', function () {
        var key = range.dataset.uiRange;
        var nextUi = Object.assign({}, settings.ui, { [key]: Number(range.value) });
        settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
        syncForumThemeRoot();
        syncUiControls();
        if (key === 'postFontSize' || key === 'postLineHeight') {
          showFontPreviewPopup(settings.ui.postFontFamily, 'metrics');
        }
        if (key === 'longPostMaxHeight' || key === 'postFontSize' || key === 'postLineHeight' || key === 'feedMaxWidth') {
          schedulePostEnhancements();
        }
        saveStorage();
      });
    });

    panel.querySelectorAll('[data-ui-seg]').forEach(function (group) {
      var key = group.dataset.uiSeg;
      group.querySelectorAll('[data-seg-val]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var nextUi = Object.assign({}, settings.ui, { [key]: btn.dataset.segVal });
          settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
          syncForumThemeRoot();
          syncUiControls();
          saveStorage();
          setStatus(key === 'rainFps' || key === 'liquidGlassMode' ? 'Настройка эффекта сохранена' : 'Расположение обновлено');
        });
      });
    });

    var resetUiBtn = panel.querySelector('[data-reset-ui]');
    if (resetUiBtn) {
      resetUiBtn.addEventListener('click', function () {
        settings = core.normalizeSettings(Object.assign({}, settings, {
          highlightHoveredPost: core.DEFAULT_UI_CONFIG.hoverHighlight,
          ui: clone(core.DEFAULT_UI_CONFIG)
        }));
        syncForumThemeRoot();
        syncUiControls();
        applyPostEnhancements();
        saveStorage();
        setStatus('Вид и функции сброшены к стандарту');
      });
    }

    var randomThemeBtn = panel.querySelector('[data-random]');
    if (randomThemeBtn) {
      randomThemeBtn.addEventListener('click', function () {
      var h = Math.floor(Math.random() * 360);
      var s = 44 + Math.floor(Math.random() * 28);
      var l = 14 + Math.floor(Math.random() * 14);
      var bg = core.hslToHex(h, s, l);
      var surface = core.hslToHex(h, Math.max(18, s - 8), Math.min(l + 8, 38));
      var text = core.hslToHex(h, 12, 94);
      var accent = core.hslToHex((h + 35 + Math.floor(Math.random() * 85)) % 360, 76, 62);

      settings = core.normalizeSettings(Object.assign({}, settings, {
        forumTheme: 'custom',
        enabled: true,
        customTheme: {
          bg: bg,
          surface: surface,
          text: text,
          accent: accent,
          header: core.mixHexColors(bg, '#000000', 0.2),
          control: core.mixHexColors(surface, text, 0.12),
          border: core.mixHexColors(surface, text, 0.2),
          muted: core.mixHexColors(text, bg, 0.44)
        }
      }));
      gradient = core.normalizeGradient({
        enabled: true,
        color: core.hslToHex((h + 68) % 360, 58, Math.min(l + 22, 52)),
        angle: 95 + Math.floor(Math.random() * 170),
        intensity: 55 + Math.floor(Math.random() * 35)
      });

      syncForumThemeRoot();
      syncLauncherAndPanelLayout();
      syncGradientControls();
      saveStorage();
      renderColorControls();
      setStatus('Случайная тема создана');
      });
    }

