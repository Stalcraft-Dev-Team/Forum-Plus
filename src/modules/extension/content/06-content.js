      if (!found) {
        var uLink = document.querySelector('.Header-secondary .SessionDropdown a[href*="/u/"], .SessionDropdown a[href*="/u/"]');
        if (uLink) {
          var href = uLink.getAttribute('href') || '';
          var m = href.match(/\/u\/([^/?#]+)/i);
          if (m && m[1]) {
            found = decodeURIComponent(m[1]).replace(/^@+/, '').trim().toLowerCase();
          }
        }
      }
    } catch (_err2) {
      // ignore
    }

    if (found) {
      sessionUserCache = { val: found, ts: now };
      return found;
    }
    return '';
  }

  function getCurrentThreadInfo() {
    var hero = document.querySelector('.DiscussionHero');
    var titleEl = hero ? hero.querySelector('.DiscussionHero-title') : document.querySelector('.DiscussionHero-title');
    if (!titleEl) {
      return null;
    }
    var title = (titleEl.textContent || '').trim();
    if (!title) {
      return null;
    }
    var path = window.location.pathname || '/';
    var match = path.match(/\/d\/(\d+)/);
    var key = match ? match[1] : (path !== '/' ? path : title.slice(0, 64));
    var url = path + (window.location.search || '');
    var tagEl = hero ? hero.querySelector('.TagLabel, .TagLabel-text, .TagsLabel') : null;
    var tag = tagEl && tagEl.textContent ? tagEl.textContent.trim().slice(0, 48) : '';
    return {
      key: key,
      title: title.slice(0, 160),
      url: url || ('/d/' + key),
      tag: tag,
      ts: Date.now()
    };
  }

  function getForumOrigin() {
    try {
      var host = String(window.location.hostname || '').toLowerCase();
      if (host === 'exbo.net' || host.endsWith('.exbo.net')) {
        return window.location.origin;
      }
    } catch (_err) {
      // fallback below
    }
    return 'https://forum.exbo.net';
  }

  function persistThreadsData() {
    var prevTotal = threadsData.stats && typeof threadsData.stats.totalOpens === 'number'
      ? threadsData.stats.totalOpens
      : 0;
    threadsData = {
      bookmarks: core.normalizeThreadRecords(threadsData.bookmarks, 40),
      postBookmarks: core.normalizePostBookmarks(threadsData.postBookmarks, 100),
      // Retain legacy pin records in storage and backups after removing the feature.
      personalPins: core.normalizeThreadRecords(threadsData.personalPins, 30),
      history: core.normalizeThreadRecords(threadsData.history, 25),
      readKeys: core.normalizeReadKeys(threadsData.readKeys, 200),
      stats: { totalOpens: core.clampNumber(prevTotal, 0, 1000000, 0) }
    };
    safeStorageSet({ [THREADS_DATA_KEY]: threadsData }, 'local');
    if (typeof syncThreadsUiHook === 'function') {
      syncThreadsUiHook();
    }
    if (typeof syncBookmarksFeedModalHook === 'function') {
      syncBookmarksFeedModalHook();
    }
    if (typeof syncStatsUiHook === 'function') {
      syncStatsUiHook();
    }
  }

  function recordCurrentThreadVisit() {
    var info = getCurrentThreadInfo();
    if (!info) {
      return;
    }
    var changed = false;

    if (info.key && lastCountedOpenKey !== info.key) {
      lastCountedOpenKey = info.key;
      var curOpens = threadsData.stats && typeof threadsData.stats.totalOpens === 'number'
        ? threadsData.stats.totalOpens
        : 0;
      threadsData.stats = { totalOpens: curOpens + 1 };
      changed = true;
    }

    if (info.key && lastRecordedReadKey !== info.key) {
      lastRecordedReadKey = info.key;
      var curRead = Array.isArray(threadsData.readKeys) ? threadsData.readKeys : [];
      if (curRead[0] !== info.key) {
        threadsData.readKeys = core.normalizeReadKeys([info.key].concat(curRead), 200);
        changed = true;
      }
    }

    if (settings.ui.threadHistoryEnabled) {
      var sig = info.key + '::' + info.title;
      if (lastRecordedHistoryKey !== sig || !threadsData.history.length || threadsData.history[0].key !== info.key) {
        lastRecordedHistoryKey = sig;
        var nextHistory = [info].concat(
          (threadsData.history || []).filter(function (item) {
            return item && item.key !== info.key;
          })
        );
        threadsData.history = core.normalizeThreadRecords(nextHistory, 25);
        changed = true;
      }
    }

    if (changed) {
      persistThreadsData();
    }
  }

  function getDiscussionCreatedIso(key) {
    if (!key) return '';
    if (threadCreatedCache[key]) {
      return threadCreatedCache[key];
    }
    var storeDisc = readDiscussionModelFromStore(key);
    if (storeDisc) {
      try {
        if (typeof storeDisc.createdAt === 'function') {
          var cAt = storeDisc.createdAt();
          if (cAt) {
            var cIso = cAt instanceof Date ? cAt.toISOString() : String(cAt);
            threadCreatedCache[key] = cIso;
            return cIso;
          }
        }
        var sPosts = typeof storeDisc.posts === 'function' ? storeDisc.posts() : null;
        if (Array.isArray(sPosts) && sPosts[0]) {
          var p0Iso = typeof sPosts[0].isoDate === 'function' ? sPosts[0].isoDate() : (sPosts[0].isoDate || '');
          if (p0Iso) {
            threadCreatedCache[key] = String(p0Iso);
            return String(p0Iso);
          }
        }
      } catch (_err) {
        // ignore store shape error
      }
    }
    var payload = readFlarumInitialPayload();
    if (payload && payload.apiDocument) {
      var doc = payload.apiDocument;
      var items = Array.isArray(doc.data) ? doc.data : (doc.data ? [doc.data] : []);
      var included = Array.isArray(doc.included) ? doc.included : [];
      var allDiscs = items.concat(included);
      for (var i = 0; i < allDiscs.length; i++) {
        var res = allDiscs[i];
        if (res && res.type === 'discussions' && String(res.id) === String(key) && res.attributes && res.attributes.createdAt) {
          var payloadIso = String(res.attributes.createdAt);
          threadCreatedCache[key] = payloadIso;
          return payloadIso;
        }
      }
    }
    return '';
  }

  function applyExactTimestamps(rootScope) {
    var scope = rootScope && typeof rootScope.querySelectorAll === 'function' ? rootScope : document;
    var forumPlusActive = isForumPlusActive();
    var exactEnabled = Boolean(forumPlusActive && settings.ui.exactPostTimeEnabled);
    var localTzEnabled = Boolean(forumPlusActive && settings.ui.localTimeAndAgeEnabled);
    var nodes = scope.querySelectorAll('.PostMeta time, .Post-header time, .DiscussionListItem-info time, .DiscussionListItem time');
    for (var nIdx = 0; nIdx < nodes.length; nIdx++) {
      var timeEl = nodes[nIdx];
      if (!timeEl) continue;
      if (timeEl.dataset.fpOrigTime == null) {
        timeEl.dataset.fpOrigTime = (timeEl.textContent || '').trim();
      }
      if (timeEl.dataset.fpOrigTitle == null) {
        timeEl.dataset.fpOrigTitle = timeEl.getAttribute('title') || '';
      }

      var iso = timeEl.getAttribute('datetime') || '';
      var stateKey = (exactEnabled ? '1' : '0') + ':' +
        (localTzEnabled ? '1' : '0') + ':' +
        (timeEl.dataset.fpLocalFlipped === '1' ? '1' : '0') + ':' +
        iso;
      if (timeEl.dataset.fpTimeState === stateKey) {
        continue;
      }

      var formattedLocal = iso && typeof core.formatExactDateTime === 'function'
        ? core.formatExactDateTime(iso)
        : '';
      var formattedWithTz = iso && typeof core.formatExactDateTime === 'function'
        ? core.formatExactDateTime(iso, { includeTz: true })
        : '';

      if (localTzEnabled && iso && formattedWithTz) {
        if (!timeEl.dataset.fpTzBound) {
          timeEl.dataset.fpTzBound = '1';
          (function (boundTimeEl) {
            boundTimeEl.addEventListener('click', function (e) {
              if (!isForumPlusActive() || !settings.ui.localTimeAndAgeEnabled) return;
              e.preventDefault();
              e.stopPropagation();
              boundTimeEl.dataset.fpLocalFlipped = boundTimeEl.dataset.fpLocalFlipped === '1' ? '0' : '1';
              if (typeof markFeatureSeenHook === 'function') {
                markFeatureSeenHook('f-local-time-age');
              }
              applyExactTimestamps(boundTimeEl.parentElement || document);
            });
          })(timeEl);
        }
        timeEl.classList.add('fp-tz-clickable');
        var ageObj = typeof core.formatThreadAge === 'function' ? core.formatThreadAge(iso) : null;
        timeEl.setAttribute(
          'title',
          'Локальное время: ' + formattedWithTz +
            (ageObj ? (' · ' + ageObj.label + ' назад') : '') +
            ' (клик — переключить)'
        );
      } else {
        timeEl.classList.remove('fp-tz-clickable', 'fp-local-flipped');
        if (timeEl.dataset.fpLocalFlipped === '1') {
          timeEl.dataset.fpLocalFlipped = '0';
        }
        if (timeEl.dataset.fpOrigTitle) {
          timeEl.setAttribute('title', timeEl.dataset.fpOrigTitle);
        } else if (timeEl.hasAttribute('title') && String(timeEl.getAttribute('title')).indexOf('Локальное время:') === 0) {
          timeEl.removeAttribute('title');
        }
      }

      var isFlipped = Boolean(localTzEnabled && timeEl.dataset.fpLocalFlipped === '1');
      if (isFlipped && formattedWithTz) {
        if (timeEl.textContent !== formattedWithTz) {
          timeEl.textContent = formattedWithTz;
        }
        timeEl.classList.add('fp-exact-time-active', 'fp-local-flipped');
        timeEl.dataset.fpTimeState = stateKey;
        continue;
      }

      timeEl.classList.remove('fp-local-flipped');
      if (!exactEnabled) {
        if (timeEl.classList.contains('fp-exact-time-active')) {
          timeEl.textContent = timeEl.dataset.fpOrigTime;
          timeEl.classList.remove('fp-exact-time-active');
        }
        timeEl.dataset.fpTimeState = stateKey;
        continue;
      }

