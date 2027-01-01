// @ts-nocheck
// Доступ к `chrome.storage` с защитой от недоступного контекста (`safeStorageGet`, `safeStorageSet`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var pendingLocalSettingsWrite = null;
var pendingLocalOnlyWrite = null;
// До onChanged может завершиться ещё одна запись. Её отказ не отменяет предыдущую.
var pendingMusicWrites = new Map();
var pendingVolumeConfirmations = new Map();
// Настройки, шаблоны и избранное пишутся разными очередями. Для экспорта
// учитываем операции с момента нажатия кнопки сохранения до подтверждения.
var pendingBackupWrites = new Set();
function trackBackupWrite(saving) {
  pendingBackupWrites.add(saving);
  function done() { pendingBackupWrites.delete(saving); }
  saving.then(done, done);
  return saving;
}

var pendingPanelBase = null;
var confirmedPanelBase = null;
var panelAppearanceUpdatedAt = 0;
var pendingSevenTvChoice = null;
var sevenTvConsentRevision = 0;
var cloudSaveRevision = 0;
var scheduleCloudSaveHook = null;
var showCloudStatusHook = null;

function showStorageUnavailable() {
  extensionStorageUnavailable = true;
  var status = document.querySelector('#exbo-qr-theme-panel [data-status]');
  if (status) {
    status.textContent = 'Расширение было перезапущено. Обновите страницу форума.';
  }
}

function getExtensionStorage(areaName) {
  var area = areaName === 'sync' ? 'sync' : 'local';
  try {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id ||
        !chrome.storage || !chrome.storage[area]) {
      return null;
    }
    return chrome.storage[area];
  } catch (_error) {
    return null;
  }
}

function safeStorageGet(keys, areaName) {
  var storage = getExtensionStorage(areaName);
  if (!storage) {
    if (areaName !== 'sync') {
      showStorageUnavailable();
    }
    return Promise.resolve(null);
  }
  try {
    return Promise.resolve(storage.get(keys)).catch(function () {
      if (areaName !== 'sync') {
        showStorageUnavailable();
      }
      return null;
    });
  } catch (_error) {
    if (areaName !== 'sync') {
      showStorageUnavailable();
    }
    return Promise.resolve(null);
  }
}

function getSettingsStorageTimestamp(storedSettings) {
  var timestamp = storedSettings && storedSettings.storageUpdatedAt;
  return Number.isSafeInteger(timestamp) && timestamp > 0 ? timestamp : 0;
}

// При разрыве очереди ещё может работать прямое чтение storage.local.
// Не применяем ответ, устаревший из-за отзыва 7TV или другой записи.
async function recoverPanelSnapshot(keys, stillCurrent) {
  for (var attempt = 0; attempt < 3; attempt++) {
    var revision = sevenTvConsentRevision;
    var snapshot = await safeStorageGet(keys, 'local');
    if (!snapshot || (stillCurrent && !stillCurrent())) return null;
    if (revision === sevenTvConsentRevision) return snapshot;
  }
  return null;
}

// Подтверждённая запись может первой сообщить об отзыве в соседней вкладке.
// Её собственное событие не обязано повторно отрисовывать панель.
function applyStoredConsents(sevenTvEnabled, cloudSyncEnabled) {
  sevenTvConsentRevision++;
  var sevenTvChanged = settings.ui.sevenTvEnabled !== sevenTvEnabled;
  if (!sevenTvChanged && settings.ui.cloudSyncEnabled === cloudSyncEnabled) return;
  settings.ui.sevenTvEnabled = sevenTvEnabled;
  settings.ui.cloudSyncEnabled = cloudSyncEnabled;
  if (sevenTvChanged) {
    syncForumThemeRoot();
    applyPostEnhancements(true);
  }
  if (typeof syncPanelUiAfterSyncHook === 'function') syncPanelUiAfterSyncHook();
}

// Несколько групп редактора делят один массив порядка. Меняем только
// позиции своей группы, в том числе при повторном применении под блокировкой.
function applyLayoutGroupOrder(current, items, order) {
  var index = 0;
  return current.map(function (id) { return items.includes(id) ? order[index++] : id; });
}

// Видимость каждой кнопки меняется независимо, даже внутри одной группы.
function mergeQueuedLayout(before, edited, current, orderGroup) {
  var layout = mergeQueuedSettings(before, edited, current);
  if (orderGroup && layout[orderGroup.key] !== current[orderGroup.key]) {
    layout[orderGroup.key] = applyLayoutGroupOrder(current[orderGroup.key], orderGroup.items, orderGroup.order);
  }
  Object.keys(edited).forEach(function (key) {
    if (!key.endsWith('Hidden') || layout[key] === current[key]) return;
    var hidden = new Set(current[key]);
    before[key].forEach(function (id) { if (!edited[key].includes(id)) hidden.delete(id); });
    edited[key].forEach(function (id) { if (!before[key].includes(id)) hidden.add(id); });
    layout[key] = Array.from(hidden);
  });
  return core.normalizePanelLayout(layout);
}

