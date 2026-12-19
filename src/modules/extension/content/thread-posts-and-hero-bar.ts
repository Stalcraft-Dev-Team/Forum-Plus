// @ts-nocheck
// Мои посты и ответы, картинки галереи темы, метрики и панель действий над темой (`syncDiscussionHeroBar`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var heroPostMatchObserver = null;
var heroPostMatchStream = null;
var heroPostBodyMatches = new WeakMap();
var threadPostIndex = null;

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
  var bodyEl = comment.querySelector('.Post-body');
  if (!bodyEl) return false;
  var cached = heroPostMatchObserver ? heroPostBodyMatches.get(bodyEl) : null;
  if (cached && cached.me === me) return cached.matches;
  var matches = postBodyMentionsUser(bodyEl, me);
  if (heroPostMatchObserver) heroPostBodyMatches.set(bodyEl, { me: me, matches: matches });
  return matches;
}

function postBodyMentionsUser(body, me) {
  for (var mention of body.querySelectorAll('.PostMention, .UserMention')) {
    if ((mention.textContent || '').replace(/^[\s↩↪@]+/, '').trim().toLowerCase() === me) return true;
  }
  var name = '@' + me;
  var bodyText = (body.textContent || '').toLowerCase();
  for (var index = bodyText.indexOf(name); index !== -1; index = bodyText.indexOf(name, index + name.length)) {
    if (!/[\p{L}\p{N}_-]/u.test(bodyText[index + name.length] || '')) return true;
  }
  return false;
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

    out.push(...collectPostGalleryImages(body, { postId: postId, postNumber: postNumber, author: author }));
  }
  return out;
}

