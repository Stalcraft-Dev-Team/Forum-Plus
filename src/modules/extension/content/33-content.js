    var fontTriggerCaret = panel.querySelector('[data-font-trigger-caret]');
    var fontPopover = panel.querySelector('[data-font-popover]');
    var fontListEl = panel.querySelector('[data-font-list]');
    var fontCloseBtn = panel.querySelector('[data-font-close]');

    var fppBadge = fontPreviewPopup.querySelector('[data-fpp-badge]');
    var fppFontName = fontPreviewPopup.querySelector('[data-fpp-font-name]');
    var fppMetrics = fontPreviewPopup.querySelector('[data-fpp-metrics]');
    var fppSample = fontPreviewPopup.querySelector('[data-fpp-sample]');
    var fppHint = fontPreviewPopup.querySelector('[data-fpp-hint]');
    var fppCloseBtn = fontPreviewPopup.querySelector('[data-fpp-close]');
    var fppAutoHideTimer = null;
    var fppHoveredSelf = false;
    var activePreviewFontId = settings.ui.postFontFamily;
    var activePreviewMode = 'applied';

    function getAllPickerFonts() {
      var list = BUILTIN_FONT_OPTIONS.slice();
      var installed = Array.isArray(settings.ui.installedCatalogFonts) ? settings.ui.installedCatalogFonts : [];
      for (var i = 0; i < installed.length; i++) {
        var catFont = typeof core.getCatalogFontById === 'function' ? core.getCatalogFontById(installed[i]) : null;
        if (catFont) {
          list.push({
            id: catFont.id,
            label: catFont.name + ' (из каталога)',
            category: catFont.category
          });
        }
      }
      return list;
    }

    function getFontOptionMeta(id) {
      var list = getAllPickerFonts();
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          return list[i];
        }
      }
      var catFont = typeof core.getCatalogFontById === 'function' ? core.getCatalogFontById(id) : null;
      if (catFont) {
        return { id: catFont.id, label: catFont.name + ' (каталог)', category: catFont.category };
      }
      return BUILTIN_FONT_OPTIONS[0];
    }

    function clearFontPreviewTimer() {
      if (fppAutoHideTimer !== null) {
        window.clearTimeout(fppAutoHideTimer);
        fppAutoHideTimer = null;
      }
    }

    function hideFontPreviewPopup() {
      clearFontPreviewTimer();
      fontPreviewPopup.classList.remove('is-open');
      fontPreviewPopup.hidden = true;
    }

    function scheduleFontPreviewAutoHide() {
      clearFontPreviewTimer();
      if ((fontPopover && !fontPopover.hidden) || (fontCatalogModal && !fontCatalogModal.hidden) || fppHoveredSelf) {
        return;
      }
      fppAutoHideTimer = window.setTimeout(function () {
        fppAutoHideTimer = null;
        if ((!fontPopover || fontPopover.hidden) && (!fontCatalogModal || fontCatalogModal.hidden) && !fppHoveredSelf) {
          hideFontPreviewPopup();
        }
      }, 3200);
    }

    function showFontPreviewPopup(fontId, mode) {
      var targetId = fontId || settings.ui.postFontFamily;
      if (typeof core.getCatalogFontById === 'function' && core.getCatalogFontById(targetId)) {
        catalogPreviewLoadedSet.add(targetId);
        ensureCatalogFontLoaded(targetId);
      }
      var meta = getFontOptionMeta(targetId);
      var stack = core.getFontFamilyStack(targetId);
      var ui = settings.ui;

      activePreviewFontId = targetId;
      activePreviewMode = mode || (targetId === ui.postFontFamily ? 'applied' : 'preview');

      fontPreviewPopup.dataset.side = ui.panelSide === 'left' ? 'left' : 'right';
      if (fppSample) {
        fppSample.style.fontFamily = stack;
        fppSample.style.fontSize = ui.postFontSize + 'px';
        fppSample.style.lineHeight = String((ui.postLineHeight / 100).toFixed(2));
      }
      if (fppFontName) {
        fppFontName.textContent = meta.label;
      }
      if (fppMetrics) {
        fppMetrics.textContent = ui.postFontSize + ' px · интервал ' + (ui.postLineHeight / 100).toFixed(2);
      }
      if (fppBadge) {
        var isApplied = activePreviewMode === 'applied' || (activePreviewMode === 'metrics' && targetId === ui.postFontFamily);
        fppBadge.classList.toggle('is-applied', isApplied);
        if (activePreviewMode === 'preview') {
          fppBadge.textContent = 'Предпросмотр';
        } else if (activePreviewMode === 'metrics') {
          fppBadge.textContent = 'Обновлено';
        } else {
          fppBadge.textContent = 'Применено';
        }
      }
      if (fppHint) {
        if (activePreviewMode === 'preview') {
          fppHint.textContent = 'Нажмите на шрифт в списке или в каталоге, чтобы установить его для форума.';
        } else {
          fppHint.textContent = 'Настройки текста уже применены к форуму. Можно сравнивать другие шрифты.';
        }
      }

      fontPreviewPopup.hidden = false;
      fontPreviewPopup.classList.add('is-open');

      clearFontPreviewTimer();
      if ((!fontPopover || fontPopover.hidden) && (!fontCatalogModal || fontCatalogModal.hidden)) {
        scheduleFontPreviewAutoHide();
      }
    }

    function syncFontPickerUi() {
      var curId = settings.ui.postFontFamily;
      var meta = getFontOptionMeta(curId);
      var stack = core.getFontFamilyStack(curId);

      if (fontTriggerGlyph) {
        fontTriggerGlyph.style.fontFamily = stack;
      }
      if (fontTriggerName) {
        fontTriggerName.style.fontFamily = stack;
        fontTriggerName.textContent = meta.label;
      }
      if (fontListEl) {
        fontListEl.querySelectorAll('[data-font-opt]').forEach(function (btn) {
          btn.setAttribute('aria-selected', String(btn.dataset.fontOpt === curId));
        });
      }
      if (!fontPreviewPopup.hidden) {
        var displayId = (fontPopover && !fontPopover.hidden) ? activePreviewFontId : curId;
        showFontPreviewPopup(displayId, (fontPopover && !fontPopover.hidden) ? activePreviewMode : 'applied');
      }
    }

    function renderFontOptionsList() {
      if (!fontListEl) return;
      var list = getAllPickerFonts();
      fontListEl.innerHTML = '';
      if (fontSelect) {
        fontSelect.innerHTML = '';
      }
      list.forEach(function (opt) {
        if (fontSelect) {
          var selOpt = document.createElement('option');
          selOpt.value = opt.id;
          selOpt.textContent = opt.label;
          fontSelect.appendChild(selOpt);
        }

        var stack = core.getFontFamilyStack(opt.id);
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fp-font-option';
        btn.dataset.fontOpt = opt.id;
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', String(opt.id === settings.ui.postFontFamily));

        var main = document.createElement('span');
        main.className = 'fp-font-opt-main';

        var nameSpan = document.createElement('span');
        nameSpan.className = 'fp-font-opt-name';
        nameSpan.style.fontFamily = stack;
        nameSpan.textContent = opt.label;

        var catSpan = document.createElement('span');
        catSpan.className = 'fp-font-opt-cat';
        catSpan.textContent = opt.category;

        main.append(nameSpan, catSpan);

        var sampleSpan = document.createElement('span');
        sampleSpan.className = 'fp-font-opt-sample';
        sampleSpan.style.fontFamily = stack;
        sampleSpan.textContent = 'Аа Бб 123';

        btn.append(main, sampleSpan);

        btn.addEventListener('pointerenter', function () {
          showFontPreviewPopup(opt.id, opt.id === settings.ui.postFontFamily ? 'applied' : 'preview');
        });
        btn.addEventListener('focus', function () {
          showFontPreviewPopup(opt.id, opt.id === settings.ui.postFontFamily ? 'applied' : 'preview');
        });
        btn.addEventListener('click', function () {
          applySelectedFont(opt.id);
        });

        fontListEl.appendChild(btn);
      });
    }

    function applySelectedFont(fontId) {
      var isCatalog = typeof core.getCatalogFontById === 'function' && Boolean(core.getCatalogFontById(fontId));
      var nextInstalled = Array.isArray(settings.ui.installedCatalogFonts)
        ? settings.ui.installedCatalogFonts.slice()
        : [];
      if (isCatalog && nextInstalled.indexOf(fontId) === -1) {
        nextInstalled.push(fontId);
        ensureCatalogFontLoaded(fontId);
      }
      var nextUi = Object.assign({}, settings.ui, {
        postFontFamily: fontId,
        installedCatalogFonts: nextInstalled
      });
      settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
      var meta = getFontOptionMeta(settings.ui.postFontFamily);
      renderFontOptionsList();
      if (fontSelect) {
        fontSelect.value = settings.ui.postFontFamily;
      }
      syncForumThemeRoot();
      syncUiControls();
      schedulePostEnhancements();
      saveStorage();
      showFontPreviewPopup(settings.ui.postFontFamily, 'applied');
      setStatus('Шрифт «' + meta.label + '» применён');
    }

    function closeFontPopover() {
      if (fontPopover && !fontPopover.hidden) {
        fontPopover.hidden = true;
      }
      if (fontTriggerBtn) {
        fontTriggerBtn.setAttribute('aria-expanded', 'false');
      }
      if (fontTriggerCaret) {
        fontTriggerCaret.textContent = 'Выбрать ▾';
      }
      hideFontPreviewPopup();
    }

    function openFontPopover() {
      if (!fontPopover) return;
      if (typeof closeColorPopover === 'function') {
        closeColorPopover();
      }
      if (!fontPopover.hidden) {
        closeFontPopover();
        return;
      }
      renderFontOptionsList();
      fontPopover.hidden = false;
      if (fontTriggerBtn) {
        fontTriggerBtn.setAttribute('aria-expanded', 'true');
      }
