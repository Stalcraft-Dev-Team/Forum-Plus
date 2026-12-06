
    renderColorControls();
    renderBuiltins();
    refreshPresets();
    syncUiControls();
    syncGradientControls();
    switchTab('modules');

    // Hover highlight tracking
    document.addEventListener('pointerover', function (e) {
      updateHoveredPostHighlight(resolveHoveredPostItem(e.target));
    }, true);

    document.addEventListener('pointerleave', function () {
      clearHoveredPostHighlight();
    });

    // Click on free space outside the panel closes popover first or panel (never closes during slider/picker drag)
    document.addEventListener('pointerdown', function (e) {
      if (Date.now() < suppressOutsideCloseUntil) {
        return;
      }
      var target = e.target;
      if (!target || typeof target.closest !== 'function') {
        return;
      }
      if (cpPopover && !cpPopover.hidden) {
        if (!cpPopover.contains(target) && !target.closest('[data-color]') && !target.closest('[data-gradient-color]')) {
          closeColorPopover();
          if (panel.contains(target)) {
            return;
          }
        } else {
          return;
        }
      }
      if (fontPopover && !fontPopover.hidden) {
        if (
          !fontPopover.contains(target) &&
          !target.closest('[data-font-picker-trigger]') &&
          (!fontPreviewPopup || !fontPreviewPopup.contains(target))
        ) {
          closeFontPopover();
          if (panel.contains(target)) {
            return;
          }
        } else {
          return;
        }
      }
      if (notePopover && !notePopover.hidden) {
        if (!notePopover.contains(target) && !target.closest('.fp-user-note-btn') && !target.closest('.fp-user-note-badge')) {
          closeNotePopover();
        } else {
          return;
        }
      }
      if ((fontPreviewPopup && fontPreviewPopup.contains(target)) ||
          (fontCatalogModal && fontCatalogModal.contains(target)) ||
          (bookmarksFeedModal && bookmarksFeedModal.contains(target)) ||
          (galleryModal && galleryModal.contains(target)) ||
          (layoutEditorModal && layoutEditorModal.contains(target)) ||
          (profileEditorModal && profileEditorModal.contains(target)) ||
          target.closest('#forumplus-media-lightbox, #forumplus-plugin-side-panel, .fp-media-pop-btn')) {
        return;
      }
      if (!panel.classList.contains('open')) {
        return;
      }
      if (
        panel.contains(target) ||
        (launch && launch.contains(target)) ||
        target.closest('#forumplus-plugin-side-panel') ||
        target.closest('[data-testid="open-fplus-panel-btn"]') ||
        target.closest('#forumplus-tour-card')
      ) {
        return;
      }
      closePanel();
    }, true);

    // First-install 2-tile welcome guide & 5-step Novice tour
    function getExtensionAssetUrl(path) {
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
          return chrome.runtime.getURL(path);
        }
      } catch (_error) {
        // fallback below
      }
      return '/' + String(path || '').replace(/^\/+/, '');
    }

    var onboardingOverlay = document.createElement('div');
    onboardingOverlay.id = 'forumplus-onboarding-overlay';
    onboardingOverlay.hidden = true;
    onboardingOverlay.setAttribute('role', 'dialog');
    onboardingOverlay.setAttribute('aria-modal', 'true');
    onboardingOverlay.setAttribute('aria-label', 'Знакомство с Forum+');
    onboardingOverlay.innerHTML = [
      '<div class="fp-ob-card">',
      '  <div class="fp-ob-top">',
      '    <span class="fp-ob-logo">' + buildFPlusLogoSvg(24) + '</span>',
      '    <div>',
      '      <h2>Добро пожаловать в Forum+</h2>',
      '      <div class="fp-ob-sub">За 30 секунд покажем, где всё лежит и как настроить расширение под себя</div>',
      '    </div>',
      '  </div>',
      '  <div class="fp-ob-grid">',
      '    <button type="button" class="fp-ob-tile" data-ob-choice="veteran">',
      '      <span class="fp-ob-badge is-muted">Сразу к делу</span>',
      '      <div class="fp-ob-art"><img class="fp-ob-img" data-ob-img="albatross" alt="" width="84" height="84" draggable="false"></div>',
      '      <div class="fp-ob-title">Я уже опытный</div>',
      '      <div class="fp-ob-desc">Сразу закроет окно. Панель всегда ждёт в углу экрана за значком «F+» или по клавише Alt+Shift+T.</div>',
      '      <span class="fp-ob-cta">Закрыть и перейти на форум</span>',
      '    </button>',
      '    <button type="button" class="fp-ob-tile is-active" data-ob-choice="novice">',
      '      <span class="fp-ob-badge">★ Рекомендуем · 5 шагов</span>',
      '      <div class="fp-ob-art"><img class="fp-ob-img" data-ob-img="raincoat" alt="" width="84" height="84" draggable="false"></div>',
      '      <div class="fp-ob-title">Я новичок</div>',
      '      <div class="fp-ob-desc">Живой разбор с подсветкой кнопок: откуда открывать панель, как поменять тему и фон, что полезного есть в темах и как убрать лишние кнопки под себя.</div>',
      '      <span class="fp-ob-cta">Запустить инструкцию →</span>',
      '    </button>',
      '  </div>',
      '</div>'
    ].join('\n');

    var albatrossImg = onboardingOverlay.querySelector('[data-ob-img="albatross"]');
    var raincoatImg = onboardingOverlay.querySelector('[data-ob-img="raincoat"]');
    if (albatrossImg) albatrossImg.src = getExtensionAssetUrl('icons/albatross.png');
    if (raincoatImg) raincoatImg.src = getExtensionAssetUrl('icons/raincoat.png');

    var tourCard = document.createElement('div');
    tourCard.id = 'forumplus-tour-card';
    tourCard.hidden = true;
    tourCard.setAttribute('role', 'dialog');
    tourCard.setAttribute('aria-label', 'Инструкция для новичков Forum+');
    tourCard.innerHTML = [
      '<div class="fp-tour-head">',
      '  <span class="fp-tour-step-badge" data-tour-step>Шаг 1 из 5</span>',
      '  <button type="button" data-tour-skip>Пропустить</button>',
      '</div>',
      '<div class="fp-tour-dots" data-tour-dots aria-hidden="true"></div>',
      '<h4 data-tour-title></h4>',
      '<p data-tour-body></p>',
      '<div class="fp-tour-tip" data-tour-tip-wrap>',
      '  <span class="fp-tour-tip-dot" aria-hidden="true"></span>',
      '  <span data-tour-tip></span>',
      '</div>',
      '<div class="fp-tour-foot">',
      '  <button type="button" data-tour-prev>← Назад</button>',
      '  <div class="fp-tour-btns">',
      '    <button type="button" class="fp-tour-guide-btn" data-tour-guide hidden>Посмотреть полный гайд</button>',
      '    <button type="button" class="fp-tour-next" data-tour-next>Далее →</button>',
      '  </div>',
      '</div>'
    ].join('\n');

    document.documentElement.append(onboardingOverlay, tourCard);

    function clearTourHighlights() {
      if (launch) launch.classList.remove('fp-tour-highlight');
      panel.querySelectorAll('.fp-tour-highlight').forEach(function (el) {
        el.classList.remove('fp-tour-highlight');
      });
    }

    function highlightTourTargets(targets) {
      clearTourHighlights();
      (targets || []).forEach(function (target) {
        var el = typeof target === 'string' ? panel.querySelector(target) : target;
        if (el && !el.hidden) {
          el.classList.add('fp-tour-highlight');
        }
      });
    }

    var tourSteps = [
      {
        title: 'Где открывать панель — значок «F+»',
        body: 'Все настройки сидят за значком «F+» в углу экрана (или вызываются горячей клавишей Alt+Shift+T). Панель открывается прямо поверх форума без перезагрузки, а клик мимо неё или клавиша Esc сразу её сворачивают.',
        tip: 'Посмотрите в угол экрана — сейчас подсвечен значок «F+».',
        action: function () {
          closePanel();
          highlightTourTargets([launch]);
        }
      },
      {
        title: 'Тема, цвета и своя картинка на фон',
        body: 'Не хочется долго ковыряться с нуля? Во вкладке «Темы» выберите готовый стиль в один клик или вставьте код темы от друга. А в «Цветах» и «Виде» можно подогнать палитру под глаза, выбрать шрифт и поставить на фон любую картинку — по ссылке, файлом с ПК или прямо через Ctrl+V.',
        tip: 'Сверху подсвечены вкладки «Темы», «Цвета» и «Вид» — все изменения видны сразу.',
        action: function () {
          openPanel();
          switchTab('presets');
          highlightTourTargets(['[data-tab="presets"]', '[data-tab="colors"]', '[data-tab="look"]']);
        }
      },
      {
        title: 'Что реально помогает в темах и ленте',
        body: 'Во вкладке «Функции» живут фишки для повседневного чтения: подсветка автора темы (OP) и нужных слов, скрытие тем по стоп-словам, точное время сообщений, авто-раскрытие спойлеров и закладки. Под самими постами появляются кнопки — например, 📷 PNG сохранит пост красивой картинкой вместе с вложениями.',
        tip: 'Открыта вкладка «Функции» — включайте только то, чем реально пользуетесь.',
        action: function () {
          openPanel();
          switchTab('features');
          highlightTourTargets(['[data-tab="features"]']);
        }
      },
      {
        title: 'Настройка расширения под себя',
        body: 'Если кнопок и функций кажется слишком много — не терпите лишнее! Нажмите «⚙ Настройка» в шапке панели: там можно отключить ненужные вкладки, быстрые кнопки, кнопки под постами и целые блоки функций, а нужные перетащить на первые места.',
        tip: 'Вверху шапки подсвечена кнопка «⚙ Настройка» — в ней конструктор всего интерфейса под себя.',
        action: function () {
          openPanel();
          switchTab('settings');
          highlightTourTargets(['.fp-head-config-btn', '[data-open-layout-editor]']);
          var cfgBtn = panel.querySelector('[data-open-layout-editor]');
          if (cfgBtn && typeof cfgBtn.scrollIntoView === 'function') {
            cfgBtn.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }
        }
      },
      {
        title: 'Быстрые переключатели и бэкап настроек',
        body: 'Под вкладками закреплена полоса быстрых кнопок — удобно одним нажатием отключать фон-фото или скрывать закрепы в ленте. В «Настройках» меняется оформление самой панели, а во вкладке «Функции» есть Chrome Sync и выгрузка бэкапа (.json), чтобы не потерять настройки после переустановки.',
        tip: 'Сверху подсвечена быстрая лента — её состав и порядок тоже меняются в «⚙ Настройка».',
        action: function () {
          openPanel();
          switchTab('settings');
          var sc = panel.querySelector('.fp-scroll');
          if (sc) sc.scrollTop = 0;
          highlightTourTargets(['.fp-fast-bar', '[data-ext-themes]']);
        }
      }
    ];
    var currentTourIdx = 0;

    function finishOnboarding() {
      onboardingOverlay.hidden = true;
      tourCard.hidden = true;
      clearTourHighlights();
      safeStorageSet({ [ONBOARDING_KEY]: false }, 'local');
    }

    function renderTourStep(idx) {
      currentTourIdx = Math.max(0, Math.min(tourSteps.length - 1, idx));
      var step = tourSteps[currentTourIdx];
      if (currentTourIdx === 0) {
        tourCard.dataset.pos = settings.ui.launcherPosition === 'bottom-left' ? 'right' : 'left';
      } else {
        tourCard.dataset.pos = settings.ui.panelSide === 'left' ? 'right' : 'left';
      }
      var stepEl = tourCard.querySelector('[data-tour-step]');
      if (stepEl) stepEl.textContent = 'Шаг ' + (currentTourIdx + 1) + ' из ' + tourSteps.length;
      var dotsEl = tourCard.querySelector('[data-tour-dots]');
      if (dotsEl) {
        dotsEl.innerHTML = tourSteps.map(function (_s, dotIdx) {
          var cls = 'fp-tour-dot' + (dotIdx < currentTourIdx ? ' is-done' : dotIdx === currentTourIdx ? ' is-active' : '');
          return '<span class="' + cls + '"></span>';
        }).join('');
      }
      var titleEl = tourCard.querySelector('[data-tour-title]');
      if (titleEl) titleEl.textContent = step.title;
      var bodyEl = tourCard.querySelector('[data-tour-body]');
      if (bodyEl) bodyEl.textContent = step.body;
      var tipEl = tourCard.querySelector('[data-tour-tip]');
      if (tipEl) tipEl.textContent = step.tip || '';
