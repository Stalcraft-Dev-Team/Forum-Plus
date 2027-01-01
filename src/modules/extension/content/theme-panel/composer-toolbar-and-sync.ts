// @ts-nocheck
// Тулбар поля ответа, наблюдатели и закрытие студии (`syncComposerHelpers`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function appendComposerToolLabel(button, text, path) {
  var icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  var line = document.createElementNS(icon.namespaceURI, 'path');
  line.setAttribute('d', path);
  icon.appendChild(line);
  var label = document.createElement('span');
  label.className = 'fp-composer-tool-label';
  label.textContent = text;
  button.classList.add('fp-composer-tool');
  button.setAttribute('aria-label', text);
  button.append(icon, label);
  return label;
}

function syncComposerLayoutTools() {
  var layoutEnabled = Boolean(isForumPlusActive() && settings.ui.composerLayoutFixEnabled);
  var studioEnabled = Boolean(isForumPlusActive() && settings.ui.composerPreviewEnabled);
  var templatesEnabled = Boolean(isForumPlusActive() && settings.ui.composerTemplatesEnabled);
  if (!layoutEnabled) {
    document.querySelectorAll('.fp-composer-layout-btn').forEach(function (b) { b.remove(); });
  }
  if (!studioEnabled) {
    document.querySelectorAll('.fp-composer-side-launch-btn').forEach(function (b) { b.remove(); });
  }
  if (!templatesEnabled) {
    document.querySelectorAll('.fp-composer-templates-btn').forEach(function (b) { b.remove(); });
    closeComposerTemplatesPopover();
  }
  if (!layoutEnabled && !studioEnabled && !templatesEnabled) {
    document.querySelectorAll('.fp-editor-tools').forEach(function (bar) { bar.remove(); });
    return;
  }

  var editors = document.querySelectorAll('.Composer .TextEditor, .TextEditor');
  editors.forEach(function (editor) {
    if (!editor || editor.closest('#exbo-qr-theme-panel, #forumplus-bookmarks-feed-modal, #forumplus-font-catalog-modal, #forumplus-note-popover, #forumplus-composer-side')) {
      return;
    }
    var rootComp = editor.closest('.Composer');
    if (rootComp && rootComp.classList.contains('minimized')) return;
    var ta = editor.querySelector('textarea.TextEditor-editor, textarea.Composer-flexible, textarea');
    if (!ta) return;

    var controls = editor.querySelector('.TextEditor-controls');
    var host = controls;
    if (!host) {
      host = editor.querySelector('.fp-editor-tools');
      if (!host) {
        host = document.createElement('div');
        host.className = 'fp-editor-tools';
        editor.appendChild(host);
      }
    }

    if (layoutEnabled && !host.querySelector('.fp-composer-layout-btn')) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fp-composer-layout-btn';
      btn.title = 'Исправить раскладку текста или выделения (Alt+R / Ctrl+Shift+L)';
      var lbl = appendComposerToolLabel(btn, 'En⇄Ru · Alt+R',
        'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15.5h8');
      lbl.setAttribute('data-layout-lbl', '1');
      btn.setAttribute('aria-label', 'Исправить раскладку En⇄Ru · Alt+R');
      if (!seenFeaturesSet.has('f-composer-layout')) {
        var lBang = document.createElement('span');
        lBang.className = 'fp-inline-new-bang';
        lBang.setAttribute('data-new-badge', 'f-composer-layout');
        lBang.textContent = '!';
        btn.appendChild(lBang);
      }
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var activeField = document.activeElement;
        var targetField = (activeField && rootComp && rootComp.contains(activeField) &&
          (activeField.tagName === 'TEXTAREA' || (activeField.tagName === 'INPUT' && activeField.type === 'text')))
          ? activeField
          : ta;
        fixComposerFieldLayout(targetField, btn);
        if (typeof syncComposerHelpersHook === 'function') syncComposerHelpersHook();
      });
      host.insertBefore(btn, host.querySelector(':scope > .fp-7tv-control'));
    }

    if (studioEnabled && !host.querySelector('.fp-composer-side-launch-btn')) {
      var stBtn = document.createElement('button');
      stBtn.type = 'button';
      stBtn.className = 'fp-composer-side-launch-btn';
      stBtn.title = 'Открыть или закрыть Студию редактора Forum+';
      appendComposerToolLabel(stBtn, 'Студия',
        'M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M17 3a2.8 2.8 0 1 1 4 4L11 17l-5 1 1-5ZM15 5l4 4');
      stBtn.setAttribute('aria-controls', 'forumplus-composer-side');
      stBtn.setAttribute('aria-expanded', 'false');
      stBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      stBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var compNode = rootComp || editor.closest('.ComposerBody') || editor;
        var side = document.getElementById('forumplus-composer-side');
        var open = !side || side.hidden || side._fpComposerRef !== compNode;
        setComposerStudioVisibility(compNode, open);
        side = document.getElementById('forumplus-composer-side');
        if (open && side && !side.hidden && (e.detail === 0 || side.classList.contains('is-overlay'))) {
          side.querySelector('[data-cs-tab].is-active').focus({ preventScroll: true });
        }
      });
      host.insertBefore(stBtn, host.querySelector(':scope > .fp-7tv-control'));
    }

    if (templatesEnabled && !host.querySelector('.fp-composer-templates-btn')) {
      var tplBtn = document.createElement('button');
      tplBtn.type = 'button';
      tplBtn.className = 'fp-composer-templates-btn';
      appendComposerToolLabel(tplBtn, 'Шаблоны',
        'M5 16H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2ZM12 13h6m-6 4h4');
      tplBtn.title = 'Мои шаблоны сообщений: сохранить фрагмент и вставить в черновик';
      tplBtn.setAttribute('aria-haspopup', 'dialog');
      tplBtn.setAttribute('aria-controls', 'forumplus-composer-templates');
      tplBtn.setAttribute('aria-expanded', 'false');
      if (!seenFeaturesSet.has('f-composer-templates')) {
        var tplBang = document.createElement('span');
        tplBang.className = 'fp-inline-new-bang';
        tplBang.setAttribute('data-new-badge', 'f-composer-templates');
        tplBang.textContent = '!';
        tplBtn.appendChild(tplBang);
      }
      tplBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      tplBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        toggleComposerTemplatesPopover(tplBtn);
      });
      host.insertBefore(tplBtn, host.querySelector(':scope > .fp-7tv-control'));
    }
  });

  if (composerTemplatesPopover && !composerTemplatesPopover.hidden && (!composerTemplatesAnchor || !composerTemplatesAnchor.isConnected)) {
    closeComposerTemplatesPopover();
  }
}

