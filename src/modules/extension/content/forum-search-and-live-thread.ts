// @ts-nocheck
// Дополнение штатного поиска и таймер обновления открытой темы.

function requestForumRead(action, payload) {
  return new Promise(function (resolve) {
    var id = 'fp-forum-' + crypto.randomUUID();
    var timer = window.setTimeout(function () { finish({ ok: false }); }, 25000);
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

async function findForumSearchPage(query, offset, isCurrent, onProgress) {
  while (isCurrent()) {
    var response = await requestForumRead('forum-search', Object.assign({}, query, { offset: offset }));
    if (!isCurrent()) return null;
    if (!response.ok) return response;
    var rows = (response.rows || []).filter(function (row) { return /^\/d\/\d+(?:\/\d+)?$/.test(row.path); });
    if (response.next != null && (!Number.isSafeInteger(response.next) || response.next <= (offset || 0))) {
      return { ok: false };
    }
    if (rows.length || response.next == null || (!query.from && !query.until)) {
      return { ok: true, rows: rows, next: response.next };
    }
    offset = response.next;
    onProgress(offset);
  }
  return null;
}

function openForumSearch(input) {
  if (!isForumPlusActive() || activeForumSearchInput === input) return;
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
    '<div class="fp-search-period"><label>С<input name="from" type="date"></label><label>По<input name="until" type="date"></label></div>' +
    '<button type="submit" aria-label="Применить фильтры">Применить</button><button type="reset" aria-label="Сбросить фильтры">Сбросить</button></form>' +
    '<p data-search-status role="status"></p><button type="button" data-search-cancel hidden>Отменить поиск</button><ol data-search-results></ol>' +
    '<nav class="fp-search-pages" aria-label="Страницы результатов" hidden><button type="button" data-search-back>Назад</button>' +
    '<button type="button" data-search-more>Дальше</button></nav>';
  var form = tools.querySelector('form');
  var status = tools.querySelector('[data-search-status]');
  var list = tools.querySelector('[data-search-results]');
  var pager = tools.querySelector('.fp-search-pages');
  var back = tools.querySelector('[data-search-back]');
  var more = tools.querySelector('[data-search-more]');
  var cancel = tools.querySelector('[data-search-cancel]');
  var pageSize = 3;
  var pageIndex = 0;
  var pageStarts = [0];
  var results = [];
  var nextOffset = null;
  var loading = false;
  var activeQuery = null;
  var filtersApplied = false;
  var revision = 0;
  var inputTimer = 0;
  var closed = false;
  var events = new AbortController();
  var listenerOptions = { signal: events.signal };

  function clearResults() {
    revision++;
    window.clearTimeout(inputTimer);
    results = [];
    pageIndex = 0;
    pageStarts = [0];
    nextOffset = null;
    activeQuery = null;
    loading = false;
    cancel.hidden = true;
    status.textContent = '';
    pager.hidden = true;
    list.replaceChildren();
  }

  function pageEnd() {
    return pageStarts[pageIndex + 1] ?? Math.min(results.length, pageStarts[pageIndex] + pageSize);
  }

  function renderResults() {
    var pageStart = pageStarts[pageIndex];
    var end = pageEnd();
    list.replaceChildren();
    for (var row of results.slice(pageStart, end)) {
      var li = document.createElement('li');
      var link = document.createElement('a');
      link.href = row.path;
      link.textContent = row.title || 'Открыть сообщение';
      li.appendChild(link);
      if (row.date != null) {
        var date = document.createElement('time');
        date.textContent = new Date(row.date).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
        li.appendChild(date);
      }
      if (row.snippet) {
        var snippet = document.createElement('p');
        snippet.textContent = row.snippet;
        li.appendChild(snippet);
      }
      list.appendChild(li);
    }
    back.setAttribute('aria-disabled', String(pageIndex === 0));
    more.setAttribute('aria-disabled', String(end >= results.length && nextOffset == null));
    pager.hidden = pageStarts.length === 1 && end >= results.length && nextOffset == null;
    status.textContent = results.length
      ? 'Результаты ' + (pageStart + 1) + '–' + end
      : (pager.hidden ? 'Ничего не найдено.' : 'Пока нет совпадений. Можно искать дальше.');
  }

  async function runSearch(nextPage) {
    if (!nextPage) {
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
      filtersApplied = Boolean(author);
    }
    var request = ++revision;
    var endBeforeRequest = pageEnd();
    loading = true;
    more.setAttribute('aria-disabled', 'true');
    back.setAttribute('aria-disabled', 'true');
    status.textContent = 'Ищем…';
    cancel.hidden = !(activeQuery.from || activeQuery.until);
    var response = await findForumSearchPage(activeQuery, nextOffset, function () {
      return request === revision && !closed;
    }, function (checked) {
      nextOffset = checked;
      status.textContent = 'Ищем по датам… Проверено сообщений автора: ' + checked;
    });
    if (!response) return;
    loading = false;
    if (document.activeElement === cancel) input.focus();
    cancel.hidden = true;
    if (!response.ok) {
      renderResults();
      status.textContent = 'Поиск недоступен. Попробуйте ещё раз.';
      return;
    }
    results.push(...response.rows);
    if (nextPage && endBeforeRequest > pageStarts[pageIndex] && endBeforeRequest < results.length) {
      pageStarts.push(endBeforeRequest);
      pageIndex++;
    }
    nextOffset = response.next;
    // Keep focus in the search if the final server page returned no matches.
    if (nextPage && pageStarts.length === 1 && results.length <= pageSize && nextOffset == null &&
        pager.contains(document.activeElement)) input.focus();
    renderResults();
  }

  form.addEventListener('submit', function (event) { event.preventDefault(); runSearch(false); });
  cancel.addEventListener('click', function () {
    revision++;
    loading = false;
    input.focus();
    cancel.hidden = true;
    renderResults();
    status.textContent = 'Поиск остановлен.';
  });
  form.addEventListener('reset', function () {
    filtersApplied = false;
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
    } else if (nextOffset != null) {
      runSearch(true);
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
    if (filtersApplied) inputTimer = window.setTimeout(function () { runSearch(false); }, 300);
  }
  input.addEventListener('input', onQueryChange, listenerOptions);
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
    var width = Math.min(352, window.innerWidth - 24);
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

function activateForumSearch(event) {
  var input = event.target.closest?.('.Search .Search-input input');
  if (input) openForumSearch(input);
}

document.addEventListener('focusin', activateForumSearch);
document.addEventListener('click', activateForumSearch);
document.addEventListener('fpp-qr:route-change', function () { closeForumSearch?.(); });

function syncForumSearch() {
  if (!isForumPlusActive()) closeForumSearch?.();
}

var liveDiscussionId = '';
var liveDiscussionTimer = 0;
var liveDiscussionPending = false;
var liveDiscussionDelay = 30000;

function syncLiveDiscussion() {
  var match = /^\/d\/(\d+)(?:[-/]|$)/.exec(location.pathname);
  var id = match && isForumPlusActive() && settings.ui.liveDiscussionEnabled && !document.hidden ? match[1] : '';
  if (id !== liveDiscussionId) {
    window.clearTimeout(liveDiscussionTimer);
    liveDiscussionTimer = 0;
    liveDiscussionId = id;
    liveDiscussionDelay = 30000;
  }
  if (!id || liveDiscussionTimer || liveDiscussionPending) return;
  liveDiscussionTimer = window.setTimeout(async function () {
    liveDiscussionTimer = 0;
    liveDiscussionPending = true;
    var response = await requestForumRead('refresh-discussion', { id: id });
    liveDiscussionPending = false;
    if (liveDiscussionId === id) {
      liveDiscussionDelay = response.ok ? 30000 : Math.min(liveDiscussionDelay * 2, 120000);
    }
    syncLiveDiscussion();
  }, liveDiscussionDelay);
}

document.addEventListener('visibilitychange', syncLiveDiscussion);
document.addEventListener('fpp-qr:route-change', syncLiveDiscussion);