// Переносим на свежую копию только изменённые в этой вкладке поля.
function mergeQueuedSettings(before, edited, current, orderGroup) {
  var merged = Object.assign({}, current);
  Object.keys(edited).forEach(function (key) {
    var value = edited[key];
    if (key === 'ui' || key === 'customTheme') {
      merged[key] = mergeQueuedSettings(before[key], value, current?.[key], orderGroup);
    } else if (value !== before[key] && safeJsonSignature(value) !== safeJsonSignature(before[key])) {
      merged[key] = key === 'panelLayout' ? mergeQueuedLayout(before[key], value, current[key], orderGroup) : value;
    }
  });
  return merged;
}

// Локальная картинка может занимать несколько мегабайт. Первую или новую
// картинку проверяет ядро. Уже проверенную строку сравниваем отдельно,
// чтобы при каждом движении ползунка не сканировать её и не копировать в JSON.
function withoutPanelBackground(source) {
  return Object.assign({}, source, { ui: Object.assign({}, source.ui, { bgImageUrl: '' }) });
}

function normalizePanelSettings(source) {
  var image = source?.ui?.bgImageUrl;
  if (!image || image !== confirmedPanelBase?.settings.ui.bgImageUrl) return core.normalizeSettings(source);
  var normalized = core.normalizeSettings(withoutPanelBackground(source));
  normalized.ui.bgImageUrl = image;
  return normalized;
}

function capturePanelBase(source, local) {
  return {
    settings: normalizePanelSettings(source),
    gradient: core.normalizeGradient(local ? local[GRADIENT_KEY] : gradient),
    // Редактор перед правкой копирует массив, поэтому снимок можно хранить по ссылке.
    presets: local ? local[PRESET_KEY] || [] : presets,
    timestamp: local ? getSettingsStorageTimestamp(local[SETTINGS_KEY]) : settingsStorageUpdatedAt
  };
}

// Ответ фона и onChanged могут приходить в разном порядке. Учитываем
// первое подтверждение движения. Старые ответы не откатывают новое значение.
function confirmProfileVolume(writeId) {
  if (!pendingVolumeConfirmations.has(writeId)) return;
  var volume = pendingVolumeConfirmations.get(writeId);
  for (var id of pendingVolumeConfirmations.keys()) {
    pendingVolumeConfirmations.delete(id);
    if (id === writeId) break;
  }
  if (!confirmedPanelBase || !Number.isInteger(volume) || volume < 0 || volume > 100) return;
  var current = confirmedPanelBase.settings;
  if (current.ui.profileMusicVolume === volume) return;
  confirmedPanelBase = Object.assign({}, confirmedPanelBase, {
    settings: Object.assign({}, current, {
      ui: Object.assign({}, current.ui, { profileMusicVolume: volume })
    })
  });
}

// Новое имя видно сразу, но до подтверждения записи это ещё не сохранённый
// шаблон. Сравнение по содержимому не отличит его от совпадения в другой вкладке.
var unconfirmedPanelPresets = new WeakSet();

// После сдвига слотов одинаковые шаблоны невозможно однозначно различить.
function findPanelPresetSlot(before, fresh, index) {
  if (!before[index]) return -1;
  var oldKeys = before.map(safeJsonSignature);
  var key = oldKeys[index];
  if (oldKeys.indexOf(key) !== oldKeys.lastIndexOf(key)) return -1;
  var newKeys = fresh.map(safeJsonSignature);
  var found = newKeys.indexOf(key);
  return found === newKeys.lastIndexOf(key) ? found : -1;
}

// Слот нельзя определять только по номеру: соседняя вкладка могла удалить
// или заменить шаблон. Добавление продолжаем с конца актуального списка.
function mergeQueuedPresets(before, edited, current, index) {
  var fresh = core.normalizePresetsArray(current);
  if (safeJsonSignature(fresh) === safeJsonSignature(before)) return edited;
  if (index === before.length && fresh.length < 5) {
    fresh.push(edited[index]);
  } else if (findPanelPresetSlot(before, fresh, index) === index) {
    if (edited.length < before.length) fresh.splice(index, 1);
    else fresh[index] = edited[index];
  } else {
    throw new Error('Presets changed');
  }
  return fresh;
}

// После удаления в другой вкладке тот же номер может указывать на чужую
// тему. Если прежний шаблон больше нельзя определить, снимаем выделение.
function replacePanelPresets(savedPresets) {
  if (selectedPreset >= 0) {
    var before = core.normalizePresetsArray(presets);
    if (safeJsonSignature(before) !== safeJsonSignature(savedPresets)) {
      selectedPreset = findPanelPresetSlot(before, savedPresets, selectedPreset);
    }
  }
  presets = savedPresets;
  // Отдельное событие списка может прийти без обновления настроек.
  if (confirmedPanelBase) confirmedPanelBase.presets = savedPresets;
}

