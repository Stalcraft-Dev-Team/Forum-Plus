// @ts-nocheck
// Тумблеры настроек панели, сброс и случайная тема.
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// VIP, muted, keyword & stop-word lists
// Re-applying to every post is a full pass: while the user types, run it once after a short pause.
var userListApplyTimer = null;
panel.querySelectorAll('[data-user-list]').forEach(function (input) {
  input.addEventListener('input', function () {
    var key = input.dataset.userList;
    var limit = key === 'vipUsers' || key === 'highlightKeywords' ? 30 : key === 'feedStopWords' ? 40 : 50;
    var parsed = core.parseUserListInput(input.value, limit);
    var nextUi = Object.assign({}, settings.ui, { [key]: parsed });
    settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
    clearTimeout(userListApplyTimer);
    userListApplyTimer = setTimeout(function () {
      userListApplyTimer = null;
      applyPostEnhancements(true);
    }, 200);
    if (typeof syncStatsUiHook === 'function') syncStatsUiHook();
    saveStorage();
    var msg = key === 'feedStopWords'
      ? 'Стоп-слова обновлены'
      : key === 'highlightKeywords'
        ? 'Ключевые слова обновлены'
        : 'Список пользователей обновлён';
    setStatus(msg);
  });
});

// Согласие на 7TV остаётся в этом браузере. Меняем только одно поле без
// новой облачной ревизии. При отзыве удаляем ключ (по умолчанию выключено),
// чтобы запись помещалась даже при полностью исчерпанной квоте.
async function saveSevenTvChoice(input) {
  // Экспорт и восстановление из облака должны видеть выбор с момента клика,
  // даже когда доступ к хранилищу ещё занимает другая правка панели.
  var choice = trackBackupWrite(writeSevenTvChoice(input));
  pendingSevenTvChoice = choice;
  try {
    return await choice;
  } finally {
    if (pendingSevenTvChoice === choice) pendingSevenTvChoice = null;
  }
}

async function writeSevenTvChoice(input) {
  var enabled = input.checked;
  input.disabled = true;
  input.checked = settings.ui.sevenTvEnabled;
  try {
    var storage = getExtensionStorage('local');
    if (!storage) {
      setStatus('Не удалось прочитать настройки. Выбор 7TV не сохранён.');
      return;
    }
    var choiceRevision;
    // Занимаем очередь при нажатии, чтобы более поздний выбор набора
    // не обогнал тумблер. Ждём предыдущую правку только перед чтением.
    var lock = { previousWrite: pendingLocalSettingsWrite };
    var saving = withLocalSettingsLock(storage, function (stored) {
      var before = stored || settings;
      var next = Object.assign({}, before, { ui: Object.assign({}, before.ui) });
      if (!stored) {
        next.ui.cloudSyncEnabled = false;
        delete next.cloudWriteId;
      }
      if (enabled) next.ui.sevenTvEnabled = true;
      else delete next.ui.sevenTvEnabled;
      choiceRevision = sevenTvConsentRevision;
      return storage.set({ [SETTINGS_KEY]: next });
    }, [], lock);
    // В других вкладках выбор применит onChanged. Здесь сразу после
    // подтверждения записи меняем только один флаг, сохраняя другие правки.
    var pending = saving.then(function () { return true; }, function () { return false; });
    pendingLocalSettingsWrite = pending;
    await saving;
    // После разрыва порта другая вкладка могла успеть изменить выбор
    // до подтверждения нашей записи. Поздний ответ не заменяет свежий отзыв.
    if (lock.disconnected || (choiceRevision !== sevenTvConsentRevision && settings.ui.sevenTvEnabled !== enabled)) {
      var latest = await recoverPanelSnapshot([SETTINGS_KEY]);
      if (!latest) {
        applyStoredConsents(false, settings.ui.cloudSyncEnabled);
        setStatus('Не удалось проверить выбор 7TV. Обновите страницу форума.');
        return;
      }
      if ((latest[SETTINGS_KEY]?.ui?.sevenTvEnabled === true) !== enabled) {
        applyStoredConsents(!enabled, settings.ui.cloudSyncEnabled);
        setStatus('Выбор 7TV уже изменён в другой вкладке.');
        return;
      }
    }
    applyStoredConsents(enabled, settings.ui.cloudSyncEnabled);
    setStatus('Настройка 7TV сохранена');
    return true;
  } catch (error) {
    var reason = /quota|disk full|out of space/i.test(String(error))
      ? 'Недостаточно места в хранилище расширения.' : 'Ошибка хранилища расширения.';
    setStatus(reason + (enabled ? ' Не удалось включить 7TV.' : ' Не удалось выключить 7TV.'));
  } finally {
    if (pendingLocalSettingsWrite === pending) pendingLocalSettingsWrite = null;
    input.checked = settings.ui.sevenTvEnabled;
    input.disabled = false;
  }
}

