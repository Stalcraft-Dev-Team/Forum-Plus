// @ts-nocheck
// Настройки интерфейса, бейджи новинок и `DEFAULT_SETTINGS`.
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var DEFAULT_UI_CONFIG = {
  smoothAnimations: true,
  cardRadius: 12,
  cardOpacity: 96,
  cardBlur: 12,
  postFontSize: 15,
  customPostFontSizeEnabled: false,
  postFontFamily: 'system',
  postLineHeight: 150,
  feedWidthEnabled: false,
  feedMaxWidth: 960,
  compactHeader: false,
  hoverHighlight: false,
  scrubberTransparent: true,
  panelSide: 'right',
  panelWidth: 364,
  launcherVisible: true,
  launcherPosition: 'bottom-right',
  collapseLongPosts: false,
  longPostMaxHeight: 340,
  collapseOverquotesEnabled: true,
  autoOpenSpoilers: false,
  threadCustomAvatarsEnabled: true,
  gifAvatarFreezeOnHover: false,
  inlineBadgesEnabled: true,
  showDevBadges: true,
  profileEditButtonVisible: true,
  highlightOp: true,
  vipUsers: [],
  showUserNotes: true,
  userNotes: {},
  feedStopWordsEnabled: true,
  feedStopWords: [],
  jumpToMyPostsEnabled: true,
  safeLinksEnabled: true,
  threadHistoryEnabled: true,
  composerPreviewEnabled: true,
  composerLayoutFixEnabled: true,
  postBookmarksEnabled: true,
  postScreenshotEnabled: true,
  opOnlyFilterEnabled: true,
  dimReadThreadsEnabled: false,
  threadGalleryEnabled: true,
  mediaLightboxEnabled: true,
  compactFeedEnabled: false,
  highlightKeywordsEnabled: true,
  highlightKeywords: [],
  hidePinnedEnabled: false,
  threadSnoozeEnabled: true,
  exactPostTimeEnabled: false,
  localTimeAndAgeEnabled: true,
  hotThreadIndicatorEnabled: true,
  bgImageEnabled: false,
  bgImageUrl: '',
  bgImageDim: 55,
  bgImageBlur: 4,
  bgAutoPaletteEnabled: false,
  ambientEffect: 'none',
  ambientEffects: [],
  ambientIntensity: 60,
  rainFps: '60',
  liquidGlassMode: 'full',
  cloudSyncEnabled: false,
  extensionTheme: 'classic',
  installedCatalogFonts: [],
  panelLayout: cloneDefaultPanelLayout(),
  newYearMode: false,
  newYearSnow: true,
  newYearGarland: true,
  newYearGlow: true,
  newYearAutoStopJan11: true
};

var NEW_FEATURE_BADGES = {
  'f-share-code': { tab: 'presets', label: 'Короткий код темы' },
  'f-bg-autopalette': { tab: 'look', label: 'Автоподбор палитры из фона' },
  'f-ambient': { tab: 'look', label: 'Атмосферные эффекты' },
  'f-collapse-overquotes': { tab: 'features', label: 'Свёртывание длинных цитат (оверквотов)' },
  'f-composer-preview': { tab: 'features', label: 'Боковая студия редактора и предпросмотра' },
  'f-composer-layout': { tab: 'features', label: 'Исправление раскладки в редакторе (En⇄Ru)' },
  'f-post-bookmarks': { tab: 'features', label: 'Закладки на отдельные сообщения' },
  'f-post-screenshot': { tab: 'features', label: 'Карточка-скриншот поста (PNG)' },
  'f-bookmarks-feed': { tab: 'bookmarks', label: 'Лента закладок с прямой ссылкой на оригинал' },
  'f-search-saved': { tab: 'bookmarks', label: 'Поиск по закладкам, истории и заметкам' },
  'f-jump-my': { tab: 'features', label: 'Мои посты и ответы мне' },
  'f-safe-links': { tab: 'features', label: 'Проверка ссылок' },
  'f-stopwords': { tab: 'features', label: 'Стоп-слова в ленте' },
  'f-user-notes': { tab: 'notes', label: 'Личные заметки об авторах' },
  'f-op-only': { tab: 'features', label: 'Кнопка «Только автор темы (OP)»' },
  'f-dim-read': { tab: 'features', label: 'Приглушение прочитанных тем' },
  'f-thread-gallery': { tab: 'features', label: 'Галерея картинок темы' },
  'f-media-lightbox': { tab: 'features', label: 'Просмотр медиа как в мессенджере' },
  'f-inline-badges': { tab: 'features', label: 'Значки за ником' },
  'f-compact-feed': { tab: 'features', label: 'Компактный вид ленты тем' },
  'f-highlight-keywords': { tab: 'features', label: 'Подсветка ключевых слов в постах' },
  'f-hide-pinned': { tab: 'features', label: 'Скрытие закреплённых тем' },
  'f-exact-time': { tab: 'features', label: 'Точный формат даты и времени постов' },
  'f-local-time-age': { tab: 'features', label: 'Локальный часовой пояс и возраст темы' },
  'f-hot-flame': { tab: 'features', label: 'Индикатор «Горячей темы» (огонёк)' },
  'f-activity-stats': { tab: 'stats', label: 'Личная статистика активности' }
};

var VALID_FORUM_THEMES = new Set(['default', 'custom']);
var VALID_PANEL_SIDES = new Set(['right', 'left']);
var VALID_LAUNCHER_POSITIONS = new Set(['bottom-right', 'bottom-left', 'top-right']);
var VALID_EXTENSION_THEMES = new Set(['classic', 'midnight', 'graphite', 'light', 'newyear', 'sakura', 'zone', 'sunset', 'cyberpunk']);
var VALID_AMBIENT_EFFECTS = new Set(['none', 'liquid-glass', 'sakura', 'snow', 'fireflies', 'aurora', 'rain', 'sparks', 'stars', 'leaves', 'bubbles']);
var VALID_FONT_FAMILIES = new Set([
  'system', 'arial', 'trebuchet', 'tahoma', 'verdana', 'inter',
  'georgia', 'times', 'palatino', 'jetbrains', 'courier', 'comic', 'impact'
].concat(FREE_FONT_CATALOG.map(function (f) { return f.id; })));

var DEFAULT_SETTINGS = {
  enabled: true,
  highlightHoveredPost: false,
  forumTheme: 'default',
  customTheme: {
    bg: DEFAULT_CUSTOM_THEME.bg,
    surface: DEFAULT_CUSTOM_THEME.surface,
    text: DEFAULT_CUSTOM_THEME.text,
    accent: DEFAULT_CUSTOM_THEME.accent,
    header: DEFAULT_CUSTOM_THEME.header,
    control: DEFAULT_CUSTOM_THEME.control,
    border: DEFAULT_CUSTOM_THEME.border,
    muted: DEFAULT_CUSTOM_THEME.muted
  },
  ui: Object.assign({}, DEFAULT_UI_CONFIG, {
    vipUsers: [],
    userNotes: {},
    feedStopWords: [],
    highlightKeywords: [],
    ambientEffects: [],
    installedCatalogFonts: [],
    panelLayout: cloneDefaultPanelLayout()
  })
};
