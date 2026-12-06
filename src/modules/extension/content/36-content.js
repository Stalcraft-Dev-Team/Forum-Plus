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
      npActiveKey = cleanKey;
      npAnchor = anchorEl;
      applyExtensionThemeAttrs();
      var existing = (settings.ui.userNotes && settings.ui.userNotes[cleanKey]) || '';
      if (npTitle) npTitle.textContent = 'Заметка: ' + rawUsername;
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

    function saveUserNote(key, text) {
      var cleanKey = String(key || '').trim().toLowerCase().slice(0, 48);
      if (!cleanKey) return;
      var nextNotes = Object.assign({}, settings.ui.userNotes || {});
      var trimmed = String(text || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      if (trimmed) {
        nextNotes[cleanKey] = trimmed;
      } else {
        delete nextNotes[cleanKey];
      }
      var nextUi = Object.assign({}, settings.ui, { userNotes: nextNotes });
      settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
      applyPostEnhancements(true);
      syncUserNotesList();
      saveStorage();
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
        closeNotePopover();
      });
    }
    if (npDeleteBtn) {
      npDeleteBtn.addEventListener('click', function () {
        if (!npActiveKey) return;
        saveUserNote(npActiveKey, '');
        closeNotePopover();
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
          closeNotePopover();
        }
      });
    }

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

