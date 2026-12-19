// @ts-nocheck
// Карточки закреплённых тем над лентой (`syncPinnedDiscussionCarousel`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var pinnedDiscussionCarousel = null;

function getPinnedDiscussionDetails(meta, item, resources, live) {
  var discussion = resources.find(function (resource) {
    return resource.type === 'discussions' && String(resource.id) === meta.key;
  });
  var attrs = discussion?.attributes || {};
  var firstPostId = discussion?.relationships?.firstPost?.data?.id;
  var firstPost = firstPostId && resources.find(function (resource) {
    return resource.type === 'posts' && String(resource.id) === String(firstPostId);
  });
  var postAttrs = firstPost?.attributes || {};
  var snippet = item.querySelector('.DiscussionListItem-snippet');
  var description = live?.description || attrs.description || snippet?.textContent || postAttrs.contentPlain || '';
  var cover = live?.cover || attrs.coverUrl || attrs.thumbnailUrl ||
    item.querySelector('.DiscussionListItem-cover img, .DiscussionListItem-thumbnail img, .DiscussionListItem-snippet img')?.getAttribute('src');
  if ((!description || !cover) && typeof postAttrs.contentHtml === 'string') {
    var template = document.createElement('template');
    template.innerHTML = postAttrs.contentHtml;
    description = description || template.content.textContent;
    cover = cover || template.content.querySelector('img[src]')?.getAttribute('src');
  }
  var coverUrl = '';
  if (typeof cover === 'string' && cover) {
    try {
      var url = new URL(cover, location.href);
      if (url.protocol === 'https:' && (url.origin === location.origin || url.hostname === 'forum-cdn.exbo.net')) {
        coverUrl = url.href;
      }
    } catch (_error) {}
  }
  return {
    title: meta.title,
    url: meta.url,
    description: String(description).replace(/\s+/g, ' ').trim().slice(0, 180),
    cover: coverUrl
  };
}

function createPinnedDiscussionCarousel(feed) {
  var root = document.createElement('section');
  root.className = 'fp-pinned-carousel';
  root.setAttribute('data-fpp-plugin-node', 'pinned-discussions');
  root.setAttribute('aria-labelledby', 'fp-pinned-carousel-title');

  var heading = document.createElement('h2');
  heading.className = 'fp-pinned-carousel-title';
  heading.id = 'fp-pinned-carousel-title';
  heading.textContent = 'Закреплённые темы';
  var track = document.createElement('ul');
  track.className = 'fp-pinned-carousel-track';
  track.tabIndex = 0;
  track.setAttribute('aria-labelledby', heading.id);
  var listeners = new AbortController();
  function closeSnoozeMenu() {
    track.querySelector('.fp-pinned-snooze-menu:popover-open')?.hidePopover();
  }
  if (typeof root.showPopover === 'function') {
    window.addEventListener('scroll', closeSnoozeMenu, { capture: true, passive: true, signal: listeners.signal });
    window.addEventListener('resize', closeSnoozeMenu, { signal: listeners.signal });
  }
  root.append(heading, track);
  feed.before(root);

  return { root: root, feed: feed, track: track, listeners: listeners, signature: '', links: new Map(), metadataQuery: '', metadata: {} };
}

function addPinnedSnoozeMenu(row, card, track) {
  var toggle = document.createElement('button');
  if (!('popoverTargetElement' in toggle)) return;
  toggle.type = 'button';
  toggle.className = 'fp-pinned-snooze-toggle';
  toggle.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="5" r="2.2" fill="currentColor"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><circle cx="12" cy="19" r="2.2" fill="currentColor"/></svg>';
  toggle.title = 'Действия темы';
  toggle.setAttribute('aria-label', 'Действия темы «' + card.title + '»');

  var menu = document.createElement('div');
  menu.className = 'fp-pinned-snooze-menu';
  menu.setAttribute('popover', 'auto');
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', 'Временное скрытие темы');
  toggle.popoverTargetElement = menu;
  menu.addEventListener('toggle', function (event) {
    if (event.newState !== 'open') return;
    var anchor = toggle.getBoundingClientRect();
    var width = document.documentElement.clientWidth;
    var height = document.documentElement.clientHeight;
    var left = Math.max(8, Math.min(anchor.right - menu.offsetWidth, width - menu.offsetWidth - 8));
    var below = anchor.bottom + 4;
    var top = below + menu.offsetHeight <= height - 8 ? below : Math.max(8, anchor.top - menu.offsetHeight - 4);
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
  });
  threadSnoozeOptions.forEach(function (option) {
    var action = document.createElement('button');
    action.type = 'button';
    action.textContent = option[1];
    action.addEventListener('click', function () {
      menu.hidePopover();
      track.focus({ preventScroll: true });
      snoozeDiscussion(card.snoozeKey, option[0]);
    });
    menu.appendChild(action);
  });
  row.append(toggle, menu);
}

