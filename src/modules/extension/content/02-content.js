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

  function stopSnowAnimation() {
    if (nySnowRaf) {
      window.cancelAnimationFrame(nySnowRaf);
      nySnowRaf = 0;
    }
  }

  function ensureNewYearGarland() {
    var sandboxCanvas = getSandboxCanvasEl();
    var parent = sandboxCanvas || document.documentElement;
    if (!parent) return null;
    if (!nyGarlandEl) {
      nyGarlandEl = document.getElementById('forumplus-ny-garland');
    }
    if (!nyGarlandEl) {
      nyGarlandEl = document.createElement('div');
      nyGarlandEl.id = 'forumplus-ny-garland';
      nyGarlandEl.setAttribute('aria-hidden', 'true');
      var bulbCount = 22;
      for (var i = 0; i < bulbCount; i++) {
        var bulb = document.createElement('span');
        bulb.className = 'fp-ny-bulb';
        nyGarlandEl.appendChild(bulb);
      }
    }
    nyGarlandEl.classList.toggle('is-sandbox-garland', Boolean(sandboxCanvas));
    if (sandboxCanvas) {
      if (nyGarlandEl.parentElement !== sandboxCanvas) {
        sandboxCanvas.appendChild(nyGarlandEl);
      }
    } else if (nyGarlandEl.parentElement !== document.documentElement) {
      document.documentElement.appendChild(nyGarlandEl);
    }
    return nyGarlandEl;
  }

  function resizeSnowCanvas() {
    if (!nySnowCanvas) return;
    var sandboxCanvas = getSandboxCanvasEl();
    var w = sandboxCanvas ? sandboxCanvas.clientWidth : window.innerWidth;
    var h = sandboxCanvas ? sandboxCanvas.clientHeight : window.innerHeight;
    w = Math.max(160, w || 320);
    h = Math.max(160, h || 320);
    if (nySnowCanvas.width !== w || nySnowCanvas.height !== h) {
      nySnowCanvas.width = w;
      nySnowCanvas.height = h;
      var targetCount = sandboxCanvas ? 42 : 68;
      if (nyFlakes.length === 0) {
        for (var i = 0; i < targetCount; i++) {
          nyFlakes.push({
            x: Math.random() * w,
            y: Math.random() * h,
            r: 1.1 + Math.random() * 2.4,
            vy: 0.45 + Math.random() * 1.15,
            vx: (Math.random() - 0.5) * 0.45,
            phase: Math.random() * Math.PI * 2,
            alpha: 0.35 + Math.random() * 0.55
          });
        }
      }
    }
  }

  function ensureSnowCanvas() {
    var sandboxCanvas = getSandboxCanvasEl();
    var parent = sandboxCanvas || document.documentElement;
    if (!parent) return null;
    if (!nySnowCanvas) {
      nySnowCanvas = document.getElementById('forumplus-ny-snow');
    }
    if (!nySnowCanvas) {
      nySnowCanvas = document.createElement('canvas');
      nySnowCanvas.id = 'forumplus-ny-snow';
      nySnowCanvas.setAttribute('aria-hidden', 'true');
    }
    nySnowCanvas.classList.toggle('is-sandbox-snow', Boolean(sandboxCanvas));
    if (sandboxCanvas) {
      if (nySnowCanvas.parentElement !== sandboxCanvas) {
        sandboxCanvas.insertBefore(nySnowCanvas, sandboxCanvas.firstChild ? sandboxCanvas.firstChild.nextSibling : null);
      }
      if (!nyResizeObserver && typeof ResizeObserver === 'function') {
        nyResizeObserver = new ResizeObserver(function () {
          resizeSnowCanvas();
        });
        nyResizeObserver.observe(sandboxCanvas);
      }
    } else if (nySnowCanvas.parentElement !== document.documentElement) {
      document.documentElement.appendChild(nySnowCanvas);
    }
    if (!nySnowCtx) {
      nySnowCtx = nySnowCanvas.getContext('2d');
    }
    resizeSnowCanvas();
    return nySnowCanvas;
  }

  function startSnowAnimation() {
    if (nySnowRaf || document.hidden) return;
    var canvas = ensureSnowCanvas();
    if (!canvas || !nySnowCtx) return;

    var step = function () {
      if (!settings.enabled || !settings.ui.newYearMode || !settings.ui.newYearSnow || document.hidden) {
        nySnowRaf = 0;
        return;
      }
      resizeSnowCanvas();
      var w = canvas.width;
      var h = canvas.height;
      nySnowCtx.clearRect(0, 0, w, h);
      for (var i = 0; i < nyFlakes.length; i++) {
        var f = nyFlakes[i];
        f.phase += 0.018;
        f.y += f.vy;
        f.x += f.vx + Math.sin(f.phase) * 0.3;
        if (f.y > h + 6) {
          f.y = -6;
          f.x = Math.random() * w;
        }
        if (f.x > w + 6) f.x = -6;
        if (f.x < -6) f.x = w + 6;
        nySnowCtx.beginPath();
        nySnowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        nySnowCtx.fillStyle = 'rgba(226, 244, 255, ' + f.alpha + ')';
        nySnowCtx.fill();
      }
      nySnowRaf = window.requestAnimationFrame(step);
    };
    nySnowRaf = window.requestAnimationFrame(step);
  }

  function syncNewYearEffects() {
    var root = document.documentElement;
    if (!root) return;
    var ui = settings.ui;
