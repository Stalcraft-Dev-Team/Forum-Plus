// @ts-nocheck
// Новогодний режим: снегопад, гирлянда, морозное свечение (`syncNewYearEffects`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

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

  var snowFrameInterval = 1000 / 60;
  var lastFrameAt = 0;
  var step = function (now) {
    if (!settings.enabled || !settings.ui.newYearMode || !settings.ui.newYearSnow || document.hidden) {
      nySnowRaf = 0;
      return;
    }
    // Скорость зависит от времени кадра, а не от числа кадров: при прокрутке и просадках FPS
    // снег не ускоряется и не замедляется. Ограничиваем шаг, чтобы после паузы хлопья не прыгали.
    var frameScale = lastFrameAt ? Math.min(Math.max((now - lastFrameAt) / snowFrameInterval, 0), 3) : 1;
    lastFrameAt = now;
    resizeSnowCanvas();
    var w = canvas.width;
    var h = canvas.height;
    nySnowCtx.clearRect(0, 0, w, h);
    for (var i = 0; i < nyFlakes.length; i++) {
      var f = nyFlakes[i];
      f.phase += 0.018 * frameScale;
      f.y += f.vy * frameScale;
      f.x += (f.vx + Math.sin(f.phase) * 0.3) * frameScale;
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
