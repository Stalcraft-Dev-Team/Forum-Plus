// @ts-nocheck
// Нормализация темы, градиента, интерфейса и всех настроек (`normalizeSettings`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function normalizeCustomTheme(raw) {
  var input = raw && typeof raw === 'object' ? raw : {};
  return {
    bg: normalizeHexColor(input.bg, DEFAULT_CUSTOM_THEME.bg),
    surface: normalizeHexColor(input.surface, DEFAULT_CUSTOM_THEME.surface),
    text: normalizeHexColor(input.text, DEFAULT_CUSTOM_THEME.text),
    accent: normalizeHexColor(input.accent, DEFAULT_CUSTOM_THEME.accent),
    header: normalizeHexColor(input.header, DEFAULT_CUSTOM_THEME.header),
    control: normalizeHexColor(input.control, DEFAULT_CUSTOM_THEME.control),
    border: normalizeHexColor(input.border, DEFAULT_CUSTOM_THEME.border),
    muted: normalizeHexColor(input.muted, DEFAULT_CUSTOM_THEME.muted)
  };
}

function normalizeGradient(raw) {
  var input = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_GRADIENT.enabled,
    color: normalizeHexColor(input.color, DEFAULT_GRADIENT.color),
    angle: clampNumber(input.angle, 0, 360, DEFAULT_GRADIENT.angle),
    intensity: clampNumber(
      input.intensity == null ? DEFAULT_GRADIENT.intensity : input.intensity,
      0,
      100,
      DEFAULT_GRADIENT.intensity
    )
  };
}

function normalizeRainFps(value) {
  return value === 'display' ? 'display' : DEFAULT_UI_CONFIG.rainFps;
}

function normalizeLiquidGlassMode(value) {
  return value === 'light' ? 'light' : DEFAULT_UI_CONFIG.liquidGlassMode;
}

function normalizeAmbientEffectsList(rawList, legacySingle) {
  var out = [];
  if (Array.isArray(rawList)) {
    for (var i = 0; i < rawList.length; i++) {
      var id = typeof rawList[i] === 'string' ? rawList[i] : '';
      if (id && id !== 'none' && VALID_AMBIENT_EFFECTS.has(id) && out.indexOf(id) === -1) {
        out.push(id);
        if (out.length >= 2) break;
      }
    }
    return out;
  }
  if (typeof legacySingle === 'string' && legacySingle !== 'none' && VALID_AMBIENT_EFFECTS.has(legacySingle)) {
    return [legacySingle];
  }
  return out;
}

function normalizeCustomPostFontSizeEnabled(value, postFontSize) {
  // Older settings saved 15 px even when the size slider was never used.
  return typeof value === 'boolean' ? value : postFontSize !== DEFAULT_UI_CONFIG.postFontSize;
}

