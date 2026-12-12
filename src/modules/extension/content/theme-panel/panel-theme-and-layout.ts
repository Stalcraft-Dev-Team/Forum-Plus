// @ts-nocheck
// Применение темы и раскладки панели, синхронизация элементов управления (`syncUiControls`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function applyExtensionThemeAttrs() {
  var themeId = (settings.ui && settings.ui.extensionTheme) || 'classic';
  launch.setAttribute('data-ext-theme', themeId);
  panel.setAttribute('data-ext-theme', themeId);
  fontPreviewPopup.setAttribute('data-ext-theme', themeId);
  fontCatalogModal.setAttribute('data-ext-theme', themeId);
  bookmarksFeedModal.setAttribute('data-ext-theme', themeId);
  galleryModal.setAttribute('data-ext-theme', themeId);
  layoutEditorModal.setAttribute('data-ext-theme', themeId);
  profileEditorModal.setAttribute('data-ext-theme', themeId);
  hoverCard.setAttribute('data-ext-theme', themeId);
  notePopover.setAttribute('data-ext-theme', themeId);
  var mlbTarget = document.getElementById('forumplus-media-lightbox');
  if (mlbTarget) mlbTarget.setAttribute('data-ext-theme', themeId);
  var tpTarget = document.getElementById('fp-thread-preview-card');
  if (tpTarget) tpTarget.setAttribute('data-ext-theme', themeId);
  if (window.__FPP_PLUGIN_SYSTEM__ && typeof window.__FPP_PLUGIN_SYSTEM__.syncPanelTheme === 'function') {
    window.__FPP_PLUGIN_SYSTEM__.syncPanelTheme(themeId, panel);
  }
}

syncExtThemeTargetsHook = applyExtensionThemeAttrs;
applyExtensionThemeAttrs();

function applyCustomPanelLayout() {
  var layout = typeof core.normalizePanelLayout === 'function'
    ? core.normalizePanelLayout(settings.ui && settings.ui.panelLayout)
    : null;
  if (!layout) {
    return;
  }

  var tabsEl = panel.querySelector('.qr-theme-tabs');
  var hiddenPrimary = new Set(layout.primaryTabsHidden || []);
  var visiblePrimary = [];
  if (tabsEl) {
    (layout.primaryTabsOrder || []).forEach(function (id) {
      var btn = tabsEl.querySelector('[data-tab="' + id + '"]');
      if (!btn) return;
      tabsEl.appendChild(btn);
      var isHidden = hiddenPrimary.has(id);
      btn.hidden = isHidden;
      if (!isHidden) {
        visiblePrimary.push(id);
      }
    });
    primaryTabOrder = visiblePrimary;
    if (visiblePrimary.length > 0) {
      tabsEl.hidden = false;
      tabsEl.style.gridTemplateColumns = 'repeat(' + visiblePrimary.length + ', minmax(0, 1fr))';
      var pill = tabsEl.querySelector('[data-tab-pill]');
      if (pill) {
        pill.style.width = 'calc((100% - 6px) / ' + visiblePrimary.length + ')';
      }
    } else {
      tabsEl.hidden = true;
    }
  }

  var quickEl = panel.querySelector('.fp-quick-tabs');
  var hiddenQuick = new Set(layout.quickTabsHidden || []);
  var visibleQuick = [];
  if (quickEl) {
    (layout.quickTabsOrder || []).forEach(function (id) {
      var qBtn = quickEl.querySelector('[data-tab="' + id + '"]');
      if (!qBtn) return;
      quickEl.appendChild(qBtn);
      var isHidden = hiddenQuick.has(id);
      qBtn.hidden = isHidden;
      if (!isHidden) {
        visibleQuick.push(id);
      }
    });
    if (visibleQuick.length > 0) {
      quickEl.hidden = false;
      quickEl.style.gridTemplateColumns = visibleQuick.length === 1 ? '1fr' : 'repeat(2, minmax(0, 1fr))';
    } else {
      quickEl.hidden = true;
    }
  }

  tabOrder = ['modules'].concat(visiblePrimary, visibleQuick, ['profiles']);

  var fastBarEl = panel.querySelector('.fp-fast-bar');
  var hiddenFast = new Set(layout.fastButtonsHidden || []);
  var visibleFastCount = 0;
  if (fastBarEl) {
    (layout.fastButtonsOrder || []).forEach(function (id) {
      var fBtn = fastBarEl.querySelector('[data-fast-id="' + id + '"]');
      if (!fBtn) return;
      fastBarEl.appendChild(fBtn);
      var isHidden = hiddenFast.has(id);
      fBtn.hidden = isHidden;
      if (!isHidden) visibleFastCount++;
    });
    if (visibleFastCount > 0) {
      fastBarEl.hidden = false;
      fastBarEl.style.gridTemplateColumns = 'repeat(' + Math.min(4, visibleFastCount) + ', minmax(0, 1fr))';
    } else {
      fastBarEl.hidden = true;
    }
  }

  var hiddenSections = new Set(layout.featureSectionsHidden || []);
  panel.querySelectorAll('[data-layout-sections]').forEach(function (sectionsWrap) {
    (layout.featureSectionsOrder || []).forEach(function (secId) {
      var sec = sectionsWrap.querySelector('[data-feature-section="' + secId + '"]');
      if (!sec) return;
      sectionsWrap.appendChild(sec);
      sec.hidden = hiddenSections.has(secId);
    });
  });

  var postFeatWrap = panel.querySelector('[data-feature-list="posts"]');
  var hiddenPostFeats = new Set(layout.postFeaturesHidden || []);
  if (postFeatWrap) {
    (layout.postFeaturesOrder || []).forEach(function (featId) {
      var item = postFeatWrap.querySelector('[data-feature-item="' + featId + '"]');
      if (!item) return;
      item.parentElement.appendChild(item);
      item.hidden = hiddenPostFeats.has(featId);
    });
    postFeatWrap.querySelectorAll('[data-post-feature-group]').forEach(function (group) {
      group.hidden = !group.querySelector('[data-feature-item]:not([hidden])');
    });
  }

  var authorFeatWrap = panel.querySelector('[data-feature-list="authors"]');
  var hiddenAuthorFeats = new Set(layout.authorFeaturesHidden || []);
  if (authorFeatWrap) {
    (layout.authorFeaturesOrder || []).forEach(function (featId) {
      var item = authorFeatWrap.querySelector('[data-feature-item="' + featId + '"]');
      if (!item) return;
      authorFeatWrap.appendChild(item);
      item.hidden = hiddenAuthorFeats.has(featId);
    });
  }

  var hiddenExtras = new Set(layout.panelExtraHidden || []);
  var randomWrap = panel.querySelector('[data-panel-extra="randomTheme"]');
  if (randomWrap) {
    randomWrap.hidden = hiddenExtras.has('randomTheme');
  }

  if (tabOrder.length && tabOrder.indexOf(activeTab) === -1) {
    switchTab(tabOrder[0]);
  } else {
    var activePill = panel.querySelector('[data-tab-pill]');
    var activeIdx = primaryTabOrder.indexOf(activeTab);
    if (activePill) {
      if (activeIdx >= 0) {
        activePill.classList.remove('is-hidden');
        activePill.style.transform = 'translateX(' + (activeIdx * 100) + '%)';
      } else {
        activePill.classList.add('is-hidden');
      }
    }
  }
}

