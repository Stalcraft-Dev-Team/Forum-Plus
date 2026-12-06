# Forum+ Extension Developer Context (`src/modules/extension/`)
> Вспомогательный технический контекст разработки. Не копируется в `extension/`, `dist/extension/` и пользовательский ZIP.
> Правило поддержки: при добавлении, удалении или переименовании модулей в `src/modules/extension/` обязательно обновляйте `FILES_REGISTRY.md` и `DEV_CONTEXT.md`.

## 1. Сборка и структура (`vite/buildExtensionPlugin.ts`, `src/extensionBundle.ts`)
- Источники расширения лежат в `src/modules/extension/{core,content,page-bridge,plugins,styles}/`; жёсткий лимит на размер файла — **<= 300 строк**.
- При `npm run build` и в Vite `dev` плагин `buildExtensionPlugin` компилирует и склеивает файлы без чанков:
  - `src/modules/extension/core/*.js` -> `extension/src/core.js` (IIFE, экспортирует `global.EXBO_QR_CORE` и `module.exports` для тестов).
  - `plugins/pluginLoader.ts` (esbuild bundle IIFE) + `content/*.js` -> `extension/src/content.js` (модули делят замыкания, `.ts`/`.md` не попадают в архив).
  - `src/modules/extension/page-bridge/*.js` -> `extension/src/page-bridge.js` (MAIN world мост Flarum).
  - `src/modules/extension/styles/*.css` -> `extension/src/styles.css`.
- Скрипт проверяет синтаксис через `esbuild.transformSync`, исключает `tests/` и любые `*.md` при копировании в `dist/extension/`.
- `src/extensionBundle.ts` формирует пользовательский ZIP из `EXTENSION_FILES` (включая `src/page-bridge.js`, `help.html`, `help.js`, `permissions.html`, `permissions.js` и ресурсы из `manifest.json`, без `.md`).
- Регрессионные тесты чистой логики: `node extension/tests/core.test.mjs`.
- **Страницы расширения (`help.html`/`help.js`, `permissions.html`/`permissions.js`)**: справка открывается по `?`/`FP_OPEN_HELP`, а `permissions.html` запрашивает `optional_host_permissions` (`chrome.permissions.request` + `FP_ENSURE_ORIGIN_PERMISSION`) для проксирования внешних картинок в авто-палитру/сохранение.

## 2. Форматы пресетов и профилей
- **`FPP1:<b64url>`** (`core/08-core.js`): Base64URL-кодированный компактный JSON/key-value пакет кастомизации профиля (`a`, `c`, `bc`, `bg`, `bx`, `by`, `bz`, `ax`, `ay`, `az`, `af`, `op`, `bl`, `r`, `fs`, `badge`, `bio`, `links` с `[label, url]` и `[label, text, 1]`, `ver`) для вставки в био Flarum или локального импорта.
- **`FPP2:d:<id>`** (`core/08b-core.js`, `extension/background.js`): короткий облачный указатель на `https://dpaste.org/<id>/raw` со сроком хранения **365 дней** (выдаётся API `dpaste.org/api/v2/` при отсутствии браузерного `Origin`/`Referer`). Основной формат публикации профиля, помещается в короткое био Flarum.
- **`FPP2:b:<id>`** (`core/08b-core.js`, `extension/background.js`): резервный короткий указатель на `https://bpa.st` / `bytebin` (fallback при недоступности `dpaste.org`).
- **`FP1:<b64url>`** (`core/07-core.js`, `content/47-content.js`): компактный код шеринга темы оформления (палитра + базовые UI-флаги, `rainFps`, `liquidGlassMode`).
- **Полный бэкап (JSON)** (`core/07-core.js`): содержит настройки (`v1.0.0`, `threadSnoozeEnabled`, `rainFps`, `liquidGlassMode`), пресеты, градиент, закладки, историю, заметки и прочитанные бейджи.

