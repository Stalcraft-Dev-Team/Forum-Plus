// @ts-nocheck
// Открытие и закрытие панели, вкладки, перетаскивание ползунков (`switchTab`, `openPanel`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function switchTab(tab) {
  var safeTab = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(String(tab || '')) : String(tab || '');
  var viewExists = Boolean(panel.querySelector('[data-view="' + safeTab + '"]'));
  if (tabOrder.indexOf(tab) === -1 && !viewExists) {
    return;
  }
  if (tab !== 'appearance' && typeof closeFontPopover === 'function') {
    closeFontPopover();
  }
  if (activeTab !== tab) {
    var scroller = panel.querySelector('.fp-scroll');
    if (scroller) scroller.scrollTop = 0;
  }
  activeTab = tab;
  var focusableTab = tabOrder.includes(tab) ? tab : tabOrder[0];
  panel.querySelectorAll('[data-panel-tablist] [data-tab]').forEach(function (b) {
    b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    b.tabIndex = b.dataset.tab === focusableTab ? 0 : -1;
  });
  panel.querySelectorAll('[data-view]').forEach(function (v) {
    v.hidden = v.dataset.view !== tab;
  });
  if (tab === 'profiles' && typeof syncProfileCacheStatsHook === 'function') {
    syncProfileCacheStatsHook();
  }
  if (typeof syncCountdownTimerState === 'function') {
    syncCountdownTimerState();
  }
  if (typeof scheduleVisibleBadgeAutoSeen === 'function') {
    scheduleVisibleBadgeAutoSeen();
  }
}

function getVisiblePanelSection(node, view) {
  var hidden = node.closest('[hidden]');
  return !hidden || hidden === view;
}

function revealPanelSection(control) {
  var section = control?.closest('details[data-panel-section]');
  if (section) section.open = true;
}

var panelSectionPlural = new Intl.PluralRules('ru');

function syncPanelSectionCounts() {
  var cardSelector = '[data-feature-item], [data-module-id]';
  var controlSelector = cardSelector + ', input:not([type="hidden"], [type="file"]), select, textarea, ' +
    '[data-ui-seg], [data-color], [data-gradient-color], [data-ambient-effect]:not([data-ambient-effect="none"]), ' +
    '[data-builtins-toggle], [data-font-picker-trigger], [data-open-font-catalog], [data-import-local-font]';
  var enabledSelector = 'input[type="checkbox"]:checked, [data-ambient-effect][aria-pressed="true"]';
  panel.querySelectorAll('details[data-panel-section]').forEach(function (section) {
    var view = section.closest('[data-view]');
    var items = Array.from(section.querySelectorAll(controlSelector)).filter(function (item) {
      var card = item.closest(cardSelector);
      return (!card || card === item) && getVisiblePanelSection(item, view);
    });
    var enabled = items.filter(function (item) {
      return item.matches(enabledSelector) || (item.matches(cardSelector) && item.querySelector(enabledSelector));
    }).length;
    var word = { one: 'пункт', few: 'пункта', many: 'пунктов' }[panelSectionPlural.select(items.length)];
    var label = items.length + ' ' + word + ' · ' + enabled + ' вкл.';
    var count = section.querySelector('[data-panel-section-count]');
    if (count.textContent !== label) count.textContent = label;
  });
}