async function saveCloudSyncChoice(input) {
  var enabled = input.checked;
  var before = settings;
  var choice = { cloudChoice: enabled };
  input.disabled = true;
  input.checked = settings.ui.cloudSyncEnabled;
  clearTimeout(saveTimer);
  try {
    var saved = await savePanelStorage({ [SETTINGS_KEY]: settings }, function () {
      showCloudStatusHook('Не удалось сохранить выбор синхронизации. Проверьте свободное место и повторите попытку.');
    }, choice);
    if (!saved) return;
    if (choice.reconciled) return;
    // До onChanged редактор ещё может показывать старую копию. Подхватим
    // данные, на которых сохранён выбор, если не началась следующая правка.
    if (settings === before) {
      settings = core.normalizeSettings(choice.savedSettings);
      syncForumThemeRoot();
      syncUiControls();
      applyPostEnhancements(true);
    }
    settings.ui.cloudSyncEnabled = enabled;
    showCloudStatusHook(enabled ? cloudSyncProgress : '');
    if (!enabled) setStatus('Синхронизация отключена');
  } finally {
    input.checked = settings.ui.cloudSyncEnabled;
    input.disabled = false;
  }
}

// Доступ запрашивается отдельно от включения музыки и открытия профиля.
var soundCloudAccessButton = panel.querySelector('[data-sc-access]');
soundCloudAccessButton?.addEventListener('click', async function (event) {
  if (!event.isTrusted || soundCloudAccessButton.disabled) return;
  var status = panel.querySelector('[data-sc-status]');
  soundCloudAccessButton.disabled = true;
  try {
    var result = await chrome.runtime.sendMessage({ type: 'FP_REQUEST_SOUNDCLOUD_ACCESS' });
    if (!result?.ok) throw new Error('access');
    status.textContent = result.granted
      ? 'Доступ к SoundCloud уже есть.'
      : 'Подтвердите доступ в открывшемся окне, затем повторите действие на форуме.';
  } catch (_) {
    status.textContent = 'Не удалось проверить доступ. Обновите страницу форума и попробуйте ещё раз.';
  } finally {
    soundCloudAccessButton.disabled = false;
  }
});

// Профиль обновляют также наблюдатель DOM и общий проход по постам.
// До подтверждения записи фоновый процесс ещё видит музыку выключенной.
var pendingProfileMusicEnable = null;
function saveLocalMusicSetting(key) {
  return saveStorage(null, { localMusicKey: key, keepGradient: true });
}

async function saveProfileMusicEnable() {
  var saving = saveLocalMusicSetting('profileMusicEnabled');
  pendingProfileMusicEnable = saving;
  var saved = await saving;
  if (pendingProfileMusicEnable !== saving) return;
  pendingProfileMusicEnable = null;
  // Другая вкладка могла успешно включить музыку до отказа нашей записи.
  if (!saved && !confirmedPanelBase?.settings.ui.profileMusicEnabled) settings.ui.profileMusicEnabled = false;
  syncUiControls();
  if (settings.ui.profileMusicEnabled) {
    syncProfilePageEnhancements(false);
    if (saved) setStatus('Настройка обновлена');
  }
}

