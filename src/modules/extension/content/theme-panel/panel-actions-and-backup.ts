// @ts-nocheck
// Сохранение, переименование и удаление тем, код темы, экспорт и импорт JSON.
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function onPanelClick(sel, fn) {
  var el = panel.querySelector(sel);
  if (el) el.addEventListener('click', fn);
}

async function saveForumModuleSelection(values, stage, includesQol, reselect, retainSevenTv) {
  var cloudRevision = cloudSaveRevision;
  var payload = prepareStorageWritePayload(stage ? Object.assign({ [ONBOARDING_KEY]: stage }, values) : values, 'local');
  var writeMeta = payload[WRITE_META_KEY];
  var receipt = pendingSelfWriteByKey['local:' + (payload[SETTINGS_KEY] ? SETTINGS_KEY : ONBOARDING_KEY)];
  delete payload[WRITE_META_KEY];
  var ui = payload[SETTINGS_KEY]?.ui;
  var enhancementKeys = ui && Object.keys(core.getEnhancementDefaults(ui));
  var result = await sendBgMessage({
    type: stage ? 'FP_SAVE_STARTER_SELECTION' : 'FP_UPDATE_MODULE_SELECTION',
    enhancementKeys: enhancementKeys, retainSevenTv: retainSevenTv,
    values: values ? payload : null, stage: stage, includesQol: includesQol, reselect: reselect, writeMeta: writeMeta
  });
  // Фон мог сохранить выбор и закрыться до ответа. Не повторяем запись и
  // не принимаем за подтверждение чужой выбор с тем же этапом обучения.
  if (result?.unavailable && writeMeta?.writeId) {
    var stored = await safeStorageGet([WRITE_META_KEY, SETTINGS_KEY, ONBOARDING_KEY], 'local');
    // История и значки заменяют общую метку. Учитываем также уже
    // полученное событие своей записи и отдельный идентификатор синхронизации.
    var ownWrite = stored?.[WRITE_META_KEY]?.writeId === writeMeta.writeId ||
      (receipt?.confirmed && receipt.writeId === writeMeta.writeId) ||
      (payload[SETTINGS_KEY] && stored?.[SETTINGS_KEY]?.cloudWriteId === writeMeta.writeId);
    if (stored && ownWrite && (!stage || stored[ONBOARDING_KEY] === stage) &&
        (!payload[SETTINGS_KEY] || stored[SETTINGS_KEY])) {
      result = stage ? { stage: stage, applied: true } : { ok: true };
      result.storageUpdatedAt = getSettingsStorageTimestamp(stored[SETTINGS_KEY]);
      result.cloudSyncEnabled = stored[SETTINGS_KEY]?.ui?.cloudSyncEnabled === true &&
        stored[SETTINGS_KEY].cloudWriteId === writeMeta.writeId;
    }
  }
  // Вторая вкладка могла успеть первой. Предварительная метка проигравшего
  // набора не должна блокировать событие о действительном выборе.
  if (!(stage ? result?.applied : result?.ok)) {
    writeMeta?.keys.forEach(function (key) {
      var index = 'local:' + key;
      if (pendingSelfWriteByKey[index]?.writeId === writeMeta.writeId) delete pendingSelfWriteByKey[index];
    });
    return result;
  }
  if (payload[SETTINGS_KEY]) {
    var timestamp = getSettingsStorageTimestamp(result) || getSettingsStorageTimestamp(payload[SETTINGS_KEY]);
    // Предварительная метка следующей правки ещё не отменяет отправку.
    // Таймер перед отправкой заново проверит запись и согласие под блокировкой.
    if (result.cloudSyncEnabled && scheduleCloudSaveHook && cloudRevision === cloudSaveRevision &&
        (timestamp >= settingsStorageUpdatedAt || pendingLocalSettingsWrite)) {
      scheduleCloudSaveHook({ storageUpdatedAt: timestamp, cloudWriteId: writeMeta.writeId, ui: { cloudSyncEnabled: true } });
    }
    settingsStorageUpdatedAt = Math.max(settingsStorageUpdatedAt, timestamp);
  }
  return result;
}

