// @ts-nocheck
// Идентификаторы и раскладка панели по умолчанию (`PANEL_LAYOUT_IDS`, `cloneDefaultPanelLayout`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var PANEL_LAYOUT_IDS = {
  primaryTabs: ['colors', 'presets', 'look', 'features', 'settings'],
  quickTabs: ['bookmarks', 'history', 'notes', 'stats'],
  fastButtons: ['forumTheme', 'bgToggle', 'hidePinnedEnabled', 'exactPostTimeEnabled', 'highlightKeywordsEnabled', 'extractBg', 'openFeed'],
  heroButtons: ['bookmark', 'jumpMy', 'opOnly', 'gallery', 'age', 'exactTime'],
  postButtons: ['postShot', 'postBookmark'],
  panelExtraButtons: ['randomTheme'],
  postFeatures: [
    'forumShortcutsEnabled',
    'dimReadThreadsEnabled',
    'compactFeedEnabled',
    'sidebarCollapseEnabled',
    'hidePinnedEnabled',
    'threadSnoozeEnabled',
    'hotThreadIndicatorEnabled',
    'collapseLongPosts',
    'collapseOverquotesEnabled',
    'autoOpenSpoilers',
    'jumpToMyPostsEnabled',
    'opOnlyFilterEnabled',
    'exactPostTimeEnabled',
    'localTimeAndAgeEnabled',
    'inlineBadgesEnabled',
    'safeLinksEnabled',
    'composerPreviewEnabled',
    'composerLayoutFixEnabled',
    'composerTwoRowsEnabled',
    'composerTemplatesEnabled',
    'sevenTvEnabled',
    'threadGalleryEnabled',
    'mediaLightboxEnabled',
    'postScreenshotEnabled',
    'postBookmarksEnabled'
  ],
  authorFeatures: [
    'highlightOp',
    'highlightKeywords',
    'vipUsers',
    'feedStopWords',
    'openNotesBtn'
  ],
  featureSections: ['postsSection', 'authorsSection', 'panelSection', 'syncSection']
};

function cloneDefaultPanelLayout() {
  return {
    primaryTabsOrder: PANEL_LAYOUT_IDS.primaryTabs.slice(),
    primaryTabsHidden: [],
    quickTabsOrder: PANEL_LAYOUT_IDS.quickTabs.slice(),
    quickTabsHidden: [],
    fastButtonsOrder: PANEL_LAYOUT_IDS.fastButtons.slice(),
    fastButtonsHidden: [],
    heroButtonsOrder: PANEL_LAYOUT_IDS.heroButtons.slice(),
    heroButtonsHidden: [],
    postButtonsOrder: PANEL_LAYOUT_IDS.postButtons.slice(),
    postButtonsHidden: [],
    panelExtraHidden: [],
    postFeaturesOrder: PANEL_LAYOUT_IDS.postFeatures.slice(),
    postFeaturesHidden: [],
    authorFeaturesOrder: PANEL_LAYOUT_IDS.authorFeatures.slice(),
    authorFeaturesHidden: [],
    featureSectionsOrder: PANEL_LAYOUT_IDS.featureSections.slice(),
    featureSectionsHidden: []
  };
}

var DEFAULT_PANEL_LAYOUT = cloneDefaultPanelLayout();
