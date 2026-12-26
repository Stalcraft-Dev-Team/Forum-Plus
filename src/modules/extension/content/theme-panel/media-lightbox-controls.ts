// @ts-nocheck
// Просмотрщик медиа: кнопки, горячие клавиши и перехват кликов по медиа.
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function closeMlbOnThreadChange() {
  if (!mediaLightbox.hidden && mlbThreadKey !== core.extractThreadKeyFromPath(window.location.pathname)) {
    closeMediaLightbox();
  }
}

document.addEventListener('fpp-qr:route-change', closeMlbOnThreadChange);
if (mlbCloseBtn) mlbCloseBtn.addEventListener('click', closeMediaLightbox);
if (mlbPrevBtn) {
  mlbPrevBtn.addEventListener('click', function () {
    if (mlbItems.length <= 1) return;
    mlbIndex = (mlbIndex - 1 + mlbItems.length) % mlbItems.length;
    renderMlbItem();
  });
}
if (mlbNextBtn) {
  mlbNextBtn.addEventListener('click', function () {
    if (mlbItems.length <= 1) return;
    mlbIndex = (mlbIndex + 1) % mlbItems.length;
    renderMlbItem();
  });
}
if (mlbJumpBtn) {
  mlbJumpBtn.addEventListener('click', function () {
    closeMlbOnThreadChange();
    var cur = mlbItems[mlbIndex];
    if (!(Number(cur?.postNumber) > 0)) return;
    closeMediaLightbox();
    jumpToGalleryPost(cur);
  });
}
if (mlbDownloadBtn) {
  mlbDownloadBtn.addEventListener('click', async function () {
    var cur = mlbItems[mlbIndex];
    if (!cur || !cur.src) return;
    var src = cur.src;
    var isEmote = !!cur.sevenTvCaption;
    if (isEmote && (!isForumPlusActive() || !settings.ui.sevenTvEnabled || !mlbEmoteController)) return;
    var request = ++mlbDownloadRequest;
    function isCurrentDownload() {
      return mlbDownloadBtn.isConnected && request === mlbDownloadRequest &&
        (!isEmote || (isForumPlusActive() && settings.ui.sevenTvEnabled));
    }
    var isSevenTv = isEmote || /^https:\/\/cdn\.7tv\.app\//i.test(src);
    var fname = extractMediaFilename(src) || ('forumplus-media-' + (mlbIndex + 1) + (cur.kind === 'video' ? '.mp4' : '.png'));
    mlbDownloadBtn.textContent = '⏳';
    var done = function (lbl) {
      if (!isCurrentDownload()) return;
      mlbDownloadBtn.textContent = lbl;
      window.setTimeout(function () {
        if (isCurrentDownload()) mlbDownloadBtn.textContent = 'Скачать';
      }, 1400);
    };
    var saveDataUrl = function (dataUrl) {
      var a = document.createElement('a');
      a.href = dataUrl;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      a.remove();
      done('✓ Сохранено');
    };
    if (src.indexOf('data:') === 0) return saveDataUrl(src);
    var options = isSevenTv ? { referrerPolicy: 'no-referrer', credentials: 'omit' } : undefined;
    if (isEmote) options.signal = mlbEmoteController.signal;
    try {
      var response = await fetch(src, options);
      if (isEmote && !isCurrentDownload()) return;
      if (!response.ok && src !== cur.thumbSrc && useMlbEmoteThumbnail(cur)) {
        src = cur.src;
        fname = extractMediaFilename(src) || fname;
        response = await fetch(src, options);
        if (!isCurrentDownload()) return;
      }
      if (isSevenTv && !response.ok) return done('Смайл недоступен');
      if (!response.ok) throw new Error('HTTP ' + response.status);
      var blob = await response.blob();
      if (isEmote && !isCurrentDownload()) return;
      downloadPngBlob(blob, fname);
      done('✓ Сохранено');
    } catch (_errDownload) {
      if (isSevenTv && !isCurrentDownload()) return;
      if (cur.kind === 'image' && typeof fetchImageDataUrlViaExtension === 'function') {
        var dataUrl = await fetchImageDataUrlViaExtension(cur.src, isEmote);
        if (isEmote && !isCurrentDownload()) return;
        if (isEmote && dataUrl === null) return done('Смайл недоступен');
        if (dataUrl) return saveDataUrl(dataUrl);
        if (!isSevenTv && await requestExternalImageAccess(cur.src, 'save')) return done('Нужен доступ');
      }
      if (isSevenTv && !isCurrentDownload()) return;
      window.open(cur.src, '_blank', isSevenTv ? 'noopener,noreferrer' : 'noopener');
      done('Открыто ↗');
    }
  });
}

