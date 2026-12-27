// @ts-nocheck
// Подсветка ключевых слов, огонёк горячей темы, данные ленты и тулбар ленты (`syncFeedToolbar`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function applyKeywordHighlights(postBody, regex, protectSevenTv) {
  if (!postBody) return;
  var existing = postBody.querySelectorAll('mark.fp-kw-hit');
  if (existing.length) {
    existing.forEach(function (markEl) {
      var txtNode = document.createTextNode(markEl.textContent || '');
      if (markEl.parentNode) {
        markEl.parentNode.replaceChild(txtNode, markEl);
      }
    });
    postBody.normalize();
  }
  if (!regex) return;

  var walker = document.createTreeWalker(postBody, NodeFilter.SHOW_TEXT, {
    acceptNode: function (node) {
      if (!node || !node.nodeValue || !node.nodeValue.trim()) {
        return NodeFilter.FILTER_REJECT;
      }
      var parent = node.parentElement;
      if (!parent || parent.closest('code, pre, script, style, textarea, input, mark.fp-kw-hit, .fp-topic-preview-above, .fp-hot-flame')) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });

  var textNodes = [];
  var cur;
  while ((cur = walker.nextNode())) {
    textNodes.push(cur);
  }

  for (var i = 0; i < textNodes.length; i++) {
    var tn = textNodes[i];
    var val = tn.nodeValue;
    regex.lastIndex = 0;
    if (!regex.test(val)) continue;
    regex.lastIndex = 0;

    var frag = document.createDocumentFragment();
    var protectedRanges = protectSevenTv ? sevenTvProtectedRanges(tn) : [];
    var rangeIdx = 0;
    var lastIdx = 0;
    var match;
    while ((match = regex.exec(val)) !== null) {
      if (!match[0]) break;
      while (rangeIdx < protectedRanges.length && protectedRanges[rangeIdx][1] <= match.index) rangeIdx++;
      if (rangeIdx < protectedRanges.length && protectedRanges[rangeIdx][0] < regex.lastIndex) continue;
      if (match.index > lastIdx) {
        frag.appendChild(document.createTextNode(val.slice(lastIdx, match.index)));
      }
      var mark = document.createElement('mark');
      mark.className = 'fp-kw-hit';
      mark.textContent = match[0];
      frag.appendChild(mark);
      lastIdx = match.index + match[0].length;
    }
    if (!lastIdx) continue;
    if (lastIdx < val.length) {
      frag.appendChild(document.createTextNode(val.slice(lastIdx)));
    }
    if (tn.parentNode) {
      tn.parentNode.replaceChild(frag, tn);
    }
  }
}

function buildSmallFlameSvg() {
  return '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8.76 1.15a.5.5 0 0 0-.77.2c-.6 1.24-.34 2.38.12 3.36.22.47.46.88.62 1.26.15.36.23.68.18 1.03-.08.53-.44.97-.97 1.1-.66.16-1.26-.25-1.56-.83a3.7 3.7 0 0 1-.27-1.66.5.5 0 0 0-.82-.42C3.78 6.45 2.75 8.17 2.75 10.1a5.25 5.25 0 0 0 10.5 0c0-2.66-1.45-4.8-2.96-6.58-.53-.62-1.06-1.18-1.53-2.37z"/></svg>';
}

function getFeedItemMeta(item) {
  if (!item) return null;
  var link = item.querySelector('.DiscussionListItem-title a[href*="/d/"], a.DiscussionListItem-main[href*="/d/"], a[href*="/d/"]');
  var href = link ? (link.getAttribute('href') || '') : '';
  var key = href && typeof core.extractThreadKeyFromPath === 'function'
    ? core.extractThreadKeyFromPath(href)
    : (item.getAttribute('data-id') || '');
  if (!key) {
    return null;
  }
  var titleNode = item.querySelector('.DiscussionListItem-title');
  var title = titleNode && titleNode.textContent ? titleNode.textContent.trim() : ('Тема #' + key);
  var tagNode = item.querySelector('.TagsLabel .TagLabel-name, .DiscussionListItem-info span');
  var tag = tagNode && tagNode.textContent ? tagNode.textContent.trim().slice(0, 48) : '';
  return {
    key: key,
    title: title.slice(0, 160),
    url: href || ('/d/' + key),
    tag: tag
  };
}

function readDiscussionModelFromStore(key) {
  try {
    if (!key || !window.app || !window.app.store || typeof window.app.store.getById !== 'function') {
      return null;
    }
    return window.app.store.getById('discussions', key) || null;
  } catch (_err) {
    return null;
  }
}

