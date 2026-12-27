// @ts-nocheck
// Выбор и подтверждение стартового набора функций Forum+.
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var starterSettingsCard = document.createElement('div');
starterSettingsCard.className = 'fp-ob-card fp-starter-card';
starterSettingsCard.dataset.starterSettings = '';
starterSettingsCard.hidden = true;
starterSettingsCard.innerHTML = [
  '<div data-starter-choice>',
  '  <h2>Выберите стартовый набор</h2>',
  '  <p>Выберите набор, чтобы посмотреть его состав. Позже любую функцию можно изменить в панели F+.</p>',
  '  <div class="fp-starter-choices">',
  '    <button type="button" data-starter-preset="qol"><strong>Только QoL</strong><small>Поиск, автообновление тем, закладки, шаблоны и другие удобства.</small></button>',
  '    <button type="button" data-starter-preset="qol-visual"><strong>QoL и визуальные правки</strong><small>Все удобства, подсветка, анимации и счётчик Forum+. Смайлы 7TV по выбору.</small></button>',
  '    <button type="button" data-starter-preset="off"><strong>Всё выключено</strong><small>Стандартное оформление форума без дополнительных функций и модулей.</small></button>',
  '    <button type="button" data-starter-preset="keep">Оставить мои настройки</button>',
  '  </div>',
  '</div>',
  '<div data-starter-confirm hidden>',
  '  <h2 data-starter-confirm-title tabindex="-1"></h2>',
  '  <p data-starter-summary></p>',
  '  <ul data-starter-feature-list></ul>',
  '  <div data-starter-seven-tv hidden>',
  '    <strong>Подключить смайлы 7TV?</strong>',
  '    <p>7TV добавит каталог в редактор и покажет смайлы в постах. Сервис получит поисковые запросы из каталога и неизвестные имена смайлов из опубликованных сообщений в области просмотра и рядом с ней. Имена из черновиков не отправляются.</p>',
  '  </div>',
  '  <div class="fp-starter-actions">',
  '    <button type="button" data-starter-back>Назад</button>',
  '    <button type="button" data-starter-apply>Применить набор</button>',
  '    <button type="button" data-starter-with-seven-tv hidden>Применить с 7TV</button>',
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
var starterReselect = false;
var starterStageChanged = false;
var starterQolModules = {
  'exbo-quick-reaction': 'Quick Reactions (быстрый ответ выключен)',
  'thread-preview': 'Превью тем и реакции',
  'true-ignore': 'True Ignore'
};

function showStarterChoiceScreen(focusPreset) {
  starterSettingsCard.scrollTop = 0;
  starterChoiceScreen.hidden = false;
  starterConfirmScreen.hidden = true;
  starterError.hidden = true;
  var buttons = Array.from(starterChoiceScreen.querySelectorAll('button:not([hidden])'));
  (buttons.find(function (b) { return b.dataset.starterPreset === focusPreset; }) || buttons[0])?.focus();
}

function openStarterChoice(reselect) {
  starterReselect = reselect;
  starterSettingsCard.hidden = false;
  onboardingOverlay.setAttribute('aria-label', 'Стартовые настройки Forum+');
  onboardingOverlay.hidden = false;
  if (!onboardingOverlay.open) onboardingOverlay.showModal();
  showStarterChoiceScreen();
}

function syncStarterSettingsChoice(stage, external) {
  if (external || stage === STARTER_RESET_PENDING) starterStageChanged = true;
  if (stage === 'complete' || stage === 'guide-pending') {
    if (tourCard.open && tourMode !== 'review' && tourMode !== 'simulation') closeOnboardingTour();
    if (onboardingOverlay.open) onboardingOverlay.close();
    starterSettingsCard.hidden = true;
    onboardingOverlay.hidden = true;
    if (stage === 'guide-pending' && !external) startOnboardingGuide(false, stage);
    return;
  }
  if (stage === 'welcome-pending') {
    if (!external) whenForumAppReady(function () {
      if (!starterStageChanged) openPendingOnboardingGuide();
    });
    return;
  }
  if (external && stage !== true && stage !== STARTER_RESET_PENDING) return;
  if (tourCard.open) closeOnboardingTour();
  openStarterChoice(false);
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
  var visual = preset === 'qol-visual';
  var disabled = preset === 'off';
  var labels = disabled ? [] : Object.values(starterQolModules).concat(Object.values(core.STARTER_QOL_FEATURES));
  if (visual) labels = labels.concat(Object.values(core.STARTER_VISUAL_FEATURES), 'Счётчик уведомлений Forum+');
  list.hidden = disabled;
  starterConfirmScreen.querySelector('[data-starter-summary]').textContent = disabled
    ? 'Forum+ отключит улучшения и модули, включая 7TV, и вернёт стандартное оформление. Панель, сохранённые данные и выбор синхронизации останутся.'
    : 'Forum+ вернёт стандартную тему, включит функции из списка и отключит остальные улучшения. Выбор синхронизации сохранится.';
  starterConfirmScreen.querySelector('[data-starter-seven-tv]').hidden = !visual;
  starterConfirmScreen.querySelector('[data-starter-with-seven-tv]').hidden = !visual;
  starterConfirmScreen.querySelector('[data-starter-apply]').textContent = visual ? 'Применить без 7TV' : 'Применить набор';
  list.replaceChildren(...labels.map(function (item) {
    var entry = document.createElement('li');
    entry.textContent = item;
    return entry;
  }));
  title.textContent = label;
  starterChoiceScreen.hidden = true;
  starterConfirmScreen.hidden = false;
  starterError.hidden = true;
  starterSettingsCard.scrollTop = 0;
  title.focus();
}

async function applyStarterSettings(preset, sevenTvOptIn) {
  if (starterSaveInProgress) return;
  starterSaveInProgress = true;
  starterError.hidden = true;
  starterSettingsCard.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
  var expired = false;
  var timer;
  var timeout = new Promise(function (resolve) {
    timer = window.setTimeout(function () {
      expired = true;
      resolve(null);
    }, 8000);
  });
  try {
    var nextStage = 'complete';
    var response;
    if (preset === 'keep') {
      window.clearTimeout(timer);
      response = starterReselect ? { stage: nextStage } : await saveForumModuleSelection(null, nextStage, false);
    } else {
      var includesQol = preset === 'qol' || preset === 'qol-visual';
      var selection = applyForumSettingsSelection(
        core.buildStarterForumSettings(settings, preset, sevenTvOptIn),
        Object.assign({}, gradient, { enabled: false }),
        includesQol ? Object.keys(starterQolModules) : [],
        async function (values) {
          if (expired) return false;
          // Отменить можно только ожидание очереди. После отправки фон может
          // применить набор даже спустя 8 секунд, поэтому дожидаемся ответа.
          window.clearTimeout(timer);
          response = await saveForumModuleSelection(values, nextStage, includesQol, starterReselect);
          return Boolean(response?.applied);
        }
      );
      await Promise.race([selection, timeout]);
    }
    var result = response?.stage;
    if (!result) throw new Error('Starter settings write failed');
    if (preset !== 'keep' || !starterReselect) starterStageChanged = true;
    syncStarterSettingsChoice(result);
    if (result === 'complete') launch.focus();
  } catch (_error) {
    starterError.textContent = 'Не удалось сохранить выбор. Попробуйте ещё раз.';
    starterError.hidden = false;
    starterError.scrollIntoView({ block: 'nearest' });
  } finally {
    window.clearTimeout(timer);
    starterSaveInProgress = false;
    starterSettingsCard.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
  }
}

starterChoiceScreen.querySelectorAll('[data-starter-preset]').forEach(function (button) {
  button.addEventListener('click', function () {
    var preset = button.dataset.starterPreset;
    if (preset === 'keep') void applyStarterSettings(preset);
    else showStarterSettingsConfirmation(preset, button.querySelector('strong').textContent);
  });
});
onRootClick(starterConfirmScreen, '[data-starter-back]', function () { showStarterChoiceScreen(starterPresetPending); });
onRootClick(starterConfirmScreen, '[data-starter-apply]', function () { void applyStarterSettings(starterPresetPending, false); });
onRootClick(starterConfirmScreen, '[data-starter-with-seven-tv]', function () { void applyStarterSettings(starterPresetPending, true); });

// Повторный Escape в Firefox может послать cancel без возможности отмены.
onboardingOverlay.addEventListener('keydown', function (event) {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  handleStarterSettingsEscape();
});
onboardingOverlay.addEventListener('cancel', function (event) {
  event.preventDefault();
  handleStarterSettingsEscape();
});
onboardingOverlay.addEventListener('close', function () {
  if (!onboardingOverlay.hidden && !onboardingOverlay.open) onboardingOverlay.showModal();
});

// Пока загружалась облачная копия, выбор могли завершить или сбросить
// в любой вкладке. Старый снимок также не должен закрыть ручную смену.
syncStarterSettingsChoiceHook = function (stage) {
  if (stage === 'complete' && starterReselect && onboardingOverlay.open) return;
  if (!starterStageChanged) syncStarterSettingsChoice(stage);
};
