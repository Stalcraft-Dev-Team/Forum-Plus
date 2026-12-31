// @ts-nocheck
// Постоянный авто-цвет и авто-градиент при написании сообщений (`getComposerAutoGradState`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var COMPOSER_AUTO_GRAD_STORAGE_KEY = 'forumplus_composer_grad_v1';
var composerAutoGradState = null;
var composerAutoGradRaw = null;
var composerAutoGradUnsaved = false;

window.addEventListener('storage', function (event) {
  if (event.key !== COMPOSER_AUTO_GRAD_STORAGE_KEY && event.key !== null) return;
  // Событие может относиться к правке, которую мы уже прочитали перед выбором набора.
  getComposerAutoGradState(true);
  var side = document.getElementById('forumplus-composer-side');
  if (side && side.isConnected) syncComposerAutoGradToolbarBtn(side);
});

function normalizeAutoGradColorsList(colorsInput, c1Fallback, c2Fallback) {
  if (typeof core.normalizeComposerGradientStops === 'function') {
    return core.normalizeComposerGradientStops(colorsInput, c1Fallback || '#38bdf8', c2Fallback || '#f472b6');
  }
  return ['#38bdf8', '#f472b6'];
}

function getComposerAutoGradState(refresh, readStatus) {
  if (composerAutoGradState && !refresh) return composerAutoGradState;
  var colors = ['#38bdf8', '#f472b6'];
  var solidColor = '#38bdf8';
  var mode = 'gradient';
  var enabled = false;
  try {
    var raw = window.localStorage.getItem(COMPOSER_AUTO_GRAD_STORAGE_KEY);
    // При смене набора сверяемся с диском на случай запаздывающего события storage.
    if (readStatus) readStatus.unsaved = composerAutoGradUnsaved && raw === composerAutoGradRaw;
    if (composerAutoGradState && raw === composerAutoGradRaw) return composerAutoGradState;
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        enabled = parsed.enabled === true;
        mode = parsed.mode === 'solid' ? 'solid' : 'gradient';
        if (typeof parsed.solidColor === 'string' && typeof core.parseColorInputToHex === 'function') {
          solidColor = core.parseColorInputToHex(parsed.solidColor, '#38bdf8');
        }
        if (Array.isArray(parsed.colors) && parsed.colors.length >= 2) {
          colors = normalizeAutoGradColorsList(parsed.colors);
        } else {
          colors = normalizeAutoGradColorsList([parsed.c1, parsed.c2]);
        }
      }
    }
    composerAutoGradRaw = raw;
    composerAutoGradUnsaved = false;
  } catch (_err) {
    if (readStatus) readStatus.failed = true;
    if (composerAutoGradState) return composerAutoGradState;
    if (readStatus) readStatus.noCachedPalette = true;
  }
  composerAutoGradState = {
    enabled: enabled,
    mode: mode,
    solidColor: solidColor,
    colors: colors,
    c1: colors[0],
    c2: colors[colors.length - 1]
  };
  return composerAutoGradState;
}

function saveComposerAutoGradState(patch) {
  var cur = getComposerAutoGradState();
  var nextColors = cur.colors.slice();
  if (patch && Array.isArray(patch.colors)) {
    nextColors = normalizeAutoGradColorsList(patch.colors, cur.colors[0], cur.colors[cur.colors.length - 1]);
  } else if (patch && (patch.c1 || patch.c2)) {
    nextColors[0] = patch.c1 || nextColors[0];
    nextColors[nextColors.length - 1] = patch.c2 || nextColors[nextColors.length - 1];
    nextColors = normalizeAutoGradColorsList(nextColors, cur.colors[0], cur.colors[cur.colors.length - 1]);
  }
  var nextSolid = cur.solidColor || '#38bdf8';
  if (patch && typeof patch.solidColor === 'string' && typeof core.parseColorInputToHex === 'function') {
    nextSolid = core.parseColorInputToHex(patch.solidColor, nextSolid);
  }
  var nextMode = (patch && (patch.mode === 'solid' || patch.mode === 'gradient'))
    ? patch.mode
    : (cur.mode === 'solid' ? 'solid' : 'gradient');
  composerAutoGradState = {
    enabled: patch && typeof patch.enabled === 'boolean' ? patch.enabled : Boolean(cur.enabled),
    mode: nextMode,
    solidColor: nextSolid,
    colors: nextColors,
    c1: nextColors[0],
    c2: nextColors[nextColors.length - 1]
  };
  try {
    var raw = JSON.stringify(composerAutoGradState);
    window.localStorage.setItem(COMPOSER_AUTO_GRAD_STORAGE_KEY, raw);
    composerAutoGradRaw = raw;
    composerAutoGradUnsaved = false;
  } catch (_err) {
    // Пока в хранилище прежняя строка, повторное чтение не должно
    // отменять выбор этой вкладки. Новую запись другой вкладки примем.
    composerAutoGradUnsaved = true;
    return null;
  }
  return composerAutoGradState;
}

