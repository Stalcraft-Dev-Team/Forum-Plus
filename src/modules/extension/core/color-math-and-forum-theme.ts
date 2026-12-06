// @ts-nocheck
// Цвета, контраст WCAG, HSL и палитра форума (`getContrastRatio`, `resolveForumTheme`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function hexToRgbTuple(hex) {
  var clean = normalizeHexColor(hex, '#000000').slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ];
}

function rgbToHex(r, g, b) {
  var clamp = function (v) {
    return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  };
  return '#' + clamp(r) + clamp(g) + clamp(b);
}

function mixHexColors(hexA, hexB, weightB) {
  var a = hexToRgbTuple(hexA);
  var b = hexToRgbTuple(hexB);
  var w = typeof weightB === 'number' ? Math.max(0, Math.min(1, weightB)) : 0.5;
  return rgbToHex(
    a[0] + (b[0] - a[0]) * w,
    a[1] + (b[1] - a[1]) * w,
    a[2] + (b[2] - a[2]) * w
  );
}

function relativeLuminance(hex) {
  var rgb = hexToRgbTuple(hex).map(function (c) {
    var s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function getContrastRatio(hexA, hexB) {
  var lumA = relativeLuminance(hexA);
  var lumB = relativeLuminance(hexB);
  var lighter = Math.max(lumA, lumB);
  var darker = Math.min(lumA, lumB);
  var ratio = (lighter + 0.05) / (darker + 0.05);
  return Math.round(ratio * 100) / 100;
}

function getThemeContrastSummary(themeObj) {
  var c = normalizeCustomTheme(themeObj);
  var cardRatio = getContrastRatio(c.text, c.surface);
  var bgRatio = getContrastRatio(c.text, c.bg);
  var mutedRatio = getContrastRatio(c.muted, c.surface);
  var minMain = Math.min(cardRatio, bgRatio);

  var level = 'LOW';
  var label = 'Низкий контраст';
  if (minMain >= 7) {
    level = 'AAA';
    label = 'Отличная читаемость (AAA)';
  } else if (minMain >= 4.5) {
    level = 'AA';
    label = 'Хорошая читаемость (AA)';
  }

  return {
    cardRatio: cardRatio,
    bgRatio: bgRatio,
    mutedRatio: mutedRatio,
    minMain: minMain,
    level: level,
    label: label
  };
}

function hexToHsl(hex) {
  var rgb = hexToRgbTuple(hex);
  var r = rgb[0] / 255;
  var g = rgb[1] / 255;
  var b = rgb[2] / 255;
  var max = Math.max(r, g, b);
  var min = Math.min(r, g, b);
  var h = 0;
  var s = 0;
  var l = (max + min) / 2;
  if (max !== min) {
    var d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) {
      h = (g - b) / d + (g < b ? 6 : 0);
    } else if (max === g) {
      h = (b - r) / d + 2;
    } else {
      h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100)
  };
}

function hslToHex(h, s, l) {
  var hue = ((Number(h) || 0) % 360 + 360) % 360;
  var sat = Math.max(0, Math.min(100, Number(s) || 0)) / 100;
  var light = Math.max(0, Math.min(100, Number(l) || 0)) / 100;
  var c = (1 - Math.abs(2 * light - 1)) * sat;
  var x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  var m = light - c / 2;
  var r1 = 0;
  var g1 = 0;
  var b1 = 0;
  if (hue < 60) {
    r1 = c; g1 = x; b1 = 0;
  } else if (hue < 120) {
    r1 = x; g1 = c; b1 = 0;
  } else if (hue < 180) {
    r1 = 0; g1 = c; b1 = x;
  } else if (hue < 240) {
    r1 = 0; g1 = x; b1 = c;
  } else if (hue < 300) {
    r1 = x; g1 = 0; b1 = c;
  } else {
    r1 = c; g1 = 0; b1 = x;
  }
  return rgbToHex((r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255);
}

function resolveForumTheme(settingsObj) {
  var s = normalizeSettings(settingsObj);
  if (s.forumTheme !== 'custom') {
    return null;
  }

  var baseColors = s.customTheme;
  var bg = normalizeHexColor(baseColors.bg, DEFAULT_CUSTOM_THEME.bg);
  var surface = normalizeHexColor(baseColors.surface, DEFAULT_CUSTOM_THEME.surface);
  var text = normalizeHexColor(baseColors.text, DEFAULT_CUSTOM_THEME.text);
  var accent = normalizeHexColor(baseColors.accent, DEFAULT_CUSTOM_THEME.accent);
  var headerBg = normalizeHexColor(baseColors.header, DEFAULT_CUSTOM_THEME.header);
  var controlBg = normalizeHexColor(baseColors.control, DEFAULT_CUSTOM_THEME.control);
  var border = normalizeHexColor(baseColors.border, DEFAULT_CUSTOM_THEME.border);
  var muted = normalizeHexColor(baseColors.muted, DEFAULT_CUSTOM_THEME.muted);
  var isLight = relativeLuminance(bg) > 0.42;
  var accentRgb = hexToRgbTuple(accent).join(', ');
  var surfaceRgb = hexToRgbTuple(surface).join(', ');
  var headerRgb = hexToRgbTuple(headerBg).join(', ');
  var textRgb = hexToRgbTuple(text).join(', ');
  var controlRgb = hexToRgbTuple(controlBg).join(', ');
  var borderRgb = hexToRgbTuple(border).join(', ');
  var cardAlpha = Number((s.ui.cardOpacity / 100).toFixed(2));

  return {
    id: s.forumTheme,
    isLight: isLight,
    bg: bg,
    shaded: mixHexColors(bg, surface, 0.58),
    surface: surface,
    surfaceRgb: surfaceRgb,
    surfaceRgba: 'rgba(' + surfaceRgb + ', ' + cardAlpha + ')',
    headerBg: headerBg,
    headerRgb: headerRgb,
    controlBg: controlBg,
    controlRgb: controlRgb,
    border: border,
    borderRgb: borderRgb,
    text: text,
    textRgb: textRgb,
    heading: isLight ? mixHexColors(text, '#000000', 0.25) : mixHexColors(text, '#ffffff', 0.4),
    muted: muted,
    accent: accent,
    accentRgb: accentRgb,
    onAccent: relativeLuminance(accent) > 0.42 ? '#090d16' : '#f8fafc'
  };
}
