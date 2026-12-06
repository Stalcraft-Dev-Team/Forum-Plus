// @ts-nocheck
// Подсветка ключевых слов и часовой пояс.
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function buildKeywordHighlightRegex(keywords) {
  if (!Array.isArray(keywords) || !keywords.length) {
    return null;
  }
  var cleaned = [];
  var seen = new Set();
  for (var i = 0; i < keywords.length; i++) {
    var kw = String(keywords[i] || '').trim();
    if (kw.length < 2) continue;
    var lower = kw.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    cleaned.push(kw);
  }
  if (!cleaned.length) {
    return null;
  }
  cleaned.sort(function (a, b) { return b.length - a.length; });
  var escaped = cleaned.map(function (w) {
    return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  });
  try {
    return new RegExp('(' + escaped.join('|') + ')', 'gi');
  } catch (_err) {
    return null;
  }
}

function getLocalTimezoneLabel(dateInput) {
  var d = dateInput instanceof Date ? dateInput : (dateInput ? new Date(dateInput) : new Date());
  if (!d || !Number.isFinite(d.getTime())) {
    d = new Date();
  }
  var offsetMinutes = -d.getTimezoneOffset();
  if (!Number.isFinite(offsetMinutes) || offsetMinutes === 0) {
    return 'UTC+0';
  }
  var sign = offsetMinutes > 0 ? '+' : '-';
  var abs = Math.abs(offsetMinutes);
  var hh = Math.floor(abs / 60);
  var mm = abs % 60;
  return 'UTC' + sign + hh + (mm ? (':' + (mm < 10 ? ('0' + mm) : mm)) : '');
}
