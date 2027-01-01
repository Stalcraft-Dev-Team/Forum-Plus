// @ts-nocheck
// Карточки тем панели, новогодний режим и выбор эффектов (`toggleNewYearMode`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Extension Themes + New Year Mode + Jan 11 Countdown inside "Настройки" tab
var extThemesGrid = panel.querySelector('[data-ext-themes]');
var nyCountdownEl = panel.querySelector('[data-ny-countdown]');
var nyCountdownLblEl = panel.querySelector('[data-ny-countdown-lbl]');
var catalogCountEl = panel.querySelector('[data-catalog-count]');
var nyCountdownInterval = null;
var nyAutoStopTimer = null;
var pendingNewYearMode = null;
var newYearRetryAfter = 0;

function renderExtensionThemeCards() {
  if (!extThemesGrid) return;
  var themes = Array.isArray(core.EXTENSION_THEMES) ? core.EXTENSION_THEMES : [];
  var curId = settings.ui.extensionTheme || 'classic';
  extThemesGrid.innerHTML = '';

  themes.forEach(function (t) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fp-ext-theme-card';
    btn.setAttribute('aria-pressed', String(t.id === curId));

    var sw = document.createElement('span');
    sw.className = 'qr-swatch';
    (t.swatches || []).forEach(function (c) {
      var iEl = document.createElement('i');
      iEl.style.background = c;
      sw.appendChild(iEl);
    });

    var info = document.createElement('span');
    info.className = 'fp-ext-theme-info';
    var nEl = document.createElement('span');
    nEl.className = 'fp-ext-theme-name';
    nEl.textContent = t.name;
    var dEl = document.createElement('span');
    dEl.className = 'fp-ext-theme-desc';
    dEl.textContent = t.desc;
    info.append(nEl, dEl);

    btn.append(sw, info);
    if (t.id === curId) {
      var tag = document.createElement('span');
      tag.className = 'fp-ext-theme-tag';
      tag.textContent = 'Активна';
      btn.appendChild(tag);
    }

    btn.addEventListener('click', function () {
      var nextUi = Object.assign({}, settings.ui, { extensionTheme: t.id });
      settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
      syncForumThemeRoot();
      syncUiControls();
      saveStorage(null, { themeUi: { extensionTheme: t.id } });
      setStatus('Тема расширения «' + t.name + '» включена');
    });

    extThemesGrid.appendChild(btn);
  });
}

function padTwo(n) {
  return n < 10 ? '0' + n : String(n);
}

// Секундный счётчик нужен только на вкладке настроек. Срок отключения
// проверяем и при закрытой панели, в том числе после сна компьютера.
function onJan11Timer() {
  nyAutoStopTimer = null;
  checkJan11AutoStop();
}

document.addEventListener('visibilitychange', function () {
  if (!document.hidden && nyAutoStopTimer) checkJan11AutoStop();
});

function scheduleJan11AutoStop(target, delay) {
  if (nyAutoStopTimer?.target === target) return;
  if (nyAutoStopTimer) clearTimeout(nyAutoStopTimer.id);
  nyAutoStopTimer = null;
  if (!target) return;
  // В ноябре до января больше предельной задержки браузерного таймера.
  var id = setTimeout(onJan11Timer, Math.min(2147483647, Math.ceil(delay)));
  nyAutoStopTimer = { id: id, target: target };
}

function checkJan11AutoStop(cd) {
  if (!settings.ui.newYearMode || !settings.ui.newYearAutoStopJan11) {
    scheduleJan11AutoStop();
    return false;
  }
  var info = cd || core.getNewYearCountdown();
  if (info.isHolidaySeason && info.remainingMs > 0) {
    scheduleJan11AutoStop(info.targetTimestamp, info.remainingMs);
    return false;
  }
  // Восстановление панели при отказе записи тоже обновляет отсчёт.
  if (pendingNewYearMode) return false;
  var retryIn = newYearRetryAfter - performance.now();
  if (retryIn > 0) {
    scheduleJan11AutoStop(newYearRetryAfter, retryIn);
    return false;
  }
  scheduleJan11AutoStop();
  toggleNewYearMode(false, true);
  return true;
}

function updateNewYearCountdownUi() {
  if (typeof core.getNewYearCountdown !== 'function') return;
  var cd = core.getNewYearCountdown();
  if (checkJan11AutoStop(cd)) {
    return;
  }
  if (nyCountdownLblEl) {
    nyCountdownLblEl.textContent = cd.isHolidaySeason
      ? ('До окончания новогоднего сезона (11 января ' + cd.targetYear + '):')
      : ('До следующего 11 января (' + cd.targetYear + '):');
  }
  if (nyCountdownEl) {
    nyCountdownEl.textContent =
      cd.days + ' дн. ' + padTwo(cd.hours) + ':' + padTwo(cd.minutes) + ':' + padTwo(cd.seconds);
  }
}

