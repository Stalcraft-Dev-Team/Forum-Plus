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
  '  </div>',
  '</div>',
  '<div data-starter-confirm hidden>',
  '  <h2 data-starter-confirm-title tabindex="-1"></h2>',
  '  <p>Эти функции и модули будут включены. Forum+ выключит остальные улучшения и вернёт стандартное оформление форума.</p>',
  '  <ul data-starter-feature-list></ul>',
  '  <div class="fp-starter-actions">',
  '    <button type="button" data-starter-back>Назад</button>',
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
var starterQuickReactionSettingsKey = 'fpp_mod_exbo-quick-reaction_settings';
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
  if (stage === 'complete' || stage === 'guide-pending') {
    if (!starterSettingsCard.hidden) {
      starterSettingsCard.hidden = true;
      onboardingOverlay.hidden = true;
    }
    if (stage === 'guide-pending' && !external) startOnboardingGuide();
    return;
  }
  if (external && stage !== true) return;
  starterGuidePending = stage === true;
  starterChoiceScreen.querySelector('[data-starter-preset="keep"]').hidden = starterGuidePending && !hasExistingSettings;
  onboardingOverlay.querySelector('[data-onboarding-welcome]').hidden = true;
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

function withStarterStorageLock(key, write) {
  return navigator.locks?.request ? navigator.locks.request(key, write) : write();
}

function persistStarterQuickReaction(values) {
  return withStarterStorageLock(starterQuickReactionSettingsKey, async function () {
    var local = await safeStorageGet([starterQuickReactionSettingsKey], 'local');
    if (!local) return false;
    values[starterQuickReactionSettingsKey] = Object.assign({}, local[starterQuickReactionSettingsKey], {
      enabled: true,
      showQuickReplyButton: false
    });
    return safeStorageSet(values, 'local');
  });
}

async function applyStarterSettings(preset) {
  if (starterSaveInProgress) return;
  starterSaveInProgress = true;
  starterError.hidden = true;
  starterSettingsCard.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
  try {
    var nextStage = starterGuidePending ? 'guide-pending' : 'complete';
    var result = await withStarterStorageLock(ONBOARDING_KEY, async function () {
      var local = await safeStorageGet([ONBOARDING_KEY], 'local');
      if (!local) return null;
      if (local[ONBOARDING_KEY] === 'complete' || local[ONBOARDING_KEY] === 'guide-pending') return local[ONBOARDING_KEY];
      if (preset === 'keep') return await safeStorageSet({ [ONBOARDING_KEY]: nextStage }, 'local') ? nextStage : null;
      var includesQol = preset === 'qol' || preset === 'qol-visual';
      var saved = await applyForumSettingsSelection(
        core.buildStarterForumSettings(settings, preset),
        Object.assign({}, gradient, { enabled: false }),
        includesQol ? Object.keys(starterQolModules) : [],
        function (values) {
          values[ONBOARDING_KEY] = nextStage;
          return includesQol ? persistStarterQuickReaction(values) : safeStorageSet(values, 'local');
        }
      );
      return saved ? nextStage : null;
    });
    if (!result) throw new Error('Starter settings write failed');
    syncStarterSettingsChoice(result, false);
    if (result === 'complete') launch.focus();
  } catch (_error) {
    starterError.textContent = 'Не удалось сохранить выбор. Попробуйте ещё раз.';
    starterError.hidden = false;
  } finally {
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
