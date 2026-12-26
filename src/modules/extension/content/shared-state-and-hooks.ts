// @ts-nocheck
// Общее изменяемое состояние content-скрипта, хуки между файлами (`sync*Hook`) и `isForumPlusActive`.
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var globalEnabled = true;
var settings = core.normalizeSettings(null);
var settingsStorageUpdatedAt = 0;
var gradient = core.normalizeGradient(null);
var presets = [];
var threadsData = { bookmarks: [], postBookmarks: [], personalPins: [], history: [], readKeys: [], stats: { totalOpens: 0 } };
var userProfileCache = {};
var composerTemplates = [];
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
var syncStarterSettingsChoiceHook = null;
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
function syncComposerOpenClass() {
  document.documentElement.classList.toggle('fp-composer-open', Boolean(document.querySelector('.Composer.normal, .Composer.fullScreen')));
  document.documentElement.classList.toggle('fp-composer-minimized', Boolean(document.querySelector('.Composer.minimized.visible')));
}
var refreshComposerTemplatesUiHook = null;
var openThreadGalleryHook = null;
var syncThreadGalleryHook = null;
var openMediaLightboxHook = null;
var closeSevenTvMediaHook = null;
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
var WRITE_META_KEY = 'forumPlusWriteMeta';
var TAB_WRITE_TOKEN = 'fpp_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);
var writeSeqCounter = 0;
var pendingSelfWriteByKey = Object.create(null);
var sessionUserCache = { val: '', ts: 0 };
var flarumPayloadCache = null;

// Firefox для Android может сообщать pointer: fine при наличии сенсорного ввода.
function isTouchLayout() {
  return window.matchMedia('(hover: none), (pointer: coarse)').matches;
}

function shouldFocusSearch(event) {
  if (event?.pointerType) return event.pointerType === 'mouse';
  return !isTouchLayout();
}

function isForumPlusActive() {
  return Boolean(globalEnabled && settings.enabled);
}
