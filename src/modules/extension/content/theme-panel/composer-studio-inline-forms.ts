// @ts-nocheck
// Боковая студия: позиция, цвета и инлайн-формы (`openComposerInlineForm`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var composerSideTab = 'preview';
var composerSideAlign = 'auto';
var composerSideFormMode = '';

function getComposerPanelLayout(composer) {
  var rect = composer.getBoundingClientRect();
  var vw = document.documentElement.clientWidth;
  var vh = document.documentElement.clientHeight;
  var margin = 12;
  var gap = 10;
  var headerReserve = 60;
  var minSideWidth = 300;
  var leftSpace = Math.floor(rect.left - margin - gap);
  var rightSpace = Math.floor(vw - rect.right - margin - gap);
  var canFlip = leftSpace >= minSideWidth && rightSpace >= minSideWidth;
  var alignment = canFlip && composerSideAlign !== 'auto'
    ? composerSideAlign
    : (rightSpace >= leftSpace ? 'right' : 'left');
  var sideSpace = alignment === 'left' ? leftSpace : rightSpace;
  var composerBottom = Math.min(vh - margin, Math.floor(rect.bottom));
  var previewBottom = Math.floor(Math.min(rect.top, vh - rect.height) - gap);
  var aboveSpace = previewBottom - headerReserve;
  var overlayWidth = Math.min(410, vw - margin * 2);

  if (!composer.classList.contains('fullScreen') && sideSpace >= minSideWidth && composerBottom - headerReserve >= 200) {
    var width = Math.min(410, sideSpace);
    var aboveWidth = Math.min(vw - margin * 2, Math.floor(rect.width));
    return {
      left: alignment === 'left' ? Math.floor(rect.left - gap - width) : Math.ceil(rect.right + gap),
      width: width,
      bottom: vh - composerBottom,
      maxHeight: Math.min(540, composerBottom - headerReserve),
      alignment: alignment,
      canFlip: canFlip,
      above: aboveSpace >= 128 && aboveWidth >= 120 ? {
        left: Math.max(margin, Math.min(vw - aboveWidth - margin, Math.floor(rect.left))),
        width: aboveWidth,
        bottom: vh - previewBottom,
        maxHeight: Math.min(520, aboveSpace)
      } : null
    };
  }

  if (aboveSpace >= 220) {
    return {
      left: Math.max(margin, Math.min(vw - overlayWidth - margin, Math.round((rect.left + rect.right - overlayWidth) / 2))),
      width: overlayWidth,
      bottom: vh - previewBottom,
      maxHeight: Math.min(420, aboveSpace)
    };
  }

  return {
    left: Math.round((vw - overlayWidth) / 2),
    width: overlayWidth,
    bottom: margin,
    maxHeight: Math.min(540, vh - margin * 2),
    overlay: true
  };
}

function positionComposerPanel(panel, layout) {
  panel.style.left = layout.left + 'px';
  panel.style.width = layout.width + 'px';
  panel.style.bottom = layout.bottom + 'px';
  panel.style.maxHeight = layout.maxHeight + 'px';
}

var COMPOSER_COLOR_SWATCHES = ['#ff5c5c', '#f59e0b', '#fbbf24', '#34d399', '#2dd4bf', '#38bdf8', '#818cf8', '#a78bfa', '#f472b6', '#e2e8f0'];

function getComposerSwatchBackground() {
  var rootStyle = window.getComputedStyle(document.documentElement);
  return core.parseColorInputToHex(rootStyle.getPropertyValue('--exbo-qr-theme-surface'), '')
    || core.parseColorInputToHex(rootStyle.getPropertyValue('--body-bg'), '')
    || (rootStyle.colorScheme === 'dark' ? '#182030' : '#ffffff');
}

function getReadableComposerSwatch(hex, background) {
  var targetRatio = 4.55;
  if (core.getContrastRatio(hex, background) >= targetRatio) return hex;
  var endpoint = core.getContrastRatio('#000000', background) >= core.getContrastRatio('#ffffff', background)
    ? '#000000' : '#ffffff';
  var low = 0;
  var high = 1;
  for (var i = 0; i < 8; i++) {
    var weight = (low + high) / 2;
    if (core.getContrastRatio(core.mixHexColors(hex, endpoint, weight), background) >= targetRatio) high = weight;
    else low = weight;
  }
  return core.mixHexColors(hex, endpoint, high);
}

