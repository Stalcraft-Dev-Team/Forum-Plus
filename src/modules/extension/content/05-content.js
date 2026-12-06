    var ui = settings.ui;
    var active = isForumPlusActive();

    root.classList.toggle('exbo-qr-sandbox', detectSandboxEnv());
    root.classList.toggle('fp-global-disabled', !globalEnabled);
    root.style.setProperty('--fp-panel-width', ui.panelWidth + 'px');

    if (active) {
      syncInstalledCatalogFonts();
      root.style.setProperty('--exbo-qr-card-radius', ui.cardRadius + 'px');
      root.style.setProperty('--exbo-qr-card-blur', ui.cardBlur + 'px');
      root.style.setProperty('--exbo-qr-post-font-size', ui.postFontSize + 'px');
      root.style.setProperty('--exbo-qr-post-font-family', core.getFontFamilyStack(ui.postFontFamily));
      root.style.setProperty('--exbo-qr-post-line-height', String((ui.postLineHeight / 100).toFixed(2)));
      root.style.setProperty('--exbo-qr-feed-max-width', ui.feedMaxWidth + 'px');
      root.style.setProperty('--fp-long-post-max', ui.longPostMaxHeight + 'px');
    } else {
      [
        '--exbo-qr-card-radius',
        '--exbo-qr-card-blur',
        '--exbo-qr-post-font-size',
        '--exbo-qr-post-font-family',
        '--exbo-qr-post-line-height',
        '--exbo-qr-feed-max-width',
        '--fp-long-post-max'
      ].forEach(function (prop) {
        root.style.removeProperty(prop);
      });
    }

    root.classList.toggle('exbo-qr-has-blur', active && ui.cardBlur > 0);
    root.classList.toggle('exbo-qr-custom-font', active && ui.postFontFamily !== 'system');
    root.classList.toggle('exbo-qr-smooth', Boolean(active && ui.smoothAnimations));
    root.classList.toggle('exbo-qr-hover-enabled', Boolean(active && ui.hoverHighlight));
    root.classList.toggle('exbo-qr-compact-header', Boolean(active && ui.compactHeader));
    root.classList.toggle('exbo-qr-scrubber-transparent', Boolean(active && ui.scrubberTransparent));
    root.classList.toggle('exbo-qr-custom-feed-width', Boolean(active && ui.feedWidthEnabled));
    root.classList.toggle('fp-dim-read-threads', Boolean(active && ui.dimReadThreadsEnabled));
    root.classList.toggle('fp-compact-feed', Boolean(active && ui.compactFeedEnabled));
    root.classList.toggle('fp-media-lightbox-on', Boolean(active && ui.mediaLightboxEnabled !== false));
    root.classList.toggle('fp-inline-badges', Boolean(active && ui.inlineBadgesEnabled !== false));

    syncBackgroundLayer();
    syncNewYearEffects();
    syncAmbientEffects();
    if (typeof syncExtThemeTargetsHook === 'function') {
      syncExtThemeTargetsHook();
    }
    if (typeof syncDevBadgesHook === 'function') {
      syncDevBadgesHook(false);
    }

    if (!active || !ui.hoverHighlight) {
      clearHoveredPostHighlight();
    }
  }

  function syncForumThemeRoot() {
    var root = document.documentElement;
    if (!root) {
      return;
    }

    syncUiClassesAndVars();

    var palette = isForumPlusActive() && typeof core.resolveForumTheme === 'function'
      ? core.resolveForumTheme(settings)
      : null;

    if (!palette) {
      root.classList.remove('exbo-qr-themed', 'exbo-qr-theme-light', 'exbo-qr-theme-dark', 'exbo-qr-gradient-enabled');
      for (var i = 0; i < THEME_STYLE_PROPS.length; i++) {
        root.style.removeProperty(THEME_STYLE_PROPS[i]);
      }
      syncFooterWaveCleanup();
      return;
    }

    root.style.setProperty('--exbo-qr-theme-bg', palette.bg);
    root.style.setProperty('--exbo-qr-theme-shaded', palette.shaded);
    root.style.setProperty('--exbo-qr-theme-surface', palette.surface);
    root.style.setProperty('--exbo-qr-theme-surface-rgb', palette.surfaceRgb);
    root.style.setProperty('--exbo-qr-theme-surface-rgba', palette.surfaceRgba);
    root.style.setProperty('--exbo-qr-theme-header', palette.headerBg);
    root.style.setProperty('--exbo-qr-theme-header-rgb', palette.headerRgb);
    root.style.setProperty('--exbo-qr-theme-control', palette.controlBg);
    root.style.setProperty('--exbo-qr-theme-border', palette.border);
    root.style.setProperty('--exbo-qr-theme-text', palette.text);
    root.style.setProperty('--exbo-qr-theme-heading', palette.heading);
    root.style.setProperty('--exbo-qr-theme-muted', palette.muted);
    root.style.setProperty('--exbo-qr-theme-accent', palette.accent);
    root.style.setProperty('--exbo-qr-theme-accent-rgb', palette.accentRgb);
    root.style.setProperty('--exbo-qr-theme-on-accent', palette.onAccent);

    root.classList.add('exbo-qr-themed');
    root.classList.toggle('exbo-qr-theme-light', Boolean(palette.isLight));
    root.classList.toggle('exbo-qr-theme-dark', !palette.isLight);

    var opacity = Math.max(0, Math.min(100, Number(gradient.intensity) || 0)) / 100;
    var secondColor = core.mixHexColors(palette.bg, gradient.color, opacity);
    root.style.setProperty(
      '--exbo-qr-theme-gradient',
      gradient.enabled ? 'linear-gradient(' + gradient.angle + 'deg, ' + palette.bg + ', ' + secondColor + ')' : 'none'
    );
    root.classList.toggle('exbo-qr-gradient-enabled', Boolean(gradient.enabled));
    syncFooterWaveCleanup();
  }

  function clearFooterWaveArtifacts() {
    var hiddenEls = document.querySelectorAll('.fp-hidden-footer-wave');
    for (var i = 0; i < hiddenEls.length; i++) {
      hiddenEls[i].classList.remove('fp-hidden-footer-wave');
    }
    var clearedBefore = document.querySelectorAll('.fp-clear-before');
    for (var b = 0; b < clearedBefore.length; b++) {
      clearedBefore[b].classList.remove('fp-clear-before');
    }
    var clearedAfter = document.querySelectorAll('.fp-clear-after');
    for (var a = 0; a < clearedAfter.length; a++) {
      clearedAfter[a].classList.remove('fp-clear-after');
    }
  }

  function isDecorativeWaveElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.id && (el.id.indexOf('exbo-qr') === 0 || el.id.indexOf('forumplus') === 0)) return false;
    if (el.closest && el.closest('#exbo-qr-theme-panel, #forumplus-bg-layer, .PostStream, .DiscussionList, .DiscussionHero, .App-header, .Composer, .Pagination')) {
      return false;
    }
    var clsStr = typeof el.className === 'string'
      ? el.className
      : (el.className && typeof el.className.baseVal === 'string' ? el.className.baseVal : '');
    var attrSig = (el.id || '') + ' ' + clsStr + ' ' + (el.getAttribute('alt') || '') + ' ' + (el.getAttribute('aria-label') || '');
    if (/\b(logo|brand)\b/i.test(attrSig)) return false;
    if (el.querySelector && el.querySelector('a, button, input, select, textarea, [alt*="logo" i], [class*="logo" i]')) {
      return false;
    }
    var tag = el.tagName ? el.tagName.toUpperCase() : '';
    if (tag !== 'SVG') {
      var text = (el.textContent || '').replace(/\s+/g, '');
      if (text.length > 0) return false;
    }
    var rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    if (!rect || rect.width < 280 || rect.height < 10 || rect.height > 240) {
      return false;
    }
    if (tag === 'SVG') {
      return Boolean(el.querySelector('path, polygon, polyline, rect'));
    }
    if (tag === 'IMG') {
      var src = el.getAttribute('src') || '';
      return /wave|svg|divider|shape/i.test(src) || /wave/i.test(attrSig);
    }
    var cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
    if (!cs) return false;
    var hasBg = (cs.backgroundImage && cs.backgroundImage !== 'none') ||
      (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent');
    var hasMask = (cs.maskImage && cs.maskImage !== 'none') ||
      (cs.webkitMaskImage && cs.webkitMaskImage !== 'none') ||
      (cs.clipPath && cs.clipPath !== 'none');
    var hasWideSvg = Boolean(el.querySelector && el.querySelector('svg path'));
    return hasBg || hasMask || hasWideSvg;
  }

  function syncFooterWaveCleanup() {
    if (detectSandboxEnv()) return;
    var shouldHideWave = Boolean(
      isForumPlusActive() && (
        (settings.forumTheme && settings.forumTheme !== 'default') ||
        (settings.ui && settings.ui.bgImageEnabled && settings.ui.bgImageUrl)
      )
    );
    if (!shouldHideWave) {
      clearFooterWaveArtifacts();
      return;
    }

    var pseudoTargets = document.querySelectorAll('.App-footer, .Footer, footer, .App-content, .IndexPage, .DiscussionPage');
    for (var i = 0; i < pseudoTargets.length; i++) {
      var target = pseudoTargets[i];
      if (!target || !window.getComputedStyle) continue;
      var beforeCs = window.getComputedStyle(target, '::before');
      if (beforeCs && beforeCs.content && beforeCs.content !== 'none') {
        var bH = parseFloat(beforeCs.height) || 0;
        var bW = parseFloat(beforeCs.width) || 0;
        var bHasWave = beforeCs.content.indexOf('url(') !== -1 ||
          (bW >= 280 && bH >= 10 && bH <= 240 && (
            (beforeCs.backgroundImage && beforeCs.backgroundImage !== 'none') ||
            (beforeCs.maskImage && beforeCs.maskImage !== 'none') ||
            (beforeCs.webkitMaskImage && beforeCs.webkitMaskImage !== 'none') ||
            (beforeCs.backgroundColor && beforeCs.backgroundColor !== 'rgba(0, 0, 0, 0)' && beforeCs.backgroundColor !== 'transparent')
          ));
        if (bHasWave) target.classList.add('fp-clear-before');
      }
      var afterCs = window.getComputedStyle(target, '::after');
      if (afterCs && afterCs.content && afterCs.content !== 'none') {
        var aH = parseFloat(afterCs.height) || 0;
        var aW = parseFloat(afterCs.width) || 0;
        var aHasWave = afterCs.content.indexOf('url(') !== -1 ||
          (aW >= 280 && aH >= 10 && aH <= 240 && (
            (afterCs.backgroundImage && afterCs.backgroundImage !== 'none') ||
            (afterCs.maskImage && afterCs.maskImage !== 'none') ||
            (afterCs.webkitMaskImage && afterCs.webkitMaskImage !== 'none') ||
            (afterCs.backgroundColor && afterCs.backgroundColor !== 'rgba(0, 0, 0, 0)' && afterCs.backgroundColor !== 'transparent')
          ));
        if (aHasWave) target.classList.add('fp-clear-after');
      }
    }

    var candidates = document.querySelectorAll(
      '.App-footer svg, .App-footer div, .App-footer img, ' +
      '.Footer svg, .Footer div, .Footer img, ' +
      'footer svg, footer div, footer img, ' +
      '.App-content > svg, .App-content > div, .App > svg, ' +
      '.IndexPage > svg, .IndexPage > div, .DiscussionPage > svg, .DiscussionPage > div'
    );
    for (var c = 0; c < candidates.length; c++) {
      var cand = candidates[c];
      if (!cand.classList.contains('fp-hidden-footer-wave') && isDecorativeWaveElement(cand)) {
        cand.classList.add('fp-hidden-footer-wave');
      }
    }
  }

  function readFlarumInitialPayload() {
    if (flarumPayloadCache !== null) {
      return flarumPayloadCache || null;
    }
    try {
      var el = document.getElementById('flarum-json-payload');
      if (el && el.textContent) {
        flarumPayloadCache = JSON.parse(el.textContent);
        return flarumPayloadCache;
      }
    } catch (_err) {
      // ignore malformed payload
    }
    flarumPayloadCache = false;
    return null;
  }

  function getCurrentSessionUsername() {
    try {
      var user = window.app && window.app.session && window.app.session.user;
      if (user) {
        if (typeof user.username === 'function') {
          var fnName = String(user.username() || '').replace(/^@+/, '').trim().toLowerCase();
          if (fnName) return fnName;
        }
        if (typeof user.username === 'string') {
          var strName = user.username.replace(/^@+/, '').trim().toLowerCase();
          if (strName) return strName;
        }
      }
    } catch (_err) {
      // ignore
    }

    var now = Date.now();
    if (sessionUserCache.val && (now - sessionUserCache.ts) < 2500) {
      return sessionUserCache.val;
    }

    var found = '';
    try {
      var sessionSelectors = [
        '.Header-secondary .SessionDropdown .username',
        '.SessionDropdown .username',
        '.Header-secondary .SessionDropdown .Dropdown-toggle .Button-label',
        '.SessionDropdown .Button-label'
      ];
      for (var sIdx = 0; sIdx < sessionSelectors.length; sIdx++) {
        var el = document.querySelector(sessionSelectors[sIdx]);
        if (el && el.textContent) {
          var cand = el.textContent.replace(/^@+/, '').trim().toLowerCase();
          if (cand && !/^(войти|вход|log ?in|sign ?in|регистрация|sign ?up|гость|guest)$/i.test(cand)) {
            found = cand;
            break;
          }
        }
      }
