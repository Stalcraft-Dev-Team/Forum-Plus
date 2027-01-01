# Forum+ Extension Modules Registry (`src/modules/extension/`)
> Файлы core, content и page-bridge — не ES-модули, а подряд идущие куски одной области видимости; порядок задаёт `bundles.json`. Новый файл нужно внести в `bundles.json`, иначе сборка остановится.

## Background & Pages (`src/`)
- `src/background.js` — фоновый скрипт MV3. Выполняет онбординг и обновление, согласует выбор модулей между вкладками, управляет правилом DNR `9001`, публикует и разрешает коды `FPP2`, открывает `help.html` и `permissions.html`, проверяет доступ к SoundCloud и получает данные треков и альбомов.
- `src/pages/profile-reader.html` / `profile-reader.js` — резервное чтение одного публичного кода FPP2 при недоступности фонового процесса.
- `src/pages/help.html` / `help.js` / `permissions.html` / `permissions.js` / `whats-new.html` — справка Forum+, окно запроса необязательного доступа к картинкам с других сайтов или к пяти HTTPS-хостам SoundCloud, страница обновлений.
- `src/setting-examples/` — скриншоты, стоп-кадры и GIF для примеров в панели настроек. Сняты с интерфейса Flarum с нейтральными названиями, именами и текстом. Webpack копирует их в Chrome и Firefox.
- `content/theme-panel/setting-examples.ts` — раскрытие примеров у настроек и воспроизведение GIF по кнопке.
- `globals.d.ts` — только для IDE: объявления имён, которые создаёт сборщик (`mountThemeEditor`, `global`).

## Core (`core/`)
> Собирается в `src/core.js`, обёртка `(function (global) {…})`.
- `core/defaults-and-font-stacks.ts` — Версия, тема и градиент по умолчанию, стеки шрифтов (`EXTENSION_VERSION`, `DEFAULT_CUSTOM_THEME`).
- `core/free-font-catalog.ts` — Каталог бесплатных шрифтов (`FREE_FONT_CATALOG`).
- `core/themes-and-ambient-effects.ts` — Темы расширения, новогодняя тема, эффекты окружения (`EXTENSION_THEMES`, `AMBIENT_EFFECTS`).
- `core/panel-layout-defaults.ts` — Идентификаторы и раскладка панели по умолчанию (`PANEL_LAYOUT_IDS`, `cloneDefaultPanelLayout`).
- `core/default-settings.ts` — Настройки интерфейса, бейджи новинок и `DEFAULT_SETTINGS`.
- `core/value-sanitizers.ts` — Проверка чисел, цветов, списков, заметок и записей тем (`clampNumber`, `normalizeUserList`).
- `core/list-and-layout-normalizers.ts` — Закладки, ключи прочитанного, шрифты каталога, раскладка панели, отсчёт до Нового года.
- `core/settings-normalization.ts` — Нормализация темы, градиента, интерфейса и всех настроек (`normalizeSettings`).
- `core/color-math-and-forum-theme.ts` — Цвета, контраст WCAG, HSL и палитра форума (`getContrastRatio`, `resolveForumTheme`).
- `core/theme-bundle-and-backup.ts` — Экспорт и импорт тем, проверка и восстановление копий форматов 2–4 (`exportThemeBundle`, `exportFullBackup`, `parseFullBackup`).
- `core/share-codes.ts` — Короткие коды тем `FP1:` (`encodeShareCode`, `decodeShareCode`).
- `core/profile-presets-and-customization.ts` — Шаблоны профиля и нормализация оформления (`PROFILE_PRESETS`, `normalizeProfileCustomization`).
- `core/profile-code-encoding.ts` — Кодирование и разбор кода профиля `FPP1:` (`encodeProfileCode`, `decodeProfileCode`).
- `core/profile-short-links.ts` — Безопасные ссылки профиля, короткие токены `FPP2:` и проверка ссылок (`inspectExternalLink`).
- `core/user-profile-cache.ts` — Кэш профилей, разбор биографии Flarum (`buildUserProfileCacheEntry`).
- `core/profile-code-extraction.ts` — Поиск кода `FPP1`/`FPP2` в тексте и HTML биографии (`extractProfileCodeFromBio`).
- `core/reading-stats-and-filters.ts` — Время чтения, фильтры закладок и заметок.
- `core/composer-markup-preview.ts` — Предпросмотр разметки поста и счётчики композитора (`renderComposerMarkupPreview`).
- `core/composer-text-transforms.ts` — Типограф, очистка пробелов, смена регистра.
- `core/composer-templates.ts` — Шаблоны сообщений редактора: нормализация, добавление, изменение и удаление (`normalizeComposerTemplates`, `upsertComposerTemplate`).
- `core/composer-gradient-text.ts` — Цвет и градиент по тексту: разбор, шаги, BBCode (`buildComposerGradientBbcode`).
- `core/composer-solid-color-and-formatting.ts` — Постоянный цвет, защита упоминаний, снятие форматирования, списки.
- `core/keyboard-layout-conversion.ts` — Смена раскладки En ⇄ Ru (`convertKeyboardLayout`).
- `core/theme-palette-from-pixels.ts` — Палитра темы по пикселям фона (`deriveThemePaletteFromPixels`).
- `core/keyword-highlight-and-timezone.ts` — Подсветка ключевых слов и часовой пояс.
- `core/media-url-detection-and-zoom.ts` — Тип ссылки на медиа и расчёт масштаба просмотрщика (`inspectMediaUrlKind`, `computeZoomAtFocalPoint`).
- `core/png-layout-math.ts` — Математика раскладки PNG-карточки: ряды галереи без пустых полей и баланс колонок (`planJustifiedRows`, `partitionIntoColumns`).
- `core/hot-discussion-and-dates.ts` — Форматирование дат, активность и горячие темы (`evaluateHotDiscussion`).
- `core/core-api-export.ts` — Экспорт API в `EXBO_QR_CORE` и `module.exports` для тестов.