function normalizeUiConfig(raw, legacyHighlight) {
  var input = raw && typeof raw === 'object' ? raw : {};
  var normalizedAmbientEffects = normalizeAmbientEffectsList(input.ambientEffects, input.ambientEffect);
  var postFontSize = clampNumber(input.postFontSize, 12, 18, DEFAULT_UI_CONFIG.postFontSize);
  var fallbackHover = typeof legacyHighlight === 'boolean'
    ? legacyHighlight
    : DEFAULT_UI_CONFIG.hoverHighlight;

  return {
    smoothAnimations: typeof input.smoothAnimations === 'boolean'
      ? input.smoothAnimations
      : DEFAULT_UI_CONFIG.smoothAnimations,
    cardRadius: clampNumber(input.cardRadius, 0, 24, DEFAULT_UI_CONFIG.cardRadius),
    cardOpacity: clampNumber(input.cardOpacity, 20, 100, DEFAULT_UI_CONFIG.cardOpacity),
    cardBlur: clampNumber(input.cardBlur, 0, 24, DEFAULT_UI_CONFIG.cardBlur),
    postFontSize: postFontSize,
    customPostFontSizeEnabled: normalizeCustomPostFontSizeEnabled(input.customPostFontSizeEnabled, postFontSize),
    postFontFamily: VALID_FONT_FAMILIES.has(input.postFontFamily) || isLocalFontId(input.postFontFamily)
      ? input.postFontFamily
      : DEFAULT_UI_CONFIG.postFontFamily,
    customPostLineHeightEnabled: typeof input.customPostLineHeightEnabled === 'boolean'
      ? input.customPostLineHeightEnabled
      : DEFAULT_UI_CONFIG.customPostLineHeightEnabled,
    postLineHeight: clampNumber(
      input.postLineHeight == null ? DEFAULT_UI_CONFIG.postLineHeight : input.postLineHeight,
      120,
      200,
      DEFAULT_UI_CONFIG.postLineHeight
    ),
    feedWidthEnabled: typeof input.feedWidthEnabled === 'boolean'
      ? input.feedWidthEnabled
      : DEFAULT_UI_CONFIG.feedWidthEnabled,
    feedMaxWidth: clampNumber(
      input.feedMaxWidth == null ? DEFAULT_UI_CONFIG.feedMaxWidth : input.feedMaxWidth,
      680,
      1400,
      DEFAULT_UI_CONFIG.feedMaxWidth
    ),
    compactHeader: typeof input.compactHeader === 'boolean'
      ? input.compactHeader
      : DEFAULT_UI_CONFIG.compactHeader,
    notificationCountMode: input.notificationCountMode === 'standard' || input.notificationCountMode === 'number'
      ? input.notificationCountMode
      : DEFAULT_UI_CONFIG.notificationCountMode,
    hoverHighlight: typeof input.hoverHighlight === 'boolean'
      ? input.hoverHighlight
      : fallbackHover,
    scrubberTransparent: typeof input.scrubberTransparent === 'boolean'
      ? input.scrubberTransparent
      : DEFAULT_UI_CONFIG.scrubberTransparent,
    panelSide: VALID_PANEL_SIDES.has(input.panelSide)
      ? input.panelSide
      : DEFAULT_UI_CONFIG.panelSide,
    panelWidth: clampNumber(input.panelWidth, 320, 440, DEFAULT_UI_CONFIG.panelWidth),
    launcherVisible: typeof input.launcherVisible === 'boolean'
      ? input.launcherVisible
      : DEFAULT_UI_CONFIG.launcherVisible,
    launcherPosition: VALID_LAUNCHER_POSITIONS.has(input.launcherPosition)
      ? input.launcherPosition
      : DEFAULT_UI_CONFIG.launcherPosition,
    collapseLongPosts: typeof input.collapseLongPosts === 'boolean'
      ? input.collapseLongPosts
      : DEFAULT_UI_CONFIG.collapseLongPosts,
    longPostMaxHeight: clampNumber(
      input.longPostMaxHeight == null ? DEFAULT_UI_CONFIG.longPostMaxHeight : input.longPostMaxHeight,
      200,
      700,
      DEFAULT_UI_CONFIG.longPostMaxHeight
    ),
    collapseOverquotesEnabled: typeof input.collapseOverquotesEnabled === 'boolean'
      ? input.collapseOverquotesEnabled
      : DEFAULT_UI_CONFIG.collapseOverquotesEnabled,
    autoOpenSpoilers: typeof input.autoOpenSpoilers === 'boolean'
      ? input.autoOpenSpoilers
      : DEFAULT_UI_CONFIG.autoOpenSpoilers,
    gifAvatarFreezeOnHover: typeof input.gifAvatarFreezeOnHover === 'boolean'
      ? input.gifAvatarFreezeOnHover
      : DEFAULT_UI_CONFIG.gifAvatarFreezeOnHover,
    inlineBadgesEnabled: typeof input.inlineBadgesEnabled === 'boolean'
      ? input.inlineBadgesEnabled
      : DEFAULT_UI_CONFIG.inlineBadgesEnabled,
    showDevBadges: typeof input.showDevBadges === 'boolean'
      ? input.showDevBadges
      : DEFAULT_UI_CONFIG.showDevBadges,
    hideRegionBadges: input.hideRegionBadges === true,
    profileMusicEnabled: typeof input.profileMusicEnabled === 'boolean'
      ? input.profileMusicEnabled : DEFAULT_UI_CONFIG.profileMusicEnabled,
    profileMusicLoop: typeof input.profileMusicLoop === 'boolean'
      ? input.profileMusicLoop : DEFAULT_UI_CONFIG.profileMusicLoop,
    profileBannerDim: Number.isFinite(input.profileBannerDim)
      ? clampNumber(input.profileBannerDim, 0, 100, DEFAULT_UI_CONFIG.profileBannerDim) : DEFAULT_UI_CONFIG.profileBannerDim,
    profileMusicStyle: ['bars', 'wave', 'spectrum', 'minimal'].includes(input.profileMusicStyle)
      ? input.profileMusicStyle : DEFAULT_UI_CONFIG.profileMusicStyle,
    profileMusicHistory: typeof input.profileMusicHistory === 'boolean'
      ? input.profileMusicHistory : DEFAULT_UI_CONFIG.profileMusicHistory,
    profileMusicIntensity: Number.isFinite(input.profileMusicIntensity)
      ? clampNumber(input.profileMusicIntensity, 0, 100, DEFAULT_UI_CONFIG.profileMusicIntensity)
      : DEFAULT_UI_CONFIG.profileMusicIntensity,
    profileMusicVolume: Number.isFinite(input.profileMusicVolume)
      ? clampNumber(input.profileMusicVolume, 0, 100, 20) : DEFAULT_UI_CONFIG.profileMusicVolume,
    profileThemesEnabled: typeof input.profileThemesEnabled === 'boolean'
      ? input.profileThemesEnabled
      : DEFAULT_UI_CONFIG.profileThemesEnabled,
    profileEditButtonVisible: typeof input.profileEditButtonVisible === 'boolean'
      ? input.profileEditButtonVisible
      : DEFAULT_UI_CONFIG.profileEditButtonVisible,
    hideProfileBioChip: typeof input.hideProfileBioChip === 'boolean'
      ? input.hideProfileBioChip
      : DEFAULT_UI_CONFIG.hideProfileBioChip,
    hideProfileControls: typeof input.hideProfileControls === 'boolean'
      ? input.hideProfileControls
      : DEFAULT_UI_CONFIG.hideProfileControls,
    highlightOp: typeof input.highlightOp === 'boolean'
      ? input.highlightOp
      : DEFAULT_UI_CONFIG.highlightOp,
    vipHighlightEnabled: typeof input.vipHighlightEnabled === 'boolean'
      ? input.vipHighlightEnabled
      : DEFAULT_UI_CONFIG.vipHighlightEnabled,
    vipUsers: normalizeUserList(input.vipUsers, 30),
    showUserNotes: typeof input.showUserNotes === 'boolean'
      ? input.showUserNotes
      : DEFAULT_UI_CONFIG.showUserNotes,
    userNotes: normalizeUserNotesMap(input.userNotes),
    feedStopWordsEnabled: typeof input.feedStopWordsEnabled === 'boolean'
      ? input.feedStopWordsEnabled
      : DEFAULT_UI_CONFIG.feedStopWordsEnabled,
    feedStopWords: normalizeUserList(input.feedStopWords, 40),
    jumpToMyPostsEnabled: typeof input.jumpToMyPostsEnabled === 'boolean'
      ? input.jumpToMyPostsEnabled
      : DEFAULT_UI_CONFIG.jumpToMyPostsEnabled,
    safeLinksEnabled: typeof input.safeLinksEnabled === 'boolean'
      ? input.safeLinksEnabled
      : DEFAULT_UI_CONFIG.safeLinksEnabled,
    threadHistoryEnabled: typeof input.threadHistoryEnabled === 'boolean'
      ? input.threadHistoryEnabled
      : DEFAULT_UI_CONFIG.threadHistoryEnabled,
    threadStatsEnabled: typeof input.threadStatsEnabled === 'boolean'
      ? input.threadStatsEnabled
      : DEFAULT_UI_CONFIG.threadStatsEnabled,
    forumShortcutsEnabled: typeof input.forumShortcutsEnabled === 'boolean'
      ? input.forumShortcutsEnabled
      : DEFAULT_UI_CONFIG.forumShortcutsEnabled,
    composerPreviewEnabled: typeof input.composerPreviewEnabled === 'boolean'
      ? input.composerPreviewEnabled
      : DEFAULT_UI_CONFIG.composerPreviewEnabled,
    composerLayoutFixEnabled: typeof input.composerLayoutFixEnabled === 'boolean'
      ? input.composerLayoutFixEnabled
      : DEFAULT_UI_CONFIG.composerLayoutFixEnabled,
    composerTwoRowsEnabled: typeof input.composerTwoRowsEnabled === 'boolean'
      ? input.composerTwoRowsEnabled
      : DEFAULT_UI_CONFIG.composerTwoRowsEnabled,
    composerTemplatesEnabled: typeof input.composerTemplatesEnabled === 'boolean'
      ? input.composerTemplatesEnabled
      : DEFAULT_UI_CONFIG.composerTemplatesEnabled,
    sevenTvEnabled: typeof input.sevenTvEnabled === 'boolean'
      ? input.sevenTvEnabled
      : DEFAULT_UI_CONFIG.sevenTvEnabled,
    postBookmarksEnabled: typeof input.postBookmarksEnabled === 'boolean'
      ? input.postBookmarksEnabled
      : DEFAULT_UI_CONFIG.postBookmarksEnabled,
    postScreenshotEnabled: typeof input.postScreenshotEnabled === 'boolean'
      ? input.postScreenshotEnabled
      : DEFAULT_UI_CONFIG.postScreenshotEnabled,
    opOnlyFilterEnabled: typeof input.opOnlyFilterEnabled === 'boolean'
      ? input.opOnlyFilterEnabled
      : DEFAULT_UI_CONFIG.opOnlyFilterEnabled,
    dimReadThreadsEnabled: typeof input.dimReadThreadsEnabled === 'boolean'
      ? input.dimReadThreadsEnabled
      : DEFAULT_UI_CONFIG.dimReadThreadsEnabled,
    threadGalleryEnabled: typeof input.threadGalleryEnabled === 'boolean'
      ? input.threadGalleryEnabled
      : DEFAULT_UI_CONFIG.threadGalleryEnabled,
    mediaLightboxEnabled: typeof input.mediaLightboxEnabled === 'boolean'
      ? input.mediaLightboxEnabled
      : DEFAULT_UI_CONFIG.mediaLightboxEnabled,
    compactFeedEnabled: typeof input.compactFeedEnabled === 'boolean'
      ? input.compactFeedEnabled
      : DEFAULT_UI_CONFIG.compactFeedEnabled,
    sidebarCollapseEnabled: typeof input.sidebarCollapseEnabled === 'boolean'
      ? input.sidebarCollapseEnabled
      : DEFAULT_UI_CONFIG.sidebarCollapseEnabled,
    sidebarCollapsed: typeof input.sidebarCollapsed === 'boolean'
      ? input.sidebarCollapsed
      : DEFAULT_UI_CONFIG.sidebarCollapsed,
    highlightKeywordsEnabled: typeof input.highlightKeywordsEnabled === 'boolean'
      ? input.highlightKeywordsEnabled
      : DEFAULT_UI_CONFIG.highlightKeywordsEnabled,
    highlightKeywords: normalizeUserList(input.highlightKeywords, 30),
    hidePinnedEnabled: typeof input.hidePinnedEnabled === 'boolean'
      ? input.hidePinnedEnabled
      : DEFAULT_UI_CONFIG.hidePinnedEnabled,
    liveDiscussionEnabled: input.liveDiscussionEnabled === true,
    forumSearchEnabled: typeof input.forumSearchEnabled === 'boolean'
      ? input.forumSearchEnabled
      : DEFAULT_UI_CONFIG.forumSearchEnabled,
    exactPostTimeEnabled: typeof input.exactPostTimeEnabled === 'boolean'
      ? input.exactPostTimeEnabled
      : DEFAULT_UI_CONFIG.exactPostTimeEnabled,
    localTimeAndAgeEnabled: typeof input.localTimeAndAgeEnabled === 'boolean'
      ? input.localTimeAndAgeEnabled
      : DEFAULT_UI_CONFIG.localTimeAndAgeEnabled,
    threadSnoozeEnabled: typeof input.threadSnoozeEnabled === 'boolean'
      ? input.threadSnoozeEnabled
      : DEFAULT_UI_CONFIG.threadSnoozeEnabled,
    hotThreadIndicatorEnabled: typeof input.hotThreadIndicatorEnabled === 'boolean'
      ? input.hotThreadIndicatorEnabled
      : DEFAULT_UI_CONFIG.hotThreadIndicatorEnabled,
    bgImageEnabled: typeof input.bgImageEnabled === 'boolean'
      ? input.bgImageEnabled
      : DEFAULT_UI_CONFIG.bgImageEnabled,
    bgImageUrl: normalizeBackgroundUrl(input.bgImageUrl),
    bgImageDim: clampNumber(
      input.bgImageDim == null ? DEFAULT_UI_CONFIG.bgImageDim : input.bgImageDim,
      0,
      92,
      DEFAULT_UI_CONFIG.bgImageDim
    ),
    bgImageBlur: clampNumber(
      input.bgImageBlur == null ? DEFAULT_UI_CONFIG.bgImageBlur : input.bgImageBlur,
      0,
      24,
      DEFAULT_UI_CONFIG.bgImageBlur
    ),
    bgAutoPaletteEnabled: typeof input.bgAutoPaletteEnabled === 'boolean'
      ? input.bgAutoPaletteEnabled
      : DEFAULT_UI_CONFIG.bgAutoPaletteEnabled,
    ambientEffect: normalizedAmbientEffects[0] || 'none',
    ambientEffects: normalizedAmbientEffects,
    rainFps: normalizeRainFps(input.rainFps),
    liquidGlassMode: normalizeLiquidGlassMode(input.liquidGlassMode),
    ambientIntensity: clampNumber(
      input.ambientIntensity == null ? DEFAULT_UI_CONFIG.ambientIntensity : input.ambientIntensity,
      20,
      100,
      DEFAULT_UI_CONFIG.ambientIntensity
    ),
    cloudSyncEnabled: typeof input.cloudSyncEnabled === 'boolean'
      ? input.cloudSyncEnabled
      : DEFAULT_UI_CONFIG.cloudSyncEnabled,
    extensionTheme: VALID_EXTENSION_THEMES.has(input.extensionTheme)
      ? input.extensionTheme
      : DEFAULT_UI_CONFIG.extensionTheme,
    installedCatalogFonts: normalizeCatalogFontList(input.installedCatalogFonts),
    panelLayout: normalizePanelLayout(input.panelLayout),
    newYearMode: typeof input.newYearMode === 'boolean'
      ? input.newYearMode
      : DEFAULT_UI_CONFIG.newYearMode,
    newYearSnow: typeof input.newYearSnow === 'boolean'
      ? input.newYearSnow
      : DEFAULT_UI_CONFIG.newYearSnow,
    newYearGarland: typeof input.newYearGarland === 'boolean'
      ? input.newYearGarland
      : DEFAULT_UI_CONFIG.newYearGarland,
    newYearGlow: typeof input.newYearGlow === 'boolean'
      ? input.newYearGlow
      : DEFAULT_UI_CONFIG.newYearGlow,
    newYearAutoStopJan11: typeof input.newYearAutoStopJan11 === 'boolean'
      ? input.newYearAutoStopJan11
      : DEFAULT_UI_CONFIG.newYearAutoStopJan11
  };
}

