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

