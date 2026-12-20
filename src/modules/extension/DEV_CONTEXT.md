# Forum+ Extension Developer Context (`src/modules/extension/`)
> Вспомогательный технический контекст разработки. В пакет расширения не попадает.
> Правило поддержки: при добавлении, удалении или переименовании модулей в `src/modules/extension/` обязательно обновляйте `bundles.json`, `FILES_REGISTRY.md` и `DEV_CONTEXT.md`.

## 1. Сборка и структура (`scripts/bundles.cjs`, `bundles.json`)
- Исходники расширения: `src/modules/extension/{core,content,page-bridge,plugins,styles}/`. Список файлов и их назначение — в `FILES_REGISTRY.md`.
- Файлы в `core/`, `content/` (вместе с `content/theme-panel/`) и `page-bridge/` — не ES-модули. Это подряд идущие куски одного скрипта, разрезанные по границам верхнеуровневых операторов: имя, объявленное в одном файле, видно в остальных без `import`. Порядок задаёт `bundles.json`. Каждый такой файл начинается с `// @ts-nocheck`, чтобы IDE не ругалась на имена из соседних файлов. `plugins/*.ts` — настоящие модули с `import`, они проверяются типами.
- `bundles.json` описывает четыре сборки: `core` → `src/core.js`, `content` → `src/content.js`, `pageBridge` → `src/page-bridge.js`, `styles` → `src/styles.css`. У каждой есть `out`, текст `open`/`close` (обёртка IIFE) и `files` в порядке сборки. Внутри `content.files` лежит вложенный блок со своими `open`/`close`: это тело функции `mountThemeEditor` (файлы из `content/theme-panel/`), её заголовок и проверка «панель уже есть» записаны в `open`.
- Новый файл нужно внести в `bundles.json`: сборка останавливается, если в папках есть файл, которого нет в списке. Порядок важен: операторы верхнего уровня выполняются при загрузке именно в этом порядке (объявления функций поднимаются, `var` — нет).
- `plugins/pluginLoader.ts` собирается esbuild в отдельный IIFE и ставится перед `content`.
- Склеенный скрипт компилирует esbuild (загрузчик TS, цель es2020): в файлах допустим синтаксис TypeScript. Комментарии в `src/*.js` не попадают.
- Файл режется только по границам операторов, поэтому у некоторых файлов размер больше 300 строк (`renderPostCardCanvas` — одна функция на 650 строк). Прежний лимит 300 строк отменён.
- Проверки: `npm test` (тесты логики), `npm run typecheck` (типы `plugins/`). `globals.d.ts` объявляет для IDE имена, которые создаёт сборщик (`mountThemeEditor`, `global`).
- Пересборка: `npm run buildAll` собирает `build/` и `build-firefox/`. `node scripts/bundles.cjs <папка>` пишет только четыре скрипта, без webpack. Флаг `--env test` (`--test` у скрипта) подставляет в бандл `__FP_TEST_BUILD__ = true`, обычные сборки получают `false`. Сейчас ни одна функция от флага не зависит: поиск Forum+ вошёл в 1.0.6 и включается тумблером `ui.forumSearchEnabled`.
- Регрессионные тесты чистой логики: `node --test tests/core.test.mjs`.
- **Страницы расширения (`src/pages/help.html`/`help.js`, `permissions.html`/`permissions.js`)**: справка открывается по `?`/`FP_OPEN_HELP`, а `permissions.html` запрашивает `optional_host_permissions` (`chrome.permissions.request`) для картинок с других сайтов: палитра по фону, PNG-снимок поста, сохранение фото.
- Карусель закреплённых тем строится из закреплений текущей ленты. Описания и обложки берутся из разметки, начальных данных и уже загруженных моделей Flarum через мост. Запросов за текстами постов для карусели нет, для обложек используются только адреса форума и его CDN. Штатные ссылки остаются в DOM и используются для переходов.