if (mlbStageEl) {
  mlbStageEl.addEventListener('click', function (e) {
    if (!mediaLightbox || mediaLightbox.hidden || mlbDragMoved > 6) {
      mlbDragMoved = 0;
      return;
    }
    var clickedMedia = (e.target && e.target.tagName === 'IMG' && e.target.classList.contains('fp-mlb-media'))
      ? e.target
      : (mlbDownTarget && mlbDownTarget.tagName === 'IMG' && mlbDownTarget.classList.contains('fp-mlb-media') ? mlbDownTarget : null);
    if (clickedMedia) {
      if (e.detail > 1 && mlbTransform.scale > 1.08) return;
      e.preventDefault();
      e.stopPropagation();
      var st = getMlbStageCenter();
      if (typeof core.computeDoubleClickMediaZoom === 'function') {
        var next = core.computeDoubleClickMediaZoom(mlbTransform, e.clientX, e.clientY, st.cx, st.cy, mlbMetrics);
        mlbTransform.scale = next.scale;
        mlbTransform.tx = next.tx;
        mlbTransform.ty = next.ty;
        applyMlbTransform(true);
      }
      return;
    }
    var isBackdropTarget = (e.target === mlbStageEl || e.target === mlbCanvasEl) &&
      (!mlbDownTarget || mlbDownTarget === mlbStageEl || mlbDownTarget === mlbCanvasEl);
    if (isBackdropTarget) {
      closeMediaLightbox();
    }
  });
}

function onMlbBtn(sel, fn) {
  var btn = mediaLightbox && mediaLightbox.querySelector(sel);
  if (btn) btn.addEventListener('click', fn);
}

onMlbBtn('[data-mlb-zoom-out]', function () { zoomMlbStep(0.75, true); });
onMlbBtn('[data-mlb-zoom-in]', function () { zoomMlbStep(1.333, true); });
onMlbBtn('[data-mlb-zoom-pct]', function () {
  if (mlbTransform.scale > 1.05 || Math.abs(mlbTransform.tx) > 2 || Math.abs(mlbTransform.ty) > 2) {
    mlbTransform.scale = 1;
    mlbTransform.tx = 0;
    mlbTransform.ty = 0;
    applyMlbTransform(true);
  } else {
    var st = getMlbStageCenter();
    zoomMlbAt(Math.max(2, mlbMetrics.nativeScale), st.cx, st.cy, true);
  }
});
onMlbBtn('[data-mlb-fit]', function () {
  mlbTransform.scale = 1;
  mlbTransform.tx = 0;
  mlbTransform.ty = 0;
  applyMlbTransform(true);
});
onMlbBtn('[data-mlb-one-to-one]', function () {
  mlbTransform.tx = 0;
  mlbTransform.ty = 0;
  mlbTransform.scale = Math.max(mlbMetrics.minScale, Math.min(mlbMetrics.maxScale, mlbMetrics.nativeScale || 1));
  applyMlbTransform(true);
});
onMlbBtn('[data-mlb-rot-left]', function () {
  mlbTransform.rot -= 90;
  applyMlbTransform(true);
});
onMlbBtn('[data-mlb-rot-right]', function () {
  mlbTransform.rot += 90;
  applyMlbTransform(true);
});
onMlbBtn('[data-mlb-reset]', function () {
  resetMlbTransform(true);
});

window.addEventListener('resize', function () {
  if (!mediaLightbox.hidden) {
    recomputeMlbMetrics();
    applyMlbTransform(false);
  }
});

