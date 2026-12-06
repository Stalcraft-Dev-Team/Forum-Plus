// @ts-nocheck
// PNG-карточка: видео, аудио, iframe, цитаты и блоки поста (`extractPostBlocksForPng`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function extractPngVideoFromElement(video) {
  if (!video || (video.closest && video.closest('.Reactions, .Post-header, .fp-post-header-actions'))) {
    return null;
  }
  var sourceEl = video.querySelector ? video.querySelector('source[src]') : null;
  var rawVideoSrc =
    video.currentSrc ||
    (video.getAttribute && (video.getAttribute('src') || video.getAttribute('data-src'))) ||
    (sourceEl && sourceEl.getAttribute('src')) ||
    '';
  var videoUrl = resolvePngImageUrl(rawVideoSrc) || rawVideoSrc;
  var posterAttr = video.getAttribute ? (video.getAttribute('poster') || video.getAttribute('data-poster') || '') : '';
  var posterUrl = resolvePngImageUrl(posterAttr);
  var frameDataUrl = tryCaptureVideoFrameDataUrl(video);
  var dur = formatMediaDuration(video.duration);
  var fname = extractMediaFilename(videoUrl);
  var host = videoUrl ? extractUrlHostLabel(videoUrl) : 'видео';
  var subParts = [];
  if (dur) subParts.push(dur);
  if (video.videoWidth && video.videoHeight) subParts.push(video.videoWidth + '×' + video.videoHeight);
  if (host) subParts.push(host);
  return {
    type: 'media',
    mediaKind: 'video',
    src: frameDataUrl || posterUrl || '',
    mediaUrl: videoUrl,
    title: fname || 'Видеофайл',
    subtitle: subParts.join(' · ') || 'Вложенное видео',
    badge: '▶ ВИДЕО',
    widthHint: Number(video.videoWidth) || Number(video.clientWidth) || 480,
    heightHint: Number(video.videoHeight) || Number(video.clientHeight) || 270
  };
}

function extractPngAudioFromElement(audio) {
  if (!audio || (audio.closest && audio.closest('.Reactions, .Post-header, .fp-post-header-actions'))) {
    return null;
  }
  var sourceEl = audio.querySelector ? audio.querySelector('source[src]') : null;
  var rawAudioSrc =
    audio.currentSrc ||
    (audio.getAttribute && (audio.getAttribute('src') || audio.getAttribute('data-src'))) ||
    (sourceEl && sourceEl.getAttribute('src')) ||
    '';
  var dur = formatMediaDuration(audio.duration);
  var fname = extractMediaFilename(rawAudioSrc);
  var host = rawAudioSrc ? extractUrlHostLabel(rawAudioSrc) : 'аудио';
  return {
    type: 'media',
    mediaKind: 'audio',
    src: '',
    mediaUrl: rawAudioSrc,
    title: fname || 'Аудиозапись',
    subtitle: (dur ? dur + ' · ' : '') + host,
    badge: '🎵 АУДИО'
  };
}

function extractPngIframeFromElement(iframe) {
  if (!iframe || (iframe.closest && iframe.closest('.Reactions, .Post-header, .fp-post-header-actions'))) {
    return null;
  }
  var rawSrc =
    (iframe.getAttribute && (iframe.getAttribute('src') || iframe.getAttribute('data-src'))) ||
    iframe.src ||
    '';
  if (!rawSrc || /^about:blank/i.test(rawSrc)) return null;
  var rw = Number(iframe.clientWidth || iframe.getAttribute('width')) || 0;
  var rh = Number(iframe.clientHeight || iframe.getAttribute('height')) || 0;
  if ((rw > 0 && rw <= 16) || (rh > 0 && rh <= 16)) return null;

  var ytId = extractYouTubeId(rawSrc);
  var host = extractUrlHostLabel(rawSrc);
  var titleAttr = String((iframe.getAttribute && iframe.getAttribute('title')) || '').trim().slice(0, 90);
  return {
    type: 'media',
    mediaKind: ytId ? 'youtube' : 'embed',
    src: ytId ? ('https://i.ytimg.com/vi/' + ytId + '/hqdefault.jpg') : '',
    mediaUrl: rawSrc,
    title: titleAttr || (ytId ? 'Видео YouTube' : ('Медиа · ' + host)),
    subtitle: host,
    badge: ytId ? '▶ YouTube' : '🎬 МЕДИА',
    widthHint: 480,
    heightHint: 270
  };
}

