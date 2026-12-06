    function toggleExactPostTimeSetting(badgeId) {
      var nextUi = Object.assign({}, settings.ui, { exactPostTimeEnabled: !settings.ui.exactPostTimeEnabled });
      settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
      if (badgeId && typeof markFeatureSeenHook === 'function') {
        markFeatureSeenHook(badgeId);
      }
      var nextExact = Boolean(settings.enabled && settings.ui.exactPostTimeEnabled);
      applyExactTimestamps(document);
      var ageBtnEl = bar.querySelector('[data-hero-id="age"]');
      if (ageBtnEl) {
        ageBtnEl.classList.toggle('is-active', nextExact);
        ageBtnEl.setAttribute('aria-pressed', String(nextExact));
      }
      var timeBtnEl = bar.querySelector('[data-hero-id="exactTime"]');
      if (timeBtnEl) {
        timeBtnEl.classList.toggle('is-active', nextExact);
        timeBtnEl.setAttribute('aria-pressed', String(nextExact));
        timeBtnEl.textContent = nextExact ? 'Точн. время: вкл' : 'Точн. время';
      }
      bar.dataset.fpHeroSig = '';
      var panelEl = document.getElementById('exbo-qr-theme-panel');
      if (panelEl) {
        panelEl.querySelectorAll('[data-ui-toggle="exactPostTimeEnabled"]').forEach(function (inp) {
          inp.checked = Boolean(settings.ui.exactPostTimeEnabled);
        });
        panelEl.querySelectorAll('[data-fast-toggle="exactPostTimeEnabled"]').forEach(function (fb) {
          fb.setAttribute('aria-pressed', String(Boolean(settings.ui.exactPostTimeEnabled)));
        });
      }
      safeStorageSet({ [SETTINGS_KEY]: settings }, 'local');
    }

    var heroFactories = {
      bookmark: function () {
        if (!info) return null;
        var bmBtn = document.createElement('button');
        bmBtn.type = 'button';
        bmBtn.dataset.heroId = 'bookmark';
        bmBtn.className = 'fp-hero-chip fp-hero-btn' + (isBookmarked ? ' is-active' : '');
        bmBtn.textContent = isBookmarked ? 'В закладках ★' : 'В закладки ☆';
        bmBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          var exists = (threadsData.bookmarks || []).some(function (b) { return b && b.key === info.key; });
          if (exists) {
            threadsData.bookmarks = threadsData.bookmarks.filter(function (b) { return b && b.key !== info.key; });
          } else {
            threadsData.bookmarks = [Object.assign({}, info, { ts: Date.now() })].concat(threadsData.bookmarks || []);
          }
          persistThreadsData();
          syncDiscussionHeroBar(true);
        });
        return bmBtn;
      },
      jumpMy: function () {
        if (!ui.jumpToMyPostsEnabled) return null;
        var jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.dataset.heroId = 'jumpMy';
        jumpBtn.className = 'fp-hero-chip fp-hero-btn';
        jumpBtn.disabled = metrics.myCount === 0;
        jumpBtn.title = metrics.myCount > 0
          ? 'Перейти к следующему вашему сообщению или ответу вам'
          : (me ? 'На этой странице пока нет ваших сообщений или ответов вам' : 'Войдите на форум, чтобы искать свои сообщения и ответы');
        jumpBtn.textContent = metrics.myCount > 0
          ? ('Мои и ответы (' + metrics.myCount + ') →')
          : 'Мои и ответы (0)';
        jumpBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          var list = getMyAndReplyPostItems();
          if (!list.length) return;
          jumpMatchIndex = (jumpMatchIndex + 1) % list.length;
          var target = list[jumpMatchIndex];
          if (target && typeof target.scrollIntoView === 'function') {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.classList.remove('fp-jump-flash');
            void target.offsetWidth;
            target.classList.add('fp-jump-flash');
            window.setTimeout(function () {
              target.classList.remove('fp-jump-flash');
            }, 1400);
          }
        });
        return jumpBtn;
      },
      opOnly: function () {
        if (!ui.opOnlyFilterEnabled) return null;
        var opBtn = document.createElement('button');
        opBtn.type = 'button';
        opBtn.dataset.heroId = 'opOnly';
        opBtn.className = 'fp-hero-chip fp-hero-btn' + (isOpFilterActive ? ' is-active' : '');
        opBtn.setAttribute('aria-pressed', String(isOpFilterActive));
        opBtn.disabled = !opName;
        opBtn.title = opName
          ? ('Показать только сообщения автора темы (@' + opName + ')')
          : 'Автор темы не определён на этой странице';
        var opLbl = document.createElement('span');
        opLbl.textContent = isOpFilterActive
          ? ('Только OP · @' + opName + ' (' + metrics.opCount + ')')
          : (opName ? ('Только OP (' + metrics.opCount + ')') : 'Только OP');
        opBtn.appendChild(opLbl);
        if (!seenFeaturesSet.has('f-op-only')) {
          var opBang = document.createElement('span');
          opBang.className = 'fp-inline-new-bang';
          opBang.setAttribute('data-new-badge', 'f-op-only');
          opBang.textContent = '!';
          opBtn.appendChild(opBang);
        }
        opBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (!opName) return;
          if (typeof markFeatureSeenHook === 'function') {
            markFeatureSeenHook('f-op-only');
          }
          var nextActive = !(opOnlyThreadKey && opOnlyThreadKey === curThreadKey);
          opOnlyThreadKey = nextActive ? curThreadKey : '';
          opBtn.classList.toggle('is-active', nextActive);
          opBtn.setAttribute('aria-pressed', String(nextActive));
          opLbl.textContent = nextActive
            ? ('Только OP · @' + opName + ' (' + metrics.opCount + ')')
            : ('Только OP (' + metrics.opCount + ')');
          var bang = opBtn.querySelector('.fp-inline-new-bang');
          if (bang) bang.remove();
          bar.dataset.fpHeroSig = '';
          applyOpOnlyFilterClasses(document.querySelector('.PostStream'), nextActive, opName);
        });
        return opBtn;
      },
      gallery: function () {
        if (!ui.threadGalleryEnabled) return null;
        var galBtn = document.createElement('button');
        galBtn.type = 'button';
        galBtn.dataset.heroId = 'gallery';
        galBtn.className = 'fp-hero-chip fp-hero-btn';
        galBtn.disabled = metrics.galCount === 0;
        galBtn.title = metrics.galCount > 0
          ? ('Открыть галерею изображений темы (' + metrics.galCount + ')')
          : 'На этой странице темы пока нет изображений';
        var galLbl = document.createElement('span');
        galLbl.textContent = 'Галерея (' + metrics.galCount + ')';
        galBtn.appendChild(galLbl);
        if (!seenFeaturesSet.has('f-thread-gallery')) {
          var galBang = document.createElement('span');
          galBang.className = 'fp-inline-new-bang';
          galBang.setAttribute('data-new-badge', 'f-thread-gallery');
          galBang.textContent = '!';
          galBtn.appendChild(galBang);
        }
        galBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (typeof markFeatureSeenHook === 'function') {
            markFeatureSeenHook('f-thread-gallery');
          }
          var bang = galBtn.querySelector('.fp-inline-new-bang');
          if (bang) bang.remove();
          if (typeof openThreadGalleryHook === 'function') {
            openThreadGalleryHook(collectThreadGalleryImages());
          }
        });
        return galBtn;
      },
      age: function () {
        if (!ui.localTimeAndAgeEnabled || (!heroAge && !tzLabel)) return null;
        var ageBtn = document.createElement('button');
        ageBtn.type = 'button';
        ageBtn.dataset.heroId = 'age';
        ageBtn.className = 'fp-hero-chip fp-hero-btn' + (exactActive ? ' is-active' : '');
        ageBtn.setAttribute('aria-pressed', String(exactActive));
        ageBtn.textContent = heroAge
          ? ('🕒 Возраст: ' + heroAge.label + ' · ' + heroAge.tz)
          : ('🕒 Пояс: ' + tzLabel);
        ageBtn.title = heroAge
          ? ('Тема создана: ' + heroAge.fullDate + ' (' + heroAge.tz + '). Нажмите, чтобы переключить время постов на локальное.')
          : ('Ваш локальный часовой пояс: ' + tzLabel + '. Нажмите, чтобы переключить время постов.');
        ageBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          toggleExactPostTimeSetting('f-local-time-age');
        });
        return ageBtn;
      },
      exactTime: function () {
        var timeBtn = document.createElement('button');
        timeBtn.type = 'button';
        timeBtn.dataset.heroId = 'exactTime';
        timeBtn.className = 'fp-hero-chip fp-hero-btn' + (exactActive ? ' is-active' : '');
        timeBtn.setAttribute('aria-pressed', String(exactActive));
        timeBtn.title = 'Переключить точный формат времени постов в локальном поясе (ДД.ММ.ГГГГ ЧЧ:ММ)';
        timeBtn.textContent = exactActive ? 'Точн. время: вкл' : 'Точн. время';
        timeBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          toggleExactPostTimeSetting('f-exact-time');
        });
        return timeBtn;
      }
    };

    (layoutCfg.heroButtonsOrder || []).forEach(function (heroId) {
      if (hiddenHeroSet.has(heroId)) return;
      var factory = heroFactories[heroId];
      if (typeof factory !== 'function') return;
      var el = factory();
      if (el) {
        bar.appendChild(el);
      }
    });
    bar.hidden = bar.childNodes.length === 0;
  }

  syncHeroBarHook = syncDiscussionHeroBar;

  // #12 Post Screenshot Card (PNG) Renderer + Clipboard/Download
  function drawCanvasRoundRect(ctx, x, y, w, h, r) {
    var rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function wrapCanvasTextLines(ctx, rawText, maxWidth, maxLines) {
    var normalized = String(rawText || '')
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (!normalized) return ['(сообщение без текста)'];

    var paragraphs = normalized.split('\n');
    var lines = [];
    var truncated = false;

    for (var p = 0; p < paragraphs.length; p++) {
      var para = paragraphs[p].trim();
      if (!para) {
        if (lines.length && lines[lines.length - 1] !== '') {
          lines.push('');
          if (lines.length >= maxLines) {
            truncated = p < paragraphs.length - 1;
            break;
          }
