# Forum Plus

Основа браузерного расширения для форума EXBO. Версия 0.1.0 открывает попап для проверки установки и не запрашивает доступ к страницам.

## Сборка

Нужны Node.js 22 или новее и npm. Зависимостей проекта пока нет.

```sh
npm ci
npm run build
```

- Chrome. На странице `chrome://extensions` включите режим разработчика, нажмите «Загрузить распакованное расширение» и выберите `build/chrome`.
- Firefox 140 и новее. На странице `about:debugging#/runtime/this-firefox` нажмите «Загрузить временное дополнение» и выберите `build/firefox/manifest.json`.

Команды `npm run build:chrome` и `npm run build:firefox` собирают один браузер. Версия и имя берутся из `package.json`. Общие поля манифеста лежат в `manifests/base.json`, настройки Firefox — в `manifests/firefox.json`. Gecko ID `forum-plus@stalcraft-dev-team` предназначен для отдельного дополнения. Его нужно сохранить при последующих обновлениях подписанного дополнения.

Лицензия — Apache-2.0, см. `LICENSE`.
 
