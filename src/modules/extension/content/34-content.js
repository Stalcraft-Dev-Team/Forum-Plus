      if (fontTriggerCaret) {
        fontTriggerCaret.textContent = 'Скрыть ▴';
      }
      syncFontPickerUi();
      showFontPreviewPopup(settings.ui.postFontFamily, 'applied');
      if (typeof fontPopover.scrollIntoView === 'function') {
        fontPopover.scrollIntoView({ block: 'nearest' });
      }
      var activeOpt = fontListEl && fontListEl.querySelector('[aria-selected="true"]');
      if (activeOpt && typeof activeOpt.scrollIntoView === 'function') {
        activeOpt.scrollIntoView({ block: 'nearest' });
      }
    }

    renderFontOptionsList();
    syncFontPickerUi();

    if (fontTriggerBtn) {
      fontTriggerBtn.addEventListener('click', openFontPopover);
    }
    if (fontCloseBtn) {
      fontCloseBtn.addEventListener('click', closeFontPopover);
    }
    if (fontListEl) {
      fontListEl.addEventListener('mouseleave', function () {
        if (fontPopover && !fontPopover.hidden) {
          showFontPreviewPopup(settings.ui.postFontFamily, 'applied');
        }
      });
    }
    if (fppCloseBtn) {
      fppCloseBtn.addEventListener('click', hideFontPreviewPopup);
    }
    fontPreviewPopup.addEventListener('pointerenter', function () {
      fppHoveredSelf = true;
      clearFontPreviewTimer();
    });
    fontPreviewPopup.addEventListener('pointerleave', function () {
      fppHoveredSelf = false;
      if ((!fontPopover || fontPopover.hidden) && (!fontCatalogModal || fontCatalogModal.hidden)) {
        scheduleFontPreviewAutoHide();
      }
    });

    if (fontSelect) {
      fontSelect.addEventListener('change', function (e) {
        applySelectedFont(e.target.value);
      });
    }

    // On-demand Free Font Catalog Modal
    var fcSearchInput = fontCatalogModal.querySelector('[data-fc-search]');
    var fcCatsBox = fontCatalogModal.querySelector('[data-fc-cats]');
    var fcGrid = fontCatalogModal.querySelector('[data-fc-grid]');
    var fcCloseBtn = fontCatalogModal.querySelector('[data-fc-close]');
    var fcActiveCategory = 'Все';
    var fcSearchQuery = '';
    var fcCategories = ['Все', 'Без засечек', 'С засечками', 'Моноширинный', 'Рукописный', 'Акцентный'];

    function renderCatalogCategories() {
      if (!fcCatsBox) return;
      fcCatsBox.innerHTML = '';
      fcCategories.forEach(function (cat) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fp-fc-cat-btn';
        btn.textContent = cat;
        btn.setAttribute('aria-pressed', String(fcActiveCategory === cat));
        btn.addEventListener('click', function () {
          fcActiveCategory = cat;
          renderCatalogCategories();
          renderFontCatalogCards();
        });
        fcCatsBox.appendChild(btn);
      });
    }

    function installCatalogFont(fontId) {
      var catFont = typeof core.getCatalogFontById === 'function' ? core.getCatalogFontById(fontId) : null;
      if (!catFont) return;
      ensureCatalogFontLoaded(fontId);
      applySelectedFont(fontId);
      renderFontCatalogCards();
    }

    function removeCatalogFont(fontId) {
      var nextInstalled = (settings.ui.installedCatalogFonts || []).filter(function (id) {
        return id !== fontId;
      });
      var nextFont = settings.ui.postFontFamily === fontId ? 'system' : settings.ui.postFontFamily;
      var nextUi = Object.assign({}, settings.ui, {
        installedCatalogFonts: nextInstalled,
        postFontFamily: nextFont
      });
      settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
      unloadCatalogFont(fontId);
      renderFontOptionsList();
      syncForumThemeRoot();
      syncUiControls();
      schedulePostEnhancements();
      saveStorage();
      renderFontCatalogCards();
      setStatus('Шрифт удалён из памяти');
    }

    function renderFontCatalogCards() {
      if (!fcGrid) return;
      var catalog = Array.isArray(core.FREE_FONT_CATALOG) ? core.FREE_FONT_CATALOG : [];
      var installedSet = new Set(settings.ui.installedCatalogFonts || []);
      var query = fcSearchQuery.trim().toLowerCase();

      fcGrid.innerHTML = '';
      var matched = catalog.filter(function (item) {
        if (fcActiveCategory !== 'Все' && item.category !== fcActiveCategory) {
          return false;
        }
        if (query) {
          var hay = (item.name + ' ' + item.category + ' ' + item.desc).toLowerCase();
          return hay.indexOf(query) !== -1;
        }
        return true;
      });

      if (!matched.length) {
        var empty = document.createElement('div');
        empty.style.cssText = 'grid-column:1/-1;padding:24px;text-align:center;color:var(--fp-ext-muted);';
        empty.textContent = 'Ничего не найдено — попробуйте другой запрос или категорию.';
        fcGrid.appendChild(empty);
        return;
      }

      matched.forEach(function (item) {
        var isInstalled = installedSet.has(item.id);
        var isActive = settings.ui.postFontFamily === item.id;
        var isLoaded = isInstalled || catalogPreviewLoadedSet.has(item.id);

        var card = document.createElement('div');
        card.className = 'fp-fc-card' + (isInstalled ? ' is-installed' : '');

        var top = document.createElement('div');
        top.className = 'fp-fc-card-top';

        var title = document.createElement('span');
        title.className = 'fp-fc-name';
        title.textContent = item.name;
        if (isLoaded) {
          title.style.fontFamily = item.stack;
        }

        var badges = document.createElement('span');
        badges.className = 'fp-fc-badges';
        var catPill = document.createElement('span');
        catPill.className = 'fp-fc-pill';
        catPill.textContent = item.category;
        badges.appendChild(catPill);
        if (isActive) {
          var actPill = document.createElement('span');
          actPill.className = 'fp-fc-pill is-ok';
          actPill.textContent = 'Активен';
          badges.appendChild(actPill);
        } else if (isInstalled) {
          var instPill = document.createElement('span');
          instPill.className = 'fp-fc-pill is-ok';
          instPill.textContent = 'Установлен';
          badges.appendChild(instPill);
        }
        top.append(title, badges);

        var desc = document.createElement('div');
        desc.className = 'fp-fc-desc';
        desc.textContent = item.desc + ' (' + item.license + ')';

        var sample = document.createElement('div');
        sample.className = 'fp-fc-sample';
        sample.textContent = isLoaded
          ? 'В чащах юга жил бы цитрус? Аа Бб Вв 0123456789'
          : 'Нажмите «Предпросмотр» или «Установить» для загрузки';
        if (isLoaded) {
          sample.style.fontFamily = item.stack;
        } else {
          sample.style.color = 'var(--fp-ext-muted)';
          sample.style.fontSize = '11.5px';
        }

        var actions = document.createElement('div');
        actions.className = 'fp-fc-actions';

        var previewBtn = document.createElement('button');
        previewBtn.type = 'button';
        previewBtn.textContent = 'Предпросмотр';
        previewBtn.addEventListener('click', function () {
          catalogPreviewLoadedSet.add(item.id);
          ensureCatalogFontLoaded(item.id);
          renderFontCatalogCards();
          showFontPreviewPopup(item.id, isActive ? 'applied' : 'preview');
        });
        actions.appendChild(previewBtn);

        if (isInstalled) {
          var useBtn = document.createElement('button');
          useBtn.type = 'button';
          useBtn.className = 'fp-fc-install';
          useBtn.disabled = isActive;
          useBtn.textContent = isActive ? 'Применён' : 'Применить';
          useBtn.addEventListener('click', function () {
            applySelectedFont(item.id);
            renderFontCatalogCards();
          });

          var delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.textContent = 'Удалить';
          delBtn.addEventListener('click', function () {
            removeCatalogFont(item.id);
          });
          actions.append(useBtn, delBtn);
        } else {
          var instBtn = document.createElement('button');
          instBtn.type = 'button';
          instBtn.className = 'fp-fc-install';
          instBtn.textContent = 'Установить';
          instBtn.addEventListener('click', function () {
            installCatalogFont(item.id);
          });
          actions.appendChild(instBtn);
        }

        card.append(top, desc, sample, actions);
        fcGrid.appendChild(card);
      });
    }

    function openFontCatalogModal() {
      if (typeof closeFontPopover === 'function') {
        closeFontPopover();
      }
      if (typeof closeColorPopover === 'function') {
        closeColorPopover();
      }
      applyExtensionThemeAttrs();
      renderCatalogCategories();
      renderFontCatalogCards();
      fontCatalogModal.hidden = false;
      if (fcSearchInput) {
        fcSearchInput.focus();
      }
    }

    function closeFontCatalogModal() {
      fontCatalogModal.hidden = true;
      hideFontPreviewPopup();
    }

    panel.querySelectorAll('[data-open-font-catalog]').forEach(function (btn) {
      btn.addEventListener('click', openFontCatalogModal);
    });
    if (fcCloseBtn) {
      fcCloseBtn.addEventListener('click', closeFontCatalogModal);
    }
