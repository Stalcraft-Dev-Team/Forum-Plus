// Renders store images from store/raw/*.png and the bundled 7TV picker screenshot.
// Usage: node store/render.cjs   (needs Playwright; set PLAYWRIGHT_PATH if it is not installed here)
// Output: store/screenshots/*.jpg (1280x800), store/promo/*.jpg (440x280, 1400x560).
const fs = require('fs');
const path = require('path');

const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const DIR = __dirname;
const ICON = path.join(DIR, '..', 'src', 'icons', 'icon128.png');

const SHOTS = [
  ['01-themes', 'feed-presets', 'Темы оформления в один клик', 'Готовые темы, свои шаблоны и обмен темой через короткий код'],
  ['02-look', 'feed-look', 'Свой фон и живые эффекты', 'Фото или GIF на фон, градиент, 10 эффектов и десятки шрифтов'],
  ['03-preview', 'feed-preview', 'Превью темы прямо из ленты', 'Первый пост и реакции без перехода в тему'],
  ['04-profile', 'profile-editor', 'Оформление профиля', 'Баннер, GIF-аватар, цвета и кнопки. Видят все, у кого стоит Forum+'],
  ['05-modules', 'feed-modules', 'Модули: True Ignore, реакции, анонимизация', 'Скрывайте людей из ЧС и ставьте реакции в один клик'],
  ['06-features', 'feed-features', 'Удобная лента и сообщения', 'Сворачивание длинных постов, закладки, фильтры и заметки'],
  ['07-search', 'feed-search', 'Поиск по сообщениям', 'Выберите автора, период, ключевые слова и вложения', true],
];

const dataUrl = (file) => 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');

const BASE_CSS = `
  * { margin: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; color: #f3f4ff; overflow: hidden;
    background: radial-gradient(120% 90% at 85% 0%, #3b2a8f 0%, #1a1740 42%, #0d0e1c 100%); }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand img { border-radius: 22%; box-shadow: 0 8px 30px rgba(110, 90, 255, .45); }
  .brand b { font-weight: 700; letter-spacing: .5px; }
`;

function shotHtml(title, sub, img, icon, focusSearch) {
  return `<html><head><style>${BASE_CSS}
    body { width: 1280px; height: 800px; }
    header { position: absolute; left: 64px; right: 64px; top: 40px; display: flex; justify-content: space-between; align-items: flex-start; }
    h1 { font-size: 40px; font-weight: 700; line-height: 1.15; }
    p { margin-top: 10px; font-size: 21px; color: #b9bce0; }
    .brand img { width: 44px; height: 44px; }
    .brand b { font-size: 24px; }
    .shot { position: absolute; left: 80px; top: 168px; width: 1120px; height: 700px; border-radius: 16px;
      background: url(${img}) ${focusSearch ? 'right top / 153%' : 'left top / 101.06%'} auto no-repeat; box-shadow: 0 24px 70px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.08); }
  </style></head><body>
    <header><div><h1>${title}</h1><p>${sub}</p></div><div class="brand"><img src="${icon}"><b>Forum+</b></div></header>
    <div class="shot"></div>
  </body></html>`;
}

function featureHtml(icon, screenshot, title, lead, hint, alt, width = 758) {
  return `<html lang="ru"><head><style>${BASE_CSS}
    body { display: flex; align-items: center; gap: 30px; padding: 0 54px 0 68px; }
    .brand img { width: 52px; height: 52px; }
    .brand b { font-size: 30px; }
    h1 { margin: 56px 0 26px; font-size: 58px; line-height: 1.12; letter-spacing: -1px; }
    p { font-size: 25px; line-height: 1.48; color: #d3d5f0; }
    .hint { margin-top: 40px; font-size: 20px; color: #b9bce0; }
    .shot { width: ${width}px; border-radius: 20px; box-shadow: 0 24px 70px rgba(0,0,0,.5), 0 0 0 1px rgba(255,255,255,.1); }
  </style></head><body>
    <div>
      <div class="brand"><img src="${icon}" alt=""><b>Forum+</b></div>
      <h1>${title}</h1>
      <p>${lead}</p>
      <p class="hint">${hint}</p>
    </div>
    <img class="shot" src="${screenshot}" alt="${alt}">
  </body></html>`;
}