// Appearance & Feature toggles / ranges / segmented controls
panel.querySelectorAll('[data-ui-toggle]').forEach(function (input) {
  input.addEventListener('change', function () {
    var key = input.dataset.uiToggle;
    if (key === 'sevenTvEnabled') return saveSevenTvChoice(input);
    if (key === 'cloudSyncEnabled') return saveCloudSyncChoice(input);
    var nextUi = Object.assign({}, settings.ui, { [key]: input.checked });
    settings = core.normalizeSettings(Object.assign({}, settings, {
      ui: nextUi,
      highlightHoveredPost: key === 'hoverHighlight' ? input.checked : settings.highlightHoveredPost
    }));
    if (key === 'profileMusicEnabled') {
      if (input.checked) return saveProfileMusicEnable();
      pendingProfileMusicEnable = null;
    }
    syncForumThemeRoot();
    syncUiControls();
    if ((key === 'gifAvatarFreezeOnHover' || key === 'profileThemesEnabled') && !input.checked && typeof clearHoveredGifAvatarFreezeHook === 'function') {
      clearHoveredGifAvatarFreezeHook();
    }
    if (key === 'showUserNotes') {
      if (!input.checked) closeNotePopover();
      syncProfilePageEnhancements(false);
    }
    if (key === 'profileEditButtonVisible' || key === 'profileMusicEnabled' || key === 'profileThemesEnabled') {
      syncProfilePageEnhancements(false);
    }
    applyPostEnhancements(true);
    if (key === 'profileMusicEnabled' || key === 'profileMusicHistory') saveLocalMusicSetting(key);
    else saveStorage();

    setStatus('Настройка обновлена');
  });
});

panel.querySelectorAll('[data-ui-range]').forEach(function (range) {
  range.addEventListener('input', function () {
    var key = range.dataset.uiRange;
    var nextUi = Object.assign({}, settings.ui, { [key]: Number(range.value) });
    settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
    syncForumThemeRoot();
    syncUiControls();
    if (key === 'profileMusicVolume') {
      updateProfileMusicVolume();
      return saveLocalMusicSetting(key);
    }
    if (key === 'postFontSize' || key === 'postLineHeight') {
      showFontPreviewPopup(settings.ui.postFontFamily, 'metrics');
    }
    if (key === 'longPostMaxHeight' || key === 'postFontSize' || key === 'postLineHeight' || key === 'feedMaxWidth') {
      schedulePostEnhancements();
    }
    saveStorage();
  });
});

panel.querySelectorAll('[data-ui-seg]').forEach(function (group) {
  var key = group.dataset.uiSeg;
  group.querySelectorAll('[data-seg-val]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var nextUi = Object.assign({}, settings.ui, { [key]: btn.dataset.segVal });
      settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
      syncForumThemeRoot();
      syncUiControls();
      saveStorage();
      if (key === 'profileMusicStyle' && profileMusic && (profileMusic.audio || profileMusic.widget)) {
        refreshProfileMusicBar(profileMusic);
      }
      setStatus(key === 'profileMusicStyle' || key === 'rainFps' || key === 'liquidGlassMode' ? 'Настройка эффекта сохранена' : 'Расположение обновлено');
    });
  });
});

var resetUiBtn = panel.querySelector('[data-reset-ui]');
if (resetUiBtn) {
  resetUiBtn.addEventListener('click', async function () {
    if (resetUiBtn.disabled) return;
    resetUiBtn.disabled = true;
    var nextSettings = core.normalizeSettings(Object.assign({}, settings, {
      highlightHoveredPost: core.DEFAULT_UI_CONFIG.hoverHighlight,
      // Reset the controls without deleting saved lists and personal notes.
      ui: Object.assign({}, core.DEFAULT_UI_CONFIG, {
        userNotes: settings.ui.userNotes,
        vipUsers: settings.ui.vipUsers,
        feedStopWords: settings.ui.feedStopWords,
        highlightKeywords: settings.ui.highlightKeywords,
        installedCatalogFonts: settings.ui.installedCatalogFonts
      })
    }));
    clearTimeout(saveTimer);
    try {
      var reset = { reset: true };
      var saved = await safeStorageSet({
        [SETTINGS_KEY]: nextSettings,
        [ONBOARDING_KEY]: STARTER_RESET_PENDING
      }, 'local', undefined, undefined, reset);
      if (!saved) {
        setStatus('Не удалось сбросить вид и функции');
        return;
      }
      // Хранилище уже применило подтверждённый снимок вместе с актуальными списками.
      if (reset.reconciled && reset.stage !== STARTER_RESET_PENDING) return;
      setStatus('Вид и функции сброшены к стандарту');
      closePanel();
      syncStarterSettingsChoice(STARTER_RESET_PENDING);
    } finally {
      resetUiBtn.disabled = false;
    }
  });
}