async function applyForumSettingsSelection(nextSettings, nextGradient, moduleIds, persistSelection) {
  var pluginApi = window.__FPP_PLUGIN_SYSTEM__;
  if (!pluginApi || typeof pluginApi.setModuleSelection !== 'function') return false;
  // Запоминаем состояние до ожидания очереди модулей. Сохранение уже
  // действующего согласия не должно отменять его более поздний отзыв.
  var retainSevenTv = nextSettings.ui.sevenTvEnabled && settings.ui.sevenTvEnabled;
  var autoGradRead = {};
  var autoGradBeforeSelection = getComposerAutoGradState(true, autoGradRead);
  // Набор и «Выключить всё» сохраняют настройки через очередь модулей.
  // Для экспорта учитываем и ожидание этой очереди до отправки в фон.
  var saved = await trackBackupWrite(pluginApi.setModuleSelection(moduleIds, async function (modulePatch) {
    var values = {
      [SETTINGS_KEY]: nextSettings,
      [GRADIENT_KEY]: nextGradient,
      [GLOBAL_ENABLED_KEY]: true,
      [pluginApi.STORAGE_KEY]: modulePatch
    };
    return persistSelection ? persistSelection(values, retainSevenTv) : (await saveForumModuleSelection(values))?.ok === true;
  }));
  if (!saved) return false;
  // Автоцвет хранится отдельно. Не затираем более позднюю правку или
  // палитру, которую не удалось прочитать. Сам набор к этому моменту записан.
  var result = true;
  // Если первое чтение не состоялось, исходная палитра может появиться
  // только сейчас. Ручная правка за время сохранения уже заменила бы объект.
  var firstPaletteRead = autoGradRead.noCachedPalette && composerAutoGradState === autoGradBeforeSelection;
  var currentAutoGrad = getComposerAutoGradState(true, autoGradRead);
  var autoGradWarning = autoGradRead.failed || autoGradRead.unsaved;
  // При повторном выборе набора пробуем записать и ранее не сохранённое
  // отключение. Более позднюю правку оставляем в редакторе даже при сбое.
  if ((currentAutoGrad === autoGradBeforeSelection || firstPaletteRead) && (currentAutoGrad.enabled || autoGradRead.unsaved)) {
    if (autoGradRead.failed) {
      // Не перезаписываем непрочитанную палитру. До повторной попытки
      // предпросмотр и отправка в этой вкладке уже используют текст без окраски.
      composerAutoGradState = Object.assign({}, currentAutoGrad, { enabled: false });
      composerAutoGradUnsaved = true;
    } else autoGradWarning = !saveComposerAutoGradState({ enabled: false });
  }
  if (autoGradWarning) {
    result = { autoColorWarning: 'Настройки сохранены. Не удалось подтвердить отключение автоцвета и градиента. Проверьте их в студии редактора после перезагрузки.' };
  }
  // Пока ждали ответ, другая вкладка могла изменить списки или отозвать 7TV.
  // Берём подтверждённую копию без повторной записи настроек.
  var local;
  var extraKeys = [GRADIENT_KEY, PRESET_KEY, GLOBAL_ENABLED_KEY];
  try {
    local = await withLocalSettingsLock(getExtensionStorage('local'), function (_current, data) {
      return data;
    }, extraKeys);
  } catch (_error) {
    local = await recoverPanelSnapshot([SETTINGS_KEY].concat(extraKeys));
  }
  if (!local?.[SETTINGS_KEY]) {
    applyStoredConsents(false, settings.ui.cloudSyncEnabled);
    showStorageUnavailable();
    if (typeof syncComposerHelpersHook === 'function') syncComposerHelpersHook();
    return result;
  }
  sevenTvConsentRevision++;
  settingsStorageUpdatedAt = getSettingsStorageTimestamp(local[SETTINGS_KEY]);
  panelAppearanceUpdatedAt = settingsStorageUpdatedAt;
  settings = core.normalizeSettings(local[SETTINGS_KEY]);
  gradient = core.normalizeGradient(local[GRADIENT_KEY]);
  replacePanelPresets(core.normalizePresetsArray(local[PRESET_KEY]));
  confirmedPanelBase = capturePanelBase(settings);
  refreshPresets();
  if (!settings.ui.showUserNotes) closeNotePopover();
  setGlobalEnabled(local[GLOBAL_ENABLED_KEY] !== false, false, false);
  syncUiControls();
  syncGradientControls();
  renderColorControls();
  renderModulesTab();
  return result;
}

