'use strict';

var FORUM_HOME_URL = 'https://forum.exbo.net/';
var FORUM_URL_PATTERN = 'https://forum.exbo.net/*';
var ONBOARDING_KEY = 'forumPlusOnboardingPending';
var starterSelectionQueue = Promise.resolve();

function handleStarterSelection(msg, sender, sendResponse) {
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(FORUM_HOME_URL) ||
      (msg.stage !== 'complete' && msg.stage !== 'guide-pending')) {
    sendResponse(null);
    return false;
  }
  // Очередь общая для вкладок и не зависит от Web Locks в content-скриптах (Firefox Bug 1873028).
  starterSelectionQueue = starterSelectionQueue.then(async function () {
    var qrKey = 'fpp_mod_exbo-quick-reaction_settings';
    var local = await chrome.storage.local.get(msg.includesQol ? [ONBOARDING_KEY, qrKey] : [ONBOARDING_KEY]);
    var stage = local[ONBOARDING_KEY];
    if (stage === 'complete' || stage === 'guide-pending') {
      sendResponse({ stage: stage, applied: false });
      return;
    }
    var values = { [ONBOARDING_KEY]: msg.stage, forumPlusWriteMeta: msg.writeMeta };
    if (msg.values) {
      for (var key of ['exboQrSettings', 'forumPlusThemeGradient', 'fpp_global_enabled', 'fpp_enabled_modules']) {
        values[key] = msg.values[key];
      }
      if (msg.includesQol) {
        values[qrKey] = Object.assign({}, local[qrKey], { enabled: true, showQuickReplyButton: false });
      }
    }
    await chrome.storage.local.set(values);
    sendResponse({ stage: msg.stage, applied: true });
  }).catch(function () {
    sendResponse(null);
  });
  return true;
}

function reloadOpenForumTabs(activateFirst) {
  chrome.tabs.query({ url: FORUM_URL_PATTERN }, function (tabs) {
    if (chrome.runtime.lastError || !Array.isArray(tabs)) {
      return;
    }

    if (activateFirst && tabs.length === 0) {
      chrome.tabs.create({ url: FORUM_HOME_URL }, function () {
        void chrome.runtime.lastError;
      });
      return;
    }

    tabs.forEach(function (tab, index) {
      if (!tab || typeof tab.id !== 'number') {
        return;
      }

      if (activateFirst && index === 0) {
        chrome.tabs.update(tab.id, { active: true }, function () {
          void chrome.runtime.lastError;
        });
      }

      chrome.tabs.reload(tab.id, { bypassCache: false }, function () {
        void chrome.runtime.lastError;
      });
    });
  });
}

chrome.runtime.onInstalled.addListener(function (details) {
  if (!details) {
    return;
  }

  if (details.reason === 'install') {
    chrome.storage.local.set({ [ONBOARDING_KEY]: true }, function () {
      void chrome.runtime.lastError;
      reloadOpenForumTabs(true);
    });
    return;
  }

  if (details.reason === 'update') {
    reloadOpenForumTabs(false);
    chrome.tabs.create({ url: chrome.runtime.getURL('whats-new.html') }, function () {
      void chrome.runtime.lastError;
    });
  }
});

var PROFILE_REQUEST_TIMEOUT_MS = 8000;
var IMAGE_REQUEST_TIMEOUT_MS = 20000;

