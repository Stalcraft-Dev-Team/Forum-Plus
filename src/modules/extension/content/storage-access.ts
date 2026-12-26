// @ts-nocheck
// Доступ к `chrome.storage` с защитой от недоступного контекста (`safeStorageGet`, `safeStorageSet`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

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

function prepareStorageWritePayload(values, areaName, settingsTimestamp) {
  var payload = Object.assign({}, values);
  if (payload[SETTINGS_KEY]) {
    var timestamp = settingsTimestamp || Math.max(Date.now(), settingsStorageUpdatedAt + 1);
    payload[SETTINGS_KEY] = Object.assign({}, payload[SETTINGS_KEY], { storageUpdatedAt: timestamp });
    if (areaName !== 'sync') settingsStorageUpdatedAt = timestamp;
  }
  var writeMeta = markSelfStorageWrite(payload, areaName);
  if (writeMeta) payload[WRITE_META_KEY] = writeMeta;
  return payload;
}

async function safeStorageSet(values, areaName, settingsTimestamp, onError) {
  var storage = getExtensionStorage(areaName);
  if (!storage) {
    if (onError) onError();
    else if (areaName !== 'sync') showStorageUnavailable();
    return false;
  }
  var previousTimestamp = settingsStorageUpdatedAt;
  var payload = prepareStorageWritePayload(values, areaName, settingsTimestamp);
  try {
    await storage.set(payload);
    return true;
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
}
