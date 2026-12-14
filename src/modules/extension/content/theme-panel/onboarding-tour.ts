// @ts-nocheck
// Заставка, иллюстрированное обучение и выбор основных настроек Forum+.
// Часть общей области видимости content-скрипта: порядок файлов задаёт bundles.json.

function getExtensionAssetUrl(path) {
  try {
    return chrome.runtime.getURL(path);
  } catch (_error) {
    return '/' + String(path || '').replace(/^\/+/, '');
  }
}

function onRootClick(root, selector, handler) {
  root.querySelector(selector)?.addEventListener('click', handler);
}

var onboardingOverlay = document.createElement('div');
onboardingOverlay.id = 'forumplus-onboarding-overlay';
onboardingOverlay.hidden = true;
onboardingOverlay.setAttribute('role', 'dialog');
onboardingOverlay.setAttribute('aria-modal', 'true');

var tourCard = document.createElement('dialog');
tourCard.id = 'forumplus-tour-card';
tourCard.hidden = true;
tourCard.setAttribute('aria-label', 'Знакомство с Forum+');
tourCard.innerHTML = [
  '<div class="fp-tour-intro" data-tour-intro hidden>',
  '  <div class="fp-tour-logo" role="img" aria-label="Forum+">' + buildFPlusLogoSvg(156, 'fpTourLogoGradient') + '</div>',
  '  <button type="button" class="fp-tour-quiet" data-tour-intro-skip>Перейти к обучению</button>',
  '</div>',
  '<div data-tour-flow hidden>',
  '  <div class="fp-tour-head"><span class="fp-tour-brand">Forum+</span><button type="button" class="fp-tour-quiet" data-tour-skip>Пропустить</button></div>',
  '  <progress class="fp-tour-progress" data-tour-progress aria-label="Прогресс обучения"></progress>',
  '  <section class="fp-tour-content" data-tour-content>',
  '    <div class="fp-tour-copy">',
  '      <p class="fp-tour-section" data-tour-section></p>',
  '      <h2 tabindex="-1" data-tour-title></h2>',
  '      <p data-tour-body></p>',
  '      <p class="fp-tour-path" data-tour-path></p>',
  '    </div>',
  '    <figure class="fp-tour-example" data-tour-example hidden>',
  '      <img data-tour-image width="640" height="300">',
  '      <figcaption><span data-tour-caption></span><button type="button" class="fp-tour-quiet" data-tour-motion hidden>Показать GIF</button></figcaption>',
  '    </figure>',
  '    <div class="fp-tour-settings" data-tour-settings hidden></div>',
  '    <p class="fp-tour-error" role="alert" data-tour-error hidden></p>',
  '  </section>',
  '  <div class="fp-tour-foot">',
  '    <button type="button" class="fp-tour-quiet" data-tour-prev>Назад</button>',
  '    <button type="button" class="fp-tour-quiet fp-tour-secondary" data-tour-jump>К настройкам</button>',
  '    <button type="button" class="fp-tour-quiet fp-tour-secondary" data-tour-guide hidden>Полная справка</button>',
  '    <button type="button" class="fp-tour-next" data-tour-next>Далее</button>',
  '    <button type="button" class="fp-tour-quiet fp-tour-keep" data-tour-keep hidden>Оставить мои настройки</button>',
  '  </div>',
  '</div>'
].join('\n');
document.documentElement.appendChild(onboardingOverlay);
document.body.appendChild(tourCard);

