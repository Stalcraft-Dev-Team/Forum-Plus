// @ts-nocheck
// Запуск: чтение настроек из `chrome.storage`, монтирование панели, слушатель `onChanged`.
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Set once the stored settings are in memory: after that a failed boot step must not reset them,
// otherwise the next save would overwrite the user's settings with defaults.
var bootSettingsLoaded = false;

function stopExpiredNewYearMode(ui) {
  if (ui?.newYearMode !== true || ui.newYearAutoStopJan11 === false) return false;
  var countdown = core.getNewYearCountdown();
  if (countdown.isHolidaySeason && countdown.remainingMs > 0) return false;
  ui.newYearMode = false;
  if (ui.extensionTheme === 'newyear') ui.extensionTheme = 'classic';
  return true;
}

async function restoreStartupSettings(localData, expired) {
  var initial = localData[SETTINGS_KEY];
  if ((settings.ui.cloudSyncEnabled || !initial) && await restoreCloudSettings(!initial, true)) return true;
  if (!expired || pendingLocalSettingsWrite) return false;
  // Автоотключение не является правкой пользователя. Не меняем ни возраст
  // локальной копии, ни метку её синхронизации, даже если облако недоступно.
  var current = (await safeStorageGet([SETTINGS_KEY], 'local'))?.[SETTINGS_KEY];
  if (current && !pendingLocalSettingsWrite && settingsStorageUpdatedAt === getSettingsStorageTimestamp(current) &&
      safeJsonSignature(current) === safeJsonSignature(initial)) {
    if (stopExpiredNewYearMode(current.ui)) {
      await safeStorageSet({ [SETTINGS_KEY]: current }, 'local', settingsStorageUpdatedAt, undefined, { autoStop: {} });
    }
  }
  return false;
}

// Две доставки sync могут ждать одну локальную блокировку. Читаем следующую
// копию после записи предыдущей, иначе проверка исходной метки отклонит её.
var cloudRestoreQueue = Promise.resolve();
function restoreCloudSettings(allowFreshRestore, onStartup) {
  var restoring = cloudRestoreQueue.then(function () {
    return applyCloudSettings(allowFreshRestore, onStartup);
  });
  cloudRestoreQueue = restoring.catch(function () { return false; });
  return restoring;
}

