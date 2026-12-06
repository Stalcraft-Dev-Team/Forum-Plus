// @ts-nocheck
// Состояние панели, встроенные темы и помощники (`getTheme`, `setStatus`, `saveStorage`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

document.documentElement.append(launch, panel, fontPreviewPopup, fontCatalogModal, bookmarksFeedModal, galleryModal, layoutEditorModal, profileEditorModal, hoverCard, notePopover);

var fields = panel.querySelector('[data-fields]');
var labels = {
  bg: 'Фон страницы',
  surface: 'Карточки',
  header: 'Шапка форума',
  control: 'Кнопки и поля',
  text: 'Основной текст',
  muted: 'Второстепенный текст',
  border: 'Границы',
  accent: 'Акцент'
};

var undoStack = [];
var saveTimer = null;
var primaryTabOrder = ['colors', 'presets', 'look', 'features', 'settings'];
var tabOrder = ['modules', 'colors', 'presets', 'look', 'features', 'settings', 'profiles', 'bookmarks', 'history', 'notes', 'stats'];
var activeTab = 'modules';

var builtins = [
  {
    name: 'Полуночный индиго',
    theme: { bg: '#131722', surface: '#1b2232', text: '#e2e8f0', accent: '#818cf8', header: '#10131d', control: '#252d40', border: '#30394b', muted: '#94a3b8' },
    gradient: { enabled: true, color: '#30234f', angle: 135, intensity: 72 }
  },
  {
    name: 'Изумруд',
    theme: { bg: '#101b19', surface: '#192a25', text: '#e1f3eb', accent: '#34d399', header: '#0c1513', control: '#22382f', border: '#2b493e', muted: '#91b5a7' },
    gradient: { enabled: true, color: '#1b4439', angle: 120, intensity: 68 }
  },
  {
    name: 'Графит и янтарь',
    theme: { bg: '#191919', surface: '#252525', text: '#f0ece4', accent: '#f59e0b', header: '#141414', control: '#303030', border: '#45413a', muted: '#aaa49a' },
    gradient: { enabled: true, color: '#49331c', angle: 135, intensity: 62 }
  },
  {
    name: 'Ледяной',
    theme: { bg: '#101b2a', surface: '#1c2b3d', text: '#e6f4ff', accent: '#38bdf8', header: '#0b1420', control: '#263b50', border: '#344d64', muted: '#91aabd' },
    gradient: { enabled: true, color: '#183e57', angle: 145, intensity: 70 }
  },
  {
    name: 'Сливовый неон',
    theme: { bg: '#21121d', surface: '#2b1727', text: '#c2c2c2', accent: '#af74a0', header: '#351d30', control: '#22111e', border: '#76416c', muted: '#806f6f' },
    gradient: { enabled: false, color: '#a64fc7', angle: 90, intensity: 100 }
  },
  {
    name: 'Светлый день',
    theme: { bg: '#eef2f7', surface: '#ffffff', text: '#171c26', accent: '#2563eb', header: '#f8fafc', control: '#e2e8f0', border: '#cbd5e1', muted: '#64748b' },
    gradient: { enabled: true, color: '#dbeafe', angle: 150, intensity: 55 }
  }
];

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function getTheme() {
  return core.normalizeCustomTheme(settings.customTheme);
}

function setStatus(msg) {
  var node = panel.querySelector('[data-status]');
  if (node) {
    node.textContent = msg;
  }
}

function saveStorage() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(function () {
    var payload = {
      [SETTINGS_KEY]: settings,
      [GRADIENT_KEY]: gradient,
      [PRESET_KEY]: presets.slice(0, 5)
    };
    safeStorageSet(payload, 'local');
    if (settings.ui.cloudSyncEnabled) {
      var syncSettings = clone(settings);
      if (syncSettings.ui && typeof syncSettings.ui.bgImageUrl === 'string' && syncSettings.ui.bgImageUrl.indexOf('data:') === 0 && syncSettings.ui.bgImageUrl.length > 4096) {
        syncSettings.ui.bgImageUrl = '';
        syncSettings.ui.bgImageEnabled = false;
      }
      safeStorageSet({
        [SETTINGS_KEY]: syncSettings,
        [GRADIENT_KEY]: gradient,
        [PRESET_KEY]: presets.slice(0, 5)
      }, 'sync');
    }
  }, 120);
}

function syncContrastIndicator() {
  var pill = panel.querySelector('[data-contrast-pill]');
  var sub = panel.querySelector('[data-contrast-sub]');
  if (!pill || !sub) {
    return;
  }
  var palette = settings.forumTheme === 'custom' ? getTheme() : core.DEFAULT_CUSTOM_THEME;
  var info = core.getThemeContrastSummary(palette);
  pill.classList.remove('is-aaa', 'is-aa', 'is-low');
  if (info.level === 'AAA') {
    pill.classList.add('is-aaa');
    pill.textContent = 'AAA · ' + info.minMain.toFixed(1) + ':1';
  } else if (info.level === 'AA') {
    pill.classList.add('is-aa');
    pill.textContent = 'AA · ' + info.minMain.toFixed(1) + ':1';
  } else {
    pill.classList.add('is-low');
    pill.textContent = 'Низкий · ' + info.minMain.toFixed(1) + ':1';
  }
  sub.textContent =
    'Карточка: ' + info.cardRatio.toFixed(1) + ':1 · ' +
    'Фон: ' + info.bgRatio.toFixed(1) + ':1 · ' +
    'Втор.: ' + info.mutedRatio.toFixed(1) + ':1';
}
