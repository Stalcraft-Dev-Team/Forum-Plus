// @ts-nocheck
// Доступ к `chrome.storage` с защитой от недоступного контекста (`safeStorageGet`, `safeStorageSet`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var pendingLocalSettingsWrite = null;
var pendingSevenTvChoice = null;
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

// Для проверки старой записи и для отправки нужен один и тот же набор полей.
// Не меняем локальные значения, в том числе выбор 7TV и фон из файла.
function buildCloudSyncPayload(local) {
  var stored = local[SETTINGS_KEY];
  var ui = Object.assign({}, stored.ui);
  var syncSettings = Object.assign({}, stored, { ui: ui });
  delete syncSettings.cloudWriteId;
  delete ui.sevenTvEnabled;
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
    if (areaName !== 'sync') settingsStorageUpdatedAt = timestamp;
  }
  var writeMeta = markSelfStorageWrite(payload, areaName, settingsTimestamp);
  if (writeMeta) payload[WRITE_META_KEY] = writeMeta;
  return payload;
}

function safeStorageSet(values, areaName, settingsTimestamp, onError) {
  var localEdit = areaName !== 'sync' && values[SETTINGS_KEY] && settingsTimestamp === undefined;
  var saving = persistStorageWrite(values, areaName, settingsTimestamp, onError);
  if (localEdit) {
    pendingLocalSettingsWrite = saving;
    saving.then(function () {
      if (pendingLocalSettingsWrite === saving) pendingLocalSettingsWrite = null;
    });
  }
  return saving;
}

async function persistStorageWrite(values, areaName, settingsTimestamp, onError) {
  // Соседний переключатель мог собрать снимок ещё до подтверждения выбора
  // 7TV. Не дадим отложенной записи вернуть отозванное согласие.
  if (pendingSevenTvChoice && areaName !== 'sync' && values[SETTINGS_KEY] && settingsTimestamp === undefined) {
    var choice = await pendingSevenTvChoice;
    if (choice !== undefined) {
      var snapshot = values[SETTINGS_KEY];
      var ui = Object.assign({}, snapshot.ui, { sevenTvEnabled: choice });
      values = Object.assign({}, values, { [SETTINGS_KEY]: Object.assign({}, snapshot, { ui: ui }) });
    }
  }
  var storage = getExtensionStorage(areaName);
  if (!storage) {
    if (onError) onError();
    else if (areaName !== 'sync') showStorageUnavailable();
    return false;
  }
  var previousTimestamp = settingsStorageUpdatedAt;
  var payload = prepareStorageWritePayload(values, areaName, settingsTimestamp);
  try {
    if (areaName === 'sync' && isCloudPayloadTooLarge(payload, storage)) throw new Error('QUOTA_BYTES_PER_ITEM');
    await storage.set(payload);
  } catch (error) {
    // У отклонённой записи не будет onChanged. Не снимаем метки более новых записей.
    var meta = payload[WRITE_META_KEY];
    if (meta) {
      meta.keys.forEach(function (key) {
        var index = (areaName === 'sync' ? 'sync:' : 'local:') + key;
        if (pendingSelfWriteByKey[index]?.writeId === meta.writeId) delete pendingSelfWriteByKey[index];
      });
    }
    if (areaName !== 'sync' && payload[SETTINGS_KEY]?.storageUpdatedAt === settingsStorageUpdatedAt) {
      settingsStorageUpdatedAt = previousTimestamp;
    }
    if (onError) onError(error);
    else if (areaName !== 'sync') showStorageUnavailable();
    return false;
  }
  if (areaName !== 'sync' && settingsTimestamp === undefined && payload[SETTINGS_KEY] && scheduleCloudSaveHook) {
    scheduleCloudSaveHook(payload[SETTINGS_KEY]);
  }
  return true;
}