## 2. Форматы пресетов и профилей
- **`FPP1:<b64url>`** (`core/profile-code-encoding.ts`): Base64URL-кодированный компактный JSON/key-value пакет кастомизации профиля (`a`, `c`, `bc`, `bg`, `bx`, `by`, `bz`, `ax`, `ay`, `az`, `af`, `op`, `bl`, `r`, `fs`, `badge`, `bio`, `links` с `[label, url]` и `[label, text, 1]`, `ver`) для вставки в био Flarum или локального импорта.
- **`FPP2:d:<id>`** (`core/profile-short-links.ts`, `src/background.js`): короткий облачный указатель на `https://dpaste.org/<id>/raw`. Для публикации используется `POST https://dpaste.org/api/` с `lexer=_text`, `expires=31536000` (365 дней) и `format=json`. Основной формат публикации профиля, помещается в короткое био Flarum.
- **`FPP2:b:<id>`** (`core/profile-short-links.ts`, `src/background.js`): резервный короткий указатель на `https://bpa.st` / `bytebin` (fallback при недоступности `dpaste.org`).
- **`FP1:<b64url>`** (`core/share-codes.ts`, `content/theme-panel/panel-actions-and-backup.ts`): компактный код шеринга темы оформления (палитра + базовые UI-флаги, `rainFps`, `liquidGlassMode`). В конце массива `u` отдельно хранится флаг своего межстрочного интервала. В старых кодах интервал считается включённым.
- **Резервная копия (JSON)** (`core/theme-bundle-and-backup.ts`) содержит настройки с заметками и списками, пресеты, градиент и шаблоны сообщений (`templates`, формат версии 3). Закладки, историю и настройки отдельных модулей экспорт не переносит.

## 3. Ключи `chrome.storage` и `localStorage`
### `chrome.storage.local` / `chrome.storage.sync` (`content/core-api-and-storage-keys.ts`, `content/storage-access.ts`, `src/background.js`)
- `exboQrSettings` — основной объект настроек темы, UI-переключателей (в т.ч. `gifAvatarFreezeOnHover: false`), списков VIP, стоп-слов, ключевых слов и пользовательских заметок.
- `exboQrSettings.storageUpdatedAt` — время сохранения в миллисекундах. Локальная и облачная копии одной записи имеют одинаковую метку. При равных или отсутствующих метках приоритет у локальной копии. Старую облачную копию без метки можно восстановить на устройстве без локальных настроек.
- «Выключить все функции и модули» сохраняет настройки форума, градиент и карту включённых модулей одной записью в `chrome.storage.local`. Значения для выключенных функций, например список VIP или URL фонового изображения, остаются в `exboQrSettings`. Автоцвет композера выключается в своём ключе `forumplus_composer_grad_v1`.
- `forumPlusThemePresets` — массив сохранённых пользовательских пресетов тем.
- `forumPlusThemeGradient` — активная конфигурация линейного градиента фона.
- `forumPlusOnboardingPending` — состояние обучения и выбора стартового набора. `'welcome-pending'` открывает новый тур в специальной вкладке форума. `true` поддерживает ожидающий выбор из старой версии, `'reset-pending'` открывает выбор набора после сброса, `'guide-pending'` ведёт к туру после выбора, `'complete'` означает, что автозапуск отработал.
- `forumPlusThreadsData` — закладки тем, закладки отдельных постов, история посещений, личные пины и статистика открытий.
- `forumPlusSeenBadges` — просмотренные идентификаторы бейджей новинок «!».
- `fpp_global_enabled` — глобальный мастер-тумблер включения/выключения Forum+ (при `false` снимает классы `exbo-qr-*` и эффекты).
- `fpShortPublishCache` — кэш `FPP1:...` -> `d:<id>`/`b:<id>` в `background.js` для дедупликации повторных публикаций.
- `fpShortResolveCache` — кэш разрешённых коротких токенов `FPP2` -> `FPP1:...` в `background.js`.
- `forumPlusUserProfileCache` — локальный кэш профиля (`avatarUrl`/`frameUrl`/`frameStyle`/`accentColor`/`avatarFreezeFrame`, TTL **15 мин**, лимит **250** записей).
- `forumPlusComposerSignature` — локальный текст подписи Студии длиной до 500 символов. Читается при открытии формы, записывается по кнопке сохранения, в Chrome Sync не включается (`content/theme-panel/composer-extra-inline-forms.ts`).
- `forumPlusComposerTemplates` — личные шаблоны сообщений редактора (до 30 записей `{ id, name, body }`, текст до 4000 символов). Читается при загрузке в `content-init.ts`, пишется из всплывающей панели «Шаблоны» (`content/theme-panel/composer-templates.ts`), входит в полный бэкап; список ключей ядра защищён от записи плагинами (`plugins/pluginStorage.ts`). Состояние свёрнутого меню разделов и переключатели новых функций живут в `exboQrSettings.ui`: `sidebarCollapseEnabled`, `sidebarCollapsed`, `composerTemplatesEnabled`.
- `forumPlusThreadSnooze:<key>` — ключи `chrome.storage.local` со сроком скрытия треда на 7 или 30 дней (`content/thread-snooze.ts`).
- `fpp_mod_zone-anonymizer_seed` — единый сид `zone-anonymizer` для всего форума: позывной и фракция считаются из сида и ника аккаунта, поэтому одинаковы в ленте, теме, упоминаниях и после перезагрузки (`plugins/zone-anonymizer/`). Прежний ключ `threadSeeds` (сиды по темам) удаляется при запуске модуля.

