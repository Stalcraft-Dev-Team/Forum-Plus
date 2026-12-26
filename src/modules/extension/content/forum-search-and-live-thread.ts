// @ts-nocheck
// Дополнение штатного поиска и таймер обновления открытой темы.

function requestForumRead(action, payload) {
  return new Promise(function (resolve) {
    var id = 'fp-forum-' + crypto.randomUUID();
    var timer = window.setTimeout(function () { finish({ ok: false, temporary: true }); }, 25000);
    function finish(result) {
      window.clearTimeout(timer);
      document.removeEventListener('fpp-qr:response', onResponse);
      resolve(result);
    }
    function onResponse(event) {
      var response;
      try { response = JSON.parse(event.detail); } catch (_error) { return; }
      if (response && response.requestId === id) finish(response.result || { ok: false });
    }
    document.addEventListener('fpp-qr:response', onResponse);
    document.dispatchEvent(new CustomEvent('fpp-qr:request', {
      detail: JSON.stringify({ requestId: id, action: action, payload: payload })
    }));
  });
}

var closeForumSearch = null;
var activeForumSearchInput = null;
// Один последний поиск на время жизни страницы, без DOM-узлов и истории запросов.
var forumSearchSnapshot = null;
var forumSearchBatchSize = 4;
var forumSearchBatchLimit = 5;
var forumSearchPauseMs = 3000;
var forumSearchRetryAt = 0;

function forumSearchByPost(query) {
  return Boolean(query.author || query.keywords || query.images || query.links);
}

async function findForumSearchPage(query, cursor, isCurrent, onProgress) {
  for (var requests = 0; requests < forumSearchBatchSize && isCurrent(); requests++) {
    var seek = cursor.seek;
    var offset = seek ? seek.at * seek.size - 1 : cursor.offset;
    onProgress(Boolean(seek), requests + 1);
    var response = await requestForumRead('forum-search', Object.assign({}, query, { offset: offset, probe: Boolean(seek) }));
    if (!isCurrent()) return null;
    if (!response.ok) return response;
    if (seek) {
      if (Number.isFinite(response.date)) cursor.probeDate = response.date;
      if (response.empty || (Number.isFinite(response.date) && response.date < query.until)) seek.high = seek.at;
      else if (Number.isFinite(response.date)) seek.low = seek.at;
      else {
        cursor.offset = seek.low * seek.size;
        cursor.seek = null;
        continue;
      }
      if (seek.high != null && seek.high - seek.low <= 1) {
        cursor.offset = seek.low * seek.size;
        cursor.seek = null;
      } else {
        seek.at = seek.high == null ? 2 * seek.low : Math.floor((seek.low + seek.high) / 2);
      }
      continue;
    }
    var rows = (response.rows || []).filter(function (row) { return /^\/d\/\d+(?:\/\d+)?$/.test(row.path); });
    if (response.next != null && (!Number.isSafeInteger(response.next) || response.next <= offset)) {
      return { ok: false };
    }
    cursor.scanned += response.scanned || 0;
    if (Number.isFinite(response.throughDate)) {
      cursor.throughDate = Math.min(cursor.throughDate ?? response.throughDate, response.throughDate);
    }
    if (rows.length || response.next == null || !forumSearchByPost(query)) {
      cursor.offset = response.next;
      return { ok: true, rows: rows, next: response.next == null ? null : cursor };
    }
    if (offset === 0 && query.until && response.newer) {
      // The first page is newer than the cutoff. Bracket the date by jumping ahead,
      // then bisect on timestamps until we know the first offset in the period.
      cursor.seek = { low: 1, high: null, at: 2, size: response.next };
    }
    cursor.offset = response.next;
  }
  return isCurrent() ? { ok: true, rows: [], next: cursor } : null;
}

function makeSearchAvatar(row) {
  var avatar = document.createElement('span');
  avatar.className = 'fp-search-avatar';
  avatar.setAttribute('aria-hidden', 'true');
  avatar.textContent = Array.from(row.author || row.title || '?')[0].toLocaleUpperCase();
  if (!row.avatar) return avatar;
  try {
    var url = new URL(row.avatar, location.origin);
    if (url.protocol !== 'https:' || (url.origin !== location.origin && url.hostname !== 'forum-cdn.exbo.net')) return avatar;
    var image = document.createElement('img');
    image.alt = '';
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', function () { image.remove(); }, { once: true });
    image.src = url.href;
    avatar.append(image);
  } catch (_error) { /* Keep the initial when the avatar URL is invalid. */ }
  return avatar;
}

