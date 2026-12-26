// @ts-nocheck
// Сохранение, переименование и удаление тем, код темы, экспорт и импорт JSON.
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function onPanelClick(sel, fn) {
  var el = panel.querySelector(sel);
  if (el) el.addEventListener('click', fn);
}

function saveForumModuleSelection(values, stage, includesQol) {
  var payload = prepareStorageWritePayload(stage ? Object.assign({ [ONBOARDING_KEY]: stage }, values) : values, 'local');
  var writeMeta = payload[WRITE_META_KEY];
  delete payload[WRITE_META_KEY];
  return sendBgMessage({
    type: stage ? 'FP_SAVE_STARTER_SELECTION' : 'FP_UPDATE_MODULE_SELECTION',
    values: values ? payload : null, stage: stage, includesQol: includesQol, writeMeta: writeMeta
  });
}

async function applyForumSettingsSelection(nextSettings, nextGradient, moduleIds, persistSelection) {
  var pluginApi = window.__FPP_PLUGIN_SYSTEM__;
  if (!pluginApi || typeof pluginApi.setModuleSelection !== 'function') return false;
  var saved = await pluginApi.setModuleSelection(moduleIds, async function (modulePatch) {
    clearTimeout(saveTimer);
    var values = {
      [SETTINGS_KEY]: nextSettings,
      [GRADIENT_KEY]: nextGradient,
      [GLOBAL_ENABLED_KEY]: true,
      [pluginApi.STORAGE_KEY]: modulePatch
    };
    return persistSelection ? persistSelection(values) : (await saveForumModuleSelection(values))?.ok === true;
  });
  if (!saved) return false;
  settings = nextSettings;
  gradient = nextGradient;
  if (getComposerAutoGradState().enabled) saveComposerAutoGradState({ enabled: false });
  if (!settings.ui.showUserNotes) closeNotePopover();
  setGlobalEnabled(true, false, false);
  syncUiControls();
  syncGradientControls();
  renderColorControls();
  renderModulesTab();
  if (settings.ui.cloudSyncEnabled) saveStorage();
  return true;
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
  saveStorage();
  renderColorControls();
  setStatus('Стандартная тема восстановлена');
});

onPanelClick('[data-undo]', function () {
  if (!undoStack.length) {
    return;
  }
  settings = core.normalizeSettings(Object.assign({}, settings, {
    forumTheme: 'custom',
    customTheme: undoStack.pop(),
    enabled: true
  }));
  var undoBtn = panel.querySelector('[data-undo]');
  if (undoBtn) undoBtn.disabled = !undoStack.length;
  syncForumThemeRoot();
  syncLauncherAndPanelLayout();
  renderColorControls();
  applyGradient(true);
  setStatus('Последнее изменение отменено');
});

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
  if (presets.length >= 5) {
    if (selectedPreset < 0 || !presets[selectedPreset]) {
      setStatus('Все 5 слотов заняты. Выберите шаблон для замены.');
      return;
    }
    presets[selectedPreset] = item;
  } else {
    presets.push(item);
    selectedPreset = presets.length - 1;
  }
  if (nameInput) nameInput.value = '';
  saveStorage();
  refreshPresets();
  setStatus('Шаблон сохранён');
});

onPanelClick('[data-delete]', function () {
  if (selectedPreset < 0 || !presets[selectedPreset]) {
    return;
  }
  presets.splice(selectedPreset, 1);
  selectedPreset = -1;
  saveStorage();
  refreshPresets();
  setStatus('Шаблон удалён');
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
  presets[selectedPreset].name = name.slice(0, 32);
  if (input) input.value = '';
  saveStorage();
  refreshPresets();
  setStatus('Название изменено');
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
    saveStorage();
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
    ui: nextUi
  }));
  gradient = core.normalizeGradient(b.gradient);
  syncForumThemeRoot();
  syncUiControls();
  syncGradientControls();
  applyPostEnhancements(true);
  saveStorage();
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
    var data = await safeStorageGet([sevenTvFavoritesKey], 'local');
    if (!data) {
      setStatus('Не удалось прочитать избранное 7TV. Резервная копия не создана.');
      return;
    }
    var makeBlob = function (compact) {
      var json = core.exportFullBackup(settings, gradient, presets, composerTemplates, data[sevenTvFavoritesKey], compact);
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
    setStatus('Полная резервная копия скачана');
  });
}

if (backupImportBtn && backupFileInput) {
  backupImportBtn.addEventListener('click', function () {
    backupFileInput.value = '';
    backupFileInput.click();
  });

  backupFileInput.addEventListener('change', function () {
    var file = backupFileInput.files && backupFileInput.files[0];
    if (!file) {
      return;
    }
    if (file.size > backupMaxBytes) {
      setStatus('Файл слишком большой (максимум 5 МБ)');
      return;
    }
    var reader = new FileReader();
    reader.onload = async function () {
      var res = core.parseFullBackup(String(reader.result || ''));
      if (!res.ok) {
        setStatus(res.error);
        return;
      }
      if (res.backup.sevenTvFavorites.length) {
        var saved = await updateSevenTvFavorites(function (items) {
          for (var item of res.backup.sevenTvFavorites) {
            if (!items.has(item.id)) items.set(item.id, item.name);
          }
        });
        if (!saved) {
          setStatus('Не удалось сохранить избранное 7TV. Импорт прерван.');
          return;
        }
      }
      settings = res.backup.settings;
      settings.enabled = true;
      gradient = res.backup.gradient;
      presets = res.backup.presets;
      selectedPreset = -1;
      if (Array.isArray(res.backup.templates)) {
        composerTemplates = res.backup.templates;
        safeStorageSet({ [COMPOSER_TEMPLATES_KEY]: composerTemplates }, 'local');
        if (typeof refreshComposerTemplatesUiHook === 'function') refreshComposerTemplatesUiHook();
      }
      syncForumThemeRoot();
      syncUiControls();
      syncGradientControls();
      renderColorControls();
      refreshPresets();
      applyPostEnhancements();
      saveStorage();
      setStatus('Резервная копия успешно восстановлена');
    };
    reader.onerror = function () {
      setStatus('Не удалось прочитать файл');
    };
    reader.readAsText(file);
  });
}