var tourSteps = [
  {
    section: 'Панель',
    title: 'Всё начинается с кнопки F+',
    body: 'Нажмите F+ в углу форума или Alt+Shift+T. Поиск в верхней части панели находит настройки по названию. Чтобы открыть нужную, выберите её в выдаче.',
    path: 'Настройки → Раскладка',
    asset: 'post-font-size-1.png',
    caption: 'Размер текста можно настроить под себя'
  },
  {
    section: 'Оформление',
    title: 'Сделайте форум своим',
    body: 'Выберите готовую тему или настройте фон, палитру и шрифт. Готовым оформлением можно поделиться по коду из раздела «Темы».',
    path: 'Оформление → Цвета и фон',
    asset: 'background-gradient-1.png',
    caption: 'Пример фона с градиентом'
  },
  {
    section: 'Лента',
    title: 'Решайте, что читать дальше',
    body: 'Закреплённые темы собраны над лентой. Если закрепление мешает читать новые темы, его можно отложить через меню карточки.',
    path: 'Удобства форума → Лента тем',
    asset: 'snooze-topic.png',
    motion: 'snooze-topic.gif',
    caption: 'Временное скрытие закреплённой темы'
  },
  {
    section: 'Чтение',
    title: 'Быстрее ориентируйтесь в обсуждении',
    body: 'Сверните длинные посты и раскрывайте их по кнопке. В действиях темы галерея собирает картинки из всей ветки, а «Мои и ответы» находит сообщения, которые касаются вас.',
    path: 'Удобства форума → Чтение тем и постов',
    asset: 'collapse-long-post.png',
    motion: 'collapse-long-post.gif',
    caption: 'Свёрнутый пост с кнопкой раскрытия'
  },
  {
    section: 'Фильтры',
    title: 'True Ignore',
    body: 'Когда модуль включён, Forum+ скрывает темы, сообщения, цитаты и уведомления от пользователей из списка игнорирования. Список можно настроить в панели модуля.',
    path: 'Удобства форума → Авторы и фильтры → True Ignore',
    module: { id: 'true-ignore', label: 'Включить True Ignore', detail: 'Выбор применится в конце обучения.' }
  },
  {
    section: 'Настройка',
    title: 'Превью тем',
    body: 'Нажмите на значок глаза на карточке темы, чтобы прочитать первый пост прямо из ленты.',
    path: 'Удобства форума → Лента тем → Превью тем и реакции',
    asset: 'thread-preview.png',
    motion: 'thread-preview.gif',
    caption: 'Предпросмотр темы прямо из ленты',
    module: { id: 'thread-preview', label: 'Включить превью тем и реакции', detail: 'Открывайте первый пост из ленты.' }
  }
];

var tourStepIndex = 0;
var tourIsUpgrade = false;
var tourSplashDuration = 3000;
var tourSplashTimer = 0;
var tourStepAnimation = null;
var tourSaving = false;
var tourImageAnimated = false;
var tourInitialValues = {};
var tourOptionsStatus = 'loading';
var tourReduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
var tourMotionCurve = 'cubic-bezier(0.23, 1, 0.32, 1)';
var tourIntro = tourCard.querySelector('[data-tour-intro]');
var tourFlow = tourCard.querySelector('[data-tour-flow]');
var tourContent = tourCard.querySelector('[data-tour-content]');
var tourTitle = tourCard.querySelector('[data-tour-title]');
var tourImage = tourCard.querySelector('[data-tour-image]');
var tourMotion = tourCard.querySelector('[data-tour-motion]');
var tourSettings = tourCard.querySelector('[data-tour-settings]');
var tourError = tourCard.querySelector('[data-tour-error]');
var tourNext = tourCard.querySelector('[data-tour-next]');

var tourModuleRows = new Map();
tourSteps.forEach(function (step) {
  if (!step.module) return;
  var row = document.createElement('label');
  var label = document.createElement('span');
  var heading = document.createElement('strong');
  heading.textContent = step.module.label;
  var detail = document.createElement('small');
  detail.textContent = step.module.detail;
  label.append(heading, detail);
  var toggle = document.createElement('input');
  toggle.type = 'checkbox';
  toggle.setAttribute('role', 'switch');
  row.append(label, toggle);
  tourModuleRows.set(step.module.id, { row: row, input: toggle });
});

function renderTourImage(step) {
  tourImage.src = getExtensionAssetUrl('setting-examples/' + (tourImageAnimated ? step.motion : step.asset));
  tourImage.alt = step.caption;
  tourMotion.textContent = tourImageAnimated ? 'Вернуть скриншот' : 'Показать GIF';
  tourMotion.setAttribute('aria-pressed', String(tourImageAnimated));
}

