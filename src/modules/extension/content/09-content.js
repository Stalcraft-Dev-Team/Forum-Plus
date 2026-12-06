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

  function isPostItemMatchedByMe(item, comment, me) {
    if (!comment || !me || item.querySelector('.ReplyPlaceholder')) return false;
    var userEl = comment.querySelector('.Post-header .username');
    var author = userEl && userEl.textContent ? userEl.textContent.replace(/^@+/, '').trim().toLowerCase() : '';
    if (author === me) return true;
    var mentions = comment.querySelectorAll('.Post-body a.PostMention, .Post-body .PostMention');
    for (var m = 0; m < mentions.length; m++) {
      var mText = (mentions[m].textContent || '').replace(/^[\s↩↪@]+/, '').trim().toLowerCase();
      if (mText === me) {
        return true;
      }
    }
    var bodyEl = comment.querySelector('.Post-body');
    var bodyText = bodyEl ? (bodyEl.textContent || '') : '';
    if (bodyText.toLowerCase().indexOf('@' + me) !== -1) {
      return true;
    }
    return false;
  }

  function getMyAndReplyPostItems() {
    var me = getCurrentSessionUsername();
    if (!me) {
      return [];
    }
    var stream = document.querySelector('.PostStream');
    if (!stream) {
      return [];
    }
    var out = [];
    var items = stream.querySelectorAll('.PostStream-item');
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var comment = item.querySelector('.CommentPost');
      if (isPostItemMatchedByMe(item, comment, me)) {
        out.push(item);
      }
    }
    return out;
  }

  function resolveGalleryImgCandidate(img) {
    if (!img || img.closest('.Reactions, .Post-header, .fp-post-header-actions, .fp-post-bookmark-btn')) return '';
    var attrSrc = img.getAttribute('src') || '';
    var lazySrc =
      img.getAttribute('data-src') ||
      img.getAttribute('data-original') ||
      img.getAttribute('data-lazy-src') ||
      img.getAttribute('data-full-src') ||
      img.getAttribute('data-url') ||
      '';
    var rawSrc = '';
    if (lazySrc && (!attrSrc || isTinyPlaceholderDataUrl(attrSrc) || !img.complete || (Number(img.naturalWidth) || 0) <= 2)) {
      rawSrc = lazySrc;
    } else {
      rawSrc = img.currentSrc || attrSrc || lazySrc || '';
    }
    var resolved = resolvePngImageUrl(rawSrc);
    if (!resolved || isTinyPlaceholderDataUrl(resolved)) return '';
    if (typeof core.isLikelyEmojiOrIconImage === 'function' && core.isLikelyEmojiOrIconImage(resolved, img.className)) {
      return '';
    }
    var nw = Number(img.naturalWidth) || 0;
    var nh = Number(img.naturalHeight) || 0;
    if (!lazySrc && nw > 0 && nw <= 28 && nh > 0 && nh <= 28) {
      return '';
    }
    return resolved;
  }

  function collectThreadGalleryImages() {
    var stream = document.querySelector('.PostStream');
    if (!stream) return [];
    var seenSrc = new Set();
    var out = [];
    var items = stream.querySelectorAll('.PostStream-item');
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var dtype = item.getAttribute('data-type');
      if (dtype && dtype !== 'comment') continue;
      if (item.querySelector('.ReplyPlaceholder')) continue;
      var comment = item.querySelector('.CommentPost');
      var body = comment ? comment.querySelector('.Post-body') : null;
      if (!body) continue;

      var postId = String(item.getAttribute('data-id') || '').trim();
      var numAttr = item.getAttribute('data-number');
      var postNumber = numAttr && /^\d+$/.test(numAttr) ? Number(numAttr) : (i + 1);
      var uNode = comment.querySelector('.Post-header .username');
      var author = uNode && uNode.textContent ? uNode.textContent.trim() : 'Аноним';

      var imgs = body.querySelectorAll('img');
      for (var j = 0; j < imgs.length; j++) {
        var img = imgs[j];
        var safeSrc = resolveGalleryImgCandidate(img);
        if (!safeSrc || seenSrc.has(safeSrc)) continue;
        seenSrc.add(safeSrc);

        var parentLink = img.closest('a[href]');
        var linkHref = '';
        if (parentLink) {
          var candidateHref = parentLink.getAttribute('href') || '';
          if (/^https?:\/\/[^\s"'<>]+$/i.test(candidateHref)) {
            linkHref = candidateHref;
          }
        }
        out.push({
          src: safeSrc,
          href: linkHref || (/^https?:\/\//i.test(safeSrc) ? safeSrc : ''),
          postId: postId,
          postNumber: postNumber,
          author: author,
          alt: String(img.getAttribute('alt') || '').trim().slice(0, 120)
        });
      }
    }
    return out;
  }

  var heroMetricsCache = { key: '', ts: 0, data: null };

  function collectHeroStreamMetrics(me, opName, wantGallery) {
    var metrics = { myCount: 0, opCount: 0, galCount: 0 };
    if (!me && !opName && !wantGallery) return metrics;
    var stream = document.querySelector('.PostStream');
    if (!stream) return metrics;
    var items = stream.querySelectorAll('.PostStream-item');
    var cacheKey = items.length + '|' + me + '|' + opName + '|' + (wantGallery ? 1 : 0);
    var now = Date.now();
    if (items.length > 40 && heroMetricsCache.data && heroMetricsCache.key === cacheKey && (now - heroMetricsCache.ts) < 400) {
      return heroMetricsCache.data;
    }
    var seenGal = wantGallery ? new Set() : null;
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var dtype = item.getAttribute('data-type');
      if (dtype && dtype !== 'comment') continue;
      if (item.querySelector('.ReplyPlaceholder')) continue;
      var comment = item.querySelector('.CommentPost');
      if (!comment) continue;
      if (opName) {
        var userEl = comment.querySelector('.Post-header .username');
        var author = userEl && userEl.textContent ? userEl.textContent.replace(/^@+/, '').trim().toLowerCase() : '';
        if (author === opName) metrics.opCount++;
      }
      if (me && isPostItemMatchedByMe(item, comment, me)) {
        metrics.myCount++;
      }
      if (wantGallery) {
        var body = comment.querySelector('.Post-body');
        if (body) {
          var imgs = body.querySelectorAll('img');
          for (var j = 0; j < imgs.length; j++) {
            var safeSrc = resolveGalleryImgCandidate(imgs[j]);
            if (safeSrc && !seenGal.has(safeSrc)) {
              seenGal.add(safeSrc);
              metrics.galCount++;
            }
          }
        }
      }
    }
    heroMetricsCache = { key: cacheKey, ts: now, data: metrics };
    return metrics;
  }

  function applyOpOnlyFilterClasses(stream, opFilterOn, opName) {
    if (!stream) return;
    var items = stream.querySelectorAll('.PostStream-item');
    for (var i = 0; i < items.length; i++) {
      var el = items[i];
      var dtype = el.getAttribute('data-type');
      if (dtype === 'discussionRenamed') {
        el.classList.toggle('fp-op-only-hidden', opFilterOn);
        continue;
      }
      if (!opFilterOn) {
        el.classList.remove('fp-op-only-hidden');
        continue;
      }
      if (dtype && dtype !== 'comment') continue;
      var uNode = el.querySelector('.CommentPost .Post-header .username');
      var lowerU = uNode && uNode.textContent ? uNode.textContent.replace(/^@+/, '').trim().toLowerCase() : '';
      el.classList.toggle('fp-op-only-hidden', Boolean(lowerU !== opName));
    }
  }

  function syncDiscussionHeroBar(forceRebuild) {
    if (!isForumPlusActive()) {
      document.querySelectorAll('.DiscussionHero .fp-hero-bar, .fp-hero-bar').forEach(function (b) {
        b.remove();
      });
      return;
    }
    var hero = document.querySelector('.DiscussionHero');
    if (!hero) {
      return;
    }
    var info = getCurrentThreadInfo();
    var bar = hero.querySelector('.fp-hero-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'fp-hero-bar';
      hero.appendChild(bar);
    }

    var ui = settings.ui;
    var layoutCfg = typeof core.normalizePanelLayout === 'function'
      ? core.normalizePanelLayout(ui.panelLayout)
      : { heroButtonsOrder: ['bookmark', 'jumpMy', 'opOnly', 'gallery', 'age', 'exactTime'], heroButtonsHidden: [] };
    var hiddenHeroSet = new Set(layoutCfg.heroButtonsHidden || []);

    var curThreadKey = info ? info.key : '__current__';
    var me = ui.jumpToMyPostsEnabled ? getCurrentSessionUsername() : '';
    var opName = ui.opOnlyFilterEnabled ? detectOpUsername(curThreadKey) : '';
    var metrics = collectHeroStreamMetrics(me, opName, Boolean(ui.threadGalleryEnabled && !hiddenHeroSet.has('gallery')));
    var isBookmarked = Boolean(info && (threadsData.bookmarks || []).some(function (b) { return b && b.key === info.key; }));
    var isOpFilterActive = Boolean(opOnlyThreadKey && opOnlyThreadKey === curThreadKey && opName);
    var exactActive = Boolean(isForumPlusActive() && ui.exactPostTimeEnabled);
    var tzLabel = typeof core.getLocalTimezoneLabel === 'function' ? core.getLocalTimezoneLabel() : '';
    var heroCreatedIso = info && info.key ? getDiscussionCreatedIso(info.key) : '';
    if (!heroCreatedIso) {
      var firstTimeNode = document.querySelector('.PostStream-item[data-number="1"] time[datetime]');
      if (firstTimeNode) {
        heroCreatedIso = firstTimeNode.getAttribute('datetime') || '';
        if (heroCreatedIso && info && info.key) {
          threadCreatedCache[info.key] = heroCreatedIso;
        }
      }
    }
    var heroAge = ui.localTimeAndAgeEnabled && heroCreatedIso && typeof core.formatThreadAge === 'function'
      ? core.formatThreadAge(heroCreatedIso)
      : null;

    var heroSig = [
      curThreadKey,
      isBookmarked ? '1' : '0',
      ui.jumpToMyPostsEnabled ? ('j' + metrics.myCount + ':' + me) : 'j-',
      ui.opOnlyFilterEnabled ? ('o' + opName + ':' + metrics.opCount + ':' + (isOpFilterActive ? '1' : '0')) : 'o-',
      ui.threadGalleryEnabled ? ('g' + metrics.galCount) : 'g-',
      ui.localTimeAndAgeEnabled ? ('a' + (heroAge ? heroAge.label : '') + ':' + tzLabel) : 'a-',
      exactActive ? '1' : '0',
      seenFeaturesSet.has('f-op-only') ? '1' : '0',
      seenFeaturesSet.has('f-thread-gallery') ? '1' : '0',
      (layoutCfg.heroButtonsOrder || []).join(','),
      (layoutCfg.heroButtonsHidden || []).join(',')
    ].join('|');

    if (!forceRebuild && bar.dataset.fpHeroSig === heroSig && bar.childElementCount > 0) {
      return;
    }
    bar.dataset.fpHeroSig = heroSig;
    bar.innerHTML = '';

