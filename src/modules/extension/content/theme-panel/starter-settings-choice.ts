// @ts-nocheck
// Выбор и подтверждение стартового набора функций Forum+.
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var starterSettingsCard = document.createElement('div');
starterSettingsCard.className = 'fp-ob-card fp-starter-card';
starterSettingsCard.dataset.starterSettings = '';
starterSettingsCard.hidden = true;
starterSettingsCard.innerHTML = [
  '<div data-starter-choice>',
  '  <h2>Выберите, с чего начать</h2>',
  '  <div class="fp-starter-choices">',
  '    <button type="button" data-starter-preset="keep" hidden>Оставить как есть</button>',
  '    <button type="button" data-starter-preset="qol">Только QoL</button>',
  '    <button type="button" data-starter-preset="qol-visual">QoL и визуальные правки</button>',
  '    <button type="button" data-starter-preset="off">Всё выключено</button>',
  '    <button type="button" data-starter-skip>Пропустить</button>',
  '  </div>',
  '</div>',
  '<div data-starter-confirm hidden>',
  '  <h2 data-starter-confirm-title tabindex="-1"></h2>',
  '  <p>Эти функции и модули будут включены. Forum+ выключит остальные улучшения и вернёт стандартное оформление форума.</p>',
  '  <ul data-starter-feature-list></ul>',
  '  <div class="fp-starter-actions">',
  '    <button type="button" data-starter-back>Назад</button>',
  '    <button type="button" data-starter-skip>Пропустить</button>',
  '    <button type="button" data-starter-apply>Применить набор</button>',
  '  </div>',
  '</div>',
  '<p data-starter-error role="alert" hidden></p>'
].join('\n');
onboardingOverlay.prepend(starterSettingsCard);

var starterChoiceScreen = starterSettingsCard.querySelector('[data-starter-choice]');
var starterConfirmScreen = starterSettingsCard.querySelector('[data-starter-confirm]');
var starterError = starterSettingsCard.querySelector('[data-starter-error]');
var starterPresetPending = '';
var starterSaveInProgress = false;
var starterGuidePending = false;
var starterQolModules = {
  'exbo-quick-reaction': 'Quick Reactions (быстрый ответ выключен)',
  'thread-preview': 'Превью тем и реакции',
  'true-ignore': 'True Ignore'
};

function showStarterChoiceScreen(focusPreset) {
  starterChoiceScreen.hidden = false;
  starterConfirmScreen.hidden = true;
  starterError.hidden = true;
  var buttons = Array.from(starterChoiceScreen.querySelectorAll('button:not([hidden])'));
  (buttons.find(function (b) { return b.dataset.starterPreset === focusPreset; }) || buttons[0])?.focus();
}

function syncStarterSettingsChoice(stage, hasExistingSettings, external) {
  if (stage === 'welcome-pending') {
    if (!external) openPendingOnboardingGuide();
    return;
  }
  if (stage === 'complete' || stage === 'guide-pending') {
    if (!starterSettingsCard.hidden) {
      starterSettingsCard.hidden = true;
      onboardingOverlay.hidden = true;
    }
    if (stage === 'guide-pending' && !external) startOnboardingGuide();
    return;
  }
  if (external && stage !== true && stage !== STARTER_RESET_PENDING) return;
  starterGuidePending = stage === true;
  starterChoiceScreen.querySelector('[data-starter-preset="keep"]').hidden = starterGuidePending && !hasExistingSettings;
  starterSettingsCard.hidden = false;
  onboardingOverlay.setAttribute('aria-label', 'Стартовые настройки Forum+');
  onboardingOverlay.hidden = false;
  showStarterChoiceScreen();
}

function handleStarterSettingsEscape() {
  if (starterSettingsCard.hidden || onboardingOverlay.hidden) return false;
  if (!starterSaveInProgress && !starterConfirmScreen.hidden) showStarterChoiceScreen(starterPresetPending);
  return true;
}

function showStarterSettingsConfirmation(preset, label) {
  starterPresetPending = preset;
  var title = starterConfirmScreen.querySelector('[data-starter-confirm-title]');
  var list = starterConfirmScreen.querySelector('[data-starter-feature-list]');
  var labels = Object.values(starterQolModules).concat(Object.values(core.STARTER_QOL_FEATURES));
  if (preset === 'qol-visual') labels = labels.concat(Object.values(core.STARTER_VISUAL_FEATURES));
  list.replaceChildren(...labels.map(function (item) {
    var entry = document.createElement('li');
    entry.textContent = item;
    return entry;
  }));
  title.textContent = label;
  starterChoiceScreen.hidden = true;
  starterConfirmScreen.hidden = false;
  starterError.hidden = true;
  title.focus();
}

