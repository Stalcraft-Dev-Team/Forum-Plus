// @ts-nocheck
// Фильтры ленты: стоп-слова, прочитанное, горячие темы; определение автора темы (`applyDiscussionFeedFilter`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function applyDiscussionFeedFilter() {
  var readSet = new Set(Array.isArray(threadsData.readKeys) ? threadsData.readKeys : []);
  (threadsData.history || []).forEach(function (h) {
    if (h && h.key) readSet.add(h.key);
  });
  var fpActive = isForumPlusActive();
  var dimEnabled = Boolean(fpActive && settings.ui.dimReadThreadsEnabled);
  var hidePinned = Boolean(fpActive && settings.ui.hidePinnedEnabled);
  var snoozeEnabled = Boolean(fpActive && settings.ui.threadSnoozeEnabled);
  var now = Date.now();
  var hotEnabled = Boolean(fpActive && settings.ui.hotThreadIndicatorEnabled);
  var localTzAgeEnabled = Boolean(fpActive && settings.ui.localTimeAndAgeEnabled);
  var curInfo = getCurrentThreadInfo();
  var currentThreadKey = curInfo ? curInfo.key : '';
  var pinnedCount = 0;
  var pinnedFeed = fpActive && !hidePinned ? document.querySelector('.IndexPage .DiscussionList-discussions') : null;
  var pinnedEntries = new Map();

  var items = document.querySelectorAll('.DiscussionListItem, .DiscussionList > li');
  if (items.length) {
    var words = fpActive && settings.ui.feedStopWordsEnabled && Array.isArray(settings.ui.feedStopWords)
      ? settings.ui.feedStopWords.map(function (w) { return String(w || '').trim().toLowerCase(); }).filter(Boolean)
      : [];
    var hasUnreadSignal = false;
    for (var uIdx = 0; uIdx < items.length; uIdx++) {
      if (items[uIdx].classList.contains('DiscussionListItem--unread')) {
        hasUnreadSignal = true;
        break;
      }
    }

    items.forEach(function (item) {
      var meta = getFeedItemMeta(item);
      var key = meta ? meta.key : '';
      var row = item.closest('.DiscussionList-discussions > li') || item;
      var snoozeKey = row.getAttribute('data-id') || key;
      row.classList.toggle('fp-thread-snoozed', Boolean(snoozeEnabled && snoozeKey && threadSnoozes.get(threadSnoozePrefix + snoozeKey) > now));
      syncThreadSnoozeMenu(item, Boolean(snoozeEnabled && snoozeKey));

      if (!words.length) {
        item.classList.remove('fp-stopword-hidden');
      } else {
        var titleEl = item.querySelector('.DiscussionListItem-title') || item;
        var text = (titleEl.textContent || '').toLowerCase();
        var matched = words.some(function (w) { return text.indexOf(w) !== -1; });
        item.classList.toggle('fp-stopword-hidden', matched);
      }

      // #83: Strictly detect pinned/sticky discussions only (never lock/tag/other icons)
      var isPinned = Boolean(
        item.classList.contains('DiscussionListItem--sticky') ||
        item.getAttribute('data-pinned') === 'true' ||
        item.querySelector('.Badge--sticky, .DiscussionListItem-badges .fa-thumbtack')
      );
      if (isPinned) {
        pinnedCount++;
      }
      item.classList.toggle('fp-pinned-hidden', Boolean(hidePinned && isPinned));
      var pinnedLink = isPinned && meta && pinnedFeed && row.parentElement === pinnedFeed &&
        !row.classList.contains('fp-thread-snoozed') && row.style.display !== 'none' &&
        !item.classList.contains('fp-stopword-hidden') &&
        item.querySelector('a.DiscussionListItem-main[href]');
      if (pinnedLink && pinnedLink.getAttribute('href') === meta.url && !pinnedEntries.has(meta.url)) {
        pinnedEntries.set(meta.url, { meta: meta, item: item, link: pinnedLink, snoozeKey: snoozeEnabled ? snoozeKey : '' });
      }
      item.classList.toggle('fp-pinned-in-carousel', Boolean(
        isPinned && meta && row.parentElement === pinnedFeed && pinnedEntries.has(meta.url)
      ));

      var isRead = false;
      if (dimEnabled) {
        if (key && readSet.has(key)) {
          isRead = true;
        } else if (hasUnreadSignal && item.classList.contains('DiscussionListItem') && !item.classList.contains('DiscussionListItem--unread')) {
          isRead = true;
        }
      }
      item.classList.toggle('fp-thread-read', isRead);

      var discCreatedIso = key && (localTzAgeEnabled || hotEnabled) ? getDiscussionCreatedIso(key) : '';
      var infoRow = item.querySelector('.DiscussionListItem-info');
      if (infoRow) {
        // #19 Thread Age next to last reply date in feed row
        var feedTimeEl = infoRow.querySelector('time');
        var existingAgeEl = infoRow.querySelector('.fp-thread-age');
        var ageMeta = localTzAgeEnabled && discCreatedIso && typeof core.formatThreadAge === 'function'
          ? core.formatThreadAge(discCreatedIso)
          : null;
        if (localTzAgeEnabled && feedTimeEl && ageMeta) {
          if (!existingAgeEl) {
            existingAgeEl = document.createElement('span');
            existingAgeEl.className = 'fp-thread-age';
            feedTimeEl.insertAdjacentElement('afterend', existingAgeEl);
          }
          existingAgeEl.textContent = 'теме ' + ageMeta.label;
          existingAgeEl.title = 'Тема создана: ' + ageMeta.fullDate + ' (' + ageMeta.tz + ')';
        } else if (existingAgeEl) {
          existingAgeEl.remove();
        }
      }

      // Hot Topic Indicator (strictly just a tiny flame icon inline inside the title)
      var titleLinkEl = item.querySelector('.DiscussionListItem-title');
      var existingFlame = item.querySelector('.fp-hot-flame');
      if (hotEnabled && titleLinkEl && typeof core.evaluateHotDiscussion === 'function') {
        var storeDisc = readDiscussionModelFromStore(key);
        var replyCount = readFeedReplyCount(item.querySelector('.DiscussionListItem-count'), storeDisc);
        var timeEl = item.querySelector('time');
        var lastPostedIso = (timeEl && timeEl.getAttribute('datetime')) ||
          (storeDisc && typeof storeDisc.lastPostedAt === 'function' ? storeDisc.lastPostedAt() : '');
        var hasHotBadge = Boolean(item.querySelector('.Badge--hot'));
        var recentReplies24h = null;
        if (storeDisc && typeof storeDisc.posts === 'function') {
          var loadedPosts = storeDisc.posts();
          if (Array.isArray(loadedPosts) && loadedPosts.length >= (core.HOT_THREAD_REPLIES_24H_THRESHOLD || 15)) {
            var cutoffMs = Date.now() - ((core.HOT_THREAD_ACTIVITY_WINDOW_HOURS || 24) * 3600000);
            var recentHits = 0;
            for (var pIdx = 0; pIdx < loadedPosts.length; pIdx++) {
              var pItem = loadedPosts[pIdx];
              var pCreated = pItem && typeof pItem.createdAt === 'function' ? pItem.createdAt() : null;
              var pMs = pCreated ? new Date(pCreated).getTime() : 0;
              if (Number.isFinite(pMs) && pMs >= cutoffMs) recentHits++;
            }
            recentReplies24h = recentHits;
          }
        }
        var hotEval = core.evaluateHotDiscussion({
          replyCount: replyCount,
          recentReplies24h: recentReplies24h,
          lastPostedIso: lastPostedIso,
          createdIso: discCreatedIso,
          hasHotBadge: hasHotBadge
        });
        if (hotEval.isHot) {
          if (!existingFlame) {
            existingFlame = document.createElement('span');
            existingFlame.className = 'fp-hot-flame';
            existingFlame.innerHTML = buildSmallFlameSvg();
          }
          if (titleLinkEl.firstChild !== existingFlame) {
            titleLinkEl.insertBefore(existingFlame, titleLinkEl.firstChild);
          }
          existingFlame.title = hotEval.reason || 'Горячая тема';
        } else if (existingFlame) {
          existingFlame.remove();
        }
      } else if (existingFlame) {
        existingFlame.remove();
      }

    });
  }

  var sandboxButtons = document.querySelectorAll('[data-sandbox-thread-id]');
  if (sandboxButtons.length) {
    sandboxButtons.forEach(function (btn) {
      var sKey = btn.getAttribute('data-sandbox-thread-id') || '';
      var isSandboxRead = Boolean(dimEnabled && sKey && sKey !== currentThreadKey && readSet.has(sKey));
      btn.classList.toggle('fp-thread-read', isSandboxRead);
      var isSandboxPinned = btn.getAttribute('data-sandbox-pinned') === 'true';
      if (isSandboxPinned) {
        pinnedCount++;
      }
      btn.classList.toggle('fp-pinned-hidden', Boolean(hidePinned && isSandboxPinned));
    });
  }

  syncPinnedDiscussionCarousel(pinnedFeed, pinnedEntries);
  syncFeedToolbar(pinnedCount);
  applyExactTimestamps(document);
}