var disableEnhancementsButton = panel.querySelector('[data-disable-enhancements]');
var disableEnhancementsConfirm = panel.querySelector('[data-disable-enhancements-confirm]');
function showDisableEnhancementsConfirm(show) {
  disableEnhancementsConfirm.hidden = !show;
  disableEnhancementsButton.setAttribute('aria-expanded', String(show));
  (show ? disableEnhancementsConfirm.querySelector('[data-disable-enhancements-cancel]') : disableEnhancementsButton).focus();
}
onPanelClick('[data-disable-enhancements]', function () {
  showDisableEnhancementsConfirm(disableEnhancementsConfirm.hidden);
});
onPanelClick('[data-disable-enhancements-cancel]', function () {
  showDisableEnhancementsConfirm(false);
});
onPanelClick('[data-disable-enhancements-apply]', async function (event) {
  var button = event.currentTarget;
  button.disabled = true;
  try {
    var saved = await applyForumSettingsSelection(
      core.disableForumEnhancements(settings),
      Object.assign({}, gradient, { enabled: false }),
      []
    );
    if (saved) showDisableEnhancementsConfirm(false);
    if (saved?.autoColorWarning) return setStatus(saved.autoColorWarning);
    if (extensionStorageUnavailable) return;
    setStatus(saved ? 'Функции и модули выключены. Включите нужные в панели Forum+.' : 'Не удалось сохранить настройки');
  } catch (_error) {
    setStatus('Не удалось сохранить настройки');
  } finally {
    button.disabled = false;
  }
});

onPanelClick('[data-builtins-toggle]', function (event) {
  var grid = panel.querySelector('[data-builtins]');
  grid.hidden = !grid.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!grid.hidden));
});

var resetArmed = false;
onPanelClick('[data-reset]', function () {
  var button = panel.querySelector('[data-reset]');
  if (!resetArmed) {
    resetArmed = true;
    if (button) button.textContent = 'Подтвердить сброс';
    setStatus('Нажмите ещё раз, чтобы вернуть стандартную тему');
    window.setTimeout(function () {
      resetArmed = false;
      var btn = panel.querySelector('[data-reset]');
      if (btn) btn.textContent = 'Сбросить тему';
    }, 3500);
    return;
  }
  resetArmed = false;
  if (button) button.textContent = 'Сбросить тему';
  settings = core.normalizeSettings(Object.assign({}, settings, {
    forumTheme: 'default',
    customTheme: clone(core.DEFAULT_CUSTOM_THEME),
    enabled: true
  }));
  gradient = core.normalizeGradient(null);
  syncForumThemeRoot();
  syncLauncherAndPanelLayout();
  syncGradientControls();
  saveStorage(null, { replaceTheme: true });
  renderColorControls();
  setStatus('Стандартная тема восстановлена');
});

onPanelClick('[data-undo]', function () {
  if (pendingColorWrites || !undoStack.length) return;
  var step = undoStack.at(-1);
  updateColor(step.key, step.value, false);
});