async function saveStarterSelection(stage, values, includesQol, signal) {
  if (navigator.locks?.request) {
    try {
      var result = await navigator.locks.request(ONBOARDING_KEY, { signal: signal }, async function () {
        var qrKey = 'fpp_mod_exbo-quick-reaction_settings';
        var local = await safeStorageGet(includesQol ? [ONBOARDING_KEY, qrKey] : [ONBOARDING_KEY], 'local');
        if (!local || signal.aborted) return null;
        var current = local[ONBOARDING_KEY];
        if (current === 'complete' || current === 'guide-pending') return { stage: current, applied: false };
        var payload = Object.assign({ [ONBOARDING_KEY]: stage }, values);
        if (includesQol) {
          payload[qrKey] = Object.assign({}, local[qrKey], { enabled: true, showQuickReplyButton: false });
        }
        if (await safeStorageSet(payload, 'local')) return { stage: stage, applied: true };
        return null;
      });
      if (result) return result;
    } catch (_error) {
      // Some browser versions restrict Web Locks in content scripts.
    }
  }
  if (signal.aborted) return null;
  var writeMeta = markSelfStorageWrite(Object.assign({ [ONBOARDING_KEY]: stage }, values), 'local');
  return sendBgMessage({
    type: 'FP_SAVE_STARTER_SELECTION', stage: stage, values: values,
    includesQol: includesQol, writeMeta: writeMeta
  });
}

async function applyStarterSettings(preset) {
  if (starterSaveInProgress) return;
  starterSaveInProgress = true;
  starterError.hidden = true;
  starterSettingsCard.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
  var attempt = new AbortController();
  var timer;
  var timeout = new Promise(function (resolve) {
    timer = window.setTimeout(function () {
      attempt.abort();
      resolve(null);
    }, 8000);
  });
  try {
    var nextStage = starterGuidePending ? 'guide-pending' : 'complete';
    var response;
    if (preset === 'keep') {
      response = await Promise.race([saveStarterSelection(nextStage, null, false, attempt.signal), timeout]);
    } else {
      var includesQol = preset === 'qol' || preset === 'qol-visual';
      var selection = applyForumSettingsSelection(
        core.buildStarterForumSettings(settings, preset),
        Object.assign({}, gradient, { enabled: false }),
        includesQol ? Object.keys(starterQolModules) : [],
        async function (values) {
          if (attempt.signal.aborted) return false;
          response = await Promise.race([saveStarterSelection(nextStage, values, includesQol, attempt.signal), timeout]);
          return Boolean(response?.applied);
        }
      );
      await Promise.race([selection, timeout]);
    }
    var result = response?.stage;
    if (!result) throw new Error('Starter settings write failed');
    syncStarterSettingsChoice(result, false);
    if (result === 'complete') launch.focus();
  } catch (_error) {
    starterError.textContent = 'Не удалось сохранить выбор. Попробуйте ещё раз или пропустите этот шаг.';
    starterError.hidden = false;
  } finally {
    window.clearTimeout(timer);
    starterSaveInProgress = false;
    starterSettingsCard.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
  }
}

starterChoiceScreen.querySelectorAll('[data-starter-preset]').forEach(function (button) {
  button.addEventListener('click', function () {
    var preset = button.dataset.starterPreset;
    if (preset === 'qol' || preset === 'qol-visual') showStarterSettingsConfirmation(preset, button.textContent);
    else void applyStarterSettings(preset);
  });
});
starterSettingsCard.querySelectorAll('[data-starter-skip]').forEach(function (button) {
  button.addEventListener('click', function () {
    if (starterSaveInProgress) return;
    starterSettingsCard.hidden = true;
    finishOnboarding();
  });
});
onRootClick(starterConfirmScreen, '[data-starter-back]', function () { showStarterChoiceScreen(starterPresetPending); });
onRootClick(starterConfirmScreen, '[data-starter-apply]', function () { void applyStarterSettings(starterPresetPending); });

onboardingOverlay.addEventListener('keydown', function (event) {
  if (event.key !== 'Tab' || starterSettingsCard.hidden) return;
  var activeScreen = starterChoiceScreen.hidden ? starterConfirmScreen : starterChoiceScreen;
  var buttons = activeScreen.querySelectorAll('button:not([hidden]):not(:disabled)');
  var first = buttons[0];
  var last = buttons[buttons.length - 1];
  if (!first || (!event.shiftKey && document.activeElement === last) || (event.shiftKey && (document.activeElement === first || document.activeElement.matches('h2')))) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
});

syncStarterSettingsChoiceHook = syncStarterSettingsChoice;
