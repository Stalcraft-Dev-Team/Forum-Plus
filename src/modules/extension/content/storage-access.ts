// @ts-nocheck
// Доступ к `chrome.storage` с защитой от недоступного контекста (`safeStorageGet`, `safeStorageSet`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var pendingLocalSettingsWrite = null;
var pendingSevenTvChoice = null;
var sevenTvConsentRevision = 0;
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

// Все вкладки сохраняют согласие в том же объекте, что и остальные настройки.
// Между последней проверкой и set другая вкладка не должна успеть его отозвать.
async function withLocalSettingsLock(storage, write, extraKeys) {
  var port = chrome.runtime.connect({ name: 'FP_EDIT_SETTINGS' });
  var disconnected = false;
  try {
    var ready = await new Promise(function (resolve) {
      port.onMessage.addListener(function (value) { resolve(value === true); });
      port.onDisconnect.addListener(function () {
        disconnected = true;
        void chrome.runtime.lastError;
        resolve(false);
      });
    });
    if (!ready) throw new Error('Settings queue closed');
    var local = await storage.get([SETTINGS_KEY].concat(extraKeys || []));
    if (disconnected || !local) throw new Error('Settings unavailable');
    return await write(local[SETTINGS_KEY], local);
  } finally {
    if (!disconnected) port.disconnect();
  }
}

function safeStorageSet(values, areaName, settingsTimestamp, onError, options) {
  var localEdit = areaName !== 'sync' && values[SETTINGS_KEY] && settingsTimestamp === undefined;
  var saving = persistStorageWrite(values, areaName, settingsTimestamp, onError, options);
  if (localEdit) {
    pendingLocalSettingsWrite = saving;
    saving.then(function () {
      if (pendingLocalSettingsWrite === saving) pendingLocalSettingsWrite = null;
    });
  }
  return saving;
}

async function persistStorageWrite(values, areaName, settingsTimestamp, onError, options) {
  var storage = getExtensionStorage(areaName);
  if (!storage) {
    if (onError) onError();
    else if (areaName !== 'sync') showStorageUnavailable();
    return false;
  }
  var previousTimestamp = settingsStorageUpdatedAt;
  // Запоминаем только действие пользователя. Список в панели ещё может
  // измениться, пока вкладка ждёт своей очереди.
  var noteKey = options?.noteKey;
  var noteText = noteKey && values[SETTINGS_KEY]?.ui?.userNotes?.[noteKey];
  var confirmedNotes;
  var payload = prepareStorageWritePayload(values, areaName, settingsTimestamp);
  try {
    if (areaName === 'sync' && isCloudPayloadTooLarge(payload, storage)) throw new Error('QUOTA_BYTES_PER_ITEM');
    if (areaName !== 'sync' && payload[SETTINGS_KEY]) {
      var replacingTemplates = options?.importing && Object.hasOwn(payload, COMPOSER_TEMPLATES_KEY);
      await withLocalSettingsLock(storage, function (current, local) {
        var next = payload[SETTINGS_KEY];
        var consent = current?.ui?.sevenTvEnabled === true;
        var cloudEnabled = current?.ui?.cloudSyncEnabled === true;
        if (options?.importing) {
          if (consent !== options.sevenTvEnabled) throw new Error('Consent changed');
          if (safeJsonSignature(current) !== options.settingsBefore) throw new Error('Settings changed');
          if (replacingTemplates && safeJsonSignature(local[COMPOSER_TEMPLATES_KEY]) !== options.templatesBefore) {
            throw new Error('Templates changed');
          }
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
          if (current) next.ui.userNotes = core.normalizeUserNotesMap(current.ui?.userNotes);
        } else {
          if (settingsTimestamp !== undefined && getSettingsStorageTimestamp(current) !== (options?.fromTimestamp ?? settingsTimestamp)) {
            throw new Error('Settings changed');
          }
          if (options?.fromTimestamp !== undefined) {
            // Первая установка может восстановить профиль из sync. Нулевая
            // метка у существующей копии сама по себе такого права не даёт.
            if (current ? !cloudEnabled : !options.freshRestore) throw new Error('Settings changed');
          } else {
            // Совпадение времени не гарантирует, что в панели актуальные
            // заметки. Обычная настройка никогда не заменяет их своим снимком.
            if (settingsTimestamp === undefined) {
              confirmedNotes = core.normalizeUserNotesMap(current?.ui?.userNotes);
              if (noteKey && typeof noteText === 'string') {
                if (!Object.hasOwn(confirmedNotes, noteKey) && Object.keys(confirmedNotes).length >= core.MAX_USER_NOTES) {
                  throw new Error('Notes full');
                }
                confirmedNotes[noteKey] = noteText;
              } else if (noteKey) delete confirmedNotes[noteKey];
              next.ui = Object.assign({}, next.ui, { userNotes: confirmedNotes });
            }
            next.ui.cloudSyncEnabled = cloudEnabled;
          }
          next.ui.sevenTvEnabled = consent;
        }
        // Снимок и согласие могли измениться, пока вкладка ждала очередь.
        if (settingsTimestamp === undefined) {
          if (next.ui.cloudSyncEnabled) next.cloudWriteId = payload[WRITE_META_KEY].writeId;
          else delete next.cloudWriteId;
        }
        var pending = pendingSelfWriteByKey['local:' + SETTINGS_KEY];
        if (pending?.writeId === payload[WRITE_META_KEY].writeId) {
          // Пока ждали очередь, onChanged мог вернуть время предыдущей
          // записи. Сохраняем ревизию только самой новой локальной правки.
          if (settingsTimestamp === undefined) {
            next.storageUpdatedAt = Math.max(next.storageUpdatedAt, getSettingsStorageTimestamp(current) + 1);
            settingsStorageUpdatedAt = next.storageUpdatedAt;
          }
          pending.json = safeJsonSignature(next);
        }
        return storage.set(payload);
      }, replacingTemplates ? [COMPOSER_TEMPLATES_KEY] : []);
    } else {
      await storage.set(payload);
    }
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
    else if (areaName !== 'sync' && error?.message !== 'Settings changed' && error?.message !== 'Notes full') showStorageUnavailable();
    return false;
  }
  if (areaName !== 'sync' && payload[SETTINGS_KEY]) {
    // Следующая правка могла уже поменять заметки, но ещё не сохраниться.
    // Согласия читаются под блокировкой и актуальны при каждой успешной записи.
    if (confirmedNotes && pendingSelfWriteByKey['local:' + SETTINGS_KEY]?.writeId === payload[WRITE_META_KEY].writeId) {
      settings.ui.userNotes = confirmedNotes;
    }
    if (confirmedNotes || typeof options?.cloudChoice === 'boolean') {
      var savedUi = payload[SETTINGS_KEY].ui;
      applyStoredConsents(savedUi.sevenTvEnabled === true, savedUi.cloudSyncEnabled === true);
    } else {
      // Импорт, сброс и восстановление сами применят новый снимок настроек.
      sevenTvConsentRevision++;
    }
    if (settingsTimestamp === undefined && scheduleCloudSaveHook) scheduleCloudSaveHook(payload[SETTINGS_KEY]);
  }
  return true;
}
