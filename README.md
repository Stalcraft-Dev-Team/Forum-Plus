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

Команды `npm run build` и `npm run package` также собирают обе версии. Webpack очищает выходную папку выбранного браузера перед сборкой. Обе папки добавлены в `.gitignore`. ZIP-архивы содержат только файлы расширения и лицензию, с `manifest.json` в корне.

В Chrome откройте `chrome://extensions`, включите режим разработчика и выберите папку `build` через «Загрузить распакованное расширение». В Firefox 140+ откройте `about:debugging#/runtime/this-firefox` и загрузите `build-firefox/manifest.json` через «Загрузить временное дополнение».

Имя, версия и описание берутся из `package.json`. Для Firefox можно задать `AMO_ID` в переменных окружения или в локальном `.env`. Без него используется ID из `manifests/firefox.json`. Для обновления опубликованного Forum+ используется ID того же дополнения.

## Структура проекта

- `src/` содержит скрипты и стили. Справка и страница обновлений лежат в `src/pages/`, изображения в `src/icons/`.
- `manifests/base.json` содержит общие поля. `manifests/chrome.json` и `manifests/firefox.json` задают различия браузеров. Итоговый манифест генерируется в выходной папке.
- `src/content.js` перенесён в виде существующего JS-бандла. Webpack копирует его в пакет. Исходные TypeScript-модули понадобятся для пересборки самого бандла.

Подготовка к публикации: [CHROMEWEBSTORE.md](CHROMEWEBSTORE.md) для Chrome Web Store, [FIREFOX-AMO.md](FIREFOX-AMO.md) для Firefox Add-ons, графика в `store/`. Политика конфиденциальности — [PRIVACY.md](PRIVACY.md).

Лицензия репозитория — Apache-2.0, см. `LICENSE`.