document.addEventListener('keydown', function (e) {
  if (mediaLightbox.hidden) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeMediaLightbox();
  } else if (e.key === 'ArrowLeft' && mlbItems.length > 1) {
    e.preventDefault();
    mlbIndex = (mlbIndex - 1 + mlbItems.length) % mlbItems.length;
    renderMlbItem();
  } else if (e.key === 'ArrowRight' && mlbItems.length > 1) {
    e.preventDefault();
    mlbIndex = (mlbIndex + 1) % mlbItems.length;
    renderMlbItem();
  } else if (e.key === '+' || e.key === '=') {
    e.preventDefault();
    zoomMlbStep(1.28, true);
  } else if (e.key === '-' || e.key === '_') {
    e.preventDefault();
    zoomMlbStep(0.78, true);
  } else if (e.key === '0') {
    e.preventDefault();
    resetMlbTransform(true);
  } else if (e.key === '1') {
    e.preventDefault();
    mlbTransform.tx = 0;
    mlbTransform.ty = 0;
    mlbTransform.scale = Math.max(mlbMetrics.minScale, Math.min(mlbMetrics.maxScale, mlbMetrics.nativeScale || 1));
    applyMlbTransform(true);
  } else if (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') {
    e.preventDefault();
    mlbTransform.rot += e.shiftKey ? -90 : 90;
    applyMlbTransform(true);
  }
}, true);

document.addEventListener('click', function (e) {
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (!isForumPlusActive() || (settings.ui && settings.ui.mediaLightboxEnabled === false)) return;
  if (!mediaLightbox.hidden) return;
  var target = e.target;
  if (!target || !target.closest) return;

  var previewImg = target.closest('#forumplus-composer-side .fp-composer-preview img');
  if (previewImg) {
    var pItem = resolveLightboxImageItem(previewImg);
    // Смайлы 7TV обрабатывают нажатие самостоятельно и в галерею не входят.
    if (!pItem) return;
    var previewList = collectComposerPreviewLightboxMedia();
    var pIdx = previewList.findIndex(function (it) { return it.domEl === previewImg || it.src === pItem.src; });
    if (pIdx >= 0) {
      e.preventDefault();
      e.stopPropagation();
      openMediaLightbox(previewList, pIdx);
    }
    return;
  }

  var postBody = target.closest('.CommentPost .Post-body');
  if (!postBody) return;
  if (target.closest('.fp-collapse-toggle, .fp-expand-post-btn, .fp-expand-quote-btn, .fp-media-pop-btn, summary, button')) return;

  var postImg = target.tagName === 'IMG' ? target : null;
  if (postImg) {
    var itemImg = resolveLightboxImageItem(postImg);
    if (!itemImg) return;
    e.preventDefault();
    e.stopPropagation();
    var list = collectThreadLightboxMedia();
    var idx = list.findIndex(function (it) { return it.domEl === postImg || (it.src === itemImg.src && it.postNumber === itemImg.postNumber); });
    if (idx < 0) {
      list.unshift(itemImg);
      idx = 0;
    }
    openMediaLightbox(list, idx);
    return;
  }

  var mediaAnchor = target.closest('a[href]');
  if (mediaAnchor && !mediaAnchor.querySelector('img')) {
    var hrefUrl = resolveLightboxMediaHref(mediaAnchor);
    var linkKind = hrefUrl && typeof core.inspectMediaUrlKind === 'function' ? core.inspectMediaUrlKind(hrefUrl) : '';
    if (linkKind === 'image' || linkKind === 'video') {
      e.preventDefault();
      e.stopPropagation();
      var meta = buildLightboxPostMeta(mediaAnchor);
      var list2 = collectThreadLightboxMedia();
      var extra = {
        kind: linkKind,
        src: hrefUrl,
        thumbSrc: linkKind === 'image' ? hrefUrl : '',
        href: hrefUrl,
        postId: meta.postId,
        postNumber: meta.postNumber,
        author: meta.author,
        alt: extractMediaFilename(hrefUrl) || (mediaAnchor.textContent || '').trim().slice(0, 120)
      };
      var idx2 = list2.findIndex(function (it) { return it.src === extra.src && it.postNumber === extra.postNumber; });
      if (idx2 < 0) {
        list2.unshift(extra);
        idx2 = 0;
      }
      openMediaLightbox(list2, idx2);
    }
  }
}, true);
