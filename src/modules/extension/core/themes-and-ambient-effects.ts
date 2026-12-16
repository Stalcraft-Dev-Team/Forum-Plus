// @ts-nocheck
// Темы расширения, новогодняя тема, эффекты окружения (`EXTENSION_THEMES`, `AMBIENT_EFFECTS`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var EXTENSION_THEMES = [
  { id: 'classic', name: 'Классика', desc: 'Тёмно-фиолетовое матовое стекло', swatches: ['#181622', '#5865f2', '#818cf8'] },
  { id: 'midnight', name: 'Кибер-HUD', desc: 'Сканлайн-сетка и циан-неон', swatches: ['#081020', '#0284c7', '#38bdf8'] },
  { id: 'graphite', name: 'Карбон и янтарь', desc: 'Индустриальный карбон и золото', swatches: ['#161618', '#d97706', '#fbbf24'] },
  { id: 'light', name: 'Фарфор', desc: 'Чистое светлое стекло', swatches: ['#f4f7fb', '#2563eb', '#0f172a'] },
  { id: 'newyear', name: 'Новогодняя', desc: 'Снег на панели, гирлянда и ель', swatches: ['#0e231f', '#dc2626', '#fbbf24'] },
  { id: 'sakura', name: 'Сакура', desc: 'Цветущий шёлк и нежный румянец', swatches: ['#22111d', '#ec4899', '#f9a8d4'] },
  { id: 'zone', name: 'Зона', desc: 'Тактический биотоксичный металл', swatches: ['#0b1610', '#16a34a', '#4ade80'] },
  { id: 'sunset', name: 'Закат', desc: 'Тёплый гранат и янтарный блеск', swatches: ['#24121b', '#f97316', '#fb7185'] },
  { id: 'cyberpunk', name: 'Киберпанк', desc: 'Неоновые углы и сетка будущего', swatches: ['#0b0714', '#f43f5e', '#22d3ee'] },
  { id: 'stalzone', name: 'STALZONE', desc: 'Хвойная тьма, белый акцент и мягкие скругления', swatches: ['#0f1512', '#ffffff', '#9ccf8f'] }
];

var NEW_YEAR_FORUM_THEME = {
  bg: '#09151a',
  surface: '#11242d',
  text: '#eef8ff',
  accent: '#38bdf8',
  header: '#081217',
  control: '#1a3441',
  border: '#274d60',
  muted: '#93b8ce'
};

var NEW_YEAR_GRADIENT = {
  enabled: true,
  color: '#221538',
  angle: 145,
  intensity: 76
};

var AMBIENT_EFFECTS = [
  { id: 'none', label: 'Выключено' },
  { id: 'liquid-glass', label: 'Жидкое стекло', loadHint: 'Высокая нагрузка на GPU' },
  { id: 'sakura', label: 'Сакура' },
  { id: 'snow', label: 'Снегопад' },
  { id: 'fireflies', label: 'Светлячки' },
  { id: 'aurora', label: 'Северное сияние' },
  { id: 'rain', label: 'Дождь', loadHint: 'Высокая нагрузка на CPU и GPU' },
  { id: 'sparks', label: 'Тёплые искры' },
  { id: 'stars', label: 'Звёздное небо' },
  { id: 'leaves', label: 'Листопад' },
  { id: 'bubbles', label: 'Пузырьки' }
];
