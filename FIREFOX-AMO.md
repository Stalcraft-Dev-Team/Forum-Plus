# Forum+ в Firefox Add-ons (AMO)

> Рабочая версия 1.0.11. Подробное описание, обоснование прав и графика общие с [CHROMEWEBSTORE.md](CHROMEWEBSTORE.md).

## Пакет

- Файл: `build-firefox/forum-plus-v1.0.11-firefox.zip`, собирается командой `npm run buildFirefox`.
- ID дополнения: `forum-plus@stalcraft-dev-team`. Переопределяется переменной `AMO_ID`.
- Минимальные версии: Firefox 140, Firefox для Android 142.
- Согласие на передачу данных (`data_collection_permissions`): `websiteContent` и `personallyIdentifyingInfo`, обязательные. Firefox спросит его при установке.
- Распространение: «На этом сайте» (публичная карточка на addons.mozilla.org).

## Карточка

**Название:** `Forum+`

**Адрес карточки (slug):** `forum-plus`

**Краткое описание (Summary), 155 из 250 символов:**

```text
Темы оформления, красивые профили, превью тем, True Ignore и удобные инструменты для форума EXBO (forum.exbo.net). Всё настраивается в панели F+ на форуме.
```

**Описание.** Блок «Подробное описание» из `CHROMEWEBSTORE.md` копируется без изменений.

**Примечания к версии 1.0.11**

```text
Студия редактора показывает длинные темы целиком. После 12 000 символов сохраняются разметка, цвета и градиенты. При правке текста предпросмотр запоминает место прокрутки.

В меню «Ещё» → «Заголовок» и в предпросмотре доступны все шесть уровней заголовков. Исправили отображение таблиц, разделителей и цитат.

Цвет и градиент сохраняют спойлеры, примеры кода и индексы в формулах. Если выделение обрывает разметку и скрытый текст может стать видимым, Студия предупредит об этом.

При обновлении с 1.0.10 ваши настройки сохранятся. Новых разрешений нет.
```

**Категории Firefox (до двух):** Appearance (Внешний вид), Social & Communication (Общение).

**Категория Android:** Social & Communication, если включать карточку для Android.

**Теги:** `exbo`, `stalcraft`, `forum`, `themes`, `ignore`, `reactions`.

**Сайт:** `https://github.com/Stalcraft-Dev-Team/Forum-Plus`

**Сайт поддержки:** `https://github.com/Stalcraft-Dev-Team/Forum-Plus/issues`

**Email поддержки:** указывает владелец аккаунта.

**Лицензия:** Apache License 2.0.

**Политика конфиденциальности.** На AMO это поле, а не ссылка: вставить текст из [PRIVACY.md](PRIVACY.md).

## Графика

- Иконка — `src/icons/icon128.png`. AMO берёт её из пакета.
- Десять скриншотов 1280×800 из `store/screenshots/`, от `01-themes.jpg` до `10-composer-studio.jpg`.
- Подписи к скриншотам:

```text
01: Готовые темы, свои шаблоны и обмен темой через короткий код
02: Фото или GIF на фон, градиент и живые эффекты
03: Превью первого поста и реакции прямо из ленты
04: Редактор профиля: баннер, GIF-аватар, цвета и кнопки
05: Модули True Ignore, быстрые реакции и анонимизация
06: Сворачивание длинных постов, закладки, фильтры и заметки
07: Поиск сообщений по автору, периоду, словам и вложениям
08: Смайлы 7TV в редакторе, поиск по имени и избранное
09: Выбор стартового набора. Смайлы 7TV по желанию
10: Студия редактора. Заголовки, списки и спойлеры в длинной теме
```

## Заметки для ревьюера (Notes to Reviewer)