### `window.localStorage` (хранилище страницы `forum.exbo.net`)
- `forumPlusProfileDraft` — локальный черновик редактора профиля, строка `FPP1:…` (константа `PROFILE_DRAFT_KEY` в `content/shared-state-and-hooks.ts`, чтение и запись — `content/theme-panel/profile-draft-and-short-codes.ts`). Ключ не переименовывать: миграции нет, у пользователей пропадут черновики.
- `forumplus_composer_grad_v1` — состояние постоянного авто-цвета/градиента (`enabled: false`, `mode: 'gradient' | 'solid'`, `solidColor`, `colors[]` 2–8 HEX/RGB остановок). Константа `COMPOSER_AUTO_GRAD_STORAGE_KEY` в `content/theme-panel/composer-auto-color-and-gradient.ts`; состояние читают `composer-gradient-form.ts` и `composer-studio-inline-forms.ts` (через `getComposerAutoGradState()`).
- `exboSandboxProfileBios` — биографии пользователей для локальной веб-песочницы ArtiMns (`content/theme-panel/avatar-fetch-queue.ts`). Читается, только если на странице есть `.exbo-forum-canvas`; на настоящем форуме не используется, самой песочницы в репозитории нет.

## 4. Фоновые правила `declarativeNetRequest` (`src/background.js`)
- Требует разрешения `"declarativeNetRequest"` в `manifests/base.json`.
- Динамическое правило `id: 9001` (`installDpasteRequestRules`, вызывается при `onInstalled`, `onStartup` и перед публикацией):
  - Условие: только HTTPS-запросы `GET` и `POST` к `dpaste.org/api/` и `dpaste.org/<id>/raw`, типы `xmlhttprequest` и `other`.
  - Действие: `modifyHeaders` — `operation: 'remove'` для `Origin` и `Referer`.
  - Причина: без удаления браузерных заголовков расширения API `dpaste.org` сокращает TTL ссылки с 365 дней (`FPP2:d:...`) или отклоняет/урезает публикацию.
- `chrome.runtime.onInstalled` открывает тур в новой вкладке при первой установке или переходе на 1.0.5. Остальные обновления открывают патчноут. Открытые страницы форума сохраняют несохранённый текст, а новые content-скрипты подхватываются при следующей загрузке.