var panelTablist = panel.querySelector('[data-panel-tablist]');
if (panelTablist) {
  panelTablist.querySelectorAll('[data-tab]').forEach(function (button) {
    var tab = button.dataset.tab;
    var view = panel.querySelector('[data-view="' + tab + '"]');
    if (!view) return;
    button.id = 'fp-panel-tab-' + tab;
    view.id = 'fp-panel-view-' + tab;
    button.setAttribute('aria-controls', view.id);
    view.setAttribute('role', 'tabpanel');
    view.setAttribute('aria-labelledby', button.id);
  });
  panelTablist.addEventListener('keydown', function (event) {
    var button = event.target.closest('[data-tab]');
    if (!button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    var index = tabOrder.indexOf(button.dataset.tab);
    if (index < 0) return;
    if (event.key === 'ArrowRight') index = (index + 1) % tabOrder.length;
    else if (event.key === 'ArrowLeft') index = (index + tabOrder.length - 1) % tabOrder.length;
    else if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = tabOrder.length - 1;
    else return;
    event.preventDefault();
    var tab = tabOrder[index];
    switchTab(tab);
    panelTablist.querySelector('[data-tab="' + tab + '"]').focus();
  });
}

function bindPanelSettingsSearch() {
  var search = panel.querySelector('[data-settings-search]');
  var results = panel.querySelector('[data-settings-results]');
  var status = panel.querySelector('[data-settings-search-status]');
  if (!search || !results || !status) return;

  function normalize(value) {
    return value.toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();
  }

  function renderResults() {
    var query = normalize(search.value);
    results.replaceChildren();
    results.hidden = true;
    status.hidden = true;
    status.textContent = '';
    if (!query) return;

    var terms = query.split(/\s+/);
    var found = 0;
    var views = panel.querySelectorAll('[data-view="appearance"], [data-view="features"], [data-view="settings"], [data-view="profiles"]');
    for (const view of views) {
      const tab = view.dataset.view;
      if (!tabOrder.includes(tab)) continue;
      const tabButton = panel.querySelector('[data-tab="' + tab + '"]');
      var tabLabel = tabButton?.firstChild?.textContent?.trim() || tab;
      var controls = view.querySelectorAll('input:not([type="hidden"]), select, textarea, [data-ui-seg], [data-module-id], ' +
        '[data-builtins-toggle], [data-font-picker-trigger], [data-open-font-catalog], [data-import-local-font], .qr-actions button, button.qr-primary');
      for (const control of controls) {
        if (!getVisiblePanelSection(control, view)) continue;
        const moduleCard = control.closest('[data-module-id]');
        if (moduleCard && moduleCard !== control) continue;
        if (moduleCard && tab === 'settings' && tabOrder.includes('features')) {
          var thematicCard = panel.querySelector('[data-modules-section] [data-module-id="' + CSS.escape(moduleCard.dataset.moduleId) + '"]');
          if (thematicCard && getVisiblePanelSection(thematicCard, thematicCard.closest('[data-view]'))) continue;
        }
        var labelEl = control.labels?.[0];
        var rangeLabel = control.matches('[data-ui-range]') && control.previousElementSibling?.matches('.qr-range-label')
          ? control.previousElementSibling.firstElementChild?.textContent : '';
        var label = moduleCard?.querySelector('.fp-mod-title')?.textContent
          || rangeLabel || labelEl?.firstChild?.textContent?.trim() || control.getAttribute('aria-label')
          || control.getAttribute('title') || control.getAttribute('placeholder') || control.textContent;
        label = label.trim();
        if (control.matches('[data-open-font-catalog]')) label = 'Каталог шрифтов';
        var sectionLabel = control.closest('[data-panel-section]')?.dataset.panelSection
          || control.closest('.qr-section')?.querySelector('.qr-section-title > span')?.textContent.trim().replace(/!$/, '');
        var path = sectionLabel ? tabLabel + ' → ' + sectionLabel : tabLabel;
        var searchable = normalize([label, labelEl?.textContent, control.getAttribute('aria-label'), moduleCard?.dataset.searchTerms, path].join(' '));
        if (!label || !terms.every(function (term) { return searchable.includes(term); })) continue;
        found++;
        if (found > 12) continue;
        var result = document.createElement('button');
        result.type = 'button';
        result.textContent = path + ' → ' + label;
        result.addEventListener('click', function () {
          search.value = '';
          renderResults();
          var target = moduleCard
            ? view.querySelector('[data-module-id="' + CSS.escape(moduleCard.dataset.moduleId) + '"]') : control;
          if (!target || !tabOrder.includes(tab) || !getVisiblePanelSection(target, view)) return;
          switchTab(tab);
          revealPanelSection(target);
          var focusTarget = target.querySelector('[data-seg-val][aria-pressed="true"], input.fp-switch:not(:disabled)')
            || target.querySelector('[data-seg-val]') || target;
          (focusTarget.disabled ? target : focusTarget).scrollIntoView({ block: 'nearest' });
          focusTarget?.focus({ preventScroll: true });
        });
        results.appendChild(result);
      }
    }
    results.hidden = found === 0;
    status.hidden = false;
    status.textContent = found === 0 ? 'Ничего не найдено' : 'Найдено: ' + found + (found > 12 ? ' (первые 12)' : '');
  }

  search.addEventListener('input', renderResults);
  search.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && results.firstElementChild) {
      event.preventDefault();
      results.firstElementChild.click();
    } else if (event.key === 'Escape' && search.value) {
      event.stopPropagation();
      search.value = '';
      renderResults();
    }
  });
}

