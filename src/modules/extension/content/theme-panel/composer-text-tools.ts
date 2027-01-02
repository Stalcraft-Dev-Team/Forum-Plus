// @ts-nocheck
// Поле ответа: поиск, вставка, преобразование текста, таблица и раскладка (`applyComposerTransformToSelection`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Side Composer Studio Helpers (works for both Replies & New Topics)
var DEFAULT_COMPOSER_TABLE_TEMPLATE = {
  id: 'table',
  title: 'Таблица сравнения 3×3',
  desc: 'Готовая Markdown-сетка',
  body: '| Предмет | Характеристика | Примечание |\n| --- | --- | --- |\n| Вариант А | — | |\n| Вариант Б | — | |'
};

function findActiveAnyComposer() {
  var composers = document.querySelectorAll('.Composer, .ComposerBody');
  for (var i = 0; i < composers.length; i++) {
    var comp = composers[i];
    if (!comp || comp.closest('#exbo-qr-theme-panel, #forumplus-bookmarks-feed-modal, #forumplus-font-catalog-modal, #forumplus-note-popover, #forumplus-composer-side')) {
      continue;
    }
    var rootComp = comp.closest('.Composer') || comp;
    if (rootComp.classList.contains('minimized')) continue;
    var ta = rootComp.querySelector('textarea.TextEditor-editor, textarea.Composer-flexible, .TextEditor textarea, textarea');
    if (!ta) continue;
    var rect = rootComp.getBoundingClientRect();
    if (!rect || rect.height < 40 || rect.width < 80) continue;

    var titleInput = rootComp.querySelector('.ComposerBody-header input[type="text"], .ComposerBody-header input:not([type]), input[data-fp-topic-title]');
    var isNewTopic = Boolean(rootComp.classList.contains('DiscussionComposer') || rootComp.querySelector('.DiscussionComposer') || titleInput);
    return { composer: rootComp, textarea: ta, titleInput: titleInput, isNewTopic: isNewTopic };
  }
  return null;
}

