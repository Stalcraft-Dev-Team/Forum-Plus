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
