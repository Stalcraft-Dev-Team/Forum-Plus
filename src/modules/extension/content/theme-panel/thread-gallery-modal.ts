// @ts-nocheck
// Окно галереи вложений темы (`openThreadGalleryModal`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// #72 Thread Attachment Gallery Modal
var galSubEl = galleryModal.querySelector('[data-gal-sub]');
var galCloseBtn = galleryModal.querySelector('[data-gal-close]');
var galGridEl = galleryModal.querySelector('[data-gal-grid]');
var galStageEl = galleryModal.querySelector('[data-gal-stage]');
var galStageImg = galleryModal.querySelector('[data-gal-stage-img]');
var galStageMeta = galleryModal.querySelector('[data-gal-stage-meta]');
var galBackBtn = galleryModal.querySelector('[data-gal-back]');
var galPrevBtn = galleryModal.querySelector('[data-gal-prev]');
var galNextBtn = galleryModal.querySelector('[data-gal-next]');
var galJumpBtn = galleryModal.querySelector('[data-gal-jump]');
var galOrigLink = galleryModal.querySelector('[data-gal-orig]');
var galleryItemsList = [];
var galleryActiveIdx = -1;
var galleryThreadIndex = null;

function jumpToGalleryPost(item) {
  if (!item) return;
  closeThreadGalleryModal();
  var id = getCurrentThreadInfo()?.key;
  if (id && opOnlyThreadKey === id && String(item.author || '').toLowerCase() !== detectOpUsername(id)) {
    opOnlyThreadKey = '';
    applyOpOnlyFilterClasses(document.querySelector('.PostStream'), false, '');
    syncDiscussionHeroBar(false);
  }
  jumpToIndexedThreadPost(id, item);
}

function renderThreadGalleryModal() {
  if (!galGridEl || !galStageEl) return;
  if (galSubEl) {
    var status = 'Найдено изображений: ' + galleryItemsList.length;
    if (galleryThreadIndex?.error) status += ' · Загрузка прервалась. Откройте галерею снова, чтобы продолжить.';
    else if (galleryThreadIndex && !galleryThreadIndex.done) status += ' · Проверено сообщений: ' + galleryThreadIndex.scanned;
    else if (galleryItemsList.length) status += ' · Кликните по картинке для увеличения';
    galSubEl.textContent = status;
  }

  if (galleryActiveIdx >= 0 && galleryItemsList[galleryActiveIdx]) {
    var cur = galleryItemsList[galleryActiveIdx];
    galGridEl.hidden = true;
    galStageEl.hidden = false;
    if (galStageImg) {
      galStageImg.src = cur.src;
      galStageImg.alt = cur.alt || ('Изображение #' + (galleryActiveIdx + 1));
    }
    if (galStageMeta) {
      galStageMeta.textContent = (galleryActiveIdx + 1) + ' / ' + galleryItemsList.length + ' · @' + cur.author + ' · #' + cur.postNumber;
    }
    if (galPrevBtn) galPrevBtn.disabled = galleryItemsList.length <= 1;
    if (galNextBtn) galNextBtn.disabled = galleryItemsList.length <= 1;
    if (galJumpBtn) {
      galJumpBtn.textContent = 'К посту #' + cur.postNumber;
    }
    if (galOrigLink) {
      if (cur.href) {
        galOrigLink.href = cur.href;
        galOrigLink.hidden = false;
      } else {
        galOrigLink.removeAttribute('href');
        galOrigLink.hidden = true;
      }
    }
    return;
  }

  galStageEl.hidden = true;
  galGridEl.hidden = false;
  galGridEl.innerHTML = '';
  if (!galleryItemsList.length) {
    var emptyGal = document.createElement('div');
    emptyGal.style.cssText = 'grid-column:1/-1;padding:28px;text-align:center;color:var(--fp-ext-muted);';
    emptyGal.textContent = galleryThreadIndex && !galleryThreadIndex.done
      ? (galleryThreadIndex.error ? 'Доступные изображения пока не найдены.' : 'Ищем изображения по всей теме…')
      : 'В теме нет изображений.';
    galGridEl.appendChild(emptyGal);
    return;
  }

  galleryItemsList.forEach(function (item, idx) {
    var card = document.createElement('div');
    card.className = 'fp-gal-card';

    var thumbBtn = document.createElement('button');
    thumbBtn.type = 'button';
    thumbBtn.className = 'fp-gal-thumb-btn';
    thumbBtn.title = item.alt || ('Открыть изображение #' + (idx + 1));
    var img = document.createElement('img');
    img.src = item.src;
    img.alt = item.alt || ('Изображение #' + (idx + 1));
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    thumbBtn.appendChild(img);
    thumbBtn.addEventListener('click', function () {
      if (settings.ui.mediaLightboxEnabled !== false && typeof openMediaLightboxHook === 'function') {
        var lbList = galleryItemsList.map(function (it) {
          return {
            kind: 'image',
            src: it.href && typeof core.isDirectImageUrl === 'function' && core.isDirectImageUrl(it.href) ? it.href : it.src,
            thumbSrc: it.src,
            href: it.href,
            postId: it.postId,
            postNumber: it.postNumber,
            author: it.author,
            alt: it.alt
          };
        });
        openMediaLightboxHook(lbList, idx);
        return;
      }
      galleryActiveIdx = idx;
      renderThreadGalleryModal();
    });

    var meta = document.createElement('div');
    meta.className = 'fp-gal-meta';
    var au = document.createElement('span');
    au.className = 'fp-gal-author';
    au.textContent = '@' + item.author;
    var num = document.createElement('span');
    num.textContent = '#' + item.postNumber;
    meta.append(au, num);

    var acts = document.createElement('div');
    acts.className = 'fp-gal-actions';
    var jump = document.createElement('button');
    jump.type = 'button';
    jump.textContent = 'Пост #' + item.postNumber;
    jump.addEventListener('click', function () {
      jumpToGalleryPost(item);
    });
    acts.appendChild(jump);
    if (item.href) {
      var orig = document.createElement('a');
      orig.href = item.href;
      orig.target = '_blank';
      orig.rel = 'noopener noreferrer';
      orig.textContent = 'Оригинал ↗';
      acts.appendChild(orig);
    }

    card.append(thumbBtn, meta, acts);
    galGridEl.appendChild(card);
  });
}

