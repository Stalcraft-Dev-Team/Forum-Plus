// @ts-nocheck
// Короткие коды тем `FP1:` (`encodeShareCode`, `decodeShareCode`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function utf8ToBase64Url(str) {
  var bytes;
  if (typeof TextEncoder === 'function') {
    bytes = new TextEncoder().encode(str);
  } else {
    var binStr = unescape(encodeURIComponent(str));
    bytes = new Uint8Array(binStr.length);
    for (var i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
  }
  var b64 = '';
  if (typeof btoa === 'function') {
    var binary = '';
    for (var j = 0; j < bytes.length; j++) {
      binary += String.fromCharCode(bytes[j]);
    }
    b64 = btoa(binary);
  } else if (typeof Buffer !== 'undefined') {
    b64 = Buffer.from(bytes).toString('base64');
  } else {
    for (var k = 0; k < bytes.length; k += 3) {
      var b0 = bytes[k];
      var b1 = k + 1 < bytes.length ? bytes[k + 1] : 0;
      var b2 = k + 2 < bytes.length ? bytes[k + 2] : 0;
      var triplet = (b0 << 16) | (b1 << 8) | b2;
      b64 += B64_CHARS[(triplet >> 18) & 63];
      b64 += B64_CHARS[(triplet >> 12) & 63];
      b64 += k + 1 < bytes.length ? B64_CHARS[(triplet >> 6) & 63] : '=';
      b64 += k + 2 < bytes.length ? B64_CHARS[triplet & 63] : '=';
    }
  }
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64Url) {
  var b64 = String(b64Url || '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) {
    b64 += '=';
  }
  var bytes;
  if (typeof atob === 'function') {
    var binary = atob(b64);
    bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
  } else if (typeof Buffer !== 'undefined') {
    bytes = new Uint8Array(Buffer.from(b64, 'base64'));
  } else {
    var arr = [];
    for (var k = 0; k < b64.length; k += 4) {
      var c0 = B64_CHARS.indexOf(b64[k]);
      var c1 = B64_CHARS.indexOf(b64[k + 1]);
      var c2 = b64[k + 2] === '=' ? -1 : B64_CHARS.indexOf(b64[k + 2]);
      var c3 = b64[k + 3] === '=' ? -1 : B64_CHARS.indexOf(b64[k + 3]);
      if (c0 < 0 || c1 < 0) throw new Error('Invalid base64');
      var trip = (c0 << 18) | (c1 << 12) | ((c2 >= 0 ? c2 : 0) << 6) | (c3 >= 0 ? c3 : 0);
      arr.push((trip >> 16) & 255);
      if (c2 >= 0) arr.push((trip >> 8) & 255);
      if (c3 >= 0) arr.push(trip & 255);
    }
    bytes = new Uint8Array(arr);
  }
  if (typeof TextDecoder === 'function') {
    return new TextDecoder().decode(bytes);
  }
  var binOut = '';
  for (var m = 0; m < bytes.length; m++) {
    binOut += String.fromCharCode(bytes[m]);
  }
  return decodeURIComponent(escape(binOut));
}

function encodeShareCode(settingsObj, gradientObj) {
  var s = normalizeSettings(settingsObj);
  var g = normalizeGradient(gradientObj);
  var c = s.forumTheme === 'custom' ? s.customTheme : DEFAULT_CUSTOM_THEME;
  var payload = {
    t: [c.bg, c.surface, c.text, c.accent, c.header, c.control, c.border, c.muted],
    g: g.enabled ? [g.color, g.angle, g.intensity] : null,
    u: [
      s.ui.cardRadius,
      s.ui.cardOpacity,
      s.ui.cardBlur,
      isLocalFontId(s.ui.postFontFamily) ? 'system' : s.ui.postFontFamily,
      s.ui.postFontSize,
      s.ui.postLineHeight,
      s.ui.ambientEffect,
      s.ui.ambientIntensity,
      s.ui.ambientEffects,
      s.ui.rainFps,
      s.ui.liquidGlassMode,
      s.ui.customPostFontSizeEnabled,
      s.ui.customPostLineHeightEnabled
    ]
  };
  return 'FP1:' + utf8ToBase64Url(JSON.stringify(payload));
}

function decodeShareCode(rawCode) {
  if (typeof rawCode !== 'string') {
    return { ok: false, error: 'Вставьте короткий код вида FP1:...' };
  }
  var trimmed = rawCode.trim();
  if (!trimmed) {
    return { ok: false, error: 'Поле кода пустое.' };
  }
  var body = trimmed.indexOf('FP1:') === 0 ? trimmed.slice(4) : trimmed;
  if (!/^[A-Za-z0-9_-]+$/.test(body)) {
    return { ok: false, error: 'Некорректный формат короткого кода FP1:...' };
  }
  try {
    var parsed = JSON.parse(base64UrlToUtf8(body));
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.t) || parsed.t.length < 4) {
      return { ok: false, error: 'Повреждённый код темы.' };
    }
    var t = parsed.t;
    var customTheme = normalizeCustomTheme({
      bg: t[0],
      surface: t[1],
      text: t[2],
      accent: t[3],
      header: t[4],
      control: t[5],
      border: t[6],
      muted: t[7]
    });
    var gradArr = Array.isArray(parsed.g) ? parsed.g : null;
    var cleanGradient = gradArr
      ? normalizeGradient({ enabled: true, color: gradArr[0], angle: gradArr[1], intensity: gradArr[2] })
      : normalizeGradient(null);
    var u = Array.isArray(parsed.u) ? parsed.u : null;
    var decSingle = u && VALID_AMBIENT_EFFECTS.has(u[6]) ? u[6] : 'none';
    var decEffects = u
      ? normalizeAmbientEffectsList(Array.isArray(u[8]) ? u[8] : undefined, decSingle)
      : [];
    var postFontSize = u ? clampNumber(u[4], 12, 18, DEFAULT_UI_CONFIG.postFontSize) : DEFAULT_UI_CONFIG.postFontSize;
    var uiPartial = u
      ? {
          cardRadius: clampNumber(u[0], 0, 24, DEFAULT_UI_CONFIG.cardRadius),
          cardOpacity: clampNumber(u[1], 20, 100, DEFAULT_UI_CONFIG.cardOpacity),
          cardBlur: clampNumber(u[2], 0, 24, DEFAULT_UI_CONFIG.cardBlur),
          postFontFamily: VALID_FONT_FAMILIES.has(u[3]) ? u[3] : DEFAULT_UI_CONFIG.postFontFamily,
          postFontSize: postFontSize,
          customPostFontSizeEnabled: normalizeCustomPostFontSizeEnabled(u[11], postFontSize),
          customPostLineHeightEnabled: typeof u[12] === 'boolean' ? u[12] : DEFAULT_UI_CONFIG.customPostLineHeightEnabled,
          postLineHeight: clampNumber(u[5], 120, 200, DEFAULT_UI_CONFIG.postLineHeight),
          ambientEffect: decEffects[0] || 'none',
          ambientEffects: decEffects,
          ...(u.length > 9 ? { rainFps: normalizeRainFps(u[9]) } : {}),
          ...(u.length > 10 ? { liquidGlassMode: normalizeLiquidGlassMode(u[10]) } : {}),
          ambientIntensity: clampNumber(u[7] == null ? 60 : u[7], 20, 100, 60)
        }
      : null;
    return {
      ok: true,
      bundle: {
        customTheme: customTheme,
        gradient: cleanGradient,
        ui: uiPartial
      }
    };
  } catch (_err) {
    return { ok: false, error: 'Не удалось расшифровать код темы.' };
  }
}
