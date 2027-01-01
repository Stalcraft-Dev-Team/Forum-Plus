// @ts-nocheck
// Цвета, градиент, пользовательские и встроенные темы (`updateColor`, `applyPreset`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function syncGradientControls() {
  var gradCheck = panel.querySelector('[data-gradient]');
  if (gradCheck) gradCheck.checked = Boolean(gradient.enabled);
  var gradBtn = panel.querySelector('[data-gradient-color]');
  if (gradBtn) {
    gradBtn.style.background = gradient.color;
    gradBtn.dataset.value = gradient.color;
  }
  var angleRange = panel.querySelector('[data-gradient-angle]');
  var intRange = panel.querySelector('[data-gradient-intensity]');
  if (angleRange) angleRange.value = String(gradient.angle);
  if (intRange) intRange.value = String(gradient.intensity);
  [angleRange, intRange].forEach(function (r) {
    if (!r) return;
    var min = Number(r.min) || 0;
    var max = Number(r.max) || 100;
    var pct = Math.max(0, Math.min(100, ((Number(r.value) - min) / (max - min)) * 100));
    r.style.setProperty('--fp-pct', pct.toFixed(2) + '%');
  });

  var opacity = Math.max(0, Math.min(100, Number(gradient.intensity) || 0)) / 100;
  var base = getTheme().bg;
  var mixed = core.mixHexColors(base, gradient.color, opacity);
  var hexNode = panel.querySelector('[data-gradient-hex]');
  if (hexNode) hexNode.textContent = String(mixed).toUpperCase();
  var angleVal = panel.querySelector('[data-angle-value]');
  if (angleVal) angleVal.textContent = gradient.angle + '°';
  var intVal = panel.querySelector('[data-intensity-value]');
  if (intVal) intVal.textContent = gradient.intensity + '%';
}

function applyGradient(shouldSave, options) {
  syncForumThemeRoot();
  syncGradientControls();
  if (shouldSave !== false) {
    return saveStorage(null, options);
  }
}

var pendingColorWrites = 0;
var colorHistoryBatch = [];
function updateColor(key, value, record) {
  var custom = getTheme();
  var step = record === false ? null : { key: key, value: custom[key] };
  var undoBtn = panel.querySelector('[data-undo]');

  custom[key] = value;
  settings = core.normalizeSettings(Object.assign({}, settings, {
    forumTheme: 'custom',
    customTheme: custom,
    enabled: true
  }));

  syncForumThemeRoot();
  syncLauncherAndPanelLayout();

  var hsl = core.hexToHsl(value);
  var colorBtn = fields ? fields.querySelector('[data-color="' + key + '"]') : null;
  var hexInput = fields ? fields.querySelector('[data-hex="' + key + '"]') : null;
  if (colorBtn) {
    colorBtn.style.background = value;
    colorBtn.dataset.value = value;
  }
  if (hexInput && document.activeElement !== hexInput) {
    hexInput.value = value.toUpperCase();
  }

  [
    ['[data-hue', 'h', '°'],
    ['[data-sat', 's', '%'],
    ['[data-light', 'l', '%']
  ].forEach(function (spec) {
    var slider = fields ? fields.querySelector(spec[0] + '="' + key + '"]') : null;
    if (slider) {
      if (document.activeElement !== slider) {
        slider.value = String(hsl[spec[1]]);
      }
      var min = Number(slider.min) || 0;
      var max = Number(slider.max) || 100;
      var pct = Math.max(0, Math.min(100, ((Number(slider.value) - min) / (max - min)) * 100));
      slider.style.setProperty('--fp-pct', pct.toFixed(2) + '%');
    }
    var row = slider && slider.previousElementSibling;
    if (row) {
      var valNode = row.querySelector('[data-value]');
      if (valNode) valNode.textContent = hsl[spec[1]] + spec[2];
    }
  });

  // При потере порта ответ может прийти уже после следующей записи.
  // Применяем подтверждённые шаги в порядке ввода, не задерживая запись.
  var change = { step: step, value: value };
  colorHistoryBatch.push(change);
  pendingColorWrites++;
  if (undoBtn) undoBtn.disabled = true;
  var saving = applyGradient(true, {
    activateCustomTheme: true, themeColorKey: key, keepGradient: record === false, colorUndoStep: step
  });
  if (typeof syncOpenColorPopoverIfMatches === 'function') {
    syncOpenColorPopoverIfMatches(key, value);
  }
  saving.then(function (saved) {
    change.saved = saved;
    if (--pendingColorWrites) return;
    var last = colorHistoryBatch.at(-1);
    if (undoBtn) {
      colorHistoryBatch.forEach(function (edit) {
        if (!edit.saved) return;
        if (!edit.step) undoStack.pop();
        else if (edit.step.value !== edit.value) undoStack.push(edit.step);
      });
      if (undoStack.length > 20) undoStack.splice(0, undoStack.length - 20);
      undoBtn.disabled = !undoStack.length;
    }
    colorHistoryBatch.length = 0;
    if (!last.saved) setStatus(last.step ? 'Не удалось сохранить цвет' : 'Не удалось отменить изменение цвета. Повторите попытку.');
    else setStatus(last.step ? 'Цвет обновлён и сохранён' : 'Последнее изменение отменено');
  });
}