## 3. Ключи `chrome.storage` и `localStorage`
### `chrome.storage.local` / `chrome.storage.sync` (`content/01-content.js`, `background.js`)
- `exboQrSettings` — основной объект настроек темы, UI-переключателей (в т.ч. `gifAvatarFreezeOnHover: false`), списков VIP, стоп-слов, ключевых слов и пользовательских заметок.
- `forumPlusThemePresets` — массив сохранённых пользовательских пресетов тем.
- `forumPlusThemeGradient` — активная конфигурация линейного градиента фона.
- `forumPlusOnboardingPending` — флаг показа интерактивного онбординга (взводится в `onInstalled` при `install`).
- `forumPlusThreadsData` — закладки тем, закладки отдельных постов, история посещений, личные пины и статистика открытий.
- `forumPlusSeenBadges` — просмотренные идентификаторы бейджей новинок «!».
- `fpp_global_enabled` — глобальный мастер-тумблер включения/выключения Forum+ (при `false` снимает классы `exbo-qr-*` и эффекты).
- `fpShortPublishCache` — кэш `FPP1:...` -> `d:<id>`/`b:<id>` в `background.js` для дедупликации повторных публикаций.
- `fpShortResolveCache` — кэш разрешённых коротких токенов `FPP2` -> `FPP1:...` в `background.js`.
- `forumPlusUserProfileCache` — локальный кэш профиля (`avatarUrl`/`frameUrl`/`frameStyle`/`accentColor`/`avatarFreezeFrame`, TTL **15 мин**, лимит **250** записей).
- `forumPlusThreadSnooze:<key>` — ключи `chrome.storage.local` со сроком скрытия треда на 7 или 30 дней (`content/08-content.js`).
- `fpp_mod_zone-anonymizer_threadSeeds` — детерминированные сиды для `zone-anonymizer` внутри треда (`plugins/zone-anonymizer/`).

### `window.localStorage`
- `forumplus_profile_draft_v1` — локальный черновик редактора профиля (`content/41-content.js`).
- `forumplus_composer_grad_v1` — состояние постоянного авто-цвета/градиента (`enabled: false`, `mode: 'gradient' | 'solid'`, `solidColor`, `colors[]` 2–8 HEX/RGB остановок, `content/44d-content.js`, `44e-content.js`, `44b-content.js`).
- `exbo-qr-sandbox-*` — зеркальные ключи настроек для локальной веб-песочницы при отсутствии `chrome.storage`.

## 4. Фоновые правила `declarativeNetRequest` (`extension/background.js`)
- Требует разрешения `"declarativeNetRequest"` в `extension/manifest.json`.
- Динамическое правило `id: 9001` (`installDpasteRequestRules`, вызывается при `onInstalled`, `onStartup` и перед публикацией):
  - Условие: `urlFilter: '||dpaste.org/api/'`, `resourceTypes: ['xmlhttprequest']`.
  - Действие: `modifyHeaders` — `operation: 'remove'` для `Origin` и `Referer`.
  - Причина: без удаления браузерных заголовков расширения API `dpaste.org` сокращает TTL ссылки с 365 дней (`FPP2:d:...`) или отклоняет/урезает публикацию.
- `chrome.runtime.onInstalled`: при `reason === 'install'` ставит `forumPlusOnboardingPending` и активирует/перезагружает вкладку `forum.exbo.net`; при `reason === 'update'` перезагружает все открытые вкладки `forum.exbo.net/*` (логика `reloadOpenForumTabs` — не менять).

## 5. Flarum DOM, стекинг и `MutationObserver`
- **Стекинг (`styles/03-styles.css`)**: при включённой теме/фоне `.Modal-backdrop` (`1040`) строго ниже `#modal`/`.ModalManager` (`1050`), `.Modal`/`.ReactionsModal` (`1055`) и `.Modal-content` (`1056`); у `#app` в `exbo-qr-bg-image` отключён собственный `z-index` (`z-index: auto`), чтобы не запирать модалки Flarum (реакции) под оверлеем.
- **Модалки расширения (`content/44-content.js`)**: закрытие по фону срабатывает только если и `pointerdown`, и `click` произошли на оверлее (предотвращает закрытие при drag-выделении текста).
- **Observer (`content/49b-content.js`)**: отслеживает SPA-навигацию и подгрузку постов/карточек Flarum (игнорирует собственные мутации: `forumplus-composer-side`, `fp-expand-quote-btn`, `isApplyingPostEnhancements`, `isRestoringProfileCardStyles`).
- **Защита стилей профиля (`content/41c-content.js`, `45b-content.js`)**:
  - После резолва `FPP2` и загрузки `chrome.storage` принудительно вызывается повторный ресинк стилей `.UserCard`/`.UserHero`.
  - Observer + `applyCardPositionAndColorGuard` отслеживают затирание атрибута `style` Flarum'ом (позиция баннера `bx`/`by` и цвета текста) и восстанавливают их без рекурсивного цикла.

