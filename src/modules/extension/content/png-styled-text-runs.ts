// @ts-nocheck
// PNG-карточка: цветные и стилизованные фрагменты текста (`collectPngStyledRuns`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function getPngElementComputedColor(el) {
  if (!el || el.nodeType !== 1) return '';
  try {
    var cs = window.getComputedStyle(el);
    return parseCssColorToHex(cs && cs.color) || '';
  } catch (_errCs) {
    return '';
  }
}

// Mentions (@user, @group, a reply chip) are drawn on the forum as chips: their text colour is made for the
// chip's own background. Returns { css, hex, alpha } for a usable chip background, null for none.
function parsePngChipBackground(cssColor) {
  var raw = String(cssColor || '').trim();
  var m = raw.match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i);
  if (!m) return null;
  var alpha = m[4] === undefined ? 1 : Number(m[4]);
  if (!(alpha > 0.05)) return null;
  var hex = parseCssColorToHex('rgb(' + m[1] + ', ' + m[2] + ', ' + m[3] + ')');
  if (!hex) return null;
  var css = alpha >= 0.995
    ? hex
    : 'rgba(' + Math.round(Number(m[1])) + ', ' + Math.round(Number(m[2])) + ', ' + Math.round(Number(m[3])) + ', ' + alpha + ')';
  return { css: css, hex: hex, alpha: alpha };
}

// Keeps the chip's own text colour while it reads on the chip; otherwise white or near-black, whichever reads better.
function pickReadablePngChipText(textHex, chipBg) {
  if (!chipBg || chipBg.alpha < 0.6 || typeof core.getContrastRatio !== 'function') return textHex || '';
  if (textHex && core.getContrastRatio(textHex, chipBg.hex) >= 3) return textHex;
  var light = '#ffffff';
  var dark = '#10131c';
  return core.getContrastRatio(light, chipBg.hex) >= core.getContrastRatio(dark, chipBg.hex) ? light : dark;
}

function resolvePngInlineStyle(el, inherited, baseColorHex) {
  var cur = inherited || { color: '', bold: false, italic: false, parentComputed: baseColorHex || '' };
  if (!el || el.nodeType !== 1) return cur;
  var tag = el.tagName ? el.tagName.toUpperCase() : '';
  var bold = Boolean(cur.bold || tag === 'STRONG' || tag === 'B' || /^H[1-6]$/.test(tag));
  var italic = Boolean(cur.italic || tag === 'EM' || tag === 'I');
  var color = cur.color || '';
  var bg = cur.bg || '';
  var nextComputed = cur.parentComputed || baseColorHex || '';

  try {
    var inlineCol = el.style && el.style.color ? parseCssColorToHex(el.style.color) : '';
    if (!inlineCol && tag === 'FONT' && el.getAttribute) {
      inlineCol = parseCssColorToHex(el.getAttribute('color'));
    }
    var cs = window.getComputedStyle(el);
    var csCol = parseCssColorToHex(cs && cs.color) || nextComputed;
    if (cs && cs.fontWeight && (/^(bold|[6-9]00)$/i.test(String(cs.fontWeight)) || Number(cs.fontWeight) >= 600)) {
      bold = true;
    }
    if (cs && cs.fontStyle === 'italic') {
      italic = true;
    }
    if (inlineCol) {
      color = inlineCol;
    } else if (
      csCol &&
      csCol !== nextComputed &&
      (tag === 'A' ||
        tag === 'MARK' ||
        tag === 'CODE' ||
        tag === 'SPAN' ||
        (el.classList &&
          (el.classList.contains('PostMention') ||
            el.classList.contains('UserMention') ||
            el.classList.contains('GroupMention'))))
    ) {
      color = csCol;
    }
    nextComputed = csCol || nextComputed;

    var isChip = Boolean(el.classList &&
      (el.classList.contains('PostMention') ||
        el.classList.contains('UserMention') ||
        el.classList.contains('GroupMention')));
    if (isChip) {
      var chipBg = parsePngChipBackground(cs && cs.backgroundColor);
      if (chipBg) {
        bg = chipBg.css;
        color = pickReadablePngChipText(inlineCol || csCol || color, chipBg);
      }
    }
  } catch (_errStyle) {
    // ignore computed style errors
  }

  return {
    color: color,
    bold: bold,
    italic: italic,
    bg: bg,
    parentComputed: nextComputed
  };
}

function pushPngStyledText(runs, text, style) {
  if (!text) return;
  var color = style && style.color ? style.color : '';
  var bold = Boolean(style && style.bold);
  var italic = Boolean(style && style.italic);
  var bg = style && style.bg ? style.bg : '';
  var prev = runs.length ? runs[runs.length - 1] : null;
  if (prev && prev.color === color && prev.bold === bold && prev.italic === italic && (prev.bg || '') === bg) {
    prev.text += text;
  } else {
    runs.push({ text: text, color: color, bold: bold, italic: italic, bg: bg });
  }
}

