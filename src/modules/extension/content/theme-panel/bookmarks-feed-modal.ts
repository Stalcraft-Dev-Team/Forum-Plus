// @ts-nocheck
// Окно ленты закладок: поиск и фильтры (`openBookmarksFeedModal`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Spacious Bookmarks Feed Modal
var bfSearchInput = bookmarksFeedModal.querySelector('[data-bf-search]');
var bfListEl = bookmarksFeedModal.querySelector('[data-bf-list]');
var bfSubEl = bookmarksFeedModal.querySelector('[data-bf-sub]');
var bfCloseBtn = bookmarksFeedModal.querySelector('[data-bf-close]');
var bfFilter = 'all';
var bfSearchQuery = '';

function renderBookmarksFeedModal() {
  if (!bfListEl) return;
  var all = threadsData.postBookmarks || [];
  var searched = typeof core.filterBookmarkFeed === 'function'
    ? core.filterBookmarkFeed(all, bfSearchQuery)
    : all;
  var filtered = searched.filter(function (rec) {
    if (bfFilter === 'op') return rec.postNumber === 1;
    if (bfFilter === 'replies') return rec.postNumber > 1;
    return true;
  });
  if (bfSubEl) {
    bfSubEl.textContent = 'Сохранено сообщений: ' + all.length + ' · Показано: ' + filtered.length + ' · Прямые ссылки /d/тема/N';
  }
  bookmarksFeedModal.querySelectorAll('[data-bf-filter]').forEach(function (btn) {
    btn.setAttribute('aria-pressed', String(btn.dataset.bfFilter === bfFilter));
  });
  bfListEl.innerHTML = '';
  if (!filtered.length) {
    var empty = document.createElement('div');
    empty.style.cssText = 'padding:28px;text-align:center;color:var(--fp-ext-muted);';
    empty.textContent = all.length
      ? 'Ничего не найдено — измените поисковый запрос или фильтр.'
      : 'Лента закладок пока пуста. Нажмите ☆ рядом с любым сообщением на форуме, чтобы добавить его сюда.';
    bfListEl.appendChild(empty);
    return;
  }
  filtered.forEach(function (rec) {
    var card = document.createElement('div');
    card.className = 'fp-bf-card';

    var top = document.createElement('div');
    top.className = 'fp-bf-top';
    var au = document.createElement('span');
    au.className = 'fp-bf-author';
    au.textContent = '@' + (rec.author || 'Аноним');
    var meta = document.createElement('span');
    meta.className = 'fp-bf-meta';
    meta.textContent = 'Сообщение #' + rec.postNumber + (rec.postNumber === 1 ? ' (начало темы)' : '') + (rec.createdAt ? ' · ' + rec.createdAt : '');
    top.append(au, meta);

    var thread = document.createElement('div');
    thread.className = 'fp-bf-thread';
    thread.textContent = rec.threadTitle;

    var excerpt = document.createElement('div');
    excerpt.className = 'fp-bf-excerpt';
    excerpt.textContent = rec.excerpt || ('Сообщение #' + rec.postNumber + ' из темы «' + rec.threadTitle + '»');

    var origUrlLink = document.createElement('a');
    origUrlLink.className = 'fp-bf-url';
    origUrlLink.href = rec.originalUrl;
    origUrlLink.target = '_blank';
    origUrlLink.rel = 'noopener noreferrer';
    origUrlLink.textContent = rec.originalUrl;

    var actions = document.createElement('div');
    actions.className = 'fp-bf-actions';

    var jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.className = 'fp-bf-primary';
    jumpBtn.textContent = 'Перейти к сообщению #' + rec.postNumber;
    jumpBtn.addEventListener('click', function () {
      closeBookmarksFeedModal();
      navigateToPostBookmark(rec);
    });

    var openOrig = document.createElement('a');
    openOrig.href = rec.originalUrl;
    openOrig.target = '_blank';
    openOrig.rel = 'noopener noreferrer';
    openOrig.textContent = 'Открыть оригинал ↗';

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.textContent = 'Копировать ссылку';
    copyBtn.addEventListener('click', function () {
      copyPostOriginalUrl(rec.originalUrl);
    });

    var delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'fp-bf-del';
    delBtn.textContent = 'Удалить';
    delBtn.addEventListener('click', function () {
      threadsData.postBookmarks = (threadsData.postBookmarks || []).filter(function (x) { return x.key !== rec.key; });
      persistThreadsData();
      applyPostEnhancements(true);
    });

    actions.append(jumpBtn, openOrig, copyBtn, delBtn);
    card.append(top, thread, excerpt, origUrlLink, actions);
    bfListEl.appendChild(card);
  });
}

syncBookmarksFeedModalHook = function () {
  if (!bookmarksFeedModal.hidden) {
    renderBookmarksFeedModal();
  }
};

function openBookmarksFeedModal(event) {
  applyExtensionThemeAttrs();
  markFeatureSeen('f-bookmarks-feed');
  renderBookmarksFeedModal();
  bookmarksFeedModal.hidden = false;
  (shouldFocusSearch(event) ? bfSearchInput : bfCloseBtn)?.focus({ preventScroll: true });
}

function closeBookmarksFeedModal() {
  bookmarksFeedModal.hidden = true;
}

if (openBookmarksFeedBtn) {
  openBookmarksFeedBtn.addEventListener('click', openBookmarksFeedModal);
}
if (bfCloseBtn) {
  bfCloseBtn.addEventListener('click', closeBookmarksFeedModal);
}
if (bfSearchInput) {
  bfSearchInput.addEventListener('input', function (e) {
    bfSearchQuery = e.target.value || '';
    renderBookmarksFeedModal();
  });
}
bookmarksFeedModal.querySelectorAll('[data-bf-filter]').forEach(function (btn) {
  btn.addEventListener('click', function () {
    bfFilter = btn.dataset.bfFilter || 'all';
    renderBookmarksFeedModal();
  });
});
bookmarksFeedModal.addEventListener('click', function (e) {
  if (e.target === bookmarksFeedModal) {
    closeBookmarksFeedModal();
  }
});
