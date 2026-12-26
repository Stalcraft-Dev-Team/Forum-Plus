// @ts-nocheck
// PNG-карточка: загрузка картинок через CORS и фоновый прокси, запрос доступа к другим сайтам (`loadPngImagesForBlocks`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function loadImageElementFromUrl(src, useAnonymousCors) {
  return new Promise(function (resolve) {
    if (!src) {
      resolve(null);
      return;
    }
    var settled = false;
    var img = new Image();
    var timer = window.setTimeout(function () {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 6500);

    var finish = function (ok) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (!ok || !(img.naturalWidth || img.width)) {
        resolve(null);
        return;
      }
      resolve(img);
    };

    img.onload = function () {
      if (typeof img.decode === 'function') {
        img.decode().then(function () { finish(true); }).catch(function () { finish(true); });
      } else {
        finish(true);
      }
    };
    img.onerror = function () {
      finish(false);
    };
    if (useAnonymousCors) {
      img.crossOrigin = 'anonymous';
    }
    img.src = src;
  });
}

function fetchImageDataUrlViaExtension(url, sevenTv) {
  return new Promise(function (resolve) {
    var settled = false;
    var timer = window.setTimeout(function () {
      if (!settled) {
        settled = true;
        resolve('');
      }
    }, 4500);
    var finish = function (val) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
        var message = { type: 'FP_FETCH_IMAGE_DATA_URL', url: url };
        if (sevenTv) message.sevenTv = true;
        chrome.runtime.sendMessage(message, function (resp) {
          // Отмена в другой вкладке может прийти раньше локального выключателя.
          // В этом случае просмотрщик не должен повторять запрос через window.open.
          if (sevenTv && resp?.cancelled) return finish(null);
          if (chrome.runtime.lastError || !resp || !resp.ok || !resp.dataUrl) {
            finish('');
            return;
          }
          finish(resp.dataUrl);
        });
        return;
      }
    } catch (_err) {
      // ignore outside extension
    }
    finish('');
  });
}

// Access to images on other sites is optional. After a click-triggered action fails to load
// an image without it, ask the background to show the permission page (once, not per image).
// Resolves to true when the page was shown.
function requestExternalImageAccess(url, reason) {
  return new Promise(function (resolve) {
    try {
      if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
        resolve(false);
        return;
      }
      chrome.runtime.sendMessage({ type: 'FP_REQUEST_HOST_ACCESS', url: url, reason: reason || '' }, function (resp) {
        if (chrome.runtime.lastError || !resp || !resp.ok) {
          resolve(false);
          return;
        }
        resolve(Boolean(resp.opened));
      });
    } catch (_err) {
      resolve(false);
    }
  });
}

function extractUrlHostLabel(url) {
  try {
    return new URL(url, window.location.href).host || 'внешний ресурс';
  } catch (_err) {
    return 'изображение';
  }
}