function syncCountdownTimerState() {
  var shouldRun = panel.classList.contains('open') && activeTab === 'settings';
  if (shouldRun && !nyCountdownInterval) {
    updateNewYearCountdownUi();
    nyCountdownInterval = window.setInterval(updateNewYearCountdownUi, 1000);
  } else if (!shouldRun && nyCountdownInterval) {
    window.clearInterval(nyCountdownInterval);
    nyCountdownInterval = null;
  }
}

function captureNewYearSnapshot(source, sourceGradient, snapshot) {
  if (!snapshot) snapshot = preNewYearSnapshot = {};
  Object.assign(snapshot, {
    forumTheme: source.forumTheme,
    customTheme: clone(source.customTheme),
    gradient: clone(sourceGradient),
    extensionTheme: source.ui.extensionTheme
  });
}

async function toggleNewYearMode(enable, silentAutoStop) {
  var replaceTheme = enable || Boolean(preNewYearSnapshot);
  var change = {};
  pendingNewYearMode = change;
  if (enable) {
    if (!settings.ui.newYearMode) captureNewYearSnapshot(settings, gradient);
    var nyForum = core.NEW_YEAR_FORUM_THEME ? clone(core.NEW_YEAR_FORUM_THEME) : clone(settings.customTheme);
    var nyGrad = core.NEW_YEAR_GRADIENT ? clone(core.NEW_YEAR_GRADIENT) : gradient;
    settings = core.normalizeSettings(Object.assign({}, settings, {
      enabled: true,
      forumTheme: 'custom',
      customTheme: nyForum,
      ui: Object.assign({}, settings.ui, {
        newYearMode: true,
        extensionTheme: 'newyear'
      })
    }));
    gradient = core.normalizeGradient(nyGrad);
  } else {
    var restoreExt = settings.ui.extensionTheme === 'newyear' ? 'classic' : settings.ui.extensionTheme;
    var nextForumTheme = settings.forumTheme;
    var nextCustom = clone(settings.customTheme);
    if (preNewYearSnapshot) {
      nextForumTheme = preNewYearSnapshot.forumTheme;
      nextCustom = clone(preNewYearSnapshot.customTheme);
      gradient = core.normalizeGradient(preNewYearSnapshot.gradient);
      restoreExt = preNewYearSnapshot.extensionTheme || 'classic';
    }
    settings = core.normalizeSettings(Object.assign({}, settings, {
      forumTheme: nextForumTheme,
      customTheme: nextCustom,
      ui: Object.assign({}, settings.ui, {
        newYearMode: false,
        extensionTheme: restoreExt
      })
    }));
  }

  syncForumThemeRoot();
  syncUiControls();
  syncGradientControls();
  renderColorControls();
  var autoStop = silentAutoStop ? {} : null;
  // Между кликом и записью другая вкладка могла поменять палитру.
  // Включение и уже поставленное в очередь выключение делят один снимок.
  var snapshot = preNewYearSnapshot;
  function prepareWinter(current, storedGradient, payload) {
    if (!snapshot) return;
    if (enable) {
      if (!current?.ui?.newYearMode) {
        captureNewYearSnapshot(normalizePanelSettings(current), core.normalizeGradient(storedGradient), snapshot);
      }
      return;
    }
    var next = payload[SETTINGS_KEY];
    next.forumTheme = snapshot.forumTheme;
    next.customTheme = snapshot.customTheme;
    next.ui = Object.assign({}, next.ui, { extensionTheme: snapshot.extensionTheme });
    payload[GRADIENT_KEY] = snapshot.gradient;
  }
  var saved = await saveStorage(null, {
    autoStop: autoStop, replaceTheme: replaceTheme, prepareWinter: prepareWinter,
    themeUi: { newYearMode: enable, extensionTheme: settings.ui.extensionTheme }
  });
  if (pendingNewYearMode !== change) return;
  pendingNewYearMode = null;
  // Снимок нужен и при повторном выключении после неудачной записи.
  if (!settings.ui.newYearMode) preNewYearSnapshot = null;
  if (autoStop?.skipped) return;
  newYearRetryAfter = saved ? 0 : performance.now() + 60000;
  if (!saved) {
    checkJan11AutoStop();
    setStatus('Не удалось сохранить новогодний режим. Повторите попытку.');
    return;
  }
  if (settings.ui.newYearMode !== enable || (enable && checkJan11AutoStop())) return;
  if (silentAutoStop) {
    setStatus('Новогодний режим автоматически выключен (11 января)');
  } else {
    setStatus(enable ? 'Новогодний режим включён!' : 'Новогодний режим выключен');
  }
}