async function applyCloudSettings(allowFreshRestore, onStartup) {
  var keys = [SETTINGS_KEY, GRADIENT_KEY, PRESET_KEY];
  // Локальное согласие не меняет облачную метку времени. Пока ждали sync,
  // пользователь мог отозвать его, в том числе в другой вкладке.
  var cloud = await safeStorageGet(keys, 'sync');
  if (pendingSevenTvChoice) await pendingSevenTvChoice;
  // Музыка и автоотключение зимней темы не конкурируют с облаком. Если такая запись
  // началась во время чтения, берём её результат, не теряя событие sync.
  var localKeys = keys.concat(CLOUD_ACK_KEY);
  return safeStorageGet(localKeys, 'local').then(async function (local) {
    while (pendingLocalOnlyWrite) {
      await pendingLocalOnlyWrite;
      local = await safeStorageGet(localKeys, 'local');
    }
    if (!local) return false;
    var localSettings = local[SETTINGS_KEY];
    var pending = localSettings?.cloudWriteId && localSettings.cloudWriteId !== local[CLOUD_ACK_KEY];
    // У 1.0.8 ещё нет cloudWriteId. Если даже без локальных полей запись
    // превышает квоту, более новая облачная копия не содержит этих правок.
    var checkSize = localSettings?.ui?.cloudSyncEnabled && (!localSettings.cloudWriteId || (pending && onStartup));
    var tooLarge = checkSize && isCloudPayloadTooLarge(buildCloudSyncPayload(local), getExtensionStorage('sync'));
    if (pending || tooLarge) {
      if (onStartup && showCloudStatusHook) {
        showCloudStatusHook(tooLarge
          ? 'Есть несинхронизированные изменения. Превышен лимит синхронизации. Скачайте резервную копию перед уменьшением объёма данных.'
          : 'Есть несинхронизированные изменения. Повторите сохранение настроек.');
      }
      return false;
    }
    if (!cloud || !cloud[SETTINGS_KEY] || pendingLocalSettingsWrite ||
        getSettingsStorageTimestamp(localSettings) < settingsStorageUpdatedAt) return false;
    var cloudTimestamp = getSettingsStorageTimestamp(cloud[SETTINGS_KEY]);
    var next = core.normalizeSettings(cloud[SETTINGS_KEY]);
    if (!next.ui.cloudSyncEnabled) return false;
    if (localSettings || settingsStorageUpdatedAt) {
      if (!settings.ui.cloudSyncEnabled || (localSettings && !localSettings.ui?.cloudSyncEnabled) ||
          cloudTimestamp <= Math.max(getSettingsStorageTimestamp(localSettings), settingsStorageUpdatedAt)) return false;
    } else if (!allowFreshRestore) {
      return false;
    }

    var localUi = core.normalizeSettings(localSettings).ui;
    // У старых копий ещё есть локальные поля. До первого выбора берём значения по умолчанию.
    applyLocalUiForCloudRestore(next.ui, localUi);
    if (core.isLocalFontId(localUi.postFontFamily)) next.ui.postFontFamily = localUi.postFontFamily;
    if (!next.ui.bgImageUrl && localUi.bgImageUrl.indexOf('data:') === 0) {
      next.ui.bgImageUrl = localUi.bgImageUrl;
      next.ui.bgImageEnabled = localUi.bgImageEnabled;
    }
    next.enabled = true;
    stopExpiredNewYearMode(next.ui);
    var restored = { [SETTINGS_KEY]: next };
    if (cloud[GRADIENT_KEY]) restored[GRADIENT_KEY] = core.normalizeGradient(cloud[GRADIENT_KEY]);
    if (Array.isArray(cloud[PRESET_KEY])) restored[PRESET_KEY] = core.normalizePresetsArray(cloud[PRESET_KEY]);

    var restore = {
      fromTimestamp: getSettingsStorageTimestamp(localSettings),
      freshRestore: allowFreshRestore && !localSettings
    };
    var timestamp = settingsStorageUpdatedAt;
    var saving = safeStorageSet(restored, 'local', cloudTimestamp, undefined, restore);
    return saving.then(function (saved) {
      if (!saved) return false;
      if (restore.reconciled) return true;
      // Пока ждали блокировку, могло прийти запоздалое событие именно о той
      // локальной копии, которую мы уже прочитали и заменили под блокировкой.
      if (settingsStorageUpdatedAt !== timestamp &&
          (pendingLocalSettingsWrite || settingsStorageUpdatedAt > restore.fromTimestamp)) return false;
      settingsStorageUpdatedAt = cloudTimestamp;
      settings = next;
      if (restored[GRADIENT_KEY]) gradient = restored[GRADIENT_KEY];
      if (restored[PRESET_KEY]) replacePanelPresets(restored[PRESET_KEY]);
      confirmedPanelBase = capturePanelBase(settings);
      syncForumThemeRoot();
      if (typeof syncPanelUiAfterSyncHook === 'function') syncPanelUiAfterSyncHook();
      applyPostEnhancements(true);
      if (typeof syncProfileEnhancementsHook === 'function') syncProfileEnhancementsHook(true);
      return true;
    });
  });
}