// Событие предыдущей ревизии панель пропустит. Берём оформление из той же
// копии, на которой сохранили заметку или следующую за ней правку.
function applyStoredPanelSettings(stored, local, deferPresetRestore) {
  panelAppearanceUpdatedAt = getSettingsStorageTimestamp(stored);
  var merged = normalizePanelSettings(stored);
  merged.enabled = true;
  var savedGradient = core.normalizeGradient(local[GRADIENT_KEY]);
  // При отказе редактор сам восстановит список и выбор по исходному шаблону.
  // Неподтверждённое имя может совпасть с чужим шаблоном в свежей копии.
  var savedPresets = deferPresetRestore ? presets : core.normalizePresetsArray(local[PRESET_KEY]);
  // Снимок для следующей правки не должен изменяться вместе с полями панели.
  confirmedPanelBase = capturePanelBase(merged, local);
  var unchanged = merged.ui.bgImageUrl === settings.ui.bgImageUrl &&
      safeJsonSignature(withoutPanelBackground(merged)) === safeJsonSignature(withoutPanelBackground(settings)) &&
      safeJsonSignature(savedGradient) === safeJsonSignature(gradient) &&
      safeJsonSignature(savedPresets) === safeJsonSignature(presets);
  // Даже совпавшие данные теперь подтверждены хранилищем. При отказе
  // записи заметки или шаблона нельзя откатывать их к старой копии.
  settings = merged;
  if (unchanged) {
    presets = savedPresets;
    return;
  }
  gradient = savedGradient;
  if (!deferPresetRestore) replacePanelPresets(savedPresets);
  refreshStoredPanel();
}

function refreshStoredPanel() {
  syncForumThemeRoot();
  if (typeof syncPanelUiAfterSyncHook === 'function') syncPanelUiAfterSyncHook();
  applyPostEnhancements(true);
}

// При автоматическом восстановлении сохраняем местные согласия и громкость,
// включая нулевую. Ручной импорт из файла подтверждается отдельно.
var LOCAL_ONLY_UI_KEYS = ['sevenTvEnabled', 'profileMusicEnabled', 'profileMusicHistory', 'profileMusicVolume'];
function applyLocalUiForCloudRestore(ui, localUi) {
  LOCAL_ONLY_UI_KEYS.forEach(function (key) { ui[key] = localUi[key]; });
}

// Для проверки старой записи и для отправки нужен один и тот же набор полей.
function buildCloudSyncPayload(local) {
  var stored = local[SETTINGS_KEY];
  var ui = Object.assign({}, stored.ui);
  var syncSettings = Object.assign({}, stored, { ui: ui });
  delete syncSettings.cloudWriteId;
  LOCAL_ONLY_UI_KEYS.forEach(function (key) { delete ui[key]; });
  if (core.isLocalFontId(ui.postFontFamily)) ui.postFontFamily = 'system';
  if (typeof ui.bgImageUrl === 'string' && ui.bgImageUrl.length > 4096 && ui.bgImageUrl.indexOf('data:') === 0) {
    ui.bgImageUrl = '';
    ui.bgImageEnabled = false;
  }
  return {
    [SETTINGS_KEY]: syncSettings,
    [GRADIENT_KEY]: local[GRADIENT_KEY] || core.normalizeGradient(null),
    [PRESET_KEY]: local[PRESET_KEY] || []
  };
}

function isCloudPayloadTooLarge(payload, storage) {
  // Firefox применяет квоту storage.sync, но может не публиковать константу.
  // https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/sync
  var reported = storage?.QUOTA_BYTES_PER_ITEM;
  var limit = Number.isSafeInteger(reported) && reported > 0 ? reported : 8192;
  var encoder = new TextEncoder();
  return Object.keys(payload).some(function (key) {
    return encoder.encode(key + JSON.stringify(payload[key])).length > limit;
  });
}

function prepareStorageWritePayload(values, areaName, settingsTimestamp) {
  var payload = Object.assign({}, values);
  if (payload[SETTINGS_KEY]) {
    var timestamp = settingsTimestamp ?? Math.max(Date.now(), settingsStorageUpdatedAt + 1);
    payload[SETTINGS_KEY] = Object.assign({}, payload[SETTINGS_KEY], { storageUpdatedAt: timestamp });
  }
  var writeMeta = markSelfStorageWrite(payload, areaName, settingsTimestamp);
  if (writeMeta) payload[WRITE_META_KEY] = writeMeta;
  return payload;
}