function setNativeFieldValue(el, nextValue) {
  if (!el) return;
  var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement && window.HTMLTextAreaElement.prototype : window.HTMLInputElement && window.HTMLInputElement.prototype;
  var desc = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
  if (desc && typeof desc.set === 'function') {
    desc.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function hasComposerEscapeAt(text, index) {
  var at = index;
  while (at > 0 && text[at - 1] === '\\') at--;
  return (index - at) % 2 === 1;
}

function insideComposerDots(text, at) {
  return text[at] === '.' && text[at - 1] === '.' && (text[at - 2] === '.' || text[at + 1] === '.');
}

// Если выделен весь секрет, включаем в обёртку и его маркеры.
function prepareComposerColorSelection(fieldEl, hint) {
  var start = fieldEl.selectionStart, end = fieldEl.selectionEnd;
  hint.textContent = '';
  var text = fieldEl.value;
  if (start !== end) {
    // EXBO превращает три точки в один знак. Не разрезаем его тегом.
    if (insideComposerDots(text, start)) while (text[start - 1] === '.') start--;
    if (insideComposerDots(text, end)) while (text[end] === '.') end++;
    // Тег сразу за одиночным слешем попадёт в сообщение как обычный текст.
    if (hasComposerEscapeAt(text, start)) start--;
    if (hasComposerEscapeAt(text, end)) end--;
    if (start === end) {
      hint.textContent = 'Для окраски выделите текст вместе с обратной косой чертой.';
      return false;
    }
  } else if (hasComposerEscapeAt(text, start)) {
    hint.textContent = 'Перенесите курсор за символ после обратной косой черты.';
    return false;
  }
  var spoilers = core.collectComposerInlineSpoilers(text);
  if (start === end && !spoilers.has(start) && start < core.getComposerBlockMarkerEnd(text, start)) {
    hint.textContent = 'Перенесите курсор за маркер в начале строки или выделите текст для окраски.';
    return false;
  }
  for (var [from, to] of spoilers) {
    if (end <= from || start >= to) continue;
    if (start <= from + 2 && end >= to - 2 && end > start) {
      start = Math.min(start, from);
      end = Math.max(end, to);
    } else {
      hint.textContent = 'Чтобы текст оставался скрытым, выделите спойлер целиком или перенесите курсор за его границу.';
      return false;
    }
  }
  // EXBO разбирает обе границы [color=…](…) и [/color](…) как ссылки.
  if (text[start] === '(' || text[end] === '(') {
    while (start < end && text[start] === '(') start++;
    if (start === end) {
      hint.textContent = 'Для окраски перенесите курсор за открывающую скобку или выделите текст в скобках.';
      return false;
    }
    while (text[end] === '(') end++;
  }
  fieldEl.setSelectionRange(start, end);
  return true;
}

function applyComposerSolidSelection(fieldEl, hex, hint) {
  if (!prepareComposerColorSelection(fieldEl, hint)) return false;
  var start = fieldEl.selectionStart, end = fieldEl.selectionEnd;
  var text = fieldEl.value;
  // Тег перед >! открывает скрытый абзац. Для блока разбираем текст
  // с учётом соседних строк, но заменяем только выделенный диапазон.
  if (end > start && (core.getComposerBlockMarkerEnd(text, start) !== -1 || text.slice(start, end).includes('\n'))) {
    var changed = applyComposerRangeTransform(fieldEl, function (value, from, to) {
      return core.buildComposerSolidColorBbcode(value, hex, from, to);
    });
    if (!changed) hint.textContent = 'Выделите обычный текст для окраски. Служебные маркеры и готовая разметка сохраняются.';
    return changed;
  }
  return insertOrWrapComposerSelection(fieldEl, '[color=' + hex + ']', '[/color]', 'цветной текст');
}

// Выделение текста градиента может начинаться сразу после первого [color]
// и заканчиваться перед последним [/color]. Захватываем оба тега целиком.
function prepareComposerSpoilerSelection(fieldEl, hint) {
  var text = fieldEl.value;
  var start = fieldEl.selectionStart, end = fieldEl.selectionEnd;
  hint.textContent = '';
  for (var [from, block] of core.collectComposerColorBlocks(text)) {
    if (end <= from || start >= block.end) continue;
    var content = from + '[color=]'.length + block.color.length;
    if (start <= content && end >= block.close && start < end) {
      start = Math.min(start, from);
      end = Math.max(end, block.end);
    } else if (start < content || end > block.close) {
      hint.textContent = 'Граница выделения разрезает цветовой тег. Выделите окрашенный фрагмент целиком.';
      return false;
    }
  }
  fieldEl.setSelectionRange(start, end);
  return true;
}

function insertOrWrapComposerSelection(fieldEl, prefix, suffix, placeholder, isLineStart) {
  if (!fieldEl) return;
  var val = String(fieldEl.value || '');
  var start = typeof fieldEl.selectionStart === 'number' ? fieldEl.selectionStart : val.length;
  var end = typeof fieldEl.selectionEnd === 'number' ? fieldEl.selectionEnd : val.length;
  var selected = val.slice(start, end);
  var inner = selected || placeholder || '';
  var lead = '';
  if (isLineStart && start > 0 && val.charAt(start - 1) !== '\n') {
    lead = '\n';
  }
  var inserted = lead + (prefix || '') + inner + (suffix || '');
  fieldEl.focus({ preventScroll: true });
  if (document.activeElement !== fieldEl) return false;
  fieldEl.setSelectionRange(start, end);
  if (!document.execCommand('insertText', false, inserted)) return false;
  var selStart = start + lead.length + (prefix || '').length;
  fieldEl.setSelectionRange(selStart, selStart + inner.length);
  return true;
}

function applyComposerTransformToSelection(fieldEl, transformFn) {
  if (!fieldEl || typeof transformFn !== 'function') return false;
  var val = String(fieldEl.value || '');
  if (!val) return false;
  var start = typeof fieldEl.selectionStart === 'number' ? fieldEl.selectionStart : 0;
  var end = typeof fieldEl.selectionEnd === 'number' ? fieldEl.selectionEnd : 0;
  var hasSel = end > start;
  var slice = hasSel ? val.slice(start, end) : val;
  var converted = String(transformFn(slice));
  if (converted === slice) return false;
  var nextFull = hasSel ? (val.slice(0, start) + converted + val.slice(end)) : converted;
  setNativeFieldValue(fieldEl, nextFull);
  try {
    fieldEl.focus();
    if (hasSel) fieldEl.setSelectionRange(start, start + converted.length);
    else fieldEl.setSelectionRange(nextFull.length, nextFull.length);
  } catch (_errSel) {
    // ignore
  }
  return true;
}

function buildComposerMarkdownTable(rows, cols, alignMode) {
  var rCount = core.clampNumber(rows, 2, 10, 3);
  var cCount = core.clampNumber(cols, 2, 8, 3);
  var sepToken = alignMode === 'center' ? ':---:' : (alignMode === 'right' ? '---:' : '---');
  var headCells = [];
  var sepCells = [];
  for (var c = 1; c <= cCount; c++) {
    headCells.push('Колонка ' + c);
    sepCells.push(sepToken);
  }
  var lines = ['| ' + headCells.join(' | ') + ' |', '| ' + sepCells.join(' | ') + ' |'];
  for (var r = 1; r < rCount; r++) {
    var rowCells = [];
    for (var c2 = 1; c2 <= cCount; c2++) {
      rowCells.push('Данные ' + r + '.' + c2);
    }
    lines.push('| ' + rowCells.join(' | ') + ' |');
  }
  return lines.join('\n');
}

// Для защиты кодов на границах выделения нужен весь текст, но заменяем только выделение.
function applyComposerRangeTransform(fieldEl, transformFn) {
  if (!fieldEl || typeof transformFn !== 'function') return false;
  var val = String(fieldEl.value || '');
  if (!val) return false;
  var start = typeof fieldEl.selectionStart === 'number' ? fieldEl.selectionStart : 0;
  var end = typeof fieldEl.selectionEnd === 'number' ? fieldEl.selectionEnd : 0;
  var hasSelection = end > start;
  var targetSlice = hasSelection ? val.slice(start, end) : val;
  var converted = transformFn(val, hasSelection ? start : 0, hasSelection ? end : val.length);
  if (converted === targetSlice) return false;

  fieldEl.focus({ preventScroll: true });
  if (document.activeElement !== fieldEl) return false;
  fieldEl.setSelectionRange(hasSelection ? start : 0, hasSelection ? end : val.length);
  if (!document.execCommand('insertText', false, converted)) {
    fieldEl.setSelectionRange(start, end);
    return false;
  }
  if (hasSelection) fieldEl.setSelectionRange(start, start + converted.length);
  return true;
}

function fixComposerFieldLayout(fieldEl, feedbackBtn) {
  if (typeof core.convertKeyboardLayout !== 'function') return false;
  var changed = applyComposerRangeTransform(fieldEl, function (text, start, end) {
    return core.convertKeyboardLayout(text, 'auto', start, end);
  });
  if (!changed) return false;
  markFeatureSeen('f-composer-layout');
  if (feedbackBtn) {
    var lbl = feedbackBtn.querySelector('[data-layout-lbl]');
    if (lbl) {
      feedbackBtn.classList.add('is-done');
      lbl.textContent = '✓ En⇄Ru';
      window.setTimeout(function () {
        feedbackBtn.classList.remove('is-done');
        if (lbl.isConnected) lbl.textContent = 'En⇄Ru · Alt+R';
      }, 1200);
    }
  }
  return true;
}
