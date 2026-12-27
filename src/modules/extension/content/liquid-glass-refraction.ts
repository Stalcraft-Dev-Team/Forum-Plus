// @ts-nocheck
// Преломление живого фона по скруглённому краю стеклянных поверхностей.
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var liquidControlSelector = '.Button:not(.Post-likedBy *, .Reactions--react *, .Button-emoji-parent, .App-header :is(.ButtonGroup, .Dropdown).fp-liquid-split > .Button), .sideNav .Dropdown-menu > li > a, .fp-feed-toolbar-btn, .fp-feed-pinned-btn, .fp-tp-feed-btn, #exbo-qr-theme-launch, #exbo-qr-theme-panel button:not(.fp-swatch-btn, [data-cp-swatch], .fp-cs-swatch), #exbo-qr-theme-panel .fp-switch, .PostStreamScrubber .Scrubber-bar';
var liquidRefractionSelector = '.CommentPost, .Post:not(.EventPost), .DiscussionListItem, .ReplyPlaceholder, .DiscussionHero, .TagHero, .Hero, .UserCard, .Composer, .Modal-content, .fp-liquid-nav-block, ' + liquidControlSelector;
var liquidRefractionNamespace = 'http://www.w3.org/2000/svg';
var liquidRefractionState = null;
var liquidRefractionId = 0;
var liquidSheenFrame = 0;

