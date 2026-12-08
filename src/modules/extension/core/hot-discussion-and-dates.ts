// @ts-nocheck
// Форматирование дат, активность и горячие темы (`evaluateHotDiscussion`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var HOT_THREAD_REPLIES_24H_THRESHOLD = 15;
var HOT_THREAD_TOTAL_REPLIES_THRESHOLD = 50;
var HOT_THREAD_ACTIVITY_WINDOW_HOURS = 24;

function formatExactDateTime(rawDate, options) {
  if (rawDate == null || rawDate === '') {
    return '';
  }
  var d = rawDate instanceof Date ? rawDate : new Date(rawDate);
  if (!d || !Number.isFinite(d.getTime())) {
    return '';
  }
  var pad = function (n) { return n < 10 ? ('0' + n) : String(n); };
  var base = (
    pad(d.getDate()) + '.' +
    pad(d.getMonth() + 1) + '.' +
    d.getFullYear() + ' ' +
    pad(d.getHours()) + ':' +
    pad(d.getMinutes())
  );
  if (options && options.includeTz) {
    return base + ' (' + getLocalTimezoneLabel(d) + ')';
  }
  return base;
}

function formatThreadAge(rawDate, nowMsInput) {
  if (rawDate == null || rawDate === '') {
    return null;
  }
  var d = rawDate instanceof Date ? rawDate : new Date(rawDate);
  if (!d || !Number.isFinite(d.getTime())) {
    return null;
  }
  var nowMs = Number.isFinite(Number(nowMsInput)) ? Number(nowMsInput) : Date.now();
  var diffMs = Math.max(0, nowMs - d.getTime());
  var totalMinutes = Math.floor(diffMs / 60000);
  var totalHours = Math.floor(diffMs / 3600000);
  var totalDays = Math.floor(diffMs / 86400000);
  var label = '';
  if (totalMinutes < 1) {
    label = '< 1 мин';
  } else if (totalMinutes < 60) {
    label = totalMinutes + ' мин';
  } else if (totalHours < 24) {
    label = totalHours + ' ч';
  } else if (totalDays < 30) {
    label = totalDays + ' дн.';
  } else if (totalDays < 365) {
    label = Math.floor(totalDays / 30) + ' мес.';
  } else {
    var years = Math.floor(totalDays / 365);
    // 360–364 leftover days would give "12 мес.".
    var remMonths = Math.min(11, Math.floor((totalDays % 365) / 30));
    label = remMonths > 0 && years < 3 ? (years + ' г. ' + remMonths + ' мес.') : (years + ' г.');
  }
  return {
    label: label,
    fullDate: formatExactDateTime(d),
    tz: getLocalTimezoneLabel(d),
    ageHours: diffMs / 3600000,
    ageDays: totalDays
  };
}

function computeActivitySummary(settingsObj, threadsObj, presetsArr) {
  var s = normalizeSettings(settingsObj);
  var td = threadsObj && typeof threadsObj === 'object' ? threadsObj : {};
  var stats = td.stats && typeof td.stats === 'object' ? td.stats : {};
  var readKeys = Array.isArray(td.readKeys) ? td.readKeys : [];
  var history = Array.isArray(td.history) ? td.history : [];
  var bookmarks = Array.isArray(td.bookmarks) ? td.bookmarks : [];
  var postBookmarks = Array.isArray(td.postBookmarks) ? td.postBookmarks : [];
  var notesCount = s.ui.userNotes ? Object.keys(s.ui.userNotes).length : 0;
  var totalOpens = Math.max(
    readKeys.length,
    history.length,
    clampNumber(stats.totalOpens, 0, 1000000, 0)
  );
  return {
    totalOpens: totalOpens,
    uniqueRead: readKeys.length,
    historyCount: history.length,
    postBookmarksCount: postBookmarks.length,
    threadBookmarksCount: bookmarks.length,
    notesCount: notesCount,
    vipCount: s.ui.vipUsers.length,
    stopWordsCount: s.ui.feedStopWords.length,
    keywordsCount: s.ui.highlightKeywords.length,
    catalogFontsCount: s.ui.installedCatalogFonts.length,
    presetsCount: Array.isArray(presetsArr) ? presetsArr.length : 0
  };
}

function evaluateHotDiscussion(params) {
  var opts = params && typeof params === 'object' ? params : {};
  var replyCount = clampNumber(opts.replyCount, 0, 999999, 0);
  var hasHotBadge = Boolean(opts.hasHotBadge);
  var nowMs = Number.isFinite(Number(opts.nowMs)) ? Number(opts.nowMs) : Date.now();
  var ageHours = null;
  var iso = opts.lastPostedIso || opts.createdIso || '';
  if (iso) {
    var ts = new Date(iso).getTime();
    if (Number.isFinite(ts) && ts > 0) {
      ageHours = Math.max(0, (nowMs - ts) / 3600000);
    }
  }
  var createdAgeHours = null;
  if (opts.createdIso) {
    var createdTs = new Date(opts.createdIso).getTime();
    if (Number.isFinite(createdTs) && createdTs > 0) {
      createdAgeHours = Math.max(0, (nowMs - createdTs) / 3600000);
    }
  }
  var recentReplies24h = null;
  if (opts.recentReplies24h !== undefined && opts.recentReplies24h !== null && opts.recentReplies24h !== '') {
    recentReplies24h = clampNumber(opts.recentReplies24h, 0, 999999, 0);
  } else if (createdAgeHours !== null && createdAgeHours <= HOT_THREAD_ACTIVITY_WINDOW_HOURS) {
    recentReplies24h = replyCount;
  }

  var isFreshToday = ageHours !== null && ageHours <= HOT_THREAD_ACTIVITY_WINDOW_HOURS;
  var isHot = false;
  var reason = '';
  if (hasHotBadge) {
    isHot = true;
    reason = 'Метка горячей темы';
  } else if (
    recentReplies24h !== null &&
    recentReplies24h >= HOT_THREAD_REPLIES_24H_THRESHOLD &&
    (ageHours === null || isFreshToday)
  ) {
    isHot = true;
    reason = 'Горячая тема (' + recentReplies24h + ' отв. за 24 ч)';
  } else if (replyCount >= HOT_THREAD_TOTAL_REPLIES_THRESHOLD && isFreshToday) {
    isHot = true;
    reason = 'Активное обсуждение (' + replyCount + ' ответов, есть активность сегодня)';
  }

  return {
    isHot: isHot,
    replyCount: replyCount,
    recentReplies24h: recentReplies24h,
    ageHours: ageHours,
    reason: reason
  };
}
