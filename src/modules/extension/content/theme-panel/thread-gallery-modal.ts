// @ts-nocheck
// Окно галереи вложений темы (`openThreadGalleryModal`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// #72 Thread Attachment Gallery Modal
var galSubEl = galleryModal.querySelector('[data-gal-sub]');
var galProgressEl = galleryModal.querySelector('[data-gal-progress]');
var galRetryBtn = galleryModal.querySelector('[data-gal-retry]');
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
var galleryRefreshTimer = 0;
var galleryRenderedItems = null;
var galleryCards = new Map();
var galleryLightboxItems = null;

function galleryImageKey(item) {
  return item.postNumber + '|' + (item.thumbSrc || item.src);
}

function sameGalleryDetails(a, b) {
  return a.author === b.author && a.alt === b.alt && a.href === b.href;
}

// Данные из DOM и ответа форума для одной миниатюры могут отличаться.
function syncGalleryCard(entry, item, idx) {
  var previous = entry.item;
  if (!previous || previous.alt !== item.alt || (!item.alt && entry.index !== idx)) {
    entry.thumb.title = item.alt || ('Открыть изображение #' + (idx + 1));
    entry.image.alt = item.alt || ('Изображение #' + (idx + 1));
  }
  if (!previous || previous.author !== item.author) entry.author.textContent = '@' + item.author;
  if (item.href && previous?.href !== item.href) {
    if (!entry.original) {
      entry.original = document.createElement('a');
      entry.original.target = '_blank';
      entry.original.rel = 'noopener noreferrer';
      entry.original.textContent = 'Оригинал ↗';
      entry.actions.appendChild(entry.original);
    }
    entry.original.href = item.href;
  } else if (!item.href && entry.original) {
    entry.original.remove();
    entry.original = null;
  }
  entry.item = item;
  entry.index = idx;
}

function threadGalleryLightboxItems() {
  return galleryItemsList.map(function (item) {
    return Object.assign({}, item, {
      kind: 'image',
      src: item.href && core.isDirectImageUrl?.(item.href) ? item.href : item.src,
      thumbSrc: item.src
    });
  });
}

function jumpToGalleryPost(item) {
  if (!item) return;
  closeThreadGalleryModal();
  var id = getCurrentThreadInfo()?.key;
  if (item.discussionId && String(item.discussionId) !== id) {
    if (/^\d+$/.test(item.discussionId) && Number.isSafeInteger(item.postNumber) && item.postNumber > 0) {
      window.location.assign('/d/' + item.discussionId + '/' + item.postNumber);
    }
    return;
  }
  if (id && opOnlyThreadKey === id && String(item.author || '').toLowerCase() !== detectOpUsername(id)) {
    opOnlyThreadKey = '';
    applyOpOnlyFilterClasses(document.querySelector('.PostStream'), false, '');
    syncDiscussionHeroBar(false);
  }
  jumpToIndexedThreadPost(id, item);
}

