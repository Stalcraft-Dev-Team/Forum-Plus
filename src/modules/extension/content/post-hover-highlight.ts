// @ts-nocheck
// Подсветка поста под курсором (`updateHoveredPostHighlight`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function clearHoveredPostHighlight() {
  if (highlightedItemEl) {
    highlightedItemEl.classList.remove('exbo-qr-hovered-post');
    highlightedItemEl = null;
  }
}

function resolveHoveredPostItem(target) {
  var el = target && target.nodeType === 3 ? target.parentElement : target;
  if (!el || typeof el.closest !== 'function') {
    return null;
  }
  var itemEl = el.closest('.PostStream-item[data-id][data-type="comment"]');
  if (itemEl && !itemEl.querySelector('.ReplyPlaceholder')) {
    return itemEl;
  }
  var fallbackItem = el.closest('.PostStream-item');
  if (fallbackItem && fallbackItem.querySelector('.CommentPost') && !fallbackItem.querySelector('.ReplyPlaceholder')) {
    return fallbackItem;
  }
  return null;
}

function updateHoveredPostHighlight(itemEl) {
  var ui = settings.ui;
  if (!isForumPlusActive() || !ui.hoverHighlight) {
    clearHoveredPostHighlight();
    return;
  }
  if (highlightedItemEl === itemEl) {
    return;
  }
  clearHoveredPostHighlight();
  if (itemEl && document.contains(itemEl)) {
    itemEl.classList.add('exbo-qr-hovered-post');
    highlightedItemEl = itemEl;
  }
}
