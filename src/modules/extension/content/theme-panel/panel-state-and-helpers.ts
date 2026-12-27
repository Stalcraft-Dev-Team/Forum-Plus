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
var tabOrder = ['appearance', 'features', 'settings', 'profiles', 'bookmarks', 'history', 'notes', 'stats'];
var activeTab = 'appearance';

var builtins = [
  {
    name: 'Лавандовое утро',
    theme: { bg: '#eee9fa', surface: '#faf7ff', text: '#272034', accent: '#613a96', header: '#f2ebff', control: '#e8def6', border: '#cbbce0', muted: '#5d506f' },
    gradient: { enabled: true, color: '#dac9f4', angle: 150, intensity: 65 }
  },
  {
    name: 'Мятный туман',
    theme: { bg: '#e7f4ee', surface: '#f6fdf9', text: '#142d25', accent: '#14654d', header: '#eaf8f0', control: '#d9eee3', border: '#afcdbd', muted: '#426354' },
    gradient: { enabled: true, color: '#cae9dd', angle: 135, intensity: 62 }
  },
  {
    name: 'Персиковый крем',
    theme: { bg: '#f9ece4', surface: '#fff8f2', text: '#38231e', accent: '#8c412d', header: '#fff1e8', control: '#f3dfd1', border: '#dfbaa6', muted: '#724e43' },
    gradient: { enabled: true, color: '#f3cdb9', angle: 155, intensity: 60 }
  },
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
  },
  {
    name: 'Кобальтовый импульс',
    theme: { bg: '#101736', surface: '#192756', text: '#f1f5ff', accent: '#88b8ff', header: '#14204b', control: '#23366b', border: '#3e5593', muted: '#b6c7f0' },
    gradient: { enabled: true, color: '#263568', angle: 140, intensity: 72 }
  },
  {
    name: 'Малиновая вспышка',
    theme: { bg: '#240f24', surface: '#371633', text: '#fff0fb', accent: '#ff85c6', header: '#2d112b', control: '#4d1e44', border: '#783264', muted: '#e1aacb' },
    gradient: { enabled: true, color: '#5d1b51', angle: 125, intensity: 70 }
  },
  {
    name: 'Кислотный лайм',
    theme: { bg: '#142011', surface: '#202d13', text: '#f4fbde', accent: '#c5f545', header: '#182312', control: '#2c3a17', border: '#52662a', muted: '#bdd29e' },
    gradient: { enabled: true, color: '#364914', angle: 140, intensity: 66 }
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

function saveStorage(noteKey, options) {
  var payload = { [SETTINGS_KEY]: settings };
  if (!noteKey) {
    if (!options?.keepGradient) payload[GRADIENT_KEY] = gradient;
    if (options?.presetBase) payload[PRESET_KEY] = presets.slice(0, 5);
  }
  return savePanelStorage(payload, options?.onError, Object.assign({ noteKey: noteKey }, options));
}

function savePanelStorage(payload, onError, options) {
  return safeStorageSet(payload, 'local', undefined, onError, options);
}

var cloudSyncProgress = 'Сохраняем настройки для синхронизации…';
showCloudStatusHook = function (message) {
  var hint = panel.querySelector('[data-cloud-status]');
  var status = panel.querySelector('[data-status]');
  var previous = hint?.textContent;
  if (hint) {
    hint.hidden = !message;
    hint.textContent = message;
  }
  if (message) setStatus(message);
  else if (previous && status?.textContent === previous) setStatus('Настройки обновлены');
};

// Ответ о применении набора может прийти уже после более свежей записи.
var latestCloudSaveTimestamp = 0;
// Синхронизируем только подтверждённую локальную запись, включая быстрые
// переключатели вне панели. Шаблоны и избранное остаются в этом браузере.
scheduleCloudSaveHook = function (stored) {
  var timestamp = stored.storageUpdatedAt;
  if (timestamp < latestCloudSaveTimestamp) return;
  latestCloudSaveTimestamp = timestamp;
  var cloudRevision = cloudSaveRevision;
  // У следующей правки уже может быть предварительная метка. Только её
  // успешная запись заменит этот таймер, а при отказе отправим сохранённое.
  clearTimeout(saveTimer);
  if (!stored.ui.cloudSyncEnabled) {
    showCloudStatusHook('');
    return;
  }
  saveTimer = setTimeout(async function () {
    if (pendingLocalSettingsWrite) await pendingLocalSettingsWrite;
    if (!stored.cloudWriteId) return;
    var storage = getExtensionStorage('local');
    function stillCurrent(current) {
      return current?.ui?.cloudSyncEnabled === true && current.cloudWriteId === stored.cloudWriteId &&
        getSettingsStorageTimestamp(current) === timestamp;
    }
    var tooLarge = false;
    var sending, synced;
    try {
      // Начинаем отправку только после проверки согласия под блокировкой.
      // Ответ sync ждём уже без неё, чтобы не задерживать локальные правки.
      await withLocalSettingsLock(storage, function (current, local) {
        if (cloudRevision !== cloudSaveRevision || !stillCurrent(current) || local[CLOUD_ACK_KEY] === stored.cloudWriteId) return;
        sending = safeStorageSet(buildCloudSyncPayload(local), 'sync', timestamp, function (error) {
          tooLarge = /QUOTA_BYTES_PER_ITEM/i.test(String(error));
        });
      }, [GRADIENT_KEY, PRESET_KEY, CLOUD_ACK_KEY]);
      if (!sending) return;
      synced = await sending;
      if (pendingLocalSettingsWrite) await pendingLocalSettingsWrite;
      if (synced) {
        synced = await withLocalSettingsLock(storage, function (current) {
          if (!stillCurrent(current)) return;
          return safeStorageSet({ [CLOUD_ACK_KEY]: stored.cloudWriteId }, 'local', undefined, function () {});
        });
        if (synced === undefined) return;
      }
    } catch (_error) {
      synced = false;
    }
    if (timestamp !== settingsStorageUpdatedAt) return;
    if (!synced) {
      showCloudStatusHook(tooLarge
        ? 'Сохранено только на этом устройстве. Для синхронизации превышен лимит размера записи браузера.'
        : 'Изменения сохранены здесь. Синхронизацию подтвердить не удалось. Повторите сохранение позже.');
      return;
    }
    showCloudStatusHook('');
    if (panel.querySelector('[data-status]')?.textContent === cloudSyncProgress) setStatus('Настройки переданы браузеру для синхронизации');
  }, 120);
};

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
