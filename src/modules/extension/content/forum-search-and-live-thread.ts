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
var forumSearchBatchSize = 4;
var forumSearchBatchLimit = 5;
var forumSearchPauseMs = 3000;
var forumSearchRetryAt = 0;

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
    if (rows.length || response.next == null || !query.author) {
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

function appendForumSearchSnippet(target, text, query) {
  var words = [...new Set(query.trim().split(/\s+/).filter(Boolean))].sort(function (a, b) { return b.length - a.length; });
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
    '<form aria-label="Фильтры поиска"><label>Ник автора<input name="author" type="text" maxlength="80" placeholder="@username"></label>' +
    '<fieldset class="fp-search-period"><legend>Период публикации</legend><div class="fp-search-date-grid">' +
    '<label>С даты<input name="from" type="date"></label><label>По дату включительно<input name="until" type="date"></label></div></fieldset>' +
    '<button type="submit">Найти</button><button type="reset">Сбросить</button></form>' +
    '<p data-search-status role="status"></p><p data-search-coverage hidden></p>' +
    '<div class="fp-search-progress" hidden><progress aria-label="Ход поиска"></progress>' +
    '<span data-search-countdown></span><button type="button" data-search-cancel>Пауза</button></div><ol data-search-results></ol>' +
    '<nav class="fp-search-pages" aria-label="Страницы результатов" hidden><button type="button" data-search-back>Предыдущие</button>' +
    '<button type="button" data-search-more>Следующие</button></nav>';
  var form = tools.querySelector('form');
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

  function updateSearchActions(label) {
    if ((loading || waiting) && (document.activeElement === submit || pager.contains(document.activeElement))) {
      input.focus({ preventScroll: true });
    }
    submit.disabled = loading || waiting;
    submit.textContent = label || (nextOffset ? 'Продолжить поиск' : 'Найти');
  }

  function clearResults() {
    revision++;
    window.clearTimeout(retryTimer);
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
    status.textContent = '';
    pager.hidden = true;
    list.replaceChildren();
    updateSearchActions();
  }

  function pageEnd() {
    return pageStarts[pageIndex + 1] ?? Math.min(results.length, pageStarts[pageIndex] + pageSize);
  }

  function renderSearchCoverage(cursor) {
    var lines = ['Проверено сообщений: ' + cursor.scanned.toLocaleString('ru-RU')];
    if (activeQuery?.author && Number.isFinite(cursor.throughDate)) {
      lines.push('Дошли до ' + new Date(cursor.throughDate).toLocaleDateString('ru-RU', { dateStyle: 'medium' }));
    } else if (activeQuery?.author && Number.isFinite(cursor.probeDate)) {
      lines = ['Ищем начало периода · Сейчас около ' + new Date(cursor.probeDate).toLocaleDateString('ru-RU', { dateStyle: 'medium' })];
    }
    coverage.textContent = lines.join(' · ');
    coverage.hidden = false;
  }

  function renderResults() {
    var pageStart = pageStarts[pageIndex];
    var end = pageEnd();
    if (list.contains(document.activeElement) || (document.activeElement === back && !pageIndex) ||
        (document.activeElement === more && end >= results.length)) {
      input.focus({ preventScroll: true });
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
        appendForumSearchSnippet(snippet, row.snippet, activeQuery?.query || '');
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
      if (request !== revision || closed) return;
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

  async function runSearch(nextPage, automatic) {
    if (!nextPage && !automatic) {
      clearResults();
      var fields = new FormData(form);
      var query = input.value.trim();
      var author = String(fields.get('author')).trim().replace(/^@/, '');
      var from = fields.get('from') ? new Date(fields.get('from') + 'T00:00:00') : null;
      var until = fields.get('until') ? new Date(fields.get('until') + 'T00:00:00') : null;
      if (until) until.setDate(until.getDate() + 1);
      if ((!query && !author) || ((from || until) && !author) || /[,\s]/.test(author) || (from && until && from >= until)) {
        status.textContent = 'Укажите ключевые слова или ник. Для поиска по датам укажите ник автора и проверьте период.';
        return;
      }
      activeQuery = { query: query, author: author, from: from?.getTime(), until: until?.getTime() };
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
    var response = await findForumSearchPage(activeQuery, cursor, function () {
      return request === revision && !closed;
    }, function (seeking, step) {
      renderSearchCoverage(cursor);
      status.textContent = seeking ? 'Переходим к выбранной дате…' : 'Проверяем сообщения…';
      progress.value = step - 1;
      countdown.textContent = 'Шаг ' + step + ' из ' + forumSearchBatchSize + ' · Подождите';
    });
    if (!response) return;
    loading = false;
    renderSearchCoverage(cursor);
    if (document.activeElement === cancel) input.focus();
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
        pager.contains(document.activeElement)) input.focus();
    renderResults();
    if (!response.rows.length && nextOffset != null) {
      if (batchesLeft) waitForSearch(nextPage, Date.now() + forumSearchPauseMs, cursor.seek ? 'Уточняем начало выбранного периода.' : 'Пока нет совпадений.');
      else status.textContent = 'Достигнут лимит одного запуска. Нажмите «Продолжить поиск», чтобы проверить следующие сообщения.';
    }
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!loading && !waiting) void runSearch(Boolean(nextOffset));
  });
  cancel.addEventListener('click', function () {
    revision++;
    window.clearTimeout(retryTimer);
    loading = false;
    waiting = false;
    batchesLeft = 0;
    input.focus();
    progressBox.hidden = true;
    countdown.textContent = '';
    renderResults();
    status.textContent = 'Поиск на паузе. Нажмите «Продолжить поиск», когда будете готовы.';
  });
  form.addEventListener('reset', function () {
    clearResults();
    input.focus();
  });
  back.addEventListener('click', function () {
    if (loading || !pageIndex) return;
    pageIndex--;
    renderResults();
  });
  more.addEventListener('click', function () {
    if (loading) return;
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
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    document.activeElement?.blur();
    closeForumSearch?.();
  });
  function onQueryChange() {
    clearResults();
  }
  input.addEventListener('input', onQueryChange, listenerOptions);
  form.addEventListener('input', onQueryChange);
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeForumSearch?.();
  }, listenerOptions);
  root.addEventListener('click', function (event) {
    if (event.target.closest('.Search-clear')) onQueryChange();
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
    var room = window.innerHeight - dropdown.getBoundingClientRect().top - 12;
    dropdown.style.setProperty('--fp-search-room', Math.max(80, room) + 'px');
  }
  fitSearchDropdown();
  window.addEventListener('resize', fitSearchDropdown, listenerOptions);

  closeForumSearch = function () {
    closed = true;
    clearResults();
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
document.addEventListener('fpp-qr:route-change', function () { closeForumSearch?.(); });

function syncForumSearch() {
  if (!isForumSearchAvailable()) closeForumSearch?.();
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