function arrayBufferToBase64(buffer) {
  var bytes = new Uint8Array(buffer);
  var chunkSize = 0x4000;
  var parts = [];
  for (var i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
}

function detectImageMime(bytes, rawUrl, headerMime) {
  var hMime = String(headerMime || '').split(';')[0].trim().toLowerCase();
  if (hMime.indexOf('image/') === 0) {
    return hMime;
  }
  if (bytes && bytes.length >= 12) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif';
    if (
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
    if (bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
    if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
      return 'image/avif';
    }
  }
  if (bytes && bytes.length >= 5) {
    var headText = String.fromCharCode.apply(null, bytes.subarray(0, Math.min(256, bytes.length))).trim().toLowerCase();
    if (headText.indexOf('<svg') !== -1 || (headText.indexOf('<?xml') === 0 && headText.indexOf('<svg') !== -1)) {
      return 'image/svg+xml';
    }
  }
  var cleanUrl = String(rawUrl || '').split(/[?#]/)[0].toLowerCase();
  if (/\.png$/.test(cleanUrl)) return 'image/png';
  if (/\.jpe?g$/.test(cleanUrl)) return 'image/jpeg';
  if (/\.gif$/.test(cleanUrl)) return 'image/gif';
  if (/\.webp$/.test(cleanUrl)) return 'image/webp';
  if (/\.avif$/.test(cleanUrl)) return 'image/avif';
  if (/\.svg$/.test(cleanUrl)) return 'image/svg+xml';
  if (/\.bmp$/.test(cleanUrl)) return 'image/bmp';
  return '';
}

var SHORT_PUB_KEY = 'fpShortPublishCache';
var SHORT_RES_KEY = 'fpShortResolveCache';
var shortPubMem = {};
var shortResMem = {};
var shortCacheWriteQueue = Promise.resolve();

function cacheShortMapping(payload, token) {
  if (!payload || !token) return Promise.resolve();
  if (token.indexOf('d:') === 0 || !shortPubMem[payload]?.startsWith('d:')) {
    shortPubMem[payload] = token;
  }
  shortResMem[token] = payload;
  // Read and write both maps together, in the order the requests complete.
  shortCacheWriteQueue = shortCacheWriteQueue.then(async function () {
    var data = await chrome.storage.local.get([SHORT_PUB_KEY, SHORT_RES_KEY]);
    var pubMap = data && data[SHORT_PUB_KEY] && typeof data[SHORT_PUB_KEY] === 'object' ? data[SHORT_PUB_KEY] : {};
    var resMap = data && data[SHORT_RES_KEY] && typeof data[SHORT_RES_KEY] === 'object' ? data[SHORT_RES_KEY] : {};
    if (token.indexOf('d:') === 0 || !String(pubMap[payload] || '').startsWith('d:')) {
      pubMap[payload] = token;
    }
    resMap[token] = payload;
    var pubKeys = Object.keys(pubMap);
    while (pubKeys.length > 60) {
      delete pubMap[pubKeys.shift()];
    }
    var resKeys = Object.keys(resMap);
    while (resKeys.length > 100) {
      delete resMap[resKeys.shift()];
    }
    await chrome.storage.local.set({ [SHORT_PUB_KEY]: pubMap, [SHORT_RES_KEY]: resMap });
  }).catch(function () {});
  return shortCacheWriteQueue;
}

function ensureDpasteDnrRule() {
  try {
    if (
      typeof chrome === 'undefined' ||
      !chrome.declarativeNetRequest ||
      typeof chrome.declarativeNetRequest.updateDynamicRules !== 'function'
    ) {
      return Promise.resolve();
    }
    return chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: [9001],
      addRules: [
        {
          id: 9001,
          priority: 1,
          action: {
            type: 'modifyHeaders',
            requestHeaders: [
              { header: 'Origin', operation: 'remove' },
              { header: 'Referer', operation: 'remove' }
            ]
          },
          condition: {
            regexFilter: '^https://dpaste\\.org/(api/|[A-Za-z0-9_-]{3,24}/raw/?)$',
            resourceTypes: ['xmlhttprequest', 'other'],
            requestMethods: ['get', 'post']
          }
        }
      ]
    }).catch(function () {});
  } catch (_err) {
    return Promise.resolve();
  }
}

ensureDpasteDnrRule();

function publishToDpasteOrg(payload) {
  var body = new URLSearchParams({
    content: payload,
    lexer: '_text',
    expires: '31536000',
    format: 'json'
  });
  return ensureDpasteDnrRule().then(function () {
    return fetch('https://dpaste.org/api/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: body.toString(),
      signal: AbortSignal.timeout(PROFILE_REQUEST_TIMEOUT_MS)
    });
  }).then(function (resp) {
    if (!resp || !resp.ok) throw new Error('dpaste HTTP ' + (resp ? resp.status : 0));
    // dpaste can serve a JSON body with a text/html content type.
    return resp.json();
  }).then(function (json) {
    var m = json && typeof json.url === 'string' && json.url.match(/^https:\/\/dpaste\.org\/([A-Za-z0-9_-]{3,24})\/?$/);
    if (!m || !m[1]) throw new Error('Invalid dpaste response');
    return 'd:' + m[1];
  });
}

