// @ts-nocheck
// Редактор профиля: сброс, закрытие по фону, клавиши.
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var peResetBtn = profileEditorModal.querySelector('[data-pe-reset]');
if (peResetBtn) {
  peResetBtn.addEventListener('click', function () {
    profileDraft = core.normalizeProfileCustomization(null);
    syncProfileEditorFieldsFromDraft();
    setProfileEditorStatus('Настройки профиля сброшены.', false);
  });
}

var peCloseBtn = profileEditorModal.querySelector('[data-pe-close]');
if (peCloseBtn) {
  peCloseBtn.addEventListener('click', closeProfileEditorModal);
}
var peBackdropPointerDown = false;
profileEditorModal.addEventListener('pointerdown', function (e) {
  peBackdropPointerDown = (e.target === profileEditorModal);
});
profileEditorModal.addEventListener('click', function (e) {
  var startedOnBackdrop = peBackdropPointerDown;
  peBackdropPointerDown = false;
  if (startedOnBackdrop && e.target === profileEditorModal) {
    closeProfileEditorModal();
  }
});

document.addEventListener('keydown', function (e) {
  var mlbOpenEl = document.getElementById('forumplus-media-lightbox');
  if ((mlbOpenEl && !mlbOpenEl.hidden) || galleryModal.hidden || galleryActiveIdx < 0 || !galleryItemsList.length) return;
  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    galleryActiveIdx = (galleryActiveIdx - 1 + galleryItemsList.length) % galleryItemsList.length;
    renderThreadGalleryModal();
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    galleryActiveIdx = (galleryActiveIdx + 1) % galleryItemsList.length;
    renderThreadGalleryModal();
  }
});
