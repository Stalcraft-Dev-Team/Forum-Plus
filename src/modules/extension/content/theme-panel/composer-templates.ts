// @ts-nocheck
// Шаблоны сообщений в панели инструментов редактора (`toggleComposerTemplatesPopover`, `renderComposerTemplatesList`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var composerTemplatesPopover = null;
var composerTemplatesAnchor = null;
var composerTemplateBeingEdited = null;
var composerTemplatesQuery = '';
var composerTemplatesPositionFrame = 0;

function scheduleComposerTemplatesPosition() {
  if (!composerTemplatesPopover || composerTemplatesPopover.hidden || composerTemplatesPositionFrame) return;
  composerTemplatesPositionFrame = window.requestAnimationFrame(function () {
    composerTemplatesPositionFrame = 0;
    positionComposerTemplatesPopover();
  });
}

function positionComposerTemplatesPopover() {
  var popover = composerTemplatesPopover;
  if (!popover || popover.hidden) return;
  var anchor = composerTemplatesAnchor;
  var rect = anchor && anchor.isConnected ? anchor.getBoundingClientRect() : null;
  if (!rect || !rect.width) return;
  var pop = popover.getBoundingClientRect();
  if (!pop.width || !pop.height) return;
  var viewportWidth = document.documentElement.clientWidth;
  var viewportHeight = document.documentElement.clientHeight;
  var margin = 12;
  var gap = 8;
  var left = Math.max(margin, Math.min(viewportWidth - pop.width - margin, rect.right - pop.width));
  var top = rect.top - pop.height - gap;
  if (top < margin) top = rect.bottom + gap;
  if (top + pop.height > viewportHeight - margin) top = Math.max(margin, viewportHeight - pop.height - margin);
  popover.style.left = left + 'px';
  popover.style.top = top + 'px';
}

function setComposerTemplatesStatus(message) {
  var statusEl = composerTemplatesPopover && composerTemplatesPopover.querySelector('[data-ct-status]');
  if (statusEl) statusEl.textContent = message || '';
}

function syncComposerTemplatesButtonsState(open) {
  document.querySelectorAll('.fp-composer-templates-btn').forEach(function (btn) {
    btn.setAttribute('aria-expanded', String(Boolean(open)));
  });
}

function ensureComposerTemplatesPopover() {
  if (composerTemplatesPopover && composerTemplatesPopover.isConnected) return composerTemplatesPopover;

  var popover = document.createElement('div');
  popover.id = 'forumplus-composer-templates';
  popover.className = 'fp-ct-popover';
  popover.hidden = true;
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', 'Мои шаблоны сообщений');
  popover.innerHTML = [
    '<div class="fp-ct-head">',
    '  <span class="fp-ct-title">Мои шаблоны</span>',
    '  <button type="button" class="fp-ct-icon-btn" data-ct-close aria-label="Закрыть шаблоны" title="Закрыть">✕</button>',
    '</div>',
    '<input type="text" class="fp-ct-input fp-ct-filter" data-ct-filter maxlength="60" placeholder="Поиск по шаблонам" aria-label="Поиск по шаблонам" hidden>',
    '<div class="fp-ct-list" data-ct-list role="list"></div>',
    '<div class="fp-ct-editor">',
    '  <div class="fp-ct-editor-title" data-ct-editor-title>Новый шаблон</div>',
    '  <input type="text" class="fp-ct-input" data-ct-name maxlength="60" placeholder="Название шаблона" aria-label="Название шаблона">',
    '  <textarea class="fp-ct-input fp-ct-body" data-ct-body rows="3" maxlength="4000" placeholder="Текст шаблона (можно с разметкой форума)" aria-label="Текст шаблона"></textarea>',
    '  <div class="fp-ct-actions">',
    '    <button type="button" class="fp-ct-btn" data-ct-from-selection title="Взять выделенный текст из редактора">Из выделения</button>',
    '    <button type="button" class="fp-ct-btn" data-ct-cancel hidden>Отмена</button>',
    '    <button type="button" class="fp-ct-btn fp-ct-primary" data-ct-save>Сохранить шаблон</button>',
    '  </div>',
    '  <div class="fp-ct-status" data-ct-status role="status"></div>',
    '</div>'
  ].join('\n');
  popover.addEventListener('mousedown', function (event) {
    if (event.target && event.target.closest && event.target.closest('button')) event.preventDefault();
  });
  popover.addEventListener('click', function (event) {
    onComposerTemplatesPopoverClick(event);
  });
  popover.addEventListener('input', function (event) {
    if (event.target && event.target.matches && event.target.matches('[data-ct-filter]')) {
      composerTemplatesQuery = String(event.target.value || '');
      renderComposerTemplatesList();
    }
  });
  document.documentElement.appendChild(popover);
  composerTemplatesPopover = popover;
  return popover;
}