function renderColorControls() {
  if (!fields) return;
  var custom = getTheme();
  fields.innerHTML = '';
  Object.keys(labels).forEach(function (key) {
    var value = custom[key];
    var hsl = core.hexToHsl(value);
    var card = document.createElement('div');
    card.className = 'qr-color-card';
    card.innerHTML =
      '<div class="qr-color-row">' +
      '  <label>' + labels[key] + '</label>' +
      '  <button type="button" class="fp-swatch-btn" data-color="' + key + '" aria-label="Выбрать цвет: ' + labels[key] + '" aria-expanded="false"></button>' +
      '  <input type="text" data-hex="' + key + '" maxlength="7" aria-label="HEX ' + labels[key] + '">' +
      '</div>' +
      '<div class="qr-range-label"><span>Оттенок</span><span data-value="h">' + hsl.h + '°</span></div>' +
      '<input type="range" min="0" max="360" value="' + hsl.h + '" data-hue="' + key + '" aria-label="Оттенок ' + labels[key] + '">' +
      '<div class="qr-range-label"><span>Насыщенность</span><span data-value="s">' + hsl.s + '%</span></div>' +
      '<input type="range" min="0" max="100" value="' + hsl.s + '" data-sat="' + key + '" aria-label="Насыщенность ' + labels[key] + '">' +
      '<div class="qr-range-label"><span>Яркость</span><span data-value="l">' + hsl.l + '%</span></div>' +
      '<input type="range" min="0" max="100" value="' + hsl.l + '" data-light="' + key + '" aria-label="Яркость ' + labels[key] + '">';

    var swBtn = card.querySelector('[data-color]');
    if (swBtn) {
      swBtn.style.background = value;
      swBtn.dataset.value = value;
    }
    var hexField = card.querySelector('[data-hex]');
    if (hexField) hexField.value = value.toUpperCase();
    card.querySelectorAll('input[type="range"]').forEach(function (r) {
      var min = Number(r.min) || 0;
      var max = Number(r.max) || 100;
      var pct = Math.max(0, Math.min(100, ((Number(r.value) - min) / (max - min)) * 100));
      r.style.setProperty('--fp-pct', pct.toFixed(2) + '%');
    });
    fields.appendChild(card);
  });
}

function refreshPresets() {
  var box = panel.querySelector('[data-presets]');
  // По ссылке на список savePresetChange отличает свою правку от более новой.
  if (!Array.isArray(presets)) presets = [];
  else if (presets.length > 5) presets = presets.slice(0, 5);
  var countEl = panel.querySelector('[data-count]');
  if (countEl) countEl.textContent = presets.length + '/5';

  if (box) {
    box.innerHTML = '';
    presets.forEach(function (p, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'qr-preset';
      b.setAttribute('aria-pressed', String(selectedPreset === i));

      var sw = document.createElement('span');
      sw.className = 'qr-swatch';
      var colors = core.normalizeCustomTheme(p && p.theme);
      [colors.bg, colors.surface, colors.accent].forEach(function (c) {
        var s = document.createElement('i');
        s.style.background = c;
        sw.appendChild(s);
      });

      var n = document.createElement('span');
      n.className = 'qr-template-name';
      n.textContent = (p && p.name) || ('Шаблон ' + (i + 1));

      b.append(sw, n);
      b.addEventListener('click', function () {
        selectedPreset = i;
        applyPreset(p);
        refreshPresets();
      });
      box.appendChild(b);
    });
  }

  var hasSelection = selectedPreset >= 0 && Boolean(presets[selectedPreset]);
  var renameBtn = panel.querySelector('[data-rename]');
  if (renameBtn) renameBtn.disabled = !hasSelection;
  var deleteBtn = panel.querySelector('[data-delete]');
  if (deleteBtn) deleteBtn.disabled = !hasSelection;
}

function renderBuiltins() {
  var box = panel.querySelector('[data-builtins]');
  if (!box) return;
  box.innerHTML = '';
  builtins.forEach(function (p) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'qr-preset';

    var sw = document.createElement('span');
    sw.className = 'qr-swatch';
    [p.theme.bg, p.theme.surface, p.theme.accent].forEach(function (c) {
      var s = document.createElement('i');
      s.style.background = c;
      sw.appendChild(s);
    });

    var n = document.createElement('span');
    n.className = 'qr-template-name';
    n.textContent = p.name;

    b.append(sw, n);
    b.addEventListener('click', function () {
      settings = core.normalizeSettings(Object.assign({}, settings, {
        forumTheme: 'custom',
        customTheme: clone(p.theme),
        enabled: true
      }));
      gradient = core.normalizeGradient(p.gradient);
      syncForumThemeRoot();
      syncLauncherAndPanelLayout();
      syncGradientControls();
      saveStorage(null, { replaceTheme: true });
      renderColorControls();
      setStatus('Тема «' + p.name + '» применена');
    });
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
  saveStorage(null, { replaceTheme: true, themeUi: p.ui });
  renderColorControls();
  setStatus('Шаблон «' + (p.name || 'Без названия') + '» применён');
}