function publishToBpaSt(payload) {
  return fetch('https://bpa.st/api/v1/paste', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      expiry: '1month',
      files: [{ name: 'fpp.txt', lexer: 'text', content: payload }]
    }),
    signal: AbortSignal.timeout(PROFILE_REQUEST_TIMEOUT_MS)
  }).then(function (resp) {
    if (!resp || !resp.ok) throw new Error('bpast HTTP ' + (resp ? resp.status : 0));
    return resp.json();
  }).then(function (json) {
    var m = json && typeof json.link === 'string' && json.link.match(/^https:\/\/bpa\.st\/([A-Za-z0-9_-]{3,24})\/?$/);
    if (!m || !m[1]) throw new Error('Invalid bpast response');
    return 'b:' + m[1];
  });
}

function handlePublishShortProfile(msg, sendResponse) {
  var payload = typeof msg.payload === 'string' ? msg.payload.trim() : '';
  if (!/^FPP1:[A-Za-z0-9_-]{4,16384}$/.test(payload)) {
    sendResponse({ ok: false, error: 'Некорректный формат кода профиля.' });
    return false;
  }
  var memTok = shortPubMem[payload];
  if (memTok && memTok.indexOf('d:') === 0) {
    sendResponse({ ok: true, token: memTok, code: 'FPP2:' + memTok });
    return false;
  }

  chrome.storage.local.get([SHORT_PUB_KEY], function (data) {
    var fallbackTok = memTok;
    if (!chrome.runtime.lastError && data && data[SHORT_PUB_KEY] && typeof data[SHORT_PUB_KEY][payload] === 'string') {
      var cachedTok = data[SHORT_PUB_KEY][payload];
      if (/^[dbr]:[A-Za-z0-9_-]{3,24}$/.test(cachedTok)) {
        shortPubMem[payload] = cachedTok;
        shortResMem[cachedTok] = payload;
        if (cachedTok.indexOf('d:') === 0) {
          sendResponse({ ok: true, token: cachedTok, code: 'FPP2:' + cachedTok });
          return;
        }
        fallbackTok = cachedTok;
      }
    }

    publishToDpasteOrg(payload).catch(function () {
      return fallbackTok || publishToBpaSt(payload);
    }).then(async function (token) {
      await cacheShortMapping(payload, token);
      sendResponse({ ok: true, token: token, code: 'FPP2:' + token });
    }).catch(function () {
      sendResponse({ ok: false, error: 'Не удалось создать короткий код онлайн — проверьте соединение.' });
    });
  });
  return true;
}

function buildResolveUrl(token) {
  var m = String(token || '').trim().match(/^([dbr]):([A-Za-z0-9_-]{3,24})$/);
  if (!m) return '';
  if (m[1] === 'd') return 'https://dpaste.org/' + m[2] + '/raw';
  if (m[1] === 'b') return 'https://bpa.st/raw/' + m[2];
  return 'https://paste.rs/' + m[2];
}

function handleResolveShortProfile(msg, sendResponse) {
  var rawTok = typeof msg.token === 'string' ? msg.token.trim() : '';
  var m = rawTok.match(/^([dbr]):([A-Za-z0-9_-]{3,24})$/);
  if (!m) {
    sendResponse({ ok: false });
    return false;
  }
  var token = m[1] + ':' + m[2];
  if (shortResMem[token]) {
    sendResponse({ ok: true, payload: shortResMem[token] });
    return false;
  }

  chrome.storage.local.get([SHORT_RES_KEY], function (data) {
    if (!chrome.runtime.lastError && data && data[SHORT_RES_KEY] && typeof data[SHORT_RES_KEY][token] === 'string') {
      var cachedPayload = data[SHORT_RES_KEY][token];
      if (/^FPP1:[A-Za-z0-9_-]{4,16384}$/.test(cachedPayload)) {
        shortResMem[token] = cachedPayload;
        sendResponse({ ok: true, payload: cachedPayload });
        return;
      }
    }

    var targetUrl = buildResolveUrl(token);
    if (!targetUrl) {
      sendResponse({ ok: false });
      return;
    }
    var ready = m[1] === 'd' ? ensureDpasteDnrRule() : Promise.resolve();
    ready.then(function () {
      return fetch(targetUrl, {
        credentials: 'omit',
        cache: 'default',
        redirect: 'follow',
        signal: AbortSignal.timeout(PROFILE_REQUEST_TIMEOUT_MS)
      });
    })
      .then(function (resp) {
        if (!resp || !resp.ok) throw new Error('HTTP ' + (resp ? resp.status : 0));
        return resp.text();
      })
      .then(async function (text) {
        var clean = String(text || '').trim();
        if (!/^FPP1:[A-Za-z0-9_-]{4,32768}$/.test(clean)) {
          throw new Error('Invalid profile payload');
        }
        await cacheShortMapping(clean, token);
        sendResponse({ ok: true, payload: clean });
      })
      .catch(function () {
        sendResponse({ ok: false });
      });
  });
  return true;
}

