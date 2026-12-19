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

// Appearance & Feature toggles / ranges / segmented controls
panel.querySelectorAll('[data-ui-toggle]').forEach(function (input) {
  input.addEventListener('change', function () {
    var key = input.dataset.uiToggle;
    var nextUi = Object.assign({}, settings.ui, { [key]: input.checked });
    settings = core.normalizeSettings(Object.assign({}, settings, {
      ui: nextUi,
      highlightHoveredPost: key === 'hoverHighlight' ? input.checked : settings.highlightHoveredPost
    }));
    syncForumThemeRoot();
    syncUiControls();
    if ((key === 'gifAvatarFreezeOnHover' || key === 'profileThemesEnabled') && !input.checked && typeof clearHoveredGifAvatarFreezeHook === 'function') {
      clearHoveredGifAvatarFreezeHook();
    }
    if (key === 'showUserNotes') {
      if (!input.checked) closeNotePopover();
      syncProfilePageEnhancements(false);
    }
    if (key === 'profileEditButtonVisible') {
      syncProfilePageEnhancements(false);
    }
    applyPostEnhancements(true);
    saveStorage();

    if (key === 'cloudSyncEnabled' && input.checked) {
      safeStorageGet([SETTINGS_KEY, GRADIENT_KEY, PRESET_KEY], 'sync').then(function (syncData) {
        if (syncData && syncData[SETTINGS_KEY]) {
          setStatus('Синхронизация включена и связана с Chrome Sync');
        } else {
          setStatus('Текущие настройки сохранены в Chrome Sync');
        }
      });
    } else {
      setStatus('Настройка обновлена');
    }
  });
});

panel.querySelectorAll('[data-ui-range]').forEach(function (range) {
  range.addEventListener('input', function () {
    var key = range.dataset.uiRange;
    var nextUi = Object.assign({}, settings.ui, { [key]: Number(range.value) });
    settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
    syncForumThemeRoot();
    syncUiControls();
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
      setStatus(key === 'rainFps' || key === 'liquidGlassMode' ? 'Настройка эффекта сохранена' : 'Расположение обновлено');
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
      var saved = await safeStorageSet({
        [SETTINGS_KEY]: nextSettings,
        [GRADIENT_KEY]: gradient,
        [PRESET_KEY]: presets.slice(0, 5),
        [ONBOARDING_KEY]: STARTER_RESET_PENDING
      }, 'local');
      if (!saved) {
        setStatus('Не удалось сбросить вид и функции');
        return;
      }
      settings = nextSettings;
      syncForumThemeRoot();
      syncUiControls();
      applyPostEnhancements();
      setStatus('Вид и функции сброшены к стандарту');
      closePanel();
      syncStarterSettingsChoice(STARTER_RESET_PENDING, true);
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
  saveStorage();
  renderColorControls();
  setStatus('Случайная тема создана');
  });
}