var composerInputSyncTimer = null;
var composerInputSyncField = null;
// Копия поля наследует data-атрибуты, но не обработчики событий.
var boundComposerFields = new WeakSet();

function scheduleComposerInputSync(targetNode, immediate) {
  if (composerInputSyncTimer) { window.clearTimeout(composerInputSyncTimer); composerInputSyncTimer = null; }
  var run = function () {
    composerInputSyncTimer = null;
    composerInputSyncField = null;
    var cur = findActiveAnyComposer();
    if (!cur) return;
    var enabled = Boolean(isForumPlusActive() && settings.ui.composerPreviewEnabled);
    syncComposerPanels(cur, enabled, true);
    if ((cur.textarea.value || '').length > 0 || (cur.titleInput && cur.titleInput.value)) {
      markFeatureSeen('f-composer-preview');
    }
  };
  if (immediate) { run(); return; }
  composerInputSyncField = targetNode;
  var len = targetNode && typeof targetNode.value === 'string' ? targetNode.value.length : 0;
  composerInputSyncTimer = window.setTimeout(run, len > 8000 ? 280 : 140);
}

function bindComposerFieldSync(fieldEl, withPaste) {
  if (!fieldEl || boundComposerFields.has(fieldEl)) return;
  boundComposerFields.add(fieldEl);
  fieldEl.addEventListener('input', function () { scheduleComposerInputSync(fieldEl, false); });
  fieldEl.addEventListener('change', function () { scheduleComposerInputSync(fieldEl, true); });
  if (withPaste) {
    fieldEl.addEventListener('paste', function () {
      window.setTimeout(function () { scheduleComposerInputSync(fieldEl, false); }, 0);
    });
  }
}

