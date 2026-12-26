// @ts-nocheck
// Безопасные ссылки профиля, короткие токены `FPP2:` и проверка ссылок (`inspectExternalLink`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var MAX_PROFILE_BIO_CHARS = 65;

function sanitizeProfileUrl(raw, maxLength) {
  if (typeof raw !== 'string') {
    return '';
  }
  var trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  var limit = typeof maxLength === 'number' && maxLength > 0 ? maxLength : 512;
  if (trimmed.length > limit) {
    return '';
  }
  if (typeof URL === 'function') {
    try {
      var parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return '';
      }
      return parsed.href;
    } catch (_err) {
      return '';
    }
  }
  return /^https?:\/\/[^\s"'<>]+$/i.test(trimmed) ? trimmed : '';
}

// Источник определяем сами, даже если код профиля собран вручную.
function parseProfileMusicUrl(raw) {
  if (typeof raw !== 'string' || raw.length > 512 || !/^https:\/\/[^\s\\]+$/i.test(raw.trim())) return null;
  try {
    var u = new URL(raw.trim());
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    var host = u.hostname;
    if (['www.youtube.com', 'youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'].includes(host)) {
      var id = host === 'youtu.be' ? u.pathname.slice(1).replace(/\/$/, '') : u.pathname === '/watch'
        ? u.searchParams.get('v') : u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})\/?$/)?.[1];
      if (!id || !/^[\w-]{11}$/.test(id)) return null;
      return { kind: 'youtube', url: 'https://www.youtube.com/watch?v=' + id };
    }
    if (['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com'].includes(host)) {
      if (!/^\/[\w-]+\/[\w-]+\/?$/.test(u.pathname) ||
          /^\/(?:discover|search|you|settings|stream|stations|charts|pages|terms-of-use|upload)\//i.test(u.pathname) ||
          /\/(?:tracks|popular-tracks|albums|sets|likes|followers|following|reposts)\/?$/i.test(u.pathname)) return null;
      return { kind: 'soundcloud', url: 'https://soundcloud.com' + u.pathname.replace(/\/$/, '') };
    }
  } catch (_err) {
    return null;
  }
  return null;
}

function packProfileUrl(u) {
  return typeof u === 'string' && u.indexOf('https://') === 0 ? '^' + u.slice(8) : u;
}

function unpackProfileUrl(u) {
  return typeof u === 'string' && u.charAt(0) === '^' ? 'https://' + u.slice(1) : u;
}

function parseShortProfileToken(rawInput) {
  if (typeof rawInput !== 'string') {
    return '';
  }
  var trimmed = rawInput.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!trimmed) {
    return '';
  }
  var direct = trimmed.match(/\bFPP2:([dbr]:[A-Za-z0-9_-]{3,24})\b/i);
  if (direct && direct[1]) {
    return direct[1].charAt(0).toLowerCase() + direct[1].slice(1);
  }
  var queryMatch = trimmed.match(/[?#&]fpp=FPP2:([dbr]:[A-Za-z0-9_-]{3,24})/i);
  if (queryMatch && queryMatch[1]) {
    return queryMatch[1].charAt(0).toLowerCase() + queryMatch[1].slice(1);
  }
  if (/^[dbr]:[A-Za-z0-9_-]{3,24}$/i.test(trimmed)) {
    return trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
  }
  return '';
}

function buildShortProfileCode(shortToken) {
  var tok = parseShortProfileToken(shortToken);
  return tok ? ('FPP2:' + tok) : '';
}

function buildShortProfileLink(shortToken, originInput) {
  var tok = parseShortProfileToken(shortToken);
  if (!tok) return '';
  var origin = typeof originInput === 'string' && /^https?:\/\/[^/\s]+/i.test(originInput.trim())
    ? originInput.trim().replace(/\/+$/, '')
    : 'https://forum.exbo.net';
  return origin + '/?fpp=FPP2:' + tok;
}

function inspectExternalLink(href, visibleText, currentHost) {
  if (typeof href !== 'string' || !/^https?:\/\//i.test(href.trim())) {
    return null;
  }
  try {
    var parsed = new URL(href.trim());
    var host = parsed.hostname.toLowerCase();
    if (!host) return null;
    var cur = typeof currentHost === 'string' ? currentHost.toLowerCase() : '';
    var isSameHost = Boolean(cur && (host === cur || host.endsWith('.' + cur)));
    var text = String(visibleText || '').trim();
    var textDomainMatch = text.match(/(?:https?:\/\/)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)/i);
    var claimedHost = textDomainMatch ? textDomainMatch[1].toLowerCase() : '';
    var isMismatch = Boolean(
      claimedHost &&
      claimedHost !== host &&
      !host.endsWith('.' + claimedHost) &&
      !claimedHost.endsWith('.' + host)
    );
    return {
      host: host,
      isExternal: !isSameHost,
      claimedHost: claimedHost,
      isMismatch: isMismatch
    };
  } catch (_err) {
    return null;
  }
}