var presetNameRevision = 0;
async function savePresetChange(index, item, message, input) {
  var presetTarget = presets[index];
  var previousSelection = presets[selectedPreset];
  var presetBase = core.normalizePresetsArray(presets);
  var previousIndex = selectedPreset;
  var name = input?.value;
  var nameRevision = input && ++presetNameRevision;
  if (input) input.value = '';
  presets = presets.slice();
  if (item) {
    unconfirmedPanelPresets.add(item);
    presets[index] = item;
  } else presets.splice(index, 1);
  var editedIndex = item ? index : -1;
  selectedPreset = editedIndex;
  refreshPresets();
  var editedPresets = presets;
  var saved = await saveStorage(null, {
    presetBase: presetBase, presetIndex: index, presetTarget: presetTarget,
    onError: function (error) {
      // При отказе чтения предыдущая правка тоже могла не сохраниться.
      // Восстанавливаем подтверждённый список, если панель ещё не обновилась.
      if (presets === editedPresets) {
        presets = core.normalizePresetsArray(confirmedPanelBase?.presets || presetBase);
        var previous = selectedPreset === editedIndex ? previousSelection : editedPresets[selectedPreset];
        if (unconfirmedPanelPresets.has(previous)) {
          selectedPreset = -1;
        } else if (selectedPreset !== editedIndex) {
          // После удаления номер слота мог сдвинуться. Ищем выбранную позже тему по содержимому.
          selectedPreset = findPanelPresetSlot(editedPresets, presets, selectedPreset);
        } else {
          selectedPreset = safeJsonSignature(presetBase) === safeJsonSignature(presets)
            ? previousIndex : findPanelPresetSlot(presetBase, presets, previousIndex);
        }
        refreshPresets();
      }
      if (input && nameRevision === presetNameRevision && !input.value) input.value = name;
      setStatus(error?.message === 'Presets changed'
        ? 'Список шаблонов изменился в другой вкладке. Проверьте его и повторите действие.'
        : 'Не удалось сохранить изменения шаблонов.');
    }
  });
  if (saved) {
    if (item) unconfirmedPanelPresets.delete(item);
    setStatus(message);
  }
}

onPanelClick('[data-save]', function () {
  var nameInput = panel.querySelector('[data-template-name]');
  var name = nameInput ? nameInput.value.trim() : '';
  if (!name) {
    setStatus('Введите название шаблона');
    return;
  }
  var item = {
    name: name.slice(0, 32),
    theme: clone(getTheme()),
    gradient: clone(gradient),
    ui: {
      cardRadius: settings.ui.cardRadius,
      cardOpacity: settings.ui.cardOpacity,
      cardBlur: settings.ui.cardBlur,
      compactHeader: settings.ui.compactHeader
    }
  };
  if (presets.length >= 5 && !presets[selectedPreset]) {
    setStatus('Все 5 слотов заняты. Выберите шаблон для замены.');
    return;
  }
  savePresetChange(presets.length < 5 ? presets.length : selectedPreset, item, 'Шаблон сохранён', nameInput);
});

onPanelClick('[data-delete]', function () {
  if (selectedPreset < 0 || !presets[selectedPreset]) {
    return;
  }
  savePresetChange(selectedPreset, null, 'Шаблон удалён');
});

onPanelClick('[data-rename]', function () {
  if (selectedPreset < 0 || !presets[selectedPreset]) {
    return;
  }
  var input = panel.querySelector('[data-template-name]');
  var name = input ? input.value.trim() : '';
  if (!name) {
    setStatus('Введите новое название в поле выше');
    return;
  }
  var renamed = Object.assign({}, presets[selectedPreset], { name: name.slice(0, 32) });
  savePresetChange(selectedPreset, renamed, 'Название изменено', input);
});

// #40 Short Theme Share Code (FP1:...)
var shareCodeBox = panel.querySelector('[data-share-code-box]');
var exportCodeBtn = panel.querySelector('[data-export-code]');
var importCodeBtn = panel.querySelector('[data-import-code]');

if (exportCodeBtn) {
  exportCodeBtn.addEventListener('click', function () {
    var code = core.encodeShareCode(settings, gradient);
    if (shareCodeBox) {
      shareCodeBox.value = code;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(function () {
        setStatus('Короткий код темы скопирован в буфер');
      }).catch(function () {
        setStatus('Короткий код темы сформирован');
      });
    } else {
      setStatus('Короткий код темы сформирован');
    }
  });
}

