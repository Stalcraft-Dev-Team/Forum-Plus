// @ts-nocheck
// Цикл анимации до двух эффектов одновременно и синхронизация с настройками (`startAmbientAnimation`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function startAmbientAnimation() {
  var canvasModes = getActiveAmbientEffectsList().filter(isCanvasAmbientMode);
  if (ambientRaf || document.hidden || canvasModes.length === 0) {
    return;
  }
  var canvas = ensureAmbientCanvas();
  if (!canvas || !ambientCtx) return;

  var rainInterval = 1000 / 60;
  var lastAmbientFrame = null;
  var nextRainFrame = 0;
  var lastRainFrame = null;
  var lastRainPool = null;
  var wasRainLimited = false;
  var rainLayer = null;
  var rainLayerCtx = null;

  var step = function (now) {
    var activeModes = getActiveAmbientEffectsList();
    var curCanvasModes = activeModes.filter(isCanvasAmbientMode);
    if (curCanvasModes.length === 0 || document.hidden) {
      ambientRaf = 0;
      return;
    }
    if (!canvas.isConnected) {
      canvas = ensureAmbientCanvas();
      if (!canvas || !ambientCtx) {
        ambientRaf = 0;
        return;
      }
    }
    ambientRaf = window.requestAnimationFrame(step);
    resizeAmbientCanvas();

    var rainPool = ambientPools.rain || null;
    var rainLimited = Boolean(rainPool && settings.ui.rainFps === '60');
    if (rainPool !== lastRainPool || rainLimited !== wasRainLimited) {
      nextRainFrame = 0;
      if (rainPool !== lastRainPool) lastRainFrame = null;
      lastRainPool = rainPool;
      wasRainLimited = rainLimited;
    }
    var drawRain = rainPool && (!rainLimited || now + 0.25 >= nextRainFrame);
    var otherEffects = curCanvasModes.length > 1;
    if (rainLimited && !otherEffects && !drawRain) return;

    var w = canvas.width;
    var h = canvas.height;
    var intensityAlpha = (settings.ui.ambientIntensity || 60) / 100;
    // Particle velocities are defined at 60 Hz. Rain has its own optional frame limiter.
    var ambientFrameScale = lastAmbientFrame === null ? 1 : Math.min(Math.max(0, now - lastAmbientFrame) / rainInterval, 3);
    lastAmbientFrame = now;
    var rainCtx = ambientCtx;
    if (rainLimited && otherEffects) {
      // Retain the last rain frame while the second canvas effect keeps its own cadence.
      if (!rainLayer) {
        rainLayer = document.createElement('canvas');
        rainLayerCtx = rainLayer.getContext('2d');
      }
      if (rainLayerCtx) {
        if (rainLayer.width !== w || rainLayer.height !== h) {
          rainLayer.width = w;
          rainLayer.height = h;
          drawRain = true;
        }
        rainCtx = rainLayerCtx;
      }
    } else {
      rainLayer = null;
      rainLayerCtx = null;
    }

    ambientCtx.clearRect(0, 0, w, h);
    for (var i = 0; i < curCanvasModes.length; i++) {
      var mode = curCanvasModes[i];
      if (mode !== 'rain') {
        renderAmbientEffectPool(ambientCtx, mode, ambientPools[mode], w, h, intensityAlpha, ambientFrameScale);
        continue;
      }
      if (drawRain || !rainLayerCtx) {
        var frameScale = lastRainFrame === null ? 1 : Math.min((now - lastRainFrame) / rainInterval, 3);
        lastRainFrame = now;
        nextRainFrame = nextRainFrame && now - nextRainFrame < rainInterval
          ? nextRainFrame + rainInterval
          : now + rainInterval;
        var glassRects = activeModes.includes('liquid-glass')
          ? collectLiquidGlassCardRects(canvas, getSandboxCanvasEl())
          : null;
        if (rainLayerCtx) rainCtx.clearRect(0, 0, w, h);
        stepAndDrawRainPool(rainCtx, rainPool, w, h, intensityAlpha, glassRects, frameScale);
      }
      if (rainLayerCtx) ambientCtx.drawImage(rainLayer, 0, 0);
    }
  };
  ambientRaf = window.requestAnimationFrame(step);
}

function syncAmbientEffects() {
  var root = document.documentElement;
  if (!root) return;
  var ui = settings.ui;
  var modes = getActiveAmbientEffectsList(ui);
  var isLiquid = modes.indexOf('liquid-glass') !== -1;
  var isAurora = modes.indexOf('aurora') !== -1;
  var canvasModes = modes.filter(isCanvasAmbientMode);
  var isCanvas = canvasModes.length > 0;
  var intensityRatio = (ui.ambientIntensity || 60) / 100;

  // Вкладка могла загрузиться в фоне или получить настройки из соседней вкладки.
  root.classList.toggle('fp-tab-hidden', document.hidden && isForumPlusActive());
  root.classList.toggle('fp-ambient-liquid-glass', isLiquid);
  root.classList.toggle('fp-ambient-liquid-glass-light', isLiquid && ui.liquidGlassMode === 'light');
  root.classList.toggle('fp-ambient-aurora', isAurora);
  root.classList.toggle('fp-ambient-rain', modes.indexOf('rain') !== -1);
  root.style.setProperty('--fp-lg-opacity', String((0.32 + intensityRatio * 0.62).toFixed(2)));
  root.style.setProperty('--fp-aurora-opacity', String((0.42 + intensityRatio * 0.52).toFixed(2)));

  if (isLiquid) {
    var lgEl = ensureLiquidGlassEl();
    if (lgEl) lgEl.classList.add('is-active');
  } else if (ambientLiquidEl) {
    ambientLiquidEl.classList.remove('is-active');
  }
  syncLiquidNavigation();
  syncLiquidRefraction(isLiquid && ui.liquidGlassMode !== 'light' ? ambientLiquidEl : null, intensityRatio);

  if (isAurora) {
    var auEl = ensureAuroraEl();
    if (auEl) auEl.classList.add('is-active');
  } else if (ambientAuroraEl) {
    ambientAuroraEl.classList.remove('is-active');
  }

  if (isCanvas) {
    var c = ensureAmbientCanvas();
    if (c) c.classList.add('is-active');
    syncAmbientPoolsForCanvas(c ? c.width : window.innerWidth, c ? c.height : window.innerHeight, false);
    startAmbientAnimation();
  } else {
    stopAmbientAnimation();
    activeAmbientModesKey = '';
    ambientPools = {};
    if (ambientCanvas) {
      ambientCanvas.classList.remove('is-active');
      if (ambientCtx) {
        ambientCtx.clearRect(0, 0, ambientCanvas.width, ambientCanvas.height);
      }
    }
  }
}

document.addEventListener('visibilitychange', function () {
  document.documentElement.classList.toggle('fp-tab-hidden', document.hidden && isForumPlusActive());
  syncLiquidRefractionVisibility();
  if (document.hidden) {
    stopSnowAnimation();
    stopAmbientAnimation();
  } else {
    if (isForumPlusActive() && settings.ui.newYearMode && settings.ui.newYearSnow) {
      startSnowAnimation();
    }
    if (isForumPlusActive() && getActiveAmbientEffectsList().some(isCanvasAmbientMode)) {
      startAmbientAnimation();
    }
  }
});

window.addEventListener('resize', function () {
  ambientGlassRectsTs = 0;
  if (settings.ui.newYearMode && settings.ui.newYearSnow) {
    resizeSnowCanvas();
  }
  if (getActiveAmbientEffectsList().some(isCanvasAmbientMode)) {
    resizeAmbientCanvas();
  }
});
