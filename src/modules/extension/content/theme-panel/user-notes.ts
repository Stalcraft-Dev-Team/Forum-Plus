// @ts-nocheck
// Личные заметки об игроках (`openNotePopover`, `saveUserNote`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// #11 Private Author Notes popover & panel manager
var notesListEl = panel.querySelector('[data-notes-list]');
var npTitle = notePopover.querySelector('[data-np-title]');
var npInput = notePopover.querySelector('[data-np-input]');
var npError = notePopover.querySelector('[data-np-error]');
var npSaveBtn = notePopover.querySelector('[data-np-save]');
var npDeleteBtn = notePopover.querySelector('[data-np-delete]');
var npCancelBtn = notePopover.querySelector('[data-np-cancel]');
var npActiveKey = '';
var npAnchor = null;
var npPositionFrame = 0;

function closeNotePopover() {
  if (npPositionFrame) window.cancelAnimationFrame(npPositionFrame);
  npPositionFrame = 0;
  npAnchor = null;
  notePopover.hidden = true;
  notePopover.style.visibility = '';
  npActiveKey = '';
}

function positionNotePopover() {
  if (!npAnchor?.isConnected) {
    closeNotePopover();
    return;
  }

  var rect = npAnchor.getBoundingClientRect();
  var viewportWidth = document.documentElement.clientWidth;
  var viewportHeight = document.documentElement.clientHeight;
  var outOfView = rect.bottom <= 0 || rect.top >= viewportHeight ||
    rect.right <= 0 || rect.left >= viewportWidth || !rect.width || !rect.height;
  notePopover.style.visibility = outOfView ? 'hidden' : '';
  if (outOfView) return;

  var margin = 12;
  var gap = 8;
  var pop = notePopover.getBoundingClientRect();
  var left = Math.max(margin, Math.min(viewportWidth - pop.width - margin, rect.left));
  var below = rect.bottom + gap;
  var top = below + pop.height <= viewportHeight - margin ? below : rect.top - pop.height - gap;
  notePopover.style.left = left + 'px';
  notePopover.style.top = Math.max(margin, top) + 'px';
}

function scheduleNotePopoverPosition() {
  if (!npAnchor || npPositionFrame) return;
  npPositionFrame = window.requestAnimationFrame(function () {
    npPositionFrame = 0;
    positionNotePopover();
  });
}

window.addEventListener('scroll', scheduleNotePopoverPosition, { capture: true, passive: true });
window.addEventListener('resize', scheduleNotePopoverPosition, { passive: true });

function openNotePopover(rawUsername, anchorEl) {
  var cleanKey = String(rawUsername || '').trim().replace(/^@+/, '').toLowerCase().slice(0, 48);
  if (!cleanKey || !anchorEl?.isConnected) return;
  // Notes are about other people, never about yourself.
  if (cleanKey === getCurrentSessionUsername()) return;
  npActiveKey = cleanKey;
  npAnchor = anchorEl;
  applyExtensionThemeAttrs();
  var existing = readUserNoteText(settings.ui.userNotes, cleanKey);
  if (npTitle) npTitle.textContent = 'Заметка: ' + rawUsername;
  npError.hidden = true;
  if (npInput) npInput.value = existing;
  if (npDeleteBtn) npDeleteBtn.hidden = !existing;
  notePopover.hidden = false;
  positionNotePopover();
  if (npInput) {
    npInput.focus({ preventScroll: true });
    npInput.select();
  }
}

openNotePopoverHook = openNotePopover;

function showNoteSaveError(key, message) {
  setStatus(message);
  if (npActiveKey !== key) return;
  npError.textContent = message;
  npError.hidden = false;
  scheduleNotePopoverPosition();
}