function normalizeSettings(raw) {
  var input = raw && typeof raw === 'object' ? raw : {};
  var enabled = typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_SETTINGS.enabled;
  var forumTheme = typeof input.forumTheme === 'string' && VALID_FORUM_THEMES.has(input.forumTheme)
    ? input.forumTheme
    : DEFAULT_SETTINGS.forumTheme;
  var customTheme = normalizeCustomTheme(input.customTheme);
  var ui = normalizeUiConfig(input.ui, input.highlightHoveredPost);
  var highlightHoveredPost = typeof input.highlightHoveredPost === 'boolean'
    ? input.highlightHoveredPost
    : ui.hoverHighlight;

  ui.hoverHighlight = highlightHoveredPost;

  return {
    enabled: enabled,
    highlightHoveredPost: highlightHoveredPost,
    forumTheme: forumTheme,
    customTheme: customTheme,
    ui: ui
  };
}

// Набор меняет только эти поля. Списки, параметры панели и сохранённые
// значения эффектов берём из текущей записи под блокировкой в фоне.
function getEnhancementDefaults(ui) {
  var defaults = { postFontFamily: 'system', cardBlur: 0, ambientEffect: 'none', ambientEffects: [], notificationCountMode: 'standard' };
  var retainedSwitches = new Set(['launcherVisible', 'cloudSyncEnabled', 'newYearSnow', 'newYearGarland', 'newYearGlow', 'newYearAutoStopJan11']);
  Object.keys(ui).forEach(function (key) {
    if (typeof ui[key] === 'boolean' && !retainedSwitches.has(key)) defaults[key] = false;
  });
  return defaults;
}

