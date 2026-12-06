// @ts-nocheck
// Закладки и история тем (`renderThreadsList`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// #17 Thread Bookmarks, Per-Post Bookmarks Feed, #41 Thread History & #55 Search
var threadsListEl = panel.querySelector('[data-threads-list]');
var threadsCountEl = panel.querySelector('[data-threads-count]');
var threadsSearchInput = panel.querySelector('[data-threads-search]');
var threadsSearchClearBtn = panel.querySelector('[data-threads-search-clear]');
var openBookmarksFeedBtn = panel.querySelector('[data-open-bookmarks-feed]');
var historyListEl = panel.querySelector('[data-history-list]');
var historyCountEl = panel.querySelector('[data-history-count]');
var historySearchInput = panel.querySelector('[data-history-search]');
var historySearchClearBtn = panel.querySelector('[data-history-search-clear]');
var bookmarksTabCountEl = panel.querySelector('[data-bookmarks-tab-count]');
var historyTabCountEl = panel.querySelector('[data-history-tab-count]');
var activeThreadsTab = 'posts';
var threadsSearchQuery = '';
var historySearchQuery = '';

function navigateToPostBookmark(rec) {
  if (!rec) return;
  if (detectSandboxEnv()) {
    window.dispatchEvent(new CustomEvent('forumplus:open-thread', {
      detail: {
        key: rec.threadKey,
        url: rec.path,
        postId: rec.postId,
        postNumber: rec.postNumber
      }
    }));
    setStatus('Переход к сообщению #' + rec.postNumber);
  } else if (rec.originalUrl || rec.path) {
    window.location.href = rec.originalUrl || rec.path;
  }
}

function copyPostOriginalUrl(url) {
  if (!url) return;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(url).then(function () {
      setStatus('Ссылка скопирована: ' + url);
    }).catch(function () {
      setStatus('Ссылка: ' + url);
    });
  } else {
    setStatus('Ссылка: ' + url);
  }
}

function renderThreadLinksInto(containerEl, rawItems, searchQuery, kind) {
  if (!containerEl) return;
  var items = typeof core.filterBookmarkFeed === 'function'
    ? core.filterBookmarkFeed(rawItems, searchQuery)
    : rawItems;
  containerEl.innerHTML = '';

  if (!rawItems.length) {
    var empty = document.createElement('div');
    empty.className = 'fp-empty-hint';
    empty.textContent = kind === 'bookmarks'
      ? 'Закладок на темы пока нет — нажмите «В закладки ☆» в шапке темы.'
      : 'История посещённых тем пуста.';
    containerEl.appendChild(empty);
    return;
  }
  if (!items.length) {
    var noMatch = document.createElement('div');
    noMatch.className = 'fp-empty-hint';
    noMatch.textContent = 'По запросу ничего не найдено.';
    containerEl.appendChild(noMatch);
    return;
  }
  items.forEach(function (rec) {
    var row = document.createElement('div');
    row.className = 'fp-thread-row';

    var linkBtn = document.createElement('button');
    linkBtn.type = 'button';
    linkBtn.className = 'fp-thread-link';
    var titleSpan = document.createElement('span');
    titleSpan.className = 'fp-thread-title';
    titleSpan.textContent = rec.title;
    var metaSpan = document.createElement('span');
    metaSpan.className = 'fp-thread-meta';
    metaSpan.textContent = (rec.tag ? rec.tag + ' · ' : '') + '#' + rec.key;
    linkBtn.append(titleSpan, metaSpan);
    linkBtn.addEventListener('click', function () {
      if (detectSandboxEnv()) {
        window.dispatchEvent(new CustomEvent('forumplus:open-thread', { detail: { key: rec.key, url: rec.url } }));
        setStatus('Открыта тема #' + rec.key);
      } else if (rec.url) {
        window.location.href = rec.url;
      }
    });

    var delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'fp-mini-del';
    delBtn.textContent = '✕';
    delBtn.title = 'Удалить из списка';
    delBtn.addEventListener('click', function () {
      if (kind === 'bookmarks') {
        threadsData.bookmarks = (threadsData.bookmarks || []).filter(function (x) { return x.key !== rec.key; });
      } else {
        threadsData.history = (threadsData.history || []).filter(function (x) { return x.key !== rec.key; });
      }
      persistThreadsData();
      syncDiscussionHeroBar();
    });

    row.append(linkBtn, delBtn);
    containerEl.appendChild(row);
  });
}

