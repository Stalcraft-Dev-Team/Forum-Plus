// @ts-nocheck
// Слой фоновой картинки и подгрузка шрифтов каталога (`syncBackgroundLayer`, `syncInstalledCatalogFonts`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function ensureBackgroundLayer() {
  var sandboxCanvas = getSandboxCanvasEl();
  var targetParent = sandboxCanvas || document.documentElement;
  if (!targetParent) {
    return null;
  }

  if (!bgLayerEl) {
    bgLayerEl = document.getElementById('forumplus-bg-layer');
  }
  if (!bgLayerEl) {
    bgLayerEl = document.createElement('div');
    bgLayerEl.id = 'forumplus-bg-layer';
    bgLayerEl.setAttribute('aria-hidden', 'true');
    var img = document.createElement('img');
    img.className = 'fp-bg-img';
    img.alt = '';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('load', function () {
      var panelStatus = document.querySelector('#exbo-qr-theme-panel [data-status]');
      if (panelStatus && img.getAttribute('src') && (panelStatus.textContent.indexOf('Не удалось') !== -1 || panelStatus.textContent.indexOf('Укажите ссылку') !== -1)) {
        panelStatus.textContent = 'Фоновая картинка загружена';
      }
    });
    img.addEventListener('error', function () {
      var panelStatus = document.querySelector('#exbo-qr-theme-panel [data-status]');
      if (panelStatus && img.getAttribute('src')) {
        panelStatus.textContent = 'Не удалось загрузить картинку по ссылке — выберите файл или другую ссылку';
      }
    });
    var dim = document.createElement('div');
    dim.className = 'fp-bg-dim';
    bgLayerEl.append(img, dim);
    bgImgEl = img;
  } else if (!bgImgEl) {
    bgImgEl = bgLayerEl.querySelector('.fp-bg-img');
  }

  bgLayerEl.classList.toggle('is-sandbox-bg', Boolean(sandboxCanvas));
  if (sandboxCanvas) {
    if (bgLayerEl.parentElement !== sandboxCanvas) {
      sandboxCanvas.insertBefore(bgLayerEl, sandboxCanvas.firstChild);
    }
  } else if (bgLayerEl.parentElement !== document.documentElement) {
    document.documentElement.insertBefore(bgLayerEl, document.body || null);
  }
  return bgLayerEl;
}

function syncBackgroundLayer() {
  var root = document.documentElement;
  if (!root) {
    return;
  }
  var ui = settings.ui;
  var cleanUrl = isForumPlusActive() && ui.bgImageEnabled ? core.normalizeBackgroundUrl(ui.bgImageUrl) : '';
  var active = Boolean(cleanUrl);

  root.classList.toggle('exbo-qr-bg-image', active);

  if (active) {
    root.style.setProperty('--exbo-qr-bg-dim', String((ui.bgImageDim / 100).toFixed(2)));
    root.style.setProperty('--exbo-qr-bg-blur', ui.bgImageBlur + 'px');
    var layer = ensureBackgroundLayer();
    if (layer) {
      layer.classList.add('is-active');
      if (bgImgEl && bgImgEl.dataset.fpSrc !== cleanUrl) {
        bgImgEl.dataset.fpSrc = cleanUrl;
        bgImgEl.src = cleanUrl;
      }
    }
  } else {
    root.style.removeProperty('--exbo-qr-bg-dim');
    root.style.removeProperty('--exbo-qr-bg-blur');
    if (bgLayerEl) {
      bgLayerEl.classList.remove('is-active');
    }
    if (bgImgEl && bgImgEl.dataset.fpSrc) {
      bgImgEl.dataset.fpSrc = '';
      bgImgEl.removeAttribute('src');
    }
  }
}

function ensureCatalogFontLoaded(fontId) {
  if (!fontId || typeof core.getCatalogFontUrl !== 'function') {
    return;
  }
  var url = core.getCatalogFontUrl(fontId);
  if (!url || !document.head) {
    return;
  }
  var existing = document.head.querySelector('link[data-fp-font-link="' + fontId + '"]');
  if (existing) {
    return;
  }
  var link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = url;
  link.setAttribute('data-fp-font-link', fontId);
  document.head.appendChild(link);
}

function unloadCatalogFont(fontId) {
  catalogPreviewLoadedSet.delete(fontId);
  if (!document.head) return;
  var existing = document.head.querySelector('link[data-fp-font-link="' + fontId + '"]');
  if (existing) {
    existing.remove();
  }
}

function syncInstalledCatalogFonts() {
  var ui = settings.ui;
  var needed = new Set(Array.isArray(ui.installedCatalogFonts) ? ui.installedCatalogFonts : []);
  if (typeof core.getCatalogFontById === 'function' && core.getCatalogFontById(ui.postFontFamily)) {
    needed.add(ui.postFontFamily);
  }
  needed.forEach(function (id) {
    ensureCatalogFontLoaded(id);
  });
  if (document.head) {
    document.head.querySelectorAll('link[data-fp-font-link]').forEach(function (linkEl) {
      var id = linkEl.getAttribute('data-fp-font-link');
      if (id && !needed.has(id) && !catalogPreviewLoadedSet.has(id)) {
        linkEl.remove();
      }
    });
  }
}