function readFeedReplyCount(counter, discussion) {
  // The store holds the real reply count. The visible counter is not a substitute:
  // for unread discussions Flarum shows the unread count there instead.
  var replies = Number(discussion?.replyCount?.());
  if (Number.isFinite(replies) && replies >= 0) return replies;
  if (counter) {
    // Without a store model, the screen-reader label carries the reply count for
    // read and unread discussions alike; the visible number is only a fallback.
    var label = counter.querySelector('.visually-hidden, .sr-only');
    var exactCount = (label?.textContent || '').match(/\d+(?:[\s.,]\d{3})*/);
    if (exactCount) return Number(exactCount[0].replace(/\D/g, ''));
    var visible = counter.querySelector('[aria-hidden="true"]');
    var text = (visible || counter).textContent.trim();
    if (/^\d+(?:[\s.,]\d{3})*$/.test(text)) return Number(text.replace(/\D/g, ''));
  }
  return 0;
}

function syncFeedToolbar(pinnedCount) {
  var toolbar = document.querySelector('.fp-feed-toolbar');
  var host = document.querySelector('.IndexPage-toolbar-view') ||
    document.querySelector('.IndexPage-toolbar') ||
    document.querySelector('.fp-sandbox-thread-bar > div:first-child');
  if (!isForumPlusActive() || !settings.ui.forumShortcutsEnabled || !host) {
    toolbar?.remove();
    return;
  }
  if (!toolbar || toolbar.parentElement !== host) {
    toolbar?.remove();
    toolbar = document.createElement(host.matches('ul, ol') ? 'li' : 'span');
    toolbar.className = 'fp-feed-toolbar';
    host.appendChild(toolbar);
  }

  var btn = toolbar.querySelector('.fp-feed-pinned-btn');
  if (pinnedCount > 0) {
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'Button fp-feed-pinned-btn';
      btn.addEventListener('click', function () {
        var nextUi = Object.assign({}, settings.ui, { hidePinnedEnabled: !settings.ui.hidePinnedEnabled });
        settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
        if (typeof markFeatureSeenHook === 'function') {
          markFeatureSeenHook('f-hide-pinned');
        }
        applyDiscussionFeedFilter();
        var panelEl = document.getElementById('exbo-qr-theme-panel');
        if (panelEl) {
          panelEl.querySelectorAll('[data-ui-toggle="hidePinnedEnabled"]').forEach(function (inp) {
            inp.checked = Boolean(settings.ui.hidePinnedEnabled);
          });
          panelEl.querySelectorAll('[data-fast-toggle="hidePinnedEnabled"]').forEach(function (fb) {
            fb.setAttribute('aria-pressed', String(Boolean(settings.ui.hidePinnedEnabled)));
          });
        }
        safeStorageSet({ [SETTINGS_KEY]: settings }, 'local');
      });
      toolbar.prepend(btn);
    }
    var active = Boolean(settings.ui.hidePinnedEnabled);
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
    btn.textContent = active ? ('Показать закр. (' + pinnedCount + ')') : ('Скрыть закр. (' + pinnedCount + ')');
  } else {
    btn?.remove();
  }

  var compactBtn = toolbar.querySelector('[data-feed-compact-btn]');
  if (!compactBtn) {
    compactBtn = document.createElement('button');
    compactBtn.type = 'button';
    compactBtn.className = 'Button fp-feed-toolbar-btn';
    compactBtn.setAttribute('data-feed-compact-btn', '1');
    compactBtn.title = 'Переключить компактный режим ленты тем';
    compactBtn.addEventListener('click', function () {
      var nextUi = Object.assign({}, settings.ui, { compactFeedEnabled: !settings.ui.compactFeedEnabled });
      settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
      if (typeof markFeatureSeenHook === 'function') {
        markFeatureSeenHook('f-compact-feed');
      }
      syncUiClassesAndVars();
      applyDiscussionFeedFilter();
      var panelEl = document.getElementById('exbo-qr-theme-panel');
      if (panelEl) {
        panelEl.querySelectorAll('[data-ui-toggle="compactFeedEnabled"]').forEach(function (inp) {
          inp.checked = Boolean(settings.ui.compactFeedEnabled);
        });
      }
      safeStorageSet({ [SETTINGS_KEY]: settings }, 'local');
    });
    toolbar.appendChild(compactBtn);
  }
  var compactActive = Boolean(isForumPlusActive() && settings.ui.compactFeedEnabled);
  compactBtn.classList.toggle('is-active', compactActive);
  compactBtn.setAttribute('aria-pressed', String(compactActive));
  compactBtn.textContent = compactActive ? 'Компакт: вкл' : 'Компакт';
}
