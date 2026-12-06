    function jumpToGalleryPost(item) {
      if (!item) return;
      closeThreadGalleryModal();
      var esc = function (v) {
        var s = String(v);
        return typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(s) : s;
      };
      var pid = item.postId != null ? String(item.postId).trim() : '';
      var pnum = item.postNumber != null ? String(item.postNumber).trim() : '';
      var target = /^\d+$/.test(pid)
        ? document.querySelector('.PostStream-item[data-id="' + esc(pid) + '"]')
        : (/^\d+$/.test(pnum) ? document.querySelector('.PostStream-item[data-number="' + esc(pnum) + '"]') : null);
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.classList.remove('fp-jump-flash');
        void target.offsetWidth;
        target.classList.add('fp-jump-flash');
        window.setTimeout(function () {
          target.classList.remove('fp-jump-flash');
        }, 1400);
      }
    }

    function renderThreadGalleryModal() {
      if (!galGridEl || !galStageEl) return;
      if (galSubEl) {
        galSubEl.textContent = galleryItemsList.length
          ? ('Найдено изображений: ' + galleryItemsList.length + ' · Кликните по картинке для увеличения')
          : 'На этой странице обсуждения изображений не найдено';
      }

      if (galleryActiveIdx >= 0 && galleryItemsList[galleryActiveIdx]) {
        var cur = galleryItemsList[galleryActiveIdx];
        galGridEl.hidden = true;
        galStageEl.hidden = false;
        if (galStageImg) {
          galStageImg.src = cur.src;
          galStageImg.alt = cur.alt || ('Изображение #' + (galleryActiveIdx + 1));
        }
        if (galStageMeta) {
          galStageMeta.textContent = (galleryActiveIdx + 1) + ' / ' + galleryItemsList.length + ' · @' + cur.author + ' · #' + cur.postNumber;
        }
        if (galPrevBtn) galPrevBtn.disabled = galleryItemsList.length <= 1;
        if (galNextBtn) galNextBtn.disabled = galleryItemsList.length <= 1;
        if (galJumpBtn) {
          galJumpBtn.textContent = 'К посту #' + cur.postNumber;
        }
        if (galOrigLink) {
          if (cur.href) {
            galOrigLink.href = cur.href;
            galOrigLink.hidden = false;
          } else {
            galOrigLink.removeAttribute('href');
            galOrigLink.hidden = true;
          }
        }
        return;
      }

      galStageEl.hidden = true;
      galGridEl.hidden = false;
      galGridEl.innerHTML = '';
      if (!galleryItemsList.length) {
        var emptyGal = document.createElement('div');
        emptyGal.style.cssText = 'grid-column:1/-1;padding:28px;text-align:center;color:var(--fp-ext-muted);';
        emptyGal.textContent = 'В сообщениях этой страницы пока нет картинок или скриншотов.';
        galGridEl.appendChild(emptyGal);
        return;
      }

      galleryItemsList.forEach(function (item, idx) {
        var card = document.createElement('div');
        card.className = 'fp-gal-card';

        var thumbBtn = document.createElement('button');
        thumbBtn.type = 'button';
        thumbBtn.className = 'fp-gal-thumb-btn';
        thumbBtn.title = item.alt || ('Открыть изображение #' + (idx + 1));
        var img = document.createElement('img');
        img.src = item.src;
        img.alt = item.alt || ('Изображение #' + (idx + 1));
        img.loading = 'lazy';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        thumbBtn.appendChild(img);
        thumbBtn.addEventListener('click', function () {
          if (settings.ui.mediaLightboxEnabled !== false && typeof openMediaLightboxHook === 'function') {
            var lbList = galleryItemsList.map(function (it) {
              return {
                kind: 'image',
                src: it.href && typeof core.isDirectImageUrl === 'function' && core.isDirectImageUrl(it.href) ? it.href : it.src,
                thumbSrc: it.src,
                href: it.href,
                postId: it.postId,
                postNumber: it.postNumber,
                author: it.author,
                alt: it.alt
              };
            });
            openMediaLightboxHook(lbList, idx);
            return;
          }
          galleryActiveIdx = idx;
          renderThreadGalleryModal();
        });

        var meta = document.createElement('div');
        meta.className = 'fp-gal-meta';
        var au = document.createElement('span');
        au.className = 'fp-gal-author';
        au.textContent = '@' + item.author;
        var num = document.createElement('span');
        num.textContent = '#' + item.postNumber;
        meta.append(au, num);

        var acts = document.createElement('div');
        acts.className = 'fp-gal-actions';
        var jump = document.createElement('button');
        jump.type = 'button';
        jump.textContent = 'Пост #' + item.postNumber;
        jump.addEventListener('click', function () {
          jumpToGalleryPost(item);
        });
        acts.appendChild(jump);
        if (item.href) {
          var orig = document.createElement('a');
          orig.href = item.href;
          orig.target = '_blank';
          orig.rel = 'noopener noreferrer';
          orig.textContent = 'Оригинал ↗';
          acts.appendChild(orig);
        }

        card.append(thumbBtn, meta, acts);
        galGridEl.appendChild(card);
      });
    }

    function openThreadGalleryModal(items) {
      applyExtensionThemeAttrs();
      galleryItemsList = Array.isArray(items) ? items : [];
      galleryActiveIdx = -1;
      renderThreadGalleryModal();
      galleryModal.hidden = false;
    }

    function closeThreadGalleryModal() {
      galleryModal.hidden = true;
      galleryActiveIdx = -1;
    }

    openThreadGalleryHook = openThreadGalleryModal;

    if (galCloseBtn) galCloseBtn.addEventListener('click', closeThreadGalleryModal);
    if (galBackBtn) {
      galBackBtn.addEventListener('click', function () {
        galleryActiveIdx = -1;
        renderThreadGalleryModal();
      });
    }
    if (galPrevBtn) {
      galPrevBtn.addEventListener('click', function () {
        if (!galleryItemsList.length) return;
        galleryActiveIdx = (galleryActiveIdx - 1 + galleryItemsList.length) % galleryItemsList.length;
        renderThreadGalleryModal();
      });
    }
    if (galNextBtn) {
      galNextBtn.addEventListener('click', function () {
        if (!galleryItemsList.length) return;
        galleryActiveIdx = (galleryActiveIdx + 1) % galleryItemsList.length;
        renderThreadGalleryModal();
      });
    }
    if (galJumpBtn) {
      galJumpBtn.addEventListener('click', function () {
        if (galleryActiveIdx >= 0 && galleryItemsList[galleryActiveIdx]) {
          jumpToGalleryPost(galleryItemsList[galleryActiveIdx]);
        }
      });
    }
    galleryModal.addEventListener('click', function (e) {
      if (e.target === galleryModal) {
        closeThreadGalleryModal();
      }
    });

    // Extension Button & Feature Layout Customizer Modal
    var leBodyEl = layoutEditorModal.querySelector('[data-le-body]');
    var leNoteEl = layoutEditorModal.querySelector('[data-le-note]');
    var leCloseBtn = layoutEditorModal.querySelector('[data-le-close]');
    var leResetBtn = layoutEditorModal.querySelector('[data-le-reset]');
    var leActiveSection = 'buttons';
    var leNoteTimer = null;

    var LE_LABELS = {
      primaryTabs: {
        colors: 'Вкладка «Цвета»',
        presets: 'Вкладка «Темы»',
        look: 'Вкладка «Вид»',
        features: 'Вкладка «Функции»',
        settings: 'Вкладка «Настройки»'
      },
      quickTabs: {
        bookmarks: 'Раздел «★ Закладки»',
        history: 'Раздел «↺ История»',
        notes: 'Раздел «✎ Заметки»',
        stats: 'Раздел «📊 Статистика»'
      },
      fastButtons: {
        forumTheme: 'Быстрая кнопка «Своя тема»',
        bgToggle: 'Быстрая кнопка «Фон-фото»',
        hidePinnedEnabled: 'Быстрая кнопка «Без закреп.»',
        exactPostTimeEnabled: 'Быстрая кнопка «Точн. время»',
        highlightKeywordsEnabled: 'Быстрая кнопка «Ключ. слова»',
        extractBg: 'Быстрая кнопка «Цвета фона»',
        openFeed: 'Быстрая кнопка «Лента ↗»'
      },
      heroButtons: {
        bookmark: 'В теме: В закладки',
        jumpMy: 'В теме: Мои и ответы',
        opOnly: 'В теме: Только OP',
        gallery: 'В теме: Галерея',
        age: 'В теме: Возраст темы',
        exactTime: 'В теме: Точн. время'
      },
      postButtons: {
        postShot: 'В посте: Скриншот (📷 PNG)',
        postBookmark: 'В посте: Закладка (☆)'
      },
      panelExtraButtons: {
        randomTheme: 'Кнопка «🎲 Случайная тема» внизу панели'
      },
      featureSections: {
        postsSection: 'Секция «Посты, ответ, ссылки и навигация»',
        authorsSection: 'Секция «Авторы, подсветка слов и стоп-слова»',
        panelSection: 'Секция «Панель Forum+»',
        syncSection: 'Секция «Синхронизация и бэкап»'
      },
      postFeatures: {
        collapseLongPosts: 'Сворачивать длинные посты (+ порог высоты)',
        collapseOverquotesEnabled: 'Сворачивать длинные цитаты (оверквоты)',
        autoOpenSpoilers: 'Автораскрытие спойлеров',
        composerPreviewEnabled: 'Боковая студия редактора и предпросмотр',
        postBookmarksEnabled: 'Закладки на любые сообщения',
        jumpToMyPostsEnabled: 'Кнопка «Мои посты и ответы мне»',
        opOnlyFilterEnabled: 'Фильтр «Только автор темы (OP)»',
        dimReadThreadsEnabled: 'Приглушать прочитанные темы',
        compactFeedEnabled: 'Компактный вид ленты тем',
        hidePinnedEnabled: 'Скрыть закреплённые темы в ленте',
        exactPostTimeEnabled: 'Единый точный формат времени постов',
        localTimeAndAgeEnabled: 'Локальный пояс и возраст темы',
        threadSnoozeEnabled: 'Временное скрытие тем',
        hotThreadIndicatorEnabled: 'Огонёк «Горячей темы»',
        postScreenshotEnabled: 'Скриншот поста карточкой (PNG)',
        composerLayoutFixEnabled: 'Исправление раскладки в редакторе (En⇄Ru)',
        threadGalleryEnabled: 'Галерея картинок темы',
        mediaLightboxEnabled: 'Просмотр медиа на весь экран с зумом',
        inlineBadgesEnabled: 'Значки за ником',
        safeLinksEnabled: 'Проверка замаскированных ссылок'
      },
      authorFeatures: {
        highlightOp: 'Выделять автора темы (OP)',
        highlightKeywords: 'Подсветка ключевых слов (+ список слов)',
        vipUsers: 'Важные авторы (VIP)',
        feedStopWords: 'Стоп-слова в ленте тем',
        openNotesBtn: 'Кнопка «Открыть заметки об авторах»'
      }
    };