## 5. Flarum DOM, стекинг и `MutationObserver`
- **Стекинг (`styles/stacking-and-transparency-guards.css`)**: при включённой теме/фоне `.Modal-backdrop` (`1040`) строго ниже `#modal`/`.ModalManager` (`1050`), `.Modal`/`.ReactionsModal` (`1055`) и `.Modal-content` (`1056`); у `#app` в `exbo-qr-bg-image` отключён собственный `z-index` (`z-index: auto`), чтобы не запирать модалки Flarum (реакции) под оверлеем.
- **Модалки расширения (`content/theme-panel/profile-editor-close-handlers.ts`)**: закрытие по фону срабатывает только если и `pointerdown`, и `click` произошли на оверлее (предотвращает закрытие при drag-выделении текста).
- **Меню разделов ленты (`content/forum-sidebar-collapse.ts`, `styles/forum-sidebar-collapse.css`)**: кнопка «Свернуть разделы» добавляется в конец `.IndexPage-nav.sideNav > ul` (свой `li.fp-sidenav-toggle-item`), состояние задают классы `fp-sidebar-collapsed` на `<html>`. Свёрнутое меню превращается в полосу 34 px, список разделов скрывается через CSS, а `.IndexPage-results.sideNavOffset` расширяется сам (`.sideNavContainer` — flex, `flex:1`). Действует только на компьютере (`min-width: 992px`), где меню вертикальное.
- **Observer (`content/theme-panel/spa-navigation-and-panel-api.ts`)**: отслеживает SPA-навигацию и подгрузку постов/карточек Flarum (игнорирует собственные мутации: `forumplus-composer-side`, `fp-expand-quote-btn`, `isApplyingPostEnhancements`, `isRestoringProfileCardStyles`).
- **Защита стилей профиля (`content/theme-panel/profile-card-application.ts`, `global-toggle-and-profile-style-guard.ts`)**:
  - После резолва `FPP2` и загрузки `chrome.storage` принудительно вызывается повторный ресинк стилей `.UserCard`/`.UserHero`.
  - Observer + `applyCardPositionAndColorGuard` отслеживают затирание атрибута `style` Flarum'ом (позиция баннера `bx`/`by` и цвета текста) и восстанавливают их без рекурсивного цикла.
  - Всё оформление профилей Forum+ включает один тумблер `ui.profileThemesEnabled` через `isProfileThemesActive()` (`profile-page-enhancements.ts`): карточка `.UserCard` (баннер, фон, аватар, рамка, статус, ссылки, чип в био), аватары и обводки в постах, у авторов тем в ленте, на кнопке «Написать ответ…», в редакторе ответа, в превью, уведомлениях, меню аккаунта, списке «Темы» профиля и страж стилей. Очередь загрузки профилей (`avatar-fetch-queue.ts`) при выключенном тумблере не делает запросов.

## 6. Изолированная система модулей и плагинов (`plugins/`)
- **Реестр (`plugins/registry.ts`)**: `ForumPlusPlugin` содержит `id`, `name`, `author`, `description`, `version`, `status` (`'active' | 'soon'`), `enabledByDefault`, `init(ctx)`, `destroy?()`. Активные модули: `exbo-quick-reaction` (`artimnstr`), `thread-preview` (`tплюсТет`), `true-ignore` (`Nikita Bezrukov · Stalcraft Lab`), `zone-anonymizer` (`Med0nt · Forum+`, по умолчанию выкл.).
- **Песочница (`plugins/pluginSandbox.ts`, `plugins/pluginLoader.ts`)**:
  - Состояние тумблеров хранится в `chrome.storage.local['fpp_enabled_modules']`.
  - Главный выключатель передаёт `globalEnabled` в загрузчик. Пауза останавливает модули без записи в карту выбора. При снятии паузы загружается актуальный выбор. Одиночные и групповые изменения сериализуются через Web Locks, когда они доступны.
  - Превью вызывает анонимизацию синхронно при отрисовке карточки. Реакция проходит через `react`. После потери ответа состояние уточняется чтением, повторять переключение через запасной PATCH нельзя.
  - Storage каждого модуля строго префиксован `fpp_mod_<pluginId>_` (запись в ключи ядра заблокирована; `readLegacy()` только читает старые внешние ключи для миграции, например `exboQrSnowmanMisses` или ключи `true-ignore`).
  - Стили модуля помечаются `<style data-fpp-plugin="<id>">` и автоматически удаляются при выключении; общий `MutationObserver` игнорирует `#forumplus-plugin-side-panel` и `[data-fpp-plugin-node]`.
  - Все вызовы `init`, `destroy`, `render` и `observeDom` обёрнуты в `try/catch` (`[Forum+ Isolated Plugin Error]`) чтобы падение модуля не ломало Forum+. Если `destroy` отсутствует, UI выводит «Обновите страницу для применения».
