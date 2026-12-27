// @ts-nocheck
// Просмотрщик медиа: миниатюры, показ картинки и видео, открытие и закрытие (`openMediaLightbox`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Догрузка страниц пересоздаёт объекты галереи, но сохраняет текущий показ файла.
var mlbDownloadRequest = 0;
var mlbEmoteController = null;
function stopMlbActivePlayback() {
  mlbDownloadRequest++;
  if (mlbEmoteController) {
    mlbEmoteController.abort();
    mlbEmoteController = null;
    mlbActiveMediaEl?.removeAttribute('src');
  }
  if (mlbActiveMediaEl && mlbActiveMediaEl.tagName === 'VIDEO') {
    try {
      mlbActiveMediaEl.pause();
      mlbActiveMediaEl.removeAttribute('src');
      mlbActiveMediaEl.load();
    } catch (_errPause) {
      // ignore
    }
  }
  mlbActiveMediaEl = null;
  if (mlbCanvasEl) mlbCanvasEl.innerHTML = '';
}

function updateMlbDimLabel(w, h) {
  if (!mlbDimEl) return;
  if (w > 0 && h > 0) {
    mlbDimEl.textContent = '· ' + Math.round(w) + '×' + Math.round(h);
    mlbDimEl.hidden = false;
  } else {
    mlbDimEl.hidden = true;
  }
}

var mlbThreadKey = '';
var mlbStripSource = null;
var mlbStripEntries = new Map();
var mlbStripActive = null;

function createMlbThumb(item) {
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'fp-mlb-thumb';
  var thumbUrl = item.thumbSrc || (item.kind === 'image' ? item.src : '');
  if (thumbUrl) {
    var tImg = document.createElement('img');
    tImg.alt = '';
    tImg.loading = 'lazy';
    tImg.decoding = 'async';
    tImg.referrerPolicy = 'no-referrer';
    tImg.src = thumbUrl;
    btn.appendChild(tImg);
  }
  if (item.kind === 'video' || item.kind === 'youtube' || item.kind === 'embed') {
    var badge = document.createElement('span');
    badge.className = 'fp-mlb-thumb-badge';
    badge.textContent = '▶';
    btn.appendChild(badge);
  }
  var entry = { button: btn, index: 0 };
  btn.addEventListener('click', function () {
    if (entry.index === mlbIndex) return;
    mlbIndex = entry.index;
    renderMlbItem();
  });
  return entry;
}

function renderMlbStrip() {
  if (!mlbStripEl) return;
  if (mlbItems.length <= 1) {
    mlbStripEl.hidden = true;
    mlbStripEl.innerHTML = '';
    mlbStripSource = mlbStripActive = null;
    mlbStripEntries.clear();
    return;
  }
  mlbStripEl.hidden = false;
  // При перелистывании меняется только выбранная кнопка. Галерея может
  // подгрузить ещё одну страницу перед уже открытым изображением.
  if (mlbStripSource !== mlbItems) {
    var next = new Map();
    var occurrences = new Map();
    mlbItems.forEach(function (item, idx) {
      var media = JSON.stringify([item.postNumber, item.kind, item.thumbSrc || item.src]);
      var count = occurrences.get(media) || 0;
      occurrences.set(media, count + 1);
      var key = media + ':' + count;
      var entry = mlbStripEntries.get(key) || createMlbThumb(item);
      entry.index = idx;
      entry.button.title = item.alt || ('Медиа #' + (idx + 1));
      next.set(key, entry);
      var current = mlbStripEl.children[idx];
      if (current !== entry.button) mlbStripEl.insertBefore(entry.button, current || null);
    });
    mlbStripEntries.forEach(function (entry, key) {
      if (!next.has(key)) entry.button.remove();
    });
    mlbStripSource = mlbItems;
    mlbStripEntries = next;
  }
  var activeThumb = mlbStripEl.children[mlbIndex];
  if (mlbStripActive !== activeThumb) {
    mlbStripActive?.classList.remove('is-active');
    activeThumb?.classList.add('is-active');
    mlbStripActive = activeThumb;
  }
  if (activeThumb && typeof activeThumb.scrollIntoView === 'function') {
    activeThumb.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }
}

function syncMlbNavigation() {
  if (mlbCounterEl) mlbCounterEl.textContent = (mlbIndex + 1) + ' / ' + mlbItems.length;
  if (mlbPrevBtn) mlbPrevBtn.hidden = mlbItems.length <= 1;
  if (mlbNextBtn) mlbNextBtn.hidden = mlbItems.length <= 1;
}

// Ошибка может прийти как от картинки, так и от скачивания до её загрузки.
// Меняем адреса только у активного смайла, не затрагивая оригиналы галереи.
function useMlbEmoteThumbnail(item) {
  if (!item.sevenTvCaption || !item.thumbSrc || mlbItems[mlbIndex] !== item || !mlbActiveMediaEl) return false;
  item.src = item.thumbSrc;
  if (mlbActiveMediaEl.src !== item.src) mlbActiveMediaEl.src = item.src;
  if (mlbOrigLink) mlbOrigLink.href = item.src;
  return true;
}