window.addEventListener('scroll', function () {
  var root = document.documentElement;
  if (document.hidden || liquidSheenFrame || !root.classList.contains('fp-ambient-liquid-glass') ||
      root.classList.contains('fp-ambient-liquid-glass-light') || isTouchLayout() ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  liquidSheenFrame = window.requestAnimationFrame(function () {
    liquidSheenFrame = 0;
    var shift = Math.round(44 + Math.sin(window.scrollY / 420) * 13);
    root.style.setProperty('--fp-lg-sheen-motion', shift + '%');
  });
}, { passive: true });

function makeLiquidRefractionSvgNode(name, attributes) {
  var element = document.createElementNS(liquidRefractionNamespace, name);
  Object.keys(attributes).forEach(function (key) { element.setAttribute(key, attributes[key]); });
  return element;
}

function createLiquidRefractionMap(width, height, radius, bevelLimit) {
  var canvas = document.createElement('canvas');
  canvas.width = Math.min(256, Math.ceil(width / 2));
  canvas.height = Math.min(256, Math.ceil(height / 2));
  var context = canvas.getContext('2d');
  if (!context) return '';
  var pixels = context.createImageData(canvas.width, canvas.height);
  var bevel = Math.min(bevelLimit, Math.min(width, height) * 0.21);
  for (var y = 0; y < canvas.height; y++) {
    var dy = (y + 0.5) * height / canvas.height - height / 2;
    for (var x = 0; x < canvas.width; x++) {
      var dx = (x + 0.5) * width / canvas.width - width / 2;
      var qx = Math.abs(dx) - width / 2 + radius;
      var qy = Math.abs(dy) - height / 2 + radius;
      var cornerX = Math.max(qx, 0);
      var cornerY = Math.max(qy, 0);
      var cornerLength = Math.hypot(cornerX, cornerY);
      var distance = radius - cornerLength - Math.min(Math.max(qx, qy), 0);
      var edge = 1 - Math.max(0, Math.min(1, distance / bevel));
      // Fade to zero toward the flat centre and at the outermost edge.
      var bend = Math.sin(edge * Math.PI) * Math.sqrt(edge);
      var nx = cornerLength ? cornerX / cornerLength : Number(qx > qy);
      var ny = cornerLength ? cornerY / cornerLength : Number(qx <= qy);
      var index = (y * canvas.width + x) * 4;
      pixels.data[index] = 128 - Math.sign(dx) * nx * bend * 127;
      pixels.data[index + 1] = 128 - Math.sign(dy) * ny * bend * 127;
      pixels.data[index + 2] = 128;
      pixels.data[index + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL();
}

function getLiquidRefractionFilter(state, width, height, radius, compact) {
  var key = [width, height, radius, compact].join(':');
  var entry = state.filters.get(key);
  if (entry) return entry;
  var map = createLiquidRefractionMap(width, height, radius, compact ? 9 : 24);
  if (!map) return null;
  var id = 'fp-liquid-refraction-' + (++liquidRefractionId);
  var filter = makeLiquidRefractionSvgNode('filter', {
    id: id, filterUnits: 'userSpaceOnUse', x: '0', y: '0', width: width, height: height,
    'color-interpolation-filters': 'sRGB'
  });
  var frost = makeLiquidRefractionSvgNode('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: compact ? '0.4' : '0.7', edgeMode: 'duplicate', result: 'frost' });
  var image = makeLiquidRefractionSvgNode('feImage', { href: map, width: width, height: height, preserveAspectRatio: 'none', result: 'rim' });
  var scaleRatio = compact ? Math.min(0.42, Math.min(width, height) / 42) : 1;
  var bend = makeLiquidRefractionSvgNode('feDisplacementMap', {
    in: 'frost', in2: 'rim', scale: state.scale * scaleRatio, xChannelSelector: 'R', yChannelSelector: 'G'
  });
  filter.append(frost, image, bend);
  state.defs.appendChild(filter);
  entry = { key: key, filter: filter, bend: bend, scaleRatio: scaleRatio, url: 'url(#' + id + ')', users: 0 };
  state.filters.set(key, entry);
  return entry;
}

function applyLiquidRefraction(state, element, entry) {
  var previous = state.surfaces.get(element);
  if (previous === entry) return;
  if (previous && --previous.users === 0) {
    previous.filter.remove();
    state.filters.delete(previous.key);
  }
  if (entry) {
    entry.users++;
    state.surfaces.set(element, entry);
    element.style.setProperty('--fp-liquid-backdrop', entry.url);
  } else {
    state.surfaces.delete(element);
    element.style.removeProperty('--fp-liquid-backdrop');
  }
}

function refreshLiquidRefractionSurface(state, element) {
  if (state !== liquidRefractionState || !state.visible.has(element) || !element.isConnected) return;
  if (document.hidden) {
    state.dirty = true;
    return;
  }
  if (element.matches('[data-fp-liquid-nav] > li > :is(a, button)')) {
    applyLiquidRefraction(state, element, null);
    return;
  }
  var width = element.offsetWidth;
  var height = element.offsetHeight;
  var compact = element.matches(liquidControlSelector);
  if (width < (compact ? 4 : 32) || height < (compact ? 12 : 26)) {
    applyLiquidRefraction(state, element, null);
    return;
  }
  var radius = parseFloat(window.getComputedStyle(element).borderTopLeftRadius) || 0;
  radius = Math.round(Math.min(radius, width / 2, height / 2));
  applyLiquidRefraction(state, element, getLiquidRefractionFilter(state, width, height, radius, compact));
}

function scheduleLiquidSurfaceScan(state) {
  if (document.hidden) {
    state.dirty = true;
    return;
  }
  if (!state.frame) state.frame = window.requestAnimationFrame(function () { scanLiquidRefractionSurfaces(state); });
}

// Сохраняем готовые SVG-карты. Изменения скрытой страницы объединяем в один проход.
function syncLiquidRefractionVisibility() {
  if (document.hidden && liquidSheenFrame) {
    window.cancelAnimationFrame(liquidSheenFrame);
    liquidSheenFrame = 0;
  }
  var state = liquidRefractionState;
  if (!state) return;
  if (document.hidden && state.frame) {
    window.cancelAnimationFrame(state.frame);
    state.frame = 0;
    state.dirty = true;
  } else if (!document.hidden && state.dirty) {
    scheduleLiquidSurfaceScan(state);
  }
}

function scanLiquidRefractionSurfaces(state) {
  state.frame = 0;
  if (state !== liquidRefractionState) return;
  state.dirty = document.hidden;
  if (state.dirty) return;
  var elements = new Set(state.host.querySelectorAll(liquidRefractionSelector));
  state.tracked.forEach(function (element) {
    if (elements.has(element)) return;
    state.intersection.unobserve(element);
    state.resize.unobserve(element);
    state.visible.delete(element);
    applyLiquidRefraction(state, element, null);
  });
  elements.forEach(function (element) {
    if (!state.tracked.has(element)) state.intersection.observe(element);
  });
  state.tracked = elements;
  state.visible.forEach(function (element) { refreshLiquidRefractionSurface(state, element); });
}

function stopLiquidRefraction() {
  var state = liquidRefractionState;
  if (!state) return;
  liquidRefractionState = null;
  state.intersection.disconnect();
  state.resize.disconnect();
  state.mutations.disconnect();
  if (state.frame) window.cancelAnimationFrame(state.frame);
  state.surfaces.forEach(function (_entry, element) { applyLiquidRefraction(state, element, null); });
  state.svg.remove();
}

function syncLiquidRefraction(layer, intensity) {
  var host = layer && document.documentElement;
  if (!host || isTouchLayout() || typeof IntersectionObserver !== 'function' || typeof ResizeObserver !== 'function' ||
      typeof CSS === 'undefined' || !CSS.supports('backdrop-filter', 'url(#fp-liquid-refraction)') ||
      /Firefox\//i.test(navigator.userAgent)) {
    stopLiquidRefraction();
    return;
  }
  var scale = Math.round(24 + intensity * 32);
  if (liquidRefractionState && (liquidRefractionState.host !== host || liquidRefractionState.svg.parentNode !== layer)) stopLiquidRefraction();
  if (liquidRefractionState) {
    var active = liquidRefractionState;
    if (active.scale !== scale) {
      active.scale = scale;
      active.filters.forEach(function (entry) { entry.bend.setAttribute('scale', scale * entry.scaleRatio); });
    }
    if (active.cardRadius !== settings.ui.cardRadius) {
      active.cardRadius = settings.ui.cardRadius;
      active.visible.forEach(function (element) { refreshLiquidRefractionSurface(active, element); });
    }
    return;
  }
  var svg = makeLiquidRefractionSvgNode('svg', { width: '0', height: '0', 'aria-hidden': 'true' });
  var defs = makeLiquidRefractionSvgNode('defs', {});
  svg.appendChild(defs);
  layer.appendChild(svg);
  var state = {
    host: host, cardRadius: settings.ui.cardRadius, svg: svg, defs: defs,
    scale: scale, filters: new Map(), surfaces: new Map(), tracked: new Set(), visible: new Set(), frame: 0, dirty: false
  };
  state.resize = new ResizeObserver(function (entries) {
    entries.forEach(function (entry) { refreshLiquidRefractionSurface(state, entry.target); });
  });
  state.intersection = new IntersectionObserver(function (entries) {
    if (state !== liquidRefractionState) return;
    entries.forEach(function (entry) {
      if (!state.tracked.has(entry.target)) return;
      var element = entry.target;
      if (entry.isIntersecting) {
        state.visible.add(element);
        state.resize.observe(element);
        refreshLiquidRefractionSurface(state, element);
      } else {
        state.visible.delete(element);
        state.resize.unobserve(element);
        applyLiquidRefraction(state, element, null);
      }
    });
  });
  state.mutations = new MutationObserver(function (records) {
    if (state !== liquidRefractionState) return;
    if (document.hidden) {
      state.dirty = true;
      return;
    }
    var changed = records.some(function (record) {
      return Array.from(record.addedNodes).concat(Array.from(record.removedNodes)).some(function (node) {
        return node.nodeType === 1 && (node.matches(liquidRefractionSelector) || node.querySelector(liquidRefractionSelector));
      });
    });
    if (changed) scheduleLiquidSurfaceScan(state);
  });
  state.mutations.observe(host, { childList: true, subtree: true });
  liquidRefractionState = state;
  scanLiquidRefractionSurfaces(state);
}
