// @ts-nocheck
// Заставка и обзор функций Forum+. Настройки применяются только при выборе набора.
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

var onboardingOverlay = document.createElement('dialog');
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
  '  <div class="fp-tour-head"><span class="fp-tour-brand">' + buildFPlusLogoSvg(28, 'fpTourHeaderGradient') + 'Forum+</span><button type="button" class="fp-tour-quiet" data-tour-skip>Пропустить</button></div>',
  '  <div class="fp-tour-track" aria-hidden="true"><div class="fp-tour-spot"></div></div>',
  '  <div class="fp-tour-meter"><progress data-tour-progress aria-label="Прогресс обучения"></progress><span aria-hidden="true"></span></div>',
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
  '    <div class="fp-tour-filter-art" aria-hidden="true">',
  '      <svg viewBox="0 0 360 200" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">',
  '        <g class="fp-tour-posts"><rect x="22" y="12" width="270" height="76" rx="15"/><circle cx="57" cy="50" r="15"/><path d="M88 39h68m-68 20h150"/>',
  '        <rect x="68" y="110" width="270" height="76" rx="15"/><circle cx="103" cy="148" r="15"/><path d="M134 137h86m-86 20h145"/></g>',
  '        <g class="fp-tour-shield"><path d="M180 41q-27 18-51 19v36q0 43 51 67 51-24 51-67V60q-24-1-51-19Z"/>',
  '        <path d="M154 100q26-35 52 0-26 35-52 0Zm7-23 38 46" stroke-width="4"/><circle cx="180" cy="100" r="7"/></g>',
  '      </svg>',
  '    </div>',
  '  </section>',
  '  <div class="fp-tour-foot">',
  '    <button type="button" class="fp-tour-quiet" data-tour-prev>Назад</button>',
  '    <button type="button" class="fp-tour-quiet fp-tour-secondary" data-tour-jump>К модулям</button>',
  '    <button type="button" class="fp-tour-quiet fp-tour-secondary" data-tour-guide hidden>Полная справка</button>',
  '    <button type="button" class="fp-tour-next" data-tour-next>Далее</button>',
  '    <button type="button" class="fp-tour-quiet fp-tour-keep" data-tour-presets hidden>Сменить набор</button>',
  '  </div>',
  '</div>'
].join('\n');
document.body.appendChild(onboardingOverlay);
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
    motion: 'setting-examples/snooze-topic.gif',
    caption: 'Временное скрытие закреплённой темы'
  },
  {
    section: 'Чтение',
    title: 'Быстрее ориентируйтесь в обсуждении',
    body: 'Оба набора QoL добавляют фильтры поиска и подгружают новые сообщения на видимой вкладке темы. Сворачивание длинных постов и галерею можно включить отдельно.',
    path: 'Удобства форума → Чтение тем и постов',
    asset: 'collapse-long-post.png',
    motion: 'setting-examples/collapse-long-post.gif',
    caption: 'Свёрнутый пост с кнопкой раскрытия'
  },
  {
    id: 'seven-tv',
    section: 'Редактор',
    title: 'Смайлы 7TV',
    body: '7TV добавляет каталог в редактор и показывает смайлы в постах. Подключить сервис можно при выборе набора «QoL и визуальные правки» или позже в панели. Этот пример работает без подключения.',
    path: 'Удобства форума → Сообщения и редактор → Смайлы 7TV',
    asset: 'seven-tv-picker.png',
    motion: 'assets/whats-new-7tv.gif',
    caption: 'Поиск смайлов и добавление в избранное'
  },
  {
    section: 'Фильтры',
    title: 'True Ignore',
    body: 'Оба набора QoL включают True Ignore. Модуль скрывает темы, сообщения, цитаты и уведомления от пользователей из вашего списка игнорирования.',
    path: 'Удобства форума → Авторы и фильтры → True Ignore',
    id: 'true-ignore'
  },
  {
    section: 'Модули',
    title: 'Превью тем',
    body: 'Превью тем входит в оба набора QoL. Нажмите на значок глаза в ленте, чтобы прочитать первый пост, не открывая тему.',
    path: 'Удобства форума → Лента тем → Превью тем и реакции',
    asset: 'thread-preview.png',
    motion: 'setting-examples/thread-preview.gif',
    caption: 'Предпросмотр темы прямо из ленты'
  }
];