function syncPinnedDiscussionCarousel(feed, entries) {
  if (pinnedDiscussionCarousel && (!entries.size || pinnedDiscussionCarousel.feed !== feed ||
      !pinnedDiscussionCarousel.root.isConnected)) {
    pinnedDiscussionCarousel.listeners.abort();
    pinnedDiscussionCarousel.root.remove();
    pinnedDiscussionCarousel = null;
  }
  if (!feed || !entries.size) return;
  if (!pinnedDiscussionCarousel) pinnedDiscussionCarousel = createPinnedDiscussionCarousel(feed);

  var carousel = pinnedDiscussionCarousel;
  carousel.links = entries;
  var ids = Array.from(entries.values(), function (entry) { return entry.meta.key; });
  var metadataQuery = location.href + '|' + ids.join(',');
  if (metadataQuery !== carousel.metadataQuery) {
    carousel.metadataQuery = metadataQuery;
    requestForumRead('pinned-discussion-details', { ids: ids }).then(function (result) {
      if (!result.ok || !result.rows || pinnedDiscussionCarousel !== carousel || carousel.metadataQuery !== metadataQuery) return;
      carousel.metadata = result.rows;
      syncPinnedDiscussionCarousel(feed, carousel.links);
    });
  }
  var doc = readFlarumInitialPayload()?.apiDocument;
  var resources = (Array.isArray(doc?.data) ? doc.data : doc?.data ? [doc.data] : []).concat(doc?.included || []);
  var cards = Array.from(entries, function (pair) {
    var entry = pair[1];
    var card = getPinnedDiscussionDetails(entry.meta, entry.item, resources, carousel.metadata[entry.meta.key]);
    card.snoozeKey = entry.snoozeKey;
    return card;
  });
  var signature = JSON.stringify(cards);
  if (signature === carousel.signature) return;

  var fragment = document.createDocumentFragment();
  cards.forEach(function (card) {
    var row = document.createElement('li');
    row.className = 'fp-pinned-carousel-card';
    var link = document.createElement('a');
    link.className = 'fp-pinned-carousel-link';
    link.href = card.url;
    link.title = card.title;
    link.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      var original = carousel.links.get(card.url)?.link;
      if (!original?.isConnected) return;
      event.preventDefault();
      original.click();
    });
    if (card.cover) {
      var cover = document.createElement('img');
      cover.className = 'fp-pinned-carousel-cover';
      cover.alt = '';
      cover.loading = 'lazy';
      cover.addEventListener('error', function () { cover.remove(); }, { once: true });
      cover.src = card.cover;
      link.append(cover);
    }
    var text = document.createElement('span');
    text.className = 'fp-pinned-carousel-text';
    var name = document.createElement('strong');
    name.className = 'fp-pinned-carousel-name';
    var titleText = document.createElement('span');
    titleText.textContent = card.title;
    name.append(titleText);
    animatePinnedCarouselTitle(link, name, titleText);
    text.append(name);
    if (card.description) {
      var description = document.createElement('span');
      description.className = 'fp-pinned-carousel-description';
      description.textContent = card.description;
      text.append(description);
    }
    link.append(text);
    row.append(link);
    if (card.snoozeKey) addPinnedSnoozeMenu(row, card, carousel.track);
    fragment.append(row);
  });
  carousel.track.replaceChildren(fragment);
  carousel.signature = signature;
  document.dispatchEvent(new CustomEvent('fpp-pinned-cards-change'));
}

function animatePinnedCarouselTitle(link, viewport, title) {
  var movement = null;
  var pointerInside = false;
  var allowHover = window.matchMedia('(hover: hover) and (pointer: fine)');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function sync() {
    if (!(pointerInside || link.matches(':focus-visible')) || reduceMotion.matches ||
        document.documentElement.classList.contains('fp-stalzone-redesign')) {
      movement?.cancel();
      movement = null;
      viewport.removeAttribute('data-title-moving');
      return;
    }
    if (movement || typeof title.animate !== 'function') return;
    var distance = title.scrollWidth - viewport.clientWidth;
    if (distance < 2) return;
    viewport.setAttribute('data-title-moving', '');
    movement = title.animate([{ transform: 'none' }, { transform: 'translateX(-' + distance + 'px)' }], {
      duration: Math.max(900, distance * 19), delay: 350, easing: 'linear', fill: 'both'
    });
  }

  link.addEventListener('pointerenter', function (event) {
    pointerInside = allowHover.matches && event.pointerType !== 'touch';
    sync();
  });
  link.addEventListener('pointerleave', function () { pointerInside = false; sync(); });
  link.addEventListener('focus', sync);
  link.addEventListener('blur', sync);
}
