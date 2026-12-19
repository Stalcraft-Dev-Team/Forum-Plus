// @ts-nocheck
// Быстрые кнопки под вкладками панели.
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

panel.querySelectorAll('[data-fast-toggle]').forEach(function (btn) {
  btn.addEventListener('click', function () {
    var key = btn.dataset.fastToggle;
    if (!key || !Object.prototype.hasOwnProperty.call(settings.ui, key)) return;
    var nextVal = !Boolean(settings.ui[key]);
    var nextUi = Object.assign({}, settings.ui, { [key]: nextVal });
    settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
    syncForumThemeRoot();
    syncUiControls();
    applyPostEnhancements(true);
    saveStorage();
    var fastLabels = {
      compactFeedEnabled: 'Компактный вид ленты',
      hidePinnedEnabled: 'Скрытие закреплённых тем',
      exactPostTimeEnabled: 'Точный формат времени',
      highlightKeywordsEnabled: 'Подсветка ключевых слов'
    };
    if (key === 'highlightKeywordsEnabled' && nextVal && (!settings.ui.highlightKeywords || !settings.ui.highlightKeywords.length)) {
      switchTab('features');
      var kwInp = panel.querySelector('[data-user-list="highlightKeywords"]');
      revealPanelSection(kwInp);
      if (kwInp) kwInp.focus();
      setStatus('Подсветка включена — введите ключевые слова через запятую');
      return;
    }
    setStatus((fastLabels[key] || 'Настройка') + (nextVal ? ' включено' : ' выключено'));
  });
});

var fastThemeBtn = panel.querySelector('[data-fast-forum-theme]');
if (fastThemeBtn) {
  fastThemeBtn.addEventListener('click', function () {
    var nextMode = settings.forumTheme === 'custom' ? 'default' : 'custom';
    var nextExtra = nextMode === 'custom' && settings.ui && settings.ui.redesignStalzoneEnabled
      ? { customTheme: clone(getTheme()) }
      : {};
    settings = core.normalizeSettings(Object.assign({}, settings, {
      forumTheme: nextMode,
      enabled: true
    }, nextExtra));
    syncForumThemeRoot();
    syncUiControls();
    applyPostEnhancements(true);
    saveStorage();
    setStatus(nextMode === 'custom' ? 'Включена ваша тема оформления' : 'Включено стандартное оформление форума');
  });
}

var fastBgBtn = panel.querySelector('[data-fast-bg-toggle]');
if (fastBgBtn) {
  fastBgBtn.addEventListener('click', function () {
    if (!settings.ui.bgImageUrl) {
      switchTab('appearance');
      var bgInp = panel.querySelector('[data-bg-url]');
      revealPanelSection(bgInp);
      if (bgInp) bgInp.focus();
      setStatus('Укажите ссылку или выберите файл для фоновой картинки');
      return;
    }
    var nextBgOn = !Boolean(settings.ui.bgImageEnabled);
    var nextUi = Object.assign({}, settings.ui, { bgImageEnabled: nextBgOn });
    settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
    syncForumThemeRoot();
    syncUiControls();
    saveStorage();
    setStatus(nextBgOn ? 'Фоновое изображение включено' : 'Фоновое изображение скрыто');
  });
}

var fastExtractBgBtn = panel.querySelector('[data-fast-extract-bg]');
if (fastExtractBgBtn) {
  fastExtractBgBtn.addEventListener('click', function () {
    if (settings.ui.bgImageUrl) {
      extractPaletteFromImageUrl(settings.ui.bgImageUrl, true);
    } else {
      switchTab('appearance');
      var inp = panel.querySelector('[data-bg-url]');
      revealPanelSection(inp);
      if (inp) inp.focus();
      setStatus('Укажите ссылку или выберите фон, чтобы подобрать палитру');
    }
  });
}

var fastOpenFeedBtn = panel.querySelector('[data-fast-open-feed]');
if (fastOpenFeedBtn) {
  fastOpenFeedBtn.addEventListener('click', function () {
    if (typeof openBookmarksFeedModal === 'function') {
      openBookmarksFeedModal();
    }
  });
}
