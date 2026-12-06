  function exportFullBackup(settingsObj, gradientObj, presetsArr) {
    return JSON.stringify({
      format: 'forum-plus-backup',
      version: 2,
      exportedAt: new Date().toISOString(),
      settings: normalizeSettings(settingsObj),
      gradient: normalizeGradient(gradientObj),
      presets: normalizePresetsArray(presetsArr)
    }, null, 2);
  }

  function parseFullBackup(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) {
      return { ok: false, error: 'Файл резервной копии пуст.' };
    }
    var parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (_err) {
      return { ok: false, error: 'Некорректный JSON в файле резервной копии.' };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Неверная структура резервной копии.' };
    }
    if (!parsed.settings && !parsed.customTheme) {
      return { ok: false, error: 'В файле не найдены настройки Forum+.' };
    }

    var cleanSettings = parsed.settings
      ? normalizeSettings(parsed.settings)
      : normalizeSettings({
          forumTheme: parsed.forumTheme || 'custom',
          customTheme: parsed.customTheme,
          ui: parsed.ui
        });

    var cleanGradient = normalizeGradient(parsed.gradient);
    var cleanPresets = normalizePresetsArray(parsed.presets);

    return {
      ok: true,
      backup: {
        settings: cleanSettings,
        gradient: cleanGradient,
        presets: cleanPresets
      }
    };
  }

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
        s.ui.postFontFamily,
        s.ui.postFontSize,
        s.ui.postLineHeight,
        s.ui.ambientEffect,
        s.ui.ambientIntensity,
        s.ui.ambientEffects,
        s.ui.rainFps,
        s.ui.liquidGlassMode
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
      var uiPartial = u
        ? {
            cardRadius: clampNumber(u[0], 0, 24, DEFAULT_UI_CONFIG.cardRadius),
            cardOpacity: clampNumber(u[1], 20, 100, DEFAULT_UI_CONFIG.cardOpacity),
            cardBlur: clampNumber(u[2], 0, 24, DEFAULT_UI_CONFIG.cardBlur),
            postFontFamily: VALID_FONT_FAMILIES.has(u[3]) ? u[3] : DEFAULT_UI_CONFIG.postFontFamily,
            postFontSize: clampNumber(u[4], 12, 18, DEFAULT_UI_CONFIG.postFontSize),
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

  var VALID_PROFILE_FRAME_STYLES = new Set(['none', 'glow', 'gradient', 'dashed']);

  var DEFAULT_PROFILE_THEME = {
    bannerUrl: '',
    bannerPosX: 50,
    bannerPosY: 50,
    bannerZoom: 100,
    avatarUrl: '',
    avatarPosX: 50,
    avatarPosY: 50,
    avatarZoom: 110,
    avatarFreezeFrame: -1,
    frameUrl: '',
    bgUrl: '',
    accentColor: '#38bdf8',
    surfaceColor: '#131722',
    textColor: '#f1f5f9',
    cardOpacity: 88,
    cardBlur: 10,
    radius: 16,
    status: '',
    frameStyle: 'none',
    links: []
  };

  var PROFILE_PRESETS = {
    cyber: {
      bannerUrl: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1200&q=80',
      bgUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80',
      accentColor: '#38bdf8',
      surfaceColor: '#0f172a',
      textColor: '#f1f5f9',
      cardOpacity: 84,
      cardBlur: 10,
      radius: 18,
      frameStyle: 'glow',
      status: 'Кибер-режим Forum+'
    },
    zone: {
      bannerUrl: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=80',
      bgUrl: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1200&q=80',
      accentColor: '#34d399',
      surfaceColor: '#0d1b16',
      textColor: '#ecfdf5',
      cardOpacity: 86,
      cardBlur: 8,
      radius: 14,
      frameStyle: 'gradient',
      status: 'В рейде по Зоне'
    },
    sunset: {
      bannerUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80',
      bgUrl: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80',
      accentColor: '#fb7185',
      surfaceColor: '#1f1224',
      textColor: '#fdf2f8',
      cardOpacity: 85,
      cardBlur: 12,
      radius: 20,
      frameStyle: 'gradient',
      status: 'Тёплый закат'
    },
    ice: {
      bannerUrl: 'https://images.unsplash.com/photo-1483728642387-6c3bdd6c93e5?auto=format&fit=crop&w=1200&q=80',
      bgUrl: 'https://images.unsplash.com/photo-1516912481808-3406841bd33c?auto=format&fit=crop&w=1200&q=80',
      accentColor: '#7dd3fc',
      surfaceColor: '#0c1829',
      textColor: '#f0f9ff',
      cardOpacity: 86,
      cardBlur: 12,
      radius: 16,
      frameStyle: 'glow',
      status: 'Ледяной фронт'
    }
  };


