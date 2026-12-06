# Forum+ в Firefox Add-ons (AMO)

> Обновлено: 2026-12-06. Сборка 1.0.0. Подробное описание, обоснование прав и графика общие с [CHROMEWEBSTORE.md](CHROMEWEBSTORE.md).

## Пакет

- Файл: `build-firefox/forum-plus-v1.0.0-firefox.zip`, собирается командой `npm run buildFirefox`.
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
- Скриншоты, все 1280×800, по порядку: `store/screenshots/01-themes.jpg` … `06-features.jpg`. AMO принимает больше пяти, поэтому здесь используются все шесть.
- Подписи к скриншотам:

```text
01: Готовые темы, свои шаблоны и обмен темой через короткий код
02: Фото или GIF на фон, градиент и живые эффекты
03: Превью первого поста и реакции прямо из ленты
04: Редактор профиля: баннер, GIF-аватар, цвета и кнопки
05: Модули True Ignore, быстрые реакции и анонимизация
06: Сворачивание длинных постов, закладки, фильтры и заметки
```

## Заметки для ревьюера (Notes to Reviewer)

```text
Forum+ only runs content scripts on https://forum.exbo.net/*.

Build: Node.js 22+, then `npm ci && npm run buildFirefox`. The package is written to build-firefox/.

src/content.js is an esbuild bundle of the TypeScript sources attached as the source code archive (module paths are kept as comments inside the bundle). background.js, core.js and page-bridge.js are hand-written and not transpiled.

Required host permissions are limited to the forum (forum.exbo.net), its image CDN (forum-cdn.exbo.net) and the short profile code services (dpaste.org, bpa.st, paste.rs). https://*/* and http://*/* are optional_host_permissions: they are never requested at install. Users set background images, banners and GIF avatars from arbitrary image URLs; when a user clicks "pick colours from background", "download" in the image viewer or makes a PNG snapshot of a post and the image cannot be loaded without access, the extension opens permissions.html, which explains why and calls permissions.request() on the user's click. The access is used only to fetch images by URL.

Data transmission: only when the user presses "Copy" in the profile editor and the code exceeds 65 characters, the profile design code (image links, colours, status text, buttons) is uploaded to dpaste.org (fallback bpa.st). This is declared in data_collection_permissions. No analytics, no own server.

To test, open https://forum.exbo.net/ and click the F+ button in the lower right corner. Themes, the panel and topic previews work without an account; True Ignore and reactions need a logged-in forum account.
```

## Исходный код для проверки

AMO требует исходники, если код в пакете собран транспилятором или сборщиком. `src/content.js` — бандл из TypeScript-модулей, поэтому без них Mozilla отклонит дополнение.

- [ ] Получить у ArtiMns исходные TypeScript-модули и конфиг их сборки.
- [ ] Проверить, что из них собирается тот же `src/content.js`, включая правки, внесённые прямо в бандл.
- [ ] Упаковать исходники в отдельный ZIP с инструкцией сборки. `node_modules`, `build*` и `.env` в архив не класть.

## Перед отправкой

- [ ] Пункты из раздела «Перед отправкой на проверку» в `CHROMEWEBSTORE.md`, они общие.
- [ ] Прогнать `npx web-ext lint -s build-firefox`. Последняя проверка дала 0 ошибок и 27 предупреждений `UNSAFE_VAR_ASSIGNMENT` (присвоение `innerHTML`). Предупреждения не блокируют, но ревьюер может попросить объяснения.
- [ ] Проверить сборку в Firefox 140+ через `about:debugging`.
