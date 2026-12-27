# Материалы для магазинов

Графика для Chrome Web Store и Firefox Add-ons. Тексты карточек — в [CHROMEWEBSTORE.md](../CHROMEWEBSTORE.md) и [FIREFOX-AMO.md](../FIREFOX-AMO.md). В пакет расширения эта папка не попадает.

| Папка | Что внутри |
| --- | --- |
| `raw/` | Исходные снимки форума 1440×900 с Forum+. Сняты с включённой анонимизацией, ник автора скрыт. |
| `screenshots/` | Скриншоты для карточек, 1280×800 JPEG. |
| `promo/` | Промо-баннеры Chrome Web Store: 440×280 и 1400×560. |
| `render.cjs` | Собирает `screenshots/` и `promo/` из исходных снимков и иконки. |

## Пересборка

Нужен Playwright с Chromium. Подписи к снимкам 01–07 заданы в массиве `SHOTS` в `render.cjs`. Для `08-seven-tv.jpg` функция `sevenTvHtml` использует [снимок каталога 7TV](../src/setting-examples/seven-tv-picker.png) из справки.

```sh
npx playwright install chromium
node store/render.cjs
```

Если Playwright установлен в другом месте, укажите путь к модулю в `PLAYWRIGHT_PATH`, а к браузеру — в `CHROMIUM_PATH`.

## Новые снимки

Снимать при окне 1440×900 и с включённым модулем «Сталкерская анонимизация». Перед съёмкой скрыть свой ник в шапке и темы, где видны чужие ники в тексте, например бан-листы. Файл в `raw/` сохранять под тем же именем, затем пересобрать графику.
