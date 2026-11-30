# Forum+

Расширение для форума EXBO. Добавляет темы оформления, настройку профилей, инструменты редактора, превью обсуждений, просмотр медиа и фильтры ленты. Панель открывается кнопкой F+ на форуме.

## Сборка

Нужны Node.js 22 или новее и npm.

```sh
npm ci
npm run build
npm run package
```

- `npm run build` создаёт распакованные сборки в `build/chrome` и `build/firefox`.
- `npm run package` собирает обе версии и создаёт ZIP-файлы `build/forum-plus-v<версия>-<браузер>.zip`. В корне каждого архива находится `manifest.json`.
- `npm run build:chrome` и `npm run build:firefox` собирают один браузер.

В Chrome откройте `chrome://extensions`, включите режим разработчика и выберите папку `build/chrome` через «Загрузить распакованное расширение». В Firefox 140+ откройте `about:debugging#/runtime/this-firefox` и загрузите `build/firefox/manifest.json` через «Загрузить временное дополнение».

## Структура проекта

- `src/` содержит скрипты и стили. Справка и страница обновлений лежат в `src/pages/`, изображения в `src/icons/`.
- `manifests/base.json` содержит общие поля. `manifests/chrome.json` и `manifests/firefox.json` задают различия браузеров. Имя, версия и описание для манифестов берутся из `package.json`.
- `src/content.js` перенесён в виде существующего JS-бандла. Исходные TypeScript-модули понадобятся для его пересборки.

Текущее состояние подготовки к публикации описано в [CHROMEWEBSTORE.md](CHROMEWEBSTORE.md).

Лицензия репозитория — Apache-2.0, см. `LICENSE`.
 