// До монтирования панели её слушатель ещё не получает события другой
// вкладки. Не запускаем 7TV и не открываем обзор по устаревшему снимку.
async function readBootSettings(keys) {
  var storage = getExtensionStorage('local');
  if (!storage) return safeStorageGet(keys, 'local');
  var pending = new Map();
  function remember(changes, area) {
    if (area !== 'local') return;
    for (var key of keys) {
      if (changes[key]) pending.set(key, changes[key].newValue);
    }
  }
  var events;
  try {
    try {
      events = chrome.storage.onChanged;
      events?.addListener(remember);
    } catch (_error) { /* Контекст расширения мог закрыться. */ }
    var snapshot;
    try { snapshot = await storage.get(keys); } catch (_error) { /* Повторяем один раз. */ }
    // Уведомления могут относиться к более старым записям, чем сам снимок.
    // При повторном пересечении подтверждаем выбор, паузу и согласия чтением.
    if (!snapshot || pending.size) {
      pending.clear();
      snapshot = await safeStorageGet(keys, 'local');
    }
    function choiceChanged() {
      return pending.has(SETTINGS_KEY) || pending.has(GLOBAL_ENABLED_KEY) || pending.has(ONBOARDING_KEY);
    }
    if (snapshot && choiceChanged()) {
      pending.clear();
      snapshot = await safeStorageGet(keys, 'local');
      if (choiceChanged()) {
        showStorageUnavailable();
        return null;
      }
    }
    if (!snapshot) return null;
    pending.forEach(function (value, key) {
      if (value === undefined) delete snapshot[key];
      else snapshot[key] = value;
    });
    return snapshot;
  } finally {
    try { events?.removeListener(remember); } catch (_error) { /* Контекст закрыт. */ }
  }
}