function collectPostGalleryImages(body, post) {
  var seen = new Set();
  var images = [];
  for (var img of body.querySelectorAll('img')) {
    var src = resolveGalleryImgCandidate(img);
    if (!src || seen.has(src)) continue;
    seen.add(src);
    var link = img.closest('a[href]')?.getAttribute('href') || '';
    images.push(Object.assign({}, post, {
      src: src,
      href: /^https?:\/\/[^\s"'<>]+$/i.test(link) ? link : (/^https?:\/\//i.test(src) ? src : ''),
      alt: String(img.getAttribute('alt') || '').trim().slice(0, 120)
    }));
  }
  return images;
}

function isThreadPostIndexCurrent(index) {
  return threadPostIndex === index && /^\/d\/(\d+)(?:[-/]|$)/.exec(window.location.pathname)?.[1] === index.id;
}

function loadThreadPostIndex(index, checkForNew) {
  if (index.pending || index.retryAt > Date.now() || (index.done && !checkForNew)) return index.pending;
  index.error = false;
  index.retryAt = 0;
  index.rateLimited = false;
  index.pending = (async function () {
    var template = document.createElement('template');
    while (isThreadPostIndexCurrent(index)) {
      var page = await requestForumRead('thread-post-page', { id: index.id, offset: index.offset });
      if (!isThreadPostIndexCurrent(index)) return;
      if (!page.ok || (page.next != null && page.next <= index.offset)) {
        index.error = true;
        if (page.retryAt > Date.now()) {
          index.retryAt = page.retryAt;
          index.rateLimited = true;
        } else if (page.busy || (!page.ok && page.temporary !== false)) {
          index.interruptions = (index.interruptions || 0) + 1;
          if (index.interruptions <= 2) index.retryAt = Date.now() + 1500 * index.interruptions;
        }
        return;
      }
      index.interruptions = 0;
      for (var row of page.rows) {
        template.innerHTML = row.html;
        var author = row.author.toLowerCase();
        if (row.number === 1 && author) knownOpByThread[index.id] = author;
        index.posts.set(row.number, {
          postId: row.id, postNumber: row.number, author: author,
          mine: Boolean(index.me && (author === index.me || postBodyMentionsUser(template.content, index.me))),
          images: collectPostGalleryImages(template.content, {
            postId: row.id, postNumber: row.number, author: row.author || 'Аноним'
          })
        });
      }
      index.scanned = page.scanned;
      index.total = page.total;
      index.lastNumber = Math.max(index.lastNumber || 0, page.lastNumber);
      index.done = page.next == null;
      index.offset = page.next ?? page.scanned;
      if (index.done) return;
      // A gallery scan can also be serving a jump requested while this page was loading.
      if (checkForNew && !index.galleryOpen && !index.jumpPending && !index.opPending && !index.opJumpPending) return;
      syncThreadGalleryHook?.(index);
    }
  })().catch(function () {
    index.error = true;
  }).finally(function () {
    index.pending = null;
    if (!isThreadPostIndexCurrent(index)) return;
    syncThreadGalleryHook?.(index);
    syncDiscussionHeroBar(false);
  });
  syncThreadGalleryHook?.(index);
  return index.pending;
}

function threadGalleryImages(index) {
  var images = new Map();
  var add = function (item) { images.set(item.postNumber + '|' + item.src, item); };
  for (var post of index.posts.values()) post.images.forEach(add);
  collectThreadGalleryImages().forEach(add);
  return Array.from(images.values()).sort(function (a, b) { return a.postNumber - b.postNumber; });
}

async function jumpToIndexedThreadPost(id, post) {
  if (!post) return;
  var number = Number(post.postNumber);
  if (!Number.isSafeInteger(number) || number < 1) return;
  var target = document.querySelector('.PostStream-item[data-number="' + number + '"]:not(.fp-op-only-hidden)');
  if (target?.querySelector('.CommentPost') && !target.querySelector('.ReplyPlaceholder')) {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.remove('fp-jump-flash');
    void target.offsetWidth;
    target.classList.add('fp-jump-flash');
    window.setTimeout(function () { target.classList.remove('fp-jump-flash'); }, 1400);
    return;
  }
  if (!/^\d+$/.test(id)) return;
  var response = await requestForumRead('thread-post-jump', { id: id, number: number });
  if (!response.ok && /^\/d\/(\d+)(?:[-/]|$)/.exec(window.location.pathname)?.[1] === id) {
    window.location.assign('/d/' + id + '/' + number);
  }
}

function nextIndexedThreadPost(index, action, matches) {
  var posts = Array.from(index.posts.values()).filter(matches).sort(function (a, b) {
    return a.postNumber - b.postNumber;
  });
  var next = posts.find(function (post) { return post.postNumber > (index[action] || 0); }) || posts[0];
  if (next) index[action] = next.postNumber;
  return next;
}

function nextRenderedThreadPost(afterNumber, matches) {
  for (var item of document.querySelectorAll('.PostStream-item[data-number]')) {
    var number = Number(item.dataset.number);
    var comment = item.querySelector('.CommentPost');
    if (number > afterNumber && comment && !item.querySelector('.ReplyPlaceholder')) {
      var author = (comment.querySelector('.Post-header .username')?.textContent || '').trim().replace(/^@+/, '').toLowerCase();
      if (matches(item, comment, author)) return { postNumber: number, author: author };
    }
  }
  return null;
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
          var imageKey = (item.getAttribute('data-number') || i) + '|' + safeSrc;
          if (safeSrc && !seenGal.has(imageKey)) {
            seenGal.add(imageKey);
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
      el.classList.toggle('fp-op-only-hidden', false);
      continue;
    }
    if (dtype && dtype !== 'comment') continue;
    var uNode = el.querySelector('.CommentPost .Post-header .username');
    var lowerU = uNode && uNode.textContent ? uNode.textContent.replace(/^@+/, '').trim().toLowerCase() : '';
    el.classList.toggle('fp-op-only-hidden', Boolean(lowerU !== opName));
  }
}

var threadActionDock = null;

function placeThreadActionDock(dock) {
  var scrubber = dock.wideScreen.matches && document.querySelector('.DiscussionPage-nav .item-scrubber');
  if (scrubber) {
    if (dock.slot.parentNode !== scrubber.parentNode) scrubber.before(dock.slot);
    if (dock.node.parentElement !== dock.slot) dock.slot.appendChild(dock.node);
  } else {
    if (dock.node.parentElement !== document.body) document.body.appendChild(dock.node);
    dock.slot.remove();
  }
}