```text
Forum+ only runs content scripts on https://forum.exbo.net/*.

Version 1.0.11 updates the editor preview, heading levels and spoiler formatting. These changes run locally and require no new permissions. To try the editor with a forum account, open a new discussion, enable “Боковая студия редактора и предпросмотр” under “Удобства форума” → “Сообщения и редактор” if necessary, and select “Студия”. Try a draft longer than 12,000 characters with a “#### Heading” line and a “||spoiler||”. No publication is needed.

The “Что нового в Forum+” dialog shows a bundled 7TV demo GIF, or a bundled PNG when reduced motion is enabled. Viewing the demo does not contact the service or enable 7TV.

7TV is off on a fresh install. Updating from 1.0.10 preserves the existing choice. After the tour, the “QoL и визуальные правки” starter preset offers separate “Применить с 7TV” (Apply with 7TV) and “Применить без 7TV” (Apply without 7TV) buttons following a data sharing notice. Viewing the tour or the preset does not contact 7TV. The “Смайлы 7TV” switch under “Удобства форума” → “Сообщения и редактор” enables the picker, emotes in posts and previews, and automatic name lookups in published content. The public API at api.7tv.app supports CORS and requires no additional host permission or login. The global set is cached locally for 12 hours. The API receives picker searches and unknown names from standalone :Name: codes in published discussion posts near the viewport. No other post content or draft names are submitted for lookup. Images load from cdn.7tv.app without a referrer. Turning off 7TV restores the original codes and retains local favorites.

When a user exports a post as a PNG, Forum+ can fetch the displayed emote images again from cdn.7tv.app to draw them on a local canvas. The screenshot stays on the device. Favorites are included in user-exported JSON backups and merged by ID on import. If the backup has 7TV enabled and the current profile does not, the restore dialog offers a separate switch that is off by default. Restoring favorites alone does not enable 7TV.

When users opt into browser sync, Firefox can sync settings, personal notes, VIP lists, stop words, keywords, gradients and themes. The restore dialog requires a separate opt-in to turn on sync. The 7TV choice is local to each browser profile. Forum+ excludes that choice, favorites, message templates, playback volume, the profile music and listening history switches, and local write confirmations from sync. Incoming settings cannot enable 7TV.

Forum+ reads profile descriptions by user ID and may look up an unknown ID by username on the forum. If background messaging fails, profile-reader.html can read a single public short code from the same three services without cookies. It accepts only a validated token from its forum parent frame.

The author filter in the forum search box requests username suggestions from the forum's own /api/users endpoint after a signed-in user enters at least two username characters. Guests get suggestions from names already loaded on the page. On Search, Forum+ reads discussions or posts from the same forum and checks dates, keywords and attachment types locally. No additional host or storage permission is required.

Build: Node.js 22+, then `npm ci && npm run buildFirefox`. The package is written to build-firefox/.

The source archive contains the build inputs, tests and instructions. Webpack runs scripts/bundles.cjs to generate src/content.js, src/core.js, src/page-bridge.js and src/styles.css. The content script starts with an esbuild 0.25.12 IIFE bundle of src/modules/extension/plugins/pluginLoader.ts. The TypeScript files in each of content/, core/ and page-bridge/ share one scope per bundle. They are joined in the order listed in src/modules/extension/bundles.json and compiled with esbuild. The CSS files follow the same ordering. The build uses no minification or obfuscation. Webpack copies the remaining scripts, HTML and license with LF line endings.

Required host permissions are limited to the forum (forum.exbo.net), its image CDN (forum-cdn.exbo.net) and the short profile code services (dpaste.org, bpa.st, paste.rs). https://*/* and http://*/* are optional_host_permissions: they are never requested at install. Users set background images, banners and GIF avatars from arbitrary image URLs; when a user clicks "pick colours from background", "download" in the image viewer or makes a PNG snapshot of a post and the image cannot be loaded without access, the extension opens permissions.html, which explains why and calls permissions.request() on the user's click.

Profile music and history recording default to off on install and on update if the respective setting is missing. Updates preserve explicit choices. Initial volume is 20%. With profile styling and music enabled, opening a profile or hovering over an author to show a mini-profile can send a track or album URL to SoundCloud (if access is granted) or a video ID to YouTube before the browser allows autoplay. Typing or importing a draft link does not send it to the service. With music enabled, “Загрузить данные” (Load data, SoundCloud), “Предпрослушать” (Preview) and selecting a track from an album the user loaded can trigger requests without publishing the draft.

Under “Профили” (Profiles), “Доступ к SoundCloud” opens permissions.html. On confirmation, permissions.request() uses the existing optional host patterns to request only five HTTPS hosts. These are on.soundcloud.com for short links, soundcloud.com and a-v2.sndcdn.com for the shared client ID (read from script text without execution), api-v2.soundcloud.com for metadata and stream URLs, and wave.sndcdn.com for waveforms. Existing broad access can cover these hosts. The ID is cached locally for one day and stream URLs are reused in memory for up to 90 seconds.

The player loads audio and artwork directly from SoundCloud and its CDN. The extension bundles hls.js and loads it only for HLS playback. It may also embed the w.soundcloud.com widget or the www.youtube.com player. These services and their CDNs see the user's IP address. YouTube needs no extra host permission. Music links and video IDs fall under websiteContent.

Music history stays local and is excluded from browser sync. Full backups include up to 50 entries (track URL, title, username and timestamp). Forum+ warns before replacing or clearing history. Older files without this section preserve the local list. An invalid section cancels the import.

When a user presses "Copy" in the profile editor and the code exceeds 65 characters, the profile design code (image and music links, colours, status text, buttons) is uploaded to dpaste.org (fallback bpa.st). The data_collection_permissions declaration covers profile codes and website content, including the emote names sent to 7TV after opt-in. No analytics, no own server.

To test, open https://forum.exbo.net/. Complete or skip the tour, choose “Только QoL” and apply the preset. Open the F+ panel in the lower right corner. Themes, the panel and topic previews work without an account. True Ignore and reactions require a logged-in forum account.
```