function resetComposerTemplatesForm() {
  var popover = composerTemplatesPopover;
  if (!popover) return;
  var nameInput = popover.querySelector('[data-ct-name]');
  var bodyInput = popover.querySelector('[data-ct-body]');
  var titleEl = popover.querySelector('[data-ct-editor-title]');
  var saveBtn = popover.querySelector('[data-ct-save]');
  var cancelBtn = popover.querySelector('[data-ct-cancel]');
  if (nameInput) nameInput.value = '';
  if (bodyInput) bodyInput.value = '';
  if (titleEl) titleEl.textContent = 'Новый шаблон';
  if (saveBtn) saveBtn.textContent = 'Сохранить шаблон';
  if (cancelBtn) cancelBtn.hidden = true;
  setComposerTemplatesStatus('');
}

function renderComposerTemplatesList() {
  var popover = ensureComposerTemplatesPopover();
  var listEl = popover.querySelector('[data-ct-list]');
  var filterEl = popover.querySelector('[data-ct-filter]');
  if (!listEl) return;

  if (filterEl) {
    filterEl.hidden = composerTemplates.length < 5;
    if (filterEl.value !== composerTemplatesQuery) filterEl.value = composerTemplatesQuery;
  }

  listEl.replaceChildren();
  if (!composerTemplates.length) {
    var empty = document.createElement('div');
    empty.className = 'fp-ct-empty';
    empty.textContent = 'Шаблонов пока нет. Выделите текст в сообщении и нажмите «Из выделения» или впишите его ниже.';
    listEl.appendChild(empty);
    return;
  }

  var items = typeof core.filterComposerTemplates === 'function'
    ? core.filterComposerTemplates(composerTemplates, composerTemplatesQuery)
    : composerTemplates;
  if (!items.length) {
    var none = document.createElement('div');
    none.className = 'fp-ct-empty';
    none.textContent = 'Ничего не найдено';
    listEl.appendChild(none);
    return;
  }

  items.forEach(function (tpl) {
    var row = document.createElement('div');
    row.className = 'fp-ct-row' + (tpl.id === composerTemplateBeingEdited?.id ? ' is-editing' : '');
    row.setAttribute('role', 'listitem');

    var main = document.createElement('button');
    main.type = 'button';
    main.className = 'fp-ct-row-main';
    main.setAttribute('data-ct-insert', tpl.id);
    main.title = 'Вставить шаблон в сообщение';
    var nameEl = document.createElement('span');
    nameEl.className = 'fp-ct-row-name';
    nameEl.textContent = tpl.name;
    var previewEl = document.createElement('span');
    previewEl.className = 'fp-ct-row-preview';
    previewEl.textContent = tpl.body.replace(/\s+/g, ' ').trim().slice(0, 90);
    main.append(nameEl, previewEl);

    var editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'fp-ct-row-btn';
    editBtn.setAttribute('data-ct-edit', tpl.id);
    editBtn.title = 'Изменить шаблон';
    editBtn.setAttribute('aria-label', 'Изменить шаблон «' + tpl.name + '»');
    editBtn.textContent = '✎';

    var delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'fp-ct-row-btn fp-ct-row-del';
    delBtn.setAttribute('data-ct-del', tpl.id);
    delBtn.title = 'Удалить шаблон';
    delBtn.setAttribute('aria-label', 'Удалить шаблон «' + tpl.name + '»');
    delBtn.textContent = '✕';

    row.append(main, editBtn, delBtn);
    listEl.appendChild(row);
  });
}