- **Панель настроек и модули (`content/theme-panel/launcher-and-panel-markup.ts`, `content/theme-panel/modules-tab.ts`, `plugins/pluginSidePanel.ts`)**:
  - `colors`, `presets` и `look` в сохранённой раскладке управляют порядком и видимостью подразделов «Оформления». Идентификаторы хранилища нужны старым настройкам и резервным копиям. `features` открывает «Удобства форума».
  - В `modulePanelSections` указан тематический раздел каждого модуля. Этот раздел и общий список «Настройки → Управление модулями» используют снимки одного реестра плагинов. Кнопка «Настроить» открывает `#forumplus-plugin-side-panel` рядом с `#exbo-qr-theme-panel` или поверх неё на узком экране.
- **Двойные атмосферные эффекты (`core/settings-normalization.ts`, `content/ambient-*.ts`, `content/water-droplets.ts`)**:
  - Поле `ui.ambientEffects` хранит до 2 эффектов одновременно (`rainFps`: `'60' | 'display'`, `liquidGlassMode`: `'light' | 'full'`). При сочетании `liquid-glass` + `rain` капли дождя и брызги взаимодействуют с карточками Liquid Glass.
  - В полном режиме Chromium видимые поверхности и кнопки получают SVG-фильтр `feDisplacementMap`, вычисленный для их размера и радиуса. Для малых элементов используется более узкая грань. Фоновый слой рисует мягкие блики, а ползунки настроек используют штатные элементы управления с CSS-оформлением и анимацией бегунка. Firefox использует CSS-размытие поверхностей.
- **Локальные шрифты.** Файлы до 2 МБ проверяются и подключаются через `FontFace`. Каждый файл хранится в `chrome.storage.local` под отдельным ключом `fp-local-font-<первые 32 hex-символа SHA-256>`. В синхронизации, кодах тем и резервных копиях используется системный шрифт вместо локального.
- **Поиск и обновление темы.** Мост читает `/api/discussions` для полнотекстового поиска тем. Если есть автор, слова в поле «Ключевые слова» или тип вложения, используются страницы `/api/posts` в порядке от новых к старым, с `author` при наличии ника. В браузере проверяются даты, все слова основного запроса и две группы условий одного сообщения. В списке через запятую достаточно одного фрагмента. Для типов вложений по умолчанию действует «ИЛИ», между группами — «И». Для подсказок ников `forum-search-users` использует загруженные модели пользователей и, после входа, `/api/users` с `filter[q]` от двух символов. Автообновление каждые 5–10 секунд (случайный интервал, чтобы запросы не шли синхронно; после ошибки интервал удваивается до 120 секунд) проверяет номер последнего сообщения на видимой вкладке и подгружает изменения через штатный поток Flarum. Запросы идут только к текущему форуму. Фильтры поиска Forum+ работают во всех сборках и выключаются тумблером «Фильтры поиска Forum+» (`ui.forumSearchEnabled`, по умолчанию `true` в `content/forum-search-and-live-thread.ts`; общий мастер-тумблер тоже выключает поиск).
- **Градиенты и медиа (`core/composer-gradient-text.ts`, `core/composer-markup-preview.ts`, `content/theme-panel/media-lightbox-*.ts`)**:
  - `splitComposerGradientParts` используется и в `buildComposerGradientBbcode`, и в `applyAutoGradientToComposerText`, чтобы не ломать `[upl-image-preview ...]`, `[upl-...]`, `[media]`, `[img]`, `[url]`, `[code]`, Markdown-разметку (`>`, `>!...!<`, `#`, списки, таблицы, `**`, `*`), ссылки, URL и `@"Ник"#p12345` ответы.
  - В лайтбоксе `setPointerCapture` отложен до начала реального перетаскивания (`> 4px`), клик по `<img>` масштабирует изображение относительно курсора, а закрытие срабатывает только по фону вне медиа.
