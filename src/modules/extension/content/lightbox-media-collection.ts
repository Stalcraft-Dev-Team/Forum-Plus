// @ts-nocheck
// Сбор картинок, видео и YouTube для просмотрщика (`collectThreadLightboxMedia`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function resolveLightboxMediaHref(el) {
  if (!el || !el.closest) return '';
  var a = el.closest('a[href]');
  if (!a) return '';
  var rawHref = String(a.getAttribute('href') || '').trim();
  if (!rawHref) return '';
  if (/^\//.test(rawHref)) {
    try {
      return new URL(rawHref, (window.location && window.location.href) || 'https://forum.exbo.net/').href;
    } catch (_err) {
      return '';
    }
  }
  return /^https?:\/\/[^\s"'<>]+$/i.test(rawHref) ? rawHref.slice(0, 2048) : '';
}

function buildLightboxPostMeta(el) {
  var postItem = el && el.closest ? el.closest('.PostStream-item') : null;
  if (!postItem) {
    return { postId: '', postNumber: 0, author: 'Предпросмотр' };
  }
  var postId = String(postItem.getAttribute('data-id') || '').trim();
  var numAttr = postItem.getAttribute('data-number');
  var postNumber = numAttr && /^\d+$/.test(numAttr) ? Number(numAttr) : 1;
  var uNode = postItem.querySelector('.CommentPost .Post-header .username');
  var author = uNode && uNode.textContent ? uNode.textContent.trim() : 'Аноним';
  return { postId: postId, postNumber: postNumber, author: author };
}

function resolveLightboxImageItem(img) {
  if (!img || !img.closest) return null;
  if (img.closest('.Reactions, .Post-header, .fp-post-header-actions, .fp-post-bookmark-btn, .fp-author-badge, .fp-user-note-btn, .fp-user-note-badge, .PostUser-badges')) {
    return null;
  }
  var thumbSrc = resolveGalleryImgCandidate(img);
  if (!thumbSrc) {
    var rawFallback = (img.getAttribute && (img.getAttribute('data-src') || img.getAttribute('src'))) || img.currentSrc || '';
    var resolvedFb = resolvePngImageUrl(rawFallback);
    if (resolvedFb && !isTinyPlaceholderDataUrl(resolvedFb) &&
        !(typeof core.isLikelyEmojiOrIconImage === 'function' && core.isLikelyEmojiOrIconImage(resolvedFb, img.className))) {
      thumbSrc = resolvedFb;
    }
  }
  if (!thumbSrc) return null;

  var linkHref = resolveLightboxMediaHref(img);
  var isDirectLinkImg = linkHref && typeof core.isDirectImageUrl === 'function' && core.isDirectImageUrl(linkHref);
  var fullAttr = resolvePngImageUrl(
    (img.getAttribute && (img.getAttribute('data-full-src') || img.getAttribute('data-original'))) || ''
  );
  var mainSrc = fullAttr || (isDirectLinkImg ? linkHref : '') || thumbSrc;
  var meta = buildLightboxPostMeta(img);
  return {
    kind: 'image',
    src: mainSrc,
    thumbSrc: thumbSrc,
    href: linkHref || (/^https?:\/\//i.test(mainSrc) ? mainSrc : ''),
    postId: meta.postId,
    postNumber: meta.postNumber,
    author: meta.author,
    alt: String((img.getAttribute && img.getAttribute('alt')) || '').trim().slice(0, 140),
    domEl: img
  };
}

function resolveLightboxVideoItem(video) {
  if (!video || !video.closest) return null;
  if (video.closest('.Reactions, .Post-header, .fp-post-header-actions')) return null;
  var sourceEl = video.querySelector ? video.querySelector('source[src]') : null;
  var rawSrc =
    video.currentSrc ||
    (video.getAttribute && (video.getAttribute('src') || video.getAttribute('data-src'))) ||
    (sourceEl && sourceEl.getAttribute('src')) ||
    '';
  var videoUrl = resolvePngImageUrl(rawSrc) || rawSrc;
  if (!videoUrl) return null;
  var posterAttr = video.getAttribute ? (video.getAttribute('poster') || video.getAttribute('data-poster') || '') : '';
  var posterUrl = resolvePngImageUrl(posterAttr);
  var meta = buildLightboxPostMeta(video);
  return {
    kind: 'video',
    src: videoUrl,
    thumbSrc: posterUrl || '',
    poster: posterUrl || '',
    loop: Boolean(video.loop),
    muted: Boolean(video.muted),
    href: /^https?:\/\//i.test(videoUrl) ? videoUrl : '',
    postId: meta.postId,
    postNumber: meta.postNumber,
    author: meta.author,
    alt: extractMediaFilename(videoUrl) || 'Видео',
    domEl: video
  };
}

function resolveLightboxIframeItem(iframe) {
  if (!iframe || !iframe.closest) return null;
  if (iframe.closest('.Reactions, .Post-header, .fp-post-header-actions')) return null;
  var rawSrc =
    (iframe.getAttribute && (iframe.getAttribute('src') || iframe.getAttribute('data-src'))) ||
    iframe.src ||
    '';
  if (!rawSrc || /^about:blank/i.test(rawSrc)) return null;
  var ytId = typeof core.extractYouTubeEmbedId === 'function' ? core.extractYouTubeEmbedId(rawSrc) : extractYouTubeId(rawSrc);
  var meta = buildLightboxPostMeta(iframe);
  return {
    kind: ytId ? 'youtube' : 'embed',
    src: ytId ? ('https://www.youtube-nocookie.com/embed/' + ytId + '?autoplay=1&rel=0') : rawSrc,
    thumbSrc: ytId ? ('https://i.ytimg.com/vi/' + ytId + '/hqdefault.jpg') : '',
    href: ytId ? ('https://www.youtube.com/watch?v=' + ytId) : rawSrc,
    postId: meta.postId,
    postNumber: meta.postNumber,
    author: meta.author,
    alt: String((iframe.getAttribute && iframe.getAttribute('title')) || (ytId ? 'Видео YouTube' : 'Встроенное медиа')).trim().slice(0, 120),
    domEl: iframe
  };
}

function collectThreadLightboxMedia() {
  var stream = document.querySelector('.PostStream');
  if (!stream) return [];
  var seen = new Set();
  var out = [];
  var items = stream.querySelectorAll('.PostStream-item');
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var dtype = item.getAttribute('data-type');
    if (dtype && dtype !== 'comment') continue;
    if (item.querySelector('.ReplyPlaceholder')) continue;
    var body = item.querySelector('.CommentPost .Post-body');
    if (!body) continue;

    var nodes = body.querySelectorAll('img, video, iframe');
    for (var j = 0; j < nodes.length; j++) {
      var el = nodes[j];
      var tag = el.tagName ? el.tagName.toUpperCase() : '';
      var entry = tag === 'IMG'
        ? resolveLightboxImageItem(el)
        : tag === 'VIDEO'
        ? resolveLightboxVideoItem(el)
        : tag === 'IFRAME'
        ? resolveLightboxIframeItem(el)
        : null;
      if (!entry || !entry.src) continue;
      var key = entry.kind + ':' + entry.src + ':' + entry.postNumber;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(entry);
    }
  }
  return out;
}