async function persistComposerTemplates(id, replacement) {
  var popover = ensureComposerTemplatesPopover();
  if (popover.inert) return false;
  popover.inert = true;
  var previous = replacement ? composerTemplateBeingEdited : core.findComposerTemplate(composerTemplates, id);
  try {
    return await trackBackupWrite(withLocalSettingsLock(getExtensionStorage('local'), async function (_current, local) {
      var latest = core.normalizeComposerTemplates(local[COMPOSER_TEMPLATES_KEY]);
      if (id && (!previous || safeJsonSignature(previous) !== safeJsonSignature(core.findComposerTemplate(latest, id)))) {
        composerTemplates = latest;
        renderComposerTemplatesList();
        setComposerTemplatesStatus('Шаблон изменился в другой вкладке. Скопируйте свой текст и откройте шаблон заново.');
        return false;
      }
      if (!id && latest.length >= core.COMPOSER_TEMPLATES_LIMIT) {
        setComposerTemplatesStatus('Все ' + core.COMPOSER_TEMPLATES_LIMIT + ' мест заняты. Удалите ненужный шаблон.');
        return false;
      }
      // Импорт мог закончиться, пока редактор ждал очередь. Применяем
      // только изменение пользователя к списку, который хранится сейчас.
      var next = replacement ? core.upsertComposerTemplate(latest, replacement) : core.removeComposerTemplate(latest, id);
      var saved = await safeStorageSet({ [COMPOSER_TEMPLATES_KEY]: next }, 'local', undefined, function () {});
      if (!saved) throw new Error('Templates unavailable');
      composerTemplates = next;
      return true;
    }, [COMPOSER_TEMPLATES_KEY]));
  } catch (_error) {
    setComposerTemplatesStatus('Не удалось сохранить изменения. Проверьте хранилище и повторите попытку.');
    return false;
  } finally {
    popover.inert = false;
  }
}

function insertComposerTemplateIntoDraft(template) {
  if (!template || !template.body) return false;
  var active = findActiveAnyComposer();
  var field = active && active.textarea;
  if (!field) return false;
  var text = template.body;
  var val = String(field.value || '');
  var start = typeof field.selectionStart === 'number' ? field.selectionStart : val.length;
  var end = typeof field.selectionEnd === 'number' ? field.selectionEnd : val.length;
  var next = val.slice(0, start) + text + val.slice(end);
  setNativeFieldValue(field, next);
  try {
    field.focus();
    field.setSelectionRange(start + text.length, start + text.length);
  } catch (_errSelection) {
    // ignore non-selectable fields
  }
  syncComposerHelpers();
  return true;
}

function startEditingComposerTemplate(id) {
  var tpl = typeof core.findComposerTemplate === 'function' ? core.findComposerTemplate(composerTemplates, id) : null;
  var popover = ensureComposerTemplatesPopover();
  if (!tpl) return;
  composerTemplateBeingEdited = tpl;
  var nameInput = popover.querySelector('[data-ct-name]');
  var bodyInput = popover.querySelector('[data-ct-body]');
  var titleEl = popover.querySelector('[data-ct-editor-title]');
  var saveBtn = popover.querySelector('[data-ct-save]');
  var cancelBtn = popover.querySelector('[data-ct-cancel]');
  if (nameInput) nameInput.value = tpl.name;
  if (bodyInput) bodyInput.value = tpl.body;
  if (titleEl) titleEl.textContent = 'Изменить шаблон';
  if (saveBtn) saveBtn.textContent = 'Сохранить изменения';
  if (cancelBtn) cancelBtn.hidden = false;
  setComposerTemplatesStatus('');
  renderComposerTemplatesList();
  if (nameInput) {
    nameInput.focus({ preventScroll: true });
    if (typeof nameInput.select === 'function') nameInput.select();
  }
}

async function saveComposerTemplateFromForm() {
  var popover = ensureComposerTemplatesPopover();
  var nameInput = popover.querySelector('[data-ct-name]');
  var bodyInput = popover.querySelector('[data-ct-body]');
  var body = String(bodyInput && bodyInput.value || '').replace(/\r\n?/g, '\n').replace(/\s+$/, '');
  if (!body.trim()) {
    setComposerTemplatesStatus('Введите текст шаблона');
    if (bodyInput) bodyInput.focus({ preventScroll: true });
    return;
  }
  var id = composerTemplateBeingEdited?.id || '';
  var saved = await persistComposerTemplates(id, {
    id: id,
    name: String(nameInput && nameInput.value || ''),
    body: body
  });
  if (!saved) return;
  composerTemplateBeingEdited = null;
  resetComposerTemplatesForm();
  renderComposerTemplatesList();
  setComposerTemplatesStatus(id ? 'Шаблон обновлён' : 'Шаблон сохранён');
}

