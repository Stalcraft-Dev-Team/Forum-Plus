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

    // #94 Activity Stats View + Header Fast-Bar Controls
    var statsGridEl = panel.querySelector('[data-stats-grid]');
    var statsExtraEl = panel.querySelector('[data-stats-extra]');
    var statsOpenFeedBtn = panel.querySelector('[data-stats-open-feed]');
    var statsResetOpensBtn = panel.querySelector('[data-stats-reset-opens]');

    function renderActivityStats() {
      if (!statsGridEl || !statsExtraEl || typeof core.computeActivitySummary !== 'function') return;
      var summary = core.computeActivitySummary(settings, threadsData, presets);
      statsGridEl.innerHTML = '';
      var primaryCards = [
        { val: summary.totalOpens, lbl: 'Переходов в темы' },
        { val: summary.uniqueRead, lbl: 'Прочитано уникальных' },
        { val: summary.postBookmarksCount, lbl: 'Закладок постов' },
        { val: summary.threadBookmarksCount, lbl: 'Закладок тем' }
      ];
      primaryCards.forEach(function (c) {
        var card = document.createElement('div');
        card.className = 'fp-stat-card';
        var v = document.createElement('span');
        v.className = 'fp-stat-val';
        v.textContent = String(c.val);
        var l = document.createElement('span');
        l.className = 'fp-stat-lbl';
        l.textContent = c.lbl;
        card.append(v, l);
        statsGridEl.appendChild(card);
      });

      statsExtraEl.innerHTML = '';
      var rows = [
        ['В истории посещений', summary.historyCount + ' / 25'],
        ['Заметок об авторах', String(summary.notesCount)],
        ['Важных авторов (VIP)', String(summary.vipCount)],
        ['Ключевых слов / стоп-слов', summary.keywordsCount + ' / ' + summary.stopWordsCount],
        ['Шрифтов / своих шаблонов', summary.catalogFontsCount + ' / ' + summary.presetsCount]
      ];
      rows.forEach(function (pair) {
        var r = document.createElement('div');
        r.className = 'fp-stats-row';
        var sp = document.createElement('span');
        sp.textContent = pair[0];
        var st = document.createElement('strong');
        st.textContent = pair[1];
        r.append(sp, st);
        statsExtraEl.appendChild(r);
      });
    }

    syncStatsUiHook = renderActivityStats;

    if (statsOpenFeedBtn) {
      statsOpenFeedBtn.addEventListener('click', function () {
        if (typeof openBookmarksFeedModal === 'function') {
          openBookmarksFeedModal();
        }
      });
    }
    if (statsResetOpensBtn) {
      statsResetOpensBtn.addEventListener('click', function () {
        threadsData.stats = { totalOpens: 0 };
        lastCountedOpenKey = '';
        persistThreadsData();
        setStatus('Счётчик переходов в темы сброшен');
      });
    }

    panel.querySelectorAll('[data-open-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.dataset.openTab;
        if (target) {
          switchTab(target);
        }
      });