function cleanPngStyledRuns(rawRuns) {
  if (!Array.isArray(rawRuns) || !rawRuns.length) return [];
  var lines = [[]];
  for (var i = 0; i < rawRuns.length; i++) {
    var r = rawRuns[i];
    if (!r || !r.text) continue;
    var parts = String(r.text).split('\n');
    for (var p = 0; p < parts.length; p++) {
      if (p > 0) lines.push([]);
      var chunk = parts[p];
      if (chunk) {
        pushPngStyledText(lines[lines.length - 1], chunk, r);
      }
    }
  }

  var trimmedLines = lines.map(function (lineRuns) {
    var arr = lineRuns.map(function (seg) {
      return { text: seg.text, color: seg.color, bold: seg.bold, italic: seg.italic, bg: seg.bg || '' };
    });
    while (arr.length && !arr[0].text.replace(/^[ \t]+/, '')) arr.shift();
    if (arr.length) arr[0].text = arr[0].text.replace(/^[ \t]+/, '');
    while (arr.length && !arr[arr.length - 1].text.replace(/[ \t]+$/, '')) arr.pop();
    if (arr.length) arr[arr.length - 1].text = arr[arr.length - 1].text.replace(/[ \t]+$/, '');
    return arr;
  });

  while (trimmedLines.length && trimmedLines[0].length === 0) trimmedLines.shift();
  while (trimmedLines.length && trimmedLines[trimmedLines.length - 1].length === 0) trimmedLines.pop();

  var out = [];
  var emptyStreak = 0;
  for (var li = 0; li < trimmedLines.length; li++) {
    var curLine = trimmedLines[li];
    if (!curLine.length) {
      emptyStreak++;
      if (emptyStreak >= 2) continue;
      pushPngStyledText(out, '\n', null);
    } else {
      emptyStreak = 0;
      if (li > 0) pushPngStyledText(out, '\n', null);
      for (var si = 0; si < curLine.length; si++) {
        pushPngStyledText(out, curLine[si].text, curLine[si]);
      }
    }
  }
  return out;
}

function collectPngStyledRuns(rootNode, skipEl, baseColorHex) {
  var baseHex = baseColorHex || getPngElementComputedColor(rootNode);
  var outRuns = [];
  var walk = function (node, style) {
    if (!node || node === skipEl) return;
    if (node.nodeType === 3) {
      var norm = (node.nodeValue || '').replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ');
      pushPngStyledText(outRuns, norm, style);
      return;
    }
    if (node.nodeType !== 1) return;
    if (
      node.classList &&
      (node.classList.contains('fp-collapse-toggle') ||
        node.classList.contains('fp-collapse-fade') ||
        node.classList.contains('fp-media-pop-btn') ||
        node.classList.contains('fp-post-header-actions'))
    ) {
      return;
    }
    var tag = node.tagName ? node.tagName.toUpperCase() : '';
    if (tag === 'SCRIPT' || tag === 'STYLE') return;
    if (tag === 'BR') {
      pushPngStyledText(outRuns, '\n', null);
      return;
    }
    var nextStyle = resolvePngInlineStyle(node, style, baseHex);
    if (tag === 'IMG') {
      var imgSrc = (node.getAttribute && (node.getAttribute('src') || node.getAttribute('data-src'))) || node.currentSrc || '';
      if (typeof core.isLikelyEmojiOrIconImage === 'function' && core.isLikelyEmojiOrIconImage(imgSrc, node.className)) {
        pushPngStyledText(outRuns, String((node.getAttribute && node.getAttribute('alt')) || '').trim(), nextStyle);
      }
      return;
    }
    if (node.classList && node.classList.contains('PostMention')) {
      var mName = (node.textContent || '').replace(/^[\s↩↪@]+/, '').trim();
      if (mName) pushPngStyledText(outRuns, '@' + mName, nextStyle);
      return;
    }
    var isBlock = tag === 'P' || tag === 'DIV' || tag === 'PRE' || tag === 'BLOCKQUOTE' || /^H[1-6]$/.test(tag);
    if (tag === 'LI') pushPngStyledText(outRuns, '\n• ', nextStyle);
    else if (isBlock) pushPngStyledText(outRuns, '\n\n', null);
    for (var c = 0; c < node.childNodes.length; c++) {
      walk(node.childNodes[c], nextStyle);
    }
    if (isBlock) pushPngStyledText(outRuns, '\n\n', null);
  };
  walk(rootNode, { color: '', bold: false, italic: false, parentComputed: baseHex });
  return cleanPngStyledRuns(outRuns);
}