function openThreadGalleryModal(items, index) {
  applyExtensionThemeAttrs();
  galleryThreadIndex = index || null;
  galleryItemsList = Array.isArray(items) ? items : [];
  galleryActiveIdx = -1;
  renderThreadGalleryModal();
  galleryModal.hidden = false;
}

function updateThreadGalleryIndex(index) {
  if (galleryModal.hidden || galleryThreadIndex !== index) return;
  var current = galleryItemsList[galleryActiveIdx];
  galleryItemsList = threadGalleryImages(index);
  if (current) {
    galleryActiveIdx = galleryItemsList.findIndex(function (item) {
      return item.postNumber === current.postNumber && item.src === current.src;
    });
  }
  renderThreadGalleryModal();
}

function closeThreadGalleryModal() {
  galleryModal.hidden = true;
  galleryThreadIndex = null;
  galleryActiveIdx = -1;
}

openThreadGalleryHook = openThreadGalleryModal;

document.addEventListener('fpp-qr:route-change', function () {
  if (galleryThreadIndex && !isThreadPostIndexCurrent(galleryThreadIndex)) closeThreadGalleryModal();
});
if (galCloseBtn) galCloseBtn.addEventListener('click', closeThreadGalleryModal);
if (galBackBtn) {
  galBackBtn.addEventListener('click', function () {
    galleryActiveIdx = -1;
    renderThreadGalleryModal();
  });
}
if (galPrevBtn) {
  galPrevBtn.addEventListener('click', function () {
    if (!galleryItemsList.length) return;
    galleryActiveIdx = (galleryActiveIdx - 1 + galleryItemsList.length) % galleryItemsList.length;
    renderThreadGalleryModal();
  });
}
if (galNextBtn) {
  galNextBtn.addEventListener('click', function () {
    if (!galleryItemsList.length) return;
    galleryActiveIdx = (galleryActiveIdx + 1) % galleryItemsList.length;
    renderThreadGalleryModal();
  });
}
if (galJumpBtn) {
  galJumpBtn.addEventListener('click', function () {
    if (galleryActiveIdx >= 0 && galleryItemsList[galleryActiveIdx]) {
      jumpToGalleryPost(galleryItemsList[galleryActiveIdx]);
    }
  });
}
galleryModal.addEventListener('click', function (e) {
  if (e.target === galleryModal) {
    closeThreadGalleryModal();
  }
});
