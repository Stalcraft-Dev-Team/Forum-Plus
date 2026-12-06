  function enhanceSingleStalePost(entry, ctx, toMeasure, quotesToMeasure) {
    var postItem = entry.item;
    var postComment = entry.comment;
    var postBody = entry.body;
    if (!postItem.isConnected || !postComment.isConnected || !postComment.parentElement) return;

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

    var hasAuthorMeta = Boolean(fpActive && badgeContainer && (isOp || isVip || (ui.showUserNotes && rawUsername)));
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
      if (ui.showUserNotes && rawUsername) {
        var noteText = ctx.notesMap[lowerUsername] || '';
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
        noteBtn.textContent = '✎';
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
    if ((ctx.showShotBtn || ctx.showBookmarkBtn) && header && header.isConnected && header.parentElement) {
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
        var shotIcon = document.createElement('span'); shotIcon.textContent = '📷';
        var shotLbl = document.createElement('span'); shotLbl.setAttribute('data-shot-lbl', '1'); shotLbl.textContent = 'PNG';
        shotBtn.append(shotIcon, shotLbl);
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
        var starSpan = document.createElement('span');
        starSpan.textContent = isSavedPost ? '★' : '☆';
        pBmBtn.appendChild(starSpan);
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
        postBody.querySelectorAll('details:not([open])').forEach(function (det) { det.open = true; });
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
