    // Messenger-Grade Fullscreen Media Lightbox (#forumplus-media-lightbox)
    var mediaLightbox = document.createElement('div');
    mediaLightbox.id = 'forumplus-media-lightbox';
    mediaLightbox.hidden = true;
    mediaLightbox.setAttribute('role', 'dialog');
    mediaLightbox.setAttribute('aria-modal', 'true');
    mediaLightbox.setAttribute('aria-label', 'Просмотр медиа Forum+');
    mediaLightbox.innerHTML = [
      '<div class="fp-mlb-top">',
      '  <div class="fp-mlb-meta">',
      '    <span class="fp-mlb-author" data-mlb-author>@author</span>',
      '    <span class="fp-mlb-sep" data-mlb-post-sep>·</span>',
      '    <span data-mlb-post>#1</span>',
      '    <span class="fp-mlb-sep">·</span>',
      '    <span data-mlb-counter>1 / 1</span>',
      '    <span class="fp-mlb-dim" data-mlb-dim hidden></span>',
      '  </div>',
      '  <div class="fp-mlb-actions">',
      '    <button type="button" class="fp-mlb-btn" data-mlb-jump hidden>К посту</button>',
      '    <button type="button" class="fp-mlb-btn" data-mlb-download>Скачать</button>',
      '    <a class="fp-mlb-btn" data-mlb-orig target="_blank" rel="noopener noreferrer">Оригинал ↗</a>',
      '    <button type="button" class="fp-mlb-btn is-close" data-mlb-close aria-label="Закрыть просмотр (Esc)">✕</button>',
      '  </div>',
      '</div>',
      '<div class="fp-mlb-stage" data-mlb-stage>',
      '  <button type="button" class="fp-mlb-nav is-prev" data-mlb-prev aria-label="Предыдущее медиа">‹</button>',
      '  <div class="fp-mlb-canvas" data-mlb-canvas></div>',
      '  <button type="button" class="fp-mlb-nav is-next" data-mlb-next aria-label="Следующее медиа">›</button>',
      '</div>',
      '<div class="fp-mlb-bottom">',
      '  <div class="fp-mlb-dock" data-mlb-dock>',
      '    <button type="button" class="fp-mlb-dock-btn" data-mlb-zoom-out title="Отдалить (−)">−</button>',
      '    <button type="button" class="fp-mlb-dock-btn is-accent" data-mlb-zoom-pct title="Нажмите для сброса масштаба">100%</button>',
      '    <button type="button" class="fp-mlb-dock-btn" data-mlb-zoom-in title="Приблизить (+)">+</button>',
      '    <span class="fp-mlb-dock-sep"></span>',
      '    <button type="button" class="fp-mlb-dock-btn" data-mlb-fit title="Подогнать по экрану (0)">По экрану</button>',
      '    <button type="button" class="fp-mlb-dock-btn" data-mlb-one-to-one title="Оригинальный размер пикселей (1)">1:1</button>',
      '    <span class="fp-mlb-dock-sep"></span>',
      '    <button type="button" class="fp-mlb-dock-btn" data-mlb-rot-left title="Повернуть влево на 90° (Shift+R)">↺</button>',
      '    <button type="button" class="fp-mlb-dock-btn" data-mlb-rot-right title="Повернуть вправо на 90° (R)">↻</button>',
      '    <button type="button" class="fp-mlb-dock-btn" data-mlb-reset title="Сбросить масштаб и поворот">Сброс</button>',
      '  </div>',
      '  <div class="fp-mlb-strip" data-mlb-strip hidden></div>',
      '</div>'
    ].join('\n');
    document.documentElement.appendChild(mediaLightbox);

    var mlbAuthorEl = mediaLightbox.querySelector('[data-mlb-author]');
    var mlbPostSepEl = mediaLightbox.querySelector('[data-mlb-post-sep]');
    var mlbPostEl = mediaLightbox.querySelector('[data-mlb-post]');
    var mlbCounterEl = mediaLightbox.querySelector('[data-mlb-counter]');
    var mlbDimEl = mediaLightbox.querySelector('[data-mlb-dim]');
    var mlbJumpBtn = mediaLightbox.querySelector('[data-mlb-jump]');
    var mlbDownloadBtn = mediaLightbox.querySelector('[data-mlb-download]');
    var mlbOrigLink = mediaLightbox.querySelector('[data-mlb-orig]');
    var mlbCloseBtn = mediaLightbox.querySelector('[data-mlb-close]');
    var mlbStageEl = mediaLightbox.querySelector('[data-mlb-stage]');
    var mlbCanvasEl = mediaLightbox.querySelector('[data-mlb-canvas]');
    var mlbPrevBtn = mediaLightbox.querySelector('[data-mlb-prev]');
    var mlbNextBtn = mediaLightbox.querySelector('[data-mlb-next]');
    var mlbZoomPctBtn = mediaLightbox.querySelector('[data-mlb-zoom-pct]');
    var mlbStripEl = mediaLightbox.querySelector('[data-mlb-strip]');

    var mlbItems = [];
    var mlbIndex = -1;
    var mlbNaturalW = 0;
    var mlbNaturalH = 0;
    var mlbTransform = { scale: 1, tx: 0, ty: 0, rot: 0 };
    var mlbMetrics = { baseWidth: 640, baseHeight: 400, fitRatio: 1, nativeScale: 1, minScale: 0.25, maxScale: 16 };
    var mlbPointers = new Map();
    var mlbDragOrigin = null;
    var mlbPinchOrigin = null;
    var mlbDragMoved = 0;
    var mlbDownTarget = null;
    var mlbCapturedPointerId = null;
    var mlbAnimTimer = 0;
    var mlbActiveMediaEl = null;

    function getMlbStageCenter() {
      var rect = mlbStageEl && mlbStageEl.getBoundingClientRect ? mlbStageEl.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
      var w = rect.width || window.innerWidth;
      var h = rect.height || window.innerHeight;
      return { cx: rect.left + w / 2, cy: rect.top + h / 2, w: w, h: h };
    }

    function recomputeMlbMetrics() {
      var stage = getMlbStageCenter();
      if (typeof core.computeMediaFitMetrics === 'function') {
        mlbMetrics = core.computeMediaFitMetrics(mlbNaturalW, mlbNaturalH, stage.w, stage.h);
      }
      if (mlbActiveMediaEl && mlbActiveMediaEl.tagName !== 'IFRAME') {
        mlbActiveMediaEl.style.width = mlbMetrics.baseWidth + 'px';
        mlbActiveMediaEl.style.height = mlbMetrics.baseHeight + 'px';
      }
    }

    function applyMlbTransform(animate) {
      if (!mlbCanvasEl) return;
      clearTimeout(mlbAnimTimer);
      if (animate) {
        mlbCanvasEl.classList.add('is-animating');
        mlbAnimTimer = window.setTimeout(function () {
          mlbCanvasEl.classList.remove('is-animating');
        }, 190);
      } else {
        mlbCanvasEl.classList.remove('is-animating');
      }
      var tx = Number(mlbTransform.tx || 0).toFixed(2);
      var ty = Number(mlbTransform.ty || 0).toFixed(2);
      var sc = Number(mlbTransform.scale || 1).toFixed(4);
      var rot = Number(mlbTransform.rot || 0);
      mlbCanvasEl.style.transform = 'translate3d(' + tx + 'px, ' + ty + 'px, 0) scale(' + sc + ') rotate(' + rot + 'deg)';
      if (mlbZoomPctBtn) {
        mlbZoomPctBtn.textContent = Math.round((mlbTransform.scale || 1) * 100) + '%';
      }
      if (mlbStageEl) {
        mlbStageEl.classList.toggle('is-zoomed', mlbTransform.scale > 1.03 || Math.abs(mlbTransform.tx) > 2 || Math.abs(mlbTransform.ty) > 2);
      }
    }

    function resetMlbTransform(animate) {
      mlbTransform = { scale: 1, tx: 0, ty: 0, rot: 0 };
      applyMlbTransform(Boolean(animate));
    }

    function zoomMlbAt(nextScale, focalX, focalY, animate) {
      var st = getMlbStageCenter();
      if (typeof core.computeZoomAtFocalPoint === 'function') {
        var res = core.computeZoomAtFocalPoint(
          mlbTransform,
          nextScale,
          focalX,
          focalY,
          st.cx,
          st.cy,
          mlbMetrics.minScale,
          mlbMetrics.maxScale
        );
        mlbTransform.scale = res.scale;
        mlbTransform.tx = res.tx;
        mlbTransform.ty = res.ty;
      } else {
        mlbTransform.scale = Math.max(0.25, Math.min(16, nextScale));
      }
      applyMlbTransform(Boolean(animate));
    }

    function zoomMlbStep(factor, animate) {
      var st = getMlbStageCenter();
      zoomMlbAt((mlbTransform.scale || 1) * factor, st.cx, st.cy, animate);
    }

    function isMlbNativeVideoControlsArea(target, clientY) {
      if (!target || target.tagName !== 'VIDEO') return false;
      var rect = target.getBoundingClientRect();
      return rect && clientY >= rect.bottom - 48;
    }

    if (mlbStageEl) {
      mlbStageEl.addEventListener('wheel', function (e) {
        if (mediaLightbox.hidden) return;
        e.preventDefault();
        e.stopPropagation();
        var delta = e.deltaY;
        if (!Number.isFinite(delta) || delta === 0) return;
        var speed = e.ctrlKey ? 0.0065 : 0.0022;
        var factor = Math.exp(-delta * speed);
        zoomMlbAt((mlbTransform.scale || 1) * factor, e.clientX, e.clientY, false);
      }, { passive: false });

      mlbStageEl.addEventListener('pointerdown', function (e) {
        if (mediaLightbox.hidden || e.button > 1) return;
        if (e.target && e.target.closest && e.target.closest('.fp-mlb-nav, button, a')) return;
        if (isMlbNativeVideoControlsArea(e.target, e.clientY)) return;
        if (e.target && e.target.tagName === 'IFRAME') return;

        if (mlbCanvasEl) mlbCanvasEl.classList.remove('is-animating');
        mlbPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        mlbDownTarget = e.target || null;
        mlbCapturedPointerId = null;

      if (mlbPointers.size === 1) {
        mlbDragMoved = 0;
        mlbDragOrigin = {
          startX: e.clientX,
          startY: e.clientY,
          tx: mlbTransform.tx,
          ty: mlbTransform.ty
        };
        mlbPinchOrigin = null;
      } else if (mlbPointers.size === 2) {
        try {
          mlbStageEl.setPointerCapture(e.pointerId);
          mlbCapturedPointerId = e.pointerId;
        } catch (_errCap2) {
          // ignore
        }
        var pts = Array.from(mlbPointers.values());
        var dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        mlbPinchOrigin = {
          dist: dist,
          scale: mlbTransform.scale,
          tx: mlbTransform.tx,
          ty: mlbTransform.ty,
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2
        };
        mlbDragOrigin = null;
      }
    });

    mlbStageEl.addEventListener('pointermove', function (e) {
      if (!mlbPointers.has(e.pointerId)) return;
      mlbPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (mlbPointers.size === 2 && mlbPinchOrigin) {
        var pts = Array.from(mlbPointers.values());
        var newDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        var newMidX = (pts[0].x + pts[1].x) / 2;
        var newMidY = (pts[0].y + pts[1].y) / 2;
        var targetScale = mlbPinchOrigin.scale * (newDist / mlbPinchOrigin.dist);
        mlbTransform.scale = mlbPinchOrigin.scale;
        mlbTransform.tx = mlbPinchOrigin.tx + (newMidX - mlbPinchOrigin.midX);
        mlbTransform.ty = mlbPinchOrigin.ty + (newMidY - mlbPinchOrigin.midY);
        mlbDragMoved = Math.max(mlbDragMoved, 20);
        zoomMlbAt(targetScale, newMidX, newMidY, false);
        return;
      }

      if (mlbPointers.size === 1 && mlbDragOrigin) {
        var dx = e.clientX - mlbDragOrigin.startX;
        var dy = e.clientY - mlbDragOrigin.startY;
        var distMove = Math.hypot(dx, dy);
        mlbDragMoved = Math.max(mlbDragMoved, distMove);
        if (distMove > 4) {
          mlbStageEl.classList.add('is-dragging');
          if (mlbCapturedPointerId !== e.pointerId) {
            try {
              mlbStageEl.setPointerCapture(e.pointerId);
              mlbCapturedPointerId = e.pointerId;
            } catch (_errCapMove) {
              // ignore pointer capture issues
            }
          }
        }
        mlbTransform.tx = mlbDragOrigin.tx + dx;
        mlbTransform.ty = mlbDragOrigin.ty + dy;
        applyMlbTransform(false);
      }
    });

      function releaseMlbPointer(e) {
        if (mlbCapturedPointerId === e.pointerId) {
          try { if (mlbStageEl.hasPointerCapture && mlbStageEl.hasPointerCapture(e.pointerId)) mlbStageEl.releasePointerCapture(e.pointerId); } catch (_errRel) {}
          mlbCapturedPointerId = null;
        }
        if (mlbPointers.has(e.pointerId)) mlbPointers.delete(e.pointerId);
        if (mlbPointers.size < 2) mlbPinchOrigin = null;
        if (mlbPointers.size === 1) {
          var rem = Array.from(mlbPointers.values())[0];
          mlbDragOrigin = { startX: rem.x, startY: rem.y, tx: mlbTransform.tx, ty: mlbTransform.ty };
        } else if (mlbPointers.size === 0) {
          mlbDragOrigin = null;
          mlbStageEl.classList.remove('is-dragging');
        }
      }

      mlbStageEl.addEventListener('pointerup', releaseMlbPointer);
      mlbStageEl.addEventListener('pointercancel', releaseMlbPointer);
      mlbStageEl.addEventListener('dblclick', function (e) {
        if (mediaLightbox.hidden) return;
        if (e.target && e.target.closest && e.target.closest('.fp-mlb-nav, button, a')) return;
        if (e.target && (e.target.tagName === 'IFRAME' || e.target.tagName === 'IMG')) return;
        e.preventDefault();
      });
    }