function appendForumSearchSnippet(target, text, query, keywords) {
  var terms = query.trim().split(/\s+/).concat((keywords || '').split(',').map(function (part) { return part.trim(); }));
  var words = [...new Set(terms.filter(Boolean))].sort(function (a, b) { return b.length - a.length; });
  if (!words.length) {
    target.textContent = text;
    return;
  }
  var pattern = new RegExp(words.map(function (word) {
    return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('|'), 'giu');
  var offset = 0;
  for (var match of text.matchAll(pattern)) {
    target.append(text.slice(offset, match.index));
    var highlight = document.createElement('mark');
    highlight.textContent = match[0];
    target.append(highlight);
    offset = match.index + match[0].length;
  }
  target.append(text.slice(offset));
}

function bindForumSearchAuthors(form) {
  var field = form.elements.author;
  var menu = form.querySelector('[data-search-authors]');
  var timer = 0;
  var generation = 0;
  var selected = -1;
  var names = [];

  function dismiss() {
    generation++;
    window.clearTimeout(timer);
    field.removeAttribute('aria-activedescendant');
    field.setAttribute('aria-expanded', 'false');
    menu.hidden = true;
    menu.replaceChildren();
    selected = -1;
    names = [];
  }

  function choose(index) {
    if (!names[index]) return;
    field.value = names[index];
    dismiss();
    field.focus({ preventScroll: true });
    // Уведомить форму о смене автора, не запрашивая подсказки для выбранного ника.
    form.dispatchEvent(new Event('input'));
  }

  field.addEventListener('input', function (event) {
    dismiss();
    var prefix = field.value.trim().replace(/^@/, '').trim();
    if (event.isComposing || prefix.length < 2 || /[,\s@]/.test(prefix)) return;
    var current = generation;
    timer = window.setTimeout(async function () {
      if (current !== generation || document.activeElement !== field || document.hidden) return;
      var result = await requestForumRead('forum-search-users', { prefix: prefix });
      if (current !== generation || document.activeElement !== field || document.hidden || !field.isConnected) return;
      if (!result.ok || !Array.isArray(result.rows)) return;
      for (var row of result.rows.slice(0, 6)) {
        if (typeof row?.author !== 'string' || !row.author || /[,\s@]/.test(row.author)) continue;
        var option = document.createElement('div');
        option.id = menu.id + '-' + names.length;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        option.dataset.searchAuthor = String(names.length);
        names.push(row.author);
        var label = document.createElement('span');
        appendForumSearchSnippet(label, row.author, prefix);
        option.append(makeSearchAvatar(row), label);
        menu.append(option);
      }
      if (!names.length) return;
      menu.hidden = false;
      field.setAttribute('aria-expanded', 'true');
    }, 280);
  });
  menu.addEventListener('mousedown', function (event) { event.preventDefault(); });
  menu.addEventListener('click', function (event) {
    var option = event.target.closest('[data-search-author]');
    if (option) choose(Number(option.dataset.searchAuthor));
  });
  field.addEventListener('blur', dismiss);
  field.addEventListener('keydown', function (event) {
    if (event.isComposing || menu.hidden) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (selected >= 0) menu.children[selected].setAttribute('aria-selected', 'false');
      if (event.key === 'ArrowDown') selected = (selected + 1) % names.length;
      else selected = (selected <= 0 ? names.length : selected) - 1;
      var option = menu.children[selected];
      option.setAttribute('aria-selected', 'true');
      field.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && selected >= 0) choose(selected);
    else if (event.key === 'Escape') dismiss();
    else return;
    event.preventDefault();
    event.stopPropagation();
  });
  return dismiss;
}

// Подложка повторяет текст поля. Сам input сохраняет каретку, выделение и историю правок.
function bindForumSearchKeywords(form) {
  var field = form.elements.keywords;
  var layer = form.querySelector('.fp-search-terms-layer');
  function syncScroll() {
    layer.scrollLeft = field.scrollLeft;
  }
  function syncTerms() {
    var fragment = document.createDocumentFragment();
    field.value.split(',').forEach(function (part, index) {
      if (index) fragment.append(',');
      var term = part.trim();
      if (!term) {
        fragment.append(part);
        return;
      }
      var start = part.indexOf(term);
      var mark = document.createElement('span');
      mark.textContent = term;
      fragment.append(part.slice(0, start), mark, part.slice(start + term.length));
    });
    layer.replaceChildren(fragment);
    syncScroll();
  }
  syncTerms();
  field.addEventListener('input', syncTerms);
  field.addEventListener('scroll', syncScroll);
  form.addEventListener('reset', function () { layer.replaceChildren(); });
}

function forumSearchModeMarkup(name, label, initial, help) {
  var id = 'fp-search-help-' + name;
  function option(value) {
    return '<label><input type="radio" name="' + name + '" value="' + value + '"' +
      (initial === value ? ' checked' : '') + '><span>' + (value === 'and' ? 'И' : 'ИЛИ') + '</span></label>';
  }
  return '<div class="fp-search-mode" role="radiogroup" aria-label="' + label + '" aria-describedby="' + id + '">' +
    option(initial) + option(initial === 'or' ? 'and' : 'or') + '</div>' +
    '<span class="fp-search-help"><button type="button" aria-label="' + label + '. Как работают И и ИЛИ?" ' +
    'aria-expanded="false" aria-controls="' + id + '" aria-describedby="' + id + '">?</button>' +
    '<span id="' + id + '" role="tooltip" hidden>' + help + '</span></span>';
}

function bindForumSearchHints(form, dropdown) {
  var current = null;
  var pinned = false;
  function dismiss() {
    if (!current) return false;
    current.querySelector('button').setAttribute('aria-expanded', 'false');
    current.querySelector('[role="tooltip"]').hidden = true;
    current = null;
    pinned = false;
    return true;
  }
  form.querySelectorAll('.fp-search-help').forEach(function (wrap) {
    var button = wrap.querySelector('button');
    var tip = wrap.querySelector('[role="tooltip"]');
    function show() {
      if (current === wrap) return;
      dismiss();
      current = wrap;
      button.setAttribute('aria-expanded', 'true');
      tip.hidden = false;
      var room = button.getBoundingClientRect().top - dropdown.getBoundingClientRect().top;
      tip.classList.toggle('fp-search-tip-above', room >= tip.offsetHeight + 8);
    }
    wrap.addEventListener('pointerenter', function (event) {
      if (event.pointerType === 'mouse') show();
    });
    wrap.addEventListener('pointerleave', function () {
      if (current === wrap && !pinned) dismiss();
    });
    button.addEventListener('focus', show);
    button.addEventListener('blur', function () { if (current === wrap) dismiss(); });
    button.addEventListener('click', function () {
      if (current === wrap && pinned) dismiss();
      else {
        show();
        pinned = true;
      }
    });
  });
  form.addEventListener('pointerdown', function (event) {
    if (current && !current.contains(event.target)) dismiss();
  });
  return dismiss;
}

function openForumSearch(input) {
  if (!isForumSearchAvailable() || activeForumSearchInput === input) return;
  var root = input.closest('.Search');
  var dropdown = root && root.querySelector('.Search-results');
  if (!dropdown) return;
  if (closeForumSearch) closeForumSearch();
  activeForumSearchInput = input;

  // Keep Mithril's own items and keyboard handling on the original list.
  var tools = document.createElement('li');
  tools.className = 'Dropdown-header fp-forum-search';
  tools.innerHTML =
    '<form aria-label="Фильтры поиска Forum+" tabindex="-1">' +
    '<div class="fp-search-author"><label>Ник автора<input name="author" type="text" maxlength="81" placeholder="Ник или @ник" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="fp-forum-authors"></label>' +
    '<div data-search-authors id="fp-forum-authors" role="listbox" aria-label="Подсказки ников" hidden></div></div>' +
    '<fieldset class="fp-search-period"><legend>Период публикации</legend><div class="fp-search-date-grid">' +
    '<label>С даты<input name="from" type="date"></label><label>По дату включительно<input name="until" type="date"></label></div></fieldset>' +
    '<fieldset aria-labelledby="fp-search-keywords-label"><div class="fp-search-mode-row">' +
    '<label id="fp-search-keywords-label" for="fp-search-keywords">Ключевые слова</label>' +
    forumSearchModeMarkup('keywordMode', 'Сочетание ключевых слов', 'or',
      '<b>ИЛИ</b> — достаточно одного слова или фразы из списка.<br><b>И</b> — в сообщении должны быть все слова и фразы из списка.') +
    '</div><div class="fp-search-terms"><div class="fp-search-terms-layer" aria-hidden="true"></div>' +
    '<input id="fp-search-keywords" name="keywords" type="text" maxlength="320" placeholder="Слова и фразы через запятую" autocomplete="off" spellcheck="false"></div></fieldset>' +
    '<div class="fp-search-mode-row fp-search-join"><span>Связь фильтров</span>' +
    forumSearchModeMarkup('filterMode', 'Связь ключевых слов и вложений', 'and',
      '<b>И</b> — сообщение подходит по словам и по вложениям.<br><b>ИЛИ</b> — достаточно одного из двух фильтров. Пустой фильтр пропускается.') +
    '</div><fieldset aria-labelledby="fp-search-types-label"><div class="fp-search-mode-row">' +
    '<span id="fp-search-types-label">Вложенный контент</span>' +
    forumSearchModeMarkup('contentMode', 'Сочетание типов вложений', 'or',
      '<b>ИЛИ</b> — достаточно любого отмеченного типа.<br><b>И</b> — в сообщении нужны все отмеченные типы. Например, и изображение, и ссылка.') +
    '</div>' +
    '<div class="fp-search-types"><label><input type="checkbox" name="images">Изображения</label>' +
    '<label><input type="checkbox" name="links">Ссылки</label></div></fieldset>' +
    '<button type="submit">Найти</button><button type="reset">Сбросить</button></form>' +
    '<p data-search-status role="status"></p><p data-search-coverage hidden></p>' +
    '<div class="fp-search-progress" hidden><progress aria-label="Ход поиска"></progress>' +
    '<span data-search-countdown></span><button type="button" data-search-cancel>Пауза</button></div><ol data-search-results></ol>' +
    '<nav class="fp-search-pages" aria-label="Страницы результатов" hidden><button type="button" data-search-back>Предыдущие</button>' +
    '<button type="button" data-search-more>Следующие</button></nav>';
  var form = tools.querySelector('form');
  var saved = forumSearchSnapshot;
  forumSearchSnapshot = null;
  if (saved) {
    // У форума может быть новый запрос после перехода на другую страницу.
    if (!input.value && saved.query) {
      input.value = saved.query;
      // Flarum хранит запрос отдельно и перерисовывает поле из своей модели.
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    for (var [name, value] of saved.fields) {
      var field = form.elements.namedItem(name);
      if (!field) continue;
      if (field.type === 'checkbox') field.checked = true;
      else field.value = value;
    }
  }
  var dismissAuthors = bindForumSearchAuthors(form);
  bindForumSearchKeywords(form);
  var dismissHint = bindForumSearchHints(form, dropdown);
  var submit = form.querySelector('button[type="submit"]');
  var status = tools.querySelector('[data-search-status]');
  var coverage = tools.querySelector('[data-search-coverage]');
  var list = tools.querySelector('[data-search-results]');
  var pager = tools.querySelector('.fp-search-pages');
  var back = tools.querySelector('[data-search-back]');
  var more = tools.querySelector('[data-search-more]');
  var cancel = tools.querySelector('[data-search-cancel]');
  var progressBox = tools.querySelector('.fp-search-progress');
  var progress = progressBox.querySelector('progress');
  var countdown = tools.querySelector('[data-search-countdown]');
  var pausedMessage = 'Поиск на паузе. Нажмите «Продолжить поиск», когда будете готовы.';
  var pageSize = 4;
  var pageIndex = 0;
  var pageStarts = [0];
  var results = [];
  var nextOffset = null;
  var retryTimer = 0;
  var waiting = false;
  var batchesLeft = 0;
  var temporaryFailures = 0;
  var loading = false;
  var activeQuery = null;
  var revision = 0;
  var closed = false;
  var events = new AbortController();
  var listenerOptions = { signal: events.signal };
  var touchSearch = window.matchMedia('(pointer: coarse)').matches;
  tools.addEventListener('pointerdown', function (event) {
    touchSearch = event.pointerType === 'touch' || event.pointerType === 'pen';
  });

  // Перед скрытием или блокировкой кнопки удерживаем фокус внутри поиска.
  // На сенсорном экране фокус в текстовом поле поднимает клавиатуру.
  function moveSearchFocus() {
    (touchSearch ? form : input).focus({ preventScroll: true });
  }

  function updateSearchActions(label) {
    if ((loading || waiting) && (document.activeElement === submit || pager.contains(document.activeElement))) {
      moveSearchFocus();
    }
    submit.disabled = loading || waiting;
    submit.textContent = label || (nextOffset ? 'Продолжить поиск' : 'Найти');
  }

  function clearResults() {
    revision++;
    window.clearTimeout(retryTimer);
    if (!closed && (document.activeElement === cancel || pager.contains(document.activeElement) ||
        list.contains(document.activeElement))) moveSearchFocus();
    results = [];
    pageIndex = 0;
    pageStarts = [0];
    nextOffset = null;
    activeQuery = null;
    loading = false;
    waiting = false;
    batchesLeft = 0;
    temporaryFailures = 0;
    progressBox.hidden = true;
    countdown.textContent = '';
    coverage.hidden = true;
    coverage.textContent = '';
    status.textContent = '';
    pager.hidden = true;
    back.disabled = more.disabled = true;
    list.replaceChildren();
    updateSearchActions();
  }

  function pageEnd() {
    return pageStarts[pageIndex + 1] ?? Math.min(results.length, pageStarts[pageIndex] + pageSize);
  }

  function renderSearchCoverage(cursor) {
    var lines = ['Проверено сообщений: ' + cursor.scanned.toLocaleString('ru-RU')];
    if (forumSearchByPost(activeQuery) && Number.isFinite(cursor.throughDate)) {
      lines.push('Дошли до ' + new Date(cursor.throughDate).toLocaleDateString('ru-RU', { dateStyle: 'medium' }));
    } else if (forumSearchByPost(activeQuery) && Number.isFinite(cursor.probeDate)) {
      lines = ['Ищем начало периода · Сейчас около ' + new Date(cursor.probeDate).toLocaleDateString('ru-RU', { dateStyle: 'medium' })];
    }
    coverage.textContent = lines.join(' · ');
    coverage.hidden = false;
  }

  // В узком окне форма может занять всю высоту списка. Прокручиваем только сам список.
  function revealSearchStatus() {
    if (!status.textContent || closed) return;
    var box = dropdown.getBoundingClientRect();
    var top = status.getBoundingClientRect().top;
    var visibleTop = Math.max(box.top + 8, box.bottom - 220);
    if (top > visibleTop) dropdown.scrollTop += top - visibleTop;
    else if (top < box.top) dropdown.scrollTop += top - box.top - 8;
  }

  function renderResults() {
    var pageStart = pageStarts[pageIndex];
    var end = pageEnd();
    if (list.contains(document.activeElement) || (document.activeElement === back && !pageIndex) ||
        (document.activeElement === more && end >= results.length)) {
      moveSearchFocus();
    }
    list.replaceChildren();
    for (var row of results.slice(pageStart, end)) {
      var li = document.createElement('li');
      var link = document.createElement('a');
      link.href = row.path;
      link.className = 'fp-search-result';
      link.appendChild(makeSearchAvatar(row));
      var content = document.createElement('span');
      content.className = 'fp-search-result-content';
      link.appendChild(content);
      var header = document.createElement('span');
      header.className = 'fp-search-result-head';
      var title = document.createElement('span');
      title.className = 'fp-search-result-title';
      title.textContent = row.title || 'Открыть сообщение';
      header.appendChild(title);
      if (row.number != null) {
        var number = document.createElement('span');
        number.className = 'fp-search-post-id';
        number.textContent = '#' + row.number;
        header.appendChild(number);
      }
      content.appendChild(header);
      var meta = document.createElement('span');
      meta.className = 'fp-search-result-meta';
      if (row.author) {
        var author = document.createElement('span');
        author.textContent = '@' + row.author;
        meta.appendChild(author);
      }
      if (row.date != null) {
        var date = document.createElement('time');
        var stamp = new Date(row.date);
        date.dateTime = stamp.toISOString();
        date.textContent = stamp.toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });
        meta.appendChild(date);
      }
      if (meta.childElementCount) content.appendChild(meta);
      if (row.snippet) {
        var snippet = document.createElement('span');
        snippet.className = 'fp-search-result-snippet';
        appendForumSearchSnippet(snippet, row.snippet, activeQuery.query, activeQuery.keywords);
        content.appendChild(snippet);
      }
      li.appendChild(link);
      list.appendChild(li);
    }
    back.disabled = pageIndex === 0 || loading || waiting;
    more.disabled = end >= results.length || loading || waiting;
    pager.hidden = pageIndex === 0 && end >= results.length;
    updateSearchActions();
    status.textContent = end > pageStart
      ? 'Результаты ' + (pageStart + 1) + '–' + end
      : (pager.hidden ? 'Ничего не найдено.' : 'Пока нет совпадений.');
    revealSearchStatus();
  }

  function waitForSearch(nextPage, until, message) {
    var started = Date.now();
    var request = revision;
    waiting = true;
    updateSearchActions('Ожидание');
    progressBox.hidden = false;
    progress.max = Math.max(1, until - started);
    status.textContent = message;
    more.disabled = true;
    back.disabled = true;
    function tick() {
      if (request !== revision || closed || discardChangedSearch()) return;
      var remaining = until - Date.now();
      progress.value = progress.max - Math.max(0, remaining);
      if (remaining > 0) {
        countdown.textContent = (batchesLeft ? 'Автопродолжение через ' : 'Кнопка станет доступна через ') + Math.ceil(remaining / 1000) + ' с';
        retryTimer = window.setTimeout(tick, Math.min(1000, remaining));
      } else {
        waiting = false;
        countdown.textContent = '';
        if (batchesLeft) void runSearch(nextPage, true);
        else {
          progressBox.hidden = true;
          renderResults();
          status.textContent = 'Пауза закончилась. Нажмите «Продолжить поиск».';
        }
      }
    }
    tick();
  }

  function currentSearchText() {
    return input.value.trim().slice(0, 160);
  }

  // Flarum может перезаписать строку без input, в том числе между страницами.
  function discardChangedSearch() {
    if (!activeQuery || activeQuery.query === currentSearchText()) return false;
    clearResults();
    return true;
  }

  // Между восстановлением списка и переходом Flarum может изменить поле без input.
  function guardSearchResult(event) {
    if (!discardChangedSearch()) return;
    event.preventDefault();
    event.stopPropagation();
  }
  ['click', 'auxclick', 'contextmenu', 'dragstart'].forEach(function (type) {
    list.addEventListener(type, guardSearchResult, true);
  });

  async function runSearch(nextPage, automatic) {
    if (!nextPage && !automatic) {
      clearResults();
      var fields = new FormData(form);
      var query = currentSearchText();
      var author = String(fields.get('author')).trim().replace(/^@/, '').trim();
      var keywords = String(fields.get('keywords')).split(',').map(function (part) {
        return part.trim().replace(/\s+/g, ' ');
      }).filter(Boolean).join(',');
      var images = fields.has('images');
      var links = fields.has('links');
      var from = fields.get('from') ? new Date(fields.get('from') + 'T00:00:00') : null;
      var until = fields.get('until') ? new Date(fields.get('until') + 'T00:00:00') : null;
      if (until) until.setDate(until.getDate() + 1);
      if (author.length > 80 || /[@,\s]/.test(author) || (!author && fields.get('author').trim())) {
        status.textContent = 'Укажите один ник без пробелов. Знак @ в начале необязателен.';
        return;
      }
      if (from && until && from >= until) {
        status.textContent = 'Дата начала должна быть не позже даты окончания.';
        return;
      }
      if (!author && !keywords && !images && !links && (!query || from || until)) {
        status.textContent = from || until
          ? 'Для поиска по датам укажите автора, ключевые слова или тип вложения.'
          : 'Введите запрос, ник автора, ключевые слова или выберите тип вложения.';
        return;
      }
      activeQuery = {
        query: query, author: author, from: from?.getTime(), until: until?.getTime(), keywords: keywords,
        images: images, links: links, keywordMode: fields.get('keywordMode'),
        filterMode: fields.get('filterMode'), contentMode: fields.get('contentMode')
      };
    }
    if (!activeQuery) return;
    if (!automatic) {
      batchesLeft = forumSearchBatchLimit;
      temporaryFailures = 0;
    }
    window.clearTimeout(retryTimer);
    var cursor = nextOffset || { offset: 0, seek: null, scanned: 0, throughDate: null, probeDate: null };
    nextOffset = cursor;
    if (forumSearchRetryAt > Date.now()) {
      renderResults();
      waitForSearch(nextPage, forumSearchRetryAt, 'Форум попросил подождать.');
      return;
    }
    batchesLeft--;
    var request = ++revision;
    var endBeforeRequest = pageEnd();
    var wasOnLastPage = endBeforeRequest === results.length;
    loading = true;
    updateSearchActions('Поиск идёт');
    more.disabled = true;
    back.disabled = true;
    status.textContent = 'Ищем…';
    renderSearchCoverage(cursor);
    progressBox.hidden = false;
    progress.max = forumSearchBatchSize;
    progress.value = 0;
    countdown.textContent = '';
    function isCurrentSearchRequest() {
      return request === revision && !closed && !discardChangedSearch();
    }
    var response = await findForumSearchPage(activeQuery, cursor, isCurrentSearchRequest, function (seeking, step) {
      renderSearchCoverage(cursor);
      status.textContent = seeking ? 'Переходим к выбранной дате…' : 'Проверяем сообщения…';
      progress.value = step - 1;
      countdown.textContent = 'Шаг ' + step + ' из ' + forumSearchBatchSize + ' · Подождите';
    });
    if (!response || !isCurrentSearchRequest()) return;
    loading = false;
    renderSearchCoverage(cursor);
    if (document.activeElement === cancel) moveSearchFocus();
    progressBox.hidden = true;
    if (!response.ok) {
      if (response.retryAt) forumSearchRetryAt = Math.max(forumSearchRetryAt, response.retryAt);
      renderResults();
      if (response.retryAt) waitForSearch(nextPage, forumSearchRetryAt, 'Форум ограничил частоту запросов.');
      else if ((response.busy || response.temporary) && batchesLeft && temporaryFailures < 2) {
        temporaryFailures++;
        waitForSearch(nextPage, Date.now() + forumSearchPauseMs, 'Форум пока не ответил. Ничего нажимать не нужно.');
      } else {
        updateSearchActions('Повторить поиск');
        status.textContent = 'Поиск остановлен. Нажмите «Повторить поиск» — он начнётся с этого места.';
        if (response.status === 401 || response.status === 403) {
          status.textContent = 'Форум отказал в доступе. Проверьте, что вы вошли в аккаунт, затем нажмите «Повторить поиск».';
        } else if (response.status === 400 || response.status === 422) {
          status.textContent = 'Форум отклонил запрос. Проверьте ник и даты. Чтобы попробовать снова с теми же фильтрами, нажмите «Повторить поиск».';
        }
      }
      return;
    }
    temporaryFailures = 0;
    var existingPaths = new Set(results.map(function (row) { return row.path; }));
    for (var row of response.rows) {
      if (!existingPaths.has(row.path)) {
        existingPaths.add(row.path);
        results.push(row);
      }
    }
    if (nextPage && wasOnLastPage && endBeforeRequest > pageStarts[pageIndex] && endBeforeRequest < results.length) {
      pageStarts.push(endBeforeRequest);
      pageIndex++;
    }
    nextOffset = response.next;
    // Keep focus in the search if the final server page returned no matches.
    if (nextPage && pageStarts.length === 1 && results.length <= pageSize && nextOffset == null &&
        pager.contains(document.activeElement)) moveSearchFocus();
    renderResults();
    if (!response.rows.length && nextOffset != null) {
      if (batchesLeft) waitForSearch(nextPage, Date.now() + forumSearchPauseMs, cursor.seek ? 'Уточняем начало выбранного периода.' : 'Пока нет совпадений.');
      else status.textContent = 'Достигнут лимит одного запуска. Нажмите «Продолжить поиск», чтобы проверить следующие сообщения.';
    }
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    dismissAuthors();
    dismissHint();
    discardChangedSearch();
    if (!loading && !waiting) {
      if (touchSearch && document.activeElement?.matches('input')) moveSearchFocus();
      void runSearch(Boolean(nextOffset));
      revealSearchStatus();
    }
  });
  cancel.addEventListener('click', function () {
    if (discardChangedSearch()) return;
    revision++;
    window.clearTimeout(retryTimer);
    loading = false;
    waiting = false;
    batchesLeft = 0;
    moveSearchFocus();
    progressBox.hidden = true;
    countdown.textContent = '';
    renderResults();
    status.textContent = pausedMessage;
  });
  form.addEventListener('reset', function () {
    dismissAuthors();
    dismissHint();
    clearResults();
    dropdown.scrollTop = 0;
    moveSearchFocus();
  });
  back.addEventListener('click', function () {
    if (discardChangedSearch() || loading || waiting || !pageIndex) return;
    pageIndex--;
    renderResults();
  });
  more.addEventListener('click', function () {
    if (discardChangedSearch() || loading || waiting) return;
    if (pageEnd() < results.length) {
      if (pageStarts[pageIndex + 1] == null) pageStarts.push(pageEnd());
      pageIndex++;
      renderResults();
    }
  });
  tools.addEventListener('mousedown', function (event) {
    event.stopPropagation();
    // Whitespace should not blur the search input. Let the controls take focus normally.
    if (!event.target.closest('input, button, a[href]')) event.preventDefault();
  });
  tools.addEventListener('click', function (event) { event.stopPropagation(); });
  tools.addEventListener('keydown', function (event) {
    event.stopPropagation();
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (dismissHint()) return;
    document.activeElement?.blur();
    closeForumSearch?.();
  });
  function onQueryChange() {
    dismissHint();
    clearResults();
  }
  input.addEventListener('input', onQueryChange, listenerOptions);
  form.addEventListener('input', onQueryChange);
  // Пока открыта панель, Escape закрывает её. Иначе Flarum сбросит запрос
  // в своей модели и очистит строку при следующей перерисовке.
  root.addEventListener('keydown', function (event) {
    if (event.target !== input || event.key !== 'Escape' || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    if (dismissHint()) return;
    input.blur();
    closeForumSearch?.();
  }, { signal: events.signal, capture: true });
  root.addEventListener('click', function (event) {
    if (event.target.closest('.Search-clear')) {
      input.value = '';
      onQueryChange();
    }
  }, listenerOptions);
  root.addEventListener('focusout', function (event) {
    if (root.contains(event.relatedTarget)) return;
    queueMicrotask(function () {
      if (!closed && !root.contains(document.activeElement)) closeForumSearch?.();
    });
  }, listenerOptions);
  document.addEventListener('pointerdown', function (event) {
    if (!root.contains(event.target)) closeForumSearch?.();
  }, { signal: events.signal, capture: true });

  // Flarum hides the list when focus moves from the search field to a filter.
  // Keep it accessible while the shared search surface is open.
  var hiddenByForum = dropdown.getAttribute('aria-hidden');
  var observer = new MutationObserver(function () {
    if (dropdown.hasAttribute('aria-hidden')) {
      hiddenByForum = dropdown.getAttribute('aria-hidden');
      dropdown.removeAttribute('aria-hidden');
    }
  });
  dropdown.removeAttribute('aria-hidden');
  observer.observe(dropdown, { attributes: true, attributeFilter: ['aria-hidden'] });
  root.setAttribute('data-fp-forum-search-open', '');
  dropdown.prepend(tools);
  function fitSearchDropdown() {
    var width = Math.min(410, window.innerWidth - 24);
    root.toggleAttribute('data-fp-search-align-left', root.getBoundingClientRect().right < width + 12);
    var box = dropdown.getBoundingClientRect();
    var room = window.innerHeight - box.top - 12;
    var launcher = document.getElementById('exbo-qr-theme-launch')?.getBoundingClientRect();
    if (launcher && launcher.left < box.right && launcher.right > box.left && launcher.top > box.top + 100) {
      room = Math.min(room, launcher.top - box.top - 8);
    }
    dropdown.style.setProperty('--fp-search-room', Math.max(80, room) + 'px');
  }
  fitSearchDropdown();
  window.addEventListener('resize', fitSearchDropdown, listenerOptions);

  if (saved && input.value === saved.query) {
    if (saved.activeQuery) {
      activeQuery = saved.activeQuery;
      results = saved.results;
      pageIndex = saved.pageIndex;
      pageStarts = saved.pageStarts;
      nextOffset = saved.nextOffset;
      renderResults();
      coverage.textContent = saved.coverage;
      coverage.hidden = !saved.coverage;
      updateSearchActions(saved.submit);
    }
    status.textContent = saved.status;
    dropdown.scrollTop = saved.scrollTop;
  }
  saved = null;

  closeForumSearch = function () {
    closed = true;
    window.clearTimeout(retryTimer);
    dismissAuthors();
    discardChangedSearch();
    var paused = loading || waiting;
    forumSearchSnapshot = {
      query: input.value, fields: new FormData(form), activeQuery: activeQuery,
      results: results, pageIndex: pageIndex, pageStarts: pageStarts, nextOffset: nextOffset,
      coverage: coverage.textContent, scrollTop: dropdown.scrollTop,
      submit: paused ? '' : submit.textContent,
      status: paused ? pausedMessage : status.textContent
    };
    events.abort();
    observer.disconnect();
    root.removeAttribute('data-fp-forum-search-open');
    root.removeAttribute('data-fp-search-align-left');
    dropdown.style.removeProperty('--fp-search-room');
    if (!root.classList.contains('open') && hiddenByForum != null) dropdown.setAttribute('aria-hidden', hiddenByForum);
    tools.remove();
    activeForumSearchInput = null;
    closeForumSearch = null;
  };
}

