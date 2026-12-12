// @ts-nocheck
// Слои эффектов окружения: Liquid Glass, Aurora и canvas частиц (`ensureAmbientCanvas`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var ambientPoolWidth = 0;
var ambientPoolHeight = 0;
var ambientPoolResizeTimer = null;

function stopAmbientAnimation() {
  clearTimeout(ambientPoolResizeTimer);
  ambientPoolResizeTimer = null;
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
    var wallpaper = bgInRoot && bgInRoot.parentElement === parent ? bgInRoot : null;
    if (ambientLiquidEl.parentElement !== parent || (wallpaper && ambientLiquidEl.previousElementSibling !== wallpaper)) {
      parent.insertBefore(ambientLiquidEl, wallpaper ? wallpaper.nextSibling : document.body);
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
    var reusedPool = false;
    for (var i = 0; i < modes.length; i++) {
      var m = modes[i];
      if (!forceRebuild && activeAmbientIntensity === intensity && ambientPools[m]) {
        nextPools[m] = ambientPools[m];
        reusedPool = true;
      } else if (typeof createAmbientEffectPool === 'function') {
        nextPools[m] = createAmbientEffectPool(m, w, h, mult, sandbox);
      }
    }
    if (!reusedPool) {
      ambientPoolWidth = w;
      ambientPoolHeight = h;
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
  syncAmbientPoolsForCanvas(w, h, false);

  // Keep drawing during a resize and rebuild the pools once the dimensions settle.
  var needsPoolResize = activeAmbientModesKey && (ambientPoolWidth !== w || ambientPoolHeight !== h);
  if (ambientPoolResizeTimer !== null && (sizeChanged || !needsPoolResize)) {
    clearTimeout(ambientPoolResizeTimer);
    ambientPoolResizeTimer = null;
  }
  if (needsPoolResize && ambientPoolResizeTimer === null) {
    ambientPoolResizeTimer = setTimeout(function () {
      ambientPoolResizeTimer = null;
      syncAmbientPoolsForCanvas(w, h, true);
    }, 120);
  }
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
