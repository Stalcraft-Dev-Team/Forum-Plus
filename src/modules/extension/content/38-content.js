    });

    panel.querySelectorAll('[data-fast-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.dataset.fastToggle;
        if (!key || !Object.prototype.hasOwnProperty.call(settings.ui, key)) return;
        var nextVal = !Boolean(settings.ui[key]);
        var nextUi = Object.assign({}, settings.ui, { [key]: nextVal });
        settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
        syncForumThemeRoot();
        syncUiControls();
        applyPostEnhancements(true);
        saveStorage();
        var fastLabels = {
          compactFeedEnabled: 'Компактный вид ленты',
          hidePinnedEnabled: 'Скрытие закреплённых тем',
          exactPostTimeEnabled: 'Точный формат времени',
          highlightKeywordsEnabled: 'Подсветка ключевых слов'
        };
        if (key === 'highlightKeywordsEnabled' && nextVal && (!settings.ui.highlightKeywords || !settings.ui.highlightKeywords.length)) {
          switchTab('features');
          var kwInp = panel.querySelector('[data-user-list="highlightKeywords"]');
          if (kwInp) kwInp.focus();
          setStatus('Подсветка включена — введите ключевые слова через запятую');
          return;
        }
        setStatus((fastLabels[key] || 'Настройка') + (nextVal ? ' включено' : ' выключено'));
      });
    });

    var fastThemeBtn = panel.querySelector('[data-fast-forum-theme]');
    if (fastThemeBtn) {
      fastThemeBtn.addEventListener('click', function () {
        var nextMode = settings.forumTheme === 'custom' ? 'default' : 'custom';
        settings = core.normalizeSettings(Object.assign({}, settings, {
          forumTheme: nextMode,
          enabled: true
        }));
        syncForumThemeRoot();
        syncUiControls();
        applyPostEnhancements(true);
        saveStorage();
        setStatus(nextMode === 'custom' ? 'Включена ваша тема оформления' : 'Включено стандартное оформление форума');
      });
    }

    var fastBgBtn = panel.querySelector('[data-fast-bg-toggle]');
    if (fastBgBtn) {
      fastBgBtn.addEventListener('click', function () {
        if (!settings.ui.bgImageUrl) {
          switchTab('look');
          var bgInp = panel.querySelector('[data-bg-url]');
          if (bgInp) bgInp.focus();
          setStatus('Укажите ссылку или выберите файл для фоновой картинки');
          return;
        }
        var nextBgOn = !Boolean(settings.ui.bgImageEnabled);
        var nextUi = Object.assign({}, settings.ui, { bgImageEnabled: nextBgOn });
        settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
        syncForumThemeRoot();
        syncUiControls();
        saveStorage();
        setStatus(nextBgOn ? 'Фоновое изображение включено' : 'Фоновое изображение скрыто');
      });
    }

    var fastExtractBgBtn = panel.querySelector('[data-fast-extract-bg]');
    if (fastExtractBgBtn) {
      fastExtractBgBtn.addEventListener('click', function () {
        if (settings.ui.bgImageUrl) {
          extractPaletteFromImageUrl(settings.ui.bgImageUrl, true);
        } else {
          switchTab('look');
          var inp = panel.querySelector('[data-bg-url]');
          if (inp) inp.focus();
          setStatus('Укажите ссылку или выберите фон, чтобы подобрать палитру');
        }
      });
    }

    var fastOpenFeedBtn = panel.querySelector('[data-fast-open-feed]');
    if (fastOpenFeedBtn) {
      fastOpenFeedBtn.addEventListener('click', function () {
        if (typeof openBookmarksFeedModal === 'function') {
          openBookmarksFeedModal();
        }
      });
    }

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

    function openBookmarksFeedModal() {
      applyExtensionThemeAttrs();
      markFeatureSeen('f-bookmarks-feed');
      renderBookmarksFeedModal();
      bookmarksFeedModal.hidden = false;
      if (bfSearchInput) bfSearchInput.focus();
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

    // #72 Thread Attachment Gallery Modal
    var galSubEl = galleryModal.querySelector('[data-gal-sub]');
    var galCloseBtn = galleryModal.querySelector('[data-gal-close]');
    var galGridEl = galleryModal.querySelector('[data-gal-grid]');
    var galStageEl = galleryModal.querySelector('[data-gal-stage]');
    var galStageImg = galleryModal.querySelector('[data-gal-stage-img]');
    var galStageMeta = galleryModal.querySelector('[data-gal-stage-meta]');
    var galBackBtn = galleryModal.querySelector('[data-gal-back]');
    var galPrevBtn = galleryModal.querySelector('[data-gal-prev]');
    var galNextBtn = galleryModal.querySelector('[data-gal-next]');
    var galJumpBtn = galleryModal.querySelector('[data-gal-jump]');
    var galOrigLink = galleryModal.querySelector('[data-gal-orig]');
    var galleryItemsList = [];
    var galleryActiveIdx = -1;

