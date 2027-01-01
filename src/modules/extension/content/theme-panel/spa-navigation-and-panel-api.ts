// @ts-nocheck
// Переходы по SPA, сообщения расширения и доступ к панели (`window.__FORUM_PLUS_TOGGLE_PANEL`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// SPA history listeners for thread switching & bookmarks/history bar
if (!window.__FORUM_PLUS_SPA_HOOKED) {
  window.__FORUM_PLUS_SPA_HOOKED = true;
  var origPushState = window.history.pushState;
  if (typeof origPushState === 'function') {
    window.history.pushState = function () {
      var res = origPushState.apply(this, arguments);
      schedulePostEnhancements(false);
      return res;
    };
  }
  window.addEventListener('popstate', function () {
    schedulePostEnhancements(false);
  });
}


function checkSevenTvBeforeStart(revision) {
  safeStorageGet([SETTINGS_KEY], 'local').then(function (latest) {
    if (revision !== sevenTvConsentRevision) return;
    if (latest?.[SETTINGS_KEY]?.ui?.sevenTvEnabled === true) {
      applyStoredConsents(true, settings.ui.cloudSyncEnabled);
    } else {
      syncUiControls();
    }
  });
}

// Пока другая правка ждёт хранилища, сразу применяем выключение и снижение
// громкости. Не повышаем звук и не включаем историю по старому событию.
function applyQueuedMusicLimits(before, after) {
  var limits = {};
  if (before?.profileMusicEnabled === true && after.profileMusicEnabled !== true) limits.profileMusicEnabled = false;
  if (before?.profileMusicHistory === true && after.profileMusicHistory !== true) limits.profileMusicHistory = false;
  var volume = after.profileMusicVolume;
  if (Number.isFinite(volume) && volume >= 0 && volume < (before?.profileMusicVolume ?? 100)) {
    limits.profileMusicVolume = volume;
  }
  if (!Object.keys(limits).length) return false;
  // Ответ на более новую запись мог прийти раньше её onChanged. Тумблер
  // истории не отменяет изменение громкости, и наоборот.
  for (var write of pendingMusicWrites.values()) {
    if (write.saved) delete limits[write.key];
  }
  var confirmed = confirmedPanelBase?.settings;
  var fallback, changed = false;
  for (var key of Object.keys(limits)) {
    var value = limits[key];
    if (value === false ? settings.ui[key] : settings.ui[key] > value) {
      settings.ui[key] = value;
      changed = true;
    }
    if (confirmed && (value === false ? confirmed.ui[key] : confirmed.ui[key] > value)) {
      // Исходный снимок нужен для сравнения правок, меняем только копию для отката.
      if (!fallback) fallback = Object.assign({}, confirmed.ui);
      fallback[key] = value;
    }
  }
  if (fallback) confirmedPanelBase = Object.assign({}, confirmedPanelBase, {
    settings: Object.assign({}, confirmed, { ui: fallback })
  });
  return changed;
}