function syncLauncherAndPanelLayout() {
  var ui = settings.ui;
  applyExtensionThemeAttrs();
  panel.dataset.side = ui.panelSide === 'left' ? 'left' : 'right';
  if (window.__FPP_PLUGIN_SYSTEM__ && typeof window.__FPP_PLUGIN_SYSTEM__.syncPanelTheme === 'function') {
    window.__FPP_PLUGIN_SYSTEM__.syncPanelTheme((ui && ui.extensionTheme) || 'classic', panel);
  }
  launch.dataset.pos = ui.launcherPosition || 'bottom-right';
  launch.classList.toggle('is-hidden-launcher', Boolean(globalEnabled && !ui.launcherVisible));
  launch.classList.toggle('is-themed', Boolean(globalEnabled && settings.forumTheme === 'custom'));
  if (typeof syncGlobalToggleUiHook === 'function') {
    syncGlobalToggleUiHook();
  }
  var badge = panel.querySelector('[data-theme-badge]');
  if (badge) {
    badge.textContent = !globalEnabled ? 'Выключено' : (settings.forumTheme === 'custom' ? 'Своя тема' : 'Стандарт');
  }
  var fastThemeBtn = panel.querySelector('[data-fast-forum-theme]');
  if (fastThemeBtn) {
    fastThemeBtn.setAttribute('aria-pressed', String(settings.forumTheme === 'custom'));
  }
  applyCustomPanelLayout();
  syncContrastIndicator();
}