function openComposerInlineForm(sideEl, mode) {
  var formEl = sideEl.querySelector('[data-cs-inline-form]');
  if (!formEl) return;
  if (composerSideFormMode === mode && !formEl.hidden) {
    composerSideFormMode = '';
    formEl.hidden = true;
    return;
  }
  composerSideFormMode = mode;
  formEl.hidden = false;
  formEl.innerHTML = '';

  if (mode === 'color') {
    var curAuto = typeof getComposerAutoGradState === 'function'
      ? getComposerAutoGradState()
      : { solidColor: '#38bdf8', enabled: false, mode: 'gradient' };
    var selectedHex = curAuto.solidColor || '#38bdf8';

    var box = document.createElement('div');
    box.className = 'fp-cs-grad-box';

    var row = document.createElement('div');
    row.className = 'fp-cs-color-row';

    var customColor = document.createElement('input');
    customColor.type = 'color';
    customColor.value = selectedHex;
    customColor.className = 'fp-cs-color-picker';
    customColor.title = 'Выбрать цвет текста';

    var hexInput = document.createElement('input');
    hexInput.type = 'text';
    hexInput.className = 'fp-cs-input fp-cs-grad-code';
    hexInput.value = selectedHex;
    hexInput.placeholder = '#38bdf8 / rgb(...)';
    hexInput.title = 'Поддерживается #HEX или rgb(R, G, B)';

    var setChosenColor = function (nextHex) {
      selectedHex = nextHex;
      customColor.value = nextHex;
      hexInput.value = nextHex;
      hexInput.classList.remove('is-invalid');
      if (typeof saveComposerAutoGradState === 'function') {
        saveComposerAutoGradState({ solidColor: nextHex });
      }
      if (typeof syncComposerAutoGradToolbarBtn === 'function') {
        syncComposerAutoGradToolbarBtn(sideEl);
      }
      var stNow = typeof getComposerAutoGradState === 'function' ? getComposerAutoGradState() : null;
      if (stNow && stNow.enabled && stNow.mode === 'solid') {
        syncComposerHelpers();
      }
    };

    var colorHint = document.createElement('div');
    colorHint.className = 'fp-cs-grad-hint';
    colorHint.setAttribute('role', 'status');
    var applySelectedColor = function (hex) {
      var active = findActiveAnyComposer();
      if (!active || !prepareComposerColorSelection(active.textarea, colorHint)) return;
      insertOrWrapComposerSelection(active.textarea, '[color=' + hex + ']', '[/color]', 'цветной текст');
      syncComposerHelpers();
    };
    var swatchBackground = getComposerSwatchBackground();
    COMPOSER_COLOR_SWATCHES.forEach(function (color) {
      var hex = getReadableComposerSwatch(color, swatchBackground);
      var sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'fp-cs-swatch';
      sw.style.background = hex;
      sw.title = hex;
      sw.addEventListener('click', function () {
        setChosenColor(hex);
        var stNow = typeof getComposerAutoGradState === 'function' ? getComposerAutoGradState() : null;
        if (!(stNow && stNow.enabled && stNow.mode === 'solid')) {
          applySelectedColor(hex);
        }
      });
      row.appendChild(sw);
    });

    customColor.addEventListener('input', function () {
      setChosenColor(customColor.value);
    });
    hexInput.addEventListener('input', function () {
      var parsed = typeof core.parseColorInputToHex === 'function'
        ? core.parseColorInputToHex(hexInput.value, '')
        : core.normalizeHexColor(hexInput.value, '');
      if (parsed) {
        selectedHex = parsed;
        customColor.value = parsed;
        hexInput.classList.remove('is-invalid');
        if (typeof saveComposerAutoGradState === 'function') {
          saveComposerAutoGradState({ solidColor: parsed });
        }
        if (typeof syncComposerAutoGradToolbarBtn === 'function') {
          syncComposerAutoGradToolbarBtn(sideEl);
        }
        var stNow = typeof getComposerAutoGradState === 'function' ? getComposerAutoGradState() : null;
        if (stNow && stNow.enabled && stNow.mode === 'solid') {
          syncComposerHelpers();
        }
      } else {
        hexInput.classList.add('is-invalid');
      }
    });

    var actionRow = document.createElement('div');
    actionRow.className = 'fp-cs-find-row';

    var applyCol = document.createElement('button');
    applyCol.type = 'button';
    applyCol.className = 'fp-composer-toggle';
    applyCol.textContent = 'К выделению';
    applyCol.title = 'Обернуть выделенный текст в [color=' + selectedHex + ']';
    applyCol.addEventListener('click', function () {
      applySelectedColor(selectedHex);
    });

    var autoSolidBtn = typeof createComposerAutoSolidToggleBtn === 'function'
      ? createComposerAutoSolidToggleBtn(function () { return selectedHex; }, sideEl)
      : null;

    var closeColorBtn = document.createElement('button');
    closeColorBtn.type = 'button';
    closeColorBtn.className = 'fp-composer-toggle';
    closeColorBtn.textContent = '✕';
    closeColorBtn.title = 'Свернуть';
    closeColorBtn.addEventListener('click', function () {
      formEl.hidden = true;
      composerSideFormMode = '';
    });

    actionRow.append(customColor, hexInput, applyCol);
    if (autoSolidBtn) actionRow.appendChild(autoSolidBtn);
    actionRow.appendChild(closeColorBtn);
    box.append(row, actionRow, colorHint);
    formEl.appendChild(box);
  } else if (mode === 'gradient') {
    if (typeof renderComposerGradientForm === 'function') {
      renderComposerGradientForm(formEl, sideEl);
    }
  } else if (mode === 'size') {
    var sizes = [
      { px: 10, label: '10px Микро' },
      { px: 11, label: '11px Мелкий' },
      { px: 14, label: '14px Обычный' },
      { px: 18, label: '18px Крупный' },
      { px: 22, label: '22px Заголовок' },
      { px: 28, label: '28px Баннер' }
    ];
    sizes.forEach(function (sz) {
      var sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'fp-cs-fmt-btn';
      sb.textContent = sz.label;
      sb.addEventListener('click', function () {
        var active = findActiveAnyComposer();
        if (active && active.textarea) {
          insertOrWrapComposerSelection(active.textarea, '[size=' + sz.px + ']', '[/size]', 'текст');
          syncComposerHelpers();
        }
        formEl.hidden = true;
        composerSideFormMode = '';
      });
      formEl.appendChild(sb);
    });
  } else if (mode === 'table') {
    var rIn = document.createElement('input');
    rIn.type = 'number';
    rIn.min = '2';
    rIn.max = '10';
    rIn.value = '3';
    rIn.className = 'fp-cs-input';
    rIn.title = 'Строк';
    var cIn = document.createElement('input');
    cIn.type = 'number';
    cIn.min = '2';
    cIn.max = '8';
    cIn.value = '3';
    cIn.className = 'fp-cs-input';
    cIn.title = 'Столбцов';
    var alSel = document.createElement('select');
    alSel.className = 'fp-cs-input';
    alSel.innerHTML = '<option value="left">Слева</option><option value="center">Центр</option><option value="right">Справа</option>';
    var okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'fp-composer-toggle';
    okBtn.textContent = 'Вставить таблицу';
    okBtn.addEventListener('click', function () {
      var tbl = buildComposerMarkdownTable(rIn.value, cIn.value, alSel.value);
      var active = findActiveAnyComposer();
      if (active && active.textarea) {
        insertOrWrapComposerSelection(active.textarea, tbl, '', '', true);
        syncComposerHelpers();
      }
      formEl.hidden = true;
      composerSideFormMode = '';
    });
    formEl.append(rIn, cIn, alSel, okBtn);
  } else if (typeof openComposerExtraInlineForm === 'function') {
    openComposerExtraInlineForm(formEl, sideEl, mode);
  }
}