var tourStepIndex = 0;
var tourMode = 'review';
var tourSplashDuration = 3000;
var tourSplashTimer = 0;
var tourStepAnimation = null;
var tourImageAnimated = false;
var tourReduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
var tourIntro = tourCard.querySelector('[data-tour-intro]');
var tourFlow = tourCard.querySelector('[data-tour-flow]');
var tourContent = tourCard.querySelector('[data-tour-content]');
var tourTitle = tourCard.querySelector('[data-tour-title]');
var tourImage = tourCard.querySelector('[data-tour-image]');
var tourMotion = tourCard.querySelector('[data-tour-motion]');
var tourNext = tourCard.querySelector('[data-tour-next]');

// Keep the mask and icons mounted. CSS retargets the current transition even on a quick reversal.
var tourTrack = tourCard.querySelector('.fp-tour-track');
var tourSpotlight = tourTrack.querySelector('.fp-tour-spot');
var tourProgressFill = tourCard.querySelector('.fp-tour-meter span');
var tourIcons = [
  'M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1Zm5 0v18m4-13h4m-4 4h3',
  'M12 3a9 9 0 1 0 0 18c5 0-1-6 4-6h1a4 4 0 0 0 4-4c0-5-5-8-9-8ZM7 12h.2M10 8h.2M15 8h.2',
  'M4 4h16v6H4zM4 14h16v6H4zM8 7h3m-3 10h6',
  'M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2ZM12 6v15',
  'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM8 9h.5M15.5 9h.5M7 14q5 6 10 0',
  'M12 2 4 5v6q0 7 8 11 8-4 8-11V5Zm-3 9h6',
  'M2 12Q12-4 22 12 12 28 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'
];
tourTrack.style.setProperty('--fp-tour-count', String(tourSteps.length));
tourSteps.forEach(function (_step, index) {
  var icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  var line = document.createElementNS(icon.namespaceURI, 'path');
  line.setAttribute('d', tourIcons[index] || tourIcons[0]);
  icon.appendChild(line);
  tourTrack.appendChild(icon);
});

function paintTourMotion(index, direction) {
  tourSpotlight.style.transform = 'translateX(' + index * 100 + '%)';
  tourProgressFill.style.transform = 'scaleX(' + (index + 1) / tourSteps.length + ')';
  tourTrack.querySelectorAll('svg').forEach(function (icon, i) {
    icon.classList.toggle('fp-tour-current', i === index);
    icon.classList.toggle('fp-tour-past', i < index);
  });
  tourStepAnimation?.cancel();
  if (typeof tourContent.animate !== 'function') return;
  var animations = [];
  var reduced = tourReduceMotion.matches;
  var spring = window.getComputedStyle(tourCard).getPropertyValue('--fp-tour-spring').trim() || 'ease-out';
  function enter(node, transform, delay) {
    if (node.hidden) return;
    var frames = reduced ? [{ opacity: .8 }, { opacity: 1 }] :
      [{ opacity: .15, transform: transform }, { opacity: 1, transform: 'none' }];
    animations.push(node.animate(frames, {
      duration: reduced ? 130 : 250, delay: reduced ? 0 : delay,
      easing: reduced ? 'linear' : spring, fill: 'backwards'
    }));
  }
  enter(tourContent.querySelector('.fp-tour-copy'), 'translateX(' + direction * 12 + 'px)', 0);
  enter(tourContent.querySelector('[data-tour-example]'), 'translateX(' + direction * 16 + 'px) scale(.97)', 50);
  tourStepAnimation = { cancel: function () { animations.forEach(function (animation) { animation.cancel(); }); } };
}

function renderTourImage(step) {
  tourImage.src = getExtensionAssetUrl(tourImageAnimated ? step.motion : 'setting-examples/' + step.asset);
  tourImage.alt = step.caption;
  tourMotion.textContent = tourImageAnimated ? 'Вернуть скриншот' : 'Показать GIF';
  tourMotion.setAttribute('aria-pressed', String(tourImageAnimated));
}