## Content (`content/`)
- `content/seven-tv-intro.ts` и `styles/seven-tv-intro.css` — ожидание готовности форума для обзора (`whenForumAppReady`), карточки новых функций после обновления и повторный просмотр в настройках. Для 7TV используются `assets/whats-new-7tv.gif` и `src/setting-examples/seven-tv-picker.png`.
- `content/seven-tv.ts`, `content/seven-tv-renderer.ts`, `content/seven-tv-picker.ts` и `styles/seven-tv.css` — поиск, вставка, отображение и увеличение смайлов 7TV.
> Собирается в `src/content.js`: IIFE плагинов и общая область видимости content-скрипта.
- `content/core-api-and-storage-keys.ts` — Ссылка на `EXBO_QR_CORE` и ключи `chrome.storage` (`SETTINGS_KEY`, `PRESET_KEY`, `GRADIENT_KEY`, …).
- `content/shared-state-and-hooks.ts` — Общее изменяемое состояние content-скрипта, хуки между файлами (`sync*Hook`) и `isForumPlusActive`.
- `content/storage-self-write-tracking.ts` — Подпись данных и метки собственных записей в `chrome.storage` (`markSelfStorageWrite`, `isSelfStorageWrite`).
- `content/theme-style-props.ts` — Список CSS-свойств темы, которые Forum+ ставит на `<html>` (`THEME_STYLE_PROPS`).
- `content/storage-access.ts` — Доступ к `chrome.storage`, проверка квоты синхронизации, объединение правок вкладок и проверка конфликтов шаблонов тем (`safeStorageGet`, `safeStorageSet`, `mergeQueuedSettings`, `mergeQueuedPresets`).
- `content/post-hover-highlight.ts` — Подсветка поста под курсором (`updateHoveredPostHighlight`).
- `content/sandbox-detection.ts` — Определение локальной песочницы и её canvas (`detectSandboxEnv`).
- `content/background-layer-and-fonts.ts` — Слой фоновой картинки и подгрузка шрифтов каталога (`syncBackgroundLayer`, `syncInstalledCatalogFonts`).
- `content/forum-search-and-live-thread.ts` — Фильтры и подсказки ников в штатном поиске, навигация по результатам и таймер обновления открытой темы.
- `content/local-fonts.ts` — Загрузка, хранение и удаление файлов пользовательских шрифтов, подключение через `FontFace`.
- `content/new-year-snow-and-garland.ts` — Новогодний режим: снегопад, гирлянда, морозное свечение (`syncNewYearEffects`).
- `content/ambient-layers.ts` — Слои эффектов окружения: Liquid Glass, Aurora и canvas частиц (`ensureAmbientCanvas`).
- `content/liquid-glass-refraction.ts` — SVG-преломление фона на видимых стеклянных поверхностях (`syncLiquidRefraction`).
- `content/liquid-glass-navigation.ts` — Общие подложки групп кнопок шапки и движущийся блик боковой навигации.
- `content/ambient-rain.ts` — Эффект дождя: капли, мокрые следы и взаимодействие с Liquid Glass (`createRainPool`).
- `content/ambient-effect-pools.ts` — Пулы частиц: снег, сакура, светлячки, искры, звёзды, листья, пузырьки (`createAmbientEffectPool`).
- `content/ambient-effect-renderer.ts` — Отрисовка пулов частиц, лепестки в 3D, метеоры (`renderAmbientEffectPool`).
- `content/water-droplets.ts` — Отрисовка капель воды со спрайтами в кэше (`drawCachedWaterDroplet`).
- `content/ambient-animation-loop.ts` — Цикл анимации до двух эффектов одновременно и синхронизация с настройками (`startAmbientAnimation`).
- `content/theme-root-sync.ts` — Классы и CSS-переменные темы на `<html>`, очистка декоративных волн футера (`syncForumThemeRoot`).
- `content/flarum-session-and-payload.ts` — Чтение начальных данных Flarum и имени текущего пользователя (`getCurrentSessionUsername`).
- `content/thread-tracking-and-timestamps.ts` — Текущая тема, история посещений и точные даты постов (`recordCurrentThreadVisit`, `applyExactTimestamps`).
- `content/feed-highlights-and-toolbar.ts` — Подсветка ключевых слов, огонёк горячей темы, данные ленты и тулбар ленты (`syncFeedToolbar`).
- `content/forum-sidebar-collapse.ts` — Сворачиваемое меню разделов форума в ленте тем (`syncForumSidebarCollapse`).
- `content/pinned-discussion-carousel.ts` — Карточки закреплённых тем над лентой, ссылки и управление прокруткой.
- `content/thread-snooze.ts` — Временное скрытие тем на 7 и 30 дней (`initThreadSnoozes`).
- `content/discussion-feed-filter.ts` — Фильтры ленты: стоп-слова, прочитанное, горячие темы; определение автора темы (`applyDiscussionFeedFilter`).
- `content/thread-posts-and-hero-bar.ts` — Мои посты и ответы, картинки галереи темы, метрики и панель действий над темой (`syncDiscussionHeroBar`).
- `content/canvas-drawing-utils.ts` — Общие утилиты рисования на canvas (`drawCanvasRoundRect`, `wrapCanvasTextLines`).
- `content/png-node-text-and-media.ts` — PNG-карточка: текст, упоминания и изображения поста (`collectPngNodeText`).
- `content/png-post-blocks.ts` — PNG-карточка: видео, аудио, iframe, цитаты и блоки поста (`extractPostBlocksForPng`).
- `content/png-image-loading.ts` — PNG-карточка: загрузка картинок через CORS и фоновый прокси, запрос доступа к другим сайтам (`loadPngImagesForBlocks`).
- `content/png-styled-text-runs.ts` — PNG-карточка: цветные и стилизованные фрагменты текста (`collectPngStyledRuns`).
- `content/canvas-rich-text.ts` — Перенос строк и отрисовка цветного, жирного и курсивного текста на canvas (`drawCanvasRichLines`).
- `content/lightbox-media-collection.ts` — Сбор картинок, видео и YouTube для просмотрщика (`collectThreadLightboxMedia`).
- `content/png-card-layout.ts` — PNG-карточка: колонки, адаптивная раскладка 9:16 → 16:9 и сетка медиа (`planAdaptivePostCardLayout`).
- `content/canvas-images-and-badges.ts` — Размеры картинок на canvas, разбор цветов и SVG-бейджи (`computeCanvasImageMetrics`).
- `content/png-header-meta-extraction.ts` — PNG-карточка: данные шапки поста (`extractPostHeaderMetaForPng`).
- `content/post-card-canvas-renderer.ts` — Отрисовка PNG-карточки поста (`renderPostCardCanvas`).
- `content/png-export-actions.ts` — Сохранение и копирование PNG-карточки (`capturePostAsPng`).
- `content/post-enhancements.ts` — Обновление постов: бейджи, заметки, сворачивание длинных постов и цитат (`applyPostEnhancements`).
- `content/forum-plus-logo.ts` — SVG-логотип Forum+ (`buildFPlusLogoSvg`).
- `content/content-init.ts` — Запуск: чтение настроек из `chrome.storage`, монтирование панели, слушатель `onChanged`.