var observedComposer = null;
var composerResizeObserver = new ResizeObserver(syncComposerFloatingPositions);

function closeComposerStudio(sideEl) {
  var composer = sideEl._fpComposerRef;
  if (!composer) return;
  var restoreFocus = sideEl.contains(document.activeElement);
  setComposerStudioVisibility(composer, false);
  if (restoreFocus) composer.querySelector('.fp-composer-side-launch-btn')?.focus({ preventScroll: true });
}

function syncComposerPanels(active, enabled, refreshContent) {
  var side = document.getElementById('forumplus-composer-side');
  var above = document.getElementById('forumplus-topic-preview-above');
  if (!enabled || !active) {
    side?.remove();
    above?.remove();
    composerSideFormMode = '';
    return;
  }

  var composer = active.composer;
  var layout = getComposerPanelLayout(composer);
  var visibility = composer.dataset.fpStudioVisibility;
  var showSide = visibility === 'open' || (visibility !== 'closed' && !layout.overlay);
  var canShowAbove = Boolean(active.isNewTopic && layout.above);
  var showAbove = canShowAbove && composer.dataset.fpAbovePreviewDismissed !== '1';
  composer.querySelector('.fp-composer-side-launch-btn')?.setAttribute('aria-expanded', String(showSide));

  if (showSide) {
    side = ensureComposerSidePanel();
    var refreshSide = refreshContent || side.hidden || side._fpComposerRef !== composer;
    side._fpComposerRef = composer;
    side.classList.toggle('is-overlay', Boolean(layout.overlay));
    side.classList.toggle('is-collapsed', !composerPreviewExpanded);
    var collapse = side.querySelector('[data-fp-preview-collapse]');
    collapse.textContent = composerPreviewExpanded ? '▾' : '▴';
    collapse.setAttribute('aria-label', composerPreviewExpanded ? 'Свернуть Студию' : 'Развернуть Студию');
    collapse.setAttribute('aria-expanded', String(composerPreviewExpanded));
    side.querySelector('[data-cs-flip]').hidden = !layout.canFlip;
    var aboveToggle = side.querySelector('[data-cs-above-toggle]');
    aboveToggle.hidden = !canShowAbove;
    aboveToggle.setAttribute('aria-expanded', String(showAbove));
    positionComposerPanel(side, layout);
    side.hidden = false;
    if (refreshSide) {
      updateComposerPreview(side, active);
      syncComposerAutoGradToolbarBtn(side);
    }
  } else if (side) {
    side.hidden = true;
  }

  if (showAbove) {
    above = ensureTopicPreviewAbove();
    var refreshAbove = refreshContent || above.hidden || above._fpComposerRef !== composer;
    above._fpComposerRef = composer;
    above.classList.toggle('is-collapsed', !topicPreviewAboveExpanded);
    var collapseAbove = above.querySelector('[data-fp-above-collapse]');
    collapseAbove.textContent = topicPreviewAboveExpanded ? '▾' : '▴';
    collapseAbove.setAttribute('aria-expanded', String(topicPreviewAboveExpanded));
    positionComposerPanel(above, layout.above);
    above.hidden = false;
    if (refreshAbove) updateComposerPreview(above, active);
  } else if (above) {
    above.hidden = true;
  }
}

