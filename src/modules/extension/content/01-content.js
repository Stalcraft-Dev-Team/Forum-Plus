(function () {
  'use strict';

  var core = window.EXBO_QR_CORE;
  if (!core) {
    return;
  }

  var SETTINGS_KEY = 'exboQrSettings';
  var PRESET_KEY = 'forumPlusThemePresets';
  var GRADIENT_KEY = 'forumPlusThemeGradient';
  var ONBOARDING_KEY = 'forumPlusOnboardingPending';
  var THREADS_DATA_KEY = 'forumPlusThreadsData';
  var SEEN_BADGES_KEY = 'forumPlusSeenBadges';
  var GLOBAL_ENABLED_KEY = 'fpp_global_enabled';
  var USER_PROFILE_CACHE_KEY = 'forumPlusUserProfileCache';

  var globalEnabled = true;
  var settings = core.normalizeSettings(null);
  var gradient = core.normalizeGradient(null);
  var presets = [];
  var threadsData = { bookmarks: [], postBookmarks: [], personalPins: [], history: [], readKeys: [], stats: { totalOpens: 0 } };
  var userProfileCache = {};
  var seenFeaturesSet = new Set();
  var opOnlyThreadKey = '';
  var knownOpByThread = {};
  var threadCreatedCache = {};
  var cachedSandboxCanvasEl = null;
  var lastRecordedReadKey = '';
  var lastCountedOpenKey = '';
  var selectedPreset = -1;
  var extensionStorageUnavailable = false;
  var highlightedItemEl = null;
  var bgLayerEl = null;
  var bgImgEl = null;
  var postEnhanceTimer = null, postEnhancePending = false, postEnhancePendingForce = false, postEnhanceChunkRaf = 0;
  var isApplyingPostEnhancements = false;
  var postEnhancementsActiveBefore = false;
  var isSandboxEnv = null;
  var suppressOutsideCloseUntil = 0;
  var startOnboardingGuideHook = null;
  var finishOnboardingHook = null;
  var nySnowCanvas = null;
  var nySnowCtx = null;
  var nySnowRaf = 0;
  var nyFlakes = [];
  var nyGarlandEl = null;
  var nyResizeObserver = null;
  var ambientCanvas = null;
  var ambientCtx = null;
  var ambientRaf = 0;
  var ambientPools = {};
  var ambientLiquidEl = null;
  var ambientAuroraEl = null;
  var ambientResizeObserver = null;
  var activeAmbientModesKey = '';
  var activeAmbientIntensity = 60;
  var ambientGlassRects = [];
  var ambientGlassRectsTs = 0;
  var preNewYearSnapshot = null;
  var catalogPreviewLoadedSet = new Set();
  var syncExtThemeTargetsHook = null;
  var syncNewYearUiHook = null;
  var syncThreadsUiHook = null;
  var syncUserNotesUiHook = null;
  var syncStatsUiHook = null;
  var syncHeroBarHook = null;
  var syncBadgesUiHook = null;
  var syncBookmarksFeedModalHook = null;
  var markFeatureSeenHook = null;
  var syncComposerHelpersHook = null;
  var openThreadGalleryHook = null;
  var openMediaLightboxHook = null;
  var composerPreviewExpanded = true;
  var openNotePopoverHook = null;
  var openProfileEditorHook = null;
  var syncProfileEnhancementsHook = null;
  var syncThreadAvatarsHook = null, syncDevBadgesHook = null, recordVerifiedUserIdHook = null;
  var recordUserProfileCacheHook = null;
  var invalidateUserProfileCacheHook = null;
  var syncProfileCacheStatsHook = null;
  var syncProfileCardStyleGuardHook = null;
  var isProfileCardStylesIntactHook = null;
  var restoreProfileCardIfResetHook = null;
  var discardObserverRecordsHook = null;
  var syncBannerPositionLiveHook = null;
  var syncAvatarCropLiveHook = null;
  var closePeAvDecoderHook = null;
  var clearHoveredGifAvatarFreezeHook = null;
  var prewarmPostAvatarFreezeFrameHook = null;
  var fpGifDecodeTool = null;
  var syncGlobalToggleUiHook = null;
  var syncModulesUiHook = null;
  var syncPanelUiAfterSyncHook = null;
  var isRestoringProfileCardStyles = false;
  var PROFILE_DRAFT_KEY = 'forumPlusProfileDraft';
  var lastRecordedHistoryKey = '';
  var jumpMatchIndex = -1;
  var WRITE_META_KEY = 'forumPlusWriteMeta';
  var TAB_WRITE_TOKEN = 'fpp_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);
  var writeSeqCounter = 0;
  var pendingSelfWriteByKey = Object.create(null);
  var sessionUserCache = { val: '', ts: 0 };
  var flarumPayloadCache = null;

  function isForumPlusActive() {
    return Boolean(globalEnabled && settings.enabled);
  }

  function safeJsonSignature(val) {
    try { return JSON.stringify(val); } catch (_e) { return ''; }
  }

  function markSelfStorageWrite(values, areaName) {
    if (!values || typeof values !== 'object') return null;
    var area = areaName === 'sync' ? 'sync' : 'local';
    var keys = Object.keys(values).filter(function (k) { return k !== WRITE_META_KEY; });
    if (!keys.length) return null;
    var writeId = TAB_WRITE_TOKEN + ':' + (++writeSeqCounter);
    var now = Date.now();
    keys.forEach(function (k) {
      pendingSelfWriteByKey[area + ':' + k] = { writeId: writeId, json: safeJsonSignature(values[k]), ts: now };
    });
    return { tabId: TAB_WRITE_TOKEN, writeId: writeId, keys: keys };
  }

  function isSelfStorageWrite(area, key, changes) {
    var normArea = area === 'sync' ? 'sync' : 'local';
    var meta = changes && changes[WRITE_META_KEY] && changes[WRITE_META_KEY].newValue;
    if (meta && typeof meta === 'object' && meta.tabId) {
      return meta.tabId === TAB_WRITE_TOKEN && Array.isArray(meta.keys) && meta.keys.indexOf(key) !== -1;
    }
    var mapKey = normArea + ':' + key;
    var entry = pendingSelfWriteByKey[mapKey];
    if (!entry) return false;
    if (Date.now() - entry.ts > 4000) { delete pendingSelfWriteByKey[mapKey]; return false; }
    if (!changes || !changes[key]) return false;
    if (safeJsonSignature(changes[key].newValue) === entry.json) {
      delete pendingSelfWriteByKey[mapKey];
      return true;
    }
    return false;
  }

  var THEME_STYLE_PROPS = [
    '--exbo-qr-theme-bg',
    '--exbo-qr-theme-shaded',
    '--exbo-qr-theme-surface',
    '--exbo-qr-theme-surface-rgb',
    '--exbo-qr-theme-surface-rgba',
    '--exbo-qr-theme-header',
    '--exbo-qr-theme-header-rgb',
    '--exbo-qr-theme-control',
    '--exbo-qr-theme-border',
    '--exbo-qr-theme-text',
    '--exbo-qr-theme-heading',
    '--exbo-qr-theme-muted',
    '--exbo-qr-theme-accent',
    '--exbo-qr-theme-accent-rgb',
    '--exbo-qr-theme-on-accent',
    '--exbo-qr-theme-gradient'
  ];

  function showStorageUnavailable() {
    extensionStorageUnavailable = true;
    var status = document.querySelector('#exbo-qr-theme-panel [data-status]');
    if (status) {
      status.textContent = 'Расширение было перезапущено. Обновите страницу форума.';
    }
  }

  function getExtensionStorage(areaName) {
    var area = areaName === 'sync' ? 'sync' : 'local';
    try {
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id ||
          !chrome.storage || !chrome.storage[area]) {
        return null;
      }
      return chrome.storage[area];
    } catch (_error) {
      return null;
    }
  }

  function safeStorageGet(keys, areaName) {
    var storage = getExtensionStorage(areaName);
    if (!storage) {
      if (areaName !== 'sync') {
        showStorageUnavailable();
      }
      return Promise.resolve(null);
    }
    try {
      return Promise.resolve(storage.get(keys)).catch(function () {
        if (areaName !== 'sync') {
          showStorageUnavailable();
        }
        return null;
      });
    } catch (_error) {
      if (areaName !== 'sync') {
        showStorageUnavailable();
      }
      return Promise.resolve(null);
    }
  }

  function safeStorageSet(values, areaName) {
    var storage = getExtensionStorage(areaName);
    if (!storage) {
      if (areaName !== 'sync') {
        showStorageUnavailable();
      }
      return Promise.resolve(false);
    }
    var payload = Object.assign({}, values);
    var writeMeta = markSelfStorageWrite(payload, areaName);
    if (writeMeta) payload[WRITE_META_KEY] = writeMeta;
    try {
      return Promise.resolve(storage.set(payload)).then(function () {
        return true;
      }).catch(function () {
        if (areaName !== 'sync') {
          showStorageUnavailable();
        }
        return false;
      });
    } catch (_error) {
      if (areaName !== 'sync') {
        showStorageUnavailable();
      }
      return Promise.resolve(false);
    }
  }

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

  function getSandboxCanvasEl() {
    if (cachedSandboxCanvasEl && cachedSandboxCanvasEl.isConnected) {
      return cachedSandboxCanvasEl;
    }
    cachedSandboxCanvasEl = document.querySelector('.exbo-forum-canvas');
    return cachedSandboxCanvasEl;
  }

  function detectSandboxEnv() {
    if (isSandboxEnv === null) {
      isSandboxEnv = Boolean(getSandboxCanvasEl());
    }
    return isSandboxEnv;
  }

  function ensureBackgroundLayer() {
    var sandboxCanvas = getSandboxCanvasEl();
    var targetParent = sandboxCanvas || document.documentElement;
    if (!targetParent) {
      return null;
    }

    if (!bgLayerEl) {
      bgLayerEl = document.getElementById('forumplus-bg-layer');
    }