function renderMlbItem() {
  if (!mlbItems.length || mlbIndex < 0 || mlbIndex >= mlbItems.length) return;
  var item = mlbItems[mlbIndex];
  stopMlbActivePlayback();
  mlbNaturalW = 0;
  mlbNaturalH = 0;
  updateMlbDimLabel(0, 0);
  resetMlbTransform(false);

  mediaLightbox.classList.toggle('fp-7tv-viewing', !!item.sevenTvCaption);
  if (mlbAuthorEl) {
    mlbAuthorEl.textContent = item.sevenTvCaption || (item.author ? '@' + String(item.author).replace(/^@+/, '') : '');
    mlbAuthorEl.title = item.sevenTvCaption || '';
  }
  var hasPost = Number(item.postNumber) > 0;
  if (mlbPostSepEl) mlbPostSepEl.hidden = !hasPost;
  if (mlbPostEl) {
    mlbPostEl.hidden = !hasPost;
    mlbPostEl.textContent = hasPost ? '#' + item.postNumber : '';
  }
  syncMlbNavigation();
  if (mlbJumpBtn) {
    mlbJumpBtn.hidden = !hasPost;
    mlbJumpBtn.textContent = hasPost ? 'К посту #' + item.postNumber : '';
  }
  var origUrl = item.href || (/^https?:\/\//i.test(item.src) ? item.src : '');
  if (mlbOrigLink) {
    if (origUrl) {
      mlbOrigLink.href = origUrl;
      mlbOrigLink.hidden = false;
    } else {
      mlbOrigLink.removeAttribute('href');
      mlbOrigLink.hidden = true;
    }
  }
  if (mlbDownloadBtn) {
    mlbDownloadBtn.hidden = item.kind === 'youtube' || item.kind === 'embed';
    mlbDownloadBtn.textContent = 'Скачать';
  }

  if (item.kind === 'video') {
    var vid = document.createElement('video');
    vid.className = 'fp-mlb-media';
    vid.controls = true;
    vid.autoplay = true;
    vid.playsInline = true;
    if (item.loop) vid.loop = true;
    if (item.muted) vid.muted = true;
    if (item.poster) vid.poster = item.poster;
    vid.src = item.src;
    mlbActiveMediaEl = vid;
    recomputeMlbMetrics();
    vid.addEventListener('loadedmetadata', function () {
      mlbNaturalW = Number(vid.videoWidth) || 640;
      mlbNaturalH = Number(vid.videoHeight) || 360;
      updateMlbDimLabel(mlbNaturalW, mlbNaturalH);
      recomputeMlbMetrics();
    });
    if (mlbCanvasEl) mlbCanvasEl.appendChild(vid);
  } else if (item.kind === 'youtube' || item.kind === 'embed') {
    var ifr = document.createElement('iframe');
    ifr.className = 'fp-mlb-media fp-mlb-embed';
    ifr.src = item.src;
    ifr.allowFullscreen = true;
    ifr.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture');
    ifr.title = item.alt || 'Видео';
    mlbActiveMediaEl = ifr;
    recomputeMlbMetrics();
    if (mlbCanvasEl) mlbCanvasEl.appendChild(ifr);
  } else {
    var img = document.createElement('img');
    img.className = 'fp-mlb-media';
    img.alt = item.alt || ('Изображение #' + (mlbIndex + 1));
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.draggable = false;
    if (item.sevenTvCaption) mlbEmoteController = new AbortController();
    mlbActiveMediaEl = img;
    if (item.domEl && item.domEl.naturalWidth > 0) {
      mlbNaturalW = item.domEl.naturalWidth;
      mlbNaturalH = item.domEl.naturalHeight;
      updateMlbDimLabel(mlbNaturalW, mlbNaturalH);
    }
    recomputeMlbMetrics();
    img.addEventListener('load', function () {
      if (mlbActiveMediaEl !== img) return;
      mlbNaturalW = Number(img.naturalWidth) || mlbNaturalW;
      mlbNaturalH = Number(img.naturalHeight) || mlbNaturalH;
      updateMlbDimLabel(mlbNaturalW, mlbNaturalH);
      recomputeMlbMetrics();
    });
    img.addEventListener('error', function () {
      if (mlbActiveMediaEl !== img || !item.thumbSrc || img.src === item.thumbSrc) return;
      if (!useMlbEmoteThumbnail(item)) img.src = item.thumbSrc;
    });
    img.src = item.src;
    if (mlbCanvasEl) mlbCanvasEl.appendChild(img);
  }

  renderMlbStrip();
}

function openMediaLightbox(items, initialIdx) {
  if (!isForumPlusActive() || settings.ui.mediaLightboxEnabled === false) return;
  var list = Array.isArray(items) ? items.filter(function (it) {
    return it && it.src && (!it.sevenTvCaption || settings.ui.sevenTvEnabled);
  }) : [];
  if (!list.length) return;
  // Запоминаем страницу открытия. У картинки из превью может быть своя целевая тема.
  mlbThreadKey = core.extractThreadKeyFromPath(window.location.pathname);
  mlbItems = list;
  mlbIndex = Math.max(0, Math.min(list.length - 1, Number(initialIdx) || 0));
  applyExtensionThemeAttrs();
  markFeatureSeen('f-media-lightbox');
  mediaLightbox.hidden = false;
  renderMlbItem();
}

function closeMediaLightbox() {
  if (mediaLightbox.hidden) return;
  mediaLightbox.hidden = true;
  mlbThreadKey = '';
  mlbPointers.clear();
  mlbDragOrigin = null;
  mlbPinchOrigin = null;
  mlbDownTarget = null;
  mlbCapturedPointerId = null;
  stopMlbActivePlayback();
  galleryLightboxItems = null;
  mlbItems = [];
  mlbIndex = -1;
  renderMlbStrip();
}

openMediaLightboxHook = openMediaLightbox;
closeSevenTvMediaHook = function () {
  if (mlbItems[mlbIndex]?.sevenTvCaption) closeMediaLightbox();
};
window.__FPP_OPEN_LIGHTBOX__ = openMediaLightbox;
