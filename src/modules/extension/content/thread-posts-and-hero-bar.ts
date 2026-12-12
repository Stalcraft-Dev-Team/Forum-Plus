// @ts-nocheck
// Мои посты и ответы, картинки галереи темы, метрики и панель действий над темой (`syncDiscussionHeroBar`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var heroPostMatchObserver = null;
var heroPostMatchStream = null;
var heroPostBodyMatches = new WeakMap();

function invalidateHeroPostBodyMatches(records) {
  for (var i = 0; i < records.length; i++) {
    var target = records[i].target;
    var node = target.nodeType === 1 ? target : target.parentElement;
    var body = node && node.closest('.Post-body');
    if (body) {
      heroPostBodyMatches.delete(body);
      heroMetricsCache.ts = 0;
    }
  }
}

function syncHeroPostBodyObserver(stream) {
  if (heroPostMatchStream !== stream) {
    if (heroPostMatchObserver) heroPostMatchObserver.disconnect();
    heroPostMatchObserver = null;
    heroPostMatchStream = stream;
    heroPostBodyMatches = new WeakMap();
    if (stream && typeof MutationObserver === 'function') {
      heroPostMatchObserver = new MutationObserver(invalidateHeroPostBodyMatches);
      heroPostMatchObserver.observe(stream, { childList: true, subtree: true, characterData: true });
    }
  }
  if (heroPostMatchObserver) invalidateHeroPostBodyMatches(heroPostMatchObserver.takeRecords());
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
  if (!bodyEl) return false;
  var cached = heroPostMatchObserver ? heroPostBodyMatches.get(bodyEl) : null;
  if (cached && cached.me === me) return cached.matches;
  var matches = (bodyEl.textContent || '').toLowerCase().indexOf('@' + me) !== -1;
  if (heroPostMatchObserver) heroPostBodyMatches.set(bodyEl, { me: me, matches: matches });
  return matches;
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
  syncHeroPostBodyObserver(stream);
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

var heroMetricsCache = { stream: null, key: '', ts: 0, data: null };

function collectHeroStreamMetrics(me, opName, wantGallery) {
  var metrics = { myCount: 0, opCount: 0, galCount: 0 };
  if (!me && !opName && !wantGallery) {
    syncHeroPostBodyObserver(null);
    return metrics;
  }
  var stream = document.querySelector('.PostStream');
  syncHeroPostBodyObserver(me ? stream : null);
  if (!stream) return metrics;
  var items = stream.querySelectorAll('.PostStream-item');
  var cacheKey = items.length + '|' + me + '|' + opName + '|' + (wantGallery ? 1 : 0);
  var now = Date.now();
  if (items.length > 40 && heroMetricsCache.data && heroMetricsCache.stream === stream && heroMetricsCache.key === cacheKey && (now - heroMetricsCache.ts) < 400) {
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
  heroMetricsCache = { stream: stream, key: cacheKey, ts: now, data: metrics };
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

var threadActionDock = null;

function syncThreadActionDock(bar) {
  var actions = bar && Array.from(bar.children).filter(function (button) {
    return ['jumpMy', 'opOnly', 'gallery'].indexOf(button.dataset.heroId) !== -1;
  });
  if (threadActionDock && (threadActionDock.bar !== bar || !actions?.length)) {
    threadActionDock.observer.disconnect();
    threadActionDock.node.remove();
    threadActionDock = null;
  }
  if (!actions?.length || typeof IntersectionObserver !== 'function') return;

  if (!threadActionDock) {
    var node = document.createElement('div');
    node.className = 'fp-thread-action-dock';
    node.setAttribute('data-fpp-plugin-node', 'thread-actions');
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', 'Действия в теме');
    node.hidden = true;
    var observer = new IntersectionObserver(function (entries) {
      var entry = entries[0];
      if (entry) node.hidden = entry.isIntersecting || entry.boundingClientRect.bottom > 0;
    });
    document.body.appendChild(node);
    observer.observe(bar);
    threadActionDock = { bar: bar, node: node, observer: observer };
  }

  var dock = threadActionDock.node;
  var actionOrder = actions.map(function (action) { return action.dataset.heroId; }).join(' ');
  if (dock.dataset.actionOrder !== actionOrder) {
    dock.dataset.actionOrder = actionOrder;
    dock.replaceChildren();
    actions.forEach(function (action) {
      var shortcut = document.createElement('button');
      shortcut.type = 'button';
      shortcut.className = 'fp-hero-chip fp-hero-btn';
      var id = action.dataset.heroId;
      shortcut.addEventListener('click', function () {
        bar.querySelector('[data-hero-id="' + id + '"]')?.click();
      });
      dock.appendChild(shortcut);
    });
  }
  actions.forEach(function (action, index) {
    var shortcut = dock.children[index];
    var label = action.firstElementChild?.textContent || action.textContent.replace(/ →$/, '');
    if (shortcut.textContent !== label) shortcut.textContent = label;
    shortcut.disabled = action.disabled;
    shortcut.title = action.title;
    shortcut.classList.toggle('is-active', action.classList.contains('is-active'));
    if (action.hasAttribute('aria-pressed')) shortcut.setAttribute('aria-pressed', action.getAttribute('aria-pressed'));
  });
}

function syncDiscussionHeroBar(forceRebuild) {
  if (!isForumPlusActive()) {
    syncThreadActionDock(null);
    syncHeroPostBodyObserver(null);
    document.querySelectorAll('.DiscussionHero .fp-hero-bar, .fp-hero-bar').forEach(function (b) {
      b.remove();
    });
    return;
  }
  var hero = document.querySelector('.DiscussionHero');
  if (!hero) {
    syncThreadActionDock(null);
    syncHeroPostBodyObserver(null);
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
    ui.forumShortcutsEnabled ? '1' : '0',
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

  function toggleExactPostTimeSetting(badgeId) {
    var nextUi = Object.assign({}, settings.ui, { exactPostTimeEnabled: !settings.ui.exactPostTimeEnabled });
    settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
    if (badgeId && typeof markFeatureSeenHook === 'function') {
      markFeatureSeenHook(badgeId);
    }
    var nextExact = Boolean(settings.enabled && settings.ui.exactPostTimeEnabled);
    applyExactTimestamps(document);
    var ageBtnEl = bar.querySelector('[data-hero-id="age"]');
    if (ageBtnEl) {
      ageBtnEl.classList.toggle('is-active', nextExact);
      ageBtnEl.setAttribute('aria-pressed', String(nextExact));
    }
    var timeBtnEl = bar.querySelector('[data-hero-id="exactTime"]');
    if (timeBtnEl) {
      timeBtnEl.classList.toggle('is-active', nextExact);
      timeBtnEl.setAttribute('aria-pressed', String(nextExact));
      timeBtnEl.textContent = nextExact ? 'Точн. время: вкл' : 'Точн. время';
    }
    bar.dataset.fpHeroSig = '';
    var panelEl = document.getElementById('exbo-qr-theme-panel');
    if (panelEl) {
      panelEl.querySelectorAll('[data-ui-toggle="exactPostTimeEnabled"]').forEach(function (inp) {
        inp.checked = Boolean(settings.ui.exactPostTimeEnabled);
      });
      panelEl.querySelectorAll('[data-fast-toggle="exactPostTimeEnabled"]').forEach(function (fb) {
        fb.setAttribute('aria-pressed', String(Boolean(settings.ui.exactPostTimeEnabled)));
      });
    }
    safeStorageSet({ [SETTINGS_KEY]: settings }, 'local');
  }

  var heroFactories = {
    bookmark: function () {
      if (!info || !ui.forumShortcutsEnabled) return null;
      var bmBtn = document.createElement('button');
      bmBtn.type = 'button';
      bmBtn.dataset.heroId = 'bookmark';
      bmBtn.className = 'fp-hero-chip fp-hero-btn' + (isBookmarked ? ' is-active' : '');
      bmBtn.textContent = isBookmarked ? 'В закладках ★' : 'В закладки ☆';
      bmBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var exists = (threadsData.bookmarks || []).some(function (b) { return b && b.key === info.key; });
        if (exists) {
          threadsData.bookmarks = threadsData.bookmarks.filter(function (b) { return b && b.key !== info.key; });
        } else {
          threadsData.bookmarks = [Object.assign({}, info, { ts: Date.now() })].concat(threadsData.bookmarks || []);
        }
        persistThreadsData();
        syncDiscussionHeroBar(true);
      });
      return bmBtn;
    },
    jumpMy: function () {
      if (!ui.jumpToMyPostsEnabled) return null;
      var jumpBtn = document.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.dataset.heroId = 'jumpMy';
      jumpBtn.className = 'fp-hero-chip fp-hero-btn';
      jumpBtn.disabled = metrics.myCount === 0;
      jumpBtn.title = metrics.myCount > 0
        ? 'Перейти к следующему вашему сообщению или ответу вам'
        : (me ? 'На этой странице пока нет ваших сообщений или ответов вам' : 'Войдите на форум, чтобы искать свои сообщения и ответы');
      jumpBtn.textContent = metrics.myCount > 0
        ? ('Мои и ответы (' + metrics.myCount + ') →')
        : 'Мои и ответы (0)';
      jumpBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var list = getMyAndReplyPostItems();
        if (!list.length) return;
        jumpMatchIndex = (jumpMatchIndex + 1) % list.length;
        var target = list[jumpMatchIndex];
        if (target && typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          target.classList.remove('fp-jump-flash');
          void target.offsetWidth;
          target.classList.add('fp-jump-flash');
          window.setTimeout(function () {
            target.classList.remove('fp-jump-flash');
          }, 1400);
        }
      });
      return jumpBtn;
    },
    opOnly: function () {
      if (!ui.opOnlyFilterEnabled) return null;
      var opBtn = document.createElement('button');
      opBtn.type = 'button';
      opBtn.dataset.heroId = 'opOnly';
      opBtn.className = 'fp-hero-chip fp-hero-btn' + (isOpFilterActive ? ' is-active' : '');
      opBtn.setAttribute('aria-pressed', String(isOpFilterActive));
      opBtn.disabled = !opName;
      opBtn.title = opName
        ? ('Показать только сообщения автора темы (@' + opName + ')')
        : 'Автор темы не определён на этой странице';
      var opLbl = document.createElement('span');
      opLbl.textContent = isOpFilterActive
        ? ('Только OP · @' + opName + ' (' + metrics.opCount + ')')
        : (opName ? ('Только OP (' + metrics.opCount + ')') : 'Только OP');
      opBtn.appendChild(opLbl);
      if (!seenFeaturesSet.has('f-op-only')) {
        var opBang = document.createElement('span');
        opBang.className = 'fp-inline-new-bang';
        opBang.setAttribute('data-new-badge', 'f-op-only');
        opBang.textContent = '!';
        opBtn.appendChild(opBang);
      }
      opBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!opName) return;
        if (typeof markFeatureSeenHook === 'function') {
          markFeatureSeenHook('f-op-only');
        }
        var nextActive = !(opOnlyThreadKey && opOnlyThreadKey === curThreadKey);
        opOnlyThreadKey = nextActive ? curThreadKey : '';
        opBtn.classList.toggle('is-active', nextActive);
        opBtn.setAttribute('aria-pressed', String(nextActive));
        opLbl.textContent = nextActive
          ? ('Только OP · @' + opName + ' (' + metrics.opCount + ')')
          : ('Только OP (' + metrics.opCount + ')');
        var bang = opBtn.querySelector('.fp-inline-new-bang');
        if (bang) bang.remove();
        bar.dataset.fpHeroSig = '';
        applyOpOnlyFilterClasses(document.querySelector('.PostStream'), nextActive, opName);
        syncThreadActionDock(bar);
      });
      return opBtn;
    },
    gallery: function () {
      if (!ui.threadGalleryEnabled) return null;
      var galBtn = document.createElement('button');
      galBtn.type = 'button';
      galBtn.dataset.heroId = 'gallery';
      galBtn.className = 'fp-hero-chip fp-hero-btn';
      galBtn.disabled = metrics.galCount === 0;
      galBtn.title = metrics.galCount > 0
        ? ('Открыть галерею изображений темы (' + metrics.galCount + ')')
        : 'На этой странице темы пока нет изображений';
      var galLbl = document.createElement('span');
      galLbl.textContent = 'Галерея (' + metrics.galCount + ')';
      galBtn.appendChild(galLbl);
      if (!seenFeaturesSet.has('f-thread-gallery')) {
        var galBang = document.createElement('span');
        galBang.className = 'fp-inline-new-bang';
        galBang.setAttribute('data-new-badge', 'f-thread-gallery');
        galBang.textContent = '!';
        galBtn.appendChild(galBang);
      }
      galBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (typeof markFeatureSeenHook === 'function') {
          markFeatureSeenHook('f-thread-gallery');
        }
        var bang = galBtn.querySelector('.fp-inline-new-bang');
        if (bang) bang.remove();
        if (typeof openThreadGalleryHook === 'function') {
          openThreadGalleryHook(collectThreadGalleryImages());
        }
      });
      return galBtn;
    },
    age: function () {
      if (!ui.localTimeAndAgeEnabled || (!heroAge && !tzLabel)) return null;
      var ageBtn = document.createElement('button');
      ageBtn.type = 'button';
      ageBtn.dataset.heroId = 'age';
      ageBtn.className = 'fp-hero-chip fp-hero-btn' + (exactActive ? ' is-active' : '');
      ageBtn.setAttribute('aria-pressed', String(exactActive));
      ageBtn.textContent = heroAge
        ? ('🕒 Возраст: ' + heroAge.label + ' · ' + heroAge.tz)
        : ('🕒 Пояс: ' + tzLabel);
      ageBtn.title = heroAge
        ? ('Тема создана: ' + heroAge.fullDate + ' (' + heroAge.tz + '). Нажмите, чтобы переключить время постов на локальное.')
        : ('Ваш локальный часовой пояс: ' + tzLabel + '. Нажмите, чтобы переключить время постов.');
      ageBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleExactPostTimeSetting('f-local-time-age');
      });
      return ageBtn;
    },
    exactTime: function () {
      var timeBtn = document.createElement('button');
      timeBtn.type = 'button';
      timeBtn.dataset.heroId = 'exactTime';
      timeBtn.className = 'fp-hero-chip fp-hero-btn' + (exactActive ? ' is-active' : '');
      timeBtn.setAttribute('aria-pressed', String(exactActive));
      timeBtn.title = 'Переключить точный формат времени постов в локальном поясе (ДД.ММ.ГГГГ ЧЧ:ММ)';
      timeBtn.textContent = exactActive ? 'Точн. время: вкл' : 'Точн. время';
      timeBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleExactPostTimeSetting('f-exact-time');
      });
      return timeBtn;
    }
  };

  (layoutCfg.heroButtonsOrder || []).forEach(function (heroId) {
    if (hiddenHeroSet.has(heroId)) return;
    var factory = heroFactories[heroId];
    if (typeof factory !== 'function') return;
    var el = factory();
    if (el) {
      bar.appendChild(el);
    }
  });
  bar.hidden = bar.childNodes.length === 0;
  syncThreadActionDock(bar);
}

syncHeroBarHook = syncDiscussionHeroBar;
