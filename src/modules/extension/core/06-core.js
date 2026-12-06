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
      border: border,
      text: text,
      heading: isLight ? mixHexColors(text, '#000000', 0.25) : mixHexColors(text, '#ffffff', 0.4),
      muted: muted,
      accent: accent,
      accentRgb: accentRgb,
      onAccent: relativeLuminance(accent) > 0.42 ? '#090d16' : '#f8fafc'
    };
  }

  function exportThemeBundle(settingsObj, gradientObj) {
    var s = normalizeSettings(settingsObj);
    var g = normalizeGradient(gradientObj);
    return JSON.stringify({
      format: 'forum-plus-theme',
      version: 1,
      forumTheme: s.forumTheme === 'default' ? 'custom' : s.forumTheme,
      customTheme: s.customTheme,
      gradient: g,
      ui: {
        smoothAnimations: s.ui.smoothAnimations,
        cardRadius: s.ui.cardRadius,
        cardOpacity: s.ui.cardOpacity,
        cardBlur: s.ui.cardBlur,
        postFontSize: s.ui.postFontSize,
        postFontFamily: s.ui.postFontFamily,
        postLineHeight: s.ui.postLineHeight,
        compactHeader: s.ui.compactHeader,
        hoverHighlight: s.ui.hoverHighlight,
        bgImageEnabled: s.ui.bgImageEnabled,
        bgImageUrl: s.ui.bgImageUrl,
        bgImageDim: s.ui.bgImageDim,
        bgImageBlur: s.ui.bgImageBlur,
        ambientEffects: s.ui.ambientEffects,
        ambientIntensity: s.ui.ambientIntensity,
        rainFps: s.ui.rainFps,
        liquidGlassMode: s.ui.liquidGlassMode
      }
    }, null, 2);
  }

  function parseImportedThemeBundle(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) {
      return { ok: false, error: 'Вставьте JSON темы.' };
    }
    var parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (_err) {
      return { ok: false, error: 'Некорректный формат JSON.' };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'JSON должен содержать объект темы.' };
    }

    var themeSource = parsed.customTheme && typeof parsed.customTheme === 'object'
      ? parsed.customTheme
      : parsed.theme && typeof parsed.theme === 'object'
      ? parsed.theme
      : parsed;

    var hasAnyColor = ['bg', 'surface', 'text', 'accent', 'header', 'control', 'border', 'muted'].some(function (k) {
      return typeof themeSource[k] === 'string' && /^#?[0-9a-f]{3,6}$/i.test(themeSource[k].trim());
    });

    if (!hasAnyColor) {
      return { ok: false, error: 'В JSON не найдены цвета темы.' };
    }

    var cleanTheme = normalizeCustomTheme(themeSource);
    var cleanGradient = normalizeGradient(parsed.gradient);
    var cleanUiPartial = null;
    if (parsed.ui && typeof parsed.ui === 'object' && !Array.isArray(parsed.ui)) {
      var rawUi = parsed.ui;
      var has = function (k) { return Object.prototype.hasOwnProperty.call(rawUi, k); };
      var partial = {};
      if (has('smoothAnimations') && typeof rawUi.smoothAnimations === 'boolean') partial.smoothAnimations = rawUi.smoothAnimations;
      if (has('cardRadius')) partial.cardRadius = clampNumber(rawUi.cardRadius, 0, 24, DEFAULT_UI_CONFIG.cardRadius);
      if (has('cardOpacity')) partial.cardOpacity = clampNumber(rawUi.cardOpacity, 20, 100, DEFAULT_UI_CONFIG.cardOpacity);
      if (has('cardBlur')) partial.cardBlur = clampNumber(rawUi.cardBlur, 0, 24, DEFAULT_UI_CONFIG.cardBlur);
      if (has('postFontSize')) partial.postFontSize = clampNumber(rawUi.postFontSize, 12, 18, DEFAULT_UI_CONFIG.postFontSize);
      if (has('postFontFamily') && VALID_FONT_FAMILIES.has(rawUi.postFontFamily)) partial.postFontFamily = rawUi.postFontFamily;
      if (has('postLineHeight')) partial.postLineHeight = clampNumber(rawUi.postLineHeight, 120, 200, DEFAULT_UI_CONFIG.postLineHeight);
      if (has('compactHeader') && typeof rawUi.compactHeader === 'boolean') partial.compactHeader = rawUi.compactHeader;
      if (has('hoverHighlight') && typeof rawUi.hoverHighlight === 'boolean') partial.hoverHighlight = rawUi.hoverHighlight;
      if (has('bgImageEnabled') && typeof rawUi.bgImageEnabled === 'boolean') partial.bgImageEnabled = rawUi.bgImageEnabled;
      if (has('bgImageUrl')) partial.bgImageUrl = normalizeBackgroundUrl(rawUi.bgImageUrl);
      if (has('bgImageDim')) partial.bgImageDim = clampNumber(rawUi.bgImageDim, 0, 92, DEFAULT_UI_CONFIG.bgImageDim);
      if (has('bgImageBlur')) partial.bgImageBlur = clampNumber(rawUi.bgImageBlur, 0, 24, DEFAULT_UI_CONFIG.bgImageBlur);
      if (has('ambientEffects') || has('ambientEffect')) {
        var effs = normalizeAmbientEffectsList(rawUi.ambientEffects, rawUi.ambientEffect);
        partial.ambientEffects = effs;
        partial.ambientEffect = effs[0] || 'none';
      }
      if (has('ambientIntensity')) partial.ambientIntensity = clampNumber(rawUi.ambientIntensity, 20, 100, DEFAULT_UI_CONFIG.ambientIntensity);
      if (has('rainFps')) partial.rainFps = normalizeRainFps(rawUi.rainFps);
      if (has('liquidGlassMode')) partial.liquidGlassMode = normalizeLiquidGlassMode(rawUi.liquidGlassMode);
      if (Object.keys(partial).length > 0) cleanUiPartial = partial;
    }

    return {
      ok: true,
      bundle: {
        customTheme: cleanTheme,
        gradient: cleanGradient,
        ui: cleanUiPartial
      }
    };
  }

  function normalizePresetsArray(rawPresets) {
    if (!Array.isArray(rawPresets)) {
      return [];
    }
    var out = [];
    for (var i = 0; i < rawPresets.length && out.length < 5; i++) {
      var item = rawPresets[i];
      if (!item || typeof item !== 'object') continue;
      out.push({
        name: typeof item.name === 'string' && item.name.trim()
          ? item.name.trim().slice(0, 32)
          : ('Шаблон ' + (out.length + 1)),
        theme: normalizeCustomTheme(item.theme),
        gradient: normalizeGradient(item.gradient),
        ui: item.ui && typeof item.ui === 'object'
          ? {
              cardRadius: clampNumber(item.ui.cardRadius, 0, 24, DEFAULT_UI_CONFIG.cardRadius),
              cardOpacity: clampNumber(item.ui.cardOpacity, 20, 100, DEFAULT_UI_CONFIG.cardOpacity),
              cardBlur: clampNumber(item.ui.cardBlur, 0, 24, DEFAULT_UI_CONFIG.cardBlur),
              compactHeader: Boolean(item.ui.compactHeader)
            }
          : undefined
      });
    }
    return out;
  }