bindPanelSettingsSearch();

var panelGenieAnimation = null;

function stopPanelGenie() {
  if (panelGenieAnimation) panelGenieAnimation.cancel();
  panelGenieAnimation = null;
  panel.classList.remove('fp-panel-genie');
}

function panelGenieFrame(source, destination, progress) {
  var anchor = Math.max(0, Math.min(1, (source.top + source.height / 2 - destination.top) / destination.height));
  var bend = Math.sin(Math.PI * progress);
  var rise = progress + bend * 0.15;
  var top = source.top + (destination.top - source.top) * rise;
  var height = source.height + (destination.height - source.height) * rise;
  var rows = Array.from({ length: 9 }, function (_, index) {
    var y = index / 8;
    var distance = Math.min(1, Math.abs(y - anchor) * 2);
    // The part next to the button stays narrow while the far side opens first.
    var spread = progress + bend * 0.5 * (distance - 0.5);
    return {
      y: y,
      left: source.left + (destination.left - source.left) * spread,
      right: source.right + (destination.right - source.right) * spread
    };
  });
  var left = Math.min(...rows.map(function (row) { return row.left; }));
  var width = Math.max(...rows.map(function (row) { return row.right; })) - left;
  var points = rows.map(function (row) { return [(row.left - left) / width, row.y]; });
  points.push(...rows.slice().reverse().map(function (row) { return [(row.right - left) / width, row.y]; }));
  return {
    transformOrigin: '0 0',
    transform: 'translate(' + (left - destination.left) + 'px, ' + (top - destination.top) + 'px) scale(' + width / destination.width + ', ' + height / destination.height + ')',
    clipPath: 'polygon(' + points.map(function (point) { return (point[0] * 100).toFixed(3) + '% ' + (point[1] * 100) + '%'; }).join(', ') + ')',
    opacity: Math.min(1, 0.35 + progress * 1.8)
  };
}