function collectComposerPreviewLightboxMedia() {
  var container = document.querySelector('#forumplus-composer-side .fp-composer-preview');
  if (!container) return [];
  var seen = new Set();
  var out = [];
  container.querySelectorAll('img').forEach(function (img) {
    var entry = resolveLightboxImageItem(img);
    if (!entry || !entry.src || seen.has(entry.src)) return;
    seen.add(entry.src);
    out.push(entry);
  });
  return out;
}

function onPostMediaPopClick(e) {
  e.preventDefault();
  e.stopPropagation();
  var host = e.currentTarget.parentElement;
  if (!host || typeof openMediaLightboxHook !== 'function') return;
  // Flarum can replace the player while keeping its parent and our button.
  var players = host.querySelectorAll(':scope > video, :scope > iframe');
  for (var i = 0; i < players.length; i++) {
    var el = players[i];
    var target = el.tagName === 'VIDEO' ? resolveLightboxVideoItem(el) : resolveLightboxIframeItem(el);
    if (!target) continue;
    var list = collectThreadLightboxMedia();
    var idx = list.findIndex(function (it) {
      return it.domEl === el || (it.src === target.src && it.postNumber === target.postNumber);
    });
    if (idx < 0) list.unshift(target);
    openMediaLightboxHook(list, Math.max(0, idx));
    return;
  }
}

function syncPostMediaPopButtons(postBody, enabled) {
  if (!postBody || !postBody.querySelectorAll) return;
  var targets = enabled ? postBody.querySelectorAll('video, iframe') : [];
  if (!targets.length && !postBody.classList.contains('fp-media-pop-wrap') &&
      !postBody.querySelector('.fp-media-pop-btn, .fp-media-pop-wrap')) return;
  var hosts = new Set();
  for (var i = 0; i < targets.length; i++) {
    var mediaEl = targets[i];
    if (!mediaEl || mediaEl.closest('.Reactions, .Post-header')) continue;
    var tag = mediaEl.tagName ? mediaEl.tagName.toUpperCase() : '';
    var entry = tag === 'VIDEO' ? resolveLightboxVideoItem(mediaEl) : resolveLightboxIframeItem(mediaEl);
    if (!entry) continue;
    var parent = mediaEl.parentElement;
    if (!parent || hosts.has(parent)) continue;
    hosts.add(parent);
    parent.classList.toggle('fp-media-pop-wrap', true);
    var existing = parent.querySelector(':scope > .fp-media-pop-btn');
    if (existing) continue;

    var popBtn = document.createElement('button');
    popBtn.type = 'button';
    popBtn.className = 'fp-media-pop-btn';
    popBtn.title = 'Открыть на весь экран (Forum+)';
    popBtn.setAttribute('aria-label', 'Открыть медиа на весь экран');
    popBtn.textContent = '⤢';
    popBtn.addEventListener('click', onPostMediaPopClick);
    parent.appendChild(popBtn);
  }
  postBody.querySelectorAll('.fp-media-pop-btn').forEach(function (btn) {
    if (!hosts.has(btn.parentElement)) btn.remove();
  });
  postBody.querySelectorAll('.fp-media-pop-wrap').forEach(function (wrap) {
    if (!hosts.has(wrap)) wrap.classList.remove('fp-media-pop-wrap');
  });
  if (!hosts.has(postBody)) postBody.classList.toggle('fp-media-pop-wrap', false);
}