- **Адаптивный экспорт поста в PNG (`content/png-post-blocks.ts`, `png-card-layout.ts`, `post-card-canvas-renderer.ts`)**:
  - `planAdaptivePostCardLayout` выбирает форму карточки по шагам: (1) обычный пост — портретная карточка `760px`, картинки подряд идут друг под другом; количество картинок само по себе карточку не расширяет; (2) если стопка картинок выше `960px`, картинки подряд собираются в галерею (ряды одной высоты, заполняющие всю ширину, без пустых плиток) и карточка остаётся портретной, если так помещается; (3) только очень длинный текст (`> 1250` символов) или пост, который не помещается и с галереей, получает многоколоночную карточку (~`16:9`, 2–4 колонки). Ширина с пустыми колонками никогда не выбирается.
  - Математика раскладки лежит в `core/png-layout-math.ts` и покрыта тестами: `planJustifiedRows` режет картинки на ряды (динамическое программирование по высоте ряда), `partitionIntoColumns` делит блоки на колонки в порядке чтения так, чтобы самая высокая колонка была минимальной.
  - Упоминания (`.UserMention`, `.PostMention`, `.GroupMention`) на форуме — плашки со своим фоном, а цвет их текста рассчитан именно на этот фон. Поэтому фрагмент текста в PNG хранит `bg` (цвет фона плашки), а `drawCanvasRichLines` рисует плашку; цвет текста заменяется на белый или тёмный, если на фоне плашки он не читается (`pickReadablePngChipText`).
- **Quick Reaction сохранение (`page-bridge/react-execution.ts`, `plugins/quick-reaction/controller.ts`, `sandboxBridge.ts`)**:
  - Ошибки перерисовки `m.redraw()` и обновления счётчиков изолированы от результата `post.save`, а при отклонении запроса выполняется сверка фактического состояния `post.userReaction()` через store, исключая ложные ошибки.

## 7. Концепция оформления «Сообщения из Зоны»

Пост читается как короткая полевая сводка. В шапке остаются позывной, аватар и название фракции. Фракцию обозначают подписью и акцентной полосой. Сам текст сообщения сохраняет привычный размер и отступы. Снаряжение и короткая цитата остаются в существующей подписи под постом.

Шапка начинается со строки **Позывной Ворон · Заря**. Под ней идут время, текст сообщения и стандартные действия форума. В узком превью достаточно аватара и позывного, чтобы цитата и кнопка ответа оставались видны.

- Оформление включается вместе с модулем анонимизации. Для шапок, подсказок и черновика ответа используется один позывной. Упоминания сохраняют идентификаторы целей.
- Цвет фракции служит дополнительным обозначением. Название различимо без цвета, обычный текст имеет контраст не ниже 4,5:1 в светлой и тёмной темах.
- При следующей реализации разметку шапки и подписи стоит держать в `plugins/zone-anonymizer/domRenderer.ts`, оформление в `plugins/zone-anonymizer/styles.ts`. Проверки проводят на длинных позывных, в узком контейнере и во вложенных превью ответов.