function syncNewYearAndSettingsUi() {
  var ui = settings.ui;
  if (!ui.newYearMode && !pendingNewYearMode) preNewYearSnapshot = null;
  panel.querySelectorAll('[data-ny-toggle]').forEach(function (inp) {
    var k = inp.dataset.nyToggle;
    if (k && Object.prototype.hasOwnProperty.call(ui, k)) {
      inp.checked = Boolean(ui[k]);
    }
  });
  if (catalogCountEl) {
    var cnt = Array.isArray(ui.installedCatalogFonts) ? ui.installedCatalogFonts.length : 0;
    catalogCountEl.textContent = cnt + ' установлено';
  }
  var catalogTotal = Array.isArray(core.FREE_FONT_CATALOG) ? core.FREE_FONT_CATALOG.length : 0;
  panel.querySelectorAll('[data-catalog-total]').forEach(function (el) {
    el.textContent = String(catalogTotal);
  });
  var installedCount = Array.isArray(ui.installedCatalogFonts) ? ui.installedCatalogFonts.length : 0;
  panel.querySelectorAll('[data-catalog-count-inline]').forEach(function (el) {
    el.textContent = installedCount + ' уст. · Каталог →';
  });
  var fcTotalEl = fontCatalogModal.querySelector('[data-fc-total]');
  if (fcTotalEl) {
    fcTotalEl.textContent = catalogTotal + ' бесплатных шрифтов · установлено ' + installedCount;
  }
  renderExtensionThemeCards();
  updateNewYearCountdownUi();
}

syncNewYearUiHook = syncNewYearAndSettingsUi;

panel.querySelectorAll('[data-ny-toggle]').forEach(function (inp) {
  inp.addEventListener('change', function () {
    var key = inp.dataset.nyToggle;
    if (key === 'newYearMode') {
      toggleNewYearMode(inp.checked, false);
      return;
    }
    var nextUi = Object.assign({}, settings.ui, { [key]: inp.checked });
    settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
    syncForumThemeRoot();
    syncUiControls();
    saveStorage();
    setStatus('Настройка новогоднего режима обновлена');
  });
});

var nyApplyThemeBtn = panel.querySelector('[data-ny-apply-theme]');
if (nyApplyThemeBtn) {
  nyApplyThemeBtn.addEventListener('click', function () {
    toggleNewYearMode(true, false);
  });
}

var restartObBtn = panel.querySelector('[data-restart-onboarding]');
if (restartObBtn) {
  restartObBtn.addEventListener('click', function () {
    closePanel();
    if (typeof startOnboardingGuideHook === 'function') {
      startOnboardingGuideHook();
    }
  });
}

renderExtensionThemeCards();
updateNewYearCountdownUi();

// Ambient background effect buttons (#36) — up to 2 simultaneous effects
var ambientGridEl = panel.querySelector('[data-ambient-effects]');
if (ambientGridEl && Array.isArray(core.AMBIENT_EFFECTS)) {
  var ambLabelMap = {};
  var initActiveAmb = typeof core.normalizeAmbientEffectsList === 'function'
    ? core.normalizeAmbientEffectsList(settings.ui.ambientEffects, settings.ui.ambientEffect)
    : [];
  ambientGridEl.innerHTML = '';
  core.AMBIENT_EFFECTS.forEach(function (eff) {
    ambLabelMap[eff.id] = eff.label;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('data-ambient-effect', eff.id);
    var pressed = eff.id === 'none' ? initActiveAmb.length === 0 : initActiveAmb.indexOf(eff.id) !== -1;
    btn.setAttribute('aria-pressed', String(pressed));
    btn.textContent = eff.label;
    if (eff.loadHint) {
      var loadHint = document.createElement('span');
      loadHint.className = 'fp-ambient-load';
      loadHint.textContent = eff.loadHint;
      btn.appendChild(loadHint);
    }
    btn.addEventListener('click', async function () {
      // Два нажатия «включить» в разных вкладках не должны выключить эффект.
      var enable = !settings.ui.ambientEffects.includes(eff.id);
      function editEffects(ui) {
        var next = ui.ambientEffects;
        if (eff.id === 'none') next = [];
        else if (!enable) next = next.filter(function (id) { return id !== eff.id; });
        else if (!next.includes(eff.id)) next = next.concat(eff.id).slice(-2);
        return { ambientEffects: next, ambientEffect: next[0] || 'none' };
      }
      var nextUi = Object.assign({}, settings.ui, editEffects(settings.ui));
      settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
      syncForumThemeRoot();
      syncUiControls();
      var saved = await saveStorage(null, { editList: editEffects });
      if (!saved || pendingLocalSettingsWrite) return;
      var next = settings.ui.ambientEffects;
      if (next.length === 0) {
        setStatus('Фоновые эффекты выключены');
      } else {
        setStatus('Эффекты (' + next.length + '/2): ' + next.map(function (id) { return ambLabelMap[id] || id; }).join(' + '));
      }
    });
    ambientGridEl.appendChild(btn);
  });
}