// Фильтры поиска Forum+ включены по умолчанию; выключаются тумблером «Фильтры поиска Forum+»
// в панели Forum+ и общим мастер-тумблером. Слушатели висят всегда, проверка — на открытии.
function isForumSearchAvailable() {
  return isForumPlusActive() && settings.ui.forumSearchEnabled;
}

function activateForumSearch(event) {
  if (!isForumSearchAvailable()) return;
  var input = event.target.closest?.('.Search .Search-input input');
  if (input) openForumSearch(input);
}

document.addEventListener('focusin', activateForumSearch);
document.addEventListener('click', activateForumSearch);
// Крестик остаётся в шапке после закрытия панели. Фильтры оставляем, как
// при редактировании строки, а старые результаты и курсор больше не нужны.
document.addEventListener('click', function (event) {
  if (forumSearchSnapshot && event.target.closest?.('.Search .Search-clear')) {
    forumSearchSnapshot = { fields: forumSearchSnapshot.fields };
  }
}, true);
document.addEventListener('fpp-qr:route-change', function () { closeForumSearch?.(); });

function syncForumSearch() {
  if (!isForumSearchAvailable()) {
    closeForumSearch?.();
    forumSearchSnapshot = null;
  }
}

var liveDiscussionId = '';
var liveDiscussionTimer = 0;
var liveDiscussionPending = false;
var liveDiscussionMinDelay = 5000;
var liveDiscussionMaxDelay = 10000;
var liveDiscussionDelay = 0;