## Панель темы (тело `mountThemeEditor`) (`content/theme-panel/`)
> Идёт внутри `function mountThemeEditor() { … }` в порядке из `bundles.json`.
- `content/theme-panel/panel-styles.ts` — Встроенные стили панели: переменные, темы, раскладка, модалки.
- `content/theme-panel/launcher-and-panel-markup.ts` — Кнопка запуска и HTML панели с вкладками.
- `content/theme-panel/popups-and-modals-markup.ts` — DOM окон и поповеров: шрифты, закладки, заметки, галерея, раскладка, редактор профиля.
- `content/theme-panel/panel-state-and-helpers.ts` — Состояние панели, встроенные темы и помощники (`getTheme`, `setStatus`, `saveStorage`).
- `content/theme-panel/panel-theme-and-layout.ts` — Применение темы и раскладки панели, синхронизация элементов управления (`syncUiControls`).
- `content/theme-panel/color-and-preset-controls.ts` — Цвета, градиент, пользовательские и встроенные темы (`updateColor`, `applyPreset`).
- `content/theme-panel/panel-open-close-and-sliders.ts` — Открытие и закрытие панели, вкладки, перетаскивание ползунков (`switchTab`, `openPanel`).
- `content/theme-panel/color-picker-popover.ts` — Поповер выбора цвета и события панели (`openColorPopover`).
- `content/theme-panel/background-palette-extraction.ts` — Подбор палитры из фоновой картинки или GIF (`extractPaletteFromImageUrl`).
- `content/theme-panel/background-image-controls.ts` — Фон: ссылка, файл, вставка из буфера (`applyImageBlobAsBackground`).
- `content/theme-panel/font-picker.ts` — Список шрифтов и окно предпросмотра при наведении (`openFontPopover`).
- `content/theme-panel/font-catalog-modal.ts` — Окно каталога бесплатных шрифтов: фильтры, установка, удаление (`openFontCatalogModal`).
- `content/theme-panel/new-year-and-theme-cards.ts` — Карточки тем панели, новогодний режим и выбор эффектов (`toggleNewYearMode`).
- `content/theme-panel/user-notes.ts` — Личные заметки об игроках (`openNotePopover`, `saveUserNote`).
- `content/theme-panel/bookmarks-and-history-lists.ts` — Закладки и история тем (`renderThreadsList`).
- `content/theme-panel/activity-stats.ts` — Статистика активности (`renderActivityStats`).
- `content/theme-panel/fast-action-buttons.ts` — Быстрые кнопки под вкладками панели.
- `content/theme-panel/bookmarks-feed-modal.ts` — Окно ленты закладок: поиск и фильтры (`openBookmarksFeedModal`).
- `content/theme-panel/thread-gallery-modal.ts` — Окно галереи, добавление миниатюр и пауза обхода на скрытой вкладке (`openThreadGalleryModal`).
- `content/theme-panel/layout-editor-labels.ts` — Ссылки на элементы и подписи пунктов конструктора раскладки (`LE_LABELS`).
- `content/theme-panel/media-lightbox-dom-and-zoom.ts` — Просмотрщик медиа: DOM, масштаб и перетаскивание (`zoomMlbAt`).
- `content/theme-panel/media-lightbox-rendering.ts` — Просмотрщик медиа: миниатюры, показ картинки и видео, открытие и закрытие (`openMediaLightbox`).
- `content/theme-panel/media-lightbox-controls.ts` — Просмотрщик медиа: кнопки, горячие клавиши и перехват кликов по медиа.
- `content/theme-panel/layout-editor.ts` — Конструктор раскладки вкладок, кнопок и секций панели (`openLayoutEditorModal`), отдельные изменения видимости и полный сброс раскладки.
- `content/theme-panel/profile-draft-and-short-codes.ts` — Черновик профиля и запросы коротких кодов `FPP2` (`requestShortProfilePublish`).
- `content/theme-panel/profile-card-helpers.ts` — Контекст карточки профиля, кнопки ссылок и текста, маска токена в био (`createProfileActionButton`).
- `content/theme-panel/profile-editor-output.ts` — Редактор профиля: копирование, публикация короткого кода, баннер и обрезка (`updateProfileOutputFields`).
- `content/theme-panel/profile-card-application.ts` — Применение кода профиля к карточке `.UserCard` (`applyParsedProfileToCard`).
- `content/theme-panel/user-profile-cache-and-post-avatars.ts` — Кэш профилей и замена аватаров в постах (`recordUserProfileCacheEntry`, `applyAvatarToPostItem`).
- `content/theme-panel/avatar-fetch-queue.ts` — Подгрузка аватаров: мост страницы, очередь запросов и наблюдатель (`syncThreadAvatars`).
- `content/theme-panel/gif-avatar-freeze.ts` — Декодер GIF-кадров и стоп-кадр аватара при наведении (`fpGifDecodeTool`).
- `content/theme-panel/dev-badges.ts` — Значок forum+ dev и проверка ID пользователей (`syncDevBadgesInDom`).
- `content/theme-panel/profile-page-enhancements.ts` — Страница профиля Flarum: карточка, превью и кнопка заметки (`syncProfilePageEnhancements`).
- `content/theme-panel/profile-clip-picker.ts` — выбор границ и начальной записи альбома.
- `content/theme-panel/profile-editor-links-and-fields.ts` — Редактор профиля: поля и кнопки ссылок (`renderProfileLinksInputs`).
- `content/theme-panel/profile-editor-import-and-banner.ts` — Редактор профиля: импорт кода, перетаскивание баннера, открытие и закрытие (`openProfileEditorModal`).
- `content/theme-panel/profile-editor-avatar-crop.ts` — Редактор профиля: обрезка аватара и выбор стоп-кадра GIF (`syncAvatarCropLive`).
- `content/theme-panel/profile-editor-close-handlers.ts` — Редактор профиля: сброс, закрытие по фону, клавиши.
- `content/theme-panel/composer-text-tools.ts` — Поле ответа: поиск, вставка, преобразование текста, таблица и раскладка (`applyComposerTransformToSelection`).
- `content/theme-panel/composer-studio-inline-forms.ts` — Боковая студия: позиция, цвета и инлайн-формы (`openComposerInlineForm`).
- `content/theme-panel/composer-studio-panel.ts` — Боковая студия: вкладки, предпросмотр и сама панель (`ensureComposerSidePanel`).
- `content/theme-panel/composer-auto-color-and-gradient.ts` — Постоянный авто-цвет и авто-градиент при написании сообщений (`getComposerAutoGradState`).
- `content/theme-panel/composer-gradient-form.ts` — Форма многоцветного градиента RGB/HEX (`renderComposerGradientForm`).
- `content/theme-panel/composer-table-and-replace.ts` — Вкладка «Таблица и правка» (`renderComposerTableAndReplaceTab`).
- `content/theme-panel/new-topic-preview.ts` — Окно предпросмотра новой темы над композитором (`ensureTopicPreviewAbove`).
- `content/theme-panel/composer-extra-inline-forms.ts` — Инлайн-формы студии: заголовки, цитаты, спойлеры, код, ссылки, изображения (`openComposerExtraInlineForm`).
- `content/theme-panel/composer-toolbar-and-sync.ts` — Тулбар поля ответа, наблюдатели и закрытие студии (`syncComposerHelpers`).
- `content/theme-panel/composer-templates.ts` — Шаблоны сообщений: кнопка в панели редактора и всплывающая панель со списком (`toggleComposerTemplatesPopover`, `renderComposerTemplatesList`).
- `content/theme-panel/new-feature-badges.ts` — Бейджи новинок «!» (`syncNewFeatureBadges`, `markFeatureSeen`).
- `content/theme-panel/global-toggle-and-profile-style-guard.ts` — Глобальный выключатель Forum+ и защита стилей карточки профиля (`setGlobalEnabled`).
- `content/theme-panel/badge-auto-seen-and-hover-card.ts` — Авто-прочтение бейджей и карточка антифишинга при наведении на ссылки (`hideHoverCard`).
- `content/theme-panel/panel-ui-settings-controls.ts` — Тумблеры настроек панели, сброс и случайная тема.
- `content/theme-panel/modules-tab.ts` — Карточки модулей в тематических разделах и в настройках (`renderModulesTab`).
- `content/theme-panel/panel-actions-and-backup.ts` — Сохранение, переименование и удаление тем, код темы, экспорт и импорт JSON.
- `content/theme-panel/panel-initial-render.ts` — Первичная отрисовка панели и закрытие по клику вне панели.
- `content/theme-panel/onboarding-tour.ts` — Обзор функций при первом запуске и по запросу из панели (`startOnboardingGuide`, `finishOnboarding`).
- `content/theme-panel/starter-settings-choice.ts` — Выбор и подтверждение стартового набора, предложение 7TV и возобновление незаконченного выбора (`syncStarterSettingsChoice`).
- `content/theme-panel/spa-navigation-and-panel-api.ts` — Переходы по SPA, сообщения расширения и доступ к панели (`window.__FORUM_PLUS_TOGGLE_PANEL`).

