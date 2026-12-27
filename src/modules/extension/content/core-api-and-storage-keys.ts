// @ts-nocheck
// Ссылка на `EXBO_QR_CORE` и ключи `chrome.storage` (`SETTINGS_KEY`, `PRESET_KEY`, `GRADIENT_KEY`, …).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// В Firefox `window` изолированного мира — отдельный объект, а core.js пишет в `globalThis`, поэтому читаем оттуда.
var core = globalThis.EXBO_QR_CORE;
var SETTINGS_KEY = 'exboQrSettings';
var CLOUD_ACK_KEY = 'forumPlusCloudAck';
var PRESET_KEY = 'forumPlusThemePresets';
var GRADIENT_KEY = 'forumPlusThemeGradient';
var ONBOARDING_KEY = 'forumPlusOnboardingPending';
var STARTER_RESET_PENDING = 'reset-pending';
var THREADS_DATA_KEY = 'forumPlusThreadsData';
var SEEN_BADGES_KEY = 'forumPlusSeenBadges';
var GLOBAL_ENABLED_KEY = 'fpp_global_enabled';
var USER_PROFILE_CACHE_KEY = 'forumPlusUserProfileCache';
var COMPOSER_TEMPLATES_KEY = 'forumPlusComposerTemplates';