if (importCodeBtn) {
  importCodeBtn.addEventListener('click', function () {
    var res = core.decodeShareCode(shareCodeBox ? shareCodeBox.value : '');
    if (!res.ok) {
      setStatus(res.error);
      return;
    }
    var b = res.bundle;
    var nextUi = b.ui ? Object.assign({}, settings.ui, b.ui) : settings.ui;
    settings = core.normalizeSettings(Object.assign({}, settings, {
      forumTheme: 'custom',
      enabled: true,
      customTheme: b.customTheme,
      ui: nextUi
    }));
    gradient = core.normalizeGradient(b.gradient);
    syncForumThemeRoot();
    syncUiControls();
    syncGradientControls();
    applyPostEnhancements(true);
    saveStorage(null, { replaceTheme: true, themeUi: b.ui });
    renderColorControls();
    setStatus('Тема применена по короткому коду');
  });
}

onPanelClick('[data-seven-tv-intro]', function () {
  void openSevenTvIntro({ markSeen: false });
});

onPanelClick('[data-export-json]', function () {
  var json = core.exportThemeBundle(settings, gradient);
  var box = panel.querySelector('[data-json-box]');
  if (box) {
    box.value = json;
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(json).then(function () {
      setStatus('JSON темы скопирован в буфер обмена');
    }).catch(function () {
      setStatus('JSON сформирован в поле ниже');
    });
  } else {
    setStatus('JSON сформирован в поле ниже');
  }
});

onPanelClick('[data-import-json]', function () {
  var box = panel.querySelector('[data-json-box]');
  var res = core.parseImportedThemeBundle(box ? box.value : '');
  if (!res.ok) {
    setStatus(res.error);
    return;
  }
  var b = res.bundle;
  var nextUi = b.ui ? Object.assign({}, settings.ui, b.ui) : settings.ui;
  settings = core.normalizeSettings(Object.assign({}, settings, {
    forumTheme: 'custom',
    enabled: true,
    customTheme: b.customTheme,
    highlightHoveredPost: nextUi.hoverHighlight,
    ui: nextUi
  }));
  gradient = core.normalizeGradient(b.gradient);
  syncForumThemeRoot();
  syncUiControls();
  syncGradientControls();
  applyPostEnhancements(true);
  saveStorage(null, { replaceTheme: true, themeUi: b.ui });
  renderColorControls();
  setStatus('Тема импортирована из JSON');
});

// Full backup export / import (.json file)
var backupExportBtn = panel.querySelector('[data-backup-export]');
var backupImportBtn = panel.querySelector('[data-backup-import]');
var backupFileInput = panel.querySelector('[data-backup-file]');
var backupMaxBytes = 5 * 1024 * 1024;

