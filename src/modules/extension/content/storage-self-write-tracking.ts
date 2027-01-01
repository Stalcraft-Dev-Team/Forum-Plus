// @ts-nocheck
// Подпись данных и метки собственных записей в `chrome.storage` (`markSelfStorageWrite`, `isSelfStorageWrite`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function safeJsonSignature(val) {
  try { return JSON.stringify(val); } catch (_e) { return ''; }
}

function markSelfStorageWrite(values, areaName, settingsTimestamp) {
  if (!values || typeof values !== 'object') return null;
  var area = areaName === 'sync' ? 'sync' : 'local';
  var keys = Object.keys(values).filter(function (k) { return k !== WRITE_META_KEY; });
  if (!keys.length) return null;
  var writeId = TAB_WRITE_TOKEN + ':' + (++writeSeqCounter);
  // Формируем подпись уже с локальной меткой. Нулевая метка времени
  // у старой облачной копии тоже означает восстановление, а не правку.
  if (area === 'local' && settingsTimestamp === undefined && values[SETTINGS_KEY]?.ui?.cloudSyncEnabled) {
    values[SETTINGS_KEY].cloudWriteId = writeId;
  }
  var now = Date.now();
  keys.forEach(function (k) {
    pendingSelfWriteByKey[area + ':' + k] = { writeId: writeId, json: safeJsonSignature(values[k]), ts: now };
  });
  return { tabId: TAB_WRITE_TOKEN, writeId: writeId, keys: keys };
}

function isSelfStorageWrite(area, key, changes) {
  var normArea = area === 'sync' ? 'sync' : 'local';
  var meta = changes && changes[WRITE_META_KEY] && changes[WRITE_META_KEY].newValue;
  var mapKey = normArea + ':' + key;
  var entry = pendingSelfWriteByKey[mapKey];
  if (meta && typeof meta === 'object' && meta.tabId) {
    var own = meta.tabId === TAB_WRITE_TOKEN && Array.isArray(meta.keys) && meta.keys.indexOf(key) !== -1;
    if (own && entry && entry.writeId === meta.writeId) entry.confirmed = true;
    return own;
  }
  if (!entry) return false;
  if (Date.now() - entry.ts > 4000) { delete pendingSelfWriteByKey[mapKey]; return false; }
  if (!changes || !changes[key]) return false;
  if (safeJsonSignature(changes[key].newValue) === entry.json) {
    delete pendingSelfWriteByKey[mapKey];
    return true;
  }
  return false;
}
