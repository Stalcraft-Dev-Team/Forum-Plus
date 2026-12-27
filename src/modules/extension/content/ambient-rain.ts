// @ts-nocheck
// Эффект дождя: капли, мокрые следы и взаимодействие с Liquid Glass (`createRainPool`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function collectLiquidGlassCardRects(canvas, sandboxCanvas) {
  var now = Date.now();
  if (ambientGlassRectsTs && now - ambientGlassRectsTs < 340) {
    return ambientGlassRects;
  }
  ambientGlassRectsTs = now;
  var scope = sandboxCanvas || document;
  var rootRect = sandboxCanvas
    ? sandboxCanvas.getBoundingClientRect()
    : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  var nodes = scope.querySelectorAll('.CommentPost, .Post:not(.EventPost), .DiscussionListItem, .App-header, .DiscussionHero, .UserCard, #fp-thread-preview-card:not([hidden])');
  var list = [];
  var cw = canvas.width;
  var ch = canvas.height;
  for (var i = 0; i < nodes.length && list.length < 28; i++) {
    var r = nodes[i].getBoundingClientRect();
    if (r.width < 40 || r.height < 18) continue;
    var x = r.left - rootRect.left;
    var y = r.top - rootRect.top;
    if (x + r.width < 0 || x > cw || y + r.height < 0 || y > ch) continue;
    list.push({
      x: x,
      y: y,
      w: r.width,
      h: r.height,
      right: x + r.width,
      bottom: y + r.height
    });
  }
  ambientGlassRects = list;
  return list;
}

function findGlassRectAt(rects, x, y) {
  for (var i = 0; i < rects.length; i++) {
    var r = rects[i];
    if (x >= r.x && x <= r.right && y >= r.y && y <= r.bottom) {
      return r;
    }
  }
  return null;
}

function spawnGlassDroplet(w, h, rects, onGlassBias) {
  var pickedRect = null;
  if (onGlassBias && rects && rects.length && Math.random() < 0.72) {
    pickedRect = rects[Math.floor(Math.random() * rects.length)];
  }
  var x = pickedRect
    ? pickedRect.x + 8 + Math.random() * Math.max(12, pickedRect.w - 16)
    : Math.random() * w;
  var y = pickedRect
    ? pickedRect.y + Math.random() * Math.min(28, Math.max(8, pickedRect.h * 0.35))
    : Math.random() * (h * 0.75);
  return {
    x: x,
    y: y,
    r: (pickedRect ? 2.1 : 1.7) + Math.random() * 2.5,
    vx: (Math.random() - 0.5) * 0.16,
    vy: 0,
    clingTimer: Math.random() < 0.45 ? 18 + Math.random() * 75 : 4 + Math.random() * 22,
    slideTimer: 0,
    wobble: Math.random() * Math.PI * 2,
    edgePause: 0,
    trail: []
  };
}

function createRainPool(w, h, mult, sandbox) {
  var areaScale = sandbox ? Math.max(1, Math.min(2.4, h / 950)) : 1;
  // Сохраняем скорость капель и настройку частоты, подбираем плотность по площади.
  var touch = !sandbox && isTouchLayout();
  if (touch) areaScale = Math.max(0.35, Math.min(1, w * h / (1024 * 768)));
  var streakCount = Math.round((sandbox ? 68 : 115) * mult * areaScale);
  var dropCount = Math.round((sandbox ? 22 : 34) * mult * areaScale);
  var streaks = [];
  var drops = [];
  var i;
  for (i = 0; i < streakCount; i++) {
    var depth = 0.45 + Math.random() * 0.85;
    streaks.push({
      x: Math.random() * (w + 80),
      y: Math.random() * h,
      len: (14 + Math.random() * 20) * depth,
      vy: (8.5 + Math.random() * 7.5) * (0.7 + depth * 0.45),
      vx: -(1.5 + Math.random() * 1.1) * (0.7 + depth * 0.35),
      width: 0.85 + depth * 0.85,
      alpha: 0.24 + depth * 0.32
    });
  }
  for (i = 0; i < dropCount; i++) {
    drops.push(spawnGlassDroplet(w, h, null, false));
  }
  return { streaks: streaks, drops: drops, splashes: [], dropSprites: new Map(), trailLimit: touch ? 12 : 26 };
}