## 6. Изолированная система модулей и плагинов (`plugins/`)
- **Реестр (`plugins/registry.ts`)**: `ForumPlusPlugin` содержит `id`, `name`, `author`, `description`, `version`, `status` (`'active' | 'soon'`), `enabledByDefault`, `init(ctx)`, `destroy?()`. Активные модули: `exbo-quick-reaction` (`artimnstr`), `thread-preview` (`tплюсТет`), `true-ignore` (`Nikita Bezrukov · Stalcraft Lab`), `zone-anonymizer` (`Med0nt · Forum+`, по умолчанию выкл.).
- **Песочница (`plugins/pluginSandbox.ts`, `plugins/pluginLoader.ts`)**:
  - Состояние тумблеров хранится в `chrome.storage.local['fpp_enabled_modules']`.
  - Storage каждого модуля строго префиксован `fpp_mod_<pluginId>_` (запись в ключи ядра заблокирована; `readLegacy()` только читает старые внешние ключи для миграции, например `exboQrSnowmanMisses` или ключи `true-ignore`).
  - Стили модуля помечаются `<style data-fpp-plugin="<id>">` и автоматически удаляются при выключении; общий `MutationObserver` игнорирует `#forumplus-plugin-side-panel` и `[data-fpp-plugin-node]`.
  - Все вызовы `init`, `destroy`, `render` и `observeDom` обёрнуты в `try/catch` (`[Forum+ Isolated Plugin Error]`) чтобы падение модуля не ломало Forum+. Если `destroy` отсутствует, UI выводит «Обновите страницу для применения».
- **Вкладка «Модули» и боковая панель (`content/23-content.js`, `content/46b-content.js`, `plugins/pluginSidePanel.ts`)**:
  - Кнопка `🧩 Модули` открывается по умолчанию первой строкой над вкладками (`switchTab('modules')`). Клик по активному модулю стыкует `#forumplus-plugin-side-panel` вплотную к `#exbo-qr-theme-panel`. Плагины: `exbo-quick-reaction` (`artimnstr`, v1.1.0), `thread-preview` (`tплюсТет`), `true-ignore` (`Nikita Bezrukov · Stalcraft Lab`, v0.8.3), `zone-anonymizer` (`Med0nt · Forum+`, v1.0.0).
- **Двойные атмосферные эффекты (`core/05-core.js`, `content/03b..05-content.js`)**:
  - Поле `ui.ambientEffects` хранит до 2 эффектов одновременно (`rainFps`: `'60' | 'display'`, `liquidGlassMode`: `'light' | 'full'`). При сочетании `liquid-glass` + `rain` капли дождя и брызги взаимодействуют с карточками Liquid Glass.
- **Градиенты и медиа (`core/09b-core.js`, `core/09-core.js`, `content/39b/39d-content.js`)**:
  - `splitComposerGradientParts` используется и в `buildComposerGradientBbcode`, и в `applyAutoGradientToComposerText`, чтобы не ломать `[upl-image-preview ...]`, `[upl-...]`, `[media]`, `[img]`, `[url]`, `[code]`, Markdown-разметку (`>`, `>!...!<`, `#`, списки, таблицы, `**`, `*`), ссылки, URL и `@"Ник"#p12345` ответы.
  - В лайтбоксе `setPointerCapture` отложен до начала реального перетаскивания (`> 4px`), клик по `<img>` масштабирует изображение относительно курсора, а закрытие срабатывает только по фону вне медиа.
- **Адаптивный экспорт поста в PNG (`content/12-content.js`, `13e-content.js`, `13f-content.js`, `15..18-content.js`)**:
  - `planAdaptivePostCardLayout` сохраняет портретную карточку `760px` для обычных постов, а для длинных или насыщенных медиа постов автоматически расширяет карточку до многоколоночной (~`16:9`, 2–4 колонки) с сетками `mediaRow` и без обрезания текста/вложений.
- **Quick Reaction сохранение (`page-bridge/02-page-bridge.js`, `plugins/quick-reaction/controller.ts`, `sandboxBridge.ts`)**:
  - Ошибки перерисовки `m.redraw()` и обновления счётчиков изолированы от результата `post.save`, а при отклонении запроса выполняется сверка фактического состояния `post.userReaction()` через store, исключая ложные ошибки.
