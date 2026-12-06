# Forum+

Расширение для форума EXBO. Добавляет темы оформления, настройку профилей, инструменты редактора, превью обсуждений, просмотр медиа и фильтры ленты. Панель открывается кнопкой F+ на форуме.

## Сборка

Нужны Node.js 22 или новее и npm.

```sh
npm ci
npm run buildAll
```

| Команда | Результат |
| --- | --- |
| `npm run buildChrome` | Распакованное расширение и `forum-plus-v<версия>-chrome.zip` в `build/`. |
| `npm run buildFirefox` | Распакованное расширение и `forum-plus-v<версия>-firefox.zip` в `build-firefox/`. |
| `npm run buildAll` | Обе сборки. |
| `npm test` | Тесты логики `core.js` и мостов. |
| `npm run typecheck` | Проверка типов модулей `plugins/`. |

Команды `npm run build` и `npm run package` также собирают обе версии. Webpack очищает выходную папку выбранного браузера перед сборкой. Обе папки добавлены в `.gitignore`. ZIP-архивы содержат только файлы расширения и лицензию, с `manifest.json` в корне.

В Chrome откройте `chrome://extensions`, включите режим разработчика и выберите папку `build` через «Загрузить распакованное расширение». В Firefox 140+ откройте `about:debugging#/runtime/this-firefox` и загрузите `build-firefox/manifest.json` через «Загрузить временное дополнение».

Имя, версия и описание берутся из `package.json`. Для Firefox можно задать `AMO_ID` в переменных окружения или в локальном `.env`. Без него используется ID из `manifests/firefox.json`. Для обновления опубликованного Forum+ используется ID того же дополнения.

## Структура проекта

- `src/modules/extension/` — исходники расширения:
  - `plugins/*.ts` — модули Quick Reaction, Превью тем, True Ignore и Анонимизация, обычные TypeScript-модули с `import`;
  - `content/`, `core/`, `page-bridge/` — файлы `.ts` с понятными именами. Это не модули: они делят одну область видимости, как куски одного скрипта, поэтому имена из соседних файлов видны без `import`. Порядок файлов задаёт `bundles.json`;
  - `styles/` — файлы `.css` в порядке из `bundles.json`.
- Из них при сборке получаются `src/content.js`, `src/core.js`, `src/page-bridge.js` и `src/styles.css` в пакете. Сборщик — `scripts/bundles.cjs`, его вызывает webpack. Сами эти четыре файла в репозитории не лежат. Новый файл нужно добавить в `bundles.json`.
- `src/background.js`, справка, окно доступа и страница обновлений (`src/pages/`), изображения (`src/icons/`) копируются в пакет как есть.
- `manifests/base.json` содержит общие поля. `manifests/chrome.json` и `manifests/firefox.json` задают различия браузеров. Итоговый манифест генерируется в выходной папке.
- Руководство для разработчика и ИИ-агента (как добавлять функции, что делать после, как собирать и оформлять коммиты) — в [AGENTS.md](AGENTS.md).
- Устройство модулей, форматы кодов и ключи хранилища описаны в `src/modules/extension/DEV_CONTEXT.md`, список файлов — в `FILES_REGISTRY.md` рядом.
- Править нужно исходники в `src/modules/extension/`, не собранные файлы. Исходники хранятся с переводами строк LF (`.gitattributes`), чтобы сборка совпадала байт в байт на любой системе.

Подготовка к публикации: [CHROMEWEBSTORE.md](CHROMEWEBSTORE.md) для Chrome Web Store, [FIREFOX-AMO.md](FIREFOX-AMO.md) для Firefox Add-ons, графика в `store/`. Политика конфиденциальности — [PRIVACY.md](PRIVACY.md).

Лицензия репозитория — Apache-2.0, см. `LICENSE`.