function renderTourStep(index) {
  tourStepIndex = index;
  tourError.hidden = true;
  var step = tourSteps[index];
  tourImageAnimated = Boolean(step.motion && !tourReduceMotion.matches);
  var last = index === tourSteps.length - 1;
  var progress = tourCard.querySelector('[data-tour-progress]');
  progress.max = tourSteps.length;
  progress.value = index + 1;
  tourCard.querySelector('[data-tour-section]').textContent = step.section + ' · ' + (index + 1) + ' из ' + tourSteps.length;
  tourTitle.textContent = step.title;
  tourCard.querySelector('[data-tour-body]').textContent = step.body;
  var path = tourCard.querySelector('[data-tour-path]');
  path.textContent = step.path || '';
  path.hidden = !step.path;
  tourCard.querySelector('[data-tour-example]').hidden = !step.asset;
  if (step.asset) renderTourImage(step);
  else tourImage.removeAttribute('src');
  tourCard.querySelector('[data-tour-caption]').textContent = step.caption || '';
  tourMotion.hidden = !step.motion || tourReduceMotion.matches;
  if (step.module) tourSettings.replaceChildren(tourModuleRows.get(step.module.id).row);
  else tourSettings.replaceChildren();
  tourSettings.hidden = !step.module;
  if (step.module && tourOptionsStatus === 'error') {
    tourError.textContent = 'Не удалось прочитать настройки модулей.';
    tourError.hidden = false;
  }
  tourCard.querySelector('[data-tour-prev]').disabled = index === 0;
  tourCard.querySelector('[data-tour-jump]').hidden = Boolean(step.module);
  tourCard.querySelector('[data-tour-guide]').hidden = !last;
  tourCard.querySelector('[data-tour-keep]').hidden = !last || !tourIsUpgrade;
  tourNext.textContent = last ? 'Применить и закончить' : 'Далее';
  tourNext.disabled = last && tourOptionsStatus !== 'ready';
  tourCard.scrollTop = 0;
  tourTitle.focus({ preventScroll: true });
  tourStepAnimation?.cancel();
  if (typeof tourContent.animate === 'function') {
    tourStepAnimation = tourContent.animate(
      tourReduceMotion.matches ? [{ opacity: .8 }, { opacity: 1 }] :
        [{ opacity: .38, transform: 'translateY(7px) scale(.99)' }, { opacity: 1, transform: 'none' }],
      { duration: tourReduceMotion.matches ? 130 : 240, easing: tourMotionCurve }
    );
  }
}

function showOnboardingSteps() {
  window.clearTimeout(tourSplashTimer);
  tourIntro.hidden = true;
  tourCard.removeAttribute('data-intro');
  tourFlow.hidden = false;
  renderTourStep(0);
}

function startOnboardingGuide(withIntro, upgraded) {
  if (tourCard.open) return;
  tourIsUpgrade = upgraded === true;
  onboardingOverlay.hidden = true;
  tourError.hidden = true;
  var initialValues = {};
  tourInitialValues = initialValues;
  tourOptionsStatus = 'loading';
  for (var option of tourModuleRows.values()) option.input.disabled = true;
  var api = window.__FPP_PLUGIN_SYSTEM__;
  var readModules = api ? safeStorageGet([api.STORAGE_KEY], 'local') : Promise.resolve(null);
  void readModules.then(function (data) {
    if (tourInitialValues !== initialValues || !tourCard.open) return;
    if (!data) {
      tourOptionsStatus = 'error';
      if (!tourSettings.hidden && !tourFlow.hidden) {
        tourError.textContent = 'Не удалось прочитать настройки модулей.';
        tourError.hidden = false;
      }
      return;
    }
    var stored = data[api.STORAGE_KEY] || {};
    for (var mod of api.getSnapshots()) {
      var option = tourModuleRows.get(mod.id);
      if (!option) continue;
      option.input.checked = Object.prototype.hasOwnProperty.call(stored, mod.id) ? Boolean(stored[mod.id]) : mod.enabled;
      initialValues[mod.id] = option.input.checked;
      option.input.disabled = false;
    }
    tourOptionsStatus = 'ready';
    tourNext.disabled = false;
  });
  var showIntro = withIntro === true && !tourReduceMotion.matches;
  tourCard.toggleAttribute('data-intro', showIntro);
  tourIntro.hidden = !showIntro;
  tourFlow.hidden = true;
  tourCard.hidden = false;
  if (!showIntro) tourFlow.hidden = false;
  tourCard.showModal();
  if (showIntro) {
    tourCard.style.setProperty('--fp-tour-splash-duration', tourSplashDuration + 'ms');
    tourSplashTimer = window.setTimeout(showOnboardingSteps, tourSplashDuration);
  } else showOnboardingSteps();
}