## Page Bridge (`page-bridge/`)
> Собирается в `src/page-bridge.js`, MAIN world.
- `page-bridge/bridge-constants.ts` — Имена событий моста между скриптом расширения и страницей.
- `page-bridge/ip-info-request-dedupe.ts` — Дедупликация запросов IP-информации на странице «Безопасность» через `app.store.find` (`installIpInfoStoreGuard`).
- `page-bridge/reaction-serialization.ts` — Список реакций и уведомлений о реакциях для страницы (`serializeReactions`).
- `page-bridge/post-models-lookup.ts` — Поиск моделей постов Flarum и контекст постов (`handleGetContext`, `getPostModel`).
- `page-bridge/react-execution.ts` — Поставить и снять реакцию: ошибки Flarum, CSRF, запрос через `post.save` или API (`handleReact`).
- `page-bridge/quick-reply.ts` — Быстрый ответ через композитор Flarum (`handleQuickReply`).
- `page-bridge/user-bios-and-ignored-lists.ts` — Биографии пользователей и список игнорируемых (`handleGetUserBios`, `handleGetIgnoredList`).
- `page-bridge/request-dispatcher-and-routing.ts` — Приём запросов от расширения и сообщения о смене маршрута SPA.

## Styles (`styles/`)
> Собирается в `src/styles.css` в порядке из `bundles.json`.
- `styles/base-layout-and-backgrounds.css` — Подсветка поста под курсором, переходы, ширина ленты, фон, сворачивание длинных постов и цитат.
- `styles/forum-theme-overrides.css` — Переопределения темы форума: шапка, карточки, скругления, композитор.
- `styles/stacking-and-transparency-guards.css` — Порядок слоёв окон, прозрачность на фоне-картинке и градиенте, волны футера.
- `styles/new-year-effects.css` — Новогодний режим: снег, гирлянда, морозное свечение карточек.
- `styles/notes-hero-bar-and-ambient-canvas.css` — Заметки об авторах, панель над темой, стоп-слова, canvas эффектов окружения.
- `styles/liquid-glass.css` — Эффект Liquid Glass и Aurora.
- `styles/post-header-actions-and-layout-fixer.css` — Кнопки в шапке поста (PNG, закладка) и исправление раскладки в поле ответа.
- `styles/liquid-glass-and-aurora-enhancements.css` — Усиленный Liquid Glass, взаимодействие с дождём, трёхслойная Aurora.
- `styles/new-topic-preview-and-feed-filters.css` — Предпросмотр новой темы, фильтр автора, приглушение прочитанного, компактная лента, скрытие закреплённых.
- `styles/composer-studio.css` — Боковая студия композитора: вкладки, тулбар, формы, предпросмотр, кнопка и панель шаблонов сообщений.
- `styles/composer-gradient-builder.css` — Конструктор многоцветного градиента в студии.
- `styles/feed-toolbar-timestamps-and-hot-flame.css` — Кнопки ленты, точные даты, огонёк горячей темы, начало стилей профиля.
- `styles/forum-sidebar-collapse.css` — Сворачиваемое меню разделов форума: кнопка под списком и узкая полоса-рельса.
- `styles/pinned-discussion-carousel.css` — Адаптивные карточки закреплённых тем и горизонтальная прокрутка.
- `styles/onboarding-tour.css` — Интерфейс и анимации обучения Forum+.
- `styles/profile-card-styling.css` — Карточка профиля, рамки, ссылки, значки.
- `styles/avatar-crop-and-profile-editor.css` — Обрезка аватара, стоп-кадр GIF, кнопки копирования, блок обрезки в редакторе.
- `styles/media-lightbox.css` — Полноэкранный просмотрщик медиа: верхняя панель, сцена, кнопка на видео.
- `styles/media-lightbox-controls.css` — Стрелки, нижняя панель зума и поворота, миниатюры, мобильная версия.

