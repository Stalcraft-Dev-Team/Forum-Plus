// @ts-nocheck
// Тип ссылки на медиа и расчёт масштаба просмотрщика (`inspectMediaUrlKind`, `computeZoomAtFocalPoint`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function isDirectImageUrl(rawUrl) {
  var s = String(rawUrl || '').trim();
  if (!s) return false;
  if (/^data:image\//i.test(s)) return true;
  return /^https?:\/\/[^\s"'<>]+?\.(?:png|jpe?g|gif|webp|avif|bmp|svg)(?:[?#][^\s"'<>]*)?$/i.test(s);
}

function isDirectVideoUrl(rawUrl) {
  var s = String(rawUrl || '').trim();
  if (!s) return false;
  if (/^data:video\//i.test(s)) return true;
  return /^https?:\/\/[^\s"'<>]+?\.(?:mp4|webm|mov|m4v|ogv)(?:[?#][^\s"'<>]*)?$/i.test(s);
}

function extractYouTubeEmbedId(rawUrl) {
  var s = String(rawUrl || '').trim();
  if (!s) return '';
  var m = s.match(/(?:youtube(?:-nocookie)?\.com\/(?:embed|shorts|live|v)\/|youtu\.be\/|[?&]v=)([A-Za-z0-9_-]{11})/i);
  return m ? m[1] : '';
}

function inspectMediaUrlKind(rawUrl) {
  var s = String(rawUrl || '').trim();
  if (!s) return '';
  if (isDirectVideoUrl(s)) return 'video';
  if (extractYouTubeEmbedId(s)) return 'youtube';
  if (isDirectImageUrl(s)) return 'image';
  return '';
}

function computeMediaFitMetrics(naturalW, naturalH, stageW, stageH) {
  var vw = Math.max(240, Number(stageW) || 1280);
  var vh = Math.max(220, Number(stageH) || 720);
  var nw = Number(naturalW) || 0;
  var nh = Number(naturalH) || 0;
  var availW = Math.max(160, vw - 64);
  var availH = Math.max(140, vh - 160);

  if (nw <= 0 || nh <= 0) {
    return {
      baseWidth: Math.round(Math.min(760, availW)),
      baseHeight: Math.round(Math.min(480, availH)),
      fitRatio: 1,
      nativeScale: 1,
      minScale: 0.25,
      maxScale: 16
    };
  }

  var rawRatio = Math.min(availW / nw, availH / nh);
  var fitRatio = Math.min(rawRatio, nw < 420 && nh < 300 ? 1.5 : 1.0);
  if (!Number.isFinite(fitRatio) || fitRatio <= 0) {
    fitRatio = 1;
  }
  var nativeScale = Math.max(0.25, Math.min(20, 1 / fitRatio));
  var maxScale = Math.max(12, Math.min(32, nativeScale * 4));
  return {
    baseWidth: Math.max(1, Math.round(nw * fitRatio)),
    baseHeight: Math.max(1, Math.round(nh * fitRatio)),
    fitRatio: fitRatio,
    nativeScale: nativeScale,
    minScale: 0.25,
    maxScale: maxScale
  };
}

function computeZoomAtFocalPoint(state, nextScaleRaw, focalX, focalY, centerX, centerY, minScaleRaw, maxScaleRaw) {
  var cur = state && typeof state === 'object' ? state : {};
  var curScale = Number.isFinite(Number(cur.scale)) && Number(cur.scale) > 0 ? Number(cur.scale) : 1;
  var curTx = Number.isFinite(Number(cur.tx)) ? Number(cur.tx) : 0;
  var curTy = Number.isFinite(Number(cur.ty)) ? Number(cur.ty) : 0;
  var minS = Number.isFinite(Number(minScaleRaw)) && Number(minScaleRaw) > 0 ? Number(minScaleRaw) : 0.25;
  var maxS = Number.isFinite(Number(maxScaleRaw)) && Number(maxScaleRaw) >= minS ? Number(maxScaleRaw) : 16;

  var targetScale = Number.isFinite(Number(nextScaleRaw)) ? Number(nextScaleRaw) : curScale;
  targetScale = Math.max(minS, Math.min(maxS, targetScale));

  var fx = Number.isFinite(Number(focalX)) ? Number(focalX) : Number(centerX) || 0;
  var fy = Number.isFinite(Number(focalY)) ? Number(focalY) : Number(centerY) || 0;
  var cx = Number.isFinite(Number(centerX)) ? Number(centerX) : fx;
  var cy = Number.isFinite(Number(centerY)) ? Number(centerY) : fy;

  var dx = fx - cx;
  var dy = fy - cy;
  var worldX = (dx - curTx) / curScale;
  var worldY = (dy - curTy) / curScale;

  return {
    scale: targetScale,
    tx: dx - worldX * targetScale,
    ty: dy - worldY * targetScale
  };
}

function computeDoubleClickMediaZoom(state, focalX, focalY, centerX, centerY, metrics) {
  var curScale = state && Number.isFinite(Number(state.scale)) ? Number(state.scale) : 1;
  if (curScale > 1.08) {
    return { scale: 1, tx: 0, ty: 0 };
  }
  var m = metrics && typeof metrics === 'object' ? metrics : {};
  var maxS = Number.isFinite(Number(m.maxScale)) ? Number(m.maxScale) : 16;
  var nativeS = Number.isFinite(Number(m.nativeScale)) ? Number(m.nativeScale) : 1;
  var target = Math.min(maxS, Math.max(2.5, nativeS > 1.15 ? nativeS : 2.5));
  return computeZoomAtFocalPoint(state, target, focalX, focalY, centerX, centerY, m.minScale || 0.25, maxS);
}
