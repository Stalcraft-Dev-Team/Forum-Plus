// @ts-nocheck
// PNG-карточка: текст, упоминания и изображения поста (`collectPngNodeText`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// В основном тексте и цитатах обычные emoji остаются текстом. Для 7TV берём
// только уже вставленные расширением смайлы, без поиска кодов по тексту поста.
function collectPngEmoji(img, runs, style) {
  var src = (img.getAttribute && (img.getAttribute('src') || img.getAttribute('data-src'))) || img.currentSrc || '';
  if (!core.isLikelyEmojiOrIconImage(src, img.className)) return '';
  var label = String(img.getAttribute('alt') || '').trim();
  if (img.classList && img.classList.contains('fp-7tv-emote')) {
    var original = sevenTvOriginals.get(img.closest('.fp-7tv-text'));
    label = ':' + (label.replace(/\s+/g, ' ') || '7TV') + ':';
    if (!isForumPlusActive() || !settings.ui.sevenTvEnabled) {
      if (original) label = typeof original === 'string' ? original : original.textContent;
    } else if (original && /^https:\/\/cdn\.7tv\.app\/emote\/[a-zA-Z0-9]{24,26}\/1x\.webp$/.test(src)) {
      style = Object.assign({}, style, { emoteSrc: src });
    }
  }
  if (runs) pushPngStyledText(runs, label, style);
  return label;
}

function collectPngNodeText(node, skipEl) {
  if (!node || node === skipEl) return '';
  if (node.nodeType === 3) {
    return (node.nodeValue || '').replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ');
  }
  if (node.nodeType !== 1) return '';
  if (
    node.classList &&
    (node.classList.contains('fp-collapse-toggle') ||
      node.classList.contains('fp-collapse-fade') ||
      node.classList.contains('fp-media-pop-btn') ||
      node.classList.contains('fp-post-header-actions'))
  ) {
    return '';
  }
  var tag = node.tagName ? node.tagName.toUpperCase() : '';
  if (tag === 'SCRIPT' || tag === 'STYLE') return '';
  if (tag === 'BR') return '\n';
  if (tag === 'IMG') return collectPngEmoji(node);

  if (node.classList && node.classList.contains('PostMention')) {
    var mName = (node.textContent || '').replace(/^[\s↩↪@]+/, '').trim();
    return mName ? ('@' + mName) : '';
  }
  var inner = '';
  for (var i = 0; i < node.childNodes.length; i++) {
    inner += collectPngNodeText(node.childNodes[i], skipEl);
  }
  if (tag === 'LI') {
    var liTrim = inner.trim();
    return liTrim ? ('\n• ' + liTrim + '\n') : '';
  }
  if (tag === 'P' || tag === 'DIV' || tag === 'PRE' || tag === 'BLOCKQUOTE' || /^H[1-6]$/.test(tag)) {
    var trimmed = inner.trim();
    return trimmed ? ('\n\n' + trimmed + '\n\n') : '';
  }
  return inner;
}

