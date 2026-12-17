// @ts-nocheck
// Обновление постов: бейджи, заметки, сворачивание длинных постов и цитат (`applyPostEnhancements`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Notes are a plain object keyed by nickname: an own-property check keeps names such as
// `constructor` from reading Object.prototype.
function readUserNoteText(notesMap, lowerUsername) {
  if (!notesMap || !lowerUsername || !Object.prototype.hasOwnProperty.call(notesMap, lowerUsername)) {
    return '';
  }
  var note = notesMap[lowerUsername];
  return typeof note === 'string' ? note : '';
}

function applyPostEnhancements(forceAll) {
  if (isApplyingPostEnhancements) {
    postEnhancePending = true;
    if (forceAll) postEnhancePendingForce = true;
    return;
  }
  if (postEnhanceChunkRaf) {
    window.cancelAnimationFrame(postEnhanceChunkRaf);
    postEnhanceChunkRaf = 0;
  }
  if (highlightedItemEl && !highlightedItemEl.isConnected) clearHoveredPostHighlight();
  var ui = settings.ui;
  var fpActive = isForumPlusActive();
  var kwActive = Boolean(
    fpActive &&
    ui.highlightKeywordsEnabled &&
    Array.isArray(ui.highlightKeywords) &&
    ui.highlightKeywords.length > 0
  );
  var anyFeatureActive = Boolean(
    fpActive && (
      ui.collapseLongPosts ||
      ui.collapseOverquotesEnabled ||
      ui.autoOpenSpoilers ||
      ui.highlightOp ||
      ui.opOnlyFilterEnabled ||
      ui.dimReadThreadsEnabled ||
      ui.exactPostTimeEnabled ||
      ui.localTimeAndAgeEnabled ||
      kwActive ||
      (ui.vipHighlightEnabled && ui.vipUsers.length > 0) ||
      ui.showUserNotes ||
      ui.postBookmarksEnabled ||
      ui.postScreenshotEnabled ||
      ui.mediaLightboxEnabled
    )
  );
  isApplyingPostEnhancements = true;
  try {
    try { recordCurrentThreadVisit(); } catch (_e) {}
    try { applyDiscussionFeedFilter(); } catch (_e) {}
    try { syncLiquidNavigation(); } catch (_e) {}
    try { syncForumSidebarCollapse(); } catch (_e) {}
    try { syncDiscussionHeroBar(); } catch (_e) {}
    try { if (typeof syncStalzoneRedesignFrontendHook === 'function') syncStalzoneRedesignFrontendHook(); } catch (_e) {}
    try { syncFooterWaveCleanup(); } catch (_e) {}
    try { if (typeof syncProfileEnhancementsHook === 'function') syncProfileEnhancementsHook(); } catch (_e) {}
    try { if (typeof syncThreadAvatarsHook === 'function') syncThreadAvatarsHook(); } catch (_e) {}
    try { if (typeof syncDevBadgesHook === 'function') syncDevBadgesHook(true); } catch (_e) {}
    try { if (typeof syncComposerHelpersHook === 'function') syncComposerHelpersHook(); } catch (_e) {}

    if (!anyFeatureActive && !postEnhancementsActiveBefore) return;
    postEnhancementsActiveBefore = anyFeatureActive;

    var vipSet = fpActive && ui.vipHighlightEnabled ? new Set(ui.vipUsers.map(function (u) { return u.toLowerCase(); })) : new Set();
    var notesMap = (fpActive && ui.userNotes && typeof ui.userNotes === 'object') ? ui.userNotes : {};
    var kwRegex = kwActive && typeof core.buildKeywordHighlightRegex === 'function'
      ? core.buildKeywordHighlightRegex(ui.highlightKeywords)
      : null;

    var stream = document.querySelector('.PostStream');
    if (!stream) return;

    var rawItems = stream.querySelectorAll('.PostStream-item');
    var postItems = [];
    for (var p = 0; p < rawItems.length; p++) {
      var el = rawItems[p];
      var dtype = el.getAttribute('data-type');
      if (dtype === 'comment' || (!dtype && el.querySelector('.CommentPost'))) {
        postItems.push(el);
      }
    }
    if (!postItems.length) return;

    var curInfo = getCurrentThreadInfo();
    var curThreadKey = curInfo ? curInfo.key : '__current__';
    var opUsername = detectOpUsername(curThreadKey);
    var opFilterOn = Boolean(fpActive && ui.opOnlyFilterEnabled && opUsername && opOnlyThreadKey === curThreadKey);

    applyOpOnlyFilterClasses(stream, opFilterOn, opUsername);
    applyExactTimestamps(stream);

    // Notes are about other people: your own posts get no note button or badge.
    var myUsername = (fpActive && ui.showUserNotes) ? getCurrentSessionUsername() : '';
    var notesSig = (fpActive && ui.showUserNotes) ? (myUsername + ':' + JSON.stringify(notesMap)) : 'off';
    var kwSig = kwActive ? ui.highlightKeywords.join(',') : 'off';
    var postBmSig = (fpActive && ui.postBookmarksEnabled)
      ? (threadsData.postBookmarks || []).map(function (b) { return b.key; }).join(',')
      : 'off';
    var postLayout = typeof core.normalizePanelLayout === 'function'
      ? core.normalizePanelLayout(ui.panelLayout)
      : { postButtonsOrder: ['postShot', 'postBookmark'], postButtonsHidden: [] };
    var hiddenPostButtonsSet = new Set(postLayout.postButtonsHidden || []);
    var configSig = [
      fpActive ? 'on' : 'off',
      (fpActive && ui.collapseLongPosts) ? ui.longPostMaxHeight : '0',
      (fpActive && ui.collapseOverquotesEnabled) ? '1' : '0',
      (fpActive && ui.autoOpenSpoilers) ? '1' : '0',
      (fpActive && ui.highlightOp) ? opUsername : '',
      Array.from(vipSet).join(','),
      notesSig,
      postBmSig,
      (fpActive && ui.postScreenshotEnabled) ? '1' : '0',
      (postLayout.postButtonsOrder || []).join(','),
      (postLayout.postButtonsHidden || []).join(','),
      kwSig,
      (fpActive && ui.localTimeAndAgeEnabled) ? '1' : '0',
      (fpActive && ui.mediaLightboxEnabled !== false) ? '1' : '0',
      fpActive && ui.customPostFontSizeEnabled ? ui.postFontSize : '',
      fpActive ? ui.postFontFamily : '',
      fpActive ? ui.postLineHeight : ''
    ].join('|');

    var wantShotBtn = Boolean(fpActive && ui.postScreenshotEnabled && !hiddenPostButtonsSet.has('postShot'));
    var wantBookmarkBtn = Boolean(fpActive && ui.postBookmarksEnabled && !hiddenPostButtonsSet.has('postBookmark'));
    var staleItems = [];
    for (var idx = 0; idx < postItems.length; idx++) {
      var item = postItems[idx];
      var comment = item.querySelector('.CommentPost');
      // A post that is still loading is a grey placeholder: it gets its buttons once it loads.
      if (!comment || !comment.isConnected || comment.classList.contains('LoadingPost')) continue;
      if (comment.classList.contains('editing')) {
        delete item.dataset.fpSig;
        continue;
      }
      var itemHeader = comment.querySelector('.Post-header');
      var itemBody = comment.querySelector('.Post-body');
      var itemUserEl = itemHeader ? itemHeader.querySelector('.username') : null;
      var itemRawUser = itemUserEl && itemUserEl.textContent ? itemUserEl.textContent.trim() : '';
      var itemLowerUser = itemRawUser.toLowerCase();
      var expOp = Boolean(fpActive && ui.highlightOp && opUsername && itemLowerUser && itemLowerUser === opUsername);
      var expVip = Boolean(fpActive && itemLowerUser && vipSet.has(itemLowerUser));
      var expNoteBtn = Boolean(fpActive && ui.showUserNotes && itemRawUser && itemLowerUser !== myUsername);
      var expNoteBadge = Boolean(expNoteBtn && readUserNoteText(notesMap, itemLowerUser));
      var missingHeaderActions = Boolean(
        itemHeader && (
          ((wantShotBtn || wantBookmarkBtn) && !itemHeader.querySelector('.fp-post-header-actions')) ||
          (wantShotBtn && !itemHeader.querySelector('.fp-post-shot-btn')) ||
          (wantBookmarkBtn && !itemHeader.querySelector('.fp-post-bookmark-btn'))
        )
      );
      var missingAuthorMeta = Boolean(
        item.classList.contains('fp-is-op') !== expOp ||
        item.classList.contains('fp-is-vip') !== expVip ||
        (expOp && !comment.querySelector('.fp-author-badge--op')) ||
        (expVip && !comment.querySelector('.fp-author-badge--vip')) ||
        (expNoteBtn && !comment.querySelector('.fp-user-note-btn')) ||
        (expNoteBadge && !comment.querySelector('.fp-user-note-badge'))
      );
      var needKwTest = Boolean(kwActive && kwRegex && itemBody && item.dataset.fpKwSig !== kwSig && !itemBody.querySelector('.fp-kw-hit'));
      var hasKwMatch = false;
      if (needKwTest) {
        kwRegex.lastIndex = 0;
        hasKwMatch = kwRegex.test(itemBody.textContent || '');
        if (!hasKwMatch) item.dataset.fpKwSig = kwSig;
      }
      var missingBodyState = Boolean(
        itemBody && (
          hasKwMatch ||
          (fpActive && ui.collapseOverquotesEnabled && itemBody.querySelector('blockquote:not([data-fp-quote-checked="1"])')) ||
          (fpActive && ui.autoOpenSpoilers && itemBody.querySelector('details:not([data-fp-spoiler-opened]), .Spoiler:not([data-fp-spoiler-opened])')) ||
          (fpActive && ui.collapseLongPosts && itemBody.dataset.fpWasCollapsed === '1' &&
            !itemBody.classList.contains('fp-post-collapsed') && itemBody.dataset.fpUserExpanded !== '1')
        )
      );
      if (!forceAll && item.dataset.fpSig === configSig && !missingHeaderActions && !missingAuthorMeta && !missingBodyState) {
        continue;
      }
      staleItems.push({ item: item, comment: comment, body: itemBody });
    }

    if (!staleItems.length) return;

    if (staleItems.length > 14 && typeof window.innerHeight === 'number') {
      var viewMid = window.innerHeight * 0.5;
      for (var vIdx = 0; vIdx < staleItems.length; vIdx++) {
        var vRect = staleItems[vIdx].item.getBoundingClientRect();
        var inView = vRect.bottom >= 0 && vRect.top <= window.innerHeight;
        staleItems[vIdx].prio = inView ? 0 : Math.abs(vRect.top - viewMid);
      }
      staleItems.sort(function (a, b) { return a.prio - b.prio; });
    }

    var enhCtx = {
      ui: ui,
      fpActive: fpActive,
      curThreadKey: curThreadKey,
      opUsername: opUsername,
      opFilterOn: opFilterOn,
      vipSet: vipSet,
      notesMap: notesMap,
      myUsername: myUsername,
      kwRegex: kwRegex,
      kwSig: kwSig,
      configSig: configSig,
      postLayout: postLayout,
      showShotBtn: wantShotBtn,
      showBookmarkBtn: wantBookmarkBtn
    };
    var firstBatch = staleItems.splice(0, 14);
    runPostEnhancementSlice(firstBatch, enhCtx);
    if (staleItems.length > 0) {
      scheduleRemainingEnhancementChunks(staleItems, enhCtx);
    }
  } finally {
    isApplyingPostEnhancements = false;
    if (postEnhancePending) {
      var nextForce = postEnhancePendingForce;
      postEnhancePending = false;
      postEnhancePendingForce = false;
      schedulePostEnhancements(nextForce);
    }
  }
}
function enhanceSingleStalePost(entry, ctx, toMeasure, quotesToMeasure) {
  var postItem = entry.item;
  var postComment = entry.comment;
  var postBody = entry.body;
  if (!postItem.isConnected || !postComment.isConnected || !postComment.parentElement || postComment.classList.contains('editing')) return;

  var ui = ctx.ui;
  var fpActive = ctx.fpActive;
  var header = postComment.querySelector('.Post-header');
  var usernameNode = header ? header.querySelector('.username') : null;
  var rawUsername = usernameNode && usernameNode.textContent ? usernameNode.textContent.trim() : '';
  var lowerUsername = rawUsername.toLowerCase();

  if (ctx.curThreadKey && ctx.curThreadKey !== '__current__' && postItem.getAttribute('data-number') === '1') {
    var p1Time = postComment.querySelector('.PostMeta time[datetime], .Post-header time[datetime]');
    if (p1Time && p1Time.getAttribute('datetime')) {
      threadCreatedCache[ctx.curThreadKey] = p1Time.getAttribute('datetime');
    }
  }

  var isOp = Boolean(fpActive && ui.highlightOp && ctx.opUsername && lowerUsername && lowerUsername === ctx.opUsername);
  var isVip = Boolean(fpActive && lowerUsername && ctx.vipSet.has(lowerUsername));

  postItem.classList.toggle('fp-is-op', isOp);
  postItem.classList.toggle('fp-is-vip', isVip);
  postItem.classList.toggle('fp-op-only-hidden', Boolean(ctx.opFilterOn && lowerUsername !== ctx.opUsername));

  var outsideUserAnchor = usernameNode ? (usernameNode.closest('a') || usernameNode) : null;
  if (outsideUserAnchor && usernameNode && usernameNode.parentNode === outsideUserAnchor) {
    var conceptActive = document.documentElement.classList.contains('fp-stalzone-redesign');
    var onlineNode = outsideUserAnchor.querySelector('.UserOnline:not(.fp-rd-user-offline)');
    var offlineNode = outsideUserAnchor.querySelector('.fp-rd-user-offline');
    if (!conceptActive || onlineNode) {
      if (offlineNode) offlineNode.remove();
    } else if (!offlineNode) {
      offlineNode = document.createElement('span');
      offlineNode.className = 'UserOnline fp-rd-user-offline';
      offlineNode.title = 'Не в сети';
      offlineNode.setAttribute('aria-label', 'Не в сети');
      offlineNode.innerHTML = '<i class="icon fas fa-circle" aria-hidden="true"></i>';
      outsideUserAnchor.insertBefore(offlineNode, usernameNode);
    }
  }
  var badgeContainer = (outsideUserAnchor && outsideUserAnchor.parentElement && outsideUserAnchor.parentElement.isConnected)
    ? outsideUserAnchor.parentElement
    : null;

  postItem.dataset.fpBadges = (isOp ? '1' : '0') + ':' + (isVip ? '1' : '0');
  var metaSlot = null;
  if (badgeContainer) {
    var candSlots = badgeContainer.querySelectorAll('.fp-author-meta-slot');
    for (var ms = 0; ms < candSlots.length; ms++) {
      if (!metaSlot && candSlots[ms].parentElement === badgeContainer) metaSlot = candSlots[ms];
    }
  }
  postComment.querySelectorAll('.fp-author-badge, .fp-user-note-badge, .fp-user-note-btn').forEach(function (n) {
    if (!metaSlot || !metaSlot.contains(n)) n.remove();
  });
  postComment.querySelectorAll('.fp-author-meta-slot').forEach(function (slot) {
    if (slot !== metaSlot) slot.remove();
  });

  var canNote = Boolean(ui.showUserNotes && rawUsername && lowerUsername !== ctx.myUsername);
  var hasAuthorMeta = Boolean(fpActive && badgeContainer && (isOp || isVip || canNote));
  if (!hasAuthorMeta) {
    if (metaSlot) metaSlot.remove();
  } else if (badgeContainer.parentElement && badgeContainer.isConnected) {
    if (!metaSlot) {
      metaSlot = document.createElement('span');
      metaSlot.className = 'fp-author-meta-slot';
      metaSlot.setAttribute('data-fp-meta-slot', '1');
    } else {
      metaSlot.textContent = '';
    }
    if (isOp) {
      var opBadge = document.createElement('span');
      opBadge.className = 'fp-author-badge fp-author-badge--op';
      opBadge.textContent = 'Автор темы';
      metaSlot.appendChild(opBadge);
    }
    if (isVip) {
      var vipBadge = document.createElement('span');
      vipBadge.className = 'fp-author-badge fp-author-badge--vip';
      vipBadge.textContent = 'Важный';
      metaSlot.appendChild(vipBadge);
    }
    if (canNote) {
      var noteText = readUserNoteText(ctx.notesMap, lowerUsername);
      if (noteText) {
        var noteBadge = document.createElement('span');
        noteBadge.className = 'fp-user-note-badge';
        noteBadge.textContent = noteText;
        noteBadge.title = 'Личная заметка: ' + noteText;
        metaSlot.appendChild(noteBadge);
      }
      var noteBtn = document.createElement('button');
      noteBtn.type = 'button';
      noteBtn.className = 'fp-user-note-btn';
      noteBtn.title = noteText ? ('Изменить заметку о ' + rawUsername) : ('Добавить заметку о ' + rawUsername);
      noteBtn.innerHTML = '<svg class="fp-user-note-glyph" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4H4v16h16v-8M9 15l1-4L19 2l3 3-9 9z"/></svg>';
      metaSlot.appendChild(noteBtn);
      (function (uname) {
        metaSlot.querySelectorAll('.fp-user-note-badge, .fp-user-note-btn').forEach(function (el) {
          el.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
          el.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (typeof openNotePopoverHook === 'function') openNotePopoverHook(uname, el);
          });
        });
      })(rawUsername);
    }
    if (metaSlot.parentElement !== badgeContainer && badgeContainer.parentElement && badgeContainer.isConnected) {
      badgeContainer.appendChild(metaSlot);
    }
  }

  postComment.querySelectorAll('.fp-post-reading-pill').forEach(function (r) { r.remove(); });

  if (header) {
    header.querySelectorAll('.fp-post-header-actions, .fp-post-bookmark-btn, .fp-post-shot-btn').forEach(function (btn) { btn.remove(); });
    header.classList.remove('fp-has-post-actions', 'fp-has-post-bookmark');
  }
  if ((ctx.showShotBtn || ctx.showBookmarkBtn || canNote) && header && header.isConnected && header.parentElement) {
    var rawPostId = String(postItem.getAttribute('data-id') || '').trim();
    var rawPostNum = parseInt(postItem.getAttribute('data-number') || '', 10);
    var postNumber = Number.isFinite(rawPostNum) && rawPostNum >= 1 ? rawPostNum : 1;
    var perm = typeof core.buildPostPermalink === 'function'
      ? core.buildPostPermalink(window.location.pathname, postNumber, getForumOrigin())
      : { threadKey: '', path: window.location.pathname, originalUrl: window.location.href };

    var postActionsWrap = document.createElement('div');
    postActionsWrap.className = 'fp-post-header-actions';

    var buildShotBtn = function () {
      if (!ctx.showShotBtn) return null;
      var shotBtn = document.createElement('button');
      shotBtn.type = 'button';
      shotBtn.className = 'fp-post-shot-btn';
      shotBtn.title = 'Скриншот поста #' + postNumber + ' в PNG (клик — в буфер, Shift+клик — скачать)';
      shotBtn.setAttribute('aria-label', 'Сохранить пост #' + postNumber + ' как PNG-карточку');
      shotBtn.innerHTML = '<svg class="fp-post-shot-glyph" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h4l2-2h4l2 2h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="3"/></svg>';
      var shotFeedback = document.createElement('span');
      shotFeedback.setAttribute('data-shot-lbl', '1');
      shotFeedback.setAttribute('aria-hidden', 'true');
      shotBtn.appendChild(shotFeedback);
      if (!seenFeaturesSet.has('f-post-screenshot')) {
        var sBang = document.createElement('span'); sBang.className = 'fp-inline-new-bang';
        sBang.setAttribute('data-new-badge', 'f-post-screenshot'); sBang.textContent = '!';
        shotBtn.appendChild(sBang);
      }
      (function (commentEl, bodyEl, btnEl, uName, pNum, flagOp, flagVip) {
        btnEl.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          if (typeof markFeatureSeenHook === 'function') markFeatureSeenHook('f-post-screenshot');
          capturePostAsPng(commentEl, bodyEl, btnEl, uName, pNum, flagOp, flagVip, e.shiftKey);
        });
      })(postComment, postBody, shotBtn, rawUsername, postNumber, isOp, isVip);
      return shotBtn;
    };

    var buildBookmarkBtn = function () {
      if (!ctx.showBookmarkBtn) return null;
      var bmKey = perm.threadKey ? (perm.threadKey + ':' + perm.postNumber) : (rawPostId || ('post:' + perm.postNumber));
      var isSavedPost = (threadsData.postBookmarks || []).some(function (b) { return b && b.key === bmKey; });
      var pBmBtn = document.createElement('button');
      pBmBtn.type = 'button';
      pBmBtn.className = 'fp-post-bookmark-btn' + (isSavedPost ? ' is-bookmarked' : '');
      pBmBtn.title = isSavedPost
        ? ('Убрать сообщение #' + postNumber + ' из ленты закладок')
        : ('Добавить сообщение #' + postNumber + ' в ленту закладок (' + perm.originalUrl + ')');
      pBmBtn.setAttribute('aria-pressed', String(isSavedPost));
      var bookmarkGlyph = document.createElement('span');
      bookmarkGlyph.className = 'fp-post-bookmark-glyph';
      bookmarkGlyph.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 4.5h11a1 1 0 0 1 1 1V20l-6.5-4L5.5 20V5.5a1 1 0 0 1 1-1Z"/></svg>';
      pBmBtn.appendChild(bookmarkGlyph);
      if (!seenFeaturesSet.has('f-post-bookmarks')) {
        var bangSpan = document.createElement('span');
        bangSpan.className = 'fp-inline-new-bang';
        bangSpan.setAttribute('data-new-badge', 'f-post-bookmarks');
        bangSpan.textContent = '!';
        pBmBtn.appendChild(bangSpan);
      }
      (function (btnEl, pId, pNum, bKey, permInfo, authorTxt, bodyEl, commentEl) {
        btnEl.addEventListener('click', function (e) {
          e.stopPropagation();
          if (typeof markFeatureSeenHook === 'function') markFeatureSeenHook('f-post-bookmarks');
          var exists = (threadsData.postBookmarks || []).some(function (b) { return b && b.key === bKey; });
          if (exists) {
            threadsData.postBookmarks = (threadsData.postBookmarks || []).filter(function (b) { return b && b.key !== bKey; });
          } else {
            var heroTitleEl = document.querySelector('.DiscussionHero-title');
            var threadTitle = heroTitleEl && heroTitleEl.textContent ? heroTitleEl.textContent.trim() : ('Тема #' + (permInfo.threadKey || ''));
            var timeEl = commentEl.querySelector('.PostMeta time, .PostMeta span');
            var timeTxt = timeEl && timeEl.textContent ? timeEl.textContent.trim() : '';
            var excerptTxt = bodyEl && bodyEl.textContent ? bodyEl.textContent.trim().replace(/\s+/g, ' ').slice(0, 280) : '';
            var record = {
              key: bKey, postId: pId, postNumber: pNum, threadKey: permInfo.threadKey,
              threadTitle: threadTitle, author: authorTxt || 'Аноним', createdAt: timeTxt,
              excerpt: excerptTxt, path: permInfo.path, originalUrl: permInfo.originalUrl, ts: Date.now()
            };
            threadsData.postBookmarks = [record].concat((threadsData.postBookmarks || []).filter(function (b) { return b && b.key !== bKey; }));
          }
          persistThreadsData();
          applyPostEnhancements(true);
        });
      })(pBmBtn, rawPostId, postNumber, bmKey, perm, rawUsername, postBody, postComment);
      return pBmBtn;
    };

    (ctx.postLayout.postButtonsOrder || ['postShot', 'postBookmark']).forEach(function (actId) {
      var btnNode = actId === 'postShot' ? buildShotBtn() : actId === 'postBookmark' ? buildBookmarkBtn() : null;
      if (btnNode) postActionsWrap.appendChild(btnNode);
    });
    if (canNote) {
      var headerNoteBtn = postComment.querySelector('.fp-author-meta-slot .fp-user-note-btn');
      if (headerNoteBtn) postActionsWrap.appendChild(headerNoteBtn);
    }
    if (postActionsWrap.childNodes.length && header && header.isConnected && header.parentElement) {
      header.classList.add('fp-has-post-actions');
      header.appendChild(postActionsWrap);
    }
  }

  applyExactTimestamps(postComment);

  if (postBody && postBody.isConnected && postBody.parentElement) {
    applyKeywordHighlights(postBody, ctx.kwRegex);
    if (ctx.kwRegex) postItem.dataset.fpKwSig = ctx.kwSig;
    if (typeof syncPostMediaPopButtons === 'function') {
      syncPostMediaPopButtons(postBody, Boolean(fpActive && ui.mediaLightboxEnabled !== false));
    }
    if (fpActive && ui.autoOpenSpoilers) {
      // Open each spoiler once: one the user closed again stays closed.
      postBody.querySelectorAll('details:not([data-fp-spoiler-opened])').forEach(function (det) {
        det.setAttribute('data-fp-spoiler-opened', '1');
        det.open = true;
      });
      postBody.querySelectorAll('.Spoiler:not([data-fp-spoiler-opened])').forEach(function (sp) {
        sp.setAttribute('data-fp-spoiler-opened', '1');
        var trigger = sp.querySelector('.Spoiler-toggle, summary, button');
        if (trigger && typeof trigger.click === 'function' && !sp.classList.contains('is-open')) trigger.click();
      });
    }

    if (!fpActive || !ui.collapseLongPosts) {
      delete postBody.dataset.fpWasCollapsed;
      postBody.classList.remove('fp-post-collapsed');
      postComment.querySelectorAll('.fp-post-expand-slot, .fp-expand-post-btn').forEach(function (el) { el.remove(); });
    } else {
      if (postBody.classList.contains('fp-post-collapsed')) postBody.classList.remove('fp-post-collapsed');
      toMeasure.push({ body: postBody, comment: postComment });
    }

    var topQuotes = postBody.querySelectorAll('blockquote');
    for (var qIdx = 0; qIdx < topQuotes.length; qIdx++) {
      var bq = topQuotes[qIdx];
      if (!bq || !bq.isConnected || !bq.parentElement) continue;
      bq.setAttribute('data-fp-quote-checked', '1');
      if (bq.parentElement.closest('blockquote')) { bq.classList.remove('fp-quote-collapsed'); continue; }
      if (!fpActive || !ui.collapseOverquotesEnabled) {
        bq.classList.remove('fp-quote-collapsed');
        var oldQNext = bq.nextElementSibling;
        if (oldQNext && (oldQNext.classList.contains('fp-quote-expand-slot') || oldQNext.classList.contains('fp-expand-quote-btn'))) oldQNext.remove();
      } else {
        if (bq.classList.contains('fp-quote-collapsed')) bq.classList.remove('fp-quote-collapsed');
        quotesToMeasure.push(bq);
      }
    }
  }
  postItem.dataset.fpSig = ctx.configSig;
}
function runPostEnhancementSlice(batch, ctx) {
  var toMeasure = [];
  var quotesToMeasure = [];
  for (var sIdx = 0; sIdx < batch.length; sIdx++) {
    enhanceSingleStalePost(batch[sIdx], ctx, toMeasure, quotesToMeasure);
  }
  applyBatchCollapseMeasurements(toMeasure, quotesToMeasure, ctx.ui);
}

