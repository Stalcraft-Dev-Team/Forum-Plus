// @ts-nocheck
// Сохранение и копирование PNG-карточки (`capturePostAsPng`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function canvasToPngBlob(canvas) {
  return new Promise(function (resolve) {
    if (!canvas) {
      resolve(null);
      return;
    }
    var fromDataUrl = function () {
      try {
        if (typeof canvas.toDataURL !== 'function') {
          resolve(null);
          return;
        }
        var parts = String(canvas.toDataURL('image/png') || '').split(',');
        if (parts.length < 2) {
          resolve(null);
          return;
        }
        var bin = atob(parts[1]);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        resolve(new Blob([arr], { type: 'image/png' }));
      } catch (_err2) {
        resolve(null);
      }
    };
    if (typeof canvas.toBlob !== 'function') {
      fromDataUrl();
      return;
    }
    try {
      canvas.toBlob(function (blob) {
        if (blob && blob.size > 0) resolve(blob);
        else fromDataUrl();
      }, 'image/png');
    } catch (_err) {
      fromDataUrl();
    }
  });
}

function downloadPngBlob(blob, filename) {
  if (!blob) return;
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(function () {
    if (a.parentNode) a.remove();
    URL.revokeObjectURL(url);
  }, 2500);
}

function capturePostAsPng(postComment, postBody, btnEl, rawUsername, postNumber, isOp, isVip, forceDownload) {
  if (btnEl && btnEl.dataset.fpShotBusy === '1') {
    return;
  }
  var buttonLabel = btnEl?.getAttribute('aria-label');
  var feedback = btnEl?.querySelector('[data-shot-lbl]');
  var feedbackRevision = String(Number(btnEl?.dataset.fpShotFeedback || 0) + 1);
  if (btnEl) {
    btnEl.dataset.fpShotBusy = '1';
    btnEl.dataset.fpShotFeedback = feedbackRevision;
    btnEl.setAttribute('aria-busy', 'true');
    btnEl.classList.remove('is-copied');
    if (feedback) feedback.textContent = '…';
  }

  var flashBtn = function (glyph, message, copied) {
    if (!btnEl) return;
    btnEl.classList.toggle('is-copied', copied);
    if (feedback) feedback.textContent = glyph;
    btnEl.setAttribute('aria-label', message);
    window.setTimeout(function () {
      if (btnEl.dataset.fpShotFeedback !== feedbackRevision) return;
      btnEl.classList.remove('is-copied');
      if (feedback?.isConnected) feedback.textContent = '';
      if (buttonLabel) btnEl.setAttribute('aria-label', buttonLabel);
    }, 1600);
  };

  var perm = { threadKey: '', path: window.location.pathname };
  var headerMeta = { avatarUrl: '', avatarDomImg: null, avatarColor: '', avatarCrop: null, avatarFrameUrl: '', avatarFrameDomImg: null, avatarFrameStyle: '', avatarAccent: '', badges: [] };
  var rawBlocks = [];
  var extraRevokeBucket = [];
  var threadTitle = '';
  var dateText = '';
  var bodyText = '';

  Promise.resolve().then(function () {
    var targetBody = (postBody && postBody.isConnected)
      ? postBody
      : (postComment && postComment.querySelector ? postComment.querySelector('.Post-body') : null);
    var heroTitleEl = document.querySelector('.DiscussionHero-title');
    var threadInfo = getCurrentThreadInfo();
    threadTitle = heroTitleEl && heroTitleEl.textContent
      ? heroTitleEl.textContent.trim()
      : (threadInfo ? threadInfo.title : '');
    var timeEl = postComment && postComment.querySelector
      ? postComment.querySelector('.PostMeta time, .Post-header time, .PostMeta span')
      : null;
    if (timeEl) {
      var iso = timeEl.getAttribute && timeEl.getAttribute('datetime');
      dateText = iso && typeof core.formatExactDateTime === 'function'
        ? core.formatExactDateTime(iso)
        : (timeEl.textContent || '').trim();
    }
    rawBlocks = extractPostBlocksForPng(targetBody);
    bodyText = rawBlocks.map(function (b) { return b.text || ''; }).join('\n\n').trim();
    perm = typeof core.buildPostPermalink === 'function'
      ? core.buildPostPermalink(window.location.pathname, postNumber, getForumOrigin())
      : { threadKey: '', path: window.location.pathname };
    // Позывной мог измениться уже после создания кнопки. Имя и аватар берём из текущей шапки.
    var pngAuthorName = postComment?.querySelector?.('.Post-header .username, .PostUser .username');
    rawUsername = (pngAuthorName?.textContent || '').trim();
    headerMeta = extractPostHeaderMetaForPng(postComment, isOp, isVip);
    var activeBgUrl = (isForumPlusActive() && settings.ui && settings.ui.bgImageEnabled && settings.ui.bgImageUrl)
      ? core.normalizeBackgroundUrl(settings.ui.bgImageUrl)
      : '';

    var avatarPromise = headerMeta.avatarUrl
      ? loadPngAvatarImage(headerMeta.avatarUrl, extraRevokeBucket, headerMeta.avatarDomImg || null)
      : Promise.resolve({ img: null });
    var avatarFramePromise = headerMeta.avatarFrameUrl
      ? loadSinglePngImage(headerMeta.avatarFrameUrl, extraRevokeBucket, headerMeta.avatarFrameDomImg || null)
      : Promise.resolve({ img: null });
    var bgImagePromise = activeBgUrl
      ? loadSinglePngImage(activeBgUrl, extraRevokeBucket, bgImgEl || null)
      : Promise.resolve({ img: null });
    var badgeIconPromises = (headerMeta.badges || []).map(function (bdg) {
      var src = bdg && (bdg.svgDataUrl || bdg.iconImgUrl);
      if (!src) return Promise.resolve();
      return loadSinglePngImage(src, extraRevokeBucket, bdg.iconDomImg || null).then(function (res) {
        if (res && res.img) bdg.loadedIconImg = res.img;
      });
    });

    return Promise.all([
      loadPngImagesForBlocks(rawBlocks),
      avatarPromise,
      avatarFramePromise,
      bgImagePromise,
      Promise.all(badgeIconPromises)
    ]);
  }).then(function (results) {
    var loaded = results[0];
    var loadedAvatar = results[1] && results[1].img ? results[1].img : null;
    var loadedAvatarFrame = results[2] && results[2].img ? results[2].img : null;
    var loadedBg = results[3] && results[3].img ? results[3].img : null;
    var basePayload = {
      author: rawUsername || 'Участник',
      avatarImg: loadedAvatar,
      avatarColor: headerMeta.avatarColor,
      avatarCrop: headerMeta.avatarCrop,
      avatarFrameImg: loadedAvatarFrame,
      avatarFrameStyle: headerMeta.avatarFrameStyle,
      avatarAccent: headerMeta.avatarAccent,
      badges: headerMeta.badges,
      badgeText: isOp ? 'Автор темы' : (isVip ? 'Важный' : ''),
      postNumber: postNumber,
      dateText: dateText,
      threadTitle: threadTitle,
      bgImage: loadedBg,
      blocks: loaded.blocks,
      bodyText: bodyText,
      permalinkShort: (window.location.host || 'forum.exbo.net') + (perm.path || '')
    };
    var canvas;
    try {
      canvas = renderPostCardCanvas(basePayload);
    } finally {
      if (loaded && typeof loaded.cleanup === 'function') {
        loaded.cleanup();
      }
      for (var ei = 0; ei < extraRevokeBucket.length; ei++) {
        try {
          URL.revokeObjectURL(extraRevokeBucket[ei]);
        } catch (_errRev) {
          // ignore
        }
      }
    }
    if (!canvas) {
      flashBtn('!', 'Не удалось сохранить скриншот', false);
      return;
    }

    var fileName = 'post-' + (perm.threadKey || 'thread') + '-' + postNumber + '.png';
    return canvasToPngBlob(canvas).then(function (blob) {
      if (blob) return blob;
      var safePayload = Object.assign({}, basePayload, {
        avatarImg: null,
        avatarFrameImg: null,
        bgImage: null,
        badges: (headerMeta.badges || []).map(function (b) { return Object.assign({}, b, { loadedIconImg: null }); }),
        blocks: (loaded.blocks || []).map(function (blk, index) {
          if (!blk) return blk;
          if (blk.runs) blk = Object.assign({}, blk, { runs: rawBlocks[index].runs });
          if (blk.type === 'quote' && Array.isArray(blk.images)) {
            return Object.assign({}, blk, { images: blk.images.map(function (qi) { return Object.assign({}, qi, { loadedImg: null }); }) });
          }
          return blk.loadedImg ? Object.assign({}, blk, { loadedImg: null }) : blk;
        })
      });
      return canvasToPngBlob(renderPostCardCanvas(safePayload));
    }).then(function (blob) {
      if (!blob) {
        flashBtn('!', 'Не удалось сохранить скриншот', false);
        return;
      }
      if (!forceDownload && navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof window.ClipboardItem === 'function') {
        try {
          return navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]).then(function () {
            flashBtn('✓', 'Скриншот скопирован', true);
          }).catch(function () {
            downloadPngBlob(blob, fileName);
            flashBtn('↓', 'Скриншот скачан', true);
          });
        } catch (_err) {
          // fallback to download
        }
      }
      downloadPngBlob(blob, fileName);
      flashBtn('↓', 'Скриншот скачан', true);
    });
  }).catch(function () {
    flashBtn('!', 'Не удалось сохранить скриншот', false);
  }).finally(function () {
    if (btnEl) {
      delete btnEl.dataset.fpShotBusy;
      btnEl.removeAttribute('aria-busy');
    }
  });
}