function stepAndDrawRainPool(ctx, pool, w, h, intensityAlpha, glassRects, frameScale) {
  var hasGlass = Boolean(glassRects);
  var rects = glassRects || [];
  var splashFade = Math.pow(0.88, frameScale);
  var trailFade = Math.pow(0.978, frameScale);
  var driftDecay = Math.pow(0.86, frameScale);
  var slideEndChance = 1 - Math.pow(0.45, frameScale);
  var i;
  var j;

  // 1. Diagonal layered rain streaks + top-edge glass impacts
  ctx.lineCap = 'round';
  for (i = 0; i < pool.streaks.length; i++) {
    var st = pool.streaks[i];
    var prevY = st.y;
    st.x += st.vx * frameScale;
    st.y += st.vy * frameScale;

    if (hasGlass && rects.length && pool.splashes.length < 24 && Math.random() < 0.08) {
      for (j = 0; j < rects.length; j++) {
        var gr = rects[j];
        if (st.x >= gr.x && st.x <= gr.right && prevY <= gr.y && st.y >= gr.y) {
          pool.splashes.push({
            x: st.x,
            y: gr.y + 1,
            r: 1.5,
            maxR: 6 + Math.random() * 7,
            alpha: 0.58 * intensityAlpha
          });
          break;
        }
      }
    }

    if (st.y > h + 24) {
      st.y = -24;
      st.x = Math.random() * (w + 90);
    }
    if (st.x < -36) {
      st.x = w + 16;
    }

    var endX = st.x + st.vx * 1.65;
    var endY = st.y + st.len;
    var a = st.alpha * intensityAlpha;
    ctx.beginPath();
    ctx.moveTo(st.x, st.y);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = 'rgba(165, 224, 255, ' + a.toFixed(3) + ')';
    ctx.lineWidth = st.width;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(endX - st.vx * 0.35, endY - st.len * 0.22);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = 'rgba(232, 247, 255, ' + Math.min(0.85, a * 1.5).toFixed(3) + ')';
    ctx.lineWidth = st.width * 1.15;
    ctx.stroke();
  }

  // 2. Micro splashes along top glass card bevels
  for (i = pool.splashes.length - 1; i >= 0; i--) {
    var sp = pool.splashes[i];
    sp.r += 0.42 * frameScale;
    sp.alpha *= splashFade;
    if (sp.r >= sp.maxR || sp.alpha < 0.03) {
      pool.splashes.splice(i, 1);
      continue;
    }
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.r, Math.PI, Math.PI * 2);
    ctx.strokeStyle = 'rgba(212, 242, 255, ' + sp.alpha.toFixed(3) + ')';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // 3. Clinging & meandering droplets with wet trails (+ Liquid Glass interaction)
  for (i = 0; i < pool.drops.length; i++) {
    var d = pool.drops[i];
    var glassCard = hasGlass ? findGlassRectAt(rects, d.x, d.y) : null;
    var onGlass = Boolean(glassCard);
    d.wobble += 0.09 * frameScale;

    if (d.edgePause > 0) {
      d.edgePause -= frameScale;
      d.x += Math.sin(d.wobble * 1.7) * 0.08 * frameScale;
    } else if (d.clingTimer > 0) {
      d.clingTimer -= frameScale;
      d.x += Math.sin(d.wobble) * 0.06 * frameScale;
      if (Math.random() < 1 - Math.pow(onGlass ? 0.975 : 0.985, frameScale)) {
        d.r = Math.min(4.8, d.r + 0.14);
      }
      if (d.clingTimer <= 0) {
        d.vy = 0.55 + Math.random() * 1.35;
        d.slideTimer = 28 + Math.random() * 78;
      }
    } else {
      d.slideTimer -= frameScale;
      var wobbleDrift = Math.sin(d.wobble * 0.85) * 0.24 + (Math.random() - 0.5) * 0.34;
      d.vx = d.vx * driftDecay + wobbleDrift * (0.24 / 0.14) * (1 - driftDecay);
      var prevDropY = d.y;
      d.x += d.vx * frameScale;
      d.y += d.vy * (onGlass ? 1.12 : 1) * frameScale;
      d.vy = Math.min(3.4, Math.max(0.35, d.vy + (Math.random() - 0.42) * 0.18 * frameScale));

      if (d.trail.length === 0 || Math.hypot(d.x - d.trail[d.trail.length - 1].x, d.y - d.trail[d.trail.length - 1].y) >= 4.2) {
        d.trail.push({
          x: d.x,
          y: d.y,
          r: Math.max(0.7, d.r * (0.28 + Math.random() * 0.22)),
          alpha: onGlass ? 0.72 : 0.48,
          onGlass: onGlass
        });
        if (d.trail.length > pool.trailLimit) {
          d.trail.shift();
        }
      }

      // Bottom-edge glass pooling pause before dripping off card
      if (glassCard && prevDropY < glassCard.bottom - 2 && d.y >= glassCard.bottom - 2 && Math.random() < 0.65) {
        d.y = glassCard.bottom - 1;
        d.edgePause = 16 + Math.random() * 34;
        d.vy = 0.95 + Math.random() * 1.1;
      }

      if (d.slideTimer <= 0 && Math.random() < slideEndChance) {
        d.clingTimer = 18 + Math.random() * 64;
        d.vy = 0;
      }
    }

    // Draw & fade beaded wet trail
    for (j = d.trail.length - 1; j >= 0; j--) {
      var tr = d.trail[j];
      tr.alpha *= trailFade;
      if (tr.alpha < 0.04) {
        d.trail.splice(j, 1);
        continue;
      }
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
      ctx.fillStyle = tr.onGlass
        ? 'rgba(215, 244, 255, ' + (tr.alpha * intensityAlpha * 0.78).toFixed(3) + ')'
        : 'rgba(186, 230, 253, ' + (tr.alpha * intensityAlpha * 0.55).toFixed(3) + ')';
      ctx.fill();
    }

    if (d.y > h + 18 || d.x < -20 || d.x > w + 20) {
      pool.drops[i] = spawnGlassDroplet(w, h, rects, hasGlass);
      continue;
    }

    drawCachedWaterDroplet(ctx, d, onGlass, intensityAlpha, pool.dropSprites);
  }
}
