// @ts-nocheck
// Декодер GIF-кадров и стоп-кадр аватара при наведении (`fpGifDecodeTool`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// GIF Frame Decoder & Hover Avatar Stop-Frame Controller
var gifBytesCache = Object.create(null);
var gifBytesKeys = [];
var gifFrameBitmapCache = Object.create(null);
var gifFrameBitmapKeys = [];
// Requests still running, so that posts by the same author share one download and one decode.
var gifBytesInflight = Object.create(null);
var gifFrameInflight = Object.create(null);
var activeHoverFreezePost = null;
var activeHoverFreezeCanvas = null;
var hoverFreezeSeq = 0;

function inferImageMimeFromUrl(url) {
  var clean = String(url || '').split(/[?#]/)[0].toLowerCase();
  if (/\.gif$/i.test(clean)) return 'image/gif';
  if (/\.webp$/i.test(clean)) return 'image/webp';
  if (/\.avif$/i.test(clean)) return 'image/avif';
  if (/\.png$/i.test(clean)) return 'image/png';
  if (/\.jpe?g$/i.test(clean)) return 'image/jpeg';
  return '';
}

function rememberBounded(map, keys, key, val, limit) {
  if (!Object.prototype.hasOwnProperty.call(map, key)) {
    keys.push(key);
    while (keys.length > limit) {
      var oldest = keys.shift();
      var oldVal = map[oldest];
      if (oldVal && typeof oldVal.close === 'function') {
        try { oldVal.close(); } catch (_e) { /* ignore */ }
      }
      delete map[oldest];
    }
  }
  map[key] = val;
}

function fetchMediaBufferForDecoder(url) {
  if (!url || typeof url !== 'string') return Promise.resolve(null);
  if (gifBytesCache[url]) return Promise.resolve(gifBytesCache[url]);
  if (gifBytesInflight[url]) return gifBytesInflight[url];
  var pending = requestMediaBufferForDecoder(url).finally(function () {
    delete gifBytesInflight[url];
  });
  gifBytesInflight[url] = pending;
  return pending;
}

function requestMediaBufferForDecoder(url) {
  var finish = function (buf, mime) {
    if (!buf || !buf.byteLength) return null;
    var finalMime = mime || inferImageMimeFromUrl(url) || 'image/gif';
    var entry = { buf: buf, mime: finalMime };
    rememberBounded(gifBytesCache, gifBytesKeys, url, entry, 20);
    return entry;
  };
  if (!detectSandboxEnv() && typeof sendBgMessage === 'function') {
    return sendBgMessage({ type: 'FP_FETCH_IMAGE_DATA_URL', url: url }).then(function (res) {
      if (res && res.ok && typeof res.dataUrl === 'string') {
        var semi = res.dataUrl.indexOf(';');
        var mime = res.dataUrl.indexOf('data:') === 0 && semi > 5 ? res.dataUrl.slice(5, semi) : '';
        return fetch(res.dataUrl).then(function (r) { return r.arrayBuffer(); }).then(function (b) {
          return finish(b, mime);
        });
      }
      return null;
    }).catch(function () { return null; });
  }
  return fetch(url, { cache: 'default' }).then(function (resp) {
    if (!resp || !resp.ok) return null;
    var hMime = (resp.headers && resp.headers.get('content-type')) || '';
    var cleanMime = hMime.split(';')[0].trim();
    return resp.arrayBuffer().then(function (b) { return finish(b, cleanMime); });
  }).catch(function () { return null; });
}

function createGifDecoderSession(url) {
  if (typeof ImageDecoder !== 'function') {
    return Promise.resolve({ ok: false, reason: 'no-api' });
  }
  return fetchMediaBufferForDecoder(url).then(function (media) {
    if (!media || !media.buf) return { ok: false, reason: 'fetch' };
    var dec;
    try {
      dec = new ImageDecoder({ data: media.buf.slice(0), type: media.mime });
    } catch (_err) {
      return { ok: false, reason: 'codec' };
    }
    return dec.tracks.ready.then(function () {
      var tr = dec.tracks.selectedTrack;
      var count = tr && tr.frameCount ? tr.frameCount : 1;
      return { ok: true, decoder: dec, frameCount: count, mime: media.mime };
    }).catch(function () {
      try { dec.close(); } catch (_c) { /* ignore */ }
      return { ok: false, reason: 'tracks' };
    });
  });
}

function getOrDecodeFrameBitmap(url, frameIndex) {
  var idx = Math.max(0, Math.floor(Number(frameIndex) || 0));
  var cKey = url + '#' + idx;
  if (gifFrameBitmapCache[cKey]) {
    return Promise.resolve(gifFrameBitmapCache[cKey]);
  }
  if (gifFrameInflight[cKey]) return gifFrameInflight[cKey];
  var pending = decodeFrameBitmap(url, idx, cKey).finally(function () {
    delete gifFrameInflight[cKey];
  });
  gifFrameInflight[cKey] = pending;
  return pending;
}

function decodeFrameBitmap(url, idx, cKey) {
  return createGifDecoderSession(url).then(function (sess) {
    if (!sess || !sess.ok || !sess.decoder) return null;
    var safeIdx = Math.min(idx, Math.max(0, sess.frameCount - 1));
    return sess.decoder.decode({ frameIndex: safeIdx }).then(function (res) {
      var imgFrame = res && res.image;
      if (!imgFrame) return null;
      return createImageBitmap(imgFrame).then(function (bmp) {
        try { imgFrame.close(); } catch (_e) { /* ignore */ }
        rememberBounded(gifFrameBitmapCache, gifFrameBitmapKeys, cKey, bmp, 36);
        return bmp;
      }).catch(function () {
        try { imgFrame.close(); } catch (_e2) { /* ignore */ }
        return null;
      });
    }).catch(function () {
      return null;
    }).finally(function () {
      try { sess.decoder.close(); } catch (_e3) { /* ignore */ }
    });
  });
}

function drawCroppedSourceOnCanvas(canvas, source, cssW, cssH, ax, ay, az) {
  if (!canvas || !source || cssW <= 0 || cssH <= 0) return false;
  var sw = source.naturalWidth || source.displayWidth || source.width || 0;
  var sh = source.naturalHeight || source.displayHeight || source.height || 0;
  if (!sw || !sh) return false;
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  var pw = Math.max(1, Math.round(cssW * dpr));
  var ph = Math.max(1, Math.round(cssH * dpr));
  canvas.width = pw;
  canvas.height = ph;
  var ctx = canvas.getContext('2d');
  if (!ctx) return false;
  var px = core.clampNumber(ax == null ? 50 : ax, 0, 100, 50) / 100;
  var py = core.clampNumber(ay == null ? 50 : ay, 0, 100, 50) / 100;
  var zoom = Math.max(1, core.clampNumber(az == null ? 100 : az, 100, 300, 100) / 100);
  var coverScale = Math.max(pw / sw, ph / sh);
  var cw = sw * coverScale;
  var ch = sh * coverScale;
  var ox = (pw - cw) * px;
  var oy = (ph - ch) * py;
  var tx = pw * px;
  var ty = ph * py;
  var dx = tx + (ox - tx) * zoom;
  var dy = ty + (oy - ty) * zoom;
  try {
    ctx.clearRect(0, 0, pw, ph);
    ctx.drawImage(source, dx, dy, cw * zoom, ch * zoom);
    return true;
  } catch (_err) {
    return false;
  }
}

fpGifDecodeTool = {
  createSession: createGifDecoderSession,
  getBitmap: getOrDecodeFrameBitmap,
  drawCropped: drawCroppedSourceOnCanvas
};

prewarmPostAvatarFreezeFrameHook = function (url, frameIndex) {
  if (!url || typeof frameIndex !== 'number' || frameIndex < 0) return;
  if (gifFrameBitmapCache[url + '#' + Math.floor(frameIndex)]) return;
  getOrDecodeFrameBitmap(url, frameIndex);
};

function clearHoveredGifAvatarFreeze() {
  hoverFreezeSeq++;
  activeHoverFreezePost = null;
  if (activeHoverFreezeCanvas) {
    activeHoverFreezeCanvas.remove();
    activeHoverFreezeCanvas = null;
  }
}

clearHoveredGifAvatarFreezeHook = clearHoveredGifAvatarFreeze;

function applyHoverGifFreezeToPost(postItem) {
  if (!isForumPlusActive() || !isProfileThemesActive() || !settings.ui || !settings.ui.gifAvatarFreezeOnHover) {
    clearHoveredGifAvatarFreeze();
    return;
  }
  if (!postItem || !document.contains(postItem)) {
    clearHoveredGifAvatarFreeze();
    return;
  }
  if (activeHoverFreezePost === postItem && activeHoverFreezeCanvas && activeHoverFreezeCanvas.isConnected) {
    return;
  }
  clearHoveredGifAvatarFreeze();
  activeHoverFreezePost = postItem;
  var mySeq = hoverFreezeSeq;

  var host = postItem.querySelector('.fp-post-avatar-host');
  if (host) {
    var clip = host.querySelector('.fp-av-clip');
    var imgEl = clip ? clip.querySelector('img.fp-post-avatar-img') : null;
    if (!imgEl || !imgEl.complete || !imgEl.naturalWidth) return;
    var cropParts = String(host.dataset.fpAvCrop || '50,50,100').split(',');
    var ax = Number(cropParts[0]);
    var ay = Number(cropParts[1]);
    var az = Number(cropParts[2]);
    var af = Number(host.dataset.fpAvFreezeFrame);
    var avUrl = host.dataset.fpAvUrl || imgEl.getAttribute('src') || '';
    var rect = clip.getBoundingClientRect();
    var cw = rect.width || 64;
    var ch = rect.height || 64;

    var freezeCanvas = document.createElement('canvas');
    freezeCanvas.className = 'fp-post-avatar-freeze';
    if (Number.isFinite(af) && af >= 0 && avUrl) {
      var cachedBmp = gifFrameBitmapCache[avUrl + '#' + Math.floor(af)];
      if (cachedBmp && drawCroppedSourceOnCanvas(freezeCanvas, cachedBmp, cw, ch, ax, ay, az)) {
        clip.appendChild(freezeCanvas);
        activeHoverFreezeCanvas = freezeCanvas;
        return;
      }
      if (drawCroppedSourceOnCanvas(freezeCanvas, imgEl, cw, ch, ax, ay, az)) {
        clip.appendChild(freezeCanvas);
        activeHoverFreezeCanvas = freezeCanvas;
      }
      getOrDecodeFrameBitmap(avUrl, af).then(function (bmp) {
        if (!bmp || mySeq !== hoverFreezeSeq || !freezeCanvas.isConnected) return;
        drawCroppedSourceOnCanvas(freezeCanvas, bmp, cw, ch, ax, ay, az);
      });
      return;
    }
    if (drawCroppedSourceOnCanvas(freezeCanvas, imgEl, cw, ch, ax, ay, az)) {
      clip.appendChild(freezeCanvas);
      activeHoverFreezeCanvas = freezeCanvas;
    }
    return;
  }

  var nativeImg = postItem.querySelector('.PostUser-avatar img.Avatar, .Post-header img.Avatar, img.PostUser-avatar');
  if (!nativeImg || !nativeImg.complete || !nativeImg.naturalWidth) return;
  var parentEl = nativeImg.offsetParent || nativeImg.parentElement;
  if (!parentEl) return;
  var nRect = nativeImg.getBoundingClientRect();
  if (nRect.width < 16 || nRect.height < 16) return;
  var nativeCanvas = document.createElement('canvas');
  nativeCanvas.className = 'fp-post-avatar-freeze fp-post-avatar-native-freeze';
  nativeCanvas.style.left = nativeImg.offsetLeft + 'px';
  nativeCanvas.style.top = nativeImg.offsetTop + 'px';
  nativeCanvas.style.width = Math.round(nRect.width) + 'px';
  nativeCanvas.style.height = Math.round(nRect.height) + 'px';
  var nCs = window.getComputedStyle(nativeImg);
  if (nCs && nCs.borderRadius) nativeCanvas.style.borderRadius = nCs.borderRadius;
  if (drawCroppedSourceOnCanvas(nativeCanvas, nativeImg, nRect.width, nRect.height, 50, 50, 100)) {
    parentEl.appendChild(nativeCanvas);
    activeHoverFreezeCanvas = nativeCanvas;
  }
}

document.addEventListener('pointerover', function (e) {
  if (!isForumPlusActive() || !settings.ui || !settings.ui.gifAvatarFreezeOnHover) return;
  applyHoverGifFreezeToPost(resolveHoveredPostItem(e.target));
}, true);

document.addEventListener('pointerleave', function () {
  clearHoveredGifAvatarFreeze();
});
