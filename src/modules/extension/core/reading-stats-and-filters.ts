// @ts-nocheck
// Время чтения, фильтры закладок и заметок.
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function estimateReadingStats(text, mediaCount) {
  var words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  var media = Math.max(0, Number(mediaCount) || 0);
  var seconds = Math.round((words / 180) * 60) + media * 6;
  var minutes = Math.max(1, Math.round(seconds / 60));
  return {
    words: words,
    mediaCount: media,
    minutes: minutes
  };
}

function filterBookmarkFeed(items, query) {
  if (!Array.isArray(items)) return [];
  var q = String(query || '').trim().toLowerCase();
  if (!q) return items.slice();
  return items.filter(function (item) {
    if (!item || typeof item !== 'object') return false;
    var hay = [
      item.title,
      item.threadTitle,
      item.tag,
      item.author,
      item.excerpt,
      item.key,
      item.threadKey,
      item.postNumber != null ? ('#' + item.postNumber) : '',
      item.originalUrl,
      item.url
    ].join(' ').toLowerCase();
    return hay.indexOf(q) !== -1;
  });
}

function filterUserNotes(notesMap, query) {
  if (!notesMap || typeof notesMap !== 'object') return [];
  var q = String(query || '').trim().toLowerCase();
  var keys = Object.keys(notesMap);
  var out = [];
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var val = String(notesMap[k] || '');
    if (!q || ('@' + k).toLowerCase().indexOf(q) !== -1 || val.toLowerCase().indexOf(q) !== -1) {
      out.push([k, val]);
    }
  }
  return out;
}