function formatComposerBodyForPreview(rawBody) {
  var text = String(rawBody == null ? '' : rawBody);
  if (text.length > 12000) return text;
  var st = getComposerAutoGradState();
  if (!isForumPlusActive() || !st.enabled) return text;
  if (st.mode === 'solid' && typeof core.applyAutoSolidColorToComposerText === 'function') {
    return core.applyAutoSolidColorToComposerText(text, st.solidColor);
  }
  if (typeof core.applyAutoGradientToComposerText === 'function') {
    return core.applyAutoGradientToComposerText(text, st.colors);
  }
  return text;
}

function syncComposerAutoGradToolbarBtn(sideEl) {
  if (!sideEl) return;
  var st = getComposerAutoGradState();
  var isGradOn = Boolean(st.enabled && st.mode !== 'solid');
  var isSolidOn = Boolean(st.enabled && st.mode === 'solid');
  var gradCss = 'linear-gradient(90deg, ' + st.colors.join(', ') + ')';

  var gradToolbarBtn = sideEl.querySelector('[data-cs-fmt="gradient"]');
  if (gradToolbarBtn) {
    gradToolbarBtn.classList.toggle('is-active', isGradOn);
    gradToolbarBtn.setAttribute('aria-pressed', String(isGradOn));
    gradToolbarBtn.style.setProperty('--fp-auto-grad-preview', gradCss);
    gradToolbarBtn.title = isGradOn
      ? 'Градиентный перелив текста (постоянный режим: ВКЛ · ' + st.colors.length + ' цв.)'
      : 'Градиентный перелив цвета текста';
  }

  var colorToolbarBtn = sideEl.querySelector('[data-cs-fmt="color"]');
  if (colorToolbarBtn) {
    colorToolbarBtn.classList.toggle('is-active', isSolidOn);
    colorToolbarBtn.setAttribute('aria-pressed', String(isSolidOn));
    colorToolbarBtn.style.setProperty('--fp-auto-solid-preview', st.solidColor);
    colorToolbarBtn.title = isSolidOn
      ? 'Обычный цвет текста (постоянный режим: ВКЛ · ' + st.solidColor + ')'
      : 'Цвет текста ([color=#...]) и постоянный цветной текст';
  }

  var autoBtn = sideEl.querySelector('[data-cs-auto-grad]');
  if (autoBtn) {
    autoBtn.classList.toggle('is-active', isGradOn);
    autoBtn.setAttribute('aria-pressed', String(isGradOn));
    autoBtn.style.setProperty('--fp-auto-grad-preview', gradCss);
    var lblEl = autoBtn.querySelector('[data-auto-grad-lbl]');
    if (lblEl) {
      lblEl.textContent = isGradOn ? 'Всегда: Вкл' : 'Всегда: Выкл';
    }
  }

  var autoSolidBtn = sideEl.querySelector('[data-cs-auto-solid]');
  if (autoSolidBtn) {
    autoSolidBtn.classList.toggle('is-active', isSolidOn);
    autoSolidBtn.setAttribute('aria-pressed', String(isSolidOn));
    autoSolidBtn.style.setProperty('--fp-auto-solid-preview', st.solidColor);
    var solidLbl = autoSolidBtn.querySelector('[data-auto-solid-lbl]');
    if (solidLbl) {
      solidLbl.textContent = isSolidOn ? 'Всегда цветом: Вкл' : 'Всегда цветом: Выкл';
    }
  }
}

function createComposerAutoGradToggleBtn(getStopsFn, sideEl) {
  var st = getComposerAutoGradState();
  var isGradOn = Boolean(st.enabled && st.mode !== 'solid');
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'fp-composer-toggle fp-cs-auto-grad-btn' + (isGradOn ? ' is-active' : '');
  btn.setAttribute('data-cs-auto-grad', '1');
  btn.setAttribute('aria-pressed', String(isGradOn));
  btn.title = 'Всегда писать выбранным градиентом (применяется ко всем новым сообщениям, по умолчанию выкл)';
  btn.style.setProperty('--fp-auto-grad-preview', 'linear-gradient(90deg, ' + st.colors.join(', ') + ')');

  var dot = document.createElement('span');
  dot.className = 'fp-cs-auto-grad-dot';
  dot.setAttribute('aria-hidden', 'true');
  var lbl = document.createElement('span');
  lbl.setAttribute('data-auto-grad-lbl', '1');
  lbl.textContent = isGradOn ? 'Всегда: Вкл' : 'Всегда: Выкл';
  btn.append(dot, lbl);

  btn.addEventListener('click', function () {
    var cur = getComposerAutoGradState();
    var curGradOn = Boolean(cur.enabled && cur.mode !== 'solid');
    var latestColors = typeof getStopsFn === 'function' ? getStopsFn() : cur.colors;
    saveComposerAutoGradState({
      enabled: !curGradOn,
      mode: 'gradient',
      colors: latestColors
    });
    syncComposerAutoGradToolbarBtn(sideEl);
    if (typeof syncComposerHelpersHook === 'function') syncComposerHelpersHook();
  });
  return btn;
}