function getPanelGenieSource() {
  if (!launch.isConnected || launch.classList.contains('is-hidden-launcher') ||
      typeof panel.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  var source = launch.getBoundingClientRect();
  return source.width && source.height ? source : null;
}

function animatePanelGenie(source, opening) {
  if (!source) {
    stopPanelGenie();
    return;
  }
  if (panelGenieAnimation) {
    panelGenieAnimation.reverse();
    return;
  }
  panel.classList.add('fp-panel-genie');
  var destination = panel.getBoundingClientRect();
  if (!destination.width || !destination.height) {
    stopPanelGenie();
    return;
  }
  var frames = Array.from({ length: 9 }, function (_, index) {
    return panelGenieFrame(source, destination, index / 8);
  });
  var animation = panel.animate(frames, {
    duration: 460, direction: opening ? 'normal' : 'reverse', fill: 'both', easing: 'cubic-bezier(.22,.62,.27,1)'
  });
  panelGenieAnimation = animation;
  animation.onfinish = function () {
    if (panelGenieAnimation === animation && animation.playState === 'finished') stopPanelGenie();
  };
}

function openPanel() {
  var wasOpen = panel.classList.contains('open');
  var source = wasOpen ? null : getPanelGenieSource();
  panel.classList.add('open');
  document.documentElement.classList.add('fp-panel-open');
  panel.inert = false;
  panel.setAttribute('aria-hidden', 'false');
  launch.setAttribute('aria-expanded', 'true');
  launch.classList.add('is-panel-open');
  switchTab(tabOrder[0]);
  if (!wasOpen) animatePanelGenie(source, true);
}

function closePanel() {
  if (typeof clearAllBadgeDwellTimers === 'function') {
    clearAllBadgeDwellTimers();
  }
  if (typeof closeColorPopover === 'function') {
    closeColorPopover();
  }
  if (typeof closeFontPopover === 'function') {
    closeFontPopover();
  }
  if (typeof hideFontPreviewPopup === 'function') {
    hideFontPreviewPopup();
  }
  var wasOpen = panel.classList.contains('open');
  var source = wasOpen ? getPanelGenieSource() : null;
  if (panel.contains(document.activeElement) && !launch.classList.contains('is-hidden-launcher')) {
    launch.focus({ preventScroll: true });
  }
  panel.classList.remove('open');
  document.documentElement.classList.remove('fp-panel-open');
  panel.inert = true;
  panel.setAttribute('aria-hidden', 'true');
  launch.setAttribute('aria-expanded', 'false');
  launch.classList.remove('is-panel-open');
  if (wasOpen) animatePanelGenie(source, false);
  if (window.__FPP_PLUGIN_SYSTEM__ && typeof window.__FPP_PLUGIN_SYSTEM__.closeModulePanel === 'function') {
    window.__FPP_PLUGIN_SYSTEM__.closeModulePanel();
  }
  if (typeof syncCountdownTimerState === 'function') {
    syncCountdownTimerState();
  }
}

function togglePanel() {
  if (panel.classList.contains('open')) {
    closePanel();
  } else {
    openPanel();
  }
}

if (launch) launch.addEventListener('click', togglePanel);
var closePanelBtn = panel.querySelector('[data-close]');
if (closePanelBtn) closePanelBtn.addEventListener('click', closePanel);

panel.querySelectorAll('[data-tab]').forEach(function (b) {
  b.addEventListener('click', function () {
    switchTab(b.dataset.tab);
  });
});

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') {
    if (cpPopover && !cpPopover.hidden) {
      closeColorPopover();
      return;
    }
    if (typeof fontPopover !== 'undefined' && fontPopover && !fontPopover.hidden) {
      closeFontPopover();
      return;
    }
    if (fontPreviewPopup && !fontPreviewPopup.hidden) {
      hideFontPreviewPopup();
      return;
    }
    if (fontCatalogModal && !fontCatalogModal.hidden && typeof closeFontCatalogModal === 'function') {
      closeFontCatalogModal();
      return;
    }
    if (bookmarksFeedModal && !bookmarksFeedModal.hidden && typeof closeBookmarksFeedModal === 'function') {
      closeBookmarksFeedModal();
      return;
    }
    if (galleryModal && !galleryModal.hidden && typeof closeThreadGalleryModal === 'function') {
      closeThreadGalleryModal();
      return;
    }
    if (profileEditorModal && !profileEditorModal.hidden && typeof closeProfileEditorModal === 'function') {
      closeProfileEditorModal();
      return;
    }
    if (layoutEditorModal && !layoutEditorModal.hidden && typeof closeLayoutEditorModal === 'function') {
      closeLayoutEditorModal();
      return;
    }
    if (handleStarterSettingsEscape()) {
      e.preventDefault();
      return;
    }
    if (((onboardingOverlay && !onboardingOverlay.hidden) || (tourCard && !tourCard.hidden)) && typeof finishOnboardingHook === 'function') {
      finishOnboardingHook();
      return;
    }
    var modSideEl = document.getElementById('forumplus-plugin-side-panel');
    if (modSideEl && !modSideEl.hidden && window.__FPP_PLUGIN_SYSTEM__ && typeof window.__FPP_PLUGIN_SYSTEM__.closeModulePanel === 'function') {
      window.__FPP_PLUGIN_SYSTEM__.closeModulePanel();
      return;
    }
    if (panel.classList.contains('open')) {
      closePanel();
      if (settings.ui.launcherVisible && launch) {
        launch.focus();
      }
      return;
    }
  }
  if (e.altKey && e.shiftKey && (e.code === 'KeyT' || (e.key && e.key.toLowerCase() === 't'))) {
    var el = document.activeElement;
    var tag = el && el.tagName ? el.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el && el.isContentEditable)) {
      return;
    }
    e.preventDefault();
    togglePanel();
  }
});