// Все вкладки сохраняют согласие в том же объекте, что и остальные настройки.
// Между последней проверкой и set другая вкладка не должна успеть его отозвать.
async function withLocalSettingsLock(storage, write, extraKeys, lock) {
  var port = chrome.runtime.connect({ name: 'FP_EDIT_SETTINGS' });
  lock = lock || {};
  try {
    var ready = await new Promise(function (resolve) {
      port.onMessage.addListener(function (value) { resolve(value === true); });
      port.onDisconnect.addListener(function () {
        lock.disconnected = true;
        void chrome.runtime.lastError;
        resolve(false);
      });
    });
    if (!ready) throw new Error('Settings queue closed');
    // При обрыве порта предыдущей правки очередь может освободиться до конца set.
    if (lock.previousWrite) await lock.previousWrite;
    var local = await storage.get([SETTINGS_KEY].concat(extraKeys || []));
    if (lock.disconnected || !local) throw new Error('Settings unavailable');
    return await write(local[SETTINGS_KEY], local);
  } finally {
    if (!lock.disconnected) port.disconnect();
  }
}

function safeStorageSet(values, areaName, settingsTimestamp, onError, options) {
  var localEdit = areaName !== 'sync' && values[SETTINGS_KEY] && settingsTimestamp === undefined;
  // Вкладка могла ещё не получить onChanged. Базой служит последний
  // подтверждённый снимок либо предыдущая правка из той же очереди.
  var queuedBase = localEdit && !options?.reset && !options?.importing && (pendingPanelBase || confirmedPanelBase);
  var explicitEdit = options?.replaceTheme || options?.activateCustomTheme || options?.themeUi || options?.presetBase || options?.editList || options?.localMusicKey;
  if (localEdit && (options?.noteKey || options?.reset || queuedBase || explicitEdit)) {
    // Пока сброс не подтверждён, пользователь ещё видит прежние настройки.
    pendingPanelBase = capturePanelBase(options?.reset ? settings : values[SETTINGS_KEY]);
    // У темы есть явный список полей. Даже без очереди заметки остальные
    // параметры и список шаблонов берём из хранилища под блокировкой.
    if (explicitEdit && !queuedBase) queuedBase = pendingPanelBase;
    if (queuedBase && !options?.noteKey && typeof options?.cloudChoice !== 'boolean') {
      values = Object.assign({}, values, { [SETTINGS_KEY]: pendingPanelBase.settings });
      if (values[GRADIENT_KEY]) {
        if (!options?.replaceTheme && safeJsonSignature(pendingPanelBase.gradient) === safeJsonSignature(queuedBase.gradient)) delete values[GRADIENT_KEY];
        else values[GRADIENT_KEY] = pendingPanelBase.gradient;
      }
      if (options?.presetBase) values[PRESET_KEY] = core.normalizePresetsArray(values[PRESET_KEY]);
    }
  }
  var saving = persistStorageWrite(values, areaName, settingsTimestamp, onError, options, queuedBase);
  if (localEdit) {
    var baseForWrite = pendingPanelBase;
    pendingLocalSettingsWrite = trackBackupWrite(saving);
    if (options?.localMusicKey || options?.autoStop) pendingLocalOnlyWrite = saving;
    saving.then(function () {
      if (pendingLocalOnlyWrite === saving) pendingLocalOnlyWrite = null;
      if (pendingLocalSettingsWrite === saving) pendingLocalSettingsWrite = null;
      // Тумблер 7TV может уже занять очередь, но он не наследует снимок
      // заметки или сброса. Его сменит только следующая правка полей панели.
      if (pendingPanelBase === baseForWrite) pendingPanelBase = null;
    });
  }
  return saving;
}

