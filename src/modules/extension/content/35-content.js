    if (fcSearchInput) {
      fcSearchInput.addEventListener('input', function (e) {
        fcSearchQuery = e.target.value || '';
        renderFontCatalogCards();
      });
    }
    fontCatalogModal.addEventListener('click', function (e) {
      if (e.target === fontCatalogModal) {
        closeFontCatalogModal();
      }
    });

    // Extension Themes + New Year Mode + Jan 11 Countdown inside "Настройки" tab
    var extThemesGrid = panel.querySelector('[data-ext-themes]');
    var nyCountdownEl = panel.querySelector('[data-ny-countdown]');
    var nyCountdownLblEl = panel.querySelector('[data-ny-countdown-lbl]');
    var catalogCountEl = panel.querySelector('[data-catalog-count]');
    var nyCountdownInterval = null;

    function renderExtensionThemeCards() {
      if (!extThemesGrid) return;
      var themes = Array.isArray(core.EXTENSION_THEMES) ? core.EXTENSION_THEMES : [];
      var curId = settings.ui.extensionTheme || 'classic';
      extThemesGrid.innerHTML = '';

      themes.forEach(function (t) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fp-ext-theme-card';
        btn.setAttribute('aria-pressed', String(t.id === curId));

        var sw = document.createElement('span');
        sw.className = 'qr-swatch';
        (t.swatches || []).forEach(function (c) {
          var iEl = document.createElement('i');
          iEl.style.background = c;
          sw.appendChild(iEl);
        });

        var info = document.createElement('span');
        info.className = 'fp-ext-theme-info';
        var nEl = document.createElement('span');
        nEl.className = 'fp-ext-theme-name';
        nEl.textContent = t.name;
        var dEl = document.createElement('span');
        dEl.className = 'fp-ext-theme-desc';
        dEl.textContent = t.desc;
        info.append(nEl, dEl);

        btn.append(sw, info);
        if (t.id === curId) {
          var tag = document.createElement('span');
          tag.className = 'fp-ext-theme-tag';
          tag.textContent = 'Активна';
          btn.appendChild(tag);
        }

        btn.addEventListener('click', function () {
          var nextUi = Object.assign({}, settings.ui, { extensionTheme: t.id });
          settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
          syncForumThemeRoot();
          syncUiControls();
          saveStorage();
          setStatus('Тема расширения «' + t.name + '» включена');
        });

        extThemesGrid.appendChild(btn);
      });
    }

    function padTwo(n) {
      return n < 10 ? '0' + n : String(n);
    }

    function checkJan11AutoStop(cd) {
      if (!settings.ui.newYearMode || !settings.ui.newYearAutoStopJan11) {
        return false;
      }
      var info = cd || core.getNewYearCountdown();
      if (!info.isHolidaySeason || info.remainingMs <= 0) {
        toggleNewYearMode(false, true);
        return true;
      }
      return false;
    }

    function updateNewYearCountdownUi() {
      if (typeof core.getNewYearCountdown !== 'function') return;
      var cd = core.getNewYearCountdown();
      if (checkJan11AutoStop(cd)) {
        return;
      }
      if (nyCountdownLblEl) {
        nyCountdownLblEl.textContent = cd.isHolidaySeason
          ? ('До окончания новогоднего сезона (11 января ' + cd.targetYear + '):')
          : ('До следующего 11 января (' + cd.targetYear + '):');
      }
      if (nyCountdownEl) {
        nyCountdownEl.textContent =
          cd.days + ' дн. ' + padTwo(cd.hours) + ':' + padTwo(cd.minutes) + ':' + padTwo(cd.seconds);
      }
    }

    function syncCountdownTimerState() {
      var shouldRun = panel.classList.contains('open') && activeTab === 'settings';
      if (shouldRun && !nyCountdownInterval) {
        updateNewYearCountdownUi();
        nyCountdownInterval = window.setInterval(updateNewYearCountdownUi, 1000);
      } else if (!shouldRun && nyCountdownInterval) {
        window.clearInterval(nyCountdownInterval);
        nyCountdownInterval = null;
      }
    }

    function toggleNewYearMode(enable, silentAutoStop) {
      if (enable) {
        preNewYearSnapshot = {
          forumTheme: settings.forumTheme,
          customTheme: clone(settings.customTheme),
          gradient: clone(gradient),
          extensionTheme: settings.ui.extensionTheme
        };
        var nyForum = core.NEW_YEAR_FORUM_THEME ? clone(core.NEW_YEAR_FORUM_THEME) : clone(settings.customTheme);
        var nyGrad = core.NEW_YEAR_GRADIENT ? clone(core.NEW_YEAR_GRADIENT) : gradient;
        settings = core.normalizeSettings(Object.assign({}, settings, {
          enabled: true,
          forumTheme: 'custom',
          customTheme: nyForum,
          ui: Object.assign({}, settings.ui, {
            newYearMode: true,
            extensionTheme: 'newyear'
          })
        }));
        gradient = core.normalizeGradient(nyGrad);
      } else {
        var restoreExt = settings.ui.extensionTheme === 'newyear' ? 'classic' : settings.ui.extensionTheme;
        var nextForumTheme = settings.forumTheme;
        var nextCustom = clone(settings.customTheme);
        if (preNewYearSnapshot) {
          nextForumTheme = preNewYearSnapshot.forumTheme;
          nextCustom = clone(preNewYearSnapshot.customTheme);
          gradient = core.normalizeGradient(preNewYearSnapshot.gradient);
          restoreExt = preNewYearSnapshot.extensionTheme || 'classic';
          preNewYearSnapshot = null;
        }
        settings = core.normalizeSettings(Object.assign({}, settings, {
          forumTheme: nextForumTheme,
          customTheme: nextCustom,
          ui: Object.assign({}, settings.ui, {
            newYearMode: false,
            extensionTheme: restoreExt
          })
        }));
      }

      syncForumThemeRoot();
      syncUiControls();
      syncGradientControls();
      renderColorControls();
      saveStorage();
      if (silentAutoStop) {
        setStatus('Новогодний режим автоматически выключен (11 января)');
      } else {
        setStatus(enable ? 'Новогодний режим включён!' : 'Новогодний режим выключен');
      }
    }

    function syncNewYearAndSettingsUi() {
      var ui = settings.ui;
      panel.querySelectorAll('[data-ny-toggle]').forEach(function (inp) {
        var k = inp.dataset.nyToggle;
        if (k && Object.prototype.hasOwnProperty.call(ui, k)) {
          inp.checked = Boolean(ui[k]);
        }
      });
      if (catalogCountEl) {
        var cnt = Array.isArray(ui.installedCatalogFonts) ? ui.installedCatalogFonts.length : 0;
        catalogCountEl.textContent = cnt + ' установлено';
      }
      var catalogTotal = Array.isArray(core.FREE_FONT_CATALOG) ? core.FREE_FONT_CATALOG.length : 0;
      panel.querySelectorAll('[data-catalog-total]').forEach(function (el) {
        el.textContent = String(catalogTotal);
      });
      var installedCount = Array.isArray(ui.installedCatalogFonts) ? ui.installedCatalogFonts.length : 0;
      panel.querySelectorAll('[data-catalog-count-inline]').forEach(function (el) {
        el.textContent = installedCount + ' уст. · Каталог →';
      });
      var fcTotalEl = fontCatalogModal.querySelector('[data-fc-total]');
      if (fcTotalEl) {
        fcTotalEl.textContent = catalogTotal + ' бесплатных шрифтов · установлено ' + installedCount;
      }
      renderExtensionThemeCards();
      updateNewYearCountdownUi();
    }

    syncNewYearUiHook = syncNewYearAndSettingsUi;

    panel.querySelectorAll('[data-ny-toggle]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var key = inp.dataset.nyToggle;
        if (key === 'newYearMode') {
          toggleNewYearMode(inp.checked, false);
          return;
        }
        var nextUi = Object.assign({}, settings.ui, { [key]: inp.checked });
        settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
        syncForumThemeRoot();
        syncUiControls();
        saveStorage();
        setStatus('Настройка новогоднего режима обновлена');
      });
    });

    var nyApplyThemeBtn = panel.querySelector('[data-ny-apply-theme]');
    if (nyApplyThemeBtn) {
      nyApplyThemeBtn.addEventListener('click', function () {
        toggleNewYearMode(true, false);
      });
    }

    var restartObBtn = panel.querySelector('[data-restart-onboarding]');
    if (restartObBtn) {
      restartObBtn.addEventListener('click', function () {
        closePanel();
        if (typeof startOnboardingGuideHook === 'function') {
          startOnboardingGuideHook();
        }
      });
    }

    renderExtensionThemeCards();
    updateNewYearCountdownUi();

    // Ambient background effect buttons (#36) — up to 2 simultaneous effects
    var ambientGridEl = panel.querySelector('[data-ambient-effects]');
    if (ambientGridEl && Array.isArray(core.AMBIENT_EFFECTS)) {
      var ambLabelMap = {};
      var initActiveAmb = typeof core.normalizeAmbientEffectsList === 'function'
        ? core.normalizeAmbientEffectsList(settings.ui.ambientEffects, settings.ui.ambientEffect)
        : [];
      ambientGridEl.innerHTML = '';
      core.AMBIENT_EFFECTS.forEach(function (eff) {
        ambLabelMap[eff.id] = eff.label;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-ambient-effect', eff.id);
        var pressed = eff.id === 'none' ? initActiveAmb.length === 0 : initActiveAmb.indexOf(eff.id) !== -1;
        btn.setAttribute('aria-pressed', String(pressed));
        btn.textContent = eff.label;
        if (eff.loadHint) {
          var loadHint = document.createElement('span');
          loadHint.className = 'fp-ambient-load';
          loadHint.textContent = eff.loadHint;
          btn.appendChild(loadHint);
        }
        btn.addEventListener('click', function () {
          var current = typeof core.normalizeAmbientEffectsList === 'function'
            ? core.normalizeAmbientEffectsList(settings.ui.ambientEffects, settings.ui.ambientEffect)
            : [];
          var next;
          if (eff.id === 'none') {
            next = [];
          } else {
            var idx = current.indexOf(eff.id);
            if (idx !== -1) {
              next = current.filter(function (id) { return id !== eff.id; });
            } else if (current.length < 2) {
              next = current.concat([eff.id]);
            } else {
              next = [current[1], eff.id];
            }
          }
          var nextUi = Object.assign({}, settings.ui, {
            ambientEffects: next,
            ambientEffect: next[0] || 'none'
          });
          settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
          syncForumThemeRoot();
          syncUiControls();
          saveStorage();
          if (next.length === 0) {
            setStatus('Фоновые эффекты выключены');
          } else {
            setStatus('Эффекты (' + next.length + '/2): ' + next.map(function (id) { return ambLabelMap[id] || id; }).join(' + '));
          }
        });
        ambientGridEl.appendChild(btn);
      });
    }

    // #11 Private Author Notes popover & panel manager
    var notesListEl = panel.querySelector('[data-notes-list]');
    var npTitle = notePopover.querySelector('[data-np-title]');
    var npInput = notePopover.querySelector('[data-np-input]');
    var npSaveBtn = notePopover.querySelector('[data-np-save]');