function collectQuoteImagesForPng(blockquoteEl, limit) {
  if (!blockquoteEl || !blockquoteEl.querySelectorAll) return [];
  var out = [];
  var seen = new Set();
  var imgs = blockquoteEl.querySelectorAll('img');
  for (var i = 0; i < imgs.length && out.length < (limit || 2); i++) {
    var imgBlock = extractPngImageFromElement(imgs[i]);
    if (!imgBlock || seen.has(imgBlock.src)) continue;
    seen.add(imgBlock.src);
    out.push(imgBlock);
  }
  return out;
}

function extractPostBlocksForPng(postBody) {
  if (!postBody) return [{ type: 'text', text: '', runs: [] }];
  var blocks = [];
  var textBuf = '';
  var runsBuf = [];
  var baseBodyHex = typeof getPngElementComputedColor === 'function' ? getPngElementComputedColor(postBody) : '';
  var totalImages = 0;
  var extraHiddenImages = 0;
  var MAX_PNG_IMAGES = 64;
  var seenMediaUrls = new Set();

  var flushText = function () {
    var cleanedRuns = typeof cleanPngStyledRuns === 'function' ? cleanPngStyledRuns(runsBuf) : [];
    runsBuf = [];
    var cleaned = cleanPngCollectedText(textBuf);
    textBuf = '';
    if (cleaned || cleanedRuns.length) {
      blocks.push({
        type: 'text',
        text: cleaned || cleanedRuns.map(function (r) { return r.text; }).join(''),
        runs: cleanedRuns
      });
    }
  };

  var pushImageBlock = function (imgBlock) {
    if (!imgBlock) return;
    var dedupeKey = (imgBlock.type || 'img') + ':' + (imgBlock.src || imgBlock.mediaUrl || imgBlock.title || '');
    if (dedupeKey && seenMediaUrls.has(dedupeKey)) return;
    if (dedupeKey) seenMediaUrls.add(dedupeKey);
    if (totalImages < MAX_PNG_IMAGES) {
      flushText();
      totalImages++;
      blocks.push(imgBlock);
    } else {
      extraHiddenImages++;
    }
  };

  var walkNodes = function (container, curStyle) {
    var activeStyle = curStyle || { color: '', bold: false, italic: false, parentComputed: baseBodyHex };
    for (var i = 0; i < container.childNodes.length; i++) {
      var child = container.childNodes[i];
      if (child.nodeType === 3) {
        var normTxt = (child.nodeValue || '').replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ');
        textBuf += normTxt;
        if (typeof pushPngStyledText === 'function') pushPngStyledText(runsBuf, normTxt, activeStyle);
        continue;
      }
      if (child.nodeType !== 1) continue;
      if (
        child.classList &&
        (child.classList.contains('fp-collapse-toggle') ||
          child.classList.contains('fp-collapse-fade') ||
          child.classList.contains('fp-media-pop-btn') ||
          child.classList.contains('fp-post-header-actions'))
      ) {
        continue;
      }
      var tag = child.tagName ? child.tagName.toUpperCase() : '';
      if (tag === 'SCRIPT' || tag === 'STYLE') continue;
      if (tag === 'BR') {
        textBuf += '\n';
        if (typeof pushPngStyledText === 'function') pushPngStyledText(runsBuf, '\n', null);
        continue;
      }
      var childStyle = typeof resolvePngInlineStyle === 'function'
        ? resolvePngInlineStyle(child, activeStyle, baseBodyHex)
        : activeStyle;
      if (tag === 'IMG') {
        var imgEntry = extractPngImageFromElement(child);
        if (imgEntry) {
          pushImageBlock(imgEntry);
        } else {
          var eSrc = (child.getAttribute && (child.getAttribute('src') || child.getAttribute('data-src'))) || child.currentSrc || '';
          if (typeof core.isLikelyEmojiOrIconImage === 'function' && core.isLikelyEmojiOrIconImage(eSrc, child.className)) {
            var emAlt = String((child.getAttribute && child.getAttribute('alt')) || '').trim();
            textBuf += emAlt;
            if (typeof pushPngStyledText === 'function') pushPngStyledText(runsBuf, emAlt, childStyle);
          }
        }
        continue;
      }
      if (tag === 'VIDEO') {
        pushImageBlock(extractPngVideoFromElement(child));
        continue;
      }
      if (tag === 'AUDIO') {
        pushImageBlock(extractPngAudioFromElement(child));
        continue;
      }
      if (tag === 'IFRAME') {
        pushImageBlock(extractPngIframeFromElement(child));
        continue;
      }
      if (
        child.classList &&
        (child.classList.contains('fof-download') ||
          child.classList.contains('fof-upload-file') ||
          child.classList.contains('FoFUpload--Upl-File') ||
          child.classList.contains('Button--fof-upload')) &&
        (!child.querySelector || !child.querySelector('img, video, audio, iframe'))
      ) {
        var fName = cleanPngCollectedText(child.textContent || '');
        if (fName) {
          pushImageBlock({
            type: 'media',
            mediaKind: 'file',
            src: '',
            mediaUrl: (child.getAttribute && child.getAttribute('href')) || '',
            title: fName.slice(0, 80),
            subtitle: 'Вложенный файл',
            badge: '📎 ФАЙЛ'
          });
          continue;
        }
      }
      if (tag === 'BLOCKQUOTE') {
        flushText();
        var mentionEl = findLeadingQuoteMention(child);
        var quoteAuthor = mentionEl
          ? (mentionEl.textContent || '').replace(/^[\s↩↪@]+/, '').trim()
          : '';
        var quoteText = cleanPngCollectedText(collectPngNodeText(child, mentionEl));
        var quoteBaseHex = (typeof getPngElementComputedColor === 'function' ? getPngElementComputedColor(child) : '') || baseBodyHex;
        var quoteRuns = typeof collectPngStyledRuns === 'function' ? collectPngStyledRuns(child, mentionEl, quoteBaseHex) : [];
        var quoteImgs = collectQuoteImagesForPng(child, Math.max(0, Math.min(4, MAX_PNG_IMAGES - totalImages)));
        totalImages += quoteImgs.length;
        if (quoteAuthor || quoteText || quoteRuns.length || quoteImgs.length) {
          blocks.push({
            type: 'quote',
            author: quoteAuthor,
            text: quoteText,
            runs: quoteRuns,
            images: quoteImgs
          });
        }
        continue;
      }
      if (child.classList && child.classList.contains('PostMention')) {
        var replyName = (child.textContent || '').replace(/^[\s↩↪@]+/, '').trim();
        if (replyName) {
          if (/(?:^|\n)\s*$/.test(textBuf)) {
            flushText();
            var prevBlk = blocks.length ? blocks[blocks.length - 1] : null;
            if (prevBlk && prevBlk.type === 'reply') {
              if (prevBlk.authors.indexOf(replyName) === -1) {
                prevBlk.authors.push(replyName);
              }
            } else {
              blocks.push({ type: 'reply', authors: [replyName] });
            }
          } else {
            textBuf += '@' + replyName;
            if (typeof pushPngStyledText === 'function') pushPngStyledText(runsBuf, '@' + replyName, childStyle);
          }
        }
        continue;
      }

      var isBlockTag = tag === 'P' || tag === 'DIV' || tag === 'PRE' || tag === 'FIGURE' || tag === 'LI' || /^H[1-6]$/.test(tag);
      if (tag === 'LI') {
        textBuf += '\n• ';
        if (typeof pushPngStyledText === 'function') pushPngStyledText(runsBuf, '\n• ', childStyle);
      } else if (isBlockTag) {
        textBuf += '\n\n';
        if (typeof pushPngStyledText === 'function') pushPngStyledText(runsBuf, '\n\n', null);
      }
      if (child.childNodes && child.childNodes.length) {
        walkNodes(child, childStyle);
      }
      if (isBlockTag) {
        textBuf += '\n\n';
        if (typeof pushPngStyledText === 'function') pushPngStyledText(runsBuf, '\n\n', null);
      }
    }
  };

  walkNodes(postBody, { color: '', bold: false, italic: false, parentComputed: baseBodyHex });
  flushText();

  if (extraHiddenImages > 0) {
    blocks.push({ type: 'text', text: '+ ещё ' + extraHiddenImages + ' медиафайл(ов)' });
  }

  if (!blocks.length) {
    var fallback = cleanPngCollectedText(postBody.innerText || postBody.textContent || '');
    blocks.push({ type: 'text', text: fallback });
  }
  return blocks;
}