async function readImageWithinLimit(resp, maxBytes) {
  var body = resp.body;
  if (!body) throw new Error('Empty image');
  if (Number(resp.headers.get('content-length')) > maxBytes) {
    await body.cancel();
    throw new Error('Image too large');
  }
  var reader = body.getReader();
  var chunks = [];
  var length = 0;
  try {
    while (true) {
      var part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw new Error('Image too large');
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!length) throw new Error('Empty image');
  var bytes = new Uint8Array(length);
  var offset = 0;
  chunks.forEach(function (chunk) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  });
  return bytes.buffer;
}

function handleImageFetchMessage(msg, sendResponse) {
  var isSample = msg.type === 'FP_SAMPLE_IMAGE_PIXELS';
  var rawUrl = typeof msg.url === 'string' ? msg.url.trim() : '';
  if (!/^https?:\/\/[^\s"'<>]+$/i.test(rawUrl)) {
    sendResponse({ ok: false });
    return false;
  }

  var isForumHost = /^https:\/\/([a-z0-9-]+\.)*exbo\.net(\/|$)/i.test(rawUrl);
  var maxBytes = isSample ? 32 * 1024 * 1024 : 20 * 1024 * 1024;
  fetch(rawUrl, {
    credentials: isForumHost ? 'include' : 'omit',
    cache: 'default',
    redirect: 'follow',
    signal: AbortSignal.timeout(IMAGE_REQUEST_TIMEOUT_MS)
  }).then(function (resp) {
    if (!resp || !resp.ok) {
      throw new Error('HTTP ' + (resp ? resp.status : 0));
    }
    var headerMime = (resp.headers && resp.headers.get('content-type')) || '';
    return readImageWithinLimit(resp, maxBytes).then(function (buf) {
      var bytes = new Uint8Array(buf);
      var mime = detectImageMime(bytes, rawUrl, headerMime);
      if (!mime) {
        throw new Error('Not an image');
      }

      if (
        isSample &&
        mime !== 'image/svg+xml' &&
        typeof createImageBitmap === 'function' &&
        typeof OffscreenCanvas === 'function'
      ) {
        var blob = new Blob([buf], { type: mime });
        return createImageBitmap(blob).then(function (bitmap) {
          try {
            var dim = 48;
            var canvas = new OffscreenCanvas(dim, dim);
            var ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('No 2d ctx');
            ctx.fillStyle = '#0b0e17';
            ctx.fillRect(0, 0, dim, dim);
            ctx.drawImage(bitmap, 0, 0, dim, dim);
            var px = ctx.getImageData(0, 0, dim, dim).data;
            sendResponse({ ok: true, pixels: Array.prototype.slice.call(px) });
          } finally {
            if (bitmap && typeof bitmap.close === 'function') {
              bitmap.close();
            }
          }
        }).catch(function () {
          if (buf.byteLength > 20 * 1024 * 1024) {
            throw new Error('Image too large for dataUrl fallback');
          }
          var fallbackUrl = 'data:' + mime + ';base64,' + arrayBufferToBase64(buf);
          sendResponse({ ok: true, dataUrl: fallbackUrl });
        });
      }

      var dataUrl = 'data:' + mime + ';base64,' + arrayBufferToBase64(buf);
      sendResponse({ ok: true, dataUrl: dataUrl });
    });
  }).catch(function () {
    sendResponse({ ok: false });
  });

  return true;
}

// Access to images on other sites is an optional permission. When a click-triggered action
// could not load an image without it, the content script asks here; a small extension page
// then explains why and requests the permission on the user's click.
var HOST_ACCESS_PAGE = 'permissions.html';
var HOST_ACCESS_WINDOW_KEY = 'fpHostAccessWindowId';
var HOST_ACCESS_REASONS = { palette: true, png: true, save: true };
var hostAccessOpening = null;

function hasHostAccessFor(url) {
  return new Promise(function (resolve) {
    var pattern = '';
    try {
      var parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') pattern = parsed.origin + '/*';
    } catch (_err) {
      pattern = '';
    }
    if (!pattern || !chrome.permissions || typeof chrome.permissions.contains !== 'function') {
      resolve(true);
      return;
    }
    chrome.permissions.contains({ origins: [pattern] }, function (granted) {
      void chrome.runtime.lastError;
      resolve(Boolean(granted));
    });
  });
}

function sessionArea() {
  return chrome.storage && chrome.storage.session ? chrome.storage.session : null;
}

function focusExistingHostAccessWindow() {
  var area = sessionArea();
  if (!area || !chrome.windows) return Promise.resolve(false);
  return new Promise(function (resolve) {
    area.get(HOST_ACCESS_WINDOW_KEY, function (data) {
      var id = data && data[HOST_ACCESS_WINDOW_KEY];
      if (chrome.runtime.lastError || typeof id !== 'number') {
        resolve(false);
        return;
      }
      chrome.windows.update(id, { focused: true }, function (win) {
        resolve(!chrome.runtime.lastError && Boolean(win));
      });
    });
  });
}

function openHostAccessPage(reason) {
  if (hostAccessOpening) return hostAccessOpening;
  var url = chrome.runtime.getURL(HOST_ACCESS_PAGE) + (HOST_ACCESS_REASONS[reason] ? '?reason=' + reason : '');
  hostAccessOpening = focusExistingHostAccessWindow().then(function (focused) {
    if (focused) return true;
    return new Promise(function (resolve) {
      // Firefox for Android has no windows API: fall back to a tab.
      if (!chrome.windows || typeof chrome.windows.create !== 'function') {
        chrome.tabs.create({ url: url }, function () {
          resolve(!chrome.runtime.lastError);
        });
        return;
      }
      chrome.windows.create({ url: url, type: 'popup', width: 580, height: 600, focused: true }, function (win) {
        if (chrome.runtime.lastError || !win) {
          resolve(false);
          return;
        }
        var area = sessionArea();
        if (area) {
          area.set({ [HOST_ACCESS_WINDOW_KEY]: win.id }, function () {
            void chrome.runtime.lastError;
          });
        }
        resolve(true);
      });
    });
  }).finally(function () {
    hostAccessOpening = null;
  });
  return hostAccessOpening;
}

function handleHostAccessRequest(msg, sendResponse) {
  var rawUrl = typeof msg.url === 'string' ? msg.url.trim() : '';
  hasHostAccessFor(rawUrl).then(function (granted) {
    if (granted) {
      sendResponse({ ok: true, granted: true, opened: false });
      return;
    }
    return openHostAccessPage(String(msg.reason || '')).then(function (opened) {
      sendResponse({ ok: true, granted: false, opened: opened });
    });
  }).catch(function () {
    sendResponse({ ok: false });
  });
  return true;
}

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || typeof msg.type !== 'string') {
    return false;
  }
  if (msg.type === 'FP_SAVE_STARTER_SELECTION') {
    return handleStarterSelection(msg, sender, sendResponse);
  }
  if (msg.type === 'FP_OPEN_HELP') {
    try {
      chrome.tabs.create({ url: chrome.runtime.getURL('help.html') }, function () {
        sendResponse({ ok: !chrome.runtime.lastError });
      });
      return true;
    } catch (_err) {
      sendResponse({ ok: false });
      return false;
    }
  }
  if (msg.type === 'FP_PUBLISH_SHORT_PROFILE') {
    return handlePublishShortProfile(msg, sendResponse);
  }
  if (msg.type === 'FP_RESOLVE_SHORT_PROFILE') {
    return handleResolveShortProfile(msg, sendResponse);
  }
  if (msg.type === 'FP_REQUEST_HOST_ACCESS') {
    return handleHostAccessRequest(msg, sendResponse);
  }
  if (msg.type === 'FP_FETCH_IMAGE_DATA_URL' || msg.type === 'FP_SAMPLE_IMAGE_PIXELS') {
    return handleImageFetchMessage(msg, sendResponse);
  }
  return false;
});