function renderThreadsList() {
  var postBmList = threadsData.postBookmarks || [];
  var threadBmList = threadsData.bookmarks || [];
  var historyList = threadsData.history || [];

  if (bookmarksTabCountEl) {
    bookmarksTabCountEl.textContent = String(postBmList.length + threadBmList.length);
  }
  if (historyTabCountEl) {
    historyTabCountEl.textContent = String(historyList.length);
  }
  if (threadsCountEl) {
    threadsCountEl.textContent = postBmList.length + ' сообщ. · ' + threadBmList.length + ' тем';
  }
  if (historyCountEl) {
    historyCountEl.textContent = historyList.length + ' / 25';
  }

  if (historyListEl) {
    renderThreadLinksInto(historyListEl, historyList, historySearchQuery, 'history');
  }

  if (!threadsListEl) return;
  panel.querySelectorAll('[data-threads-tab]').forEach(function (btn) {
    btn.setAttribute('aria-pressed', String(btn.dataset.threadsTab === activeThreadsTab));
  });
  threadsListEl.innerHTML = '';

  if (activeThreadsTab === 'posts') {
    var filteredPosts = typeof core.filterBookmarkFeed === 'function'
      ? core.filterBookmarkFeed(postBmList, threadsSearchQuery)
      : postBmList;
    if (!postBmList.length) {
      var emptyPosts = document.createElement('div');
      emptyPosts.className = 'fp-empty-hint';
      emptyPosts.textContent = 'Нажмите ☆ рядом с любым сообщением на форуме — оно появится в ленте с прямой ссылкой на оригинал.';
      threadsListEl.appendChild(emptyPosts);
      return;
    }
    if (!filteredPosts.length) {
      var noMatchPosts = document.createElement('div');
      noMatchPosts.className = 'fp-empty-hint';
      noMatchPosts.textContent = 'По запросу в ленте сообщений ничего не найдено.';
      threadsListEl.appendChild(noMatchPosts);
      return;
    }
    filteredPosts.forEach(function (rec) {
      var card = document.createElement('div');
      card.className = 'fp-feed-card';

      var hd = document.createElement('div');
      hd.className = 'fp-feed-card-head';
      var au = document.createElement('span');
      au.className = 'fp-feed-card-author';
      au.textContent = '@' + (rec.author || 'Аноним');
      var num = document.createElement('span');
      num.className = 'fp-feed-card-num';
      num.textContent = '#' + rec.postNumber + (rec.postNumber === 1 ? ' · начало' : '') + (rec.createdAt ? ' · ' + rec.createdAt : '');
      hd.append(au, num);

      var th = document.createElement('div');
      th.className = 'fp-feed-card-thread';
      th.textContent = rec.threadTitle;
      th.title = rec.threadTitle;

      var ex = document.createElement('div');
      ex.className = 'fp-feed-card-excerpt';
      ex.textContent = rec.excerpt || 'Сообщение #' + rec.postNumber;

      var acts = document.createElement('div');
      acts.className = 'fp-feed-card-actions';

      var goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.textContent = 'Открыть #' + rec.postNumber;
      goBtn.addEventListener('click', function () {
        navigateToPostBookmark(rec);
      });

      var origLink = document.createElement('a');
      origLink.href = rec.originalUrl;
      origLink.target = '_blank';
      origLink.rel = 'noopener noreferrer';
      origLink.title = rec.originalUrl;
      origLink.textContent = 'Оригинал ↗';

      var cpBtn = document.createElement('button');
      cpBtn.type = 'button';
      cpBtn.textContent = 'Копия';
      cpBtn.title = 'Скопировать прямую ссылку ' + rec.originalUrl;
      cpBtn.addEventListener('click', function () {
        copyPostOriginalUrl(rec.originalUrl);
      });

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'fp-mini-del';
      delBtn.textContent = '✕';
      delBtn.title = 'Удалить из ленты закладок';
      delBtn.addEventListener('click', function () {
        threadsData.postBookmarks = (threadsData.postBookmarks || []).filter(function (x) { return x.key !== rec.key; });
        persistThreadsData();
        applyPostEnhancements(true);
      });

      acts.append(goBtn, origLink, cpBtn, delBtn);
      card.append(hd, th, ex, acts);
      threadsListEl.appendChild(card);
    });
    return;
  }

  renderThreadLinksInto(threadsListEl, threadBmList, threadsSearchQuery, 'bookmarks');
}

syncThreadsUiHook = renderThreadsList;

if (threadsSearchInput) {
  threadsSearchInput.addEventListener('input', function (e) {
    threadsSearchQuery = e.target.value || '';
    markFeatureSeen('f-search-saved');
    renderThreadsList();
  });
}
if (threadsSearchClearBtn) {
  threadsSearchClearBtn.addEventListener('click', function () {
    threadsSearchQuery = '';
    if (threadsSearchInput) threadsSearchInput.value = '';
    renderThreadsList();
  });
}

if (historySearchInput) {
  historySearchInput.addEventListener('input', function (e) {
    historySearchQuery = e.target.value || '';
    renderThreadsList();
  });
}
if (historySearchClearBtn) {
  historySearchClearBtn.addEventListener('click', function () {
    historySearchQuery = '';
    if (historySearchInput) historySearchInput.value = '';
    renderThreadsList();
  });
}

panel.querySelectorAll('[data-threads-tab]').forEach(function (btn) {
  btn.addEventListener('click', function () {
    activeThreadsTab = btn.dataset.threadsTab === 'bookmarks' ? 'bookmarks' : 'posts';
    renderThreadsList();
  });
});

var clearHistoryBtn = panel.querySelector('[data-clear-history]');
if (clearHistoryBtn) {
  clearHistoryBtn.addEventListener('click', function () {
    threadsData.history = [];
    threadsData.readKeys = [];
    lastRecordedHistoryKey = '';
    lastRecordedReadKey = '';
    persistThreadsData();
    applyDiscussionFeedFilter();
    setStatus('История просмотров и отметки прочитанных тем очищены');
  });
}