function renderThreadGalleryModal() {
  if (!galGridEl || !galStageEl) return;
  var index = galleryThreadIndex;
  var waiting = index?.retryAt > Date.now();
  var loading = Boolean(index?.pending || waiting);
  var knownTotal = index?.total > index?.scanned;
  galProgressEl.hidden = !loading;
  if (loading && knownTotal) {
    var percent = Math.floor(index.scanned / index.total * 100);
    galProgressEl.setAttribute('aria-valuenow', String(percent));
    galProgressEl.style.setProperty('--fp-gal-loaded', percent + '%');
  } else {
    galProgressEl.removeAttribute('aria-valuenow');
    galProgressEl.style.removeProperty('--fp-gal-loaded');
  }
  galRetryBtn.hidden = !index?.error || loading;
  if (galSubEl) {
    var status = 'Найдено изображений: ' + galleryItemsList.length;
    if (waiting) status += index.rateLimited
      ? ' · Форум ограничил запросы. Загрузка продолжится автоматически.'
      : ' · Восстанавливаем загрузку…';
    else if (index?.error) status += ' · Загрузка прервалась.';
    else if (loading && index.done) status += ' · Ищем новые изображения…';
    else if (loading) status += ' · Проверено сообщений: ' + index.scanned + (knownTotal ? ' из ' + index.total : '');
    else if (galleryItemsList.length) status += ' · Кликните по картинке для увеличения';
    if (galSubEl.textContent !== status) galSubEl.textContent = status;
  }

  if (galleryActiveIdx >= 0 && galleryItemsList[galleryActiveIdx]) {
    var cur = galleryItemsList[galleryActiveIdx];
    galGridEl.hidden = true;
    galStageEl.hidden = false;
    if (galStageImg) {
      if (galStageImg.getAttribute('src') !== cur.src) galStageImg.src = cur.src;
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
  if (galleryRenderedItems === galleryItemsList && galleryItemsList.length) return;
  galleryRenderedItems = galleryItemsList;
  if (!galleryItemsList.length) {
    galleryCards.clear();
    galGridEl.innerHTML = '';
    var emptyGal = document.createElement('div');
    emptyGal.style.cssText = 'grid-column:1/-1;padding:28px;text-align:center;color:var(--fp-ext-muted);';
    emptyGal.textContent = loading ? 'Ищем изображения по теме…'
      : (index?.error ? 'Доступные изображения пока не найдены.' : 'В теме нет изображений.');
    galGridEl.appendChild(emptyGal);
    return;
  }

  // Pages arrive in front of already visible images too. Keep their thumbnails and focus.
  if (!galleryCards.size) galGridEl.innerHTML = '';
  var remaining = new Set(galleryItemsList.map(galleryImageKey));
  galleryCards.forEach(function (entry, key) {
    if (remaining.has(key)) return;
    entry.node.remove();
    galleryCards.delete(key);
  });
  galleryItemsList.forEach(function (item, idx) {
    var key = galleryImageKey(item);
    var entry = galleryCards.get(key);
    if (entry) {
      syncGalleryCard(entry, item, idx);
      if (galGridEl.children[idx] !== entry.node) {
        galGridEl.insertBefore(entry.node, galGridEl.children[idx] || null);
      }
      return;
    }
    var card = document.createElement('div');
    card.className = 'fp-gal-card';

    var thumbBtn = document.createElement('button');
    thumbBtn.type = 'button';
    thumbBtn.className = 'fp-gal-thumb-btn';
    var img = document.createElement('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.src = item.src;
    thumbBtn.appendChild(img);
    thumbBtn.addEventListener('click', function () {
      if (settings.ui.mediaLightboxEnabled !== false && typeof openMediaLightboxHook === 'function') {
        openMediaLightboxHook(threadGalleryLightboxItems(), entry.index);
        galleryLightboxItems = mlbItems;
        return;
      }
      galleryActiveIdx = entry.index;
      renderThreadGalleryModal();
    });

    var meta = document.createElement('div');
    meta.className = 'fp-gal-meta';
    var au = document.createElement('span');
    au.className = 'fp-gal-author';
    var num = document.createElement('span');
    num.textContent = '#' + item.postNumber;
    meta.append(au, num);

    var acts = document.createElement('div');
    acts.className = 'fp-gal-actions';
    var jump = document.createElement('button');
    jump.type = 'button';
    jump.textContent = 'Пост #' + item.postNumber;
    jump.addEventListener('click', function () {
      jumpToGalleryPost(galleryItemsList[entry.index]);
    });
    acts.appendChild(jump);
    entry = { node: card, thumb: thumbBtn, image: img, author: au, actions: acts };
    syncGalleryCard(entry, item, idx);
    galleryCards.set(key, entry);

    card.append(thumbBtn, meta, acts);
    if (galGridEl.children[idx]) galGridEl.insertBefore(card, galGridEl.children[idx]);
    else galGridEl.appendChild(card);
  });
}

function openThreadGalleryModal(items, index) {
  applyExtensionThemeAttrs();
  galleryThreadIndex = index || null;
  if (index) index.galleryOpen = true;
  galleryItemsList = Array.isArray(items) ? items : [];
  galleryActiveIdx = -1;
  galleryModal.hidden = false;
  if (index) refreshOpenThreadGallery(index);
  else renderThreadGalleryModal();
}

function updateThreadGalleryIndex(index) {
  if (document.hidden || galleryModal.hidden || galleryThreadIndex !== index) return;
  var images = threadGalleryImages(index);
  if (images.length !== galleryItemsList.length || images.some(function (item, i) {
    return galleryImageKey(item) !== galleryImageKey(galleryItemsList[i]) || !sameGalleryDetails(item, galleryItemsList[i]);
  })) {
    var current = galleryItemsList[galleryActiveIdx];
    galleryItemsList = images;
    if (current) {
      galleryActiveIdx = images.findIndex(function (item) { return galleryImageKey(item) === galleryImageKey(current); });
    }
    var activeMedia = !mediaLightbox.hidden && galleryLightboxItems === mlbItems && mlbItems[mlbIndex];
    if (activeMedia) {
      var updated = threadGalleryLightboxItems();
      var position = updated.findIndex(function (item) { return galleryImageKey(item) === galleryImageKey(activeMedia); });
      if (position !== -1) {
        mlbIndex = position;
        mlbItems = galleryLightboxItems = updated;
        if (!sameGalleryDetails(activeMedia, updated[position])) {
          renderMlbItem();
        } else {
          syncMlbNavigation();
          renderMlbStrip();
        }
      }
    }
  }
  renderThreadGalleryModal();
}

async function refreshOpenThreadGallery(index) {
  if (galleryThreadIndex !== index || !isThreadPostIndexCurrent(index)) return;
  window.clearTimeout(galleryRefreshTimer);
  if (document.hidden) return;
  if (index.pending || index.retryAt > Date.now()) updateThreadGalleryIndex(index);
  await loadThreadPostIndex(index, true);
  if (galleryThreadIndex === index && !document.hidden && (!index.error || index.retryAt)) {
    window.clearTimeout(galleryRefreshTimer);
    var delay = index.retryAt ? Math.max(0, index.retryAt - Date.now()) : 30000;
    galleryRefreshTimer = window.setTimeout(function () { refreshOpenThreadGallery(index); }, Math.min(delay, 2147483647));
  }
}

function closeThreadGalleryModal() {
  galleryModal.hidden = true;
  if (galleryThreadIndex) galleryThreadIndex.galleryOpen = false;
  galleryThreadIndex = null;
  galleryLightboxItems = null;
  galleryItemsList = [];
  galleryRenderedItems = null;
  galleryCards.clear();
  galGridEl.innerHTML = '';
  galStageImg.removeAttribute('src');
  galOrigLink.removeAttribute('href');
  galleryActiveIdx = -1;
  window.clearTimeout(galleryRefreshTimer);
}

openThreadGalleryHook = openThreadGalleryModal;
syncThreadGalleryHook = function (index, refresh) {
  if (refresh) refreshOpenThreadGallery(index);
  else updateThreadGalleryIndex(index);
};

document.addEventListener('fpp-qr:route-change', function () {
  if (galleryThreadIndex && !isThreadPostIndexCurrent(galleryThreadIndex)) closeThreadGalleryModal();
});
document.addEventListener('visibilitychange', function () {
  if (galleryThreadIndex) refreshOpenThreadGallery(galleryThreadIndex);
});
galRetryBtn.addEventListener('click', function () {
  if (galleryThreadIndex) {
    galCloseBtn.focus();
    galleryThreadIndex.interruptions = 0;
    refreshOpenThreadGallery(galleryThreadIndex);
  }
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
