(function (global) {
  'use strict';

  var EXTENSION_VERSION = '1.0.0';

  var DEFAULT_CUSTOM_THEME = {
    bg: '#131722',
    surface: '#1b2232',
    text: '#e2e8f0',
    accent: '#40c6ff',
    header: '#171d2a',
    control: '#252e40',
    border: '#30394b',
    muted: '#94a3b8'
  };

  var DEFAULT_GRADIENT = {
    enabled: false,
    color: '#a64fc7',
    angle: 90,
    intensity: 100
  };

  var FONT_FAMILY_STACKS = {
    system: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
    arial: 'Arial, "Helvetica Neue", Helvetica, sans-serif',
    trebuchet: '"Trebuchet MS", "Segoe UI", sans-serif',
    tahoma: 'Tahoma, Geneva, sans-serif',
    verdana: 'Verdana, Geneva, Tahoma, sans-serif',
    inter: '"Inter", "Trebuchet MS", "Segoe UI", system-ui, sans-serif',
    georgia: 'Georgia, "Times New Roman", serif',
    times: '"Times New Roman", Times, Georgia, serif',
    palatino: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif',
    jetbrains: '"JetBrains Mono", Consolas, "Cascadia Code", ui-monospace, monospace',
    courier: '"Courier New", Courier, monospace',
    comic: '"Comic Sans MS", "Segoe Print", cursive, sans-serif',
    impact: 'Impact, "Arial Black", sans-serif'
  };

  var FONT_OPTIONS = [
    { id: 'system', label: 'Системный (по умолчанию)', category: 'UI' },
    { id: 'arial', label: 'Arial (классический)', category: 'Без засечек' },
    { id: 'trebuchet', label: 'Trebuchet MS (мягкий)', category: 'Без засечек' },
    { id: 'tahoma', label: 'Tahoma (чёткий UI)', category: 'Без засечек' },
    { id: 'verdana', label: 'Verdana (широкий)', category: 'Без засечек' },
    { id: 'inter', label: 'Inter / Sans (современный)', category: 'Без засечек' },
    { id: 'georgia', label: 'Georgia (книжный)', category: 'С засечками' },
    { id: 'times', label: 'Times New Roman (газетный)', category: 'С засечками' },
    { id: 'palatino', label: 'Palatino (литературный)', category: 'С засечками' },
    { id: 'jetbrains', label: 'JetBrains Mono / Consolas (моно)', category: 'Моноширинный' },
    { id: 'courier', label: 'Courier New (машинопись)', category: 'Моноширинный' },
    { id: 'comic', label: 'Comic Sans MS (свободный)', category: 'Рукописный' },
    { id: 'impact', label: 'Impact (жирный акцент)', category: 'Акцентный' }
  ];

  var FREE_FONT_CATALOG = [
    // Без засечек
    {
      id: 'gf-rubik',
      name: 'Rubik',
      googleFamily: 'Rubik:wght@400;500;700',
      stack: '"Rubik", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Мягкий геометричный шрифт с отличной читаемостью кириллицы.'
    },
    {
      id: 'gf-montserrat',
      name: 'Montserrat',
      googleFamily: 'Montserrat:wght@400;500;600;700',
      stack: '"Montserrat", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Выразительный современный гротеск с широкими буквами.'
    },
    {
      id: 'gf-manrope',
      name: 'Manrope',
      googleFamily: 'Manrope:wght@400;500;600;700',
      stack: '"Manrope", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Чёткий UI-шрифт для длинных постов и комментариев.'
    },
    {
      id: 'gf-nunito',
      name: 'Nunito',
      googleFamily: 'Nunito:wght@400;600;700',
      stack: '"Nunito", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Округлый дружелюбный шрифт без резких углов.'
    },
    {
      id: 'gf-raleway',
      name: 'Raleway',
      googleFamily: 'Raleway:wght@400;500;600;700',
      stack: '"Raleway", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Лёгкий и элегантный шрифт для заголовков и текста.'
    },
    {
      id: 'gf-pt-sans',
      name: 'PT Sans',
      googleFamily: 'PT+Sans:wght@400;700',
      stack: '"PT Sans", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Сбалансированный классический кириллический шрифт.'
    },
    {
      id: 'gf-roboto',
      name: 'Roboto',
      googleFamily: 'Roboto:wght@400;500;700',
      stack: '"Roboto", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'Apache 2.0',
      desc: 'Универсальный нео-гротеск с ровным ритмом и чёткими цифрами.'
    },
    {
      id: 'gf-open-sans',
      name: 'Open Sans',
      googleFamily: 'Open+Sans:wght@400;600;700',
      stack: '"Open Sans", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Открытый гуманистический шрифт для комфортного чтения лент.'
    },
    {
      id: 'gf-noto-sans',
      name: 'Noto Sans',
      googleFamily: 'Noto+Sans:wght@400;500;700',
      stack: '"Noto Sans", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Чистый нейтральный шрифт с полной поддержкой спецсимволов.'
    },
    {
      id: 'gf-ubuntu',
      name: 'Ubuntu',
      googleFamily: 'Ubuntu:wght@400;500;700',
      stack: '"Ubuntu", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'Ubuntu Font',
      desc: 'Характерный округлый техно-гуманизм с узнаваемыми формами.'
    },
    {
      id: 'gf-exo-2',
      name: 'Exo 2',
      googleFamily: 'Exo+2:wght@400;500;600;700',
      stack: '"Exo 2", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Технологичный футуристичный гротеск — отлично подходит под игровые форумы.'
    },
    {
      id: 'gf-jost',
      name: 'Jost',
      googleFamily: 'Jost:wght@400;500;600;700',
      stack: '"Jost", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Геометрический шрифт в духе классической Futura.'
    },
    {
      id: 'gf-onest',
      name: 'Onest',
      googleFamily: 'Onest:wght@400;500;600;700',
      stack: '"Onest", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Современный шрифт, созданный специально для кириллического UI.'
    },
    {
      id: 'gf-golos-text',
      name: 'Golos Text',
      googleFamily: 'Golos+Text:wght@400;500;600;700',
      stack: '"Golos Text", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Чёткий функциональный шрифт с высокой читаемостью в мелком кегле.'
    },

    // С засечками
    {
      id: 'gf-pt-serif',
      name: 'PT Serif',
      googleFamily: 'PT+Serif:wght@400;700',
      stack: '"PT Serif", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Книжный шрифт с засечками, удобный для лонгридов.'
    },
    {
      id: 'gf-playfair',
      name: 'Playfair Display',
      googleFamily: 'Playfair+Display:wght@400;600;700',
      stack: '"Playfair Display", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Контрастный журнальный шрифт с выразительными засечками.'
    },
    {
      id: 'gf-cormorant',
      name: 'Cormorant Garamond',
      googleFamily: 'Cormorant+Garamond:wght@400;600;700',
      stack: '"Cormorant Garamond", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Изящный литературный шрифт для атмосферного чтения.'
    },
    {
      id: 'gf-merriweather',
      name: 'Merriweather',
      googleFamily: 'Merriweather:wght@400;700',
      stack: '"Merriweather", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Крупный и спокойный экранный шрифт для длинных статей и гайдов.'
    },
    {
      id: 'gf-lora',
      name: 'Lora',
      googleFamily: 'Lora:wght@400;500;700',
      stack: '"Lora", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Тёплая современная антиква с каллиграфическими корнями.'
    },
    {
      id: 'gf-noto-serif',
      name: 'Noto Serif',
      googleFamily: 'Noto+Serif:wght@400;600;700',
      stack: '"Noto Serif", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Сбалансированный академический шрифт с чёткими засечками.'
    },
    {
      id: 'gf-vollkorn',
      name: 'Vollkorn',
      googleFamily: 'Vollkorn:wght@400;600;700',
      stack: '"Vollkorn", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Плотный насыщенный книжный шрифт с мощным контуром.'
    },

    // Моноширинный
    {
      id: 'gf-fira-code',
      name: 'Fira Code',
      googleFamily: 'Fira+Code:wght@400;500;600',
      stack: '"Fira Code", ui-monospace, monospace',
      category: 'Моноширинный',
      license: 'SIL OFL',
      desc: 'Моноширинный шрифт с лигатурами для кода и бинарных строк.'
    },
    {
      id: 'gf-jetbrains-mono',
      name: 'JetBrains Mono',
      googleFamily: 'JetBrains+Mono:wght@400;500;700',
      stack: '"JetBrains Mono", ui-monospace, monospace',
      category: 'Моноширинный',
      license: 'SIL OFL',
      desc: 'Крупные строчные буквы, отличная кириллица и табличные цифры.'
    },
    {
      id: 'gf-ibm-plex-mono',
      name: 'IBM Plex Mono',
      googleFamily: 'IBM+Plex+Mono:wght@400;500;600',
      stack: '"IBM Plex Mono", ui-monospace, monospace',
      category: 'Моноширинный',
      license: 'SIL OFL',
      desc: 'Чёткий инженерный моноширинный шрифт с выразительной геометрией.'
    },
    {
      id: 'gf-roboto-mono',
      name: 'Roboto Mono',
      googleFamily: 'Roboto+Mono:wght@400;500;700',
      stack: '"Roboto Mono", ui-monospace, monospace',
      category: 'Моноширинный',
      license: 'Apache 2.0',
      desc: 'Строгий равномерный моноширинный шрифт для цифр и логов.'
    },
    {
      id: 'gf-source-code-pro',
      name: 'Source Code Pro',
      googleFamily: 'Source+Code+Pro:wght@400;600',
      stack: '"Source Code Pro", ui-monospace, monospace',
      category: 'Моноширинный',
      license: 'SIL OFL',
      desc: 'Спокойный сбалансированный моно-шрифт для долгого чтения.'
    },
    {
      id: 'gf-press-start',
      name: 'Press Start 2P',
      googleFamily: 'Press+Start+2P',
      stack: '"Press Start 2P", ui-monospace, monospace',
      category: 'Моноширинный',
      license: 'SIL OFL',
      desc: 'Ретро 8-bit пиксельный шрифт в духе аркадных консолей.'
    },

    // Рукописный
    {
      id: 'gf-comfortaa',
      name: 'Comfortaa',
      googleFamily: 'Comfortaa:wght@400;600;700',
      stack: '"Comfortaa", cursive, sans-serif',
      category: 'Рукописный',
      license: 'SIL OFL',
      desc: 'Округлый декоративный шрифт с плавными формами.'
    },
    {
      id: 'gf-caveat',
      name: 'Caveat',
      googleFamily: 'Caveat:wght@400;600;700',
      stack: '"Caveat", cursive, sans-serif',
      category: 'Рукописный',
      license: 'SIL OFL',
      desc: 'Живой рукописный почерк с естественными штрихами.'
    },
    {
      id: 'gf-marck-script',
      name: 'Marck Script',
      googleFamily: 'Marck+Script',
      stack: '"Marck Script", cursive, sans-serif',
      category: 'Рукописный',
      license: 'SIL OFL',
      desc: 'Свободный кириллический курсив, написанный фломастером.'
    },
    {
      id: 'gf-bad-script',
      name: 'Bad Script',
      googleFamily: 'Bad+Script',
      stack: '"Bad Script", cursive, sans-serif',
      category: 'Рукописный',
      license: 'SIL OFL',
      desc: 'Аккуратный непринуждённый почерк с лёгким наклоном.'
    },
    {
      id: 'gf-pacifico',
      name: 'Pacifico',
      googleFamily: 'Pacifico',
      stack: '"Pacifico", cursive, sans-serif',
      category: 'Рукописный',
      license: 'SIL OFL',
      desc: 'Мягкий ретро-браш шрифт с плавными кириллическими связками.'
    },

    // Акцентный
    {
      id: 'gf-oswald',
      name: 'Oswald',
      googleFamily: 'Oswald:wght@400;500;600',
      stack: '"Oswald", Arial, sans-serif',
      category: 'Акцентный',
      license: 'SIL OFL',
      desc: 'Плотный узкий шрифт для компактных заголовков и постов.'
    },
    {
      id: 'gf-russo-one',
      name: 'Russo One',
      googleFamily: 'Russo+One',
      stack: '"Russo One", Impact, sans-serif',
      category: 'Акцентный',
      license: 'SIL OFL',
      desc: 'Мощный индустриальный акцентный шрифт с жёсткой геометрией.'
    },
    {
      id: 'gf-tektur',
      name: 'Tektur',
      googleFamily: 'Tektur:wght@400;600;700',
      stack: '"Tektur", "Trebuchet MS", sans-serif',
      category: 'Акцентный',
      license: 'SIL OFL',
      desc: 'Модульный киберпанк-шрифт со скошенными углами для кириллицы.'
    },
    {
      id: 'gf-yanone',
      name: 'Yanone Kaffeesatz',
      googleFamily: 'Yanone+Kaffeesatz:wght@400;600;700',
      stack: '"Yanone Kaffeesatz", Arial, sans-serif',
      category: 'Акцентный',
      license: 'SIL OFL',
      desc: 'Узкий выразительный гротеск в журнально-плакатном стиле.'
    }
  ];

  var FREE_FONT_MAP = {};
  for (var fIdx = 0; fIdx < FREE_FONT_CATALOG.length; fIdx++) {
    FREE_FONT_MAP[FREE_FONT_CATALOG[fIdx].id] = FREE_FONT_CATALOG[fIdx];
  }

  var EXTENSION_THEMES = [
    { id: 'classic', name: 'Классика', desc: 'Тёмно-фиолетовое матовое стекло', swatches: ['#181622', '#5865f2', '#818cf8'] },
    { id: 'midnight', name: 'Кибер-HUD', desc: 'Сканлайн-сетка и циан-неон', swatches: ['#081020', '#0284c7', '#38bdf8'] },
    { id: 'graphite', name: 'Карбон и янтарь', desc: 'Индустриальный карбон и золото', swatches: ['#161618', '#d97706', '#fbbf24'] },
    { id: 'light', name: 'Фарфор', desc: 'Чистое светлое стекло', swatches: ['#f4f7fb', '#2563eb', '#0f172a'] },
    { id: 'newyear', name: 'Новогодняя', desc: 'Снег на панели, гирлянда и ель', swatches: ['#0e231f', '#dc2626', '#fbbf24'] },
    { id: 'sakura', name: 'Сакура', desc: 'Цветущий шёлк и нежный румянец', swatches: ['#22111d', '#ec4899', '#f9a8d4'] },
    { id: 'zone', name: 'Зона', desc: 'Тактический биотоксичный металл', swatches: ['#0b1610', '#16a34a', '#4ade80'] },
    { id: 'sunset', name: 'Закат', desc: 'Тёплый гранат и янтарный блеск', swatches: ['#24121b', '#f97316', '#fb7185'] },
    { id: 'cyberpunk', name: 'Киберпанк', desc: 'Неоновые углы и сетка будущего', swatches: ['#0b0714', '#f43f5e', '#22d3ee'] }
  ];

  var NEW_YEAR_FORUM_THEME = {
    bg: '#09151a',
    surface: '#11242d',
    text: '#eef8ff',
    accent: '#38bdf8',
    header: '#081217',
    control: '#1a3441',
    border: '#274d60',
    muted: '#93b8ce'
  };

  var NEW_YEAR_GRADIENT = {
    enabled: true,
    color: '#221538',
    angle: 145,
    intensity: 76
  };

  var AMBIENT_EFFECTS = [
    { id: 'none', label: 'Выключено' },
    { id: 'liquid-glass', label: 'Жидкое стекло', loadHint: 'Высокая нагрузка на GPU' },
    { id: 'sakura', label: 'Сакура' },
    { id: 'snow', label: 'Снегопад' },
    { id: 'fireflies', label: 'Светлячки' },
    { id: 'aurora', label: 'Северное сияние' },
    { id: 'rain', label: 'Дождь', loadHint: 'Высокая нагрузка на CPU и GPU' },
    { id: 'sparks', label: 'Тёплые искры' },
    { id: 'stars', label: 'Звёздное небо' },
    { id: 'leaves', label: 'Листопад' },
    { id: 'bubbles', label: 'Пузырьки' }
  ];

  var PANEL_LAYOUT_IDS = {
    primaryTabs: ['colors', 'presets', 'look', 'features', 'settings'],
    quickTabs: ['bookmarks', 'history', 'notes', 'stats'],
    fastButtons: ['forumTheme', 'bgToggle', 'hidePinnedEnabled', 'exactPostTimeEnabled', 'highlightKeywordsEnabled', 'extractBg', 'openFeed'],
    heroButtons: ['bookmark', 'jumpMy', 'opOnly', 'gallery', 'age', 'exactTime'],
    postButtons: ['postShot', 'postBookmark'],
    panelExtraButtons: ['randomTheme'],
    postFeatures: [
      'collapseLongPosts',
      'collapseOverquotesEnabled',
      'autoOpenSpoilers',
      'composerPreviewEnabled',
      'postBookmarksEnabled',
      'jumpToMyPostsEnabled',
      'opOnlyFilterEnabled',
      'dimReadThreadsEnabled',
      'compactFeedEnabled',
      'hidePinnedEnabled',
      'exactPostTimeEnabled',
      'localTimeAndAgeEnabled',
      'threadSnoozeEnabled',
      'hotThreadIndicatorEnabled',
      'postScreenshotEnabled',
      'composerLayoutFixEnabled',
      'threadGalleryEnabled',
      'mediaLightboxEnabled',
      'inlineBadgesEnabled',
      'safeLinksEnabled'
    ],
    authorFeatures: [
      'highlightOp',
      'highlightKeywords',
      'vipUsers',
      'feedStopWords',
      'openNotesBtn'
    ],
    featureSections: ['postsSection', 'authorsSection', 'panelSection', 'syncSection']
  };

  function cloneDefaultPanelLayout() {
    return {
      primaryTabsOrder: PANEL_LAYOUT_IDS.primaryTabs.slice(),
      primaryTabsHidden: [],
      quickTabsOrder: PANEL_LAYOUT_IDS.quickTabs.slice(),
      quickTabsHidden: [],
      fastButtonsOrder: PANEL_LAYOUT_IDS.fastButtons.slice(),
      fastButtonsHidden: [],
      heroButtonsOrder: PANEL_LAYOUT_IDS.heroButtons.slice(),
      heroButtonsHidden: [],
      postButtonsOrder: PANEL_LAYOUT_IDS.postButtons.slice(),
      postButtonsHidden: [],
      panelExtraHidden: [],
      postFeaturesOrder: PANEL_LAYOUT_IDS.postFeatures.slice(),
      postFeaturesHidden: [],
      authorFeaturesOrder: PANEL_LAYOUT_IDS.authorFeatures.slice(),
      authorFeaturesHidden: [],
      featureSectionsOrder: PANEL_LAYOUT_IDS.featureSections.slice(),
      featureSectionsHidden: []
    };
  }

  var DEFAULT_PANEL_LAYOUT = cloneDefaultPanelLayout();

  var DEFAULT_UI_CONFIG = {
    smoothAnimations: true,
    cardRadius: 12,
    cardOpacity: 96,
    cardBlur: 12,
    postFontSize: 15,
    postFontFamily: 'system',
    postLineHeight: 150,
    feedWidthEnabled: false,
    feedMaxWidth: 960,
    compactHeader: false,
    hoverHighlight: true,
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
    'f-personal-pins': { tab: 'features', label: 'Личное закрепление тем вверху ленты' },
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
    highlightHoveredPost: true,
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

  function clampNumber(val, min, max, fallback) {
    var num = Number(val);
    if (!Number.isFinite(num)) {
      return fallback;
    }
    return Math.round(Math.max(min, Math.min(max, num)));
  }

  function normalizeHexColor(raw, fallback) {
    if (typeof raw !== 'string') {
      return fallback;
    }
    var trimmed = raw.trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(trimmed)) {
      return trimmed;
    }
    if (/^#[0-9a-f]{3}$/.test(trimmed)) {
      return '#' + trimmed[1] + trimmed[1] + trimmed[2] + trimmed[2] + trimmed[3] + trimmed[3];
    }
    return fallback;
  }

  function normalizeUserList(raw, maxItems) {
    var limit = typeof maxItems === 'number' && maxItems > 0 ? maxItems : 50;
    var items = Array.isArray(raw)
      ? raw
      : typeof raw === 'string'
      ? raw.split(/[\n,;]+/)
      : [];
    var seen = new Set();
    var out = [];
    for (var i = 0; i < items.length; i++) {
      if (typeof items[i] !== 'string') continue;
      var clean = items[i].trim().replace(/^@+/, '').slice(0, 48);
      if (!clean) continue;
      var key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
      if (out.length >= limit) break;
    }
    return out;
  }

  function parseUserListInput(raw, maxItems) {
    return normalizeUserList(String(raw || ''), maxItems);
  }

  function normalizeUserNotesMap(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return out;
    }
    var keys = Object.keys(raw);
    var count = 0;
    for (var i = 0; i < keys.length && count < 100; i++) {
      var cleanKey = String(keys[i] || '').trim().replace(/^@+/, '').toLowerCase().slice(0, 48);
      if (!cleanKey) continue;
      var val = typeof raw[keys[i]] === 'string' ? raw[keys[i]].trim().replace(/\s+/g, ' ').slice(0, 80) : '';
      if (!val) continue;
      out[cleanKey] = val;
      count++;
    }
    return out;
  }

  function normalizeThreadRecords(raw, maxItems) {
    var limit = typeof maxItems === 'number' && maxItems > 0 ? maxItems : 30;
    if (!Array.isArray(raw)) {
      return [];
    }
    var seen = new Set();
    var out = [];
    for (var i = 0; i < raw.length && out.length < limit; i++) {
      var item = raw[i];
      if (!item || typeof item !== 'object') continue;
      var key = typeof item.key === 'string' ? item.key.trim().slice(0, 120) : '';
      var title = typeof item.title === 'string' ? item.title.trim().slice(0, 160) : '';
      var url = typeof item.url === 'string' ? item.url.trim().slice(0, 512) : '';
      if (!key || !title || !url || seen.has(key)) continue;
      if (!/^(\/|https?:\/\/)/i.test(url)) continue;
      seen.add(key);
      out.push({
        key: key,
        title: title,
        url: url,
        tag: typeof item.tag === 'string' ? item.tag.trim().slice(0, 48) : '',
        ts: Number.isFinite(Number(item.ts)) ? Number(item.ts) : Date.now()
      });
    }
    return out;
  }

  function buildPostPermalink(pathOrUrl, postNumber, originInput) {
    var rawPath = String(pathOrUrl || '').split(/[?#]/)[0].trim();
    var match = rawPath.match(/\/d\/([^/?#]+)/);
    var slugPart = match ? match[1] : '';
    var threadKey = slugPart ? (slugPart.match(/^(\d+)/) ? slugPart.match(/^(\d+)/)[1] : slugPart) : '';
    var num = clampNumber(postNumber, 1, 9999999, 1);
    var basePath = slugPart ? ('/d/' + slugPart) : '/';
    var postPath = slugPart ? (basePath + '/' + num) : '/';
    var origin = typeof originInput === 'string' && /^https?:\/\/[^/\s]+/i.test(originInput.trim())
      ? originInput.trim().replace(/\/+$/, '')
      : 'https://forum.exbo.net';
    return {
      threadKey: threadKey,
      postNumber: num,
      path: postPath,
      originalUrl: origin + postPath
    };
  }

  function normalizePostBookmarks(raw, maxItems) {
    var limit = typeof maxItems === 'number' && maxItems > 0 ? maxItems : 100;
    if (!Array.isArray(raw)) {
      return [];
    }
    var seen = new Set();
    var out = [];
    for (var i = 0; i < raw.length && out.length < limit; i++) {
      var item = raw[i];
      if (!item || typeof item !== 'object') continue;
      var threadKey = typeof item.threadKey === 'string' ? item.threadKey.trim().slice(0, 80) : '';
      var postNumber = clampNumber(item.postNumber, 1, 9999999, 1);
      var postId = typeof item.postId === 'string' ? item.postId.trim().slice(0, 64) : '';
      var key = typeof item.key === 'string' && item.key.trim()
        ? item.key.trim().slice(0, 120)
        : (threadKey ? (threadKey + ':' + postNumber) : postId);
      var path = typeof item.path === 'string' ? item.path.trim().slice(0, 512) : '';
      var originalUrl = typeof item.originalUrl === 'string' ? item.originalUrl.trim().slice(0, 512) : '';
      var threadTitle = typeof item.threadTitle === 'string' ? item.threadTitle.trim().slice(0, 160) : '';
      if (!key || !path || !/^(\/|https?:\/\/)/i.test(path) || seen.has(key)) continue;
      if (originalUrl && !/^https?:\/\//i.test(originalUrl)) {
        originalUrl = 'https://forum.exbo.net' + (path.charAt(0) === '/' ? path : '/' + path);
      }
      seen.add(key);
      out.push({
        key: key,
        postId: postId,
        postNumber: postNumber,
        threadKey: threadKey,
        threadTitle: threadTitle || ('Тема #' + (threadKey || '?')),
        author: typeof item.author === 'string' ? item.author.trim().slice(0, 48) : 'Аноним',
        createdAt: typeof item.createdAt === 'string' ? item.createdAt.trim().slice(0, 48) : '',
        excerpt: typeof item.excerpt === 'string' ? item.excerpt.trim().replace(/\s+/g, ' ').slice(0, 280) : '',
        path: path,
        originalUrl: originalUrl || ('https://forum.exbo.net' + (path.charAt(0) === '/' ? path : '/' + path)),
        ts: Number.isFinite(Number(item.ts)) ? Number(item.ts) : Date.now()
      });
    }
    return out;
  }

  function extractThreadKeyFromPath(pathOrUrl) {
    var rawPath = String(pathOrUrl || '').split(/[?#]/)[0].trim();
    if (!rawPath) {
      return '';
    }
    var match = rawPath.match(/\/d\/([^/?#]+)/);
    if (!match || !match[1]) {
      return '';
    }
    var numMatch = match[1].match(/^(\d+)/);
    return numMatch ? numMatch[1] : match[1].slice(0, 80);
  }

  function normalizeReadKeys(raw, maxItems) {
    var limit = typeof maxItems === 'number' && maxItems > 0 ? maxItems : 200;
    if (!Array.isArray(raw)) {
      return [];
    }
    var seen = new Set();
    var out = [];
    for (var i = 0; i < raw.length && out.length < limit; i++) {
      var k = typeof raw[i] === 'string' ? raw[i].trim().slice(0, 80) : '';
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.push(k);
    }
    return out;
  }

  function normalizeSeenFeatures(raw) {
    if (!Array.isArray(raw)) {
      return [];
    }
    var seen = new Set();
    var out = [];
    for (var i = 0; i < raw.length && out.length < 100; i++) {
      var id = typeof raw[i] === 'string' ? raw[i].trim().slice(0, 64) : '';
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
    return out;
  }

  function normalizeBackgroundUrl(raw) {
    if (typeof raw !== 'string') {
      return '';
    }
    var trimmed = raw.trim();
    if (!trimmed) {
      return '';
    }
    if (/^data:image\/(?:png|jpeg|jpg|gif|webp|avif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
      return trimmed.length <= 4500000 ? trimmed : '';
    }
    var urlCandidate = trimmed.slice(0, 2048);
    if (typeof URL === 'function') {
      try {
        var parsed = new URL(urlCandidate);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          return '';
        }
        return parsed.href;
      } catch (_err) {
        return '';
      }
    }
    return /^https?:\/\/[^\s"'<>]+$/i.test(urlCandidate) ? urlCandidate : '';
  }

  function getCatalogFontById(id) {
    return typeof id === 'string' && Object.prototype.hasOwnProperty.call(FREE_FONT_MAP, id)
      ? FREE_FONT_MAP[id]
      : null;
  }

  function getCatalogFontUrl(id) {
    var entry = getCatalogFontById(id);
    if (!entry) {
      return '';
    }
    return 'https://fonts.googleapis.com/css2?family=' + entry.googleFamily + '&display=swap';
  }

  function normalizeCatalogFontList(raw) {
    if (!Array.isArray(raw)) {
      return [];
    }
    var seen = new Set();
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var id = raw[i];
      if (typeof id !== 'string' || !getCatalogFontById(id) || seen.has(id)) {
        continue;
      }
      seen.add(id);
      out.push(id);
    }
    return out;
  }

  function normalizeLayoutOrderList(raw, defaultIds) {
    var allowed = new Set(defaultIds);
    var seen = new Set();
    var out = [];
    if (Array.isArray(raw)) {
      for (var i = 0; i < raw.length; i++) {
        var id = raw[i];
        if (typeof id !== 'string' || !allowed.has(id) || seen.has(id)) {
          continue;
        }
        seen.add(id);
        out.push(id);
      }
    }
    for (var j = 0; j < defaultIds.length; j++) {
      if (!seen.has(defaultIds[j])) {
        seen.add(defaultIds[j]);
        out.push(defaultIds[j]);
      }
    }
    return out;
  }

  function normalizeLayoutHiddenList(raw, defaultIds) {
    if (!Array.isArray(raw)) {
      return [];
    }
    var allowed = new Set(defaultIds);
    var seen = new Set();
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var id = raw[i];
      if (typeof id !== 'string' || !allowed.has(id) || seen.has(id)) {
        continue;
      }
      seen.add(id);
      out.push(id);
    }
    return out;
  }

  function normalizePanelLayout(raw) {
    var input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    var primaryTabsOrder = normalizeLayoutOrderList(input.primaryTabsOrder, PANEL_LAYOUT_IDS.primaryTabs);
    var primaryTabsHidden = normalizeLayoutHiddenList(input.primaryTabsHidden, PANEL_LAYOUT_IDS.primaryTabs);
    var quickTabsOrder = normalizeLayoutOrderList(input.quickTabsOrder, PANEL_LAYOUT_IDS.quickTabs);
    var quickTabsHidden = normalizeLayoutHiddenList(input.quickTabsHidden, PANEL_LAYOUT_IDS.quickTabs);

    var visiblePrimaryCount = primaryTabsOrder.length - primaryTabsHidden.length;
    var visibleQuickCount = quickTabsOrder.length - quickTabsHidden.length;
    if (visiblePrimaryCount + visibleQuickCount <= 0) {
      var keepTab = primaryTabsOrder[0] || 'colors';
      primaryTabsHidden = primaryTabsHidden.filter(function (id) {
        return id !== keepTab;
      });
    }

    return {
      primaryTabsOrder: primaryTabsOrder,
      primaryTabsHidden: primaryTabsHidden,
      quickTabsOrder: quickTabsOrder,
      quickTabsHidden: quickTabsHidden,
      fastButtonsOrder: normalizeLayoutOrderList(input.fastButtonsOrder, PANEL_LAYOUT_IDS.fastButtons),
      fastButtonsHidden: normalizeLayoutHiddenList(input.fastButtonsHidden, PANEL_LAYOUT_IDS.fastButtons),
      heroButtonsOrder: normalizeLayoutOrderList(input.heroButtonsOrder, PANEL_LAYOUT_IDS.heroButtons),
      heroButtonsHidden: normalizeLayoutHiddenList(input.heroButtonsHidden, PANEL_LAYOUT_IDS.heroButtons),
      postButtonsOrder: normalizeLayoutOrderList(input.postButtonsOrder, PANEL_LAYOUT_IDS.postButtons),
      postButtonsHidden: normalizeLayoutHiddenList(input.postButtonsHidden, PANEL_LAYOUT_IDS.postButtons),
      panelExtraHidden: normalizeLayoutHiddenList(input.panelExtraHidden, PANEL_LAYOUT_IDS.panelExtraButtons),
      postFeaturesOrder: normalizeLayoutOrderList(input.postFeaturesOrder, PANEL_LAYOUT_IDS.postFeatures),
      postFeaturesHidden: normalizeLayoutHiddenList(input.postFeaturesHidden, PANEL_LAYOUT_IDS.postFeatures),
      authorFeaturesOrder: normalizeLayoutOrderList(input.authorFeaturesOrder, PANEL_LAYOUT_IDS.authorFeatures),
      authorFeaturesHidden: normalizeLayoutHiddenList(input.authorFeaturesHidden, PANEL_LAYOUT_IDS.authorFeatures),
      featureSectionsOrder: normalizeLayoutOrderList(input.featureSectionsOrder, PANEL_LAYOUT_IDS.featureSections),
      featureSectionsHidden: normalizeLayoutHiddenList(input.featureSectionsHidden, PANEL_LAYOUT_IDS.featureSections)
    };
  }

  function getFontFamilyStack(id) {
    var catFont = getCatalogFontById(id);
    if (catFont) {
      return catFont.stack;
    }
    return FONT_FAMILY_STACKS[VALID_FONT_FAMILIES.has(id) ? id : 'system'];
  }

  function getNewYearCountdown(nowInput) {
    var now = nowInput instanceof Date ? nowInput : (nowInput ? new Date(nowInput) : new Date());
    if (Number.isNaN(now.getTime())) {
      now = new Date();
    }
    var y = now.getFullYear();
    var m = now.getMonth();
    var d = now.getDate();
    var isHolidaySeason = (m === 0 && d < 11) || m === 10 || m === 11;
    var targetYear = m === 0 && d < 11 ? y : y + 1;
    var target = new Date(targetYear, 0, 11, 0, 0, 0, 0);
    var remainingMs = Math.max(0, target.getTime() - now.getTime());
    var totalSeconds = Math.floor(remainingMs / 1000);
    var days = Math.floor(totalSeconds / 86400);
    var hours = Math.floor((totalSeconds % 86400) / 3600);
    var minutes = Math.floor((totalSeconds % 3600) / 60);
    var seconds = totalSeconds % 60;
    return {
      targetYear: targetYear,
      targetTimestamp: target.getTime(),
      isHolidaySeason: isHolidaySeason,
      remainingMs: remainingMs,
      days: days,
      hours: hours,
      minutes: minutes,
      seconds: seconds
    };
  }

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

  function normalizeUiConfig(raw, legacyHighlight) {
    var input = raw && typeof raw === 'object' ? raw : {};
    var normalizedAmbientEffects = normalizeAmbientEffectsList(input.ambientEffects, input.ambientEffect);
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
      postFontSize: clampNumber(input.postFontSize, 12, 18, DEFAULT_UI_CONFIG.postFontSize),
      postFontFamily: VALID_FONT_FAMILIES.has(input.postFontFamily)
        ? input.postFontFamily
        : DEFAULT_UI_CONFIG.postFontFamily,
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
      threadCustomAvatarsEnabled: typeof input.threadCustomAvatarsEnabled === 'boolean'
        ? input.threadCustomAvatarsEnabled
        : DEFAULT_UI_CONFIG.threadCustomAvatarsEnabled,
      gifAvatarFreezeOnHover: typeof input.gifAvatarFreezeOnHover === 'boolean'
        ? input.gifAvatarFreezeOnHover
        : DEFAULT_UI_CONFIG.gifAvatarFreezeOnHover,
      inlineBadgesEnabled: typeof input.inlineBadgesEnabled === 'boolean'
        ? input.inlineBadgesEnabled
        : DEFAULT_UI_CONFIG.inlineBadgesEnabled,
      highlightOp: typeof input.highlightOp === 'boolean'
        ? input.highlightOp
        : DEFAULT_UI_CONFIG.highlightOp,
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
      composerPreviewEnabled: typeof input.composerPreviewEnabled === 'boolean'
        ? input.composerPreviewEnabled
        : DEFAULT_UI_CONFIG.composerPreviewEnabled,
      composerLayoutFixEnabled: typeof input.composerLayoutFixEnabled === 'boolean'
        ? input.composerLayoutFixEnabled
        : DEFAULT_UI_CONFIG.composerLayoutFixEnabled,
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
      highlightKeywordsEnabled: typeof input.highlightKeywordsEnabled === 'boolean'
        ? input.highlightKeywordsEnabled
        : DEFAULT_UI_CONFIG.highlightKeywordsEnabled,
      highlightKeywords: normalizeUserList(input.highlightKeywords, 30),
      hidePinnedEnabled: typeof input.hidePinnedEnabled === 'boolean'
        ? input.hidePinnedEnabled
        : DEFAULT_UI_CONFIG.hidePinnedEnabled,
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


  function normalizeProfileLinks(rawLinks) {
    if (!Array.isArray(rawLinks)) {
      return [];
    }
    var out = [];
    var seen = new Set();
    for (var i = 0; i < rawLinks.length && out.length < 4; i++) {
      var item = rawLinks[i];
      var isTextBtn = Boolean(
        (Array.isArray(item) && Number(item[2]) === 1) ||
        (item && typeof item === 'object' && !Array.isArray(item) && item.kind === 'text')
      );
      var rawLabel = '';
      var rawVal = '';
      if (Array.isArray(item)) {
        rawLabel = item[0];
        rawVal = item[1];
      } else if (item && typeof item === 'object') {
        rawLabel = item.label;
        rawVal = isTextBtn ? (item.text != null ? item.text : item.value) : item.url;
      }
      var cleanLabel = typeof rawLabel === 'string'
        ? rawLabel.trim().replace(/\s+/g, ' ').slice(0, 28)
        : '';
      if (isTextBtn) {
        var cleanText = typeof rawVal === 'string'
          ? rawVal.trim().replace(/\s+/g, ' ').slice(0, 80)
          : '';
        if (!cleanText) continue;
        var textKey = 'txt:' + cleanLabel.toLowerCase() + ':' + cleanText.toLowerCase();
        if (seen.has(textKey)) continue;
        seen.add(textKey);
        out.push({
          kind: 'text',
          label: cleanLabel,
          text: cleanText
        });
        continue;
      }
      var cleanUrl = sanitizeProfileUrl(rawVal, 400);
      if (!cleanUrl || seen.has(cleanUrl)) {
        continue;
      }
      seen.add(cleanUrl);
      if (!cleanLabel) {
        try {
          cleanLabel = new URL(cleanUrl).hostname.replace(/^www\./i, '').slice(0, 28);
        } catch (_err) {
          cleanLabel = 'Ссылка';
        }
      }
      out.push({
        label: cleanLabel,
        url: cleanUrl
      });
    }
    return out;
  }

  function normalizeAvatarFreezeFrame(val) {
    if (val === null || val === undefined || val === '') return -1;
    var num = Number(val);
    if (!Number.isFinite(num) || num < 0) return -1;
    return clampNumber(num, 0, 2000, -1);
  }

  function normalizeProfileCustomization(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    var frameStyle = typeof src.frameStyle === 'string' && VALID_PROFILE_FRAME_STYLES.has(src.frameStyle)
      ? src.frameStyle
      : DEFAULT_PROFILE_THEME.frameStyle;
    var status = typeof src.status === 'string'
      ? src.status.trim().replace(/\s+/g, ' ').slice(0, 64)
      : '';
    return {
      bannerUrl: sanitizeProfileUrl(src.bannerUrl, 512),
      bannerPosX: clampNumber(src.bannerPosX == null ? DEFAULT_PROFILE_THEME.bannerPosX : src.bannerPosX, 0, 100, DEFAULT_PROFILE_THEME.bannerPosX),
      bannerPosY: clampNumber(src.bannerPosY == null ? DEFAULT_PROFILE_THEME.bannerPosY : src.bannerPosY, 0, 100, DEFAULT_PROFILE_THEME.bannerPosY),
      bannerZoom: clampNumber(src.bannerZoom == null ? DEFAULT_PROFILE_THEME.bannerZoom : src.bannerZoom, 100, 300, DEFAULT_PROFILE_THEME.bannerZoom),
      avatarUrl: sanitizeProfileUrl(src.avatarUrl, 512),
      avatarPosX: clampNumber(src.avatarPosX == null ? DEFAULT_PROFILE_THEME.avatarPosX : src.avatarPosX, 0, 100, DEFAULT_PROFILE_THEME.avatarPosX),
      avatarPosY: clampNumber(src.avatarPosY == null ? DEFAULT_PROFILE_THEME.avatarPosY : src.avatarPosY, 0, 100, DEFAULT_PROFILE_THEME.avatarPosY),
      avatarZoom: clampNumber(src.avatarZoom == null ? DEFAULT_PROFILE_THEME.avatarZoom : src.avatarZoom, 100, 300, DEFAULT_PROFILE_THEME.avatarZoom),
      avatarFreezeFrame: normalizeAvatarFreezeFrame(src.avatarFreezeFrame),
      frameUrl: sanitizeProfileUrl(src.frameUrl, 512),
      bgUrl: sanitizeProfileUrl(src.bgUrl, 512),
      accentColor: normalizeHexColor(src.accentColor, DEFAULT_PROFILE_THEME.accentColor),
      surfaceColor: normalizeHexColor(src.surfaceColor, DEFAULT_PROFILE_THEME.surfaceColor),
      textColor: normalizeHexColor(src.textColor, DEFAULT_PROFILE_THEME.textColor),
      cardOpacity: clampNumber(src.cardOpacity, 35, 100, DEFAULT_PROFILE_THEME.cardOpacity),
      cardBlur: clampNumber(src.cardBlur, 0, 24, DEFAULT_PROFILE_THEME.cardBlur),
      radius: clampNumber(src.radius, 4, 28, DEFAULT_PROFILE_THEME.radius),
      status: status,
      frameStyle: frameStyle,
      links: normalizeProfileLinks(src.links)
    };
  }

  function hasActiveProfileCustomization(raw) {
    var p = normalizeProfileCustomization(raw);
    return Boolean(
      p.bannerUrl ||
      p.bannerPosX !== DEFAULT_PROFILE_THEME.bannerPosX ||
      p.bannerPosY !== DEFAULT_PROFILE_THEME.bannerPosY ||
      p.bannerZoom !== DEFAULT_PROFILE_THEME.bannerZoom ||
      p.avatarUrl ||
      p.avatarPosX !== DEFAULT_PROFILE_THEME.avatarPosX ||
      p.avatarPosY !== DEFAULT_PROFILE_THEME.avatarPosY ||
      p.avatarZoom !== DEFAULT_PROFILE_THEME.avatarZoom ||
      p.avatarFreezeFrame !== DEFAULT_PROFILE_THEME.avatarFreezeFrame ||
      p.frameUrl ||
      p.bgUrl ||
      p.status ||
      p.frameStyle !== DEFAULT_PROFILE_THEME.frameStyle ||
      p.accentColor !== DEFAULT_PROFILE_THEME.accentColor ||
      p.surfaceColor !== DEFAULT_PROFILE_THEME.surfaceColor ||
      p.textColor !== DEFAULT_PROFILE_THEME.textColor ||
      p.cardOpacity !== DEFAULT_PROFILE_THEME.cardOpacity ||
      p.cardBlur !== DEFAULT_PROFILE_THEME.cardBlur ||
      p.radius !== DEFAULT_PROFILE_THEME.radius ||
      p.links.length > 0
    );
  }

  function findBestProfilePresetMatch(p) {
    var bestId = '';
    var bestScore = 0;
    var keys = Object.keys(PROFILE_PRESETS);
    for (var i = 0; i < keys.length; i++) {
      var pid = keys[i];
      var pre = PROFILE_PRESETS[pid];
      var score = 0;
      if (pre.bannerUrl && p.bannerUrl === pre.bannerUrl) score += 4;
      if (pre.bgUrl && p.bgUrl === pre.bgUrl) score += 4;
      if (score > bestScore) {
        bestScore = score;
        bestId = pid;
      }
    }
    return bestScore >= 4 ? bestId : '';
  }

  function encodeProfilePayload(rawProfile) {
    var p = normalizeProfileCustomization(rawProfile);
    var presetId = findBestProfilePresetMatch(p);
    var base = presetId ? normalizeProfileCustomization(PROFILE_PRESETS[presetId]) : DEFAULT_PROFILE_THEME;
    var compact = presetId ? { p: presetId } : { v: 1 };
    if (p.bannerUrl !== base.bannerUrl) compact.b = packProfileUrl(p.bannerUrl);
    if (p.bannerPosX !== base.bannerPosX) compact.bx = p.bannerPosX;
    if (p.bannerPosY !== base.bannerPosY) compact.by = p.bannerPosY;
    if (p.bannerZoom !== base.bannerZoom) compact.bz = p.bannerZoom;
    if (p.avatarUrl !== base.avatarUrl) compact.a = packProfileUrl(p.avatarUrl);
    if (p.avatarPosX !== base.avatarPosX) compact.ax = p.avatarPosX;
    if (p.avatarPosY !== base.avatarPosY) compact.ay = p.avatarPosY;
    if (p.avatarZoom !== base.avatarZoom) compact.az = p.avatarZoom;
    if (p.avatarFreezeFrame !== base.avatarFreezeFrame) compact.af = p.avatarFreezeFrame;
    if (p.frameUrl !== base.frameUrl) compact.f = packProfileUrl(p.frameUrl);
    if (p.bgUrl !== base.bgUrl) compact.g = packProfileUrl(p.bgUrl);
    if (p.accentColor !== base.accentColor) compact.ac = p.accentColor;
    if (p.surfaceColor !== base.surfaceColor) compact.sc = p.surfaceColor;
    if (p.textColor !== base.textColor) compact.tc = p.textColor;
    if (p.cardOpacity !== base.cardOpacity) compact.o = p.cardOpacity;
    if (p.cardBlur !== base.cardBlur) compact.bl = p.cardBlur;
    if (p.radius !== base.radius) compact.r = p.radius;
    if (p.status !== base.status) compact.s = p.status;
    if (p.frameStyle !== base.frameStyle) compact.fs = p.frameStyle;
    if (p.links.length > 0) {
      compact.l = p.links.map(function (lnk) {
        return lnk.kind === 'text'
          ? [lnk.label, lnk.text, 1]
          : [lnk.label, packProfileUrl(lnk.url)];
      });
    }
    return utf8ToBase64Url(JSON.stringify(compact));
  }

  function encodeProfileCode(rawProfile) {
    return 'FPP1:' + encodeProfilePayload(rawProfile);
  }

  function buildProfileShareLink(rawProfile, originInput) {
    var origin = typeof originInput === 'string' && /^https?:\/\/[^/\s]+/i.test(originInput.trim())
      ? originInput.trim().replace(/\/+$/, '')
      : 'https://forum.exbo.net';
    return origin + '/?fpp=' + encodeProfilePayload(rawProfile);
  }

  function extractProfilePayloadToken(rawInput) {
    if (typeof rawInput !== 'string') {
      return '';
    }
    var trimmed = rawInput.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    if (!trimmed) {
      return '';
    }
    var directCode = trimmed.match(/\bFPP1:([A-Za-z0-9_-]{4,})\b/);
    if (directCode && directCode[1]) {
      return directCode[1];
    }
    var queryMatch = trimmed.match(/[?#&]fpp=(?:FPP1:)?([A-Za-z0-9_-]{4,})/i);
    if (queryMatch && queryMatch[1]) {
      return queryMatch[1];
    }
    if (/^[A-Za-z0-9_-]{4,}$/.test(trimmed)) {
      return trimmed;
    }
    return '';
  }

  function decodeProfileCode(rawInput) {
    if (typeof rawInput !== 'string' || !rawInput.trim()) {
      return { ok: false, error: 'Вставьте код вида FPP1:... или ссылку Forum+ профиля.' };
    }
    var body = extractProfilePayloadToken(rawInput);
    if (!body) {
      return { ok: false, error: 'Не найден корректный код FPP1:... или ссылка ?fpp=...' };
    }
    try {
      var parsed = JSON.parse(base64UrlToUtf8(body));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: 'Повреждённый код профиля.' };
      }
      if (parsed.v != null && Number(parsed.v) !== 1) {
        return { ok: false, error: 'Неподдерживаемая версия кода профиля.' };
      }
      var presetBase = typeof parsed.p === 'string' && PROFILE_PRESETS[parsed.p]
        ? PROFILE_PRESETS[parsed.p]
        : {};
      var unpackedLinks = Array.isArray(parsed.l)
        ? parsed.l.map(function (item) {
            if (Array.isArray(item)) {
              return Number(item[2]) === 1
                ? { kind: 'text', label: item[0], text: item[1] }
                : [item[0], unpackProfileUrl(item[1])];
            }
            if (item && typeof item === 'object') {
              return item.kind === 'text'
                ? { kind: 'text', label: item.label, text: item.text }
                : { label: item.label, url: unpackProfileUrl(item.url) };
            }
            return item;
          })
        : presetBase.links;
      var profile = normalizeProfileCustomization({
        bannerUrl: parsed.b !== undefined ? unpackProfileUrl(parsed.b) : presetBase.bannerUrl,
        bannerPosX: parsed.bx !== undefined ? parsed.bx : presetBase.bannerPosX,
        bannerPosY: parsed.by !== undefined ? parsed.by : presetBase.bannerPosY,
        bannerZoom: parsed.bz !== undefined ? parsed.bz : presetBase.bannerZoom,
        avatarUrl: parsed.a !== undefined ? unpackProfileUrl(parsed.a) : presetBase.avatarUrl,
        avatarPosX: parsed.ax !== undefined ? parsed.ax : presetBase.avatarPosX,
        avatarPosY: parsed.ay !== undefined ? parsed.ay : presetBase.avatarPosY,
        avatarZoom: parsed.az !== undefined ? parsed.az : presetBase.avatarZoom,
        avatarFreezeFrame: parsed.af !== undefined ? parsed.af : presetBase.avatarFreezeFrame,
        frameUrl: parsed.f !== undefined ? unpackProfileUrl(parsed.f) : presetBase.frameUrl,
        bgUrl: parsed.g !== undefined ? unpackProfileUrl(parsed.g) : presetBase.bgUrl,
        accentColor: parsed.ac !== undefined ? parsed.ac : presetBase.accentColor,
        surfaceColor: parsed.sc !== undefined ? parsed.sc : presetBase.surfaceColor,
        textColor: parsed.tc !== undefined ? parsed.tc : presetBase.textColor,
        cardOpacity: parsed.o !== undefined ? parsed.o : presetBase.cardOpacity,
        cardBlur: parsed.bl !== undefined ? parsed.bl : presetBase.cardBlur,
        radius: parsed.r !== undefined ? parsed.r : presetBase.radius,
        status: parsed.s !== undefined ? parsed.s : presetBase.status,
        frameStyle: parsed.fs !== undefined ? parsed.fs : presetBase.frameStyle,
        links: unpackedLinks
      });
      return {
        ok: true,
        profile: profile,
        code: encodeProfileCode(profile),
        link: buildProfileShareLink(profile)
      };
    } catch (_err) {
      return { ok: false, error: 'Не удалось расшифровать код профиля.' };
    }
  }


  var MAX_PROFILE_BIO_CHARS = 65;

  function sanitizeProfileUrl(raw, maxLength) {
    if (typeof raw !== 'string') {
      return '';
    }
    var trimmed = raw.trim();
    if (!trimmed) {
      return '';
    }
    var limit = typeof maxLength === 'number' && maxLength > 0 ? maxLength : 512;
    if (trimmed.length > limit) {
      return '';
    }
    if (typeof URL === 'function') {
      try {
        var parsed = new URL(trimmed);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          return '';
        }
        return parsed.href;
      } catch (_err) {
        return '';
      }
    }
    return /^https?:\/\/[^\s"'<>]+$/i.test(trimmed) ? trimmed : '';
  }

  function packProfileUrl(u) {
    return typeof u === 'string' && u.indexOf('https://') === 0 ? '^' + u.slice(8) : u;
  }

  function unpackProfileUrl(u) {
    return typeof u === 'string' && u.charAt(0) === '^' ? 'https://' + u.slice(1) : u;
  }

  function parseShortProfileToken(rawInput) {
    if (typeof rawInput !== 'string') {
      return '';
    }
    var trimmed = rawInput.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    if (!trimmed) {
      return '';
    }
    var direct = trimmed.match(/\bFPP2:([dbr]:[A-Za-z0-9_-]{3,24})\b/i);
    if (direct && direct[1]) {
      return direct[1].charAt(0).toLowerCase() + direct[1].slice(1);
    }
    var queryMatch = trimmed.match(/[?#&]fpp=FPP2:([dbr]:[A-Za-z0-9_-]{3,24})/i);
    if (queryMatch && queryMatch[1]) {
      return queryMatch[1].charAt(0).toLowerCase() + queryMatch[1].slice(1);
    }
    if (/^[dbr]:[A-Za-z0-9_-]{3,24}$/i.test(trimmed)) {
      return trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
    }
    return '';
  }

  function buildShortProfileCode(shortToken) {
    var tok = parseShortProfileToken(shortToken);
    return tok ? ('FPP2:' + tok) : '';
  }

  function buildShortProfileLink(shortToken, originInput) {
    var tok = parseShortProfileToken(shortToken);
    if (!tok) return '';
    var origin = typeof originInput === 'string' && /^https?:\/\/[^/\s]+/i.test(originInput.trim())
      ? originInput.trim().replace(/\/+$/, '')
      : 'https://forum.exbo.net';
    return origin + '/?fpp=FPP2:' + tok;
  }

  function inspectExternalLink(href, visibleText, currentHost) {
    if (typeof href !== 'string' || !/^https?:\/\//i.test(href.trim())) {
      return null;
    }
    try {
      var parsed = new URL(href.trim());
      var host = parsed.hostname.toLowerCase();
      if (!host) return null;
      var cur = typeof currentHost === 'string' ? currentHost.toLowerCase() : '';
      var isSameHost = Boolean(cur && (host === cur || host.endsWith('.' + cur)));
      var text = String(visibleText || '').trim();
      var textDomainMatch = text.match(/(?:https?:\/\/)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)/i);
      var claimedHost = textDomainMatch ? textDomainMatch[1].toLowerCase() : '';
      var isMismatch = Boolean(
        claimedHost &&
        claimedHost !== host &&
        !host.endsWith('.' + claimedHost) &&
        !claimedHost.endsWith('.' + host)
      );
      return {
        host: host,
        isExternal: !isSameHost,
        claimedHost: claimedHost,
        isMismatch: isMismatch
      };
    } catch (_err) {
      return null;
    }
  }
  var USER_PROFILE_CACHE_TTL_MS = 15 * 60 * 1000;
  var USER_PROFILE_CACHE_MAX_ENTRIES = 250;

  function normalizeProfileCacheUsername(raw) {
    return typeof raw === 'string'
      ? raw.trim().replace(/^@+/, '').toLowerCase()
      : '';
  }

  function extractPostAvatarProfileSummary(rawProfile) {
    if (!rawProfile || typeof rawProfile !== 'object') {
      return {
        hasProfile: false,
        avatarUrl: '',
        avatarPosX: DEFAULT_PROFILE_THEME.avatarPosX,
        avatarPosY: DEFAULT_PROFILE_THEME.avatarPosY,
        avatarZoom: DEFAULT_PROFILE_THEME.avatarZoom,
        avatarFreezeFrame: DEFAULT_PROFILE_THEME.avatarFreezeFrame,
        frameUrl: '',
        frameStyle: 'none',
        accentColor: DEFAULT_PROFILE_THEME.accentColor
      };
    }
    var norm = normalizeProfileCustomization(rawProfile);
    var hasAvatarVisual = Boolean(
      norm.avatarUrl ||
      norm.frameUrl ||
      (norm.frameStyle && norm.frameStyle !== 'none') ||
      norm.avatarFreezeFrame >= 0
    );
    return {
      hasProfile: hasAvatarVisual,
      avatarUrl: norm.avatarUrl,
      avatarPosX: norm.avatarPosX,
      avatarPosY: norm.avatarPosY,
      avatarZoom: norm.avatarZoom,
      avatarFreezeFrame: norm.avatarFreezeFrame,
      frameUrl: norm.frameUrl,
      frameStyle: norm.frameStyle,
      accentColor: norm.accentColor
    };
  }

  function buildUserProfileCacheEntry(rawProfile, nowMs, visited) {
    var ts = typeof nowMs === 'number' && Number.isFinite(nowMs) ? Math.floor(nowMs) : Date.now();
    var summary = extractPostAvatarProfileSummary(rawProfile);
    return {
      ts: ts,
      visited: Boolean(visited),
      hasProfile: summary.hasProfile,
      avatarUrl: summary.avatarUrl,
      avatarPosX: summary.avatarPosX,
      avatarPosY: summary.avatarPosY,
      avatarZoom: summary.avatarZoom,
      avatarFreezeFrame: summary.avatarFreezeFrame,
      frameUrl: summary.frameUrl,
      frameStyle: summary.frameStyle,
      accentColor: summary.accentColor
    };
  }

  function shouldSkipUserProfileFetch(entry, nowMs, ttlMs) {
    if (!entry || typeof entry !== 'object') {
      return false;
    }
    var ts = Number(entry.ts);
    if (!Number.isFinite(ts) || ts <= 0) {
      return false;
    }
    var now = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
    var ttl = typeof ttlMs === 'number' && ttlMs > 0 ? ttlMs : USER_PROFILE_CACHE_TTL_MS;
    return (now - ts) >= 0 && (now - ts) < ttl;
  }

  function pruneUserProfileCacheMap(rawMap, nowMs, ttlMs, maxEntries) {
    var src = rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap) ? rawMap : {};
    var now = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
    var ttl = typeof ttlMs === 'number' && ttlMs > 0 ? ttlMs : USER_PROFILE_CACHE_TTL_MS;
    var limit = typeof maxEntries === 'number' && maxEntries > 0 ? maxEntries : USER_PROFILE_CACHE_MAX_ENTRIES;
    var validEntries = [];

    Object.keys(src).forEach(function (rawKey) {
      var key = normalizeProfileCacheUsername(rawKey);
      var item = src[rawKey];
      if (!key || !item || typeof item !== 'object') {
        return;
      }
      var ts = Number(item.ts);
      if (!Number.isFinite(ts) || ts <= 0 || (now - ts) >= ttl || (ts - now) > 60000) {
        return;
      }
      var summary = item.hasProfile
        ? extractPostAvatarProfileSummary(item)
        : {
            hasProfile: false,
            avatarUrl: '',
            avatarPosX: DEFAULT_PROFILE_THEME.avatarPosX,
            avatarPosY: DEFAULT_PROFILE_THEME.avatarPosY,
            avatarZoom: DEFAULT_PROFILE_THEME.avatarZoom,
            avatarFreezeFrame: DEFAULT_PROFILE_THEME.avatarFreezeFrame,
            frameUrl: '',
            frameStyle: 'none',
            accentColor: DEFAULT_PROFILE_THEME.accentColor
          };
      validEntries.push({
        key: key,
        val: {
          ts: Math.floor(ts),
          visited: Boolean(item.visited),
          hasProfile: summary.hasProfile,
          avatarUrl: summary.avatarUrl,
          avatarPosX: summary.avatarPosX,
          avatarPosY: summary.avatarPosY,
          avatarZoom: summary.avatarZoom,
          avatarFreezeFrame: summary.avatarFreezeFrame,
          frameUrl: summary.frameUrl,
          frameStyle: summary.frameStyle,
          accentColor: summary.accentColor
        }
      });
    });

    validEntries.sort(function (a, b) {
      return b.val.ts - a.val.ts;
    });

    var out = {};
    for (var i = 0; i < validEntries.length && i < limit; i++) {
      out[validEntries[i].key] = validEntries[i].val;
    }
    return out;
  }

  function extractBioLinksFromHtml(bioHtml) {
    var html = typeof bioHtml === 'string' ? bioHtml : '';
    if (!html) {
      return { plainText: '', hrefs: [] };
    }
    var hrefs = [];
    var hrefRe = /href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    var m;
    while ((m = hrefRe.exec(html)) !== null) {
      var rawHref = (m[1] || m[2] || '').replace(/&amp;/gi, '&').trim();
      if (rawHref) {
        hrefs.push(rawHref);
      }
    }
    var plainText = html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
    return {
      plainText: plainText,
      hrefs: hrefs
    };
  }

  function extractFlarumUserBioRecord(apiJsonOrUser) {
    if (!apiJsonOrUser || typeof apiJsonOrUser !== 'object') {
      return null;
    }
    var userNode = apiJsonOrUser.data && apiJsonOrUser.data.type === 'users'
      ? apiJsonOrUser.data
      : (apiJsonOrUser.type === 'users' ? apiJsonOrUser : null);
    if (!userNode || !userNode.attributes || typeof userNode.attributes !== 'object') {
      return null;
    }
    var attrs = userNode.attributes;
    var username = typeof attrs.username === 'string' ? attrs.username.trim() : '';
    var slug = typeof attrs.slug === 'string' ? attrs.slug.trim() : username;
    var rawBio = typeof attrs.bio === 'string' ? attrs.bio : '';
    var rawBioHtml = typeof attrs.bioHtml === 'string' ? attrs.bioHtml : '';
    var hasBioField = typeof attrs.bio === 'string' || typeof attrs.bioHtml === 'string';
    var parsedHtml = extractBioLinksFromHtml(rawBioHtml);
    var combinedText = [rawBio, parsedHtml.plainText].filter(Boolean).join(' ').trim();
    return {
      userId: userNode.id != null ? String(userNode.id).trim() : '',
      username: username,
      slug: slug,
      hasBioField: hasBioField,
      bioText: combinedText,
      hrefs: parsedHtml.hrefs
    };
  }
  function extractProfileCodeFromBio(bioText, linkHrefs) {
    var hrefList = Array.isArray(linkHrefs) ? linkHrefs : [];
    var brokenToken = '';
    var fpp2HrefRe = /(?:[?#&]fpp=(FPP2:[dbr]:[A-Za-z0-9_-]{3,24})|\b(FPP2:[dbr]:[A-Za-z0-9_-]{3,24})\b)/i;
    for (var i = 0; i < hrefList.length; i++) {
      var href = typeof hrefList[i] === 'string' ? hrefList[i] : '';
      if (!href) continue;
      var m2Href = href.match(fpp2HrefRe);
      if (m2Href && (m2Href[1] || m2Href[2])) {
        var rTokHref = parseShortProfileToken(m2Href[1] || m2Href[2]);
        if (rTokHref) {
          return {
            found: false,
            needsRemote: true,
            source: 'href',
            rawMatch: href,
            remoteToken: rTokHref
          };
        }
      }
      if (/[?#&]fpp=(?:FPP1:)?[A-Za-z0-9_-]{4,}|\bFPP1:[A-Za-z0-9_-]{4,}/i.test(href)) {
        var decodedHref = decodeProfileCode(href);
        if (decodedHref.ok) {
          return {
            found: true,
            source: 'href',
            rawMatch: href,
            profile: decodedHref.profile,
            code: decodedHref.code,
            link: decodedHref.link
          };
        }
        if (!brokenToken) brokenToken = href;
      } else if (/\bFPP2:/i.test(href) && !brokenToken) {
        brokenToken = href;
      }
    }
    var text = typeof bioText === 'string' ? bioText.replace(/[\u200B-\u200D\uFEFF]/g, '') : '';
    if (text) {
      var fpp2TextRe = /https?:\/\/[^\s<>"')]*[?#&]fpp=FPP2:[dbr]:[A-Za-z0-9_-]{3,24}|\bFPP2:[dbr]:[A-Za-z0-9_-]{3,24}\b/i;
      var m2Text = text.match(fpp2TextRe);
      if (m2Text && m2Text[0]) {
        var rTokText = parseShortProfileToken(m2Text[0]);
        if (rTokText) {
          return {
            found: false,
            needsRemote: true,
            source: 'text',
            rawMatch: m2Text[0],
            remoteToken: rTokText
          };
        }
      }
      var tokenMatch = text.match(/\bFPP1:[A-Za-z0-9_-]{4,}\b|https?:\/\/[^\s<>"')]*[?#&]fpp=(?:FPP1:)?[A-Za-z0-9_-]{4,}/i);
      if (tokenMatch && tokenMatch[0]) {
        var decodedText = decodeProfileCode(tokenMatch[0]);
        if (decodedText.ok) {
          return {
            found: true,
            source: 'text',
            rawMatch: tokenMatch[0],
            profile: decodedText.profile,
            code: decodedText.code,
            link: decodedText.link
          };
        }
        if (!brokenToken) brokenToken = tokenMatch[0];
      } else {
        var broken2 = text.match(/\bFPP2:[^\s<>"')]*/i);
        if (broken2 && broken2[0] && !brokenToken) {
          brokenToken = broken2[0];
        }
      }
    }
    return brokenToken ? { found: false, brokenToken: brokenToken } : { found: false };
  }
  function estimateReadingStats(text, mediaCount) {
    var words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
    var media = Math.max(0, Number(mediaCount) || 0);
    var seconds = Math.round((words / 180) * 60) + media * 6;
    var minutes = Math.max(1, Math.round(seconds / 60));
    return {
      words: words,
      mediaCount: media,
      minutes: minutes
    };
  }

  function filterBookmarkFeed(items, query) {
    if (!Array.isArray(items)) return [];
    var q = String(query || '').trim().toLowerCase();
    if (!q) return items.slice();
    return items.filter(function (item) {
      if (!item || typeof item !== 'object') return false;
      var hay = [
        item.title,
        item.threadTitle,
        item.tag,
        item.author,
        item.excerpt,
        item.key,
        item.threadKey,
        item.postNumber != null ? ('#' + item.postNumber) : '',
        item.originalUrl,
        item.url
      ].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  function filterUserNotes(notesMap, query) {
    if (!notesMap || typeof notesMap !== 'object') return [];
    var q = String(query || '').trim().toLowerCase();
    var keys = Object.keys(notesMap);
    var out = [];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var val = String(notesMap[k] || '');
      if (!q || ('@' + k).toLowerCase().indexOf(q) !== -1 || val.toLowerCase().indexOf(q) !== -1) {
        out.push([k, val]);
      }
    }
    return out;
  }

  function escapePreviewHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizePreviewHref(rawUrl) {
    var s = String(rawUrl || '').trim();
    if (!/^https?:\/\/[^\s"'<>]+$/i.test(s)) {
      return '';
    }
    return s;
  }

  function countComposerStats(rawText) {
    var text = String(rawText || '');
    var trimmed = text.trim();
    return {
      chars: text.length,
      charsNoSpaces: text.replace(/\s+/g, '').length,
      words: trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0,
      lines: text ? text.split(/\r\n|\r|\n/).length : 0
    };
  }

  function renderComposerMarkupPreview(rawText) {
    var text = String(rawText || '');
    if (!text.trim()) {
      return '<span class="fp-prev-empty">Начните печатать сообщение — здесь появится предпросмотр Markdown и BBCode.</span>';
    }
    var MAX_MARKUP_PREVIEW_CHARS = 12000;
    if (text.length > MAX_MARKUP_PREVIEW_CHARS) {
      var headEscaped = escapePreviewHtml(text.slice(0, MAX_MARKUP_PREVIEW_CHARS)).replace(/\r\n|\r|\n/g, '<br>');
      return '<div class="fp-prev-empty">Упрощённый предпросмотр: показаны первые ' + MAX_MARKUP_PREVIEW_CHARS + ' из ' + text.length + ' симв.</div><br>' + headEscaped;
    }

    var codeTokens = [];
    var stashCode = function (codeContent, isBlock) {
      var token = '@@FPCODE' + codeTokens.length + '@@';
      codeTokens.push(
        isBlock
          ? '<pre class="fp-prev-code"><code>' + escapePreviewHtml(codeContent.replace(/^\n+|\n+$/g, '')) + '</code></pre>'
          : '<code class="fp-prev-inline-code">' + escapePreviewHtml(codeContent) + '</code>'
      );
      return token;
    };

    var staged = text
      .replace(/```([a-z0-9_-]*)\n?([\s\S]*?)```/gi, function (_m, _lang, inner) {
        return stashCode(inner, true);
      })
      .replace(/~~~([a-z0-9_-]*)\n?([\s\S]*?)~~~/gi, function (_m, _lang, inner) {
        return stashCode(inner, true);
      })
      .replace(/\[code\]([\s\S]*?)\[\/code\]/gi, function (_m, inner) {
        return stashCode(inner, true);
      })
      .replace(/`([^`\n]+)`/g, function (_m, inner) {
        return stashCode(inner, false);
      });

    var html = escapePreviewHtml(staged);

    // Blockquotes & spoilers (BBCode + Markdown > quote)
    html = html.replace(/\[quote(?:=([^\]]+))?\]([\s\S]*?)\[\/quote\]/gi, function (_m, author, body) {
      var cleanAuthor = author ? author.trim().replace(/^(?:&quot;|&#39;|"|')+|(?:&quot;|&#39;|"|')+$/g, '').trim() : '';
      var head = cleanAuthor ? '<div class="fp-prev-quote-author">' + cleanAuthor + '</div>' : '';
      return '<blockquote class="fp-prev-quote">' + head + body.trim() + '</blockquote>';
    });
    html = html.replace(/\[spoiler(?:=([^\]]+))?\]([\s\S]*?)\[\/spoiler\]/gi, function (_m, title, body) {
      var cap = title ? title.trim().replace(/^(?:&quot;|&#39;|"|')+|(?:&quot;|&#39;|"|')+$/g, '').trim() : 'Спойлер';
      return '<details class="fp-prev-spoiler" open><summary>' + cap + '</summary><div>' + body.trim() + '</div></details>';
    });
    html = html.replace(/\[list(?:=([1aAiI]))?\]([\s\S]*?)\[\/list\]/gi, function (_m, ordered, inner) {
      var tag = ordered ? 'ol' : 'ul';
      var parts = String(inner || '').split(/\[\*\]/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (!parts.length) return '';
      return '<' + tag + ' class="fp-prev-list">' + parts.map(function (item) {
        return '<li>' + item + '</li>';
      }).join('') + '</' + tag + '>';
    });
    // Markdown tables (header | separator | rows)
    html = html.replace(/(^|\n)(\|[^\n]+\|\n\|(?:[ \t]*:?-{1,}:?[ \t]*\|)+(?:\n\|[^\n]+\|)*)/g, function (_m, lead, block) {
      var rows = block.trim().split('\n');
      if (rows.length < 2) return lead + block;
      var parseCells = function (r) {
        return r.replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
      };
      var headers = parseCells(rows[0]);
      var bodyRows = rows.slice(2).map(parseCells);
      var thead = '<thead><tr>' + headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead>';
      var tbody = bodyRows.length
        ? '<tbody>' + bodyRows.map(function (cells) {
          return '<tr>' + headers.map(function (_h, idx) {
            return '<td>' + (cells[idx] != null ? cells[idx] : '') + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody>'
        : '';
      return lead + '<table class="fp-prev-table">' + thead + tbody + '</table>';
    });

    html = html.replace(/&gt;!([^\n]*?)!&lt;/g, function (_m, body) {
      return '<details class="fp-prev-spoiler" open><summary>Спойлер</summary><div>' + body.trim() + '</div></details>';
    });
    html = html.replace(/(^|\n)((?:&gt;![^\n]*(?:\n|$))+)/g, function (_m, lead, block) {
      var body = block.trimEnd().split('\n').map(function (line) {
        return line.replace(/^&gt;! ?/, '');
      }).join('\n');
      return lead + '<details class="fp-prev-spoiler" open><summary>Спойлер</summary><div>' + body + '</div></details>';
    });
    html = html.replace(/\|\|([^|\n]+)\|\|/g, function (_m, body) {
      return '<details class="fp-prev-spoiler" open><summary>Спойлер</summary><div>' + body.trim() + '</div></details>';
    });
    html = html.replace(/(^|\n)((?:&gt;(?!!)[ \t]?[^\n]*(?:\n|$))+)/g, function (_m, lead, qBlock) {
      var lines = qBlock.replace(/\n$/, '').split('\n').map(function (l) {
        return l.replace(/^&gt;[ \t]?/, '');
      });
      return lead + '<blockquote class="fp-prev-quote">' + lines.join('\n') + '</blockquote>';
    });
    html = html.replace(/(^|\n)(#{1,3})[ \t]+([^\n]+)/g, function (_m, lead, hashes, heading) {
      return lead + '<div class="fp-prev-h fp-prev-h' + hashes.length + '">' + heading + '</div>';
    });
    html = html.replace(/(^|\n)(?:---|\*\*\*|___)[ \t]*(?=\n|$)/g, '$1<hr class="fp-prev-hr">');
    html = html.replace(/(^|\n)[-*+] \[( |x|X)\] ([^\n]+)/g, function (_m, lead, checked, label) {
      var mark = checked.toLowerCase() === 'x' ? '☑' : '☐';
      return lead + '<div class="fp-prev-task"><span class="fp-prev-task-box">' + mark + '</span> ' + label + '</div>';
    });
    html = html.replace(/(^|\n)((?:[ \t]*[-*+][ \t]+[^\n]+(?:\n|$))+)/g, function (_m, lead, listBlock) {
      var items = listBlock.replace(/\n$/, '').split('\n').map(function (l) {
        return '<li>' + l.replace(/^[ \t]*[-*+][ \t]+/, '') + '</li>';
      }).join('');
      return lead + '<ul class="fp-prev-list">' + items + '</ul>';
    });
    html = html.replace(/(^|\n)((?:[ \t]*\d+[.)][ \t]+[^\n]+(?:\n|$))+)/g, function (_m, lead, listBlock) {
      var items = listBlock.replace(/\n$/, '').split('\n').map(function (l) {
        return '<li>' + l.replace(/^[ \t]*\d+[.)][ \t]+/, '') + '</li>';
      }).join('');
      return lead + '<ol class="fp-prev-list">' + items + '</ol>';
    });

    // Images & links (https/http only)
    html = html.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/gi, function (_m, alt, url) {
      var safe = sanitizePreviewHref(url);
      if (!safe) return alt;
      return '<img class="fp-prev-img" src="' + safe + '" alt="' + alt + '" referrerpolicy="no-referrer">';
    });
    html = html.replace(/\[img\](https?:\/\/[^\s\[]+)\[\/img\]/gi, function (_m, url) {
      var safe = sanitizePreviewHref(url);
      if (!safe) return '';
      return '<img class="fp-prev-img" src="' + safe + '" alt="Изображение" referrerpolicy="no-referrer">';
    });
    html = html.replace(/\[upl-image-preview\b([^\]]*)\]/gi, function (_m, attrs) {
      var urlM = attrs.match(/\burl=(?:&quot;|&#39;|"|')?(https?:\/\/[^\s"'\]<>]+)(?:&quot;|&#39;|"|')?/i);
      var rawUrl = urlM ? urlM[1].replace(/&amp;/g, '&') : '';
      var safe = sanitizePreviewHref(rawUrl);
      if (!safe) return '';
      var altM = attrs.match(/\balt=(?:&quot;|&#39;|"|')?([^"'\]]+)/i);
      var altTxt = altM && altM[1] && altM[1] !== '{TEXT?}' ? altM[1].trim() : 'Изображение';
      return '<img class="fp-prev-img" src="' + safe.replace(/&/g, '&amp;') + '" alt="' + altTxt + '" referrerpolicy="no-referrer">';
    });
    html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, function (_m, label, url) {
      var safe = sanitizePreviewHref(url);
      if (!safe) return label;
      return '<a class="fp-prev-link" href="' + safe + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
    });
    html = html.replace(/\[url=(https?:\/\/[^\s\]]+)\]([\s\S]*?)\[\/url\]/gi, function (_m, url, label) {
      var safe = sanitizePreviewHref(url);
      if (!safe) return label;
      return '<a class="fp-prev-link" href="' + safe + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
    });
    html = html.replace(/\[url\](https?:\/\/[^\s\[]+)\[\/url\]/gi, function (_m, url) {
      var safe = sanitizePreviewHref(url);
      if (!safe) return url;
      return '<a class="fp-prev-link" href="' + safe + '" target="_blank" rel="noopener noreferrer">' + safe + '</a>';
    });

    // Inline BBCode + Markdown emphasis
    html = html.replace(/(<[^>]+>)|([\^~])\(([^<>()\n]+)\)/g, function (match, tag, marker, value) {
      if (tag) return match;
      var element = marker === '^' ? 'sup' : 'sub';
      return '<' + element + '>' + value + '</' + element + '>';
    });
    html = html
      .replace(/\[center\]([\s\S]*?)\[\/center\]/gi, '<div class="fp-prev-center">$1</div>')
      .replace(/\[size=(\d{1,2})\]([\s\S]*?)\[\/size\]/gi, function (_m, sz, inner) {
        var clamped = clampNumber(sz, 10, 32, 14);
        return '<span style="font-size:' + clamped + 'px">' + inner + '</span>';
      })
      .replace(/\[color=(#[0-9a-f]{3,6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|[a-z]{3,20})\]([\s\S]*?)\[\/color\]/gi, '<span style="color:$1">$2</span>')
      .replace(/\[sup\]([\s\S]*?)\[\/sup\]/gi, '<sup>$1</sup>')
      .replace(/\[sub\]([\s\S]*?)\[\/sub\]/gi, '<sub>$1</sub>')
      .replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<strong>$1</strong>')
      .replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<em>$1</em>')
      .replace(/\[u\]([\s\S]*?)\[\/u\]/gi, '<u>$1</u>')
      .replace(/\[s\]([\s\S]*?)\[\/s\]/gi, '<del>$1</del>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_\n]+)__/g, '<strong>$1</strong>')
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>')
      .replace(/~~([^~\n]+)~~/g, '<del>$1</del>')
      .replace(
        /(<[^>]+>)|((?<=^|[\s(>])(?:@(?:&amp;)?(?:&quot;(?:(?!&quot;)[^\n])+&quot;|"[^"\n]+"|[a-zA-Zа-яА-ЯёЁ0-9_.-]{1,64}#[pgu]?\d+|[a-zA-Zа-яА-ЯёЁ0-9_-]{2,32})(?:#[pgu]?\d+)?|#(?:&amp;)?(?:&quot;(?:(?!&quot;)[^\n])+&quot;|"[^"\n]+"|[a-zA-Zа-яА-ЯёЁ0-9_.-]{1,64})#[pgu]?\d+))/g,
        function (match, tag, mention) {
          if (tag) return match;
          return '<span class="fp-prev-mention">' + mention + '</span>';
        }
      );

    html = html.replace(/\r\n|\r|\n/g, '<br>');
    html = html
      .replace(/<\/blockquote><br>/g, '</blockquote>')
      .replace(/<\/table><br>/g, '</table>')
      .replace(/<\/div><br>/g, '</div>')
      .replace(/<hr class="fp-prev-hr"><br>/g, '<hr class="fp-prev-hr">')
      .replace(/<\/ul><br>/g, '</ul>')
      .replace(/<\/ol><br>/g, '</ol>');

    for (var i = 0; i < codeTokens.length; i++) {
      html = html.replace('@@FPCODE' + i + '@@', codeTokens[i]);
    }
    return html;
  }

  function sanitizeGalleryImageUrl(rawUrl) {
    var s = String(rawUrl || '').trim();
    if (!s) return '';
    if (/^data:image\/(?:png|jpeg|jpg|gif|webp|avif|svg\+xml)(?:;charset=utf-8)?[,;]/i.test(s)) {
      return s.length <= 2000000 ? s : '';
    }
    if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) {
      return s.slice(0, 2048);
    }
    return '';
  }

  function isLikelyEmojiOrIconImage(src, className) {
    var cls = String(className || '').toLowerCase();
    var url = String(src || '').toLowerCase();
    if (/(?:^|\s)(?:emoji|twemoji|avatar|reaction)/i.test(cls)) {
      return true;
    }
    if (/twemoji|\/reactions\/|\/emojis\//i.test(url)) {
      return true;
    }
    return false;
  }

  function applyComposerTypography(rawText) {
    var text = String(rawText || '');
    if (!text) return '';
    return withProtectedComposerMentions(text, function (safeText) {
      return safeText
        .replace(/(^|[\s(\[>])"([^"\n]+)"/g, '$1«$2»')
        .replace(/(\s)--(\s)/g, '$1—$2')
        .replace(/\.\.\./g, '…')
        .replace(/[ \t]+([,.;:!?])/g, '$1');
    });
  }

  function cleanupComposerWhitespace(rawText) {
    var text = String(rawText || '');
    if (!text) return '';
    return withProtectedComposerMentions(text, function (safeText) {
      return safeText
        .split(/\r\n|\r|\n/)
        .map(function (line) {
          var trimmedEnd = line.replace(/[ \t]+$/g, '');
          if (/^\s*\|/.test(trimmedEnd) || /^\s{2,}/.test(trimmedEnd)) {
            return trimmedEnd;
          }
          return trimmedEnd.replace(/([^\s])[ \t]{2,}/g, '$1 ');
        })
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    });
  }

  function cycleComposerTextCase(rawText) {
    var text = String(rawText || '');
    if (!text) return '';
    var hasLetters = /[a-zA-Zа-яА-ЯёЁ]/.test(text);
    if (!hasLetters) return text;

    var upper = text.toLocaleUpperCase('ru-RU');
    var lower = text.toLocaleLowerCase('ru-RU');
    if (text === upper) {
      return lower.replace(/(^|[\s(\[«"'-])([a-zа-яё])/g, function (_m, lead, ch) {
        return lead + ch.toLocaleUpperCase('ru-RU');
      });
    }
    var titled = lower.replace(/(^|[\s(\[«"'-])([a-zа-яё])/g, function (_m, lead, ch) {
      return lead + ch.toLocaleUpperCase('ru-RU');
    });
    if (text === titled) {
      return lower;
    }
    return upper;
  }

  function parseColorInputToHex(raw, fallback) {
    if (typeof raw !== 'string') {
      return fallback;
    }
    var trimmed = raw.trim();
    if (!trimmed) {
      return fallback;
    }
    var hex = normalizeHexColor(trimmed, '');
    if (hex) {
      return hex;
    }
    var rgbMatch = trimmed.match(/^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*[\d.]+%?)?\s*\)$/i);
    if (!rgbMatch) {
      rgbMatch = trimmed.match(/^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/);
    }
    if (!rgbMatch) {
      return fallback;
    }
    var r = Number(rgbMatch[1]);
    var g = Number(rgbMatch[2]);
    var b = Number(rgbMatch[3]);
    if (r > 255 || g > 255 || b > 255) {
      return fallback;
    }
    return rgbToHex(r, g, b);
  }

  function formatHexAsRgbString(raw) {
    var tuple = hexToRgbTuple(parseColorInputToHex(raw, '#38bdf8'));
    return 'rgb(' + tuple[0] + ', ' + tuple[1] + ', ' + tuple[2] + ')';
  }

  function normalizeComposerGradientStops(stopsInput, fallbackC1, fallbackC2) {
    var def1 = parseColorInputToHex(typeof fallbackC1 === 'string' ? fallbackC1 : '', '#38bdf8');
    var def2 = parseColorInputToHex(typeof fallbackC2 === 'string' ? fallbackC2 : '', '#f472b6');
    var rawList = Array.isArray(stopsInput) ? stopsInput : [stopsInput, fallbackC2];
    var stops = [];
    for (var i = 0; i < rawList.length && stops.length < 8; i++) {
      var parsed = parseColorInputToHex(rawList[i], '');
      if (parsed) {
        stops.push(parsed);
      }
    }
    if (stops.length === 0) {
      return [def1, def2];
    }
    if (stops.length === 1) {
      return [stops[0], parseColorInputToHex(typeof fallbackC2 === 'string' ? fallbackC2 : '', stops[0])];
    }
    return stops;
  }

  function sampleGradientStopsColor(stops, tRaw) {
    if (!Array.isArray(stops) || stops.length === 0) return '#38bdf8';
    if (stops.length === 1) return stops[0];
    var t = typeof tRaw === 'number' && Number.isFinite(tRaw) ? Math.max(0, Math.min(1, tRaw)) : 0;
    if (t <= 0) return stops[0];
    if (t >= 1) return stops[stops.length - 1];
    var scaled = t * (stops.length - 1);
    var idx = Math.min(stops.length - 2, Math.floor(scaled));
    var localT = scaled - idx;
    return mixHexColors(stops[idx], stops[idx + 1], localT);
  }

  function findBalancedQuoteBlockEnd(text, openEndIdx) {
    var tagRx = /\[(\/?)quote(?:\s[^\]]*|=[^\]]*)?\]/gi;
    tagRx.lastIndex = openEndIdx;
    var depth = 1;
    var m;
    while ((m = tagRx.exec(text)) !== null) {
      if (m[1]) {
        depth -= 1;
        if (depth === 0) {
          return m.index + m[0].length;
        }
      } else {
        depth += 1;
      }
    }
    return -1;
  }

  function splitComposerGradientParts(rawText) {
    var text = String(rawText == null ? '' : rawText);
    var tokenRx = new RegExp([
      '```[\\s\\S]*?```',
      '~~~[\\s\\S]*?~~~',
      '`[^`\\n]+`',
      '\\[upl-[a-z0-9-]+(?:\\s+[^\\]]*)?\\](?:[^\\[\\]]*\\[\\/upl-[a-z0-9-]+\\])?',
      '\\[color=[^\\]]+\\][\\s\\S]*?\\[\\/color\\]',
      '\\[code\\][\\s\\S]*?\\[\\/code\\]',
      '\\[url=[^\\]]+\\][\\s\\S]*?\\[\\/url\\]',
      '\\[url\\][\\s\\S]*?\\[\\/url\\]',
      '\\[img(?:=[^\\]]*|\\s+[^\\]]*)?\\][\\s\\S]*?\\[\\/img\\]',
      '\\[media(?:=[^\\]]*|\\s+[^\\]]*)?\\][\\s\\S]*?\\[\\/media\\]',
      '\\[video(?:=[^\\]]*|\\s+[^\\]]*)?\\][\\s\\S]*?\\[\\/video\\]',
      '\\[audio(?:=[^\\]]*|\\s+[^\\]]*)?\\][\\s\\S]*?\\[\\/audio\\]',
      '!\\[[^\\]]*\\]\\([^)\\n]+\\)',
      '\\[[^\\]\\n]+\\]\\([^)\\n]+\\)',
      '\\[\\/?[a-zA-Z0-9_*-]+(?:(?:\\s+|=)[^\\]]*)?\\]',
      '>!|!<|\\|\\|',
      '^[ \\t]*\\|?(?:[ \\t]*:?-{2,}:?[ \\t]*\\|)+[ \\t]*(?::?-{2,}:?[ \\t]*\\|?)?[ \\t]*(?=\\r?\\n|$)',
      '^[ \\t]*(?:---+|___+|\\*\\*\\*+)[ \\t]*(?=\\r?\\n|$)',
      '^[ \\t]*>(?!!)[^\\r\\n]*',
      '^[ \\t]*#{1,6}[ \\t]+',
      '^[ \\t]*[-*+][ \\t]+\\[[ xX]\\][ \\t]+',
      '^[ \\t]*[-*+][ \\t]+',
      '^[ \\t]*\\d+[.)][ \\t]+',
      '<https?:\\/\\/[^\\s>]+>',
      'https?:\\/\\/[^\\s<>\\[\\]]+'
    ].concat(getComposerMentionPatterns(), [
      ':[a-zA-Z0-9_+-]{2,32}:',
      '\\\\[\\\\`*_{}\\[\\]()#+\\-.!>|~]',
      '\\*\\*\\*|\\*\\*|__|~~',
      '(?<=^|[\\s(\\[\\"\'«>])[*_](?=\\S)|(?<=\\S)[*_](?=$|[\\s).,!?:;\\]\\"\'»<])',
      '\\|'
    ]).join('|'), 'gmi');

    var parts = [];
    var plainCharTotal = 0;
    var lastIdx = 0;
    var match;
    while ((match = tokenRx.exec(text)) !== null) {
      if (match[0].length === 0) {
        tokenRx.lastIndex += 1;
        continue;
      }
      if (match.index > lastIdx) {
        var plain = text.slice(lastIdx, match.index);
        parts.push({ type: 'plain', text: plain });
        plainCharTotal += plain.replace(/\s+/g, '').length;
      }
      var keepText = match[0];
      if (/^\[quote(?:\s|=|\])/i.test(keepText)) {
        var quoteEndIdx = findBalancedQuoteBlockEnd(text, match.index + keepText.length);
        if (quoteEndIdx > match.index) {
          keepText = text.slice(match.index, quoteEndIdx);
          tokenRx.lastIndex = quoteEndIdx;
        }
      }
      parts.push({ type: 'keep', text: keepText });
      lastIdx = match.index + keepText.length;
    }
    if (lastIdx < text.length) {
      var tail = text.slice(lastIdx);
      parts.push({ type: 'plain', text: tail });
      plainCharTotal += tail.replace(/\s+/g, '').length;
    }
    return {
      parts: parts,
      plainCharTotal: plainCharTotal
    };
  }

  function computeGradientStepSize(plainCharTotal, stopsCount) {
    if (plainCharTotal <= 10) return 1;
    var targetSegments = Math.max(12, Math.min(20, (Number(stopsCount) || 2) * 4));
    var minStep = plainCharTotal <= 28 ? 2 : 3;
    return Math.max(minStep, Math.ceil(plainCharTotal / targetSegments));
  }

  function flushPendingGradientText(pendingText, activeColor) {
    if (!pendingText) return '';
    var endM = pendingText.match(/(\s+)$/);
    var endWs = endM ? endM[1] : '';
    var inner = endWs ? pendingText.slice(0, -endWs.length) : pendingText;
    if (inner && activeColor) {
      return '[color=' + activeColor + ']' + inner + '[/color]' + endWs;
    }
    return pendingText;
  }

  function renderMultiStopGradientParts(parsed, stops, seenOffset, stepSize) {
    var totalPlain = parsed.plainCharTotal;
    if (totalPlain === 0) return '';
    var bucketCount = stepSize === 1 ? totalPlain : Math.ceil(totalPlain / stepSize);
    var out = '';
    var vPos = seenOffset || 0;

    for (var p = 0; p < parsed.parts.length; p++) {
      var part = parsed.parts[p];
      if (part.type === 'keep') {
        out += part.text;
        continue;
      }
      var chars = Array.from(part.text);
      var activeColor = '';
      var pendingText = '';
      for (var i = 0; i < chars.length; i++) {
        var ch = chars[i];
        if (ch === '\r' || ch === '\n') {
          out += flushPendingGradientText(pendingText, activeColor) + ch;
          pendingText = '';
          activeColor = '';
        } else if (/\s/.test(ch)) {
          pendingText += ch;
        } else {
          var bucketIdx = stepSize === 1 ? vPos : Math.floor(vPos / stepSize);
          var t = bucketCount <= 1 ? 0 : Math.min(1, bucketIdx / Math.max(1, bucketCount - 1));
          var col = sampleGradientStopsColor(stops, t);
          if (activeColor && activeColor !== col) {
            out += flushPendingGradientText(pendingText, activeColor);
            pendingText = ch;
            activeColor = col;
          } else if (!activeColor) {
            if (pendingText) out += pendingText;
            pendingText = ch;
            activeColor = col;
          } else {
            pendingText += ch;
          }
          vPos += 1;
        }
      }
      out += flushPendingGradientText(pendingText, activeColor);
    }
    return out;
  }

  function buildComposerGradientBbcode(rawText, stopsOrStart, endOpt) {
    var text = String(rawText || '');
    if (!text) return '';
    var stops = Array.isArray(stopsOrStart)
      ? normalizeComposerGradientStops(stopsOrStart)
      : normalizeComposerGradientStops([stopsOrStart, endOpt]);
    var parsed = splitComposerGradientParts(text);
    if (parsed.plainCharTotal === 0) return text;
    var stepSize = computeGradientStepSize(parsed.plainCharTotal, stops.length);
    return renderMultiStopGradientParts(parsed, stops, 0, stepSize);
  }

  function applyAutoGradientToComposerText(rawText, stopsOrStart, endOpt) {
    var text = String(rawText == null ? '' : rawText);
    if (!text || !/\S/.test(text)) return text;
    var stops = Array.isArray(stopsOrStart)
      ? normalizeComposerGradientStops(stopsOrStart)
      : normalizeComposerGradientStops([stopsOrStart, endOpt]);
    var parsed = splitComposerGradientParts(text);
    if (parsed.plainCharTotal === 0) return text;
    var stepSize = computeGradientStepSize(parsed.plainCharTotal, stops.length);
    return renderMultiStopGradientParts(parsed, stops, 0, stepSize);
  }

  function wrapPlainSegmentSolidColor(segment, hexColor) {
    if (!segment) return '';
    var chunks = String(segment).split(/(\r?\n)/);
    var out = '';
    for (var i = 0; i < chunks.length; i++) {
      var chunk = chunks[i];
      if (!chunk || chunk === '\n' || chunk === '\r\n' || !/\S/.test(chunk)) {
        out += chunk;
        continue;
      }
      var leadM = chunk.match(/^([ \t]*)/);
      var trailM = chunk.match(/([ \t]*)$/);
      var lead = leadM ? leadM[1] : '';
      var trail = trailM ? trailM[1] : '';
      var endIdx = trail.length ? chunk.length - trail.length : chunk.length;
      var inner = chunk.slice(lead.length, endIdx);
      if (inner) {
        out += lead + '[color=' + hexColor + ']' + inner + '[/color]' + trail;
      } else {
        out += chunk;
      }
    }
    return out;
  }

  function buildComposerSolidColorBbcode(rawText, colorInput) {
    var text = String(rawText == null ? '' : rawText);
    if (!text || !/\S/.test(text)) return text;
    var hex = parseColorInputToHex(colorInput, '#38bdf8');
    var parsed = splitComposerGradientParts(text);
    if (parsed.plainCharTotal === 0) return text;
    var out = '';
    for (var p = 0; p < parsed.parts.length; p++) {
      var part = parsed.parts[p];
      if (part.type === 'keep') {
        out += part.text;
      } else {
        out += wrapPlainSegmentSolidColor(part.text, hex);
      }
    }
    return out;
  }

  function applyAutoSolidColorToComposerText(rawText, colorInput) {
    return buildComposerSolidColorBbcode(rawText, colorInput);
  }

  function getComposerMentionPatterns() {
    return [
      '@"(?:\\\\.|[^"\\n])+"(?:#[pgu]?\\d+)?',
      '@&"(?:\\\\.|[^"\\n])+"(?:#[pgu]?\\d+)?',
      '#&?"(?:\\\\.|[^"\\n])+"#[pgu]?\\d+',
      '[@#]&?[^\\s@"\'\\[\\]()<>#]{1,64}#[pgu]?\\d+',
      '@&[a-zA-Zа-яА-ЯёЁ0-9_-]{2,32}',
      '@[a-zA-Zа-яА-ЯёЁ0-9_-]{2,32}'
    ];
  }

  function withProtectedComposerMentions(rawText, transformFn) {
    var text = String(rawText == null ? '' : rawText);
    if (!text || typeof transformFn !== 'function') return text;
    var saved = [];
    var mentionRx = new RegExp(getComposerMentionPatterns().join('|'), 'g');
    var stashed = text.replace(mentionRx, function (match) {
      var idx = saved.length;
      saved.push(match);
      return '\uE000FPMNT' + idx + '\uE001';
    });
    var result = transformFn(stashed);
    if (!saved.length || typeof result !== 'string') return result;
    return result.replace(/\uE000FPMNT(\d+)\uE001/g, function (_m, idxStr) {
      var idx = Number(idxStr);
      return idx >= 0 && idx < saved.length ? saved[idx] : _m;
    });
  }

  function stripComposerFormatting(rawText) {
    var text = String(rawText == null ? '' : rawText);
    if (!text) return '';
    return withProtectedComposerMentions(text, function (safeText) {
      var prev = '';
      var cur = safeText;
      for (var pass = 0; pass < 4 && cur !== prev; pass++) {
        prev = cur;
        cur = cur
          .replace(/\[color=[^\]]+\]([\s\S]*?)\[\/color\]/gi, '$1')
          .replace(/\[size=\d{1,2}\]([\s\S]*?)\[\/size\]/gi, '$1')
          .replace(/\[(b|i|u|s|sup|sub|center)\]([\s\S]*?)\[\/\1\]/gi, '$2');
      }
      return cur
        .replace(/[\^~]\(([^()\n]+)\)/g, '$1')
        .replace(/\*\*([^*\n]+)\*\*/g, '$1')
        .replace(/__([^_\n]+)__/g, '$1')
        .replace(/~~([^~\n]+)~~/g, '$1')
        .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1$2');
    });
  }

  function formatComposerListLines(rawText, mode) {
    var text = String(rawText == null ? '' : rawText);
    var lines = text.split(/\r\n|\r|\n/);
    if (mode === 'quote') {
      return lines.map(function (line) {
        return /^\s*>/.test(line) ? line : ('> ' + line);
      }).join('\n');
    }
    if (mode === 'ordered') {
      var idx = 1;
      return lines.map(function (line) {
        if (!line.trim()) return line;
        var clean = line.replace(/^\s*(?:\d+[.)]|[-*+]\s+\[[ xX]\]|[-*+])\s+/, '');
        var numbered = idx + '. ' + clean;
        idx += 1;
        return numbered;
      }).join('\n');
    }
    if (mode === 'checklist') {
      return lines.map(function (line) {
        if (!line.trim()) return line;
        if (/^\s*[-*+]\s+\[[ xX]\]\s+/.test(line)) return line;
        var clean = line.replace(/^\s*(?:\d+[.)]|[-*+])\s+/, '');
        return '- [ ] ' + clean;
      }).join('\n');
    }
    return lines.map(function (line) {
      if (!line.trim()) return line;
      if (/^\s*[-*+]\s+/.test(line)) return line;
      var clean = line.replace(/^\s*\d+[.)]\s+/, '');
      return '- ' + clean;
    }).join('\n');
  }

  var EN_TO_RU_LAYOUT_MAP = {
    '`': 'ё', '~': 'Ё',
    'q': 'й', 'w': 'ц', 'e': 'у', 'r': 'к', 't': 'е', 'y': 'н', 'u': 'г', 'i': 'ш', 'o': 'щ', 'p': 'з', '[': 'х', ']': 'ъ',
    'Q': 'Й', 'W': 'Ц', 'E': 'У', 'R': 'К', 'T': 'Е', 'Y': 'Н', 'U': 'Г', 'I': 'Ш', 'O': 'Щ', 'P': 'З', '{': 'Х', '}': 'Ъ',
    'a': 'ф', 's': 'ы', 'd': 'в', 'f': 'а', 'g': 'п', 'h': 'р', 'j': 'о', 'k': 'л', 'l': 'д', ';': 'ж', "'": 'э',
    'A': 'Ф', 'S': 'Ы', 'D': 'В', 'F': 'А', 'G': 'П', 'H': 'Р', 'J': 'О', 'K': 'Л', 'L': 'Д', ':': 'Ж', '"': 'Э',
    'z': 'я', 'x': 'ч', 'c': 'с', 'v': 'м', 'b': 'и', 'n': 'т', 'm': 'ь', ',': 'б', '.': 'ю', '/': '.',
    'Z': 'Я', 'X': 'Ч', 'C': 'С', 'V': 'М', 'B': 'И', 'N': 'Т', 'M': 'Ь', '<': 'Б', '>': 'Ю', '?': ','
  };

  var RU_TO_EN_LAYOUT_MAP = {
    'ё': '`', 'Ё': '~',
    'й': 'q', 'ц': 'w', 'у': 'e', 'к': 'r', 'е': 't', 'н': 'y', 'г': 'u', 'ш': 'i', 'щ': 'o', 'з': 'p', 'х': '[', 'ъ': ']',
    'Й': 'Q', 'Ц': 'W', 'У': 'E', 'К': 'R', 'Е': 'T', 'Н': 'Y', 'Г': 'U', 'Ш': 'I', 'Щ': 'O', 'З': 'P', 'Х': '{', 'Ъ': '}',
    'ф': 'a', 'ы': 's', 'в': 'd', 'а': 'f', 'п': 'g', 'р': 'h', 'о': 'j', 'л': 'k', 'д': 'l', 'ж': ';', 'э': "'",
    'Ф': 'A', 'Ы': 'S', 'В': 'D', 'А': 'F', 'П': 'G', 'Р': 'H', 'О': 'J', 'Л': 'K', 'Д': 'L', 'Ж': ':', 'Э': '"',
    'я': 'z', 'ч': 'x', 'с': 'c', 'м': 'v', 'и': 'b', 'т': 'n', 'ь': 'm', 'б': ',', 'ю': '.',
    'Я': 'Z', 'Ч': 'X', 'С': 'C', 'М': 'V', 'И': 'B', 'Т': 'N', 'Ь': 'M', 'Б': '<', 'Ю': '>'
  };

  function convertKeyboardLayout(rawText, direction) {
    var text = String(rawText == null ? '' : rawText);
    if (!text) return '';
    var dir = direction === 'en-to-ru' || direction === 'ru-to-en' ? direction : 'auto';
    if (dir === 'auto') {
      var latCount = (text.match(/[A-Za-z]/g) || []).length;
      var cyrCount = (text.match(/[А-Яа-яЁё]/g) || []).length;
      dir = latCount >= cyrCount ? 'en-to-ru' : 'ru-to-en';
    }
    var map = dir === 'en-to-ru' ? EN_TO_RU_LAYOUT_MAP : RU_TO_EN_LAYOUT_MAP;
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      out += Object.prototype.hasOwnProperty.call(map, ch) ? map[ch] : ch;
    }
    return out;
  }

  function deriveThemePaletteFromPixels(rgbaData, options) {
    if (!rgbaData || typeof rgbaData.length !== 'number' || rgbaData.length < 4) {
      return null;
    }

    var opts = options && typeof options === 'object' ? options : {};
    var bgEnabled = opts.bgEnabled !== false;
    var rawDimPct = opts.bgDimPct == null ? 0 : clampNumber(opts.bgDimPct, 0, 92, 0);
    var dimAlpha = bgEnabled ? rawDimPct / 100 : 0;
    var keepImg = 1 - dimAlpha;
    var scrimR = 10 * dimAlpha;
    var scrimG = 12 * dimAlpha;
    var scrimB = 20 * dimAlpha;

    var BUCKET_COUNT = 24;
    var buckets = [];
    for (var b = 0; b < BUCKET_COUNT; b++) {
      buckets.push({ count: 0, bgWeight: 0, accWeight: 0, sumR: 0, sumG: 0, sumB: 0, satSum: 0 });
    }

    var sumR = 0;
    var sumG = 0;
    var sumB = 0;
    var sumEffLum = 0;
    var total = 0;
    var chromaticCount = 0;

    for (var i = 0; i + 3 < rgbaData.length; i += 4) {
      if (rgbaData[i + 3] < 120) continue;
      var r = rgbaData[i];
      var g = rgbaData[i + 1];
      var bVal = rgbaData[i + 2];
      var effR = r * keepImg + scrimR;
      var effG = g * keepImg + scrimG;
      var effB = bVal * keepImg + scrimB;

      sumR += r;
      sumG += g;
      sumB += bVal;
      var rawLum = (0.2126 * r + 0.7152 * g + 0.0722 * bVal) / 255;
      var effLum = (0.2126 * effR + 0.7152 * effG + 0.0722 * effB) / 255;
      sumEffLum += effLum;
      total++;

      var max = Math.max(r, g, bVal);
      var min = Math.min(r, g, bVal);
      var chroma = max - min;
      var sat = max === 0 ? 0 : chroma / max;

      // Ignore compression noise / grayscale pixels (chroma < 18 or low sat)
      if (chroma >= 18 && sat >= 0.14) {
        chromaticCount++;
        var pxHex = rgbToHex(r, g, bVal);
        var pxHsl = hexToHsl(pxHex);
        var bucketIdx = Math.floor(((pxHsl.h % 360) + 360) % 360 / 15) % BUCKET_COUNT;
        var bucket = buckets[bucketIdx];
        var bgW = (0.85 + Math.min(0.45, sat * 0.55)) * Math.max(0.28, 1 - Math.abs(rawLum - 0.36) * 0.8);
        var accW = (0.15 + sat * sat * 1.4) * (rawLum > 0.14 && rawLum < 0.9 ? 1.45 : 0.45);
        bucket.count += 1;
        bucket.bgWeight += bgW;
        bucket.accWeight += accW;
        bucket.sumR += r;
        bucket.sumG += g;
        bucket.sumB += bVal;
        bucket.satSum += sat;
      }
    }

    if (!total) return null;

    var avgHex = rgbToHex(sumR / total, sumG / total, sumB / total);
    var avgHsl = hexToHsl(avgHex);
    var avgLumPct = (sumEffLum / total) * 100;
    var isLightPhoto = avgLumPct > 68;
    var chromaticRatio = chromaticCount / total;
    var isMonochrome = chromaticRatio < 0.04 || chromaticCount < 6;

    var baseHue;
    var baseSat;
    var accentHex;
    var gradientConfig;

    if (isMonochrome) {
      // Genuine grayscale or subtle monochrome tint (no muddy brown/neon-green artifacts)
      var hasSubtleTint = avgHsl.s >= 9;
      baseHue = hasSubtleTint ? avgHsl.h : 215;
      baseSat = hasSubtleTint ? Math.min(10, avgHsl.s) : 5;
      accentHex = isLightPhoto
        ? hslToHex(baseHue, hasSubtleTint ? 28 : 22, 36)
        : hslToHex(baseHue, hasSubtleTint ? 28 : 24, 72);
      gradientConfig = {
        enabled: false,
        color: hslToHex(baseHue, baseSat + 6, isLightPhoto ? 88 : 20),
        angle: 135,
        intensity: 40
      };
    } else {
      var minClusterPixels = Math.max(3, Math.floor(chromaticCount * 0.04));
      var bestBgIdx = -1;
      var bestBgScore = -1;
      var bestAccIdx = -1;
      var bestAccScore = -1;

      for (var k = 0; k < BUCKET_COUNT; k++) {
        var prevB = buckets[(k - 1 + BUCKET_COUNT) % BUCKET_COUNT];
        var curB = buckets[k];
        var nextB = buckets[(k + 1) % BUCKET_COUNT];
        var areaWeight = 0.45 + 0.55 * (curB.count / Math.max(1, chromaticCount));
        var smoothedBg = (curB.bgWeight + (prevB.bgWeight + nextB.bgWeight) * 0.35) * areaWeight;
        if (curB.count > 0 && smoothedBg > bestBgScore) {
          bestBgScore = smoothedBg;
          bestBgIdx = k;
        }
        if (curB.count >= minClusterPixels) {
          var avgAcc = curB.accWeight / curB.count;
          var accArea = Math.sqrt(curB.count / Math.max(1, chromaticCount));
          var accScore = avgAcc * (0.35 + 0.65 * accArea);
          if (accScore > bestAccScore) {
            bestAccScore = accScore;
            bestAccIdx = k;
          }
        }
      }

      if (bestAccIdx === -1) {
        bestAccIdx = bestBgIdx;
      }

      var bgBucket = buckets[bestBgIdx];
      var bgClusterHex = rgbToHex(bgBucket.sumR / bgBucket.count, bgBucket.sumG / bgBucket.count, bgBucket.sumB / bgBucket.count);
      var bgClusterHsl = hexToHsl(bgClusterHex);
      var avgBucketSatPct = (bgBucket.satSum / bgBucket.count) * 100;
      var dominanceScale = Math.min(1, chromaticRatio * 2.2);

      baseHue = bgClusterHsl.h;
      baseSat = clampNumber(Math.round(avgBucketSatPct * 0.36 * dominanceScale), 8, 32, 18);

      var accBucket = buckets[bestAccIdx];
      var accClusterHex = rgbToHex(accBucket.sumR / accBucket.count, accBucket.sumG / accBucket.count, accBucket.sumB / accBucket.count);
      var accClusterHsl = hexToHsl(accClusterHex);
      var accSat = clampNumber(accClusterHsl.s, 46, 80, 64);
      var accLight = isLightPhoto ? 40 : 64;
      accentHex = hslToHex(accClusterHsl.h, accSat, accLight);

      gradientConfig = {
        enabled: true,
        color: hslToHex((accClusterHsl.h + 18) % 360, clampNumber(Math.round(accSat * 0.55), 20, 48, 32), isLightPhoto ? 86 : 20),
        angle: 135,
        intensity: 46
      };
    }

    var bgLight = isLightPhoto ? 94 : clampNumber(Math.round(8 + (avgLumPct / 68) * 5), 8, 13, 10);
    var surfaceLight = isLightPhoto ? 100 : bgLight + 5;
    var bgHex = isLightPhoto
      ? hslToHex(baseHue, Math.min(16, baseSat), bgLight)
      : hslToHex(baseHue, baseSat, isMonochrome ? 9 : bgLight);
    var surfaceHex = isLightPhoto
      ? '#ffffff'
      : hslToHex(baseHue, Math.max(isMonochrome ? 4 : 8, baseSat - 5), isMonochrome ? 14 : surfaceLight);
    var textHex = isLightPhoto
      ? '#161b26'
      : hslToHex(baseHue, isMonochrome ? 6 : 12, 93);

    if (getContrastRatio(accentHex, surfaceHex) < 4.0) {
      var ah = hexToHsl(accentHex);
      for (var step = 0; step < 8; step++) {
        var candidateL = isLightPhoto ? Math.max(24, ah.l - step * 4) : Math.min(82, ah.l + step * 4);
        var candidate = hslToHex(ah.h, ah.s, candidateL);
        if (getContrastRatio(candidate, surfaceHex) >= 4.0) {
          accentHex = candidate;
          break;
        }
      }
    }

    if (getContrastRatio(textHex, surfaceHex) < 7.0) {
      textHex = isLightPhoto ? '#0f172a' : '#f1f5f9';
    }

    var mutedHex = mixHexColors(textHex, bgHex, 0.42);
    if (getContrastRatio(mutedHex, surfaceHex) < 3.4) {
      mutedHex = mixHexColors(textHex, bgHex, 0.3);
    }

    return {
      isMonochrome: isMonochrome,
      isLightPhoto: isLightPhoto,
      theme: {
        bg: bgHex,
        surface: surfaceHex,
        text: textHex,
        accent: accentHex,
        header: mixHexColors(bgHex, '#000000', isLightPhoto ? 0.03 : 0.22),
        control: mixHexColors(surfaceHex, textHex, 0.11),
        border: mixHexColors(surfaceHex, textHex, 0.2),
        muted: mutedHex
      },
      gradient: gradientConfig
    };
  }

  function buildKeywordHighlightRegex(keywords) {
    if (!Array.isArray(keywords) || !keywords.length) {
      return null;
    }
    var cleaned = [];
    var seen = new Set();
    for (var i = 0; i < keywords.length; i++) {
      var kw = String(keywords[i] || '').trim();
      if (kw.length < 2) continue;
      var lower = kw.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      cleaned.push(kw);
    }
    if (!cleaned.length) {
      return null;
    }
    cleaned.sort(function (a, b) { return b.length - a.length; });
    var escaped = cleaned.map(function (w) {
      return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    });
    try {
      return new RegExp('(' + escaped.join('|') + ')', 'gi');
    } catch (_err) {
      return null;
    }
  }

  function getLocalTimezoneLabel(dateInput) {
    var d = dateInput instanceof Date ? dateInput : (dateInput ? new Date(dateInput) : new Date());
    if (!d || !Number.isFinite(d.getTime())) {
      d = new Date();
    }
    var offsetMinutes = -d.getTimezoneOffset();
    if (!Number.isFinite(offsetMinutes) || offsetMinutes === 0) {
      return 'UTC+0';
    }
    var sign = offsetMinutes > 0 ? '+' : '-';
    var abs = Math.abs(offsetMinutes);
    var hh = Math.floor(abs / 60);
    var mm = abs % 60;
    return 'UTC' + sign + hh + (mm ? (':' + (mm < 10 ? ('0' + mm) : mm)) : '');
  }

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
  var HOT_THREAD_REPLIES_24H_THRESHOLD = 15;
  var HOT_THREAD_TOTAL_REPLIES_THRESHOLD = 50;
  var HOT_THREAD_ACTIVITY_WINDOW_HOURS = 24;

  function formatExactDateTime(rawDate, options) {
    if (rawDate == null || rawDate === '') {
      return '';
    }
    var d = rawDate instanceof Date ? rawDate : new Date(rawDate);
    if (!d || !Number.isFinite(d.getTime())) {
      return '';
    }
    var pad = function (n) { return n < 10 ? ('0' + n) : String(n); };
    var base = (
      pad(d.getDate()) + '.' +
      pad(d.getMonth() + 1) + '.' +
      d.getFullYear() + ' ' +
      pad(d.getHours()) + ':' +
      pad(d.getMinutes())
    );
    if (options && options.includeTz) {
      return base + ' (' + getLocalTimezoneLabel(d) + ')';
    }
    return base;
  }

  function formatThreadAge(rawDate, nowMsInput) {
    if (rawDate == null || rawDate === '') {
      return null;
    }
    var d = rawDate instanceof Date ? rawDate : new Date(rawDate);
    if (!d || !Number.isFinite(d.getTime())) {
      return null;
    }
    var nowMs = Number.isFinite(Number(nowMsInput)) ? Number(nowMsInput) : Date.now();
    var diffMs = Math.max(0, nowMs - d.getTime());
    var totalMinutes = Math.floor(diffMs / 60000);
    var totalHours = Math.floor(diffMs / 3600000);
    var totalDays = Math.floor(diffMs / 86400000);
    var label = '';
    if (totalMinutes < 1) {
      label = '< 1 мин';
    } else if (totalMinutes < 60) {
      label = totalMinutes + ' мин';
    } else if (totalHours < 24) {
      label = totalHours + ' ч';
    } else if (totalDays < 30) {
      label = totalDays + ' дн.';
    } else if (totalDays < 365) {
      label = Math.floor(totalDays / 30) + ' мес.';
    } else {
      var years = Math.floor(totalDays / 365);
      var remMonths = Math.floor((totalDays % 365) / 30);
      label = remMonths > 0 && years < 3 ? (years + ' г. ' + remMonths + ' мес.') : (years + ' г.');
    }
    return {
      label: label,
      fullDate: formatExactDateTime(d),
      tz: getLocalTimezoneLabel(d),
      ageHours: diffMs / 3600000,
      ageDays: totalDays
    };
  }

  function computeActivitySummary(settingsObj, threadsObj, presetsArr) {
    var s = normalizeSettings(settingsObj);
    var td = threadsObj && typeof threadsObj === 'object' ? threadsObj : {};
    var stats = td.stats && typeof td.stats === 'object' ? td.stats : {};
    var readKeys = Array.isArray(td.readKeys) ? td.readKeys : [];
    var history = Array.isArray(td.history) ? td.history : [];
    var bookmarks = Array.isArray(td.bookmarks) ? td.bookmarks : [];
    var postBookmarks = Array.isArray(td.postBookmarks) ? td.postBookmarks : [];
    var notesCount = s.ui.userNotes ? Object.keys(s.ui.userNotes).length : 0;
    var totalOpens = Math.max(
      readKeys.length,
      history.length,
      clampNumber(stats.totalOpens, 0, 1000000, 0)
    );
    return {
      totalOpens: totalOpens,
      uniqueRead: readKeys.length,
      historyCount: history.length,
      postBookmarksCount: postBookmarks.length,
      threadBookmarksCount: bookmarks.length,
      notesCount: notesCount,
      vipCount: s.ui.vipUsers.length,
      stopWordsCount: s.ui.feedStopWords.length,
      keywordsCount: s.ui.highlightKeywords.length,
      catalogFontsCount: s.ui.installedCatalogFonts.length,
      presetsCount: Array.isArray(presetsArr) ? presetsArr.length : 0
    };
  }

  function evaluateHotDiscussion(params) {
    var opts = params && typeof params === 'object' ? params : {};
    var replyCount = clampNumber(opts.replyCount, 0, 999999, 0);
    var hasHotBadge = Boolean(opts.hasHotBadge);
    var nowMs = Number.isFinite(Number(opts.nowMs)) ? Number(opts.nowMs) : Date.now();
    var ageHours = null;
    var iso = opts.lastPostedIso || opts.createdIso || '';
    if (iso) {
      var ts = new Date(iso).getTime();
      if (Number.isFinite(ts) && ts > 0) {
        ageHours = Math.max(0, (nowMs - ts) / 3600000);
      }
    }
    var createdAgeHours = null;
    if (opts.createdIso) {
      var createdTs = new Date(opts.createdIso).getTime();
      if (Number.isFinite(createdTs) && createdTs > 0) {
        createdAgeHours = Math.max(0, (nowMs - createdTs) / 3600000);
      }
    }
    var recentReplies24h = null;
    if (opts.recentReplies24h !== undefined && opts.recentReplies24h !== null && opts.recentReplies24h !== '') {
      recentReplies24h = clampNumber(opts.recentReplies24h, 0, 999999, 0);
    } else if (createdAgeHours !== null && createdAgeHours <= HOT_THREAD_ACTIVITY_WINDOW_HOURS) {
      recentReplies24h = replyCount;
    }

    var isFreshToday = ageHours !== null && ageHours <= HOT_THREAD_ACTIVITY_WINDOW_HOURS;
    var isHot = false;
    var reason = '';
    if (hasHotBadge) {
      isHot = true;
      reason = 'Метка горячей темы';
    } else if (
      recentReplies24h !== null &&
      recentReplies24h >= HOT_THREAD_REPLIES_24H_THRESHOLD &&
      (ageHours === null || isFreshToday)
    ) {
      isHot = true;
      reason = 'Горячая тема (' + recentReplies24h + ' отв. за 24 ч)';
    } else if (replyCount >= HOT_THREAD_TOTAL_REPLIES_THRESHOLD && isFreshToday) {
      isHot = true;
      reason = 'Активное обсуждение (' + replyCount + ' ответов, есть активность сегодня)';
    }

    return {
      isHot: isHot,
      replyCount: replyCount,
      recentReplies24h: recentReplies24h,
      ageHours: ageHours,
      reason: reason
    };
  }

  var api = {
    EXTENSION_VERSION: EXTENSION_VERSION,
    DEFAULT_CUSTOM_THEME: DEFAULT_CUSTOM_THEME,
    DEFAULT_GRADIENT: DEFAULT_GRADIENT,
    DEFAULT_UI_CONFIG: DEFAULT_UI_CONFIG,
    PANEL_LAYOUT_IDS: PANEL_LAYOUT_IDS,
    DEFAULT_PANEL_LAYOUT: DEFAULT_PANEL_LAYOUT,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    FONT_FAMILY_STACKS: FONT_FAMILY_STACKS,
    FONT_OPTIONS: FONT_OPTIONS,
    FREE_FONT_CATALOG: FREE_FONT_CATALOG,
    EXTENSION_THEMES: EXTENSION_THEMES,
    AMBIENT_EFFECTS: AMBIENT_EFFECTS,
    NEW_YEAR_FORUM_THEME: NEW_YEAR_FORUM_THEME,
    NEW_YEAR_GRADIENT: NEW_YEAR_GRADIENT,
    NEW_FEATURE_BADGES: NEW_FEATURE_BADGES,
    clampNumber: clampNumber,
    normalizeHexColor: normalizeHexColor,
    normalizeUserList: normalizeUserList,
    parseUserListInput: parseUserListInput,
    normalizeUserNotesMap: normalizeUserNotesMap,
    normalizeThreadRecords: normalizeThreadRecords,
    buildPostPermalink: buildPostPermalink,
    normalizePostBookmarks: normalizePostBookmarks,
    extractThreadKeyFromPath: extractThreadKeyFromPath,
    normalizeReadKeys: normalizeReadKeys,
    normalizeSeenFeatures: normalizeSeenFeatures,
    filterBookmarkFeed: filterBookmarkFeed,
    filterUserNotes: filterUserNotes,
    countComposerStats: countComposerStats,
    renderComposerMarkupPreview: renderComposerMarkupPreview,
    applyComposerTypography: applyComposerTypography,
    cleanupComposerWhitespace: cleanupComposerWhitespace,
    cycleComposerTextCase: cycleComposerTextCase,
    parseColorInputToHex: parseColorInputToHex,
    formatHexAsRgbString: formatHexAsRgbString,
    normalizeComposerGradientStops: normalizeComposerGradientStops,
    buildComposerGradientBbcode: buildComposerGradientBbcode,
    applyAutoGradientToComposerText: applyAutoGradientToComposerText,
    buildComposerSolidColorBbcode: buildComposerSolidColorBbcode,
    applyAutoSolidColorToComposerText: applyAutoSolidColorToComposerText,
    stripComposerFormatting: stripComposerFormatting,
    formatComposerListLines: formatComposerListLines,
    sanitizeGalleryImageUrl: sanitizeGalleryImageUrl,
    isLikelyEmojiOrIconImage: isLikelyEmojiOrIconImage,
    isDirectImageUrl: isDirectImageUrl,
    isDirectVideoUrl: isDirectVideoUrl,
    extractYouTubeEmbedId: extractYouTubeEmbedId,
    inspectMediaUrlKind: inspectMediaUrlKind,
    computeMediaFitMetrics: computeMediaFitMetrics,
    computeZoomAtFocalPoint: computeZoomAtFocalPoint,
    computeDoubleClickMediaZoom: computeDoubleClickMediaZoom,
    deriveThemePaletteFromPixels: deriveThemePaletteFromPixels,
    buildKeywordHighlightRegex: buildKeywordHighlightRegex,
    getLocalTimezoneLabel: getLocalTimezoneLabel,
    formatExactDateTime: formatExactDateTime,
    formatThreadAge: formatThreadAge,
    HOT_THREAD_REPLIES_24H_THRESHOLD: HOT_THREAD_REPLIES_24H_THRESHOLD,
    HOT_THREAD_TOTAL_REPLIES_THRESHOLD: HOT_THREAD_TOTAL_REPLIES_THRESHOLD,
    HOT_THREAD_ACTIVITY_WINDOW_HOURS: HOT_THREAD_ACTIVITY_WINDOW_HOURS,
    computeActivitySummary: computeActivitySummary,
    evaluateHotDiscussion: evaluateHotDiscussion,
    convertKeyboardLayout: convertKeyboardLayout,
    normalizeBackgroundUrl: normalizeBackgroundUrl,
    normalizeCatalogFontList: normalizeCatalogFontList,
    normalizePanelLayout: normalizePanelLayout,
    getCatalogFontById: getCatalogFontById,
    getCatalogFontUrl: getCatalogFontUrl,
    getFontFamilyStack: getFontFamilyStack,
    getNewYearCountdown: getNewYearCountdown,
    normalizeCustomTheme: normalizeCustomTheme,
    normalizeGradient: normalizeGradient,
    normalizeUiConfig: normalizeUiConfig,
    normalizeAmbientEffectsList: normalizeAmbientEffectsList,
    normalizeSettings: normalizeSettings,
    normalizePresetsArray: normalizePresetsArray,
    mixHexColors: mixHexColors,
    hexToRgbTuple: hexToRgbTuple,
    relativeLuminance: relativeLuminance,
    getContrastRatio: getContrastRatio,
    getThemeContrastSummary: getThemeContrastSummary,
    hexToHsl: hexToHsl,
    hslToHex: hslToHex,
    resolveForumTheme: resolveForumTheme,
    exportThemeBundle: exportThemeBundle,
    parseImportedThemeBundle: parseImportedThemeBundle,
    encodeShareCode: encodeShareCode,
    decodeShareCode: decodeShareCode,
    DEFAULT_PROFILE_THEME: DEFAULT_PROFILE_THEME,
    PROFILE_PRESETS: PROFILE_PRESETS,
    MAX_PROFILE_BIO_CHARS: MAX_PROFILE_BIO_CHARS,
    sanitizeProfileUrl: sanitizeProfileUrl,
    normalizeProfileLinks: normalizeProfileLinks,
    normalizeProfileCustomization: normalizeProfileCustomization,
    hasActiveProfileCustomization: hasActiveProfileCustomization,
    encodeProfileCode: encodeProfileCode,
    buildProfileShareLink: buildProfileShareLink,
    decodeProfileCode: decodeProfileCode,
    parseShortProfileToken: parseShortProfileToken,
    buildShortProfileCode: buildShortProfileCode,
    buildShortProfileLink: buildShortProfileLink,
    extractProfileCodeFromBio: extractProfileCodeFromBio,
    USER_PROFILE_CACHE_TTL_MS: USER_PROFILE_CACHE_TTL_MS,
    USER_PROFILE_CACHE_MAX_ENTRIES: USER_PROFILE_CACHE_MAX_ENTRIES,
    normalizeProfileCacheUsername: normalizeProfileCacheUsername,
    extractPostAvatarProfileSummary: extractPostAvatarProfileSummary,
    buildUserProfileCacheEntry: buildUserProfileCacheEntry,
    shouldSkipUserProfileFetch: shouldSkipUserProfileFetch,
    pruneUserProfileCacheMap: pruneUserProfileCacheMap,
    extractBioLinksFromHtml: extractBioLinksFromHtml,
    extractFlarumUserBioRecord: extractFlarumUserBioRecord,
    inspectExternalLink: inspectExternalLink,
    estimateReadingStats: estimateReadingStats,
    exportFullBackup: exportFullBackup,
    parseFullBackup: parseFullBackup
  };

  global.EXBO_QR_CORE = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
