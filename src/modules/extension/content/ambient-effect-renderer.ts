// @ts-nocheck
// Отрисовка пулов частиц, лепестки в 3D, метеоры (`renderAmbientEffectPool`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function renderAmbientEffectPool(ctx, mode, pool, w, h, intensityAlpha, frameScale) {
  if (!pool) return;

  var i;
  if (mode === 'stars') {
    var list = pool.items || [];
    for (i = 0; i < list.length; i++) {
      var st = list[i];
      st.phase += st.speed * frameScale;
      var tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(st.phase));
      var sa = st.alpha * tw * intensityAlpha;
      ctx.fillStyle = 'rgba(' + st.rgb + ', ' + sa.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
      if (st.glint && tw > 0.68) {
        var arm = st.r * (2.6 + tw * 1.4);
        ctx.strokeStyle = 'rgba(' + st.rgb + ', ' + (sa * 0.55).toFixed(3) + ')';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(st.x - arm, st.y);
        ctx.lineTo(st.x + arm, st.y);
        ctx.moveTo(st.x, st.y - arm);
        ctx.lineTo(st.x, st.y + arm);
        ctx.stroke();
      }
    }
    if (!pool.meteor) {
      pool.meteorCd -= frameScale;
      if (pool.meteorCd <= 0) {
        pool.meteor = {
          x: Math.random() * w * 0.85,
          y: Math.random() * h * 0.35,
          vx: 5.5 + Math.random() * 3.5,
          vy: 2.8 + Math.random() * 2,
          life: 26
        };
        pool.meteorCd = 150 + Math.random() * 240;
      }
    } else {
      var mt = pool.meteor;
      mt.x += mt.vx * frameScale;
      mt.y += mt.vy * frameScale;
      mt.life = Math.max(0, mt.life - frameScale);
      var ma = Math.max(0, mt.life / 26) * intensityAlpha;
      var mg = ctx.createLinearGradient(mt.x, mt.y, mt.x - mt.vx * 8, mt.y - mt.vy * 8);
      mg.addColorStop(0, 'rgba(255, 255, 255, ' + ma.toFixed(3) + ')');
      mg.addColorStop(1, 'rgba(125, 211, 252, 0)');
      ctx.strokeStyle = mg;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(mt.x, mt.y);
      ctx.lineTo(mt.x - mt.vx * 8, mt.y - mt.vy * 8);
      ctx.stroke();
      if (mt.life <= 0) pool.meteor = null;
    }
    return;
  }

  for (i = 0; i < pool.length; i++) {
    var pt = pool[i];
    if (mode === 'sparks') {
      pt.prevX = pt.x;
      pt.prevY = pt.y;
      pt.phase += 0.05 * frameScale;
      pt.y += pt.vy * frameScale;
      pt.x += (pt.vx + Math.sin(pt.phase) * 0.45) * frameScale;
      if (pt.y < -12) {
        pt.y = h + 12;
        pt.x = Math.random() * w;
        pt.prevX = pt.x;
        pt.prevY = pt.y;
      }
      var spA = pt.alpha * (0.65 + 0.35 * Math.sin(pt.phase * 2.1)) * intensityAlpha;
      ctx.beginPath();
      ctx.moveTo(pt.prevX, pt.prevY + 2);
      ctx.lineTo(pt.x, pt.y);
      ctx.strokeStyle = 'rgba(' + pt.rgb + ', ' + (spA * 0.45).toFixed(3) + ')';
      ctx.lineWidth = pt.r * 1.1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(254, 240, 138, ' + spA.toFixed(3) + ')';
      ctx.fill();
    } else if (mode === 'leaves') {
      pt.phase += 0.025 * frameScale;
      pt.tilt += 0.032 * frameScale;
      pt.y += pt.vy * frameScale;
      pt.x += (pt.vx + Math.sin(pt.phase) * 0.65) * frameScale;
      pt.rot += pt.vrot * frameScale;
      if (pt.y > h + 16) { pt.y = -16; pt.x = Math.random() * w; }
      if (pt.x > w + 16) pt.x = -16;
      if (pt.x < -16) pt.x = w + 16;
      var ls = pt.size;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(pt.tilt)));
      ctx.globalAlpha = pt.alpha * intensityAlpha;
      ctx.fillStyle = pt.hue;
      ctx.beginPath();
      ctx.moveTo(0, -ls);
      ctx.quadraticCurveTo(ls * 0.85, 0, 0, ls);
      ctx.quadraticCurveTo(-ls * 0.85, 0, 0, -ls);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(0, -ls * 0.75);
      ctx.lineTo(0, ls * 0.75);
      ctx.stroke();
      ctx.restore();
    } else if (mode === 'sakura') {
      pt.phase += 0.028 * frameScale;
      pt.tilt += 0.036 * frameScale;
      pt.y += pt.vy * frameScale;
      pt.x += (pt.vx + Math.sin(pt.phase) * pt.sway) * frameScale;
      pt.rot += pt.vrot * frameScale;
      if (pt.y > h + 18) { pt.y = -18; pt.x = Math.random() * w; }
      if (pt.x > w + 18) pt.x = -18;
      if (pt.x < -18) pt.x = w + 18;
      var sk = pt.size;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.scale(1, 0.48 + 0.52 * Math.abs(Math.cos(pt.tilt)));
      ctx.globalAlpha = pt.alpha * intensityAlpha;
      ctx.fillStyle = pt.hue;
      ctx.beginPath();
      ctx.moveTo(0, -sk * 0.45);
      ctx.bezierCurveTo(sk * 0.72, -sk * 0.75, sk * 0.7, sk * 0.48, 0, sk * 0.7);
      ctx.bezierCurveTo(-sk * 0.7, sk * 0.48, -sk * 0.72, -sk * 0.75, 0, -sk * 0.45);
      ctx.fill();
      ctx.restore();
    } else if (mode === 'snow') {
      pt.phase += 0.02 * frameScale;
      pt.y += pt.vy * frameScale;
      pt.x += (pt.vx + Math.sin(pt.phase) * (pt.layer === 2 ? 0.5 : 0.32)) * frameScale;
      if (pt.y > h + 10) { pt.y = -10; pt.x = Math.random() * w; }
      if (pt.x > w + 10) pt.x = -10;
      if (pt.x < -10) pt.x = w + 10;
      var snA = pt.alpha * intensityAlpha;
      if (pt.layer === 2) {
        var sg = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, pt.r);
        sg.addColorStop(0, 'rgba(240, 249, 255, ' + snA.toFixed(3) + ')');
        sg.addColorStop(1, 'rgba(224, 242, 254, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(226, 244, 255, ' + snA.toFixed(3) + ')';
        ctx.fill();
        ctx.lineWidth = 0.55;
        ctx.strokeStyle = 'rgba(100, 116, 139, ' + (snA * 0.28).toFixed(3) + ')';
        ctx.stroke();
      }
    } else if (mode === 'fireflies') {
      pt.phase += pt.pulseSpeed * frameScale;
      pt.angle += Math.sin(pt.phase * 0.7) * 0.04 * frameScale + (Math.random() - 0.5) * 0.08 * Math.sqrt(frameScale);
      pt.x += Math.cos(pt.angle) * pt.speedMove * frameScale;
      pt.y += Math.sin(pt.angle) * pt.speedMove * frameScale;
      if (pt.x < -14) pt.x = w + 14;
      if (pt.x > w + 14) pt.x = -14;
      if (pt.y < -14) pt.y = h + 14;
      if (pt.y > h + 14) pt.y = -14;
      var pulse = (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(pt.phase))) * pt.alpha * intensityAlpha;
      var fg = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, pt.r * 3.8);
      fg.addColorStop(0, 'rgba(255, 255, 224, ' + Math.min(1, pulse * 1.1).toFixed(3) + ')');
      fg.addColorStop(0.3, 'rgba(' + pt.hue + ', ' + (pulse * 0.55).toFixed(3) + ')');
      fg.addColorStop(1, 'rgba(' + pt.hue + ', 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * 3.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (mode === 'bubbles') {
      pt.phase += 0.022 * frameScale;
      pt.y += pt.vy * frameScale;
      pt.x += (pt.vx + Math.sin(pt.phase) * 0.3) * frameScale;
      if (pt.y < -22) { pt.y = h + 22; pt.x = Math.random() * w; }
      var bA = Math.min(1, pt.alpha * 1.25) * intensityAlpha;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(' + pt.tint + ', ' + Math.min(0.95, bA).toFixed(3) + ')';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * 0.74, 0.15 * Math.PI, 0.7 * Math.PI);
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (bA * 0.45).toFixed(3) + ')';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pt.x - pt.r * 0.34, pt.y - pt.r * 0.34, Math.max(1, pt.r * 0.22), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(1, bA * 1.1).toFixed(3) + ')';
      ctx.fill();
    }
  }
}