function removeThreadActionDock() {
  if (!threadActionDock) return;
  var dock = threadActionDock;
  dock.wideScreen.removeEventListener('change', dock.onResize);
  document.removeEventListener('pointerdown', dock.onOutsidePress);
  dock.slot.remove();
  dock.node.remove();
  threadActionDock = null;
}

function createThreadActionDock() {
  var node = document.createElement('div');
  node.className = 'fp-thread-action-dock';
  node.setAttribute('data-fpp-plugin-node', 'thread-actions');
  node.hidden = true;

  var toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'fp-thread-action-toggle';
  toggle.textContent = 'Действия';
  toggle.setAttribute('aria-label', 'Действия темы');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'fp-thread-action-list');

  var bar = document.createElement('div');
  bar.className = 'fp-thread-action-list';
  bar.id = 'fp-thread-action-list';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Действия темы');
  node.append(toggle, bar);

  var slot = document.createElement('li');
  slot.className = 'fp-thread-action-slot';
  slot.setAttribute('data-fpp-plugin-node', 'thread-actions');
  var wideScreen = window.matchMedia('(min-width: 992px)');

  function setExpanded(expanded) {
    toggle.setAttribute('aria-expanded', String(expanded));
  }
  var dock = {
    node: node, bar: bar, slot: slot, wideScreen: wideScreen, setExpanded: setExpanded,
    onResize: function () { setExpanded(false); placeThreadActionDock(dock); },
    onOutsidePress: function (event) { if (!node.contains(event.target)) setExpanded(false); }
  };
  toggle.addEventListener('click', function () {
    setExpanded(toggle.getAttribute('aria-expanded') !== 'true');
  });
  node.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape' || toggle.getAttribute('aria-expanded') !== 'true') return;
    event.preventDefault();
    event.stopPropagation();
    setExpanded(false);
    toggle.focus();
  });
  wideScreen.addEventListener('change', dock.onResize);
  document.addEventListener('pointerdown', dock.onOutsidePress);
  return dock;
}

function syncThreadActionButtons(bar, candidates, closeMenu) {
  var current = new Map(Array.from(bar.children, function (button) { return [button.dataset.heroId, button]; }));
  var nextIds = new Set(candidates.map(function (button) { return button.dataset.heroId; }));
  for (var [id, button] of current) {
    if (!nextIds.has(id)) button.remove();
  }
  candidates.forEach(function (candidate, position) {
    var button = current.get(candidate.dataset.heroId) || candidate;
    if (button !== candidate) {
      for (var name of button.getAttributeNames()) {
        if (!candidate.hasAttribute(name)) button.removeAttribute(name);
      }
      for (var attr of candidate.attributes) {
        if (button.getAttribute(attr.name) !== attr.value) button.setAttribute(attr.name, attr.value);
      }
      if (button.innerHTML !== candidate.innerHTML) button.replaceChildren(...candidate.childNodes);
    }
    var action = candidate.onclick;
    button.onclick = function (event) {
      var activation = action.call(button, event);
      if (!activation?.then) closeMenu(false);
    };
    if (bar.children[position] !== button) bar.insertBefore(button, bar.children[position] || null);
  });
}