function nextLiveDiscussionDelay() {
  return liveDiscussionMinDelay + Math.floor(Math.random() * (liveDiscussionMaxDelay - liveDiscussionMinDelay + 1));
}

function syncLiveDiscussion() {
  var match = /^\/d\/(\d+)(?:[-/]|$)/.exec(location.pathname);
  var id = match && isForumPlusActive() && settings.ui.liveDiscussionEnabled && !document.hidden ? match[1] : '';
  if (id !== liveDiscussionId) {
    window.clearTimeout(liveDiscussionTimer);
    liveDiscussionTimer = 0;
    liveDiscussionId = id;
    liveDiscussionDelay = nextLiveDiscussionDelay();
  }
  if (!id || liveDiscussionTimer || liveDiscussionPending) return;
  liveDiscussionTimer = window.setTimeout(async function () {
    liveDiscussionTimer = 0;
    liveDiscussionPending = true;
    var response = await requestForumRead('refresh-discussion', { id: id });
    liveDiscussionPending = false;
    if (liveDiscussionId === id) {
      liveDiscussionDelay = response.ok ? nextLiveDiscussionDelay() : Math.min(liveDiscussionDelay * 2, 120000);
    }
    syncLiveDiscussion();
  }, liveDiscussionDelay);
}

document.addEventListener('visibilitychange', syncLiveDiscussion);
document.addEventListener('fpp-qr:route-change', syncLiveDiscussion);