var randomThemeBtn = panel.querySelector('[data-random]');
if (randomThemeBtn) {
  randomThemeBtn.addEventListener('click', function () {
  var h = Math.floor(Math.random() * 360);
  var s = 44 + Math.floor(Math.random() * 28);
  var l = 14 + Math.floor(Math.random() * 14);
  var bg = core.hslToHex(h, s, l);
  var surface = core.hslToHex(h, Math.max(18, s - 8), Math.min(l + 8, 38));
  var text = core.hslToHex(h, 12, 94);
  var accent = core.hslToHex((h + 35 + Math.floor(Math.random() * 85)) % 360, 76, 62);

  settings = core.normalizeSettings(Object.assign({}, settings, {
    forumTheme: 'custom',
    enabled: true,
    customTheme: {
      bg: bg,
      surface: surface,
      text: text,
      accent: accent,
      header: core.mixHexColors(bg, '#000000', 0.2),
      control: core.mixHexColors(surface, text, 0.12),
      border: core.mixHexColors(surface, text, 0.2),
      muted: core.mixHexColors(text, bg, 0.44)
    }
  }));
  gradient = core.normalizeGradient({
    enabled: true,
    color: core.hslToHex((h + 68) % 360, 58, Math.min(l + 22, 52)),
    angle: 95 + Math.floor(Math.random() * 170),
    intensity: 55 + Math.floor(Math.random() * 35)
  });

  syncForumThemeRoot();
  syncLauncherAndPanelLayout();
  syncGradientControls();
  saveStorage(null, { replaceTheme: true });
  renderColorControls();
  setStatus('Случайная тема создана');
  });
}

var listensPanel = panel.querySelector('.fp-listens');
var listensClear = listensPanel?.querySelector('button');
var musicHistoryRenderRevision = 0;
listensPanel?.addEventListener('toggle', renderMusicHistory);
listensClear?.addEventListener('click', function () {
  if (window.confirm('Очистить историю прослушивания на этом устройстве?')) saveMusicListen(null);
});

function saveMusicListen(entry, previous) {
  return trackBackupWrite(persistMusicListen(entry, previous));
}

async function persistMusicListen(entry, previous) {
  try {
    var storage = getExtensionStorage('local');
    await withLocalSettingsLock(storage, function (current, local) {
      if (entry && (current?.ui?.profileMusicHistory !== true || current.ui.profileMusicEnabled !== true)) return;
      var rows = core.normalizeMusicHistory(local.fpMusicHistory);
      if (previous) {
        // После очистки, импорта или нового прослушивания не воссоздаём
        // запись и не сдвигаем её вверх в истории.
        var row = rows.find(function (item) {
          return item.url === previous.url && item.user === previous.user &&
            item.time === previous.time && item.title === previous.title;
        });
        if (!row) return;
        row.title = entry.title;
        return storage.set({ fpMusicHistory: rows });
      }
      return storage.set({ fpMusicHistory: entry ? core.normalizeMusicHistory([entry].concat(rows)) : [] });
    }, ['fpMusicHistory']);
    return true;
  } catch (_) {
    setStatus(entry ? 'Не удалось сохранить прослушивание.' : 'Не удалось очистить историю прослушивания.');
    return entry ? false : { musicClearFailed: true };
  }
}

async function renderMusicHistory() {
  var revision = ++musicHistoryRenderRevision;
  var list = listensPanel.querySelector('div');
  list.replaceChildren();
  listensClear.hidden = true;
  if (!listensPanel.open) return;
  var data = await safeStorageGet(['fpMusicHistory'], 'local');
  if (!data || !listensPanel.open || revision !== musicHistoryRenderRevision) return;
  var rows = core.normalizeMusicHistory(data.fpMusicHistory);
  if (!rows.length) list.textContent = 'Здесь появятся треки из прослушанных профилей.';
  listensClear.hidden = !rows.length;
  rows.forEach(function (item) {
    var row = document.createElement('div');
    var track = document.createElement('a');
    track.textContent = item.title || 'Открыть трек';
    track.href = item.url;
    track.target = '_blank';
    track.rel = 'noopener noreferrer';
    var user = document.createElement('a');
    user.textContent = '@' + item.user;
    user.href = '/u/' + encodeURIComponent(item.user.toWellFormed());
    var time = document.createElement('time');
    time.textContent = new Date(item.time).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
    row.append(track, user, time);
    list.appendChild(row);
  });
}