## Исходный код для проверки

В пакете AMO используется код, собранный из TypeScript. Исходники находятся в `src/modules/extension/`. Для проверки распакуйте архив в пустую папку, выполните `npm ci` и `npm run buildFirefox`, затем сравните пути и содержимое файлов внутри ZIP. Время упаковки может различаться.

Для поля «Source code» соберите архив из проверенного тега. Включите исходники, ресурсы расширения, тесты, инструкции и файлы сборки. Графику магазинов, служебные файлы и локальные настройки оставьте за пределами архива. Запустите команду из корня репозитория.

```sh
git -c core.autocrlf=false archive --format=zip -o forum-plus-v1.0.11-source.zip v1.0.11 -- .gitattributes CHROMEWEBSTORE.md FIREFOX-AMO.md LICENSE PRIVACY.md README.md package-lock.json package.json tsconfig.json webpack.config.js assets manifests scripts src tests
```

- [x] TypeScript-исходники модулей получены и встроены в репозиторий.
- [x] Наши правки, сделанные раньше прямо в бандле, в исходниках есть. Сборка из них проверена на живом форуме.

## Перед отправкой

- [ ] Пункты из раздела «Перед отправкой на проверку» в `CHROMEWEBSTORE.md`, они общие.
- [x] Проверка 1.0.11 от 2 января 2027 года командой `web-ext lint -s build-firefox --ignore-files '*.zip'` в `web-ext` 8.10.0. Ошибок нет. Как и в 1.0.10, осталось 32 предупреждения `UNSAFE_VAR_ASSIGNMENT`.
- [x] Проверить ZIP 1.0.11 временной установкой в Firefox 162.0.2 и обновлением с 1.0.10. Проверить мобильный интерфейс в Firefox 162.0.2 на эмуляторе Android 15 в портретной и альбомной ориентации.
- [ ] Собрать архив исходников из проверенного тега командой выше и сравнить результат чистой сборки с пакетом для AMO.
