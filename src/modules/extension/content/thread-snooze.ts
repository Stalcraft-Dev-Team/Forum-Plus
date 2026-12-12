// @ts-nocheck
// Временное скрытие тем на 7 и 30 дней (`initThreadSnoozes`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var threadSnoozePrefix = 'forumPlusThreadSnooze:';
var threadSnoozes = new Map();
var threadSnoozeTimer;
var threadSnoozeOptions = [[7, 'Скрыть тред на неделю'], [30, 'Скрыть тред на месяц']];

function snoozeDiscussion(key, days) {
  if (!key || !isForumPlusActive() || !settings.ui.threadSnoozeEnabled) return;
  // A separate storage key per discussion keeps simultaneous hides in different tabs independent.
  void saveThreadSnooze(threadSnoozePrefix + key, Date.now() + days * 86400000);
}

function saveThreadSnooze(storageKey, expiresAt) {
  function save() {
    return safeStorageSet({ [storageKey]: expiresAt }, 'local');
  }
  if (!navigator.locks) return save();
  return navigator.locks.request(threadSnoozePrefix, save).catch(showStorageUnavailable);
}

function pruneExpiredThreadSnoozes(keys) {
  if (!keys.length || !navigator.locks) return;
  // Use the same lock as writes so another tab cannot renew a hide during cleanup.
  return navigator.locks.request(threadSnoozePrefix, async function () {
    var storage = getExtensionStorage('local');
    if (!storage) return;
    var saved = await storage.get(keys);
    var now = Date.now();
    var expired = keys.filter(function (key) {
      return Number.isFinite(saved[key]) && saved[key] <= now;
    });
    if (expired.length) await storage.remove(expired);
  }).catch(showStorageUnavailable);
}

function updateThreadSnooze(storageKey, expiresAt, expiredKeys) {
  var previous = threadSnoozes.get(storageKey);
  if (Number.isFinite(expiresAt) && expiresAt > Date.now()) {
    threadSnoozes.set(storageKey, expiresAt);
    return previous !== expiresAt;
  }
  if (Number.isFinite(expiresAt)) expiredKeys.push(storageKey);
  return threadSnoozes.delete(storageKey);
}

function refreshThreadSnoozes() {
  clearTimeout(threadSnoozeTimer);
  var now = Date.now();
  var nextExpiry = Infinity;
  var expiredKeys = [];
  threadSnoozes.forEach(function (expiresAt, storageKey) {
    if (expiresAt <= now) {
      expiredKeys.push(storageKey);
      threadSnoozes.delete(storageKey);
    } else {
      nextExpiry = Math.min(nextExpiry, expiresAt);
    }
  });
  void pruneExpiredThreadSnoozes(expiredKeys);
  if (Number.isFinite(nextExpiry)) {
    // A 30-day hide can exceed the browser's maximum timeout.
    threadSnoozeTimer = setTimeout(refreshThreadSnoozes, Math.min(nextExpiry - now, 2147483647));
  }
  schedulePostEnhancements(false);
}

async function initThreadSnoozes() {
  var changedDuringLoad = new Set();
  function onSnoozeChange(changes, area) {
    if (area !== 'local') return;
    var changed = false;
    var expiredKeys = [];
    Object.keys(changes).forEach(function (storageKey) {
      if (!storageKey.startsWith(threadSnoozePrefix)) return;
      if (changedDuringLoad) changedDuringLoad.add(storageKey);
      if (updateThreadSnooze(storageKey, changes[storageKey].newValue, expiredKeys)) changed = true;
    });
    void pruneExpiredThreadSnoozes(expiredKeys);
    if (changed) refreshThreadSnoozes();
  }
  try {
    var storage = getExtensionStorage('local');
    if (!storage) return;
    chrome.storage.onChanged.addListener(onSnoozeChange);
    var keys = typeof storage.getKeys === 'function'
      ? (await storage.getKeys()).filter(function (key) { return key.startsWith(threadSnoozePrefix); })
      : null;
    var saved = await safeStorageGet(keys, 'local');
    var expiredKeys = [];
    Object.keys(saved || {}).forEach(function (key) {
      if (key.startsWith(threadSnoozePrefix) && !changedDuringLoad.has(key)) {
        updateThreadSnooze(key, saved[key], expiredKeys);
      }
    });
    if (threadSnoozes.size) refreshThreadSnoozes();
    await pruneExpiredThreadSnoozes(expiredKeys);
  } catch (_error) {
    showStorageUnavailable();
  } finally {
    changedDuringLoad = null;
  }
}

function syncThreadSnoozeMenu(item, enabled) {
  var menu = item.querySelector(':scope > .DiscussionListItem-controls > .Dropdown-menu');
  if (!menu) return;
  var actions = menu.querySelectorAll(':scope > .fp-thread-snooze-action');
  if (!enabled) {
    actions.forEach(function (action) { action.remove(); });
    return;
  }
  if (actions.length) return;

  threadSnoozeOptions.forEach(function (option) {
    var action = document.createElement('li');
    action.className = 'fp-thread-snooze-action';
    var control = document.createElement('a');
    control.className = 'hasIcon';
    control.href = '#';
    control.setAttribute('role', 'button');
    var icon = document.createElement('i');
    icon.className = 'icon fas fa-clock Button-icon';
    icon.setAttribute('aria-hidden', 'true');
    control.append(icon, option[1]);
    control.addEventListener('keydown', function (event) {
      if (event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      control.click();
    });
    control.addEventListener('click', function (event) {
      event.preventDefault();
      var rowId = (item.closest('.DiscussionList-discussions > li') || item).getAttribute('data-id');
      var meta = rowId ? null : getFeedItemMeta(item);
      snoozeDiscussion(rowId || (meta && meta.key), option[0]);
    });
    action.append(control);
    menu.append(action);
  });
}
