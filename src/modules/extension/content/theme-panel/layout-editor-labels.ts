// @ts-nocheck
// Ссылки на элементы и подписи пунктов конструктора раскладки (`LE_LABELS`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Extension Button & Feature Layout Customizer Modal
var leBodyEl = layoutEditorModal.querySelector('[data-le-body]');
var leNoteEl = layoutEditorModal.querySelector('[data-le-note]');
var leCloseBtn = layoutEditorModal.querySelector('[data-le-close]');
var leResetBtn = layoutEditorModal.querySelector('[data-le-reset]');
var leActiveSection = 'buttons';
var leNoteTimer = null;

var LE_LABELS = {
  primaryTabs: {
    colors: 'Оформление → Цвета и фон',
    presets: 'Оформление → Темы',
    look: 'Оформление → Шрифт и размеры, эффекты',
    features: 'Вкладка «Удобства форума»',
    settings: 'Вкладка «Настройки»'
  },
  quickTabs: {
    bookmarks: 'Раздел «★ Закладки»',
    history: 'Раздел «↺ История»',
    notes: 'Раздел «✎ Заметки»',
    stats: 'Раздел «📊 Статистика»'
  },
  fastButtons: {
    forumTheme: 'Быстрая кнопка «Своя тема»',
    bgToggle: 'Быстрая кнопка «Фон-фото»',
    hidePinnedEnabled: 'Быстрая кнопка «Без закреп.»',
    exactPostTimeEnabled: 'Быстрая кнопка «Точн. время»',
    highlightKeywordsEnabled: 'Быстрая кнопка «Ключ. слова»',
    extractBg: 'Быстрая кнопка «Цвета фона»',
    openFeed: 'Быстрая кнопка «Лента ↗»'
  },
  heroButtons: {
    bookmark: 'В теме: В закладки',
    jumpMy: 'В теме: Мои и ответы',
    opOnly: 'В теме: Только OP',
    gallery: 'В теме: Галерея',
    age: 'В теме: Возраст темы',
    exactTime: 'В теме: Точн. время'
  },
  postButtons: {
    postShot: 'В посте: Скриншот',
    postBookmark: 'В посте: Закладка (☆)'
  },
  panelExtraButtons: {
    randomTheme: 'Кнопка «🎲 Случайная тема» внизу панели'
  },
  featureSections: {
    postsSection: 'Лента, чтение, редактор и медиа',
    authorsSection: 'Секция «Авторы и фильтры»',
    panelSection: 'Секция «Панель Forum+»',
    syncSection: 'Секция «Синхронизация и резервная копия»'
  },
  postFeatures: {
    forumShortcutsEnabled: 'Кнопки ленты и закладки тем',
    collapseLongPosts: 'Сворачивать длинные посты (+ порог высоты)',
    collapseOverquotesEnabled: 'Сворачивать длинные цитаты (оверквоты)',
    autoOpenSpoilers: 'Автораскрытие спойлеров',
    composerPreviewEnabled: 'Боковая студия редактора и предпросмотр',
    postBookmarksEnabled: 'Закладки на любые сообщения',
    jumpToMyPostsEnabled: 'Кнопка «Мои посты и ответы мне»',
    opOnlyFilterEnabled: 'Фильтр «Только автор темы (OP)»',
    dimReadThreadsEnabled: 'Приглушать прочитанные темы',
    compactFeedEnabled: 'Компактный вид ленты тем',
    sidebarCollapseEnabled: 'Сворачиваемое меню разделов форума',
    hidePinnedEnabled: 'Скрыть закреплённые темы в ленте',
    exactPostTimeEnabled: 'Единый точный формат времени постов',
    localTimeAndAgeEnabled: 'Локальный пояс и возраст темы',
    threadSnoozeEnabled: 'Временное скрытие тем',
    hotThreadIndicatorEnabled: 'Огонёк «Горячей темы»',
    postScreenshotEnabled: 'Скриншот поста карточкой (PNG)',
    composerLayoutFixEnabled: 'Исправление раскладки в редакторе (En⇄Ru)',
    composerTwoRowsEnabled: 'Кнопки редактора в два ряда',
    composerTemplatesEnabled: 'Шаблоны сообщений в редакторе',
    sevenTvEnabled: 'Смайлы 7TV',
    threadGalleryEnabled: 'Галерея картинок темы',
    mediaLightboxEnabled: 'Просмотр медиа на весь экран с зумом',
    inlineBadgesEnabled: 'Значки за ником',
    safeLinksEnabled: 'Проверка замаскированных ссылок'
  },
  authorFeatures: {
    highlightOp: 'Выделять автора темы (OP)',
    highlightKeywords: 'Подсветка ключевых слов (+ список слов)',
    vipUsers: 'Важные авторы (VIP)',
    feedStopWords: 'Стоп-слова в ленте тем',
    openNotesBtn: 'Кнопка «Открыть заметки об авторах»'
  }
};