async function saveUserNote(key, text) {
  var cleanKey = String(key || '').trim().toLowerCase().slice(0, 48);
  if (!cleanKey) return;
  var nextNotes = Object.assign({}, settings.ui.userNotes || {});
  var trimmed = String(text || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (trimmed && cleanKey === getCurrentSessionUsername()) {
    showNoteSaveError(cleanKey, 'Заметку о себе оставить нельзя');
    return;
  }
  if (trimmed) {
    // Check before normalization. Numeric names sort first and could displace an older note.
    if (!Object.prototype.hasOwnProperty.call(nextNotes, cleanKey) && Object.keys(nextNotes).length >= core.MAX_USER_NOTES) {
      showNoteSaveError(cleanKey, 'Можно сохранить до ' + core.MAX_USER_NOTES + ' заметок. Удалите одну во вкладке «Заметки».');
      return;
    }
    nextNotes[cleanKey] = trimmed;
  } else {
    delete nextNotes[cleanKey];
  }
  var nextUi = Object.assign({}, settings.ui, { userNotes: nextNotes });
  var previous = settings;
  var next = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
  if (trimmed && readUserNoteText(next.ui.userNotes, cleanKey) !== trimmed) {
    showNoteSaveError(cleanKey, 'Не удалось сохранить заметку для этого имени.');
    return;
  }
  settings = next;
  if (!await saveStorage(cleanKey)) {
    // Пока шла запись, в этой же копии могли обновиться согласия из другой вкладки.
    if (settings === next) settings.ui.userNotes = previous.ui.userNotes;
    showNoteSaveError(cleanKey, 'Не удалось сохранить заметку. Попробуйте ещё раз.');
    return;
  }
  if (npActiveKey === cleanKey) closeNotePopover();
  applyPostEnhancements(true);
  syncUserNotesList();
  setStatus(trimmed ? ('Заметка для ' + cleanKey + ' сохранена') : ('Заметка для ' + cleanKey + ' удалена'));
}

var notesSearchInput = panel.querySelector('[data-notes-search]');
var notesSearchClearBtn = panel.querySelector('[data-notes-search-clear]');
var notesCountEl = panel.querySelector('[data-notes-count]');
var notesTabCountEl = panel.querySelector('[data-notes-tab-count]');
var notesSearchQuery = '';

function syncUserNotesList() {
  var notes = settings.ui.userNotes && typeof settings.ui.userNotes === 'object' ? settings.ui.userNotes : {};
  var totalNotes = Object.keys(notes).length;
  if (notesCountEl) {
    notesCountEl.textContent = String(totalNotes);
  }
  if (notesTabCountEl) {
    notesTabCountEl.textContent = String(totalNotes);
  }
  if (!notesListEl) return;
  var entries = typeof core.filterUserNotes === 'function'
    ? core.filterUserNotes(notes, notesSearchQuery)
    : Object.keys(notes).map(function (k) { return [k, notes[k]]; });
  notesListEl.innerHTML = '';
  if (!totalNotes) {
    var empty = document.createElement('div');
    empty.className = 'fp-empty-hint';
    empty.textContent = 'Заметок пока нет — нажмите ✎ рядом с ником автора в посте.';
    notesListEl.appendChild(empty);
    return;
  }
  if (!entries.length) {
    var noMatch = document.createElement('div');
    noMatch.className = 'fp-empty-hint';
    noMatch.textContent = 'По запросу ничего не найдено.';
    notesListEl.appendChild(noMatch);
    return;
  }
  entries.forEach(function (pair) {
    var k = pair[0];
    var val = pair[1];
    var row = document.createElement('div');
    row.className = 'fp-note-row';
    var txt = document.createElement('span');
    txt.className = 'fp-note-row-text';
    txt.title = k + ': ' + val;
    var uSpan = document.createElement('span');
    uSpan.className = 'fp-note-row-user';
    uSpan.textContent = '@' + k;
    txt.append(uSpan, document.createTextNode(val));
    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'fp-mini-del';
    del.textContent = '✕';
    del.title = 'Удалить заметку';
    del.addEventListener('click', function () {
      saveUserNote(k, '');
    });
    row.append(txt, del);
    notesListEl.appendChild(row);
  });
}

syncUserNotesUiHook = syncUserNotesList;

if (notesSearchInput) {
  notesSearchInput.addEventListener('input', function (e) {
    notesSearchQuery = e.target.value || '';
    markFeatureSeen('f-search-saved');
    syncUserNotesList();
  });
}
if (notesSearchClearBtn) {
  notesSearchClearBtn.addEventListener('click', function () {
    notesSearchQuery = '';
    if (notesSearchInput) notesSearchInput.value = '';
    syncUserNotesList();
  });
}

if (npSaveBtn) {
  npSaveBtn.addEventListener('click', function () {
    if (!npActiveKey) return;
    saveUserNote(npActiveKey, npInput ? npInput.value : '');
  });
}
if (npDeleteBtn) {
  npDeleteBtn.addEventListener('click', function () {
    if (!npActiveKey) return;
    saveUserNote(npActiveKey, '');
  });
}
if (npCancelBtn) {
  npCancelBtn.addEventListener('click', closeNotePopover);
}
if (npInput) {
  npInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && npActiveKey) {
      e.preventDefault();
      saveUserNote(npActiveKey, npInput.value);
    }
  });
}
