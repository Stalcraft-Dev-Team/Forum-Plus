// @ts-nocheck
// Проверка публичных ссылок на треки (normalizeProfileMusicUrl), общая для редактора и background.
// Часть общей области видимости core-скрипта, порядок файлов задаёт bundles.json.
function normalizeProfileMusicUrl(value) {
  if (typeof value !== 'string' || value.length > 512) return '';
  try {
    var url = new URL(value.trim());
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port) return '';
    var host = url.hostname.replace(/^(www|m)\./, '');
    var path = url.pathname.replace(/\/$/, '');
    if (url.hostname === 'on.soundcloud.com' && /^\/[\w-]{4,128}$/.test(path)) {
      return 'https://on.soundcloud.com' + path;
    }
    if (host === 'soundcloud.com') {
      if (/^\/[\w-]+\/sets\/[\w-]+$/.test(path)) return 'https://soundcloud.com' + path;
      if (!/^\/[\w-]+\/[\w-]+$/.test(path) || /\/(sets|tracks|likes|reposts|albums|popular-tracks)$/.test(path)) return '';
      return 'https://soundcloud.com' + path;
    }
    var id = '';
    if (host === 'youtu.be') id = path.slice(1);
    if (host === 'youtube.com' || host === 'music.youtube.com') {
      id = path === '/watch' ? url.searchParams.get('v') : (path.match(/^\/(?:embed|shorts|live)\/([^/]+)$/) || [])[1];
    }
    return /^[\w-]{11}$/.test(id || '') ? 'https://youtu.be/' + id : '';
  } catch (_) { return ''; }
}

function normalizeMusicHistory(items) {
  var result = [];
  if (!Array.isArray(items)) return result;
  var seen = new Set();
  for (var item of items) {
    var url = normalizeProfileMusicUrl(item?.url);
    if (!url || typeof item.user !== 'string' || !item.user.trim() || item.user.length > 100 ||
        /[/?#]/.test(item.user) || /^\.{1,2}$/.test(item.user) ||
        typeof item.title !== 'string' || !Number.isSafeInteger(item.time) ||
        item.time <= 0 || item.time > 8640000000000000) continue;
    var key = url + ' ' + item.user;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ url: url, user: item.user, title: item.title.slice(0, 160), time: item.time });
    if (result.length === 50) break;
  }
  return result;
}