function cleanPngCollectedText(raw) {
  return String(raw || '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function findLeadingQuoteMention(blockquoteEl) {
  if (!blockquoteEl || !blockquoteEl.querySelector) return null;
  var firstMention = blockquoteEl.querySelector('.PostMention');
  if (!firstMention) return null;

  var hasTextBefore = false;
  (function walk(node) {
    if (hasTextBefore || !node) return true;
    if (node === firstMention) return false;
    if (node.nodeType === 3) {
      if ((node.nodeValue || '').trim()) {
        hasTextBefore = true;
        return false;
      }
      return true;
    }
    if (node.nodeType !== 1) return true;
    for (var i = 0; i < node.childNodes.length; i++) {
      if (!walk(node.childNodes[i])) return false;
    }
    return true;
  })(blockquoteEl);

  return hasTextBefore ? null : firstMention;
}

function resolvePngImageUrl(rawUrl) {
  var s = String(rawUrl || '').trim();
  if (!s) return '';
  if (/^data:image\//i.test(s) || /^blob:/i.test(s)) {
    return s;
  }
  if (/^\/\//.test(s)) {
    s = (window.location && window.location.protocol ? window.location.protocol : 'https:') + s;
  } else if (/^\//.test(s)) {
    try {
      s = new URL(s, (window.location && window.location.href) || 'https://forum.exbo.net/').href;
    } catch (_err) {
      // fallback below
    }
  }
  return typeof core.sanitizeGalleryImageUrl === 'function' ? core.sanitizeGalleryImageUrl(s) : s;
}

function parseFirstSrcsetUrl(srcset) {
  var s = String(srcset || '').trim();
  if (!s) return '';
  var first = s.split(',')[0] || '';
  return String(first.trim().split(/\s+/)[0] || '').trim();
}

function isTinyPlaceholderDataUrl(url) {
  return /^data:image\/gif;base64,R0lGODlhAQAB/i.test(String(url || '').trim());
}

function extractMediaFilename(url) {
  try {
    var u = new URL(url, window.location.href);
    var seg = decodeURIComponent((u.pathname || '').split('/').filter(Boolean).pop() || '');
    return seg.slice(0, 80);
  } catch (_err) {
    return '';
  }
}

function formatMediaDuration(sec) {
  var total = Math.floor(Number(sec) || 0);
  if (!isFinite(total) || total <= 0) return '';
  var mins = Math.floor(total / 60);
  var secs = total % 60;
  return mins + ':' + (secs < 10 ? '0' : '') + secs;
}

function extractYouTubeId(url) {
  var s = String(url || '').trim();
  if (!s) return '';
  var m = s.match(/(?:youtube(?:-nocookie)?\.com\/(?:embed|shorts|v)\/|youtu\.be\/|[?&]v=)([A-Za-z0-9_-]{11})/i);
  return m ? m[1] : '';
}

function tryCaptureVideoFrameDataUrl(video) {
  if (!video || Number(video.readyState) < 2) return '';
  var vw = Number(video.videoWidth) || 0;
  var vh = Number(video.videoHeight) || 0;
  if (vw <= 0 || vh <= 0) return '';
  try {
    var scale = Math.min(1, 960 / vw, 640 / vh);
    var cw = Math.max(2, Math.round(vw * scale));
    var ch = Math.max(2, Math.round(vh * scale));
    var c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    var ctx = c.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(video, 0, 0, cw, ch);
    return c.toDataURL('image/jpeg', 0.9);
  } catch (_err) {
    return '';
  }
}

function trySnapshotDomImage(domImg) {
  if (!domImg || !domImg.complete) return '';
  var nw = Number(domImg.naturalWidth) || Number(domImg.width) || 0;
  var nh = Number(domImg.naturalHeight) || Number(domImg.height) || 0;
  if (nw <= 0 || nh <= 0) return '';
  try {
    var scale = Math.min(1, 1400 / nw, 1400 / nh);
    var cw = Math.max(1, Math.round(nw * scale));
    var ch = Math.max(1, Math.round(nh * scale));
    var c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    var ctx = c.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(domImg, 0, 0, cw, ch);
    return c.toDataURL('image/png');
  } catch (_err) {
    return '';
  }
}

function extractPngImageFromElement(img) {
  if (!img || (img.closest && img.closest('.Reactions, .Post-header, .fp-post-header-actions, .fp-collapse-toggle, .fp-collapse-fade, .fp-author-badge, .fp-user-note-btn'))) {
    return null;
  }
  var attrSrc = img.getAttribute ? (img.getAttribute('src') || '') : '';
  var lazySrc = img.getAttribute
    ? (img.getAttribute('data-src') ||
        img.getAttribute('data-original') ||
        img.getAttribute('data-lazy-src') ||
        img.getAttribute('data-full-src') ||
        img.getAttribute('data-url') ||
        '')
    : '';
  var pictureEl = img.closest ? img.closest('picture') : null;
  var pictureSource = pictureEl && pictureEl.querySelector ? pictureEl.querySelector('source[srcset]') : null;
  var srcsetUrl = parseFirstSrcsetUrl(
    (img.getAttribute && (img.getAttribute('data-srcset') || img.getAttribute('srcset'))) ||
      (pictureSource && pictureSource.getAttribute('srcset')) ||
      ''
  );

  var rawSrc = '';
  if (lazySrc && (!attrSrc || isTinyPlaceholderDataUrl(attrSrc) || !img.complete || (Number(img.naturalWidth) || 0) <= 2)) {
    rawSrc = lazySrc;
  } else {
    rawSrc = img.currentSrc || attrSrc || lazySrc || srcsetUrl || img.src || '';
  }
  if ((!rawSrc || isTinyPlaceholderDataUrl(rawSrc)) && srcsetUrl) {
    rawSrc = srcsetUrl;
  }
  if (!rawSrc && img.closest) {
    var parentA = img.closest('a[href]');
    var hrefCand = parentA ? (parentA.getAttribute('href') || '') : '';
    if (/\.(?:png|jpe?g|gif|webp|avif|bmp)(?:[?#].*)?$/i.test(hrefCand)) {
      rawSrc = hrefCand;
    }
  }

  var safeSrc = resolvePngImageUrl(rawSrc);
  if (!safeSrc || isTinyPlaceholderDataUrl(safeSrc)) return null;
  if (typeof core.isLikelyEmojiOrIconImage === 'function' && core.isLikelyEmojiOrIconImage(safeSrc, img.className)) {
    return null;
  }
  var nw = Number(img.naturalWidth) || 0;
  var nh = Number(img.naturalHeight) || 0;
  if (!lazySrc && nw > 0 && nw <= 28 && nh > 0 && nh <= 28) {
    return null;
  }
  var rw = Number(img.width) || 0;
  var rh = Number(img.height) || 0;
  if (!lazySrc && !nw && rw > 0 && rw <= 24 && rh > 0 && rh <= 24) {
    return null;
  }
  var alt = String((img.getAttribute && img.getAttribute('alt')) || '').trim().slice(0, 120);
  return {
    type: 'image',
    src: safeSrc,
    domImg: isTinyPlaceholderDataUrl(img.currentSrc) ? null : img,
    alt: alt,
    widthHint: nw || rw || 0,
    heightHint: nh || rh || 0
  };
}
