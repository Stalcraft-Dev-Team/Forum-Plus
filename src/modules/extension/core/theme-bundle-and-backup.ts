// @ts-nocheck
// Экспорт и импорт тем, полный бэкап настроек (`exportThemeBundle`, `exportFullBackup`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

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
      customPostFontSizeEnabled: s.ui.customPostFontSizeEnabled,
      postFontFamily: isLocalFontId(s.ui.postFontFamily) ? 'system' : s.ui.postFontFamily,
      customPostLineHeightEnabled: s.ui.customPostLineHeightEnabled,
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
    if (has('postFontSize')) {
      partial.postFontSize = clampNumber(rawUi.postFontSize, 12, 18, DEFAULT_UI_CONFIG.postFontSize);
      partial.customPostFontSizeEnabled = normalizeCustomPostFontSizeEnabled(rawUi.customPostFontSizeEnabled, partial.postFontSize);
    } else if (typeof rawUi.customPostFontSizeEnabled === 'boolean') {
      partial.customPostFontSizeEnabled = rawUi.customPostFontSizeEnabled;
    }
    if (has('postFontFamily') && VALID_FONT_FAMILIES.has(rawUi.postFontFamily)) partial.postFontFamily = rawUi.postFontFamily;
    if (has('postLineHeight')) {
      partial.postLineHeight = clampNumber(rawUi.postLineHeight, 120, 200, DEFAULT_UI_CONFIG.postLineHeight);
      partial.customPostLineHeightEnabled = DEFAULT_UI_CONFIG.customPostLineHeightEnabled;
    }
    if (typeof rawUi.customPostLineHeightEnabled === 'boolean') partial.customPostLineHeightEnabled = rawUi.customPostLineHeightEnabled;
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

function normalizeSevenTvFavorites(value) {
  var items = new Map();
  if (Array.isArray(value)) {
    for (var entry of value) {
      if (typeof entry?.id === 'string' && /^[a-z\d]{24,26}$/i.test(entry.id) &&
          typeof entry.name === 'string' && /^[^\s:]{1,100}$/u.test(entry.name)) {
        items.set(entry.id, { id: entry.id, name: entry.name });
      }
    }
  }
  return Array.from(items.values());
}

function exportFullBackup(settingsObj, gradientObj, presetsArr, templatesArr, sevenTvFavorites, compact) {
  var backedUpSettings = normalizeSettings(settingsObj);
  if (isLocalFontId(backedUpSettings.ui.postFontFamily)) backedUpSettings.ui.postFontFamily = 'system';
  return JSON.stringify({
    format: 'forum-plus-backup',
    version: 4,
    exportedAt: new Date().toISOString(),
    settings: backedUpSettings,
    gradient: normalizeGradient(gradientObj),
    presets: normalizePresetsArray(presetsArr),
    templates: normalizeComposerTemplates(templatesArr),
    sevenTvFavorites: normalizeSevenTvFavorites(sevenTvFavorites)
  }, null, compact ? 0 : 2);
}

// Нормализаторы подставляют значения по умолчанию. До их вызова отличаем
// резервную копию от темы и проверяем разделы, которые заменят местные данные.
function isBackupRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isBackupSection(value, defaults) {
  if (!isBackupRecord(value)) return false;
  var known = Object.keys(value).filter(function (key) { return Object.hasOwn(defaults, key); });
  return known.length > 0 && known.every(function (key) {
    var expected = defaults[key];
    if (Array.isArray(expected)) {
      return Array.isArray(value[key]) && value[key].every(function (entry) { return typeof entry === 'string'; });
    }
    if (isBackupRecord(expected)) return isBackupRecord(value[key]);
    return typeof value[key] === typeof expected;
  });
}

function isBackupSettings(value) {
  if (!isBackupSection(value, DEFAULT_SETTINGS) || !isBackupSection(value.ui, DEFAULT_UI_CONFIG)) return false;
  if (value.customTheme !== undefined && !isBackupSection(value.customTheme, DEFAULT_CUSTOM_THEME)) return false;
  if (!value.ui.userNotes) return true;
  return Object.values(value.ui.userNotes).every(function (note) { return typeof note === 'string' && note.trim(); });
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
  if (!isBackupRecord(parsed)) {
    return { ok: false, error: 'Неверная структура резервной копии.' };
  }
  if (parsed.format === 'forum-plus-theme' || (!parsed.settings && parsed.customTheme)) {
    return { ok: false, error: 'Это JSON темы. Откройте «Оформление» и нажмите «Применить JSON».' };
  }
  var tagged = parsed.format !== undefined;
  if (tagged && parsed.format !== 'forum-plus-backup') {
    return { ok: false, error: 'Неизвестный формат резервной копии Forum+.' };
  }
  if ((tagged || parsed.version !== undefined) && ![2, 3, 4].includes(parsed.version)) {
    return { ok: false, error: 'Эта версия резервной копии не поддерживается.' };
  }
  // В копиях с меткой формата проверяем все разделы, которые экспортировала эта версия.
  var invalid = { ok: false, error: 'В резервной копии отсутствуют или повреждены данные. Импорт отменён.' };
  if (!isBackupSettings(parsed.settings)) return invalid;
  if ((tagged || parsed.gradient !== undefined) && !isBackupSection(parsed.gradient, DEFAULT_GRADIENT)) return invalid;
  if (tagged || parsed.presets !== undefined) {
    if (!Array.isArray(parsed.presets) || parsed.presets.length > 5 || !parsed.presets.every(function (item) {
      return isBackupRecord(item) && isBackupSection(item.theme, DEFAULT_CUSTOM_THEME);
    })) return invalid;
  }
  if ((tagged && parsed.version >= 3) || parsed.templates !== undefined) {
    if (!Array.isArray(parsed.templates) || parsed.templates.length > COMPOSER_TEMPLATES_LIMIT ||
        !parsed.templates.every(function (item) { return isBackupRecord(item) && typeof item.body === 'string' && item.body.trim(); })) return invalid;
  }
  if ((tagged && parsed.version >= 4) || parsed.sevenTvFavorites !== undefined) {
    if (!Array.isArray(parsed.sevenTvFavorites)) return invalid;
  }

  return {
    ok: true,
    backup: {
      settings: normalizeSettings(parsed.settings),
      gradient: normalizeGradient(parsed.gradient),
      presets: normalizePresetsArray(parsed.presets),
      hasTemplates: parsed.templates !== undefined,
      templates: normalizeComposerTemplates(parsed.templates),
      sevenTvFavorites: normalizeSevenTvFavorites(parsed.sevenTvFavorites)
    }
  };
}