if (backupExportBtn) {
  backupExportBtn.addEventListener('click', async function () {
    // Ждём только операции, начатые до нажатия. Для всех разделов берём
    // один снимок хранилища, даже если в панели ещё видна старая копия.
    var pending = await Promise.allSettled(pendingBackupWrites);
    // После отказа очистки сохранённая копия всё ещё содержит удаляемые ссылки.
    if (pending.some(function (result) { return result.value?.musicClearFailed; })) {
      setStatus('Не удалось очистить историю прослушивания. Резервная копия не создана.');
      return;
    }
    var writeFailed = pending.some(function (result) { return result.status === 'rejected' || !result.value; });
    var data = await safeStorageGet([SETTINGS_KEY, GRADIENT_KEY, PRESET_KEY, COMPOSER_TEMPLATES_KEY, sevenTvFavoritesKey, 'fpMusicHistory'], 'local');
    if (!data) {
      setStatus('Не удалось прочитать данные расширения. Резервная копия не создана.');
      return;
    }
    var makeBlob = function (compact) {
      var json = core.exportFullBackup(data[SETTINGS_KEY], data[GRADIENT_KEY], data[PRESET_KEY],
        data[COMPOSER_TEMPLATES_KEY], data[sevenTvFavoritesKey], compact, data.fpMusicHistory);
      return new Blob([json], { type: 'application/json;charset=utf-8' });
    };
    var blob = makeBlob(false);
    // Убираем только отступы JSON. Содержимое копии не сокращаем.
    if (blob.size > backupMaxBytes) blob = makeBlob(true);
    if (blob.size > backupMaxBytes) {
      setStatus('Копия больше 5 МБ. Файл не создан, все данные остались в браузере.');
      return;
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'forum-plus-backup-v' + core.EXTENSION_VERSION + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    setStatus(writeFailed
      ? 'Часть изменений не сохранена. В копию вошли только сохранённые данные.'
      : 'Полная резервная копия скачана');
  });
}

function backupImportBase(stored) {
  return {
    settings: core.normalizeSettings(stored[SETTINGS_KEY]),
    gradient: core.normalizeGradient(stored[GRADIENT_KEY]),
    presets: core.normalizePresetsArray(stored[PRESET_KEY])
  };
}

async function confirmBackupImport(backup, beforeUi) {
  var dialog = panel.querySelector('.fp-backup-confirm');
  var toggle = dialog.querySelector('#fp-backup-seven-tv');
  var cloudToggle = dialog.querySelector('#fp-backup-cloud-sync');
  var askSevenTv = backup.settings.ui.sevenTvEnabled && !beforeUi.sevenTvEnabled;
  var askCloud = backup.settings.ui.cloudSyncEnabled && !beforeUi.cloudSyncEnabled;
  dialog.querySelector('[data-backup-opt-in]').hidden = !askSevenTv;
  dialog.querySelector('[data-backup-cloud-opt-in]').hidden = !askCloud;
  toggle.checked = false;
  cloudToggle.checked = false;
  dialog.querySelector('#fp-backup-summary').textContent =
    (backup.partial
      ? 'Данные из файла заменят соответствующие настройки. Пропущенные разделы сохранятся.' +
        (backup.hasTemplates ? ' Список шаблонов будет заменён.' : ' Текущие шаблоны сохранятся.')
      : backup.hasTemplates
      ? 'Настройки, заметки, темы и шаблоны будут заменены данными из файла.'
      : 'Настройки, заметки и темы будут заменены данными из файла. Текущие шаблоны сохранятся.') +
    (backup.musicHistory === null
      ? ' История прослушивания сохранится.'
      : backup.musicHistory.length
      ? ' История прослушивания будет заменена данными из файла.'
      : ' История прослушивания будет очищена, так как в копии она пуста.') +
    (backup.settings.ui.profileMusicEnabled && !beforeUi.profileMusicEnabled
      ? ' Включится музыка в профилях. Возможны автозапуск и запросы к YouTube или к SoundCloud при наличии доступа.' : '') +
    (backup.settings.ui.profileMusicHistory && !beforeUi.profileMusicHistory
      ? ' Включится запись истории прослушивания на этом устройстве.' : '') +
    ' Избранные смайлы из копии добавятся к вашим.';
  // Escape при повторном открытии не должен повторять предыдущее решение.
  dialog.returnValue = '';
  dialog.showModal();
  await new Promise(function (resolve) {
    dialog.addEventListener('close', resolve, { once: true });
  });
  if (dialog.returnValue !== 'restore') return false;
  if (askSevenTv) backup.settings.ui.sevenTvEnabled = toggle.checked;
  if (askCloud) backup.settings.ui.cloudSyncEnabled = cloudToggle.checked;
  return true;
}

// До успешной записи не меняем ни состояние панели, ни отдельные ключи хранилища.
async function restoreFullBackup(backup, raw, before, keys) {
  var errorMessage = 'Не удалось сохранить данные. Импорт прерван.';
  var importTimestamp, previousTemplates;
  var importOptions;
  function persistBackup(favorites, local, hasFavoritesLock) {
    if (!local) return false;
    // Проверяем хранилище уже под блокировкой избранного. Событие onChanged
    // другой вкладки может прийти позже, а время двух записей может совпасть.
    var beforeUi = before[SETTINGS_KEY]?.ui;
    var currentUi = local[SETTINGS_KEY]?.ui;
    var consentChanged = ['cloudSyncEnabled', 'sevenTvEnabled', 'profileMusicEnabled', 'profileMusicHistory'].some(function (key) {
      return (beforeUi?.[key] === true) !== (currentUi?.[key] === true);
    });
    var templatesChanged = backup.hasTemplates &&
      JSON.stringify(before[COMPOSER_TEMPLATES_KEY]) !== JSON.stringify(local[COMPOSER_TEMPLATES_KEY]);
    var settingsChanged = keys.some(function (key) {
      return key !== COMPOSER_TEMPLATES_KEY && JSON.stringify(before[key]) !== JSON.stringify(local[key]);
    });
    if (pendingLocalSettingsWrite || consentChanged || templatesChanged || (settingsChanged && !backup.partial)) {
      errorMessage = 'Данные изменились во время восстановления. Импорт прерван. Проверьте настройки и выберите файл ещё раз.';
      return false;
    }
    if (settingsChanged) {
      // Старый частичный JSON накладываем на свежие данные. Ответы в диалоге
      // при этом важнее повторно прочитанных значений из файла.
      var fresh = core.parseFullBackup(raw, backupImportBase(local)).backup;
      fresh.settings.ui.sevenTvEnabled = backup.settings.ui.sevenTvEnabled;
      fresh.settings.ui.cloudSyncEnabled = backup.settings.ui.cloudSyncEnabled;
      backup = fresh;
    }
    backup.settings.enabled = true;
    var payload = {
      [SETTINGS_KEY]: backup.settings,
      [GRADIENT_KEY]: backup.gradient,
      [PRESET_KEY]: backup.presets
    };
    if (backup.hasTemplates) payload[COMPOSER_TEMPLATES_KEY] = backup.templates;
    if (backup.musicHistory !== null) payload.fpMusicHistory = backup.musicHistory;
    if (favorites) payload[sevenTvFavoritesKey] = favorites;
    previousTemplates = composerTemplates;
    importOptions = {
      importing: true, hasFavoritesLock: hasFavoritesLock, sevenTvEnabled: beforeUi?.sevenTvEnabled === true,
      settingsBefore: safeJsonSignature(local[SETTINGS_KEY]),
      musicHistoryBefore: safeJsonSignature(before.fpMusicHistory),
      templatesBefore: backup.hasTemplates ? safeJsonSignature(local[COMPOSER_TEMPLATES_KEY]) : undefined
    };
    var saving = savePanelStorage(payload, function (error) {
      if (error?.message === 'Favorites lock lost') {
        errorMessage = 'Не удалось проверить избранное 7TV. Импорт прерван. Выберите файл ещё раз.';
      }
      if (error?.message === 'Consent changed') {
        errorMessage = 'Выбор 7TV изменился в другой вкладке. Проверьте настройки и выберите файл ещё раз.';
      }
      if (error?.message === 'Settings changed') {
        errorMessage = 'Настройки изменились во время восстановления. Проверьте их и выберите файл ещё раз.';
      }
      if (error?.message === 'Templates changed') {
        errorMessage = 'Шаблоны изменились в другой вкладке. Импорт прерван. Проверьте шаблоны и выберите файл ещё раз.';
      }
      if (error?.message === 'Music history changed') {
        errorMessage = 'История прослушивания изменилась. Импорт прерван. Проверьте историю и выберите файл ещё раз.';
      }
      if (/quota|disk full|out of space/i.test(String(error))) {
        errorMessage = 'Недостаточно места в хранилище расширения. Импорт прерван, прежние данные сохранены.';
      }
    }, importOptions);
    importTimestamp = settingsStorageUpdatedAt;
    return saving;
  }
  var saved;
  if (backup.sevenTvFavorites.length) {
    // Удерживаем блокировку избранного до завершения общей записи.
    saved = await updateSevenTvFavorites(function (items) {
      for (var item of backup.sevenTvFavorites) {
        if (!items.has(item.id)) items.set(item.id, item.name);
      }
    }, persistBackup, keys);
  } else {
    saved = await persistBackup(null, await safeStorageGet(keys, 'local'));
  }
  if (!saved) {
    setStatus(errorMessage);
    return;
  }
  // Пока ждали запись, другая вкладка или редактор могли сохранить более свежие данные.
  var templatesChanged = previousTemplates !== composerTemplates &&
    (!backup.hasTemplates || safeJsonSignature(composerTemplates) !== safeJsonSignature(backup.templates));
  var changed = importOptions.reconciled || importTimestamp !== settingsStorageUpdatedAt || templatesChanged;
  if (changed) {
    if (pendingLocalSettingsWrite) await pendingLocalSettingsWrite;
    var current = await recoverPanelSnapshot([SETTINGS_KEY, GRADIENT_KEY, PRESET_KEY, COMPOSER_TEMPLATES_KEY]);
    if (!current) {
      setStatus('Копия сохранена. Обновите страницу для загрузки актуальных настроек.');
      return;
    }
    settings = core.normalizeSettings(current[SETTINGS_KEY]);
    gradient = core.normalizeGradient(current[GRADIENT_KEY]);
    presets = core.normalizePresetsArray(current[PRESET_KEY]);
    composerTemplates = core.normalizeComposerTemplates(current[COMPOSER_TEMPLATES_KEY]);
  } else {
    settings = backup.settings;
    gradient = backup.gradient;
    presets = backup.presets;
    if (backup.hasTemplates) composerTemplates = backup.templates;
  }
  selectedPreset = -1;
  confirmedPanelBase = capturePanelBase(settings);
  if (typeof refreshComposerTemplatesUiHook === 'function') refreshComposerTemplatesUiHook();
  syncForumThemeRoot();
  syncUiControls();
  syncGradientControls();
  renderColorControls();
  refreshPresets();
  applyPostEnhancements();
  setStatus(changed ? 'Копия восстановлена с учётом последующих изменений.' : 'Резервная копия успешно восстановлена');
}

if (backupImportBtn && backupFileInput) {
  panel.querySelector('.fp-backup-confirm').addEventListener('keydown', function (event) {
    event.stopPropagation();
  });
  backupImportBtn.addEventListener('click', function () {
    backupFileInput.value = '';
    backupFileInput.click();
  });

  backupFileInput.addEventListener('change', async function () {
    var file = backupFileInput.files && backupFileInput.files[0];
    if (!file || backupImportBtn.disabled) {
      return;
    }
    if (file.size > backupMaxBytes) {
      setStatus('Файл слишком большой (максимум 5 МБ)');
      return;
    }
    backupImportBtn.disabled = true;
    var wasInert = panel.inert;
    try {
      var raw = await file.text();
      var keys = [SETTINGS_KEY, GRADIENT_KEY, PRESET_KEY, COMPOSER_TEMPLATES_KEY];
      var before = await safeStorageGet(keys.concat('fpMusicHistory'), 'local');
      if (!before) {
        setStatus('Не удалось прочитать текущие настройки. Импорт прерван.');
        return;
      }
      var base = backupImportBase(before);
      var res = core.parseFullBackup(raw, base);
      if (!res.ok) {
        setStatus(res.error);
        return;
      }
      if (!await confirmBackupImport(res.backup, base.settings.ui)) {
        setStatus('Восстановление отменено. Данные не изменены.');
        return;
      }
      // Подвал со случайной темой при повороте экрана переезжает за пределы .fp-scroll.
      panel.inert = true;
      await restoreFullBackup(res.backup, raw, before, keys);
    } catch (_error) {
      setStatus('Не удалось восстановить копию. Проверьте файл и повторите попытку.');
    } finally {
      panel.inert = wasInert;
      backupImportBtn.disabled = false;
      backupImportBtn.focus({ preventScroll: true });
    }
  });
}
