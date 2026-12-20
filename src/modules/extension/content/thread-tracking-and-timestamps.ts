// @ts-nocheck
// Текущая тема, история посещений и точные даты постов (`recordCurrentThreadVisit`, `applyExactTimestamps`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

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
  if (!isForumPlusActive()) return;
  var info = getCurrentThreadInfo();
  if (!info) {
    if (!/^\/d\/\d+/.test(window.location.pathname)) {
      lastRecordedHistoryKey = '';
      lastRecordedReadKey = '';
      lastCountedOpenKey = '';
    }
    return;
  }
  var changed = false;

  if (settings.ui.threadStatsEnabled && info.key && lastCountedOpenKey !== info.key) {
    lastCountedOpenKey = info.key;
    var curOpens = threadsData.stats && typeof threadsData.stats.totalOpens === 'number'
      ? threadsData.stats.totalOpens
      : 0;
    threadsData.stats = { totalOpens: curOpens + 1 };
    changed = true;
  }

  if ((settings.ui.threadStatsEnabled || settings.ui.dimReadThreadsEnabled) && info.key && lastRecordedReadKey !== info.key) {
    lastRecordedReadKey = info.key;
    var curRead = Array.isArray(threadsData.readKeys) ? threadsData.readKeys : [];
    if (curRead[0] !== info.key) {
      threadsData.readKeys = core.normalizeReadKeys([info.key].concat(curRead), 200);
      changed = true;
    }
  }

  if (settings.ui.threadHistoryEnabled) {
    var sig = info.key + '::' + info.title;
    // The top entry is shared across tabs. Receiving another tab's visit is not a new visit here.
    if (lastRecordedHistoryKey !== sig) {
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

var initialDiscussionDatesIndexed = false;
var feedDateRequests = new Map();
var feedDateQueue = [];

// Newly loaded rows are absent from the initial payload. Ask the page for a batch
// of creation dates from its existing store, without issuing any network requests.
async function flushDiscussionDates(retryIds, resumed) {
  if (document.hidden) {
    document.addEventListener('visibilitychange', function () { void flushDiscussionDates(retryIds, true); }, { once: true });
    return;
  }
  var ids = retryIds || feedDateQueue;
  if (!retryIds) feedDateQueue = [];
  if (retryIds || resumed) {
    // За время ожидания пользователь мог сменить ленту, открыть другую тему или отключить модуль.
    var active = new Set();
    if (isForumPlusActive() && (settings.ui.localTimeAndAgeEnabled || settings.ui.hotThreadIndicatorEnabled)) {
      document.querySelectorAll?.('.DiscussionListItem, .DiscussionList > li').forEach(function (item) {
        active.add(getFeedItemMeta(item)?.key);
      });
      active.add(getCurrentThreadInfo()?.key);
    }
    ids = ids.filter(function (id) {
      if (active.has(id) && !threadCreatedCache[id]) return true;
      feedDateRequests.delete(id);
      return false;
    });
  }
  var missing = [];
  var changed = false;
  for (var start = 0; start < ids.length; start += 60) {
    var batch = ids.slice(start, start + 60);
    var response = await requestForumRead('feed-discussion-dates', { ids: batch }).catch(function () { return null; });
    batch.forEach(function (id) {
      var iso = response?.ok && response.rows?.[id];
      if (typeof iso === 'string' && Number.isFinite(Date.parse(iso))) {
        threadCreatedCache[id] = iso;
        feedDateRequests.delete(id);
        changed = true;
      } else if (retryIds) {
        feedDateRequests.set(id, Date.now() + 3000);
      } else {
        // Модель Flarum иногда появляется чуть позже строки. До единственного повтора ID остаётся в работе.
        missing.push(id);
      }
    });
  }
  if (missing.length) window.setTimeout(function () { void flushDiscussionDates(missing); }, 750);
  if (changed && isForumPlusActive()) {
    applyDiscussionFeedFilter();
    var current = getCurrentThreadInfo();
    if (current && ids.includes(current.key)) syncDiscussionHeroBar(false);
  }
}

function getDiscussionCreatedIso(key) {
  if (!key || !/^\d+$/.test(key)) return '';
  if (!initialDiscussionDatesIndexed) {
    var doc = readFlarumInitialPayload()?.apiDocument;
    var items = Array.isArray(doc?.data) ? doc.data : (doc?.data ? [doc.data] : []);
    items.concat(Array.isArray(doc?.included) ? doc.included : []).forEach(function (res) {
      if (res?.type === 'discussions' && /^\d+$/.test(res.id) && res.attributes?.createdAt) {
        threadCreatedCache[res.id] = String(res.attributes.createdAt);
      }
    });
    initialDiscussionDatesIndexed = true;
  }
  if (threadCreatedCache[key]) return threadCreatedCache[key];
  if (!(feedDateRequests.get(key) > Date.now()) && (settings.ui.localTimeAndAgeEnabled || settings.ui.hotThreadIndicatorEnabled)) {
    feedDateRequests.set(key, Infinity);
    if (!feedDateQueue.length) queueMicrotask(flushDiscussionDates);
    feedDateQueue.push(key);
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

    if (formattedLocal) {
      if (!timeEl.getAttribute('title') && timeEl.dataset.fpOrigTime) {
        timeEl.setAttribute('title', timeEl.dataset.fpOrigTime);
      }
      if (timeEl.textContent !== formattedLocal) {
        timeEl.textContent = formattedLocal;
      }
      timeEl.classList.add('fp-exact-time-active');
    }
    timeEl.dataset.fpTimeState = stateKey;
  }
}