// Fast non-blocking boot: apply local settings immediately without awaiting network/sync storage
readBootSettings([SETTINGS_KEY, GRADIENT_KEY, PRESET_KEY, ONBOARDING_KEY, THREADS_DATA_KEY, SEEN_BADGES_KEY, GLOBAL_ENABLED_KEY, USER_PROFILE_CACHE_KEY, COMPOSER_TEMPLATES_KEY]).then(function (localData) {
  var hasLocal = Boolean(localData && localData[SETTINGS_KEY]);
  // Пустая запись при первой установке и отказ чтения — разные состояния.
  globalEnabled = Boolean(localData && localData[GLOBAL_ENABLED_KEY] !== false);
  settings = core.normalizeSettings(localData && localData[SETTINGS_KEY]);
  settingsStorageUpdatedAt = getSettingsStorageTimestamp(localData && localData[SETTINGS_KEY]);
  settings.enabled = true;
  gradient = core.normalizeGradient(localData && localData[GRADIENT_KEY]);
  presets = core.normalizePresetsArray(localData && localData[PRESET_KEY]);
  confirmedPanelBase = capturePanelBase(settings);
  bootSettingsLoaded = true;
  userProfileCache = typeof core.pruneUserProfileCacheMap === 'function'
    ? core.pruneUserProfileCacheMap(localData && localData[USER_PROFILE_CACHE_KEY], Date.now())
    : {};
  composerTemplates = typeof core.normalizeComposerTemplates === 'function'
    ? core.normalizeComposerTemplates(localData && localData[COMPOSER_TEMPLATES_KEY])
    : [];
  var FP_OWN_ROOT_IDS = {
    'forumplus-bg-layer': 1, 'exbo-qr-theme-panel': 1, 'exbo-qr-theme-launch': 1,
    'forumplus-onboarding-overlay': 1, 'forumplus-tour-card': 1, 'forumplus-font-preview-popup': 1,
    'forumplus-font-catalog-modal': 1, 'forumplus-bookmarks-feed-modal': 1, 'forumplus-gallery-modal': 1,
    'forumplus-layout-editor-modal': 1, 'forumplus-profile-editor-modal': 1, 'forumplus-ny-snow': 1,
    'forumplus-ny-garland': 1, 'forumplus-ambient-canvas': 1, 'forumplus-liquid-glass': 1,
    'forumplus-aurora': 1, 'forumplus-hover-card': 1, 'forumplus-note-popover': 1,
    'forumplus-composer-side': 1, 'forumplus-topic-preview-above': 1, 'forumplus-plugin-side-panel': 1, 'forumplus-media-lightbox': 1, 'forumplus-composer-templates': 1
  };
  var FP_OWN_CHILD_CLASSES = [
    'fp-author-badge', 'fp-expand-post-btn', 'fp-expand-quote-btn', 'fp-user-note-badge', 'fp-user-note-btn',
    'fp-post-header-actions', 'fp-post-bookmark-btn', 'fp-post-shot-btn', 'fp-editor-tools',
    'fp-composer-layout-btn', 'fp-composer-side-launch-btn', 'fp-composer-templates-btn', 'fp-composer-side', 'fp-topic-preview-above',
    'fp-sidenav-toggle-item', 'fp-sidenav-toggle',
    'fp-new-bang', 'fp-inline-new-bang', 'fp-tab-bang', 'fp-thread-action-list', 'fp-hero-btn', 'fp-hero-chip',
    'fp-feed-toolbar', 'fp-feed-pinned-btn', 'fp-feed-toolbar-btn', 'fp-hot-flame',
    'fp-thread-age', 'fp-kw-hit', 'fp-profile-edit-btn', 'fp-profile-bg-layer',
    'fp-profile-banner', 'fp-profile-avatar-frame', 'fp-profile-status-row', 'fp-profile-status-pill',
    'fp-profile-links-bar', 'fp-profile-bio-chip', 'fp-profile-bio-warn', 'fp-profile-custom-avatar',
    'fp-profile-bg-img', 'fp-profile-bg-tint', 'fp-qr-bar', 'fp-post-avatar-host', 'fp-post-avatar-img',
    'fp-post-avatar-letter', 'fp-post-avatar-frame', 'fp-av-clip', 'fp-post-avatar-freeze',
    'fp-post-avatar-native-freeze', 'fp-profile-copy-btn', 'fp-media-pop-btn', 'fp-media-pop-wrap',
    'fp-dev-badge', 'fp-dev-badge-item', 'fp-dev-badges-host', 'fp-author-meta-slot', 'fp-post-expand-slot',
    'fp-quote-expand-slot', 'fp-dev-tooltip', 'item-exbo-qr', 'item-exbo-qr-reply', 'exbo-qr-toast',
    'fp-tp-feed-btn', 'fp-thread-snooze-action', 'fp-za-avatar-wrap', 'fp-za-sig', 'trueIgnore-profile-overlay'
  ];
  var FP_POST_UI_RECOVER_CLASSES = [
    'fp-post-header-actions', 'fp-post-shot-btn', 'fp-post-bookmark-btn', 'fp-thread-action-slot',
    'fp-author-meta-slot', 'fp-post-avatar-host', 'fp-dev-badges-host', 'fp-dev-badge-item'
  ];
  var FP_STRUCTURAL_SELECTOR = '.PostStream-item, .CommentPost, .Post-body, .Post-header, .Post-actions, .PostUser, .PostStream, .PostPreview, .DiscussionHero, .DiscussionHero-title, .DiscussionListItem, .DiscussionListItem-controls, .DiscussionListItem-controls > .Dropdown-menu, .IndexPage, .UserPage, .UserCard, .UserCard--popover, .PostUser-card, .UserBio, .UserCard-profile, .UserCard-controls, .ReactionsModal, .ReactionsModal-user, .PostLikesModal, .PostLikesModal-list, .PostLikesModal-list .Avatar, .DiscussionComposer, .Composer, .ComposerBody, .ComposerBody-editor, .TextEditor, textarea.TextEditor-editor, textarea.Composer-flexible, .SessionDropdown, .NotificationList, .Notification, details, .Spoiler, footer, .App-footer, .Footer';
  var FP_PROFILE_SELECTOR = '.UserPage, .UserCard, .UserCard--popover, .PostUser-card, .UserBio, .UserCard-profile, .UserCard-controls';

  function isFpExtensionNode(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.getAttribute && node.getAttribute('data-fpp-plugin-node')) return true;
    if (node.id && Object.prototype.hasOwnProperty.call(FP_OWN_ROOT_IDS, node.id)) return true;
    var cl = node.classList;
    if (!cl) return false;
    for (var c = 0; c < FP_OWN_CHILD_CLASSES.length; c++) {
      if (cl.contains(FP_OWN_CHILD_CLASSES[c])) return true;
    }
    return false;
  }

  function isRecoverableUiMissingFromHost(hostEl, node) {
    if (!hostEl || !hostEl.isConnected || !node || node.nodeType !== 1 || !node.classList) return false;
    for (var c = 0; c < FP_POST_UI_RECOVER_CLASSES.length; c++) {
      var cls = FP_POST_UI_RECOVER_CLASSES[c];
      if (node.classList.contains(cls)) {
        return !hostEl.querySelector('.' + cls);
      }
    }
    return false;
  }

  function hasPostMedia(nodes) {
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (node.nodeType === 1 && (node.matches('video, iframe') || node.querySelector('video, iframe'))) return true;
    }
    return false;
  }

  function processMutationBatch(mutations, skipProfileGuards) {
    var restoredCardSet = new Set();
    var changedMediaBodies = new Set();
    var needsPostSync = false;
    var needsProfileSync = false;
    var needsComposerSync = false;
    var composerClassChanged = false;
    var needsLiquidHeaderSync = false;
    var changedLiquidHeaderGroups = null;
    var watchHeader = document.documentElement.classList.contains('fp-ambient-liquid-glass') &&
      !document.documentElement.classList.contains('fp-ambient-liquid-glass-light');

    for (var i = 0; i < mutations.length; i++) {
      var mut = mutations[i];
      if (mut.type === 'characterData') continue;
      if (mut.type === 'attributes') {
        var attrEl = mut.target && mut.target.nodeType === 1 ? mut.target : null;
        if (!attrEl) continue;
        if (mut.attributeName === 'data-id' || mut.attributeName === 'data-type') {
          if (attrEl.classList.contains('PostStream-item')) needsPostSync = true;
          continue;
        }
        if (mut.attributeName === 'class' && attrEl.classList.contains('Composer')) {
          composerClassChanged = true;
          continue;
        }
        // Mithril может заменить className группы или её кнопки без замены узла.
        if (watchHeader && !needsLiquidHeaderSync && mut.attributeName === 'class') {
          var group = attrEl.matches(liquidHeaderGroupSelector) ? attrEl : attrEl.parentElement;
          if (group && (group === attrEl || group.matches(liquidHeaderGroupSelector))) {
            if (!changedLiquidHeaderGroups) changedLiquidHeaderGroups = new Set();
            changedLiquidHeaderGroups.add(group);
          }
        }
        // Flarum can reuse the same post element when it leaves edit mode.
        if (mut.attributeName === 'class' && attrEl.classList.contains('CommentPost')) {
          var editedItem = attrEl.closest('.PostStream-item');
          if (editedItem && attrEl.classList.contains('editing')) delete editedItem.dataset.fpSig;
          else if (editedItem && !editedItem.dataset.fpSig) needsPostSync = true;
          continue;
        }
        if (skipProfileGuards || !isForumPlusActive()) continue;
        // Flarum показывает и скрывает мини-профиль переключением класса in.
        if (mut.attributeName === 'class' && attrEl.classList.contains('UserCard') &&
            attrEl.matches('.PostUser .UserCard, .PostUser-card.UserCard')) {
          needsProfileSync = true;
        }
        var isTrackedTarget = attrEl.classList.contains('UserCard') ||
          (attrEl.matches && attrEl.matches('.fp-profile-banner img'));
        if (!isTrackedTarget) continue;
        var cardEl = attrEl.classList.contains('UserCard') ? attrEl : attrEl.closest('.UserCard');
        if (cardEl && (cardEl._fpAppliedProfile || cardEl.getAttribute('data-fp-profile-code')) &&
            !restoredCardSet.has(cardEl) && typeof restoreProfileCardIfResetHook === 'function') {
          restoredCardSet.add(cardEl);
          restoreProfileCardIfResetHook(cardEl);
        }
        continue;
      }

      var mutTarget = mut.target;
      var mutEl = mutTarget && (mutTarget.nodeType === 1 ? mutTarget : mutTarget.parentElement);
      // Flarum updates the live reply on each keystroke. Its body belongs to the editor.
      if (mutEl?.closest?.('.CommentPost.editing .Post-body')) continue;
      var inStream = Boolean(mutEl && mutEl.closest && mutEl.closest('.PostStream'));
      var inProfileBox = Boolean(mutEl && mutEl.closest && mutEl.closest('.UserBio, .UserCard, .PostUser-card'));
      var inPostPreview = Boolean(mutEl && mutEl.closest && mutEl.closest('.PostPreview'));
      var added = mut.addedNodes;
      var removed = mut.removedNodes;
      var inHeader = watchHeader && !needsLiquidHeaderSync && mutEl?.closest?.('.App-header');
      var mediaBody = inStream && mutEl.closest('.Post-body');
      if (mediaBody && mediaBody.isConnected && !changedMediaBodies.has(mediaBody) &&
          (hasPostMedia(added) || hasPostMedia(removed))) changedMediaBodies.add(mediaBody);

      for (var j = 0; j < added.length; j++) {
        var node = added[j];
        if (!node || node.nodeType !== 1 || isFpExtensionNode(node)) continue;
        if (watchHeader && (node.matches?.('.App-header') || (inHeader &&
            (node.matches?.('.Button, .Dropdown, .ButtonGroup') || node.querySelector?.('.Dropdown, .ButtonGroup'))))) {
          needsLiquidHeaderSync = true;
        }
        if (inStream || inProfileBox || inPostPreview) {
          if (inStream && node.matches('.Post-body, .CommentPost')) {
            var replacedItem = node.closest('.PostStream-item');
            if (replacedItem) {
              delete replacedItem.dataset.fpSig;
              delete replacedItem.dataset.fpKwSig;
            }
          }
          needsPostSync = true;
          if (inProfileBox) needsProfileSync = true;
          break;
        }
        if (!needsPostSync && (
          (node.matches && node.matches(FP_STRUCTURAL_SELECTOR)) ||
          (node.querySelector && node.querySelector(FP_STRUCTURAL_SELECTOR))
        )) {
          needsPostSync = true;
          if ((node.matches && node.matches(FP_PROFILE_SELECTOR)) ||
              (node.querySelector && node.querySelector('.UserPage, .UserCard, .UserBio, .UserCard-profile'))) {
            needsProfileSync = true;
          }
        }
      }

      for (var r = 0; r < removed.length; r++) {
        var rNode = removed[r];
        if (!rNode || rNode.nodeType !== 1) continue;
        if (inHeader && rNode.matches?.('.Button')) needsLiquidHeaderSync = true;
        if (inStream && isRecoverableUiMissingFromHost(mutEl, rNode)) {
          needsPostSync = true;
          continue;
        }
        if (isFpExtensionNode(rNode)) continue;
        if (rNode.matches?.('.UserCard--popover, .PostUser-card') || rNode.querySelector?.('.fp-music-mini')) {
          needsProfileSync = true;
        }
        if (!needsPostSync && (rNode.matches?.('.PostStream, .DiscussionHero') ||
            rNode.querySelector?.('.PostStream, .DiscussionHero'))) needsPostSync = true;
        if (inProfileBox) {
          needsProfileSync = true;
          needsPostSync = true;
        } else if (
          (rNode.matches && rNode.matches('.DiscussionComposer, .Composer, .ComposerBody, .fp-composer-host, .IndexPage')) ||
          (rNode.querySelector && rNode.querySelector('.DiscussionComposer, .Composer, .ComposerBody'))
        ) {
          needsComposerSync = true;
        }
      }
    }

    if (changedMediaBodies.size && isForumPlusActive() && settings.ui.mediaLightboxEnabled !== false) {
      changedMediaBodies.forEach(function (body) { syncPostMediaPopButtons(body, true); });
    }
    if (needsProfileSync && isForumPlusActive() && typeof syncProfileEnhancementsHook === 'function' && !isRestoringProfileCardStyles) {
      syncProfileEnhancementsHook(false);
    }
    if (!needsPostSync && (needsLiquidHeaderSync || changedLiquidHeaderGroups)) {
      syncLiquidHeaderGroups(needsLiquidHeaderSync ? null : changedLiquidHeaderGroups);
    }
    if (composerClassChanged && !needsComposerSync && !needsPostSync) syncComposerOpenClass();
    if (needsPostSync) {
      schedulePostEnhancements(false);
    } else if (needsComposerSync && typeof syncComposerHelpersHook === 'function') {
      syncComposerHelpersHook();
    }
  }

  var observer = new MutationObserver(function (mutations) {
    sevenTvSession?.sync(mutations);
    if (isApplyingPostEnhancements || isRestoringProfileCardStyles) {
      processMutationBatch(mutations, true);
      return;
    }
    processMutationBatch(mutations, false);
  });
  discardObserverRecordsHook = function () {
    if (observer && typeof observer.takeRecords === 'function') {
      var queued = observer.takeRecords();
      if (queued && queued.length) {
        sevenTvSession?.sync(queued);
        processMutationBatch(queued, true);
      }
    }
  };
  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'data-id', 'data-type']
    });
    var popoverHoverTimer = null;
    document.body.addEventListener('mouseover', function (e) {
      var trg = e && e.target && e.target.closest ? e.target.closest('.PostUser, .PostUser-avatar, .PostUser-name, .PostMention, .UserMention') : null;
      if (!trg || typeof syncProfileEnhancementsHook !== 'function') return;
      if (popoverHoverTimer) clearTimeout(popoverHoverTimer);
      popoverHoverTimer = window.setTimeout(function () {
        popoverHoverTimer = null;
        syncProfileEnhancementsHook();
      }, 160);
    }, { passive: true });
    var scrollSafetyTimer = null;
    window.addEventListener('scroll', function () {
      if (scrollSafetyTimer) clearTimeout(scrollSafetyTimer);
      scrollSafetyTimer = window.setTimeout(function () {
        scrollSafetyTimer = null;
        if (!isForumPlusActive() || !postEnhancementsActiveBefore) return;
        var stream = document.querySelector('.PostStream');
        if (!stream) return;
        var layout = typeof core.normalizePanelLayout === 'function' ? core.normalizePanelLayout(settings.ui.panelLayout) : { postButtonsHidden: [] };
        var hiddenSet = new Set(layout.postButtonsHidden || []);
        var wantActions = Boolean((settings.ui.postScreenshotEnabled && !hiddenSet.has('postShot')) || (settings.ui.postBookmarksEnabled && !hiddenSet.has('postBookmark')));
        var comments = stream.querySelectorAll('.PostStream-item .CommentPost:not(.editing)');
        for (var c = 0; c < comments.length; c++) {
          var postHeader = comments[c].querySelector('.Post-header');
          var parentItem = comments[c].closest('.PostStream-item');
          if ((wantActions && postHeader && !postHeader.querySelector('.fp-post-header-actions')) || (parentItem && !parentItem.dataset.fpSig)) {
            schedulePostEnhancements(false);
            return;
          }
        }
      }, 220);
    }, { passive: true });
  }
  void initThreadSnoozes();
  var rawThreads = (localData && localData[THREADS_DATA_KEY]) || {};
  threadsData = {
    bookmarks: core.normalizeThreadRecords(rawThreads.bookmarks, 40),
    postBookmarks: core.normalizePostBookmarks(rawThreads.postBookmarks, 100),
    personalPins: core.normalizeThreadRecords(rawThreads.personalPins, 30),
    history: core.normalizeThreadRecords(rawThreads.history, 25),
    readKeys: core.normalizeReadKeys(rawThreads.readKeys, 200),
    stats: {
      totalOpens: core.clampNumber(rawThreads.stats && rawThreads.stats.totalOpens, 0, 1000000, 0)
    }
  };
  seenFeaturesSet = new Set(core.normalizeSeenFeatures(localData && localData[SEEN_BADGES_KEY]));

  var expired = stopExpiredNewYearMode(settings.ui);

  syncForumThemeRoot();
  mountThemeEditor();
  // Настоящая установка и в тестовой сборке должна закончиться выбором набора.
  var startedOnboardingSimulation = __FP_TEST_BUILD__ && localData?.[ONBOARDING_KEY] !== 'welcome-pending' && startOnboardingSimulation();
  if (__FP_TEST_BUILD__) {
    window.addEventListener('hashchange', function (event) {
      startOnboardingSimulation(event.newURL);
    }, true);
  }
  if (!startedOnboardingSimulation) scheduleSevenTvIntro();
  if (window.__FPP_PLUGIN_SYSTEM__ && typeof window.__FPP_PLUGIN_SYSTEM__.initAll === 'function') {
    window.__FPP_PLUGIN_SYSTEM__.initAll({
      globalEnabled: Boolean(globalEnabled),
      anchorPanel: document.getElementById('exbo-qr-theme-panel'),
      onSelectionChange: function () {
        if (typeof syncModulesUiHook === 'function') queueMicrotask(syncModulesUiHook);
      },
      onStatus: function (msg) {
        var statusEl = document.querySelector('#exbo-qr-theme-panel [data-status]');
        if (statusEl && msg) statusEl.textContent = msg;
      }
    }).then(function () {
      if (typeof syncModulesUiHook === 'function') syncModulesUiHook();
    }).catch(function () {});
  }
  if (typeof syncGlobalToggleUiHook === 'function') {
    syncGlobalToggleUiHook();
  }
  if (typeof syncBadgesUiHook === 'function') {
    syncBadgesUiHook();
  }
  applyPostEnhancements(false);
  if (typeof syncProfileEnhancementsHook === 'function') {
    syncProfileEnhancementsHook(true);
    [140, 480].forEach(function (delayMs) {
      window.setTimeout(function () {
        if (isForumPlusActive() && typeof syncProfileEnhancementsHook === 'function') {
          syncProfileEnhancementsHook(true);
        }
      }, delayMs);
    });
  }
  if (extensionStorageUnavailable) {
    showStorageUnavailable();
  }

  function showStarterSettings() {
    if (startedOnboardingSimulation) return;
    if (localData && typeof syncStarterSettingsChoiceHook === 'function') {
      syncStarterSettingsChoiceHook(localData[ONBOARDING_KEY]);
    }
  }

  // Restore an opted-in profile when it is newer or this browser has no local settings.
  if (localData && (expired || settings.ui.cloudSyncEnabled || !hasLocal)) {
    restoreStartupSettings(localData, expired).then(showStarterSettings, showStarterSettings);
  } else {
    showStarterSettings();
  }
}).catch(function (error) {
  if (bootSettingsLoaded) {
    // A later boot step threw: keep the loaded settings and finish what can still run.
    console.error('[Forum+ Boot Error]', error);
  } else {
    settings = core.normalizeSettings(null);
    settings.enabled = true;
    gradient = core.normalizeGradient(null);
  }
  syncForumThemeRoot();
  mountThemeEditor();
  applyPostEnhancements(false);
  if (!bootSettingsLoaded) {
    showStorageUnavailable();
  }
});
