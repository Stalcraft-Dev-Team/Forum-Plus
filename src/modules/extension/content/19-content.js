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
        ui.vipUsers.length > 0 ||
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
      try { syncDiscussionHeroBar(); } catch (_e) {}
      try { syncFooterWaveCleanup(); } catch (_e) {}
      try { if (typeof syncProfileEnhancementsHook === 'function') syncProfileEnhancementsHook(); } catch (_e) {}
      try { if (typeof syncThreadAvatarsHook === 'function') syncThreadAvatarsHook(); } catch (_e) {}
      try { if (typeof syncDevBadgesHook === 'function') syncDevBadgesHook(true); } catch (_e) {}
      try { if (typeof syncComposerHelpersHook === 'function') syncComposerHelpersHook(); } catch (_e) {}

      if (!anyFeatureActive && !postEnhancementsActiveBefore) return;
      postEnhancementsActiveBefore = anyFeatureActive;

      var vipSet = fpActive ? new Set(ui.vipUsers.map(function (u) { return u.toLowerCase(); })) : new Set();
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

      var notesSig = (fpActive && ui.showUserNotes) ? JSON.stringify(notesMap) : 'off';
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
        fpActive ? ui.vipUsers.join(',') : '',
        notesSig,
        postBmSig,
        (fpActive && ui.postScreenshotEnabled) ? '1' : '0',
        (postLayout.postButtonsOrder || []).join(','),
        (postLayout.postButtonsHidden || []).join(','),
        kwSig,
        (fpActive && ui.localTimeAndAgeEnabled) ? '1' : '0',
        (fpActive && ui.mediaLightboxEnabled !== false) ? '1' : '0',
        fpActive ? ui.postFontSize : '',
        fpActive ? ui.postFontFamily : '',
        fpActive ? ui.postLineHeight : ''
      ].join('|');

      var wantShotBtn = Boolean(fpActive && ui.postScreenshotEnabled && !hiddenPostButtonsSet.has('postShot'));
      var wantBookmarkBtn = Boolean(fpActive && ui.postBookmarksEnabled && !hiddenPostButtonsSet.has('postBookmark'));
      var staleItems = [];
      for (var idx = 0; idx < postItems.length; idx++) {
        var item = postItems[idx];
        var comment = item.querySelector('.CommentPost');
        if (!comment || !comment.isConnected) continue;
        var itemHeader = comment.querySelector('.Post-header');
        var itemBody = comment.querySelector('.Post-body');
        var itemUserEl = itemHeader ? itemHeader.querySelector('.username') : null;
        var itemRawUser = itemUserEl && itemUserEl.textContent ? itemUserEl.textContent.trim() : '';
        var itemLowerUser = itemRawUser.toLowerCase();
        var expOp = Boolean(fpActive && ui.highlightOp && opUsername && itemLowerUser && itemLowerUser === opUsername);
        var expVip = Boolean(fpActive && itemLowerUser && vipSet.has(itemLowerUser));
        var expNoteBtn = Boolean(fpActive && ui.showUserNotes && itemRawUser);
        var expNoteBadge = Boolean(expNoteBtn && notesMap[itemLowerUser]);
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
            (fpActive && ui.autoOpenSpoilers && itemBody.querySelector('details:not([open]), .Spoiler:not([data-fp-spoiler-opened])')) ||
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