function disableForumEnhancements(raw) {
  var current = normalizeSettings(raw);
  Object.assign(current.ui, getEnhancementDefaults(current.ui));
  current.enabled = true;
  current.forumTheme = 'default';
  current.highlightHoveredPost = false;
  return current;
}

var STARTER_QOL_FEATURES = {
  postScreenshotEnabled: 'Скриншот поста карточкой (PNG)',
  mediaLightboxEnabled: 'Просмотр медиа как в мессенджере',
  inlineBadgesEnabled: 'Значки за ником',
  safeLinksEnabled: 'Проверка замаскированных ссылок',
  forumSearchEnabled: 'Фильтры поиска Forum+',
  liveDiscussionEnabled: 'Автообновление открытой темы на видимой вкладке',
  threadSnoozeEnabled: 'Временное скрытие тем',
  postBookmarksEnabled: 'Закладки на любые сообщения',
  threadHistoryEnabled: 'История посещённых тем',
  sidebarCollapseEnabled: 'Сворачиваемое меню разделов форума',
  composerTemplatesEnabled: 'Шаблоны сообщений в редакторе'
};

var STARTER_VISUAL_FEATURES = {
  hideRegionBadges: 'Скрытие значков региона',
  composerPreviewEnabled: 'Боковая студия редактора и предпросмотр',
  dimReadThreadsEnabled: 'Приглушать прочитанные темы',
  hotThreadIndicatorEnabled: 'Огонёк «Горячей темы»',
  highlightOp: 'Выделять автора темы (OP)',
  smoothAnimations: 'Плавные анимации',
  hoverHighlight: 'Подсветка поста под курсором',
  scrubberTransparent: 'Прозрачный скроллер справа',
  showDevBadges: 'Значки «forum+ dev»'
};

function buildStarterForumSettings(raw, preset, sevenTvOptIn) {
  var current = disableForumEnhancements(raw);
  var visual = preset === 'qol-visual';
  if (preset === 'qol' || visual) {
    Object.keys(STARTER_QOL_FEATURES).forEach(function (key) { current.ui[key] = true; });
  }
  if (visual) {
    Object.keys(STARTER_VISUAL_FEATURES).forEach(function (key) { current.ui[key] = true; });
  }
  if (visual) current.ui.notificationCountMode = 'forum-plus';
  current.ui.sevenTvEnabled = visual && sevenTvOptIn === true;
  current.highlightHoveredPost = current.ui.hoverHighlight;
  return current;
}
