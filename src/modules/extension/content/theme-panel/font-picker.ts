// @ts-nocheck
// Список шрифтов и окно предпросмотра при наведении (`openFontPopover`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Font family selector + live "Теперь текст выглядит так" preview popup + On-demand Font Catalog
var BUILTIN_FONT_OPTIONS = Array.isArray(core.FONT_OPTIONS) && core.FONT_OPTIONS.length
  ? core.FONT_OPTIONS
  : [
      { id: 'system', label: 'Системный (по умолчанию)', category: 'UI' },
      { id: 'arial', label: 'Arial (классический)', category: 'Без засечек' },
      { id: 'trebuchet', label: 'Trebuchet MS (мягкий)', category: 'Без засечек' },
      { id: 'tahoma', label: 'Tahoma (чёткий UI)', category: 'Без засечек' },
      { id: 'verdana', label: 'Verdana (широкий)', category: 'Без засечек' },
      { id: 'inter', label: 'Inter / Sans (современный)', category: 'Без засечек' },
      { id: 'georgia', label: 'Georgia (книжный)', category: 'С засечками' },
      { id: 'times', label: 'Times New Roman (газетный)', category: 'С засечками' },
      { id: 'palatino', label: 'Palatino (литературный)', category: 'С засечками' },
      { id: 'jetbrains', label: 'JetBrains Mono / Consolas (моно)', category: 'Моноширинный' },
      { id: 'courier', label: 'Courier New (машинопись)', category: 'Моноширинный' },
      { id: 'comic', label: 'Comic Sans MS (свободный)', category: 'Рукописный' },
      { id: 'impact', label: 'Impact (жирный акцент)', category: 'Акцентный' }
    ];
var fontSelect = panel.querySelector('[data-font-family]');
var fontTriggerBtn = panel.querySelector('[data-font-picker-trigger]');
var fontTriggerGlyph = panel.querySelector('[data-font-trigger-glyph]');
var fontTriggerName = panel.querySelector('[data-font-trigger-name]');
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
  localFonts.forEach(function (font, id) {
    if (!font.failed) list.push({ id: id, label: font.name, category: 'Свой шрифт' });
  });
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
  ensureLocalFontLoaded(targetId);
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
    fppSample.style.fontSize = ui.customPostFontSizeEnabled ? ui.postFontSize + 'px' : '';
    fppSample.style.lineHeight = String((ui.postLineHeight / 100).toFixed(2));
  }
  if (fppFontName) {
    fppFontName.textContent = meta.label;
  }
  if (fppMetrics) {
    var sizeLabel = ui.customPostFontSizeEnabled ? ui.postFontSize + ' px' : 'Размер форума';
    fppMetrics.textContent = sizeLabel + ' · интервал ' + (ui.postLineHeight / 100).toFixed(2);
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

var fontPickerInstalledKey = null;
var fontPickerActiveId = null;
function syncFontPickerUi() {
  var curId = settings.ui.postFontFamily;
  var meta = getFontOptionMeta(curId);
  var stack = core.getFontFamilyStack(curId);
  // Соседняя вкладка и откат записи меняют список без клика по карточке.
  var installedKey = settings.ui.installedCatalogFonts.join(',');
  if (fontPickerInstalledKey !== installedKey) {
    renderFontOptionsList();
    if (fontSelect) fontSelect.value = curId;
  }
  if (!fontCatalogModal.hidden && (fontPickerInstalledKey !== installedKey || fontPickerActiveId !== curId)) {
    renderFontCatalogCards();
  }
  fontPickerInstalledKey = installedKey;
  fontPickerActiveId = curId;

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
  function selectFont(ui) {
    var installed = ui.installedCatalogFonts;
    return {
      postFontFamily: fontId,
      installedCatalogFonts: isCatalog && !installed.includes(fontId) ? installed.concat(fontId) : installed
    };
  }
  if (isCatalog && !settings.ui.installedCatalogFonts.includes(fontId)) ensureCatalogFontLoaded(fontId);
  var nextUi = Object.assign({}, settings.ui, selectFont(settings.ui));
  settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
  var meta = getFontOptionMeta(settings.ui.postFontFamily);
  syncForumThemeRoot();
  syncUiControls();
  schedulePostEnhancements();
  saveStorage(null, isCatalog ? { editList: selectFont } : undefined);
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

var localFontFile = panel.querySelector('[data-local-font-file]');
var localFontImportBtn = panel.querySelector('[data-import-local-font]');
var localFontStatus = panel.querySelector('[data-local-font-status]');
var localFontList = panel.querySelector('[data-local-font-list]');

function renderLocalFontControls() {
  localFontList.replaceChildren();
  localFonts.forEach(function (font, id) {
    var row = document.createElement('div');
    row.className = 'fp-local-font-row';
    var name = document.createElement('span');
    name.textContent = font.name + (font.failed ? ' (не удалось открыть)' : '');
    var remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Удалить';
    remove.setAttribute('aria-label', 'Удалить шрифт ' + font.name);
    remove.addEventListener('click', async function () {
      remove.disabled = true;
      try {
        await removeLocalFont(id);
        if (settings.ui.postFontFamily === id) applySelectedFont('system');
        renderLocalFontControls();
        localFontStatus.textContent = 'Шрифт «' + font.name + '» удалён.';
        localFontImportBtn.focus({ preventScroll: true });
      } catch (error) {
        localFontStatus.textContent = error.message;
        remove.disabled = false;
      }
    });
    row.append(name, remove);
    localFontList.appendChild(row);
  });
  renderFontOptionsList();
  syncFontPickerUi();
}

if (localFontList) localFontListChangedHook = renderLocalFontControls;
localFontImportBtn?.addEventListener('click', function () { localFontFile?.click(); });
localFontFile?.addEventListener('change', async function () {
  var file = localFontFile.files[0];
  if (!file) return;
  localFontFile.value = '';
  localFontImportBtn.disabled = true;
  localFontStatus.textContent = 'Проверяем файл шрифта…';
  try {
    var id = await importLocalFont(file);
    applySelectedFont(id);
    renderLocalFontControls();
    localFontStatus.textContent = 'Шрифт «' + localFonts.get(id).name + '» сохранён и применён.';
  } catch (error) {
    localFontStatus.textContent = error.message;
  } finally {
    localFontImportBtn.disabled = false;
  }
});
loadStoredLocalFonts();
