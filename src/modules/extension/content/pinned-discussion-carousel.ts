// @ts-nocheck
// Карточки закреплённых тем над лентой (`syncPinnedDiscussionCarousel`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var pinnedDiscussionCarousel = null;

function getPinnedDiscussionDetails(meta, item, resources) {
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
  var description = attrs.description || snippet?.textContent || postAttrs.contentPlain || '';
  var cover = attrs.coverUrl || attrs.thumbnailUrl ||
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

  var header = document.createElement('div');
  header.className = 'fp-pinned-carousel-header';
  var heading = document.createElement('h2');
  heading.className = 'fp-pinned-carousel-title';
  heading.id = 'fp-pinned-carousel-title';
  heading.textContent = 'Закреплённые темы';
  var controls = document.createElement('div');
  controls.className = 'fp-pinned-carousel-controls';
  controls.hidden = true;
  var track = document.createElement('ul');
  track.className = 'fp-pinned-carousel-track';

  function makeArrow(label, icon, direction) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'Button Button--icon';
    button.setAttribute('aria-label', label);
    button.textContent = icon;
    button.addEventListener('click', function () {
      var card = track.firstElementChild;
      if (!card) return;
      var step = card.getBoundingClientRect().width + (parseFloat(getComputedStyle(track).columnGap) || 0);
      var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      track.scrollBy({ left: direction * step, behavior: reducedMotion ? 'instant' : 'smooth' });
    });
    return button;
  }

  var prev = makeArrow('Предыдущая закреплённая тема', '‹', -1);
  var next = makeArrow('Следующая закреплённая тема', '›', 1);
  controls.append(prev, next);
  header.append(heading, controls);
  root.append(header, track);
  feed.before(root);

  function syncControls() {
    var end = track.scrollWidth - track.clientWidth;
    controls.hidden = end <= 1;
    prev.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft >= end - 1;
  }
  var observer = new ResizeObserver(syncControls);
  observer.observe(track);
  track.addEventListener('scroll', syncControls, { passive: true });

  return { root: root, feed: feed, track: track, observer: observer, syncControls: syncControls, signature: '', links: new Map() };
}

function syncPinnedDiscussionCarousel(feed, entries) {
  if (pinnedDiscussionCarousel && (!entries.size || pinnedDiscussionCarousel.feed !== feed ||
      !pinnedDiscussionCarousel.root.isConnected)) {
    pinnedDiscussionCarousel.observer.disconnect();
    pinnedDiscussionCarousel.root.remove();
    pinnedDiscussionCarousel = null;
  }
  if (!feed || !entries.size) return;
  if (!pinnedDiscussionCarousel) pinnedDiscussionCarousel = createPinnedDiscussionCarousel(feed);

  var carousel = pinnedDiscussionCarousel;
  var doc = readFlarumInitialPayload()?.apiDocument;
  var resources = (Array.isArray(doc?.data) ? doc.data : doc?.data ? [doc.data] : []).concat(doc?.included || []);
  var cards = Array.from(entries, function (pair) {
    var entry = pair[1];
    return getPinnedDiscussionDetails(entry.meta, entry.item, resources);
  });
  carousel.links = entries;
  var signature = JSON.stringify(cards);
  if (signature === carousel.signature) return;

  var fragment = document.createDocumentFragment();
  cards.forEach(function (card) {
    var row = document.createElement('li');
    row.className = 'fp-pinned-carousel-card';
    var link = document.createElement('a');
    link.className = 'fp-pinned-carousel-link';
    link.href = card.url;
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
    name.textContent = card.title;
    text.append(name);
    if (card.description) {
      var description = document.createElement('span');
      description.className = 'fp-pinned-carousel-description';
      description.textContent = card.description;
      text.append(description);
    }
    link.append(text);
    row.append(link);
    fragment.append(row);
  });
  carousel.track.replaceChildren(fragment);
  carousel.signature = signature;
  carousel.syncControls();
}
