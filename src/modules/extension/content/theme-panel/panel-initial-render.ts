// @ts-nocheck
// Первичная отрисовка панели и закрытие по клику вне панели.
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

renderColorControls();
renderBuiltins();
refreshPresets();
syncUiControls();
syncGradientControls();
switchTab(tabOrder[0]);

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
  if (!target || typeof target.closest !== 'function' || target.closest('#fp-7tv-intro')) {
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