function syncUiControls() {
  var ui = settings.ui;
  panel.querySelectorAll('[data-ui-toggle]').forEach(function (input) {
    var key = input.dataset.uiToggle;
    if (key && Object.prototype.hasOwnProperty.call(ui, key)) {
      input.checked = Boolean(ui[key]);
    }
  });

  var formatValue = {
    cardRadius: function (v) { return v + ' px'; },
    cardOpacity: function (v) { return v + '%'; },
    cardBlur: function (v) { return v + ' px'; },
    postFontSize: function (v) { return ui.customPostFontSizeEnabled ? v + ' px' : 'Как на форуме'; },
    postLineHeight: function (v) { return ui.customPostLineHeightEnabled ? (v / 100).toFixed(2) : 'Как на форуме'; },
    feedMaxWidth: function (v) { return v + ' px'; },
    longPostMaxHeight: function (v) { return v + ' px'; },
    panelWidth: function (v) { return v + ' px'; },
    bgImageDim: function (v) { return v + '%'; },
    bgImageBlur: function (v) { return v + ' px'; },
    ambientIntensity: function (v) { return v + '%'; }
  };

  function syncSliderVisual(range) {
    if (!range) return;
    var min = Number(range.min);
    var max = Number(range.max);
    if (!isFinite(min)) min = 0;
    if (!isFinite(max) || max <= min) max = min + 100;
    var val = Number(range.value);
    if (!isFinite(val)) val = min;
    var pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
    range.style.setProperty('--fp-pct', pct.toFixed(2) + '%');
  }

  function syncAllSlidersVisual(scope) {
    (scope || panel).querySelectorAll('input[type="range"]').forEach(syncSliderVisual);
  }

  panel.querySelectorAll('[data-ui-range]').forEach(function (range) {
    var key = range.dataset.uiRange;
    if (key === 'postFontSize') range.disabled = !ui.customPostFontSizeEnabled;
    if (key === 'postLineHeight') range.disabled = !ui.customPostLineHeightEnabled;
    if (key && Object.prototype.hasOwnProperty.call(ui, key)) {
      if (document.activeElement !== range) {
        range.value = String(ui[key]);
      }
      syncSliderVisual(range);
      var labelNode = panel.querySelector('[data-ui-val="' + key + '"]');
      if (labelNode) {
        labelNode.textContent = formatValue[key] ? formatValue[key](ui[key]) : String(ui[key]);
      }
    }
  });
  if (window.__FPP_PLUGIN_SYSTEM__ && typeof window.__FPP_PLUGIN_SYSTEM__.syncPanelTheme === 'function') {
    window.__FPP_PLUGIN_SYSTEM__.syncPanelTheme((ui && ui.extensionTheme) || 'classic', panel);
  }

  var fontSel = panel.querySelector('[data-font-family]');
  if (fontSel && document.activeElement !== fontSel) {
    fontSel.value = ui.postFontFamily;
  }
  if (typeof syncFontPickerUi === 'function') {
    syncFontPickerUi();
  }

  var bgUrlInput = panel.querySelector('[data-bg-url]');
  if (bgUrlInput && document.activeElement !== bgUrlInput) {
    if (ui.bgImageUrl && ui.bgImageUrl.indexOf('data:image/') === 0) {
      bgUrlInput.value = '[Локальная картинка установлена]';
    } else {
      bgUrlInput.value = ui.bgImageUrl || '';
    }
  }

  panel.querySelectorAll('[data-user-list]').forEach(function (input) {
    var key = input.dataset.userList;
    if (key && Array.isArray(ui[key]) && document.activeElement !== input) {
      input.value = ui[key].join(', ');
    }
  });

  panel.querySelectorAll('[data-ui-seg]').forEach(function (group) {
    var key = group.dataset.uiSeg;
    group.querySelectorAll('[data-seg-val]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.segVal === String(ui[key])));
    });
  });

  var activeAmbients = typeof core.normalizeAmbientEffectsList === 'function'
    ? core.normalizeAmbientEffectsList(ui.ambientEffects, ui.ambientEffect)
    : (ui.ambientEffect && ui.ambientEffect !== 'none' ? [ui.ambientEffect] : []);
  panel.querySelectorAll('[data-ambient-effect]').forEach(function (btn) {
    var effId = btn.dataset.ambientEffect;
    var pressed = effId === 'none' ? activeAmbients.length === 0 : activeAmbients.indexOf(effId) !== -1;
    btn.setAttribute('aria-pressed', String(pressed));
  });
  var ambCountEl = panel.querySelector('[data-ambient-count]');
  if (ambCountEl) {
    ambCountEl.textContent = activeAmbients.length + '/2';
  }

  panel.querySelectorAll('[data-fast-toggle]').forEach(function (btn) {
    var key = btn.dataset.fastToggle;
    if (key && Object.prototype.hasOwnProperty.call(ui, key)) {
      btn.setAttribute('aria-pressed', String(Boolean(ui[key])));
    }
  });
  var fastThemeBtn = panel.querySelector('[data-fast-forum-theme]');
  if (fastThemeBtn) {
    fastThemeBtn.setAttribute('aria-pressed', String(settings.forumTheme === 'custom'));
  }
  var fastBgBtn = panel.querySelector('[data-fast-bg-toggle]');
  if (fastBgBtn) {
    fastBgBtn.setAttribute('aria-pressed', String(Boolean(ui.bgImageEnabled && ui.bgImageUrl)));
  }
  var fastExtractBtn = panel.querySelector('[data-fast-extract-bg]');
  if (fastExtractBtn) {
    fastExtractBtn.setAttribute('aria-pressed', String(Boolean(ui.bgImageUrl)));
  }

  if (typeof syncNewYearUiHook === 'function') {
    syncNewYearUiHook();
  }
  if (typeof syncUserNotesUiHook === 'function') {
    syncUserNotesUiHook();
  }
  if (typeof syncThreadsUiHook === 'function') {
    syncThreadsUiHook();
  }
  if (typeof syncStatsUiHook === 'function') {
    syncStatsUiHook();
  }
  syncLauncherAndPanelLayout();
}
