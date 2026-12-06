// @ts-nocheck
// Чтение начальных данных Flarum и имени текущего пользователя (`getCurrentSessionUsername`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function readFlarumInitialPayload() {
  if (flarumPayloadCache !== null) {
    return flarumPayloadCache || null;
  }
  try {
    var el = document.getElementById('flarum-json-payload');
    if (el && el.textContent) {
      flarumPayloadCache = JSON.parse(el.textContent);
      return flarumPayloadCache;
    }
  } catch (_err) {
    // ignore malformed payload
  }
  flarumPayloadCache = false;
  return null;
}

function getCurrentSessionUsername() {
  try {
    var user = window.app && window.app.session && window.app.session.user;
    if (user) {
      if (typeof user.username === 'function') {
        var fnName = String(user.username() || '').replace(/^@+/, '').trim().toLowerCase();
        if (fnName) return fnName;
      }
      if (typeof user.username === 'string') {
        var strName = user.username.replace(/^@+/, '').trim().toLowerCase();
        if (strName) return strName;
      }
    }
  } catch (_err) {
    // ignore
  }

  var now = Date.now();
  if (sessionUserCache.val && (now - sessionUserCache.ts) < 2500) {
    return sessionUserCache.val;
  }

  var found = '';
  try {
    var sessionSelectors = [
      '.Header-secondary .SessionDropdown .username',
      '.SessionDropdown .username',
      '.Header-secondary .SessionDropdown .Dropdown-toggle .Button-label',
      '.SessionDropdown .Button-label'
    ];
    for (var sIdx = 0; sIdx < sessionSelectors.length; sIdx++) {
      var el = document.querySelector(sessionSelectors[sIdx]);
      if (el && el.textContent) {
        var cand = el.textContent.replace(/^@+/, '').trim().toLowerCase();
        if (cand && !/^(войти|вход|log ?in|sign ?in|регистрация|sign ?up|гость|guest)$/i.test(cand)) {
          found = cand;
          break;
        }
      }
    }
    if (!found) {
      var uLink = document.querySelector('.Header-secondary .SessionDropdown a[href*="/u/"], .SessionDropdown a[href*="/u/"]');
      if (uLink) {
        var href = uLink.getAttribute('href') || '';
        var m = href.match(/\/u\/([^/?#]+)/i);
        if (m && m[1]) {
          found = decodeURIComponent(m[1]).replace(/^@+/, '').trim().toLowerCase();
        }
      }
    }
  } catch (_err2) {
    // ignore
  }

  if (found) {
    sessionUserCache = { val: found, ts: now };
    return found;
  }
  return '';
}