async function persistStorageWrite(values, areaName, settingsTimestamp, onError, options, queuedBase) {
  // Отмена действует и на предыдущие записи, ещё ожидающие ответа хранилища.
  if (options?.cloudChoice === false || options?.reset) cloudSaveRevision++;
  var cloudRevision = cloudSaveRevision;
  var storage = getExtensionStorage(areaName);
  var previousTimestamp = settingsStorageUpdatedAt;
  // Запоминаем только действие пользователя. Список в панели ещё может
  // измениться, пока вкладка ждёт своей очереди.
  var noteKey = options?.noteKey;
  var noteText = noteKey && values[SETTINGS_KEY]?.ui?.userNotes?.[noteKey];
  var confirmedNotes, panelSnapshot;
  var lock = {};
  var localMusicKey = options?.localMusicKey;
  var musicWrite = localMusicKey && { key: localMusicKey, saved: false };
  var localOnly = localMusicKey || options?.autoStop;
  var backgroundVolume = localMusicKey === 'profileMusicVolume' && storage && typeof chrome.runtime.sendMessage === 'function';
  if (backgroundVolume) {
    // Не сериализуем весь фон для подписи каждого движения ползунка.
    values = { [SETTINGS_KEY]: { ui: { profileMusicVolume: values[SETTINGS_KEY].ui.profileMusicVolume } } };
  }
  var payload = prepareStorageWritePayload(values, areaName, localOnly ? previousTimestamp : settingsTimestamp);
  function isLatestPanelWrite() {
    return pendingSelfWriteByKey['local:' + SETTINGS_KEY]?.writeId === payload[WRITE_META_KEY].writeId;
  }
  function scheduleConfirmedWrite() {
    if (!localOnly && settingsTimestamp === undefined && scheduleCloudSaveHook && cloudRevision === cloudSaveRevision) {
      scheduleCloudSaveHook(payload[SETTINGS_KEY]);
    }
  }
  // Метка из sync ещё не подтверждена локально. До конца восстановления
  // принимаем изменения из соседних вкладок, включая отзыв 7TV без новой метки.
  if (!localOnly && areaName !== 'sync' && payload[SETTINGS_KEY] && settingsTimestamp === undefined) {
    settingsStorageUpdatedAt = payload[SETTINGS_KEY].storageUpdatedAt;
  }
  try {
    if (!storage) throw new Error('Storage unavailable');
    if (areaName === 'sync' && isCloudPayloadTooLarge(payload, storage)) throw new Error('QUOTA_BYTES_PER_ITEM');
    if (musicWrite) pendingMusicWrites.set(payload[WRITE_META_KEY].writeId, musicWrite);
    if (backgroundVolume) {
      pendingVolumeConfirmations.set(payload[WRITE_META_KEY].writeId, payload[SETTINGS_KEY].ui.profileMusicVolume);
      var savedVolume = await chrome.runtime.sendMessage({
        type: 'FP_SAVE_PROFILE_VOLUME',
        volume: payload[SETTINGS_KEY].ui.profileMusicVolume,
        writeMeta: payload[WRITE_META_KEY]
      });
      if (savedVolume !== true) throw new Error('Volume not saved');
      confirmProfileVolume(payload[WRITE_META_KEY].writeId);
    } else if (areaName !== 'sync' && payload[SETTINGS_KEY]) {
      var replacingTemplates = options?.importing && Object.hasOwn(payload, COMPOSER_TEMPLATES_KEY);
      var replacingMusicHistory = options?.importing && Object.hasOwn(payload, 'fpMusicHistory');
      var readAppearance = noteKey || queuedBase || options?.reset;
      var extraKeys = replacingTemplates ? [COMPOSER_TEMPLATES_KEY] : readAppearance ? [GRADIENT_KEY, PRESET_KEY] : [];
      if (replacingMusicHistory) extraKeys.push('fpMusicHistory');
      await withLocalSettingsLock(storage, function (current, local) {
        if (readAppearance) panelSnapshot = local;
        var next = payload[SETTINGS_KEY];
        var consent = current?.ui?.sevenTvEnabled === true;
        var cloudEnabled = current?.ui?.cloudSyncEnabled === true;
        if (options?.prepareWinter) options.prepareWinter(current, local[GRADIENT_KEY], payload);
        if (options?.importing) {
          // Пока импорт ждал очередь настроек, другая вкладка могла получить
          // доступ к избранному после разрыва его отдельного соединения.
          if (options.hasFavoritesLock && !options.hasFavoritesLock()) throw new Error('Favorites lock lost');
          if (consent !== options.sevenTvEnabled) throw new Error('Consent changed');
          if (safeJsonSignature(current) !== options.settingsBefore) throw new Error('Settings changed');
          if (replacingTemplates && safeJsonSignature(local[COMPOSER_TEMPLATES_KEY]) !== options.templatesBefore) {
            throw new Error('Templates changed');
          }
          // Запись трека и очистка истории используют эту же очередь. Сравниваем со снимком до диалога.
          if (replacingMusicHistory && safeJsonSignature(local.fpMusicHistory) !== options.musicHistoryBefore) {
            throw new Error('Music history changed');
          }
        } else if (localMusicKey) {
          // Ползунок и тумблеры музыки меняют только одно местное поле.
          // Сохраняем и метку облачной копии, и ID ещё не отправленной заметки.
          var musicBase = current || core.normalizeSettings(null);
          next = payload[SETTINGS_KEY] = Object.assign({}, musicBase, {
            ui: Object.assign({}, musicBase.ui, { [localMusicKey]: next.ui[localMusicKey] })
          });
        } else if (options?.autoStop) {
          // И таймер, и запуск новой вкладки могут ждать одну блокировку.
          // Первое выключение не меняет облачную метку, поэтому проверяем и сам режим.
          if (current?.ui?.newYearMode !== true || current.ui.newYearAutoStopJan11 === false ||
              (settingsTimestamp !== undefined && getSettingsStorageTimestamp(current) !== settingsTimestamp)) {
            options.autoStop.skipped = true;
            throw new Error('Settings changed');
          }
          var winterUi = Object.assign({}, current.ui, { newYearMode: false });
          if (winterUi.extensionTheme === 'newyear') winterUi.extensionTheme = next.ui.extensionTheme;
          var restored = Object.assign({}, current, { ui: winterUi });
          // До запуска таймера вкладка уже могла увидеть ручную правку.
          // Заменяем только неизменённую зимнюю палитру целиком.
          var winter = options.replaceTheme && normalizePanelSettings(current);
          if (winter && winter.forumTheme === 'custom' &&
              safeJsonSignature(winter.customTheme) === safeJsonSignature(core.normalizeCustomTheme(core.NEW_YEAR_FORUM_THEME)) &&
              safeJsonSignature(core.normalizeGradient(local[GRADIENT_KEY])) === safeJsonSignature(core.normalizeGradient(core.NEW_YEAR_GRADIENT))) {
            restored.forumTheme = next.forumTheme;
            restored.customTheme = next.customTheme;
          } else delete payload[GRADIENT_KEY];
          next = payload[SETTINGS_KEY] = restored;
        } else if (typeof options?.cloudChoice === 'boolean') {
          // Переключатель меняет одно поле в свежей копии. В другой вкладке
          // за это время могли сохранить заметку или отозвать согласие на 7TV.
          var base = current || next;
          next = payload[SETTINGS_KEY] = Object.assign({}, base, {
            storageUpdatedAt: next.storageUpdatedAt,
            ui: Object.assign({}, base.ui, { cloudSyncEnabled: options.cloudChoice, sevenTvEnabled: consent })
          });
          payload[WRITE_META_KEY].cloudChoice = true;
          options.savedSettings = next;
        } else if (options?.reset) {
          // Сброс вида не должен откатывать тему или списки из соседней вкладки.
          if (current) {
            var fresh = core.normalizeSettings(current);
            next.forumTheme = fresh.forumTheme;
            next.customTheme = fresh.customTheme;
            ['userNotes', 'vipUsers', 'feedStopWords', 'highlightKeywords', 'installedCatalogFonts'].forEach(function (key) {
              next.ui[key] = fresh.ui[key];
            });
          }
        } else if (noteKey) {
          // Из панели берём только действие над одним автором. Даже отсутствие
          // поля согласия в свежей копии важно при отзыве 7TV на пределе квоты.
          var noteBase = current || core.normalizeSettings(null);
          confirmedNotes = core.normalizeUserNotesMap(noteBase.ui?.userNotes);
          if (typeof noteText === 'string') {
            if (!Object.hasOwn(confirmedNotes, noteKey) && Object.keys(confirmedNotes).length >= core.MAX_USER_NOTES) {
              throw new Error('Notes full');
            }
            confirmedNotes[noteKey] = noteText;
          } else delete confirmedNotes[noteKey];
          next = payload[SETTINGS_KEY] = Object.assign({}, noteBase, {
            storageUpdatedAt: next.storageUpdatedAt,
            ui: Object.assign({}, noteBase.ui, { userNotes: confirmedNotes })
          });
        } else {
          if (settingsTimestamp !== undefined && getSettingsStorageTimestamp(current) !== (options?.fromTimestamp ?? settingsTimestamp)) {
            throw new Error('Settings changed');
          }
          // Пока восстановление из облака ждало очередь, в другой вкладке
          // могли изменить музыку или 7TV без смены облачной метки.
          if (settingsTimestamp !== undefined) applyLocalUiForCloudRestore(next.ui, normalizePanelSettings(current).ui);
          if (options?.fromTimestamp !== undefined) {
            // Первая установка может восстановить профиль из sync. Нулевая
            // метка у существующей копии сама по себе такого права не даёт.
            if (current ? !cloudEnabled : !options.freshRestore) throw new Error('Settings changed');
          } else {
            // Совпадение времени не гарантирует, что в панели актуальные
            // заметки. Обычная настройка никогда не заменяет их своим снимком.
            if (settingsTimestamp === undefined) {
              if (queuedBase) {
                var edited = next;
                var currentPanel = normalizePanelSettings(current);
                // Пока читали картинку, другая вкладка могла сменить фон или
                // цвета. Проверяем исходные значения под блокировкой до set.
                if (options?.checkAppearance && !options.checkAppearance(currentPanel, local[GRADIENT_KEY])) {
                  throw new Error('Settings changed');
                }
                next = payload[SETTINGS_KEY] = mergeQueuedSettings(queuedBase.settings, edited, currentPanel, options?.layoutOrderGroup);
                // Кнопка меняет один элемент и связанные с ним поля. Повторяем
                // то же действие на свежем списке, даже если локально он не изменился.
                if (options?.editList) Object.assign(next.ui, options.editList(currentPanel.ui));
                // Выбранная тема задаёт и те цвета, которые уже были в панели.
                if (options?.replaceTheme) {
                  next.enabled = edited.enabled;
                  next.forumTheme = edited.forumTheme;
                  next.customTheme = edited.customTheme;
                } else if (payload[GRADIENT_KEY]) {
                  payload[GRADIENT_KEY] = mergeQueuedSettings(queuedBase.gradient, payload[GRADIENT_KEY], core.normalizeGradient(local[GRADIENT_KEY]));
                }
                // Выбор одного цвета и включение градиента активируют свою
                // тему, но остальные цвета берём из свежей записи.
                if (options?.activateCustomTheme) {
                  next.forumTheme = 'custom';
                  var colorKey = options.themeColorKey;
                  // Соседняя вкладка могла изменить этот же цвет до получения блокировки.
                  if (options.colorUndoStep) options.colorUndoStep.value = currentPanel.customTheme[colorKey];
                  if (colorKey && Object.hasOwn(edited.customTheme, colorKey)) next.customTheme[colorKey] = edited.customTheme[colorKey];
                }
                Object.keys(options?.themeUi || {}).forEach(function (key) { next.ui[key] = edited.ui[key]; });
                // При нормализации верхний флаг имеет приоритет над полем темы.
                if (typeof options?.themeUi?.hoverHighlight === 'boolean') next.highlightHoveredPost = next.ui.hoverHighlight;
                // Сброс касается всех разделов, даже если в этой вкладке они уже стандартные.
                if (options?.resetLayout) next.ui.panelLayout = edited.ui.panelLayout;
                // Тумблеры музыки и громкость сохраняются отдельными действиями.
                // После сбоя их видимые значения могут отличаться от сохранённых.
                LOCAL_ONLY_UI_KEYS.forEach(function (key) { next.ui[key] = currentPanel.ui[key]; });
                if (options?.presetBase) {
                  if (unconfirmedPanelPresets.has(options.presetTarget)) throw new Error('Presets changed');
                  payload[PRESET_KEY] = mergeQueuedPresets(options.presetBase, payload[PRESET_KEY], local[PRESET_KEY], options.presetIndex);
                }
              }
              confirmedNotes = core.normalizeUserNotesMap(current?.ui?.userNotes);
              next.ui = Object.assign({}, next.ui, { userNotes: confirmedNotes });
            }
            next.ui.cloudSyncEnabled = cloudEnabled;
            next.ui.sevenTvEnabled = consent;
          }
        }
        // Снимок и согласие могли измениться, пока вкладка ждала очередь.
        if (!localOnly && settingsTimestamp === undefined) {
          // При отказе возвращаемся к последней записи в хранилище, даже если
          // несколько правок подряд получили предварительные метки.
          previousTimestamp = getSettingsStorageTimestamp(current);
          next.storageUpdatedAt = Math.max(next.storageUpdatedAt, previousTimestamp + 1);
          if (next.ui.cloudSyncEnabled === true) next.cloudWriteId = payload[WRITE_META_KEY].writeId;
          else delete next.cloudWriteId;
        }
        var pending = pendingSelfWriteByKey['local:' + SETTINGS_KEY];
        if (pending?.writeId === payload[WRITE_META_KEY].writeId) {
          // Пока ждали очередь, onChanged мог вернуть время предыдущей
          // записи. Сохраняем ревизию только самой новой локальной правки.
          if (settingsTimestamp === undefined) settingsStorageUpdatedAt = getSettingsStorageTimestamp(next);
          pending.json = safeJsonSignature(next);
          if (queuedBase) [GRADIENT_KEY, PRESET_KEY].forEach(function (key) {
            var entry = pendingSelfWriteByKey['local:' + key];
            if (entry?.writeId === pending.writeId) entry.json = safeJsonSignature(payload[key]);
          });
        }
        return storage.set(payload);
      }, extraKeys, lock);
    } else {
      await storage.set(payload);
    }
    if (musicWrite) musicWrite.saved = true;
  } catch (error) {
    // У отклонённой записи не будет onChanged. Не снимаем метки более новых записей.
    var meta = payload[WRITE_META_KEY];
    if (localMusicKey) pendingMusicWrites.delete(meta?.writeId);
    if (backgroundVolume) pendingVolumeConfirmations.delete(meta?.writeId);
    var canRestorePanel = areaName !== 'sync' && payload[SETTINGS_KEY] && settingsTimestamp === undefined &&
      !options?.importing;
    // После потери порта снимок до set уже может предшествовать чужой записи.
    if (canRestorePanel && (!panelSnapshot || lock.disconnected) && isLatestPanelWrite()) {
      panelSnapshot = await recoverPanelSnapshot([SETTINGS_KEY, GRADIENT_KEY, PRESET_KEY], isLatestPanelWrite);
      if (!panelSnapshot && lock.disconnected && isLatestPanelWrite()) applyStoredConsents(false, settings.ui.cloudSyncEnabled);
    }
    var restoreCurrentPanel = canRestorePanel && isLatestPanelWrite();
    if (meta) {
      meta.keys.forEach(function (key) {
        var index = (areaName === 'sync' ? 'sync:' : 'local:') + key;
        if (pendingSelfWriteByKey[index]?.writeId === meta.writeId) delete pendingSelfWriteByKey[index];
      });
    }
    if (restoreCurrentPanel && panelSnapshot) {
      settingsStorageUpdatedAt = getSettingsStorageTimestamp(panelSnapshot[SETTINGS_KEY]);
      sevenTvConsentRevision++;
      applyStoredPanelSettings(panelSnapshot[SETTINGS_KEY], panelSnapshot, Boolean(options?.presetBase));
    } else if (restoreCurrentPanel && confirmedPanelBase) {
      // Если не удалось даже перечитать local, убираем неподтверждённый ввод.
      // Согласия могли обновиться отдельно. Свою правку шаблона откатит редактор.
      var currentUi = settings.ui;
      settings = normalizePanelSettings(confirmedPanelBase.settings);
      settings.ui.sevenTvEnabled = currentUi.sevenTvEnabled;
      settings.ui.cloudSyncEnabled = currentUi.cloudSyncEnabled;
      gradient = core.normalizeGradient(confirmedPanelBase.gradient);
      if (!options?.presetBase) replacePanelPresets(core.normalizePresetsArray(confirmedPanelBase.presets));
      settingsStorageUpdatedAt = confirmedPanelBase.timestamp;
      panelAppearanceUpdatedAt = settingsStorageUpdatedAt;
      refreshStoredPanel();
    } else if (areaName !== 'sync' && settingsTimestamp === undefined && payload[SETTINGS_KEY]?.storageUpdatedAt === settingsStorageUpdatedAt) {
      settingsStorageUpdatedAt = previousTimestamp;
    }
    // Не возобновляем отправку и для правок, начатых до сообщения об отказе.
    if (options?.cloudChoice === false || options?.reset) cloudSaveRevision++;
    if (onError) onError(error);
    else if (areaName !== 'sync' && error?.message !== 'Settings changed' && error?.message !== 'Notes full') showStorageUnavailable();
    return false;
  }
  if (areaName !== 'sync' && payload[SETTINGS_KEY]) {
    // После обрыва порта или фоновой записи у вкладки нет свежего снимка.
    // Для серии движений достаточно одного чтения после последнего ответа.
    if (backgroundVolume && !isLatestPanelWrite()) return true;
    if (lock.disconnected || backgroundVolume) {
      var keys = [SETTINGS_KEY, GRADIENT_KEY, PRESET_KEY];
      if (options?.reset) keys.push(ONBOARDING_KEY);
      var latest = await recoverPanelSnapshot(keys, isLatestPanelWrite);
      if (backgroundVolume && !isLatestPanelWrite()) return true;
      if (options) options.reconciled = true;
      // Следующая правка ещё может завершиться отказом. Таймер перед
      // отправкой сверит согласие и идентификатор именно этой записи.
      scheduleConfirmedWrite();
      if (!latest?.[SETTINGS_KEY]) {
        if (isLatestPanelWrite()) {
          applyStoredConsents(false, settings.ui.cloudSyncEnabled);
          showStorageUnavailable();
        }
        return true;
      }
      if (options?.reset) options.stage = latest[ONBOARDING_KEY];
      settingsStorageUpdatedAt = getSettingsStorageTimestamp(latest[SETTINGS_KEY]);
      sevenTvConsentRevision++;
      applyStoredPanelSettings(latest[SETTINGS_KEY], latest);
      return true;
    }
    if (payload[GRADIENT_KEY] && payload[PRESET_KEY]) panelAppearanceUpdatedAt = payload[SETTINGS_KEY].storageUpdatedAt;
    // Следующая правка могла уже поменять заметки, но ещё не сохраниться.
    // Согласия читаются под блокировкой и актуальны при каждой успешной записи.
    if (panelSnapshot) {
      var savedPanel = Object.assign({}, panelSnapshot, payload);
      if (isLatestPanelWrite()) applyStoredPanelSettings(payload[SETTINGS_KEY], savedPanel);
      // Следующая правка ещё видна в панели, но при её отказе нужна уже эта база.
      else if (pendingPanelBase) confirmedPanelBase = capturePanelBase(payload[SETTINGS_KEY], savedPanel);
    } else if (confirmedNotes && isLatestPanelWrite()) {
      settings.ui.userNotes = confirmedNotes;
    }
    if (confirmedNotes || options?.reset || typeof options?.cloudChoice === 'boolean') {
      var savedUi = payload[SETTINGS_KEY].ui;
      applyStoredConsents(savedUi.sevenTvEnabled === true, savedUi.cloudSyncEnabled === true);
    } else {
      // Импорт и восстановление сами применят новый снимок настроек.
      sevenTvConsentRevision++;
    }
    scheduleConfirmedWrite();
  }
  return true;
}