## Plugins (`src/modules/extension/plugins/` -> IIFE в `src/content.js`)
- `plugins/types.ts` / `plugins/registry.ts` — Контракты (`ForumPlusPlugin`, `PluginContext`) и реестр (`exbo-quick-reaction`, `thread-preview`, `true-ignore`, `zone-anonymizer`).
- `plugins/pluginStorage.ts` / `plugins/pluginSandbox.ts` / `plugins/pluginSidePanel.ts` / `plugins/pluginLoader.ts` — Storage `fpp_mod_<id>_`, изменение настроек модуля под блокировкой `FP_EDIT_SETTINGS`, стили, `MutationObserver`, стыковка `#forumplus-plugin-side-panel`, `try/catch` изоляция.
- `plugins/thread-preview/*` (`types`, `sanitize`, `bridge`, `styles`, `stylesReactions`, `reactionBar`, `cardRenderer`, `panel`, `index`) — Модуль превью тем и реакций (`tплюсТет`).
- `plugins/quick-reaction/*` (`catalog`, `coreLogic`, `profilePosts`, `snowmanLogic`, `sandboxBridge`, `fireworks`, `popupCss`, `popupSubViewsCss`, `postCss`, `postToast`, `postRenderer`, `domSyncWatchers`, `panelGrid`, `panelSections`, `panelSubViews`, `panel`, `controller`, `index`) — Модуль быстрых реакций EXBO (`artimnstr`), в т.ч. в профилях `/u/*`. Инициализация избранного и изменение отдельных звёзд через `updateSettings`.
- `plugins/true-ignore/{constants,describe,matcher,styles,stylesPanel,ignoreFeedAndNotif,ignoreMessages,ignoreQuotes,ignoreProfile,ignoreRouter,panel,index}.ts` — Модуль `True Ignore` (`Nikita Bezrukov · Stalcraft Lab`, `v1.0.0`).
- `plugins/zone-anonymizer/{types,catalog,callsigns,gearQuotes,namesAndFactions,styles,domRenderer,domEngine,panel,index}.ts` — Модуль `Сталкерская анонимизация` (`Med0nt · Forum+`, `v1.0.0`, единый сид позывных по аккаунту).
- `page-bridge/forum-search-and-live-thread.ts` — Поиск тем, ников и сообщений по тексту и вложениям, обновление ленты и чтение дат тем из загруженных моделей Flarum (`feed-discussion-dates`).

- `core/profile-music-url.ts` — проверка ссылок в core и background, нормализация истории музыки.
- `content/theme-panel/profile-music-album.ts` — очередь и список треков альбома SoundCloud.
- `content/theme-panel/profile-music-widget.ts` — управление официальным виджетом SoundCloud.
- `content/theme-panel/profile-music-youtube.ts` — видимый плеер YouTube для профиля, мини-профиля и предпрослушивания.
- `content/theme-panel/profile-music.ts` — проигрыватель, управление и очистка на переходах SPA.

- `content/theme-panel/profile-music-bar.ts` — шкала частот, перемотка и громкость в шапке профиля.
