// @ts-nocheck
// Классы и CSS-переменные темы на `<html>`, очистка декоративных волн футера (`syncForumThemeRoot`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function syncComposerToolbarLayout(root, ui, active) {
  var twoRows = Boolean(active && ui.composerTwoRowsEnabled);
  root.classList.toggle('fp-composer-tools', Boolean(active && (
    ui.composerLayoutFixEnabled || ui.composerPreviewEnabled || ui.composerTemplatesEnabled || ui.sevenTvEnabled || twoRows
  )));
  if (root.classList.contains('fp-composer-two-rows') === twoRows) return;
  root.classList.toggle('fp-composer-two-rows', twoRows);
  // Flarum вычитает высоту .Composer-footer из поля ввода при пересчёте размеров.
  if (document.querySelector('.Composer:not(.minimized) .TextEditor-controls.Composer-footer')) {
    window.requestAnimationFrame(function () { window.dispatchEvent(new Event('resize')); });
  }
}

function syncUiClassesAndVars() {
  var root = document.documentElement;
  if (!root) {
    return;
  }
  var ui = settings.ui;
  var active = isForumPlusActive();

  root.classList.toggle('exbo-qr-sandbox', detectSandboxEnv());
  root.classList.toggle('fp-global-disabled', !globalEnabled);
  root.style.setProperty('--fp-panel-width', ui.panelWidth + 'px');
  var bannerDim = ui.profileBannerDim ?? 40;
  if (active) root.style.setProperty('--fp-profile-banner-dim', String(bannerDim / 100));
  else root.style.removeProperty('--fp-profile-banner-dim');
  var customPostFontSize = active && ui.customPostFontSizeEnabled;
  root.classList.toggle('fp-custom-post-font-size', Boolean(customPostFontSize));
  root.style.setProperty('--exbo-qr-post-font-size', customPostFontSize ? ui.postFontSize + 'px' : '');
  var customPostLineHeight = active && ui.customPostLineHeightEnabled;
  root.classList.toggle('fp-custom-post-line-height', Boolean(customPostLineHeight));
  root.style.setProperty('--exbo-qr-post-line-height', customPostLineHeight ? (ui.postLineHeight / 100).toFixed(2) : '');

  if (active) {
    syncInstalledCatalogFonts();
    ensureLocalFontLoaded(ui.postFontFamily);
    root.style.setProperty('--exbo-qr-card-radius', ui.cardRadius + 'px');
    root.style.setProperty('--exbo-qr-card-blur', ui.cardBlur + 'px');
    root.style.setProperty('--exbo-qr-post-font-family', core.getFontFamilyStack(ui.postFontFamily));
    root.style.setProperty('--exbo-qr-feed-max-width', ui.feedMaxWidth + 'px');
    root.style.setProperty('--fp-long-post-max', ui.longPostMaxHeight + 'px');
  } else {
    [
      '--exbo-qr-card-radius',
      '--exbo-qr-card-blur',
      '--exbo-qr-post-font-family',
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
  root.classList.toggle('fp-notification-count-standard', active && ui.notificationCountMode === 'standard');
  root.classList.toggle('fp-notification-count-number', active && ui.notificationCountMode === 'number');
  root.classList.toggle('exbo-qr-scrubber-transparent', Boolean(active && ui.scrubberTransparent));
  root.classList.toggle('exbo-qr-custom-feed-width', Boolean(active && ui.feedWidthEnabled));
  root.classList.toggle('fp-dim-read-threads', Boolean(active && ui.dimReadThreadsEnabled));
  root.classList.toggle('fp-compact-feed', Boolean(active && ui.compactFeedEnabled));
  syncComposerToolbarLayout(root, ui, active);
  root.classList.toggle('fp-sidebar-collapse-on', Boolean(active && ui.sidebarCollapseEnabled));
  root.classList.toggle('fp-sidebar-collapsed', Boolean(active && ui.sidebarCollapseEnabled && ui.sidebarCollapsed));
  var lightboxOn = Boolean(active && ui.mediaLightboxEnabled !== false);
  if (root.classList.contains('fp-media-lightbox-on') !== lightboxOn) {
    root.classList.toggle('fp-media-lightbox-on', lightboxOn);
    document.querySelectorAll('#fp-thread-preview-card .fp-tp-img-wrap').forEach(function (button) {
      button.disabled = !lightboxOn;
    });
  }
  root.classList.toggle('fp-inline-badges', Boolean(active && ui.inlineBadgesEnabled !== false));
  root.classList.toggle('fp-hide-region-badges', active && ui.hideRegionBadges);
  root.classList.toggle('fp-hide-profile-bio-chip', Boolean(active && ui.hideProfileBioChip));
  root.classList.toggle('fp-hide-profile-controls', Boolean(active && ui.hideProfileControls));

  syncBackgroundLayer();
  syncNewYearEffects();
  syncAmbientEffects();
  syncLiveDiscussion();
  syncForumSearch();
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

  var pluginApi = window.__FPP_PLUGIN_SYSTEM__;
  var wasEnabled = !root.classList.contains('fp-global-disabled');
  if (typeof pluginApi?.setGlobalEnabled === 'function') pluginApi.setGlobalEnabled(Boolean(globalEnabled));
  syncUiClassesAndVars();
  if (bootSettingsLoaded) syncSevenTvState();
  if (wasEnabled !== Boolean(globalEnabled) && typeof syncModulesUiHook === 'function') syncModulesUiHook();

  var palette = isForumPlusActive() && typeof core.resolveForumTheme === 'function'
    ? core.resolveForumTheme(settings)
    : null;

  if (!palette) {
    root.classList.remove('exbo-qr-themed', 'exbo-qr-theme-light', 'exbo-qr-theme-dark', 'exbo-qr-gradient-enabled');
    for (var i = 0; i < THEME_STYLE_PROPS.length; i++) {
      root.style.removeProperty(THEME_STYLE_PROPS[i]);
    }
    syncFooterWaveCleanup(true);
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
  root.style.setProperty('--exbo-qr-theme-control-rgb', palette.controlRgb);
  root.style.setProperty('--exbo-qr-theme-border', palette.border);
  root.style.setProperty('--exbo-qr-theme-border-rgb', palette.borderRgb);
  root.style.setProperty('--exbo-qr-theme-text', palette.text);
  root.style.setProperty('--exbo-qr-theme-text-rgb', palette.textRgb);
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
  syncFooterWaveCleanup(true);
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

var FOOTER_WAVE_SCAN_INTERVAL = 600;
var footerWaveLastScan = 0;
var footerWaveScanTimer = null;

function syncFooterWaveCleanup(force) {
  if (detectSandboxEnv()) return;
  var shouldHideWave = Boolean(
    isForumPlusActive() && (
      (settings.forumTheme && settings.forumTheme !== 'default') ||
      (settings.ui && settings.ui.bgImageEnabled && settings.ui.bgImageUrl)
    )
  );
  var now = Date.now();
  var wait = FOOTER_WAVE_SCAN_INTERVAL - (now - footerWaveLastScan);
  if (shouldHideWave && !force && footerWaveLastScan && wait > 0) {
    if (footerWaveScanTimer === null) {
      footerWaveScanTimer = setTimeout(function () {
        footerWaveScanTimer = null;
        syncFooterWaveCleanup();
      }, wait);
    }
    return;
  }
  if (footerWaveScanTimer !== null) {
    clearTimeout(footerWaveScanTimer);
    footerWaveScanTimer = null;
  }
  if (!shouldHideWave) {
    if (force || footerWaveLastScan) clearFooterWaveArtifacts();
    footerWaveLastScan = 0;
    return;
  }
  footerWaveLastScan = now;

  var pseudoTargets = document.querySelectorAll('.App-footer, .Footer, footer, .App-content, .IndexPage, .DiscussionPage');
  for (var i = 0; i < pseudoTargets.length; i++) {
    var target = pseudoTargets[i];
    if (!target || !window.getComputedStyle) continue;
    var beforeCs = target.classList.contains('fp-clear-before') ? null : window.getComputedStyle(target, '::before');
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
    var afterCs = target.classList.contains('fp-clear-after') ? null : window.getComputedStyle(target, '::after');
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