function scheduleRemainingEnhancementChunks(remaining, ctx) {
  if (!remaining || !remaining.length) return;
  postEnhanceChunkRaf = window.requestAnimationFrame(function () {
    postEnhanceChunkRaf = 0;
    if (isApplyingPostEnhancements) {
      postEnhancePending = true;
      return;
    }
    isApplyingPostEnhancements = true;
    try {
      var nextBatch = remaining.splice(0, 14);
      runPostEnhancementSlice(nextBatch, ctx);
      if (remaining.length > 0) {
        scheduleRemainingEnhancementChunks(remaining, ctx);
      }
    } finally {
      isApplyingPostEnhancements = false;
      if (postEnhancePending && !postEnhanceChunkRaf) {
        var nextForce = postEnhancePendingForce;
        postEnhancePending = false;
        postEnhancePendingForce = false;
        schedulePostEnhancements(nextForce);
      }
    }
  });
}

function applyBatchCollapseMeasurements(toMeasure, quotesToMeasure, ui) {
  var heights = toMeasure.length ? new Array(toMeasure.length) : [];
  for (var mIdx = 0; mIdx < toMeasure.length; mIdx++) {
    var mBody = toMeasure[mIdx].body;
    heights[mIdx] = (mBody && mBody.isConnected) ? mBody.scrollHeight : 0;
  }
  var quoteMetrics = quotesToMeasure.length ? new Array(quotesToMeasure.length) : [];
  for (var qmIdx = 0; qmIdx < quotesToMeasure.length; qmIdx++) {
    var qNode = quotesToMeasure[qmIdx];
    quoteMetrics[qmIdx] = (qNode && qNode.isConnected)
      ? { height: qNode.scrollHeight, hasNested: Boolean(qNode.querySelector('blockquote')) }
      : { height: 0, hasNested: false };
  }

  for (var wIdx = 0; wIdx < toMeasure.length; wIdx++) {
    var bodyEl = toMeasure[wIdx].body;
    var commentEl = toMeasure[wIdx].comment;
    if (!bodyEl || !bodyEl.isConnected || !bodyEl.parentElement || !commentEl || !commentEl.isConnected || !commentEl.parentElement) {
      continue;
    }
    var expandSlot = null;
    var existingSlots = commentEl.querySelectorAll('.fp-post-expand-slot');
    for (var es = 0; es < existingSlots.length; es++) {
      if (!expandSlot && existingSlots[es].parentElement === commentEl) expandSlot = existingSlots[es];
      else existingSlots[es].remove();
    }
    if (bodyEl.nextElementSibling && bodyEl.nextElementSibling.classList.contains('fp-expand-post-btn')) {
      bodyEl.nextElementSibling.remove();
    }
    var nextBtn = expandSlot ? expandSlot.querySelector('.fp-expand-post-btn') : null;
    var needsCollapse = heights[wIdx] > ui.longPostMaxHeight + 48;
    var userExpanded = bodyEl.dataset.fpUserExpanded === '1';

    if (needsCollapse) {
      bodyEl.dataset.fpWasCollapsed = '1';
      bodyEl.classList.toggle('fp-post-collapsed', !userExpanded);
      if (!expandSlot && commentEl.isConnected && commentEl.parentElement) {
        expandSlot = document.createElement('div');
        expandSlot.className = 'fp-post-expand-slot';
        expandSlot.setAttribute('data-fp-post-expand-slot', '1');
        commentEl.appendChild(expandSlot);
      }
      if (expandSlot && !nextBtn) {
        nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'fp-expand-post-btn';
        (function (targetBody, targetBtn) {
          targetBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            var nowExpanded = targetBody.dataset.fpUserExpanded !== '1';
            targetBody.dataset.fpUserExpanded = nowExpanded ? '1' : '0';
            targetBody.classList.toggle('fp-post-collapsed', !nowExpanded);
            targetBtn.textContent = nowExpanded ? 'Свернуть пост' : 'Показать полностью';
          });
        })(bodyEl, nextBtn);
        expandSlot.appendChild(nextBtn);
      }
      if (nextBtn) nextBtn.textContent = userExpanded ? 'Свернуть пост' : 'Показать полностью';
    } else {
      delete bodyEl.dataset.fpWasCollapsed;
      bodyEl.classList.remove('fp-post-collapsed');
      if (expandSlot) expandSlot.remove();
    }
  }

  for (var qwIdx = 0; qwIdx < quotesToMeasure.length; qwIdx++) {
    var quoteEl = quotesToMeasure[qwIdx];
    if (!quoteEl || !quoteEl.isConnected || !quoteEl.parentElement || !quoteEl.parentElement.isConnected) {
      continue;
    }
    var qm = quoteMetrics[qwIdx];
    var qNext = quoteEl.nextElementSibling;
    var qSlot = qNext && qNext.classList.contains('fp-quote-expand-slot') ? qNext : null;
    var qBtn = qSlot ? qSlot.querySelector('.fp-expand-quote-btn') : (qNext && qNext.classList.contains('fp-expand-quote-btn') ? qNext : null);
    var needsQuoteCollapse = qm.height > 130 || (qm.hasNested && qm.height > 95);
    var quoteUserExpanded = quoteEl.dataset.fpQuoteExpanded === '1';

    if (needsQuoteCollapse) {
      quoteEl.classList.toggle('fp-quote-collapsed', !quoteUserExpanded);
      if (!qSlot && quoteEl.parentElement && quoteEl.parentElement.isConnected) {
        qSlot = document.createElement('div');
        qSlot.className = 'fp-quote-expand-slot';
        if (qBtn) qSlot.appendChild(qBtn);
        quoteEl.parentElement.insertBefore(qSlot, quoteEl.nextSibling);
      }
      if (qSlot && !qBtn) {
        qBtn = document.createElement('button');
        qBtn.type = 'button';
        qBtn.className = 'fp-expand-quote-btn';
        (function (targetQuote, targetQBtn) {
          targetQBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            var nowOpen = targetQuote.dataset.fpQuoteExpanded !== '1';
            targetQuote.dataset.fpQuoteExpanded = nowOpen ? '1' : '0';
            targetQuote.classList.toggle('fp-quote-collapsed', !nowOpen);
            targetQBtn.textContent = nowOpen ? 'Свернуть цитату' : 'Развернуть цитату';
          });
        })(quoteEl, qBtn);
        qSlot.appendChild(qBtn);
      }
      if (qBtn) qBtn.textContent = quoteUserExpanded ? 'Свернуть цитату' : 'Развернуть цитату';
    } else {
      quoteEl.classList.remove('fp-quote-collapsed');
      if (qSlot) qSlot.remove();
      else if (qBtn) qBtn.remove();
    }
  }
}

function schedulePostEnhancements(forceAll) {
  if (forceAll) postEnhancePendingForce = true;
  if (postEnhanceTimer !== null) {
    return;
  }
  postEnhanceTimer = window.setTimeout(function () {
    postEnhanceTimer = null;
    var runForce = Boolean(forceAll || postEnhancePendingForce);
    postEnhancePendingForce = false;
    applyPostEnhancements(runForce);
  }, 90);
}