// Multi-tab / external storage sync
try {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged &&
      typeof chrome.storage.onChanged.addListener === 'function') {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area === 'sync' && settings.ui.cloudSyncEnabled &&
          (changes[SETTINGS_KEY] || changes[GRADIENT_KEY] || changes[PRESET_KEY])) {
        restoreCloudSettings(false).catch(function () {});
      }
      if (area !== 'local') return;
      if (changes.fpMusicHistory && listensPanel?.open) renderMusicHistory();
      if (changes[CLOUD_ACK_KEY] && showCloudStatusHook && !isSelfStorageWrite(area, CLOUD_ACK_KEY, changes)) {
        showCloudStatusHook('');
      }
      syncLocalFontStorageChanges(changes);
      // Набор записывает общий выключатель и настройки вместе. Включение
      // до обработки согласия запустило бы 7TV с прежним выбором вкладки.
      var globalChange = changes[GLOBAL_ENABLED_KEY] && !isSelfStorageWrite(area, GLOBAL_ENABLED_KEY, changes);
      var enableAfterSettings = globalChange && changes[GLOBAL_ENABLED_KEY].newValue !== false && changes[SETTINGS_KEY];
      if (globalChange && !enableAfterSettings) setGlobalEnabled(changes[GLOBAL_ENABLED_KEY].newValue !== false, false, false);
      if (area === 'local' && changes[ONBOARDING_KEY] && !isSelfStorageWrite(area, ONBOARDING_KEY, changes)) {
        syncStarterSettingsChoice(changes[ONBOARDING_KEY].newValue, true);
      }
      if (area === 'local' && changes[SEEN_BADGES_KEY] && !isSelfStorageWrite(area, SEEN_BADGES_KEY, changes)) {
        seenFeaturesSet = new Set(core.normalizeSeenFeatures(changes[SEEN_BADGES_KEY].newValue));
        syncNewFeatureBadges();
        syncDiscussionHeroBar(true);
        applyPostEnhancements(false);
      }
      if (area === 'local' && changes[THREADS_DATA_KEY] && !isSelfStorageWrite(area, THREADS_DATA_KEY, changes)) {
        var td = changes[THREADS_DATA_KEY].newValue || {};
        threadsData = {
          bookmarks: core.normalizeThreadRecords(td.bookmarks, 40),
          postBookmarks: core.normalizePostBookmarks(td.postBookmarks, 100),
          personalPins: core.normalizeThreadRecords(td.personalPins, 30),
          history: core.normalizeThreadRecords(td.history, 25),
          readKeys: core.normalizeReadKeys(td.readKeys, 200),
          stats: {
            totalOpens: core.clampNumber(td.stats && td.stats.totalOpens, 0, 1000000, 0)
          }
        };
        renderThreadsList();
        if (typeof syncBookmarksFeedModalHook === 'function') {
          syncBookmarksFeedModalHook();
        }
        if (typeof syncStatsUiHook === 'function') {
          syncStatsUiHook();
        }
        syncDiscussionHeroBar(true);
        applyPostEnhancements(false);
      }
      if (area === 'local' && changes[USER_PROFILE_CACHE_KEY] && !isSelfStorageWrite(area, USER_PROFILE_CACHE_KEY, changes)) {
        userProfileCache = typeof core.pruneUserProfileCacheMap === 'function'
          ? core.pruneUserProfileCacheMap(changes[USER_PROFILE_CACHE_KEY].newValue, Date.now())
          : {};
        if (typeof syncThreadAvatarsHook === 'function') {
          syncThreadAvatarsHook();
        }
        if (typeof syncProfileCacheStatsHook === 'function') {
          syncProfileCacheStatsHook();
        }
      }
      if (changes[COMPOSER_TEMPLATES_KEY]) {
        // События импорта и следующего сохранения могут прийти уже после
        // обеих записей. Не пропускаем собственное обновление списка.
        var templates = core.normalizeComposerTemplates(changes[COMPOSER_TEMPLATES_KEY].newValue);
        if (safeJsonSignature(templates) !== safeJsonSignature(composerTemplates)) {
          composerTemplates = templates;
          if (typeof refreshComposerTemplatesUiHook === 'function') refreshComposerTemplatesUiHook();
        }
      }
      var dirty = false;
      var settingChange = changes[SETTINGS_KEY];
      var storedSettings = settingChange?.newValue;
      // Движения ползунка не меняют облачную метку. До доставки собственного
      // события прежний снимок другой вкладки не должен вернуть громкость
      // или запустить уже выключенный плеер. При записи без изменения поля
      // браузер может прислать только метаданные.
      var deliveredId = changes[WRITE_META_KEY]?.newValue?.writeId;
      var ownMusicChange = pendingMusicWrites.has(deliveredId);
      if (ownMusicChange) {
        confirmProfileVolume(deliveredId);
        // Фон объединяет соседние движения ползунка в одну запись.
        // Событие последнего движения подтверждает и все предыдущие.
        for (var musicId of pendingMusicWrites.keys()) {
          pendingMusicWrites.delete(musicId);
          if (musicId === deliveredId) break;
        }
      }
      // Пока доставлялось событие соседней вкладки, мы могли уже сохранить
      // более новую ревизию. Откат её метки отменил бы таймер отправки в sync.
      // Во время записи своя метка ещё предварительная. Другие ключи независимы.
      var incomingSettingsTimestamp = settingChange && getSettingsStorageTimestamp(storedSettings);
      // Первое локальное изменение музыки не создаёт облачную метку.
      // Нулевой снимок с идентификатором записи тоже может опоздать.
      if (storedSettings && (incomingSettingsTimestamp > 0 || deliveredId) &&
          incomingSettingsTimestamp < (pendingLocalSettingsWrite ? panelAppearanceUpdatedAt : settingsStorageUpdatedAt)) {
        settingChange = null;
      }
      var sevenTvWasEnabled = settingChange && settings.ui.sevenTvEnabled === true;
      // Тумблер 7TV не создаёт облачную ревизию. Из такого события берём
      // только согласие, чтобы не заменить остальную часть настроек.
      var sevenTvChoiceOnly = settingChange && !changes[WRITE_META_KEY] && storedSettings?.ui &&
        (settingChange.oldValue?.ui?.sevenTvEnabled === true) !== (storedSettings.ui.sevenTvEnabled === true) &&
        getSettingsStorageTimestamp(settingChange.oldValue) === incomingSettingsTimestamp;
      // Во время записи заметки или сброса подмена полей между двумя правками
      // выглядела бы как ручная отмена первой. Согласия применяем сразу,
      // остальное придёт из снимка последней записи под блокировкой.
      var keepQueuedEdit = settingChange && !sevenTvChoiceOnly && pendingPanelBase;
      // Снимок нужен и во время записи другого поля. После выхода из очереди
      // в хранилище и в панели уже будет зимняя палитра.
      var previousSettings = changes[SETTINGS_KEY]?.oldValue;
      if (storedSettings?.ui?.newYearMode === true && !pendingNewYearMode &&
          !(previousSettings?.ui || settings.ui).newYearMode &&
          (settingChange || (settings.ui.newYearMode && !preNewYearSnapshot))) {
        captureNewYearSnapshot(previousSettings ? core.normalizeSettings(previousSettings) : settings,
          changes[GRADIENT_KEY]?.oldValue ? core.normalizeGradient(changes[GRADIENT_KEY].oldValue) : gradient);
      }
      if (settingChange && (keepQueuedEdit || changes[WRITE_META_KEY]?.newValue?.cloudChoice) && storedSettings?.ui) {
        dirty = settings.ui.cloudSyncEnabled !== (storedSettings.ui.cloudSyncEnabled === true);
        settings.ui.cloudSyncEnabled = storedSettings.ui.cloudSyncEnabled === true;
        // Свой ввод уже показан. К моменту доставки пользователь мог снова передвинуть ползунок.
        if (!ownMusicChange && applyQueuedMusicLimits(previousSettings?.ui, storedSettings.ui)) dirty = true;
        settingsStorageUpdatedAt = Math.max(settingsStorageUpdatedAt, incomingSettingsTimestamp);
        if (!settings.ui.cloudSyncEnabled && showCloudStatusHook) showCloudStatusHook('');
      } else if (settingChange && !sevenTvChoiceOnly && !isSelfStorageWrite(area, SETTINGS_KEY, changes)) {
        if (!pendingLocalSettingsWrite) settingsStorageUpdatedAt = incomingSettingsTimestamp;
        var incoming = core.normalizeSettings(storedSettings);
        if (pendingMusicWrites.size && incomingSettingsTimestamp === panelAppearanceUpdatedAt) {
          incoming.ui.profileMusicEnabled = settings.ui.profileMusicEnabled;
          incoming.ui.profileMusicVolume = settings.ui.profileMusicVolume;
          incoming.ui.profileMusicHistory = settings.ui.profileMusicHistory;
        }
        settings = incoming;
        if (!storedSettings?.cloudWriteId && showCloudStatusHook) showCloudStatusHook('');
        settings.enabled = true;
        dirty = true;
      } else if (settingChange && !sevenTvChoiceOnly && storedSettings?.ui) {
        // Запоздалое событие из другой вкладки могло заменить список между
        // подтверждением нашей записи и доставкой её собственного события.
        var savedNotes = core.normalizeUserNotesMap(storedSettings.ui.userNotes);
        if (safeJsonSignature(savedNotes) !== safeJsonSignature(settings.ui.userNotes)) {
          settings.ui.userNotes = savedNotes;
          dirty = true;
        }
      }
      if (settingChange) {
        // Переключения 7TV могут иметь одну метку. Отзыв применяем сразу,
        // а перед запуском проверяем, что позднее включение ещё актуально.
        var revision = ++sevenTvConsentRevision;
        var allowSevenTv = storedSettings?.ui?.sevenTvEnabled === true;
        settings.ui.sevenTvEnabled = sevenTvWasEnabled && allowSevenTv;
        if (sevenTvWasEnabled && !allowSevenTv) dirty = true;
        if (!sevenTvWasEnabled && allowSevenTv) checkSevenTvBeforeStart(revision);
      }
      // Заметка уже могла прочитать это оформление, а пользователь — поменять
      // его снова. Отдельные события без ревизии настроек по-прежнему принимаем.
      var staleAppearance = keepQueuedEdit || (storedSettings && (incomingSettingsTimestamp > 0 || deliveredId) &&
        incomingSettingsTimestamp < panelAppearanceUpdatedAt);
      if (!staleAppearance && changes[GRADIENT_KEY] && !isSelfStorageWrite(area, GRADIENT_KEY, changes)) {
        gradient = core.normalizeGradient(changes[GRADIENT_KEY].newValue);
        dirty = true;
      }
      if (!staleAppearance && changes[PRESET_KEY] && !isSelfStorageWrite(area, PRESET_KEY, changes)) {
        replacePanelPresets(core.normalizePresetsArray(changes[PRESET_KEY].newValue));
        refreshPresets();
      }
      if (enableAfterSettings) setGlobalEnabled(true, false, false);
      if (dirty) {
        if (!pendingPanelBase) confirmedPanelBase = capturePanelBase(settings);
        if (!enableAfterSettings) syncForumThemeRoot();
        syncUiControls();
        syncGradientControls();
        renderColorControls();
        if (!enableAfterSettings) {
          applyPostEnhancements(true);
          if (typeof syncProfileEnhancementsHook === 'function') syncProfileEnhancementsHook(true);
        }
      }
    });
  }
} catch (_error) {
  // ignore outside extension storage
}

syncPanelUiAfterSyncHook = function () {
  syncUiControls();
  syncGradientControls();
  renderColorControls();
  refreshPresets();
};

// Expose safe toggle hook for sandbox button
window.__FORUM_PLUS_TOGGLE_PANEL = togglePanel;
