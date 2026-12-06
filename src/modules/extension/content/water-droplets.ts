// @ts-nocheck
// Отрисовка капель воды со спрайтами в кэше (`drawCachedWaterDroplet`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function drawWaterDroplet(ctx, d, onGlass, intensityAlpha) {
  var r = d.r;
  var rx = r * (d.vy > 0.7 ? 0.88 : 1.0);
  var ry = r * (d.vy > 0.7 ? 1.24 : 1.02);
  var alpha = Math.min(1, (onGlass ? 0.88 : 0.68) * (0.55 + intensityAlpha * 0.55));

  ctx.save();
  if (onGlass) {
    var glow = ctx.createRadialGradient(d.x, d.y + ry * 0.18, r * 0.2, d.x, d.y + ry * 0.18, r * 2.5);
    glow.addColorStop(0, 'rgba(186, 230, 253, ' + (alpha * 0.32).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(125, 211, 252, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(d.x, d.y + ry * 0.18, r * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.beginPath();
  ctx.ellipse(d.x, d.y, rx, ry, 0, 0, Math.PI * 2);
  var bodyGrad = ctx.createRadialGradient(d.x - rx * 0.25, d.y - ry * 0.28, r * 0.1, d.x, d.y, Math.max(rx, ry));
  bodyGrad.addColorStop(0, 'rgba(255, 255, 255, ' + (alpha * 0.18).toFixed(3) + ')');
  bodyGrad.addColorStop(0.65, 'rgba(148, 210, 255, ' + (alpha * (onGlass ? 0.26 : 0.16)).toFixed(3) + ')');
  bodyGrad.addColorStop(1, 'rgba(224, 242, 254, ' + (alpha * (onGlass ? 0.78 : 0.52)).toFixed(3) + ')');
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = onGlass ? 0.95 : 0.75;
  ctx.strokeStyle = 'rgba(224, 242, 254, ' + (alpha * (onGlass ? 0.65 : 0.42)).toFixed(3) + ')';
  ctx.stroke();

  // Lower caustic arc (lens refraction inside water drop)
  ctx.beginPath();
  ctx.arc(d.x, d.y + ry * 0.18, Math.max(0.9, rx * 0.58), 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.strokeStyle = 'rgba(255, 255, 255, ' + (alpha * (onGlass ? 0.92 : 0.72)).toFixed(3) + ')';
  ctx.lineWidth = Math.max(0.8, r * 0.26);
  ctx.stroke();

  // Crisp top-left specular glint
  ctx.beginPath();
  ctx.arc(d.x - rx * 0.34, d.y - ry * 0.34, Math.max(0.65, r * 0.24), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(1, alpha * 1.05).toFixed(3) + ')';
  ctx.fill();
  ctx.restore();
}

function drawCachedWaterDroplet(ctx, d, onGlass, intensityAlpha, sprites) {
  var radius = Math.round(d.r * 4) / 4;
  var moving = d.vy > 0.7;
  var key = radius + ':' + Number(onGlass) + Number(moving);
  var sprite = sprites.get(key);
  if (!sprite) {
    var extent = Math.ceil(radius * 3) + 1;
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = extent * 2;
    var spriteCtx = sprite.getContext('2d');
    if (!spriteCtx) {
      drawWaterDroplet(ctx, d, onGlass, intensityAlpha);
      return;
    }
    drawWaterDroplet(spriteCtx, { x: extent, y: extent, r: radius, vy: moving ? 1 : 0 }, onGlass, intensityAlpha);
    sprites.set(key, sprite);
  }
  ctx.drawImage(sprite, d.x - sprite.width / 2, d.y - sprite.height / 2);
}
