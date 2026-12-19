// @ts-nocheck
// Проверка чисел, цветов, списков, заметок и записей тем (`clampNumber`, `normalizeUserList`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function clampNumber(val, min, max, fallback) {
  // Number(null) and Number('') are 0: a missing value must give the fallback, not the minimum.
  if (val === null || val === undefined || (typeof val === 'string' && !val.trim())) {
    return fallback;
  }
  var num = Number(val);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.round(Math.max(min, Math.min(max, num)));
}

function normalizeHexColor(raw, fallback) {
  if (typeof raw !== 'string') {
    return fallback;
  }
  var trimmed = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) {
    return trimmed;
  }
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return '#' + trimmed[1] + trimmed[1] + trimmed[2] + trimmed[2] + trimmed[3] + trimmed[3];
  }
  return fallback;
}

function normalizeUserList(raw, maxItems) {
  var limit = typeof maxItems === 'number' && maxItems > 0 ? maxItems : 50;
  var items = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(/[\n,;]+/)
    : [];
  var seen = new Set();
  var out = [];
  for (var i = 0; i < items.length; i++) {
    if (typeof items[i] !== 'string') continue;
    var clean = items[i].trim().replace(/^@+/, '').slice(0, 48);
    if (!clean) continue;
    var key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= limit) break;
  }
  return out;
}

function parseUserListInput(raw, maxItems) {
  return normalizeUserList(String(raw || ''), maxItems);
}

var MAX_USER_NOTES = 100;

function normalizeUserNotesMap(raw) {
  var out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return out;
  }
  var keys = Object.keys(raw);
  var count = 0;
  for (var i = 0; i < keys.length && count < MAX_USER_NOTES; i++) {
    var cleanKey = String(keys[i] || '').trim().replace(/^@+/, '').toLowerCase().slice(0, 48);
    if (!cleanKey) continue;
    var val = typeof raw[keys[i]] === 'string' ? raw[keys[i]].trim().replace(/\s+/g, ' ').slice(0, 80) : '';
    if (!val) continue;
    out[cleanKey] = val;
    count++;
  }
  return out;
}

function normalizeThreadRecords(raw, maxItems) {
  var limit = typeof maxItems === 'number' && maxItems > 0 ? maxItems : 30;
  if (!Array.isArray(raw)) {
    return [];
  }
  var seen = new Set();
  var out = [];
  for (var i = 0; i < raw.length && out.length < limit; i++) {
    var item = raw[i];
    if (!item || typeof item !== 'object') continue;
    var key = typeof item.key === 'string' ? item.key.trim().slice(0, 120) : '';
    var title = typeof item.title === 'string' ? item.title.trim().slice(0, 160) : '';
    var url = typeof item.url === 'string' ? item.url.trim().slice(0, 512) : '';
    if (!key || !title || !url || seen.has(key)) continue;
    if (!/^(\/|https?:\/\/)/i.test(url)) continue;
    seen.add(key);
    out.push({
      key: key,
      title: title,
      url: url,
      tag: typeof item.tag === 'string' ? item.tag.trim().slice(0, 48) : '',
      ts: Number.isFinite(Number(item.ts)) ? Number(item.ts) : Date.now()
    });
  }
  return out;
}

function buildPostPermalink(pathOrUrl, postNumber, originInput) {
  var rawPath = String(pathOrUrl || '').split(/[?#]/)[0].trim();
  var match = rawPath.match(/\/d\/([^/?#]+)/);
  var slugPart = match ? match[1] : '';
  var threadKey = slugPart ? (slugPart.match(/^(\d+)/) ? slugPart.match(/^(\d+)/)[1] : slugPart) : '';
  var num = clampNumber(postNumber, 1, 9999999, 1);
  var basePath = slugPart ? ('/d/' + slugPart) : '/';
  var postPath = slugPart ? (basePath + '/' + num) : '/';
  var origin = typeof originInput === 'string' && /^https?:\/\/[^/\s]+/i.test(originInput.trim())
    ? originInput.trim().replace(/\/+$/, '')
    : 'https://forum.exbo.net';
  return {
    threadKey: threadKey,
    postNumber: num,
    path: postPath,
    originalUrl: origin + postPath
  };
}