function detectOpUsername(threadKey) {
  if (threadKey && knownOpByThread[threadKey]) {
    return knownOpByThread[threadKey];
  }
  var stream = document.querySelector('.PostStream');
  if (stream) {
    var rawItems = stream.querySelectorAll('.PostStream-item');
    var firstItem = null;
    for (var k = 0; k < rawItems.length; k++) {
      var candidate = rawItems[k];
      var dtype = candidate.getAttribute('data-type');
      if (dtype && dtype !== 'comment') continue;
      if (candidate.getAttribute('data-number') === '1' || (!firstItem && candidate.getAttribute('data-index') === '0')) {
        firstItem = candidate;
        if (candidate.getAttribute('data-number') === '1') break;
      }
    }
    if (firstItem) {
      var firstNum = firstItem.getAttribute('data-number');
      if (!firstNum || firstNum === '1') {
        var opNode = firstItem.querySelector('.Post-header .username');
        if (opNode && opNode.textContent) {
          var found = opNode.textContent.trim().toLowerCase();
          if (found && threadKey) {
            knownOpByThread[threadKey] = found;
          }
          return found;
        }
      }
    }
  }
  if (threadKey && threadKey !== '__current__') {
    var payload = readFlarumInitialPayload();
    if (payload && payload.apiDocument) {
      var doc = payload.apiDocument;
      var items = Array.isArray(doc.data) ? doc.data : (doc.data ? [doc.data] : []);
      var included = Array.isArray(doc.included) ? doc.included : [];
      var allRes = items.concat(included);
      var opUserId = '';
      for (var i = 0; i < allRes.length; i++) {
        var d = allRes[i];
        if (d && d.type === 'discussions' && String(d.id) === String(threadKey) &&
            d.relationships && d.relationships.user && d.relationships.user.data) {
          opUserId = String(d.relationships.user.data.id || '');
          break;
        }
      }
      if (opUserId) {
        for (var j = 0; j < included.length; j++) {
          var u = included[j];
          if (u && u.type === 'users' && String(u.id) === opUserId && u.attributes && u.attributes.username) {
            var payloadOp = String(u.attributes.username).trim().toLowerCase();
            if (payloadOp) {
              knownOpByThread[threadKey] = payloadOp;
              return payloadOp;
            }
          }
        }
      }
    }
  }
  return '';
}
