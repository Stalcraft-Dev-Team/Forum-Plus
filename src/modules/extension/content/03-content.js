    var nyActive = Boolean(isForumPlusActive() && ui.newYearMode);

    root.classList.toggle('fp-new-year-mode', nyActive);
    root.classList.toggle('fp-ny-glow', nyActive && Boolean(ui.newYearGlow));

    if (nyActive && ui.newYearGarland) {
      var g = ensureNewYearGarland();
      if (g) g.classList.add('is-active');
    } else if (nyGarlandEl) {
      nyGarlandEl.classList.remove('is-active');
    }

    if (nyActive && ui.newYearSnow) {
      var c = ensureSnowCanvas();
      if (c) c.classList.add('is-active');
      startSnowAnimation();
    } else {
      stopSnowAnimation();
      if (nySnowCanvas) {
        nySnowCanvas.classList.remove('is-active');
        if (nySnowCtx) {
          nySnowCtx.clearRect(0, 0, nySnowCanvas.width, nySnowCanvas.height);
        }
      }
    }
  }

  function stopAmbientAnimation() {
    if (ambientRaf) {
      window.cancelAnimationFrame(ambientRaf);
      ambientRaf = 0;
    }
  }

  function getActiveAmbientEffectsList(uiOverride) {
    if (!isForumPlusActive()) {
      return [];
    }
    var ui = uiOverride || settings.ui || {};
    if (typeof core.normalizeAmbientEffectsList === 'function') {
      return core.normalizeAmbientEffectsList(ui.ambientEffects, ui.ambientEffect);
    }
    var single = ui.ambientEffect || 'none';
    return single && single !== 'none' ? [single] : [];
  }

  function ensureLiquidGlassEl() {
    var sandboxCanvas = getSandboxCanvasEl();
    var parent = sandboxCanvas || document.documentElement;
    if (!parent) return null;
    if (!ambientLiquidEl) {
      ambientLiquidEl = document.getElementById('forumplus-liquid-glass');
    }
    if (!ambientLiquidEl) {
      ambientLiquidEl = document.createElement('div');
      ambientLiquidEl.id = 'forumplus-liquid-glass';
      ambientLiquidEl.setAttribute('aria-hidden', 'true');
      var sheen = document.createElement('div');
      sheen.className = 'fp-lg-caustic';
      ambientLiquidEl.appendChild(sheen);
      var sheen2 = document.createElement('div');
      sheen2.className = 'fp-lg-caustic fp-lg-caustic--2';
      ambientLiquidEl.appendChild(sheen2);
    } else {
      ambientLiquidEl.querySelectorAll('.fp-lg-blob').forEach(function (el) { el.remove(); });
    }
    ambientLiquidEl.classList.toggle('is-sandbox-ambient', Boolean(sandboxCanvas));
    if (sandboxCanvas) {
      var bgInSandbox = sandboxCanvas.querySelector('#forumplus-bg-layer');
      var targetNext = bgInSandbox ? bgInSandbox.nextSibling : sandboxCanvas.firstChild;
      if (ambientLiquidEl.parentElement !== sandboxCanvas || (bgInSandbox && ambientLiquidEl.previousElementSibling !== bgInSandbox)) {
        sandboxCanvas.insertBefore(ambientLiquidEl, targetNext);
      }
    } else {
      var bgInRoot = document.getElementById('forumplus-bg-layer');
      var anchorNode = bgInRoot && bgInRoot.parentElement === document.documentElement ? bgInRoot.nextSibling : (document.body || null);
      if (ambientLiquidEl.parentElement !== document.documentElement) {
        document.documentElement.insertBefore(ambientLiquidEl, anchorNode);
      }
    }
    return ambientLiquidEl;
  }

  function ensureAuroraEl() {
    var sandboxCanvas = getSandboxCanvasEl();
    var parent = sandboxCanvas || document.documentElement;
    if (!parent) return null;
    if (!ambientAuroraEl) {
      ambientAuroraEl = document.getElementById('forumplus-aurora');
    }
    if (!ambientAuroraEl) {
      ambientAuroraEl = document.createElement('div');
      ambientAuroraEl.id = 'forumplus-aurora';
      ambientAuroraEl.setAttribute('aria-hidden', 'true');
      for (var i = 1; i <= 3; i++) {
        var band = document.createElement('div');
        band.className = 'fp-aurora-band fp-aurora-band--' + i;
        ambientAuroraEl.appendChild(band);
      }
    }
    ambientAuroraEl.classList.toggle('is-sandbox-ambient', Boolean(sandboxCanvas));
    if (sandboxCanvas) {
      var bgSandbox = sandboxCanvas.querySelector('#forumplus-bg-layer');
      var nextSandboxNode = bgSandbox ? bgSandbox.nextSibling : sandboxCanvas.firstChild;
      if (ambientAuroraEl.parentElement !== sandboxCanvas || (bgSandbox && ambientAuroraEl.previousElementSibling !== bgSandbox)) {
        sandboxCanvas.insertBefore(ambientAuroraEl, nextSandboxNode);
      }
    } else {
      var bgRoot = document.getElementById('forumplus-bg-layer');
      var rootAnchor = bgRoot && bgRoot.parentElement === document.documentElement ? bgRoot.nextSibling : (document.body || null);
      if (ambientAuroraEl.parentElement !== document.documentElement) {
        document.documentElement.insertBefore(ambientAuroraEl, rootAnchor);
      }
    }
    return ambientAuroraEl;
  }

  function isCanvasAmbientMode(mode) {
    return (
      mode === 'sakura' ||
      mode === 'snow' ||
      mode === 'fireflies' ||
      mode === 'rain' ||
      mode === 'sparks' ||
      mode === 'stars' ||
      mode === 'leaves' ||
      mode === 'bubbles'
    );
  }

  function syncAmbientPoolsForCanvas(w, h, forceRebuild) {
    var modes = getActiveAmbientEffectsList().filter(isCanvasAmbientMode);
    var modesKey = modes.join('+');
    var intensity = settings.ui.ambientIntensity || 60;
    var sandbox = Boolean(getSandboxCanvasEl());
    var mult = Math.max(0.28, intensity / 100);
    if (forceRebuild || activeAmbientModesKey !== modesKey || activeAmbientIntensity !== intensity) {
      var nextPools = {};
      for (var i = 0; i < modes.length; i++) {
        var m = modes[i];
        if (!forceRebuild && activeAmbientIntensity === intensity && ambientPools[m]) {
          nextPools[m] = ambientPools[m];
        } else if (typeof createAmbientEffectPool === 'function') {
          nextPools[m] = createAmbientEffectPool(m, w, h, mult, sandbox);
        }
      }
      ambientPools = nextPools;
      activeAmbientModesKey = modesKey;
      activeAmbientIntensity = intensity;
    }
  }

  function resizeAmbientCanvas() {
    if (!ambientCanvas) return;
    var sandboxCanvas = getSandboxCanvasEl();
    var w = sandboxCanvas ? sandboxCanvas.clientWidth : window.innerWidth;
    var h = sandboxCanvas ? sandboxCanvas.clientHeight : window.innerHeight;
    w = Math.max(160, w || 320);
    h = Math.max(160, h || 320);
    var sizeChanged = ambientCanvas.width !== w || ambientCanvas.height !== h;
    if (sizeChanged) {
      ambientCanvas.width = w;
      ambientCanvas.height = h;
      ambientGlassRectsTs = 0;
    }
    syncAmbientPoolsForCanvas(w, h, sizeChanged);
  }

  function ensureAmbientCanvas() {
    var sandboxCanvas = getSandboxCanvasEl();
    var parent = sandboxCanvas || document.documentElement;
    if (!parent) return null;
    if (!ambientCanvas) {
      ambientCanvas = document.getElementById('forumplus-ambient-canvas');
    }
    if (!ambientCanvas) {
      ambientCanvas = document.createElement('canvas');
      ambientCanvas.id = 'forumplus-ambient-canvas';
      ambientCanvas.setAttribute('aria-hidden', 'true');
    }
    ambientCanvas.classList.toggle('is-sandbox-ambient', Boolean(sandboxCanvas));
    if (sandboxCanvas) {
      if (ambientCanvas.parentElement !== sandboxCanvas) {
        sandboxCanvas.insertBefore(ambientCanvas, sandboxCanvas.firstChild ? sandboxCanvas.firstChild.nextSibling : null);
      }
      if (!ambientResizeObserver && typeof ResizeObserver === 'function') {
        ambientResizeObserver = new ResizeObserver(function () {
          resizeAmbientCanvas();
        });
        ambientResizeObserver.observe(sandboxCanvas);
      }
    } else if (ambientCanvas.parentElement !== document.documentElement) {
      document.documentElement.appendChild(ambientCanvas);
    }
    if (!ambientCtx) {
      ambientCtx = ambientCanvas.getContext('2d');
    }
    resizeAmbientCanvas();
    return ambientCanvas;
  }