// Full-zone LMB drag for ALL sliders inside Forum+ panel (works anywhere on screen until mouse up)
function updateRangeFromClientX(range, clientX) {
  var rect = range.getBoundingClientRect();
  if (!rect || rect.width <= 0) {
    return;
  }
  var pad = 9;
  var span = Math.max(1, rect.width - pad * 2);
  var ratio = Math.max(0, Math.min(1, (clientX - (rect.left + pad)) / span));
  var min = isFinite(Number(range.min)) ? Number(range.min) : 0;
  var max = isFinite(Number(range.max)) ? Number(range.max) : 100;
  if (max <= min) max = min + 100;
  var step = Number(range.step) > 0 ? Number(range.step) : 1;
  var raw = min + ratio * (max - min);
  var snapped = Math.round((raw - min) / step) * step + min;
  snapped = Math.max(min, Math.min(max, Number(snapped.toFixed(4))));
  var pct = ((snapped - min) / (max - min)) * 100;
  range.style.setProperty('--fp-pct', pct.toFixed(2) + '%');
  if (String(snapped) !== range.value) {
    range.value = String(snapped);
    range.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

panel.addEventListener('pointerdown', function (e) {
  var t = e.target;
  if (!t?.matches?.('input[type="range"]:enabled') || e.button !== 0 || !e.isPrimary) {
    return;
  }
  e.preventDefault();
  var activeRange = t;
  var original = activeRange.value;
  var dragging = false;
  var scrolling = false;
  var lastValue = original;
  var lastRangeX = null;
  // В Firefox Android сам input меняет значение уже при touchstart, даже
  // если pointerdown отменён. До конца жеста пропускаем только наш ввод.
  function ignoreNativeRangeInput(event) {
    if (event.target !== activeRange || !event.isTrusted) return;
    event.stopImmediatePropagation();
    activeRange.value = lastValue;
  }
  function moveRange(x) {
    // У ползунка ширины после input меняется геометрия самой панели.
    if (x === lastRangeX) return;
    lastRangeX = x;
    updateRangeFromClientX(activeRange, x);
    lastValue = activeRange.value;
  }
  function startDrag() {
    dragging = true;
    activeRange.classList.add('is-dragging');
    activeRange.focus({ preventScroll: true });
  }
  if (e.pointerType === 'mouse') {
    startDrag();
    moveRange(e.clientX);
  } else {
    panel.addEventListener('input', ignoreNativeRangeInput, true);
    panel.addEventListener('change', ignoreNativeRangeInput, true);
  }

  var onMove = function (ev) {
    if (ev.pointerId !== e.pointerId || scrolling) return;
    if (!dragging) {
      var dx = Math.abs(ev.clientX - e.clientX);
      var dy = Math.abs(ev.clientY - e.clientY);
      if (Math.max(dx, dy) < 7) return;
      if (dy >= dx) {
        scrolling = true;
        return;
      }
      startDrag();
    }
    moveRange(ev.clientX);
  };
  var onUp = function (ev) {
    if (ev.pointerId !== e.pointerId) return;
    var vertical = !dragging && Math.abs(ev.clientY - e.clientY) >= 7;
    if (ev.type === 'pointercancel' || scrolling || vertical) {
      finish(true);
      return;
    }
    if (!dragging) startDrag();
    moveRange(ev.clientX);
    finish(false);
  };
  function finish(cancelled) {
    // В Gecko после pointerup ещё идут touchend и последняя пара input/change.
    if (e.pointerType !== 'mouse') {
      if (cancelled) lastValue = original;
      window.setTimeout(function () {
        panel.removeEventListener('input', ignoreNativeRangeInput, true);
        panel.removeEventListener('change', ignoreNativeRangeInput, true);
      }, 0);
    }
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onUp, true);
    activeRange.classList.remove('is-dragging');
    if (cancelled) {
      if (dragging && activeRange.value !== original) {
        activeRange.value = original;
        activeRange.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return;
    }
    suppressOutsideCloseUntil = Date.now() + 220;
    if (activeRange.value !== original) activeRange.dispatchEvent(new Event('change', { bubbles: true }));
  }
  window.addEventListener('pointermove', onMove, true);
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', onUp, true);
});

panel.addEventListener('input', function (e) {
  var t = e.target;
  if (t && t.matches && t.matches('input[type="range"]')) {
    var min = isFinite(Number(t.min)) ? Number(t.min) : 0;
    var max = isFinite(Number(t.max)) ? Number(t.max) : 100;
    if (max > min) {
      var pct = Math.max(0, Math.min(100, ((Number(t.value) - min) / (max - min)) * 100));
      t.style.setProperty('--fp-pct', pct.toFixed(2) + '%');
    }
  }
});