function fillComposerTemplateFromSelection() {
  var active = findActiveAnyComposer();
  var field = active && active.textarea;
  if (!field) return;
  var start = typeof field.selectionStart === 'number' ? field.selectionStart : 0;
  var end = typeof field.selectionEnd === 'number' ? field.selectionEnd : 0;
  var selected = end > start ? String(field.value || '').slice(start, end) : '';
  var popover = ensureComposerTemplatesPopover();
  var bodyInput = popover.querySelector('[data-ct-body]');
  if (!selected.trim()) {
    setComposerTemplatesStatus('Выделите текст в сообщении');
    if (bodyInput) bodyInput.focus({ preventScroll: true });
    return;
  }
  if (bodyInput) bodyInput.value = selected.slice(0, core.COMPOSER_TEMPLATE_BODY_MAX);
  setComposerTemplatesStatus('Текст выделения перенесён в шаблон');
  var nameInput = popover.querySelector('[data-ct-name]');
  if (nameInput && !nameInput.value.trim()) nameInput.focus({ preventScroll: true });
}

async function onComposerTemplatesPopoverClick(event) {
  var target = event.target && event.target.closest
    ? event.target.closest('[data-ct-insert], [data-ct-edit], [data-ct-del], [data-ct-close], [data-ct-save], [data-ct-cancel], [data-ct-from-selection]')
    : null;
  if (!target) return;
  event.preventDefault();
  event.stopPropagation();

  if (target.matches('[data-ct-close]')) {
    closeComposerTemplatesPopover();
    return;
  }
  if (target.matches('[data-ct-save]')) {
    saveComposerTemplateFromForm();
    return;
  }
  if (target.matches('[data-ct-cancel]')) {
    composerTemplateBeingEdited = null;
    resetComposerTemplatesForm();
    renderComposerTemplatesList();
    return;
  }
  if (target.matches('[data-ct-from-selection]')) {
    fillComposerTemplateFromSelection();
    return;
  }
  var insertId = target.getAttribute('data-ct-insert');
  if (insertId) {
    var tpl = typeof core.findComposerTemplate === 'function' ? core.findComposerTemplate(composerTemplates, insertId) : null;
    if (tpl && insertComposerTemplateIntoDraft(tpl)) closeComposerTemplatesPopover();
    return;
  }
  var editId = target.getAttribute('data-ct-edit');
  if (editId) {
    startEditingComposerTemplate(editId);
    return;
  }
  var deleteId = target.getAttribute('data-ct-del');
  if (deleteId) {
    if (!await persistComposerTemplates(deleteId, null)) return;
    if (composerTemplateBeingEdited?.id === deleteId) {
      composerTemplateBeingEdited = null;
      resetComposerTemplatesForm();
    }
    renderComposerTemplatesList();
    setComposerTemplatesStatus('Шаблон удалён');
  }
}

function openComposerTemplatesPopover(anchorBtn) {
  var popover = ensureComposerTemplatesPopover();
  composerTemplatesAnchor = anchorBtn || null;
  composerTemplatesQuery = '';
  composerTemplateBeingEdited = null;
  resetComposerTemplatesForm();
  renderComposerTemplatesList();
  popover.hidden = false;
  positionComposerTemplatesPopover();
  syncComposerTemplatesButtonsState(true);
  markFeatureSeen('f-composer-templates');
}

function closeComposerTemplatesPopover() {
  if (composerTemplatesPositionFrame) {
    window.cancelAnimationFrame(composerTemplatesPositionFrame);
    composerTemplatesPositionFrame = 0;
  }
  composerTemplatesAnchor = null;
  if (composerTemplatesPopover) composerTemplatesPopover.hidden = true;
  syncComposerTemplatesButtonsState(false);
}

function toggleComposerTemplatesPopover(anchorBtn) {
  if (composerTemplatesPopover && !composerTemplatesPopover.hidden) {
    closeComposerTemplatesPopover();
    return;
  }
  openComposerTemplatesPopover(anchorBtn);
}

refreshComposerTemplatesUiHook = renderComposerTemplatesList;

if (!window.__FP_COMPOSER_TEMPLATES_BOUND) {
  window.__FP_COMPOSER_TEMPLATES_BOUND = true;
  document.addEventListener('pointerdown', function (event) {
    if (!composerTemplatesPopover || composerTemplatesPopover.hidden) return;
    var target = event.target;
    if (target && target.closest && (target.closest('#forumplus-composer-templates') || target.closest('.fp-composer-templates-btn'))) {
      return;
    }
    closeComposerTemplatesPopover();
  }, true);
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    if (!composerTemplatesPopover || composerTemplatesPopover.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    closeComposerTemplatesPopover();
  }, true);
  window.addEventListener('resize', scheduleComposerTemplatesPosition, { passive: true });
  window.addEventListener('scroll', scheduleComposerTemplatesPosition, { capture: true, passive: true });
}