function smallHtml(icon) {
  return `<html><head><style>${BASE_CSS}
    body { width: 440px; height: 280px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
    .brand img { width: 84px; height: 84px; }
    .brand b { font-size: 44px; }
    p { margin-top: 18px; font-size: 19px; color: #c9cbf0; line-height: 1.35; }
  </style></head><body>
    <div class="brand"><img src="${icon}"><b>Forum+</b></div>
    <p>Темы, профили и удобные инструменты<br>для форума EXBO</p>
  </body></html>`;
}

function marqueeHtml(icon, img) {
  return `<html><head><style>${BASE_CSS}
    body { width: 1400px; height: 560px; }
    .left { position: absolute; left: 84px; top: 0; bottom: 0; width: 520px; display: flex; flex-direction: column; justify-content: center; }
    .brand img { width: 88px; height: 88px; }
    .brand b { font-size: 56px; }
    p { margin-top: 24px; font-size: 26px; color: #c9cbf0; line-height: 1.4; }
    .shot { position: absolute; left: 660px; top: 70px; width: 900px; height: 562px; border-radius: 16px;
      background: url(${img}) top left / 101.06% auto no-repeat; box-shadow: 0 24px 70px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.08); }
  </style></head><body>
    <div class="left"><div class="brand"><img src="${icon}"><b>Forum+</b></div>
    <p>Темы оформления, красивые профили, превью тем и True Ignore для форума EXBO</p></div>
    <div class="shot"></div>
  </body></html>`;
}

async function render(browser, html, width, height, file) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // JPEG keeps the files free of an alpha channel, which the Chrome Web Store rejects.
  await page.screenshot({ path: file, type: 'jpeg', quality: 92 });
  await page.close();
  console.log(path.relative(DIR, file));
}

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const icon = dataUrl(ICON);
  for (const [out, raw, title, sub, focusSearch] of SHOTS) {
    await render(browser, shotHtml(title, sub, dataUrl(path.join(DIR, 'raw', raw + '.png')), icon, focusSearch), 1280, 800,
      path.join(DIR, 'screenshots', out + '.jpg'));
  }
  const picker = dataUrl(path.join(DIR, '..', 'src', 'setting-examples', 'seven-tv-picker.png'));
  await render(browser, featureHtml(icon, picker, 'Смайлы 7TV<br>в редакторе',
    'Ищите смайлы по имени.<br>Нажмите звёздочку, чтобы добавить смайл в избранное.',
    'Включите «Смайлы 7TV» в разделе «Сообщения и редактор».', 'Каталог 7TV в редакторе Forum+'),
    1280, 800, path.join(DIR, 'screenshots', '08-seven-tv.jpg'));
  const starter = dataUrl(path.join(DIR, 'raw', 'starter-presets.png'));
  await render(browser, featureHtml(icon, starter, 'Стартовые<br>наборы',
    'Выберите набор с поиском, закладками и превью тем или оставьте свои настройки.',
    'Сменить набор можно в конце повторного обзора. Смайлы 7TV подключаются отдельно.', 'Выбор стартового набора Forum+'),
    1280, 800, path.join(DIR, 'screenshots', '09-starter-presets.jpg'));
  const studio = dataUrl(path.join(DIR, 'raw', 'composer-studio.png'));
  await render(browser, featureHtml(icon, studio, 'Предпросмотр<br>длинных тем',
    'Проверьте заголовки, списки и спойлеры до публикации. Студия сохраняет оформление и после 12 000 символов.',
    'После правки не придётся искать нужный абзац заново.', 'Студия редактора с черновиком на 12 258 символов', 510),
    1280, 800, path.join(DIR, 'screenshots', '10-composer-studio.jpg'));
  await render(browser, smallHtml(icon), 440, 280, path.join(DIR, 'promo', 'small-440x280.jpg'));
  await render(browser, marqueeHtml(icon, dataUrl(path.join(DIR, 'raw', 'feed-look.png'))), 1400, 560,
    path.join(DIR, 'promo', 'marquee-1400x560.jpg'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