function openPendingOnboardingGuide() {
  var url = new URL(window.location.href);
  var entry = url.searchParams.get('forumplus-welcome');
  if (url.pathname !== '/' || (entry !== '1' && entry !== 'update')) return;
  url.searchParams.delete('forumplus-welcome');
  window.history.replaceState(window.history.state, '', url.href);
  void safeStorageSet({ [ONBOARDING_KEY]: 'complete' }, 'local');
  startOnboardingGuide(true, entry === 'update');
}

function finishOnboarding() {
  if (tourSaving) return;
  window.clearTimeout(tourSplashTimer);
  tourStepAnimation?.cancel();
  tourImage.removeAttribute('src');
  if (tourCard.open) tourCard.close();
  tourCard.hidden = true;
  onboardingOverlay.hidden = true;
  void safeStorageSet({ [ONBOARDING_KEY]: 'complete' }, 'local');
  launch?.focus({ preventScroll: true });
}

async function applyOnboardingSettings() {
  if (tourSaving) return;
  if (tourOptionsStatus !== 'ready') return;
  var changedIds = [];
  var enabledIds = [];
  for (var [id, option] of tourModuleRows) {
    if (option.input.disabled || option.input.checked === tourInitialValues[id]) continue;
    changedIds.push(id);
    if (option.input.checked) enabledIds.push(id);
  }
  if (!changedIds.length) {
    finishOnboarding();
    return;
  }
  tourSaving = true;
  tourError.hidden = true;
  var controls = tourCard.querySelectorAll('button, input');
  controls.forEach(function (control) {
    control.dataset.tourWasDisabled = String(control.disabled);
    control.disabled = true;
  });
  var saved = false;
  try {
    var api = window.__FPP_PLUGIN_SYSTEM__;
    saved = await api.setModuleSelection(enabledIds, function (enabled) {
      return safeStorageSet({ [api.STORAGE_KEY]: enabled }, 'local');
    }, changedIds);
  } catch (_error) {
    // Keep the settings step open if local storage is unavailable.
  } finally {
    controls.forEach(function (control) {
      control.disabled = control.dataset.tourWasDisabled === 'true';
      delete control.dataset.tourWasDisabled;
    });
    tourSaving = false;
  }
  if (!saved) {
    tourError.textContent = 'Не удалось сохранить настройки. Попробуйте ещё раз.';
    tourError.hidden = false;
    tourNext.focus();
    return;
  }
  syncModulesUiHook?.();
  finishOnboarding();
}

function openFullHelpPage() {
  sendBgMessage({ type: 'FP_OPEN_HELP' }).then(function (res) {
    if (res?.ok) return;
    var link = document.createElement('a');
    link.href = getExtensionAssetUrl('help.html');
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  });
}

startOnboardingGuideHook = startOnboardingGuide;
finishOnboardingHook = finishOnboarding;
window.__FORUM_PLUS_START_ONBOARDING = startOnboardingGuide;

panel.querySelectorAll('[data-open-help]').forEach(function (button) {
  button.addEventListener('click', openFullHelpPage);
});

tourCard.addEventListener('cancel', function (event) {
  event.preventDefault();
  finishOnboarding();
});
onRootClick(tourCard, '[data-tour-intro-skip]', showOnboardingSteps);
onRootClick(tourCard, '[data-tour-skip]', finishOnboarding);
onRootClick(tourCard, '[data-tour-keep]', finishOnboarding);
onRootClick(tourCard, '[data-tour-guide]', openFullHelpPage);
onRootClick(tourCard, '[data-tour-jump]', function () {
  renderTourStep(tourSteps.findIndex(function (step) { return Boolean(step.module); }));
});
onRootClick(tourCard, '[data-tour-prev]', function () { renderTourStep(tourStepIndex - 1); });
onRootClick(tourCard, '[data-tour-next]', function () {
  if (tourStepIndex < tourSteps.length - 1) renderTourStep(tourStepIndex + 1);
  else void applyOnboardingSettings();
});
tourMotion.addEventListener('click', function () {
  tourImageAnimated = !tourImageAnimated;
  renderTourImage(tourSteps[tourStepIndex]);
});
tourReduceMotion.addEventListener('change', function () {
  if (!tourCard.open || !tourReduceMotion.matches) return;
  if (!tourIntro.hidden) {
    showOnboardingSteps();
  } else if (tourImageAnimated) {
    tourImageAnimated = false;
    renderTourImage(tourSteps[tourStepIndex]);
    tourMotion.hidden = true;
  }
});