function createComposerAutoSolidToggleBtn(getColorFn, sideEl) {
  var st = getComposerAutoGradState();
  var isSolidOn = Boolean(st.enabled && st.mode === 'solid');
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'fp-composer-toggle fp-cs-auto-solid-btn' + (isSolidOn ? ' is-active' : '');
  btn.setAttribute('data-cs-auto-solid', '1');
  btn.setAttribute('aria-pressed', String(isSolidOn));
  btn.title = 'Всегда писать выбранным обычным цветом (применяется ко всем новым сообщениям и темам)';
  btn.style.setProperty('--fp-auto-solid-preview', st.solidColor);

  var dot = document.createElement('span');
  dot.className = 'fp-cs-auto-solid-dot';
  dot.setAttribute('aria-hidden', 'true');
  var lbl = document.createElement('span');
  lbl.setAttribute('data-auto-solid-lbl', '1');
  lbl.textContent = isSolidOn ? 'Всегда цветом: Вкл' : 'Всегда цветом: Выкл';
  btn.append(dot, lbl);

  btn.addEventListener('click', function () {
    var cur = getComposerAutoGradState();
    var curSolidOn = Boolean(cur.enabled && cur.mode === 'solid');
    var latestColor = typeof getColorFn === 'function' ? getColorFn() : cur.solidColor;
    saveComposerAutoGradState({
      enabled: !curSolidOn,
      mode: 'solid',
      solidColor: latestColor
    });
    syncComposerAutoGradToolbarBtn(sideEl);
    if (typeof syncComposerHelpersHook === 'function') syncComposerHelpersHook();
  });
  return btn;
}

function applyAutoGradientToTextareaBeforeSubmit(ta) {
  if (!ta || !isForumPlusActive()) return false;
  var st = getComposerAutoGradState();
  if (!st.enabled) return false;
  var raw = String(ta.value || '');
  if (!raw.trim()) return false;
  var next = '';
  if (st.mode === 'solid' && typeof core.applyAutoSolidColorToComposerText === 'function') {
    next = core.applyAutoSolidColorToComposerText(raw, st.solidColor);
  } else if (typeof core.applyAutoGradientToComposerText === 'function') {
    next = core.applyAutoGradientToComposerText(raw, st.colors);
  }
  if (!next || next === raw) return false;
  setNativeFieldValue(ta, next);
  return true;
}

function findSubmitComposerTextarea(target) {
  var el = target && target.closest ? target.closest('button, input[type="submit"]') : null;
  if (!el || el.disabled) return null;
  if (el.closest('#exbo-qr-theme-panel, #forumplus-bookmarks-feed-modal, #forumplus-font-catalog-modal, #forumplus-note-popover, #forumplus-composer-side')) {
    return null;
  }
  var comp = el.closest('.Composer, .ComposerBody');
  if (!comp || comp.classList.contains('minimized')) return null;
  if (el.className && String(el.className).indexOf('fp-') !== -1) return null;
  var label = String(el.textContent || el.value || '').trim().toLowerCase();
  var isSubmitBtn = el.classList.contains('Button--primary') ||
    el.getAttribute('type') === 'submit' ||
    /^(отправить|опубликовать|ответить|создать|post|reply)/.test(label);
  if (!isSubmitBtn || /^(отмена|закрыть|cancel|close)$/.test(label)) return null;
  var rootComp = comp.closest('.Composer') || comp;
  return rootComp.querySelector('textarea.TextEditor-editor, textarea.Composer-flexible, .TextEditor textarea, textarea');
}

function ensureComposerAutoGradSubmitHooks() {
  if (window.__FORUM_PLUS_AUTO_GRAD_HOOKED) return;
  window.__FORUM_PLUS_AUTO_GRAD_HOOKED = true;
  var onBtnSubmitPrepare = function (e) {
    var ta = findSubmitComposerTextarea(e.target);
    if (ta) applyAutoGradientToTextareaBeforeSubmit(ta);
  };
  document.addEventListener('click', onBtnSubmitPrepare, true);
  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.key !== 'Enter') return;
    var t = e.target;
    if (!t || !t.matches || !t.matches('.Composer textarea, .TextEditor textarea, textarea.TextEditor-editor, textarea.Composer-flexible')) {
      return;
    }
    if (t.closest('#exbo-qr-theme-panel, #forumplus-composer-side')) return;
    applyAutoGradientToTextareaBeforeSubmit(t);
  }, true);
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form || !form.closest) return;
    var comp = form.closest('.Composer, .ComposerBody');
    if (!comp) return;
    var ta = comp.querySelector('textarea.TextEditor-editor, textarea.Composer-flexible, .TextEditor textarea, textarea');
    if (ta) applyAutoGradientToTextareaBeforeSubmit(ta);
  }, true);
}