function renderTourStep(index) {
  var direction = index < tourStepIndex ? -1 : 1;
  tourStepIndex = index;
  var step = tourSteps[index];
  tourImageAnimated = Boolean(step.motion && !tourReduceMotion.matches);
  var last = index === tourSteps.length - 1;
  var progress = tourCard.querySelector('[data-tour-progress]');
  progress.max = tourSteps.length;
  progress.value = index + 1;
  tourCard.querySelector('[data-tour-section]').textContent = step.section + ' · ' + (index + 1) + ' из ' + tourSteps.length;
  tourTitle.textContent = step.title;
  var firstLaunch = tourMode === 'welcome-pending';
  var hint = firstLaunch && index === 0 ? ' После обзора выберите набор функций. Можно сразу пропустить обзор.' : '';
  tourCard.querySelector('[data-tour-body]').textContent = step.body + hint;
  var path = tourCard.querySelector('[data-tour-path]');
  path.textContent = step.path || '';
  path.hidden = !step.path;
  var example = tourCard.querySelector('[data-tour-example]');
  example.hidden = !step.asset;
  example.classList.toggle('fp-tour-example-7tv', step.id === 'seven-tv');
  if (step.asset) renderTourImage(step);
  else tourImage.removeAttribute('src');
  tourCard.querySelector('[data-tour-caption]').textContent = step.caption || '';
  tourMotion.hidden = !step.motion || tourReduceMotion.matches;
  tourCard.querySelector('[data-tour-prev]').disabled = index === 0;
  tourCard.querySelector('[data-tour-jump]').hidden = index >= tourSteps.findIndex(function (item) { return item.id === 'seven-tv'; });
  tourCard.querySelector('[data-tour-guide]').hidden = !last;
  tourCard.querySelector('[data-tour-presets]').hidden = !last || tourMode !== 'review';
  tourCard.querySelector('[data-tour-skip]').textContent = firstLaunch ? 'Пропустить обзор' : 'Закрыть';
  tourNext.textContent = last ? (firstLaunch ? 'Выбрать набор' : 'Готово') : 'Далее';
  tourCard.scrollTop = 0;
  tourTitle.focus({ preventScroll: true });
  paintTourMotion(index, direction);
}

function showOnboardingSteps() {
  window.clearTimeout(tourSplashTimer);
  tourIntro.hidden = true;
  tourCard.removeAttribute('data-intro');
  tourFlow.hidden = false;
  renderTourStep(0);
}

function startOnboardingGuide(withIntro, mode, simulation = false) {
  if (tourCard.open || onboardingOverlay.open) return;
  tourMode = simulation ? 'simulation' : mode || 'review';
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
  // Пока восстанавливались настройки, пользователь мог сам открыть обзор.
  // Не накладываем второй диалог и не даём обойти первый выбор.
  if (tourCard.open) closeOnboardingTour();
  if (onboardingOverlay.open) {
    starterReselect = false;
    return;
  }
  var url = new URL(window.location.href);
  // Flarum иногда убирает параметр до загрузки расширения.
  var original = window.performance?.getEntriesByType?.('navigation')[0]?.name;
  var entry = url.searchParams.get('forumplus-welcome') || (original && new URL(original).searchParams.get('forumplus-welcome'));
  if (url.pathname !== '/' || (entry !== '1' && entry !== 'update')) {
    // Вкладку с обзором закрыли или перезагрузили до подтверждения.
    openStarterChoice(false);
    return;
  }
  url.searchParams.delete('forumplus-welcome');
  window.history.replaceState(window.history.state, '', url.href);
  startOnboardingGuide(true, 'welcome-pending');
}

function closeOnboardingTour() {
  window.clearTimeout(tourSplashTimer);
  tourStepAnimation?.cancel();
  tourImage.removeAttribute('src');
  if (tourCard.open) tourCard.close();
  tourCard.hidden = true;
}

function finishOnboarding() {
  if (!tourCard.open) return;
  closeOnboardingTour();
  if (tourMode === 'welcome-pending') {
    openStarterChoice(false);
    return;
  }
  // В старой версии набор уже сохранён. Пока открыт обзор, соседняя
  // вкладка могла сбросить настройки и запросить обязательный выбор.
  if (tourMode === 'guide-pending') {
    withLocalSettingsLock(getExtensionStorage('local'), function (_current, local) {
      if (local[ONBOARDING_KEY] !== 'guide-pending') return;
      return safeStorageSet({ [ONBOARDING_KEY]: 'complete' }, 'local');
    }, [ONBOARDING_KEY]).catch(showStorageUnavailable);
  }
  launch?.focus({ preventScroll: true });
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
onRootClick(tourCard, '[data-tour-presets]', function () {
  if (tourMode !== 'review') return;
  closeOnboardingTour();
  openStarterChoice(true);
});
onRootClick(tourCard, '[data-tour-guide]', openFullHelpPage);
onRootClick(tourCard, '[data-tour-jump]', function () {
  renderTourStep(tourSteps.findIndex(function (step) { return step.id === 'true-ignore'; }));
});
onRootClick(tourCard, '[data-tour-prev]', function () { renderTourStep(tourStepIndex - 1); });
onRootClick(tourCard, '[data-tour-next]', function () {
  if (tourStepIndex < tourSteps.length - 1) renderTourStep(tourStepIndex + 1);
  else finishOnboarding();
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