function syncComposerFloatingPositions(event) {
  if (event?.type === 'transitionend' && event.target !== observedComposer) return;
  if (observedComposer) {
    syncComposerPanels(findActiveAnyComposer(), Boolean(isForumPlusActive() && settings.ui.composerPreviewEnabled), false);
  }
}

function syncComposerHelpers() {
  syncComposerOpenClass();
  document.querySelectorAll('.fp-composer-bar[data-fp-composer-helper]').forEach(function (oldEl) { oldEl.remove(); });
  syncComposerLayoutTools();
  ensureComposerAutoGradSubmitHooks();

  var enabled = Boolean(isForumPlusActive() && settings.ui.composerPreviewEnabled);
  var active = enabled ? findActiveAnyComposer() : null;
  var composer = active?.composer || null;
  if (observedComposer !== composer) {
    composerResizeObserver.disconnect();
    observedComposer?.removeEventListener('transitionend', syncComposerFloatingPositions);
    observedComposer = composer;
    if (composer) {
      composerResizeObserver.observe(composer);
      composer.addEventListener('transitionend', syncComposerFloatingPositions);
    }
  }
  if (active) {
    bindComposerFieldSync(active.textarea, true);
    bindComposerFieldSync(active.titleInput, false);
  }
  syncComposerPanels(active, enabled, true);
}

syncComposerHelpersHook = syncComposerHelpers;

if (!window.__FORUM_PLUS_COMPOSER_HOOKED) {
  window.__FORUM_PLUS_COMPOSER_HOOKED = true;
  document.addEventListener('focusin', function (e) {
    var t = e.target;
    if (t && t.matches && t.matches('.Composer input, .Composer textarea, .TextEditor textarea, textarea.TextEditor-editor, textarea.Composer-flexible')) {
      syncComposerHelpers();
    }
  }, true);
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t && t.matches && t.matches('.Composer input, .Composer textarea, .TextEditor textarea, textarea.TextEditor-editor, textarea.Composer-flexible')) {
      if (boundComposerFields.has(t)) return;
      scheduleComposerInputSync(t, false);
    }
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      var studio = document.getElementById('forumplus-composer-side');
      var overlayOwnsFocus = studio?.classList.contains('is-overlay') && studio._fpComposerRef?.contains(e.target);
      if (studio && !studio.hidden && (studio.contains(e.target) || overlayOwnsFocus)) {
        e.preventDefault();
        e.stopPropagation();
        var more = studio.querySelector('[data-cs-more]');
        if (more.getAttribute('aria-expanded') === 'true') {
          setComposerMoreOpen(studio, false);
          more.focus({ preventScroll: true });
        } else {
          closeComposerStudio(studio);
        }
      }
      return;
    }
    if (!isForumPlusActive() || !settings.ui.composerLayoutFixEnabled) return;
    var isAltR = e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey &&
      (e.code === 'KeyR' || (e.key && e.key.toLowerCase() === 'r'));
    var isCtrlShiftL = (e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey &&
      (e.code === 'KeyL' || (e.key && e.key.toLowerCase() === 'l'));
    if (!isAltR && !isCtrlShiftL) return;
    var t = e.target;
    if (!t || !t.matches || !t.matches('.Composer textarea, .Composer input[type="text"], .TextEditor textarea, textarea.TextEditor-editor, textarea.Composer-flexible')) {
      return;
    }
    if (t.closest('#exbo-qr-theme-panel, #forumplus-bookmarks-feed-modal, #forumplus-font-catalog-modal, #forumplus-note-popover, #forumplus-composer-side')) {
      return;
    }
    var comp = t.closest('.Composer') || t.closest('.TextEditor');
    var btn = comp ? comp.querySelector('.fp-composer-layout-btn') : null;
    if (fixComposerFieldLayout(t, btn)) {
      e.preventDefault();
      e.stopPropagation();
      syncComposerHelpers();
    }
  }, true);
  window.addEventListener('resize', syncComposerFloatingPositions, { passive: true });
  window.addEventListener('scroll', syncComposerFloatingPositions, { passive: true });
}
