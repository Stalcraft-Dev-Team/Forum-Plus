    var compactActive = Boolean(isForumPlusActive() && settings.ui.compactFeedEnabled);
    compactBtn.classList.toggle('is-active', compactActive);
    compactBtn.setAttribute('aria-pressed', String(compactActive));
    compactBtn.textContent = compactActive ? 'Компакт: вкл' : 'Компакт';
  }

  var threadSnoozePrefix = 'forumPlusThreadSnooze:';
  var threadSnoozes = new Map();
  var threadSnoozeTimer;

  function updateThreadSnooze(storageKey, expiresAt) {
    var previous = threadSnoozes.get(storageKey);
    if (Number.isFinite(expiresAt) && expiresAt > Date.now()) {
      threadSnoozes.set(storageKey, expiresAt);
      return previous !== expiresAt;
    }
    return threadSnoozes.delete(storageKey);
  }

  function refreshThreadSnoozes() {
    clearTimeout(threadSnoozeTimer);
    var now = Date.now();
    var nextExpiry = Infinity;
    threadSnoozes.forEach(function (expiresAt, storageKey) {
      if (expiresAt <= now) threadSnoozes.delete(storageKey);
      else nextExpiry = Math.min(nextExpiry, expiresAt);
    });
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
      Object.keys(changes).forEach(function (storageKey) {
        if (!storageKey.startsWith(threadSnoozePrefix)) return;
        if (changedDuringLoad) changedDuringLoad.add(storageKey);
        if (updateThreadSnooze(storageKey, changes[storageKey].newValue)) changed = true;
      });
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
      Object.keys(saved || {}).forEach(function (key) {
        if (key.startsWith(threadSnoozePrefix) && !changedDuringLoad.has(key)) {
          updateThreadSnooze(key, saved[key]);
        }
      });
      if (threadSnoozes.size) refreshThreadSnoozes();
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

    [[7, 'Скрыть тред на неделю'], [30, 'Скрыть тред на месяц']].forEach(function (option) {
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
        var key = rowId || (meta && meta.key);
        if (!key || !isForumPlusActive() || !settings.ui.threadSnoozeEnabled) return;
        // A separate storage key per discussion keeps simultaneous hides in different tabs independent.
        var expiresAt = Date.now() + option[0] * 86400000;
        void safeStorageSet({ [threadSnoozePrefix + key]: expiresAt }, 'local');
      });
      action.append(control);
    menu.append(action);
    });
  }