function isGifImageUrl(url) {
  var raw = String(url || '');
  return /^data:image\/gif/i.test(raw) || /\.gif([?#]|$)/i.test(raw);
}

// Animated GIF avatars in the card are always the first frame: ImageDecoder takes frame 0 explicitly,
// the DOM snapshot and a fresh image can catch a random animation frame.
function loadPngAvatarImage(src, revokeBucket, domImg) {
  var clean = String(src || '').trim();
  if (!clean) return Promise.resolve({ img: null });
  if (/^data:|^blob:/i.test(clean)) return loadSinglePngImage(clean, revokeBucket, domImg);
  var firstFrame = (typeof fpGifDecodeTool !== 'undefined' && fpGifDecodeTool && typeof fpGifDecodeTool.getBitmap === 'function')
    ? Promise.resolve(fpGifDecodeTool.getBitmap(clean, 0)).catch(function () { return null; })
    : Promise.resolve(null);
  return firstFrame.then(function (bmp) {
    if (bmp) return { img: bmp, failedCors: false, host: '' };
    return loadSinglePngImage(clean, revokeBucket, isGifImageUrl(clean) ? null : domImg);
  });
}

function loadSinglePngImage(src, revokeBucket, domImg) {
  var clean = String(src || '').trim();
  if (!clean) return Promise.resolve({ img: null, failedCors: false, host: '' });

  if (/^data:image\//i.test(clean) || /^blob:/i.test(clean)) {
    return loadImageElementFromUrl(clean, false).then(function (imgEl) {
      return { img: imgEl, failedCors: !imgEl, host: '' };
    });
  }

  var snapDataUrl = (domImg && !isGifImageUrl(clean)) ? trySnapshotDomImage(domImg) : '';
  if (snapDataUrl) {
    return loadImageElementFromUrl(snapDataUrl, false).then(function (snapImg) {
      if (snapImg) return { img: snapImg, failedCors: false, host: '' };
      return loadSinglePngImage(clean, revokeBucket, null);
    });
  }

  var isSameOrigin = false;
  try {
    isSameOrigin = new URL(clean, window.location.href).origin === window.location.origin;
  } catch (_err) {
    isSameOrigin = false;
  }
  var hostLabel = extractUrlHostLabel(clean);

  var tryExtensionFirst = fetchImageDataUrlViaExtension(clean).then(function (dataUrl) {
    if (!dataUrl) return null;
    return loadImageElementFromUrl(dataUrl, false).then(function (bgImg) {
      if (bgImg) return { img: bgImg, failedCors: false, host: hostLabel };
      return null;
    });
  });

  return tryExtensionFirst.then(function (res) {
    if (res && res.img) return res;
    if (typeof window.fetch !== 'function') return null;
    return window.fetch(clean, {
      mode: 'cors',
      credentials: isSameOrigin ? 'include' : 'omit',
      cache: 'default'
    }).then(function (resp) {
      if (!resp || !resp.ok) return null;
      return resp.blob().then(function (blob) {
        if (!blob || !blob.size) return null;
        var objUrl = URL.createObjectURL(blob);
        revokeBucket.push(objUrl);
        return loadImageElementFromUrl(objUrl, false).then(function (blobImg) {
          if (blobImg) return { img: blobImg, failedCors: false, host: hostLabel };
          return null;
        });
      });
    }).catch(function () {
      return null;
    });
  }).then(function (res) {
    if (res && res.img) return res;
    return loadImageElementFromUrl(clean, true).then(function (corsImg) {
      if (corsImg) return { img: corsImg, failedCors: false, host: hostLabel };
      requestExternalImageAccess(clean, 'png');
      return { img: null, failedCors: true, host: hostLabel };
    });
  });
}

function loadPngImagesForBlocks(blocks) {
  var revokeBucket = [];
  var sourceBlocks = Array.isArray(blocks) ? blocks : [];
  var tasks = [];
  var emotes = new Map();

  // Запрашиваем только URL картинки через фоновый загрузчик. Без Referer
  // страницы и без окна дополнительных прав, при ошибке остаётся :Имя:.
  var loadEmote = function (run) {
    var src = run.emoteSrc;
    if (!src || !isForumPlusActive() || !settings.ui.sevenTvEnabled) return run;
    if (!emotes.has(src)) {
      if (emotes.size >= 64) return run;
      emotes.set(src, fetchImageDataUrlViaExtension(src, true).then(function (dataUrl) {
        return dataUrl ? loadImageElementFromUrl(dataUrl, false) : null;
      }).catch(function () { return null; }));
    }
    var copy = Object.assign({}, run);
    tasks.push(emotes.get(src).then(function (img) {
      if (img && img.naturalWidth && img.naturalHeight && isForumPlusActive() && settings.ui.sevenTvEnabled) {
        copy.loadedImg = img;
      }
    }));
    return copy;
  };

  var enriched = sourceBlocks.map(function (blk) {
    if (!blk) return blk;
    if (Array.isArray(blk.runs) && blk.runs.some(function (run) { return run.emoteSrc; })) {
      blk = Object.assign({}, blk, { runs: blk.runs.map(loadEmote) });
    }
    if (blk.type === 'image' || blk.type === 'media') {
      var copyImg = Object.assign({}, blk);
      if (copyImg.src) {
        tasks.push(
          loadSinglePngImage(copyImg.src, revokeBucket, copyImg.domImg || null).then(function (res) {
            copyImg.loadedImg = res.img;
            copyImg.failedCors = res.failedCors;
            copyImg.urlHost = res.host || (copyImg.mediaUrl ? extractUrlHostLabel(copyImg.mediaUrl) : '');
          })
        );
      } else {
        copyImg.loadedImg = null;
        copyImg.failedCors = false;
        copyImg.urlHost = copyImg.mediaUrl ? extractUrlHostLabel(copyImg.mediaUrl) : '';
      }
      return copyImg;
    }
    if (blk.type === 'quote' && Array.isArray(blk.images) && blk.images.length) {
      var copyQuote = Object.assign({}, blk, {
        images: blk.images.map(function (qImg) {
          var qCopy = Object.assign({}, qImg);
          tasks.push(
            loadSinglePngImage(qCopy.src, revokeBucket, qCopy.domImg || null).then(function (res) {
              qCopy.loadedImg = res.img;
              qCopy.failedCors = res.failedCors;
              qCopy.urlHost = res.host;
            })
          );
          return qCopy;
        })
      });
      return copyQuote;
    }
    return blk;
  });

  return Promise.all(tasks).then(function () {
    return {
      blocks: enriched,
      cleanup: function () {
        for (var i = 0; i < revokeBucket.length; i++) {
          try {
            URL.revokeObjectURL(revokeBucket[i]);
          } catch (_err) {
            // ignore
          }
        }
      }
    };
  });
}