function syncDiscussionHeroBar(forceRebuild) {
  var hero = isForumPlusActive() ? document.querySelector('.DiscussionHero') : null;
  if (!hero) {
    threadPostIndex = null;
    heroMetricsCache.stream = null;
    removeThreadActionDock();
    syncHeroPostBodyObserver(null);
    return;
  }
  if (!threadActionDock) threadActionDock = createThreadActionDock();
  var info = getCurrentThreadInfo();
  var dock = threadActionDock;
  var bar = dock.bar;
  placeThreadActionDock(dock);

  var ui = settings.ui;
  var layoutCfg = typeof core.normalizePanelLayout === 'function'
    ? core.normalizePanelLayout(ui.panelLayout)
    : { heroButtonsOrder: ['bookmark', 'jumpMy', 'opOnly', 'gallery', 'age', 'exactTime'], heroButtonsHidden: [] };
  var hiddenHeroSet = new Set(layoutCfg.heroButtonsHidden || []);

  var curThreadKey = info ? info.key : '__current__';
  if (dock.threadKey !== curThreadKey) {
    dock.threadKey = curThreadKey;
    dock.setExpanded(false);
  }
  var me = ui.jumpToMyPostsEnabled ? getCurrentSessionUsername() : '';
  var opName = ui.opOnlyFilterEnabled ? detectOpUsername(curThreadKey) : '';
  var index = null;
  if (/^\d+$/.test(curThreadKey)) {
    if (threadPostIndex?.id !== curThreadKey || threadPostIndex.me !== me) {
      threadPostIndex = { id: curThreadKey, me: me, posts: new Map(), offset: 0, scanned: 0 };
    }
    index = threadPostIndex;
    if (index.done) {
      var rendered = document.querySelectorAll('.PostStream-item[data-type="comment"][data-number]');
      var lastRendered = rendered[rendered.length - 1];
      var lastRenderedNumber = Number(lastRendered?.dataset.number);
      if (lastRenderedNumber > Math.max(index.lastNumber, index.lastRenderedNumber || 0)) {
        index.lastRenderedNumber = lastRenderedNumber;
        index.done = false;
        if (opOnlyThreadKey === index.id) loadThreadPostIndex(index);
        else syncThreadGalleryHook?.(index, true);
      }
    }
  }
  var metrics = index?.done
    ? { myCount: 0, opCount: 0, galCount: 0 }
    : collectHeroStreamMetrics(me, opName, Boolean(ui.threadGalleryEnabled && !hiddenHeroSet.has('gallery')));
  if (index?.done) {
    for (var post of index.posts.values()) {
      if (post.mine) metrics.myCount++;
      if (opName && post.author === opName) metrics.opCount++;
      metrics.galCount += post.images.length;
    }
  }
  var countLabel = function (count) { return index && !index.done ? (count ? count + '+' : '…') : count; };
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
    index?.done ? 'complete' : (index?.error ? 'error' : 'partial'),
    index?.jumpPending ? 'jumping' : '',
    index?.opPending ? 'loading-op' : '',
    index?.opJumpPending ? 'jumping-op' : '',
    index?.jumpNotice || '',
    index?.opNotice || '',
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

  if (!forceRebuild && bar.dataset.fpHeroSig === heroSig && bar.childElementCount > 0) return;
  bar.dataset.fpHeroSig = heroSig;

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
      var timeLblEl = timeBtnEl.querySelector('.fp-hero-row-label');
      if (timeLblEl) timeLblEl.textContent = nextExact ? 'Точное время: вкл' : 'Точное время';
      else timeBtnEl.textContent = nextExact ? 'Точное время: вкл' : 'Точное время';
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

  function heroRowIconSvg(iconId) {
    var bodies = {
      bookmark: '<path d="M6 4h12v16l-6-4-6 4Z"/>',
      jumpMy: '<path d="M9 14 4 9l5-5"/><path d="M4 9h9a7 7 0 0 1 0 14h-3"/>',
      opOnly: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
      gallery: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 20"/>',
      age: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      exactTime: '<path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 7v5l3 2"/><path d="M17 3v4h4"/>'
    };
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (bodies[iconId] || '') + '</svg>';
  }

  function fillHeroRowButton(btn, opts) {
    btn.textContent = '';
    var ico = document.createElement('span');
    ico.className = 'fp-hero-row-ico';
    ico.innerHTML = heroRowIconSvg(opts.icon);
    var label = document.createElement('span');
    label.className = 'fp-hero-row-label';
    label.textContent = opts.label || '';
    btn.appendChild(ico);
    btn.appendChild(label);
    if (opts.value !== undefined && opts.value !== null && opts.value !== '') {
      var val = document.createElement('span');
      val.className = 'fp-hero-row-val';
      val.textContent = String(opts.value);
      btn.appendChild(val);
    }
  }

  var heroFactories = {
    bookmark: function () {
      if (!info || !ui.forumShortcutsEnabled) return null;
      var bmBtn = document.createElement('button');
      bmBtn.type = 'button';
      bmBtn.dataset.heroId = 'bookmark';
      bmBtn.className = 'fp-hero-chip fp-hero-btn' + (isBookmarked ? ' is-active' : '');
      fillHeroRowButton(bmBtn, { icon: 'bookmark', label: isBookmarked ? 'В закладках' : 'В закладки' });
      bmBtn.onclick = function (e) {
        e.stopPropagation();
        var exists = (threadsData.bookmarks || []).some(function (b) { return b && b.key === info.key; });
        if (exists) {
          threadsData.bookmarks = threadsData.bookmarks.filter(function (b) { return b && b.key !== info.key; });
        } else {
          threadsData.bookmarks = [Object.assign({}, info, { ts: Date.now() })].concat(threadsData.bookmarks || []);
        }
        persistThreadsData();
        syncDiscussionHeroBar(true);
      };
      return bmBtn;
    },
    jumpMy: function () {
      if (!ui.jumpToMyPostsEnabled) return null;
      var jumpBtn = document.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.dataset.heroId = 'jumpMy';
      jumpBtn.className = 'fp-hero-chip fp-hero-btn';
      jumpBtn.disabled = !me || !index || index.jumpPending === true || (index.done && !metrics.myCount);
      jumpBtn.title = me ? 'Перейти к следующему вашему сообщению или ответу вам' : 'Войдите на форум, чтобы искать свои сообщения и ответы';
      if (index?.jumpPending) fillHeroRowButton(jumpBtn, { icon: 'jumpMy', label: 'Ищем ответы…' });
      else if (index?.jumpNotice) fillHeroRowButton(jumpBtn, { icon: 'jumpMy', label: index.jumpNotice });
      else fillHeroRowButton(jumpBtn, { icon: 'jumpMy', label: 'Мои и ответы', value: countLabel(metrics.myCount) });
      jumpBtn.onclick = async function (e) {
        e.stopPropagation();
        index.jumpNotice = '';
        index.jumpPending = true;
        syncDiscussionHeroBar(false);
        try {
          var next = !index.done && nextRenderedThreadPost(index.myPosition || 0, function (item, comment) {
            return isPostItemMatchedByMe(item, comment, me);
          });
          if (!next) {
            await loadThreadPostIndex(index);
            if (!isThreadPostIndexCurrent(index)) return;
            next = nextIndexedThreadPost(index, 'myPosition', function (post) { return post.mine; });
          }
          if (!next) {
            index.jumpNotice = index.done ? 'Ответов пока нет' : 'Мои ответы · Повторить';
            return;
          }
          index.myPosition = next.postNumber;
          if (opOnlyThreadKey === index.id && next.author !== detectOpUsername(index.id)) {
            opOnlyThreadKey = '';
            applyOpOnlyFilterClasses(document.querySelector('.PostStream'), false, '');
          }
          await jumpToIndexedThreadPost(index.id, next);
          if (isThreadPostIndexCurrent(index)) dock.setExpanded(false);
        } finally {
          index.jumpPending = false;
          if (isThreadPostIndexCurrent(index)) syncDiscussionHeroBar(false);
        }
      };
      return jumpBtn;
    },
    opOnly: function () {
      if (!ui.opOnlyFilterEnabled) return null;
      var opBtn = document.createElement('button');
      opBtn.type = 'button';
      opBtn.dataset.heroId = 'opOnly';
      opBtn.className = 'fp-hero-chip fp-hero-btn' + (isOpFilterActive ? ' is-active' : '');
      opBtn.setAttribute('aria-pressed', String(isOpFilterActive));
      opBtn.disabled = index?.opPending === true || (!opName && (!index || index.done));
      opBtn.title = opName
        ? ('Показать только сообщения автора темы (@' + opName + ')')
        : 'Найти сообщения автора темы';
      if (index?.opPending) fillHeroRowButton(opBtn, { icon: 'opOnly', label: 'Ищем автора…' });
      else if (index?.opNotice) fillHeroRowButton(opBtn, { icon: 'opOnly', label: index.opNotice });
      else fillHeroRowButton(opBtn, { icon: 'opOnly', label: 'Только OP', value: countLabel(metrics.opCount) });
      if (!seenFeaturesSet.has('f-op-only')) {
        var opBang = document.createElement('span');
        opBang.className = 'fp-inline-new-bang';
        opBang.setAttribute('data-new-badge', 'f-op-only');
        opBang.textContent = '!';
        opBtn.appendChild(opBang);
      }
      opBtn.onclick = async function (e) {
        e.stopPropagation();
        if (typeof markFeatureSeenHook === 'function') {
          markFeatureSeenHook('f-op-only');
        }
        var nextActive = !(opOnlyThreadKey && opOnlyThreadKey === curThreadKey);
        if (!nextActive) {
          opOnlyThreadKey = '';
          applyOpOnlyFilterClasses(document.querySelector('.PostStream'), false, '');
          syncDiscussionHeroBar(false);
          dock.setExpanded(false);
          return;
        }
        if (!index) return;
        index.opNotice = '';
        index.opPending = true;
        syncDiscussionHeroBar(false);
        try {
          var author = detectOpUsername(index.id);
          var isAuthor = function (_item, _comment, username) { return username === author; };
          var firstPost = author && nextRenderedThreadPost(0, isAuthor);
          if (!firstPost) {
            await loadThreadPostIndex(index);
            author = detectOpUsername(index.id);
            firstPost = author && (nextRenderedThreadPost(0, isAuthor) || Array.from(index.posts.values()).find(function (post) {
              return post.author === author;
            }));
          }
          if (!isThreadPostIndexCurrent(index)) return;
          if (!firstPost) {
            index.opNotice = 'Только OP · Повторить';
            return;
          }
          opOnlyThreadKey = index.id;
          index.opPosition = 0;
          var stream = document.querySelector('.PostStream');
          applyOpOnlyFilterClasses(stream, true, author);
          if (!stream?.querySelector('.PostStream-item:not(.fp-op-only-hidden) .CommentPost')) {
            index.opPosition = firstPost.postNumber;
            await jumpToIndexedThreadPost(index.id, firstPost);
          }
          if (isThreadPostIndexCurrent(index)) dock.setExpanded(false);
        } finally {
          index.opPending = false;
          if (isThreadPostIndexCurrent(index)) syncDiscussionHeroBar(false);
        }
      };
      if (isOpFilterActive && index && (!index.done || metrics.opCount > 1)) {
        var nextOpBtn = document.createElement('button');
        nextOpBtn.type = 'button';
        nextOpBtn.dataset.heroId = 'nextOp';
        nextOpBtn.className = 'fp-hero-chip fp-hero-btn';
        nextOpBtn.disabled = Boolean(index.opJumpPending);
        fillHeroRowButton(nextOpBtn, { icon: 'jumpMy', label: index.opJumpPending ? 'Ищем пост OP…' : 'След. пост OP' });
        nextOpBtn.setAttribute('aria-label', 'Следующее сообщение автора темы');
        nextOpBtn.onclick = async function (event) {
          event.stopPropagation();
          index.opJumpPending = true;
          syncDiscussionHeroBar(false);
          try {
            var next = !index.done && nextRenderedThreadPost(index.opPosition || 0, function (_item, _comment, author) {
              return author === opName;
            });
            if (!next) {
              await loadThreadPostIndex(index);
              if (!isThreadPostIndexCurrent(index) || opOnlyThreadKey !== index.id) return;
              next = nextIndexedThreadPost(index, 'opPosition', function (post) { return post.author === opName; });
            }
            if (next) {
              index.opPosition = next.postNumber;
              await jumpToIndexedThreadPost(index.id, next);
              if (isThreadPostIndexCurrent(index)) dock.setExpanded(false);
            }
          } finally {
            index.opJumpPending = false;
            if (isThreadPostIndexCurrent(index)) syncDiscussionHeroBar(false);
          }
        };
        var opControls = document.createDocumentFragment();
        opControls.append(opBtn, nextOpBtn);
        return opControls;
      }
      return opBtn;
    },
    gallery: function () {
      if (!ui.threadGalleryEnabled) return null;
      var galBtn = document.createElement('button');
      galBtn.type = 'button';
      galBtn.dataset.heroId = 'gallery';
      galBtn.className = 'fp-hero-chip fp-hero-btn';
      galBtn.title = 'Открыть галерею всей темы';
      fillHeroRowButton(galBtn, { icon: 'gallery', label: 'Галерея', value: countLabel(metrics.galCount) });
      if (!seenFeaturesSet.has('f-thread-gallery')) {
        var galBang = document.createElement('span');
        galBang.className = 'fp-inline-new-bang';
        galBang.setAttribute('data-new-badge', 'f-thread-gallery');
        galBang.textContent = '!';
        galBtn.appendChild(galBang);
      }
      galBtn.onclick = function (e) {
        e.stopPropagation();
        if (typeof markFeatureSeenHook === 'function') {
          markFeatureSeenHook('f-thread-gallery');
        }
        var bang = e.currentTarget.querySelector('.fp-inline-new-bang');
        if (bang) bang.remove();
        if (typeof openThreadGalleryHook === 'function') {
          openThreadGalleryHook(index ? threadGalleryImages(index) : collectThreadGalleryImages(), index);
        }
      };
      return galBtn;
    },
    age: function () {
      if (!ui.localTimeAndAgeEnabled || (!heroAge && !tzLabel)) return null;
      var ageBtn = document.createElement('button');
      ageBtn.type = 'button';
      ageBtn.dataset.heroId = 'age';
      ageBtn.className = 'fp-hero-chip fp-hero-btn' + (exactActive ? ' is-active' : '');
      ageBtn.setAttribute('aria-pressed', String(exactActive));
      if (heroAge) fillHeroRowButton(ageBtn, { icon: 'age', label: 'Возраст темы', value: heroAge.label });
      else fillHeroRowButton(ageBtn, { icon: 'age', label: 'Часовой пояс', value: tzLabel });
      ageBtn.title = heroAge
        ? ('Тема создана: ' + heroAge.fullDate + ' (' + heroAge.tz + '). Нажмите, чтобы переключить время постов на локальное.')
        : ('Ваш локальный часовой пояс: ' + tzLabel + '. Нажмите, чтобы переключить время постов.');
      ageBtn.onclick = function (e) {
        e.stopPropagation();
        toggleExactPostTimeSetting('f-local-time-age');
      };
      return ageBtn;
    },
    exactTime: function () {
      var timeBtn = document.createElement('button');
      timeBtn.type = 'button';
      timeBtn.dataset.heroId = 'exactTime';
      timeBtn.className = 'fp-hero-chip fp-hero-btn' + (exactActive ? ' is-active' : '');
      timeBtn.setAttribute('aria-pressed', String(exactActive));
      timeBtn.title = 'Переключить точный формат времени постов в локальном поясе (ДД.ММ.ГГГГ ЧЧ:ММ)';
      fillHeroRowButton(timeBtn, { icon: 'exactTime', label: exactActive ? 'Точное время: вкл' : 'Точное время' });
      timeBtn.onclick = function (e) {
        e.stopPropagation();
        toggleExactPostTimeSetting('f-exact-time');
      };
      return timeBtn;
    }
  };

  var buttons = [];
  (layoutCfg.heroButtonsOrder || []).forEach(function (heroId) {
    if (hiddenHeroSet.has(heroId)) return;
    var factory = heroFactories[heroId];
    if (typeof factory !== 'function') return;
    var el = factory();
    if (el) buttons.push(...(el.nodeType === 11 ? el.children : [el]));
  });
  syncThreadActionButtons(bar, buttons, dock.setExpanded);
  dock.node.hidden = bar.childElementCount === 0;
}

syncHeroBarHook = syncDiscussionHeroBar;
