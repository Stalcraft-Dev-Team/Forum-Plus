'use strict';

var FORUM_HOME_URL = 'https://forum.exbo.net/';
var ONBOARDING_KEY = 'forumPlusOnboardingPending';
var ENABLED_MODULES_KEY = 'fpp_enabled_modules';
var moduleSelectionQueue = Promise.resolve();

// Ползунок меняет одно число, а настройки могут содержать многомегабайтный фон.
// Последнее движение сохраняет сам фоновой скрипт, даже если вкладка уже закрыта.
var profileVolumeBatch = null;
function handleProfileVolume(msg, sender, sendResponse) {
  var meta = msg.writeMeta;
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(FORUM_HOME_URL) ||
      !Number.isInteger(msg.volume) || msg.volume < 0 || msg.volume > 100 ||
      typeof meta?.tabId !== 'string' || !meta.tabId || typeof meta.writeId !== 'string' ||
      !meta.writeId.startsWith(meta.tabId + ':')) {
    sendResponse(false);
    return false;
  }
  var batch = profileVolumeBatch;
  // Не переносим движение через другую запись настроек или правку другой вкладки.
  if (!batch || batch.queue !== moduleSelectionQueue || batch.tabId !== meta.tabId) {
    batch = profileVolumeBatch = { tabId: meta.tabId };
    var delay = new Promise(function (resolve) { setTimeout(resolve, 80); });
    batch.queue = moduleSelectionQueue = moduleSelectionQueue.then(async function () {
      await delay;
      var local = await chrome.storage.local.get(['exboQrSettings']);
      if (profileVolumeBatch === batch) profileVolumeBatch = null;
      var current = local.exboQrSettings || {};
      await chrome.storage.local.set({
        exboQrSettings: Object.assign({}, current, {
          ui: Object.assign({}, current.ui, { profileMusicVolume: batch.volume })
        }),
        forumPlusWriteMeta: { tabId: batch.tabId, writeId: batch.writeId, keys: ['exboQrSettings'] }
      });
      return true;
    }).catch(function () {
      if (profileVolumeBatch === batch) profileVolumeBatch = null;
      return false;
    });
  }
  batch.volume = msg.volume;
  batch.writeId = meta.writeId;
  batch.queue.then(sendResponse).catch(function () { /* Вкладка уже закрыта. */ });
  return true;
}

function handleModuleSelection(msg, sender, sendResponse) {
  var starter = msg.type === 'FP_SAVE_STARTER_SELECTION';
  var patch = msg.values?.[ENABLED_MODULES_KEY];
  var keepSettings = starter && !msg.values;
  var validPatch = patch && typeof patch === 'object' && !Array.isArray(patch) &&
    Object.entries(patch).every(function (entry) {
      return /^[a-z0-9][a-z0-9_-]*$/i.test(entry[0]) && typeof entry[1] === 'boolean';
    });
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(FORUM_HOME_URL) ||
      (starter && msg.stage !== 'complete' && msg.stage !== 'guide-pending') ||
      (!keepSettings && !validPatch)) {
    sendResponse(null);
    return false;
  }
  // Все вкладки, включая те, где нет Web Locks, меняют только выбранные ключи в одной очереди.
  moduleSelectionQueue = moduleSelectionQueue.then(async function () {
    var qrKey = 'fpp_mod_exbo-quick-reaction_settings';
    var previewKey = 'fpp_mod_thread-preview_settings';
    var keys = patch ? [ENABLED_MODULES_KEY] : [];
    if (patch && msg.values.exboQrSettings) keys.push('exboQrSettings', 'forumPlusThemeGradient');
    if (starter) keys.push(ONBOARDING_KEY);
    if (starter && msg.includesQol) keys.push(qrKey, previewKey);
    var local = await chrome.storage.local.get(keys);
    var values = {};
    if (starter) {
      var stage = local[ONBOARDING_KEY];
      // Повторная инструкция меняет набор только после явного подтверждения.
      if (((stage === 'complete' || stage === 'guide-pending') && !msg.reselect) ||
          (stage === 'reset-pending' && msg.reselect)) {
        return { stage: stage, applied: false };
      }
      values[ONBOARDING_KEY] = msg.stage;
    }
    if (msg.writeMeta) values.forumPlusWriteMeta = msg.writeMeta;
    if (patch) {
      var saved = local[ENABLED_MODULES_KEY];
      values[ENABLED_MODULES_KEY] = { ...(saved && typeof saved === 'object' ? saved : {}), ...patch };
      for (var key of ['exboQrSettings', 'forumPlusThemeGradient', 'fpp_global_enabled']) {
        if (Object.hasOwn(msg.values, key)) values[key] = msg.values[key];
      }
      // Стартовый набор и «Отключить функции» сохраняют выбор синхронизации
      // из той же очереди, даже если другая вкладка ещё не получила onChanged.
      if (values.exboQrSettings?.ui) {
        var current = local.exboQrSettings;
        var next = values.exboQrSettings;
        // Пока вкладка ждала очередь, другая могла изменить списки, тему
        // или градиент. Применяем лишь те поля, которыми управляет набор.
        if (current?.ui && Array.isArray(msg.enhancementKeys)) {
          var selected = Object.fromEntries(msg.enhancementKeys.filter(key => Object.hasOwn(next.ui, key))
            .map(key => [key, next.ui[key]]));
          next.ui = { ...current.ui, ...selected };
          if (current.customTheme) next.customTheme = current.customTheme;
        }
        // Отзыв из другой вкладки мог ещё не дойти до окна выбора набора.
        if (starter && msg.retainSevenTv && current?.ui?.sevenTvEnabled !== true) {
          next.ui.sevenTvEnabled = false;
        }
        if (values.forumPlusThemeGradient && local.forumPlusThemeGradient) {
          values.forumPlusThemeGradient = { ...local.forumPlusThemeGradient, enabled: false };
        }
        if (Number.isSafeInteger(current?.storageUpdatedAt) && current.storageUpdatedAt >= next.storageUpdatedAt) {
          next.storageUpdatedAt = current.storageUpdatedAt + 1;
        }
        var cloudEnabled = current?.ui?.cloudSyncEnabled === true;
        values.exboQrSettings.ui.cloudSyncEnabled = cloudEnabled;
        if (local.exboQrSettings) values.exboQrSettings.ui.userNotes = local.exboQrSettings.ui?.userNotes || {};
        if (!cloudEnabled) delete values.exboQrSettings.cloudWriteId;
        else if (msg.writeMeta?.writeId) values.exboQrSettings.cloudWriteId = msg.writeMeta.writeId;
      }
      if (starter && msg.includesQol) {
        values[qrKey] = Object.assign({}, local[qrKey], { enabled: true, showQuickReplyButton: false });
        // У превью есть отдельный выключатель внутри модуля. Остальные параметры карточки сохраняем.
        if (patch['thread-preview'] && local[previewKey]?.enabled === false) {
          values[previewKey] = { ...local[previewKey], enabled: true };
        }
      }
    }
    await chrome.storage.local.set(values);
    var result = starter ? { stage: msg.stage, applied: true } : { ok: true };
    if (values.exboQrSettings?.ui) {
      result.storageUpdatedAt = values.exboQrSettings.storageUpdatedAt;
      result.cloudSyncEnabled = values.exboQrSettings.ui.cloudSyncEnabled;
      result.userNotes = values.exboQrSettings.ui.userNotes;
    }
    return result;
  }).then(sendResponse, function () { sendResponse(null); }).catch(function () { /* Вкладка закрылась. */ });
  return true;
}

function openForumForOnboarding(upgraded) {
  var entry = upgraded ? 'update' : '1';
  chrome.storage.local.set({ [ONBOARDING_KEY]: 'welcome-pending' }, function () {
    chrome.tabs.create({
      url: chrome.runtime.lastError ? FORUM_HOME_URL : FORUM_HOME_URL + '?forumplus-welcome=' + entry
    }, function () {
      void chrome.runtime.lastError;
    });
  });
}

// Версия, добавившая текущие карточки анонса. Учитываем и пропуск нескольких релизов.
// Сохраняем старое имя ключа, чтобы не повторять показ при обновлении или перезагрузке.
const featureIntroVersion = '1.0.9';
function supportsFeatureIntro(version) {
  const parts = version.split('.').map(Number);
  const minimum = featureIntroVersion.split('.').map(Number);
  for (let i = 0; i < minimum.length; i++) {
    if ((parts[i] || 0) !== minimum[i]) return (parts[i] || 0) > minimum[i];
  }
  return true;
}

chrome.runtime.onInstalled.addListener(async function (details) {
  if (details.reason !== 'update' || !details.previousVersion) return;
  const version = chrome.runtime.getManifest().version;
  if (supportsFeatureIntro(version) && !supportsFeatureIntro(details.previousVersion)) {
    await chrome.storage.local.set({ fpp_7tv_intro_version: version });
  }
});

chrome.runtime.onInstalled.addListener(function (details) {
  if (!details) {
    return;
  }

  var version = chrome.runtime.getManifest?.().version;
  if (details.reason === 'install' || (details.reason === 'update' &&
      version === '1.0.5' && details.previousVersion && details.previousVersion !== version)) {
    openForumForOnboarding(details.reason === 'update');
    return;
  }

  if (details.reason === 'update') {
    // У форума может быть открыт редактор с несохранённым текстом.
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

// One initialization per worker. Neither storage nor the rules API should stall a profile read.
var dpasteRuleReady;
function profileReadWithDeadline(read) {
  return new Promise(function (resolve) {
    var timer = setTimeout(finish, 1000);
    function finish(value) {
      clearTimeout(timer);
      resolve(value);
    }
    Promise.resolve().then(read).then(finish, function () { finish(); });
  });
}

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

  profileReadWithDeadline(function () {
    return chrome.storage.local.get([SHORT_RES_KEY]);
  }).then(async function (data) {
    var cachedPayload = data?.[SHORT_RES_KEY]?.[token];
    if (typeof cachedPayload === 'string' && /^FPP1:[A-Za-z0-9_-]{4,32768}$/.test(cachedPayload)) {
      shortResMem[token] = cachedPayload;
      return cachedPayload;
    }

    if (m[1] === 'd') await profileReadWithDeadline(function () { return dpasteRuleReady; });
    var resp = await fetch(buildResolveUrl(token), {
      credentials: 'omit',
      signal: AbortSignal.timeout(PROFILE_REQUEST_TIMEOUT_MS)
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    var clean = (await resp.text()).trim();
    if (!/^FPP1:[A-Za-z0-9_-]{4,32768}$/.test(clean)) throw new Error('Invalid profile payload');
    // The in-memory entry is synchronous. Do not hold the response open for a disk write.
    void cacheShortMapping(clean, token);
    return clean;
  }).then(function (payload) {
    sendResponse({ ok: true, payload: payload });
  }, function () { sendResponse({ ok: false }); });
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

// До 64 смайлов одной PNG-карточки могут ждать одного чтения настроек.
var sevenTvImageSettings = null;
async function fetchBackgroundImage(rawUrl, session) {
  var isForumHost = /^https:\/\/([a-z0-9-]+\.)*exbo\.net(\/|$)/i.test(rawUrl);
  var options = {
    credentials: isForumHost ? 'include' : 'omit',
    cache: 'default',
    redirect: 'follow',
    signal: AbortSignal.timeout(IMAGE_REQUEST_TIMEOUT_MS)
  };
  if (session) {
    if (!sevenTvImageSettings) {
      sevenTvImageSettings = chrome.storage.local.get(['fpp_global_enabled', 'exboQrSettings'])
        .then(isSevenTvEnabled, function () { return false; })
        .finally(function () { if (!session.aborted) sevenTvImageSettings = null; });
    }
    if (!await sevenTvImageSettings || session.aborted) return null;
    options.credentials = 'omit';
    options.referrerPolicy = 'no-referrer';
    options.signal = AbortSignal.any([session, options.signal]);
  }
  return fetch(rawUrl, options);
}

function handleImageFetchMessage(msg, sendResponse) {
  var isSample = msg.type === 'FP_SAMPLE_IMAGE_PIXELS';
  var rawUrl = typeof msg.url === 'string' ? msg.url.trim() : '';
  if (!/^https?:\/\/[^\s"'<>]+$/i.test(rawUrl)) {
    sendResponse({ ok: false });
    return false;
  }

  var session = msg.sevenTv === true && !isSample ? sevenTvSessionSignal() : null;
  var maxBytes = isSample ? 32 * 1024 * 1024 : 20 * 1024 * 1024;
  fetchBackgroundImage(rawUrl, session).then(function (resp) {
    if (session && (!resp || session.aborted)) return sendResponse({ ok: false, cancelled: true });
    if (!resp || !resp.ok) {
      throw new Error('HTTP ' + (resp ? resp.status : 0));
    }
    var headerMime = (resp.headers && resp.headers.get('content-type')) || '';
    return readImageWithinLimit(resp, maxBytes).then(function (buf) {
      session?.throwIfAborted();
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
    sendResponse(session?.aborted ? { ok: false, cancelled: true } : { ok: false });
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

// Страница SoundCloud открывается отдельно от окна картинок с доступом ко всем сайтам.
const SOUND_CLOUD_ORIGINS = [
  'https://on.soundcloud.com/*', 'https://soundcloud.com/*', 'https://api-v2.soundcloud.com/*',
  'https://a-v2.sndcdn.com/*', 'https://wave.sndcdn.com/*'
];

function hasSoundCloudAccess() {
  return new Promise(function (resolve) {
    chrome.permissions.contains({ origins: SOUND_CLOUD_ORIGINS }, function (granted) {
      resolve(!chrome.runtime.lastError && granted === true);
    });
  }).catch(() => false);
}

async function requestSoundCloudAccess() {
  if (await hasSoundCloudAccess()) return { ok: true, granted: true };
  return new Promise(function (resolve) {
    chrome.tabs.create({ url: chrome.runtime.getURL(HOST_ACCESS_PAGE) + '?reason=soundcloud' }, function (tab) {
      resolve(chrome.runtime.lastError || !tab ? { ok: false } : { ok: true, opened: true });
    });
  });
}

let profileMusicController;
function cancelSoundCloudRequests(reason) {
  profileMusicController?.abort(new Error(reason));
  profileMusicController = null;
  profileMusicCache.clear();
}

chrome.permissions?.onRemoved?.addListener(function (removed) {
  if (!removed.origins?.length) return;
  // После пробуждения worker контроллера уже нет, но во вкладках ещё могут играть треки.
  hasSoundCloudAccess().then(async function (granted) {
    if (granted) return;
    cancelSoundCloudRequests('permission');
    const tabs = await chrome.tabs.query({ url: FORUM_HOME_URL + '*' });
    await Promise.allSettled(tabs.map(tab =>
      chrome.tabs.sendMessage(tab.id, { type: 'FP_SOUNDCLOUD_ACCESS_REMOVED' })));
  }).catch(function () {
    // Вкладка могла закрыться. Отложенный запуск отдельно проверяет доступ через фон.
  });
});

chrome.storage?.onChanged?.addListener(function (changes, area) {
  if (area !== 'local') return;
  if (changes.fpp_global_enabled?.newValue === false ||
      (changes.exboQrSettings && changes.exboQrSettings.newValue?.ui?.profileMusicEnabled !== true)) {
    cancelSoundCloudRequests('disabled');
  }
});

async function handleProfileMusic(link, skipped, infoOnly) {
  // Отмена должна охватывать и чтение настроек. Устаревший ответ get
  // может прийти уже после отключения музыки или всего расширения.
  const youtube = link.startsWith('https://youtu.be/');
  if (!youtube && !profileMusicController) profileMusicController = new AbortController();
  const session = profileMusicController?.signal;
  const stored = await chrome.storage.local.get(['fpp_global_enabled', 'exboQrSettings']).catch(() => ({}));
  if (stored.fpp_global_enabled === false || stored.exboQrSettings?.ui?.profileMusicEnabled !== true) {
    return { error: 'disabled' };
  }
  if (youtube) return resolveYouTube(link);
  session.throwIfAborted();
  if (!await hasSoundCloudAccess()) return { error: 'permission' };
  session.throwIfAborted();
  const signal = AbortSignal.any([session, AbortSignal.timeout(18000)]);
  const result = await (infoOnly
    ? resolveSoundCloud(link, signal, false, [], true)
    : resolveProfileMusic(link, skipped, signal));
  // Событие onRemoved иногда приходит уже после ответа или чтения кэша.
  if (!await hasSoundCloudAccess()) return { error: 'permission' };
  session.throwIfAborted();
  return result;
}

var sevenTvCacheKey = 'fpp_mod_seven-tv_globalEmotes';
var sevenTvCacheTtl = 12 * 60 * 60 * 1000;
var sevenTvRequest = null;
var sevenTvKnownNamesKey = 'fpp_mod_seven-tv_knownNames';
var sevenTvKnownNamesWrite = Promise.resolve();
var sevenTvPendingNames = new Map();
var sevenTvUnresolvedNames = new Map();
var sevenTvLookupSlots = Array.from({ length: 2 }, function () { return Promise.resolve(); });
var sevenTvNextSlot = 0;
var sevenTvLookupWindow = 10000;
var sevenTvLookupTimes = [];
var sevenTvMaxLookupPages = 2;
var sevenTvRetryUntil = null;
var sevenTvRateLimitDelay = 1000;
var sevenTvRateLimitGeneration = 0;
var sevenTvCacheWrite = Promise.resolve();
var sevenTvController = null;
chrome.storage?.onChanged?.addListener(function (changes, area) {
  if (area !== 'local') return;
  var disabled = changes.exboQrSettings && changes.exboQrSettings.newValue?.ui?.sevenTvEnabled !== true;
  if (!disabled && changes.fpp_global_enabled?.newValue !== false) return;
  sevenTvController?.abort();
  sevenTvController = null;
  sevenTvImageSettings = null;
  sevenTvPendingNames.clear();
  sevenTvRequest = null;
});

function sevenTvSessionSignal() {
  if (!sevenTvController) sevenTvController = new AbortController();
  return sevenTvController.signal;
}

// В пределах браузера timeOrigin + now() даёт общую шкалу даже после
// перезапуска worker. Перевод системных часов её не сдвигает.
function sevenTvNow() {
  if (!globalThis.performance) return Date.now();
  return Math.floor(performance.timeOrigin + performance.now());
}

function sevenTvRetryInfo(until) {
  var retryAfterMs = Math.max(0, until - sevenTvNow());
  return { retryAt: Date.now() + retryAfterMs, retryAfterMs: retryAfterMs, retryUntil: until };
}

// Срок по системным часам на момент получения сообщения. У каждого клиента
// общего запроса своя точка отсчёта. В кэш и в запрос к 7TV она не попадает.
function sevenTvClientReply(result, initialOffset) {
  if (!Number.isSafeInteger(result?.retryUntil)) return result;
  return { ...result, retryAtRequest: result.retryUntil + initialOffset };
}

// Восстанавливаем один раз: повторное чтение старой записи из параллельного
// запроса не должно вернуть уже отработанную паузу.
function restoreSevenTvPause(entry, now) {
  sevenTvRetryUntil = 0;
  if (!Number.isSafeInteger(entry?.retryAt)) return;
  if (Number.isSafeInteger(entry.retryUntil) && Number.isSafeInteger(entry.retryAfterMs) && entry.retryAfterMs > 0) {
    var left = entry.retryUntil - now;
    var wallNow = Date.now();
    var wallLeft = entry.retryAt - wallNow;
    // После полного перезапуска timeOrigin снова близок к системным часам.
    // Возврат часов при перезапуске одного worker выглядит так же. Если
    // оба срока возможны, берём больший остаток, чтобы не повторить запрос раньше.
    // Допуск на округление относится к текущим часам. Даже небольшой
    // исходный сдвиг может оказаться больше остатка паузы.
    var savedSkew = Math.abs(entry.retryUntil - entry.retryAt);
    var currentSkew = Math.abs(now - wallNow);
    // До и после перезапуска timeOrigin может округлиться в разные стороны.
    // Допуск относится к каждому замеру отдельно.
    var rounding = currentSkew <= 100 && savedSkew <= 100;
    if ((rounding || (currentSkew < savedSkew && currentSkew <= 1000)) &&
        (left > entry.retryAfterMs || wallLeft > left) && wallLeft <= entry.retryAfterMs) {
      left = wallLeft;
    }
    // Если после перезапуска браузера сбросились обе шкалы, время простоя
    // неизвестно. Один раз ждём сохранённый остаток и записываем новый срок.
    sevenTvRetryUntil = now + Math.min(left, entry.retryAfterMs);
    if (sevenTvRetryUntil === entry.retryUntil) return;
  } else {
    // У старой версии был только срок по системным часам.
    sevenTvRetryUntil = now + Math.max(0, entry.retryAt - Date.now());
  }
  if (sevenTvRetryUntil > now) return saveSevenTvGlobalCache();
}

// До перезапуска браузера ещё можно перенести точный остаток на новые
// системные часы. Не переписываем кэш из-за округления таймеров браузером.
function sevenTvPauseNeedsUpdate(entry, pause) {
  return entry?.retryUntil === pause.retryUntil && pause.retryAfterMs > 0 &&
    Math.abs(entry.retryAt - pause.retryAt) > 100;
}

// Ответ глобального набора и 429 из другой вкладки могут прийти одновременно.
function saveSevenTvGlobalCache(result, refreshPause) {
  sevenTvCacheWrite = sevenTvCacheWrite.then(async function () {
    var entry = result || { ...(await chrome.storage.local.get(sevenTvCacheKey))[sevenTvCacheKey] };
    var pause = sevenTvRetryInfo(sevenTvRetryUntil);
    if (refreshPause && !sevenTvPauseNeedsUpdate(entry, pause)) return;
    if (pause.retryAfterMs) {
      entry = { ...entry, ...pause };
    } else {
      delete entry.retryAt;
      delete entry.retryUntil;
      delete entry.retryAfterMs;
    }
    await chrome.storage.local.set({ [sevenTvCacheKey]: entry });
  }).catch(function () {});
  return sevenTvCacheWrite;
}

function isSevenTvEnabled(stored) {
  return stored.fpp_global_enabled !== false && stored.exboQrSettings?.ui?.sevenTvEnabled === true;
}

// Открытие каталога может обойтись без сети. Срок общей паузы всё равно
// нужно уточнить до перезапуска браузера, пока доступна прежняя шкала времени.
function syncSevenTvPause(entry, now) {
  if (sevenTvRetryUntil === null) {
    var saving = restoreSevenTvPause(entry, now);
    if (saving) return saving;
  }
  if (sevenTvRetryUntil > now) {
    var pause = sevenTvRetryInfo(sevenTvRetryUntil);
    if (sevenTvPauseNeedsUpdate(entry, pause)) return saveSevenTvGlobalCache(null, true);
  } else if (sevenTvRetryUntil) {
    sevenTvRetryUntil = 0;
    return saveSevenTvGlobalCache();
  }
}

async function fetchSevenTv(url, options, signal, automatic = false) {
  // В очереди могут оставаться запросы из вкладок, открытых до выключения.
  signal.throwIfAborted();
  var stored = await chrome.storage.local.get(['fpp_global_enabled', 'exboQrSettings', sevenTvCacheKey]);
  if (!isSevenTvEnabled(stored)) return null;
  signal.throwIfAborted();
  var now = sevenTvNow();
  var saving = syncSevenTvPause(stored[sevenTvCacheKey], now);
  if (saving) {
    await saving;
    signal.throwIfAborted();
    now = sevenTvNow();
  }
  if (sevenTvRetryUntil > now) return sevenTvRetryInfo(sevenTvRetryUntil);
  // Ручной поиск не ждёт фоновой очереди. Считаем каждую страницу, а не только имя.
  if (automatic) {
    while (sevenTvLookupTimes.length && sevenTvLookupTimes[0] + sevenTvLookupWindow <= now) sevenTvLookupTimes.shift();
    if (sevenTvLookupTimes.length >= 8) return sevenTvRetryInfo(sevenTvLookupTimes[0] + sevenTvLookupWindow);
    sevenTvLookupTimes.push(now);
  }
  var rateLimitGeneration = sevenTvRateLimitGeneration;
  var wallOffset = Date.now() - now;
  var response = await fetch(url, {
    ...options,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)])
  });
  if (response.status !== 429) {
    // Старый ответ может прийти уже после снятия паузы и начала повтора.
    if (response.ok && rateLimitGeneration === sevenTvRateLimitGeneration) sevenTvRateLimitDelay = 1000;
    return response;
  }
  var header = response.headers?.get('Retry-After')?.trim() || '';
  now = sevenTvNow();
  var serverDate = Date.parse(response.headers?.get('Date'));
  // Без Date берём системное время начала запроса и добавляем длительность
  // по монотонным часам. Так учитываем коррекцию до запроса и игнорируем её во время загрузки.
  var delay = /^\d+$/.test(header) ? Number(header) * 1000
    : Date.parse(header) - (Number.isFinite(serverDate) ? serverDate : now + wallOffset);
  if (!Number.isSafeInteger(now + delay) || delay < 0) delay = 60000;
  // Одновременные отказы относятся к одной паузе. Удлиняем только следующую,
  // при этом Retry-After сервиса всегда задаёт нижнюю границу ожидания.
  if (now >= sevenTvRetryUntil) {
    sevenTvRateLimitGeneration++;
    sevenTvRetryUntil = now + sevenTvRateLimitDelay;
    sevenTvRateLimitDelay = Math.min(60000, sevenTvRateLimitDelay * 2);
  }
  sevenTvRetryUntil = Math.max(sevenTvRetryUntil, now + delay);
  await saveSevenTvGlobalCache();
  return { ...sevenTvRetryInfo(sevenTvRetryUntil), rateLimited: true };
}
var sevenTvSearchQuery = 'query ForumPlusEmotes($query: String, $page: Int, $exact: Boolean!) {'
  + ' emotes { search(query: $query, page: $page, perPage: 36, filters: { exactMatch: $exact },'
  + ' sort: { sortBy: TOP_ALL_TIME, order: DESCENDING }) { items { id defaultName } pageCount } } }';

async function searchSevenTvEmotes(query, page, exact, signal) {
  if (typeof query !== 'string' || query.length > 100 || !Number.isSafeInteger(page) || page < 1) return null;
  query = query.trim();
  var response = await fetchSevenTv('https://api.7tv.app/v4/gql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sevenTvSearchQuery, variables: { query: query, page: page, exact: exact === true } }),
  }, signal, exact);
  if (response?.retryAt) return response;
  if (!response?.ok) return null;
  var payload = await response.json();
  var results = payload.data?.emotes?.search;
  if (!Array.isArray(results?.items) || !Number.isSafeInteger(results.pageCount)) return null;
  var items = results.items
      .filter(function (entry) {
        return validSevenTvName(entry?.defaultName) && validSevenTvId(entry.id);
      })
      .map(function (entry) { return { name: entry.defaultName, id: entry.id }; });
  return { items: items, hasMore: page < results.pageCount };
}

function validSevenTvName(name) {
  return typeof name === 'string' && /^[^\s:]{1,100}$/u.test(name);
}

function validSevenTvId(id) {
  return typeof id === 'string' && /^[a-z\d]{24,26}$/i.test(id);
}

// И полный набор, и подбор по имени должны видеть один и тот же кэш.
function readSevenTvGlobalCache(entry) {
  if (!Number.isSafeInteger(entry?.timestamp) || entry.timestamp < 0 ||
      !entry.emotes || typeof entry.emotes !== 'object' || Array.isArray(entry.emotes)) return null;
  var names = Object.entries(entry.emotes);
  if (!names.length || !names.every(function ([name, id]) { return validSevenTvName(name) && validSevenTvId(id); })) return null;
  // После перевода часов старый набор годится только на случай отказа API.
  return { timestamp: entry.timestamp > Date.now() ? 0 : entry.timestamp, emotes: entry.emotes };
}

function sevenTvKnownNames(value) {
  return Array.isArray(value) ? value.filter(function (item) {
    return validSevenTvName(item?.name) && validSevenTvId(item.id);
  }) : [];
}

function rememberSevenTvEmote(emote) {
  var write = sevenTvKnownNamesWrite.then(async function () {
    var stored = await chrome.storage.local.get(sevenTvKnownNamesKey);
    var previous = sevenTvKnownNames(stored[sevenTvKnownNamesKey]);
    var existing = previous.find(function (item) { return item.name === emote.name; });
    if (existing) return existing.id;
    var next = previous.slice(-1023);
    next.push(emote);
    await chrome.storage.local.set({ [sevenTvKnownNamesKey]: next });
    return emote.id;
  }).catch(function () { return emote.id; });
  sevenTvKnownNamesWrite = write;
  return write;
}

async function fetchSevenTvEmoteId(name, page, signal) {
  signal.throwIfAborted();
  var stored = await chrome.storage.local.get([sevenTvKnownNamesKey, sevenTvCacheKey]).catch(function () { return {}; });
  var globals = readSevenTvGlobalCache(stored[sevenTvCacheKey])?.emotes;
  if (globals && Object.hasOwn(globals, name)) return globals[name];
  var named = sevenTvKnownNames(stored[sevenTvKnownNamesKey]).find(function (item) { return item.name === name; });
  if (named) return named.id;
  if ((sevenTvUnresolvedNames.get(name) || 0) > sevenTvNow()) return { missing: true };

  var results;
  do {
    results = await searchSevenTvEmotes(name, page, true, signal);
    if (!results || signal.aborted) return null;
    if (results.retryAt) return { ...results, page: page };
    var exact = results.items.find(function (item) { return item.name === name; });
    if (exact) return rememberSevenTvEmote(exact);
    page++;
  } while (results.hasMore && page <= sevenTvMaxLookupPages);

  if (sevenTvUnresolvedNames.size >= 1024) sevenTvUnresolvedNames.delete(sevenTvUnresolvedNames.keys().next().value);
  sevenTvUnresolvedNames.set(name, sevenTvNow() + 60 * 1000);
  return { missing: true };
}

function startSevenTvLookup(name, page) {
  var job = { controller: new AbortController(), clients: new Set() };
  var signal = AbortSignal.any([sevenTvSessionSignal(), job.controller.signal]);
  var slot = sevenTvNextSlot++ % sevenTvLookupSlots.length;
  job.result = sevenTvLookupSlots[slot].then(function () {
    return fetchSevenTvEmoteId(name, page, signal);
  }).catch(function () { return null; }).finally(function () {
    if (sevenTvPendingNames.get(name) === job) sevenTvPendingNames.delete(name);
  });
  sevenTvPendingNames.set(name, job);
  sevenTvLookupSlots[slot] = job.result;
  return job;
}

// Только сигнал очереди. Сами настройки и избранное читает и сохраняет вкладка.
// Отключение порта освобождает очередь и при закрытии вкладки до начала записи.
var sevenTvFavoritesQueue = Promise.resolve();
function queueForumWrite(port, previous) {
  var connected = true;
  var done = new Promise(function (resolve) {
    port.onDisconnect.addListener(function () {
      connected = false;
      resolve();
    });
  });
  return previous.then(function () {
    if (!connected) return;
    try { port.postMessage(true); } catch (_err) { return; }
    return done;
  });
}

// Один автоматический показ на профиль, в том числе между окнами Firefox.
var releaseIntroOwner = null;
chrome.runtime.onConnect?.addListener(function (port) {
  if (!['FP_RESOLVE_7TV_EMOTE', 'FP_EDIT_7TV_FAVORITES', 'FP_EDIT_SETTINGS', 'FP_RELEASE_INTRO'].includes(port.name)) return;
  if (port.sender?.id !== chrome.runtime.id || !port.sender?.url?.startsWith(FORUM_HOME_URL)) {
    port.disconnect();
    return;
  }
  if (port.name === 'FP_RELEASE_INTRO') {
    if (releaseIntroOwner) {
      port.disconnect();
      return;
    }
    releaseIntroOwner = port;
    function releaseIntro() {
      if (releaseIntroOwner === port) releaseIntroOwner = null;
    }
    port.onDisconnect.addListener(releaseIntro);
    // Вкладка поддерживает service worker сообщениями, пока открыто окно.
    port.onMessage.addListener(function () {});
    try { port.postMessage(true); } catch (_err) { releaseIntro(); }
    return;
  }
  if (port.name === 'FP_EDIT_7TV_FAVORITES') {
    sevenTvFavoritesQueue = queueForumWrite(port, sevenTvFavoritesQueue);
    return;
  }
  if (port.name === 'FP_EDIT_SETTINGS') {
    // У импорта уже может быть блокировка избранного. Настройки и
    // стартовые наборы используют свою очередь и не ждут избранное.
    moduleSelectionQueue = queueForumWrite(port, moduleSelectionQueue);
    return;
  }
  // Прерываем общий запрос имени, только если он больше никому не нужен.
  var job;
  port.onMessage.addListener(function (msg) {
    var name = msg?.name;
    if (job || !validSevenTvName(name) || !/^[\p{L}\p{N}_-]+$/u.test(name) || /^\d+$/.test(name)) {
      port.disconnect();
      return;
    }
    var initialOffset = Date.now() - sevenTvNow();
    job = sevenTvPendingNames.get(name) || startSevenTvLookup(name, msg.page === 2 ? 2 : 1);
    job.clients.add(port);
    port.onDisconnect.addListener(function () {
      job.clients.delete(port);
      if (!job.clients.size && sevenTvPendingNames.get(name) === job) {
        sevenTvPendingNames.delete(name);
        job.controller.abort();
      }
    });
    job.result.then(function (result) {
      if (!job.clients.delete(port)) return;
      try { port.postMessage(sevenTvClientReply(result, initialOffset)); } catch (_err) { /* Вкладка уже закрыта. */ }
    });
  });
});

async function loadSevenTvGlobalEmotes(signal) {
  var stored = await chrome.storage.local.get(sevenTvCacheKey).catch(function () { return {}; });
  var cached = readSevenTvGlobalCache(stored[sevenTvCacheKey]);
  var age = cached ? Date.now() - cached.timestamp : Infinity;
  // Пауза других запросов в общем кэше не требует перезагрузки свежего набора.
  if (age >= 0 && age < sevenTvCacheTtl) {
    var entry = stored[sevenTvCacheKey];
    if (Number.isSafeInteger(entry.retryAt) && !signal.aborted) {
      var consent = await chrome.storage.local.get(['fpp_global_enabled', 'exboQrSettings']).catch(function () { return {}; });
      if (!signal.aborted && isSevenTvEnabled(consent)) await syncSevenTvPause(entry, sevenTvNow());
    }
    return cached;
  }

  try {
    var response = await fetchSevenTv('https://api.7tv.app/v3/emote-sets/global', {}, signal);
    if (!response) return cached;
    if (response.retryAt) return { ...cached, ...response };
    if (!response.ok) throw new Error('7TV HTTP ' + response.status);
    var payload = await response.json();
    if (!Array.isArray(payload?.emotes) || !payload.emotes.length) return cached;

    var emotes = Object.create(null);
    for (var entry of payload.emotes) {
      if (!validSevenTvName(entry?.name) || !validSevenTvId(entry.id)) return cached;
      emotes[entry.name] = entry.id;
    }

    var result = { timestamp: Date.now(), emotes: emotes };
    await saveSevenTvGlobalCache(result);
    return result;
  } catch (_err) {
    return cached;
  }
}

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || typeof msg.type !== 'string') {
    return false;
  }
  if (msg.type === 'FP_SAVE_PROFILE_VOLUME') return handleProfileVolume(msg, sender, sendResponse);
  if (msg.type === 'FP_REQUEST_SOUNDCLOUD_ACCESS') {
    if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(FORUM_HOME_URL)) {
      sendResponse({ ok: false });
      return false;
    }
    requestSoundCloudAccess().then(sendResponse, () => sendResponse({ ok: false }));
    return true;
  }
  if (msg.type === 'FP_PROFILE_MUSIC_FAILED') {
    if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(FORUM_HOME_URL)) return false;
    const link = normalizeProfileMusicUrl(msg.url);
    const cached = profileMusicCache.get(link);
    if (cached) cached.request.then(stream => {
      if (stream.url === msg.streamUrl && profileMusicCache.get(link) === cached) profileMusicCache.delete(link);
    }, () => {});
    sendResponse({ ok: true });
    return false;
  }
  if (msg.type === 'FP_RESOLVE_PROFILE_MUSIC' || msg.type === 'FP_PROFILE_MUSIC_INFO') {
    if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(FORUM_HOME_URL)) return false;
    const link = normalizeProfileMusicUrl(msg.url);
    if (!link) return false;
    const skipped = Array.isArray(msg.skipped)
      ? msg.skipped.filter(n => Number.isSafeInteger(n) && n >= 0).slice(0, 2) : [];
    const request = handleProfileMusic(link, skipped, msg.type === 'FP_PROFILE_MUSIC_INFO');
    request.then(sendResponse, error => {
      const known = ['login', 'unavailable', 'format', 'share', 'track', 'client', 'permission', 'disabled'];
      const code = error.name === 'TimeoutError' ? 'timeout' : error.message;
      if (error.retryAt) sendResponse({ error: 'rateLimit', retryAt: error.retryAt });
      else sendResponse({ error: known.includes(code) || code === 'timeout' ? code : 'network' });
    });
    return true;
  }
  if (msg.type === 'FP_SAVE_STARTER_SELECTION' || msg.type === 'FP_UPDATE_MODULE_SELECTION') {
    return handleModuleSelection(msg, sender, sendResponse);
  }
  if (msg.type === 'FP_GET_7TV_GLOBAL_EMOTES' || msg.type === 'FP_SEARCH_7TV_EMOTES') {
    const initialOffset = Date.now() - sevenTvNow();
    const reply = result => sendResponse(sevenTvClientReply(result, initialOffset));
    if (msg.type === 'FP_SEARCH_7TV_EMOTES') {
      searchSevenTvEmotes(msg.query, msg.page, false, sevenTvSessionSignal()).then(reply, () => sendResponse(null));
      return true;
    }
    if (!sevenTvRequest) {
      var signal = sevenTvSessionSignal();
      sevenTvRequest = loadSevenTvGlobalEmotes(signal).finally(function () {
        if (!signal.aborted) sevenTvRequest = null;
      });
    }
    sevenTvRequest.then(reply, () => sendResponse(null));
    return true;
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

dpasteRuleReady = ensureDpasteDnrRule();


// Сетевые запросы музыки не используют форумную сессию. Подписанные URL живут только в памяти.
const profileMusicCache = new Map();
let clientLookup;
let soundCloudRetryAt = 0;

function soundCloudBackoff(response) {
  const now = Date.now();
  if (response) {
    const header = response.headers?.get('Retry-After')?.trim() || '';
    const server = Date.parse(response.headers?.get('Date'));
    const delay = /^\d+$/.test(header) ? Number(header) * 1000
      : Date.parse(header) - (Number.isFinite(server) ? server : now);
    const wait = Number.isSafeInteger(now + delay) && delay >= 0 ? Math.max(1000, delay) : 60000;
    soundCloudRetryAt = Math.max(soundCloudRetryAt, now + wait);
  }
  if (soundCloudRetryAt > now) {
    throw Object.assign(new Error('rateLimit'), { retryAt: soundCloudRetryAt });
  }
}

async function musicRequest(url, signal, options) {
  soundCloudBackoff();
  const response = await fetch(url, {
    redirect: 'error', ...options, signal, credentials: 'omit', referrerPolicy: 'no-referrer'
  });
  if (response.status === 429 || (response.status === 503 && response.headers?.get('Retry-After'))) {
    soundCloudBackoff(response);
  }
  if (!response.ok) {
    if (options?.method === 'HEAD' && response.status < 500) throw new Error('share');
    throw new Error(String(response.status));
  }
  return response;
}

async function soundCloudClient(signal, refresh) {
  if (!refresh) {
    const { fpSoundCloudClient: saved } = await chrome.storage.local.get('fpSoundCloudClient');
    if (saved?.until > Date.now() && /^[\da-z]{32}$/i.test(saved.id)) return saved.id;
  }
  if (!clientLookup) {
    clientLookup = (async () => {
      const html = await (await musicRequest('https://soundcloud.com/', signal)).text();
      const scripts = html.match(/https:\/\/a-v2\.sndcdn\.com\/assets\/[\w.-]+\.js/g) || [];
      for (const src of scripts.reverse().slice(0, 10)) {
        const js = await (await musicRequest(src, signal)).text();
        const id = js.match(/\bclient_id["']?\s*[:=]\s*["']([a-z0-9]{32})["']/i)?.[1];
        if (!id) continue;
        await chrome.storage.local.set({ fpSoundCloudClient: { id, until: Date.now() + 86400000 } }).catch(() => {});
        return id;
      }
      throw new Error('client');
    })().finally(() => { clientLookup = null; });
  }
  return clientLookup;
}

function allowedMusicStream(value, domain) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
      (url.hostname === domain || url.hostname.endsWith('.' + domain));
  } catch (_) { return false; }
}

function soundCloudTrackTitle(track) {
  const title = String(track.title || 'Трек').trim();
  const artist = [track.publisher_metadata?.artist, track.user?.username]
    .find(value => typeof value === 'string' && value.trim())?.trim();
  if (!artist) return title;
  const prefix = title.slice(0, artist.length);
  const rest = title.slice(artist.length);
  if (prefix.toLowerCase() === artist.toLowerCase() && (!rest || /^\s*[-–—:|]/.test(rest))) return title;
  return artist + ' — ' + title;
}

async function soundCloudPlaylist(playlist, api, signal) {
  const items = Array.isArray(playlist.tracks) ? playlist.tracks : [];
  const missing = [...new Set(items.filter(t => t && Number.isSafeInteger(t.id) &&
    (!t.title || !t.permalink_url || !t.duration || !t.media)).map(t => t.id))];
  const details = new Map();
  // Группы по 50, не более трёх запросов одновременно. Порядок ответа API произвольный.
  async function hydrate() {
    while (missing.length) {
      const endpoint = new URL('https://api-v2.soundcloud.com/tracks');
      endpoint.searchParams.set('ids', missing.splice(0, 50).join(','));
      try {
        const batch = await api(endpoint);
        if (Array.isArray(batch)) {
          for (const track of batch) if (track?.id) details.set(track.id, track);
        }
      } catch (error) {
        // Только отсутствие конкретной записи допускает неполный список.
        if (signal.aborted || !/^(404|410)$/.test(error.message)) throw error;
        // Сохраняем остальные строки, даже когда одна пачка недоступна.
      }
    }
  }
  await Promise.all([hydrate(), hydrate(), hydrate()]);
  const tracks = items.map(item => {
    const t = { ...item, ...details.get(item?.id) };
    const url = normalizeProfileMusicUrl(t.permalink_url) ||
      (t.user?.permalink && t.permalink && normalizeProfileMusicUrl('https://soundcloud.com/' + t.user.permalink + '/' + t.permalink)) || '';
    const playable = t.policy !== 'BLOCK' && t.streamable !== false &&
      url.startsWith('https://soundcloud.com/') && !url.includes('/sets/');
    return {
      id: Number.isSafeInteger(t.id) ? t.id : 0,
      title: String(t.title || 'Недоступный трек').slice(0, 160),
      duration: Number.isFinite(t.duration) && t.duration > 0 ? Math.floor(t.duration / 1000) : 0,
      url: playable ? url : ''
    };
  });
  const image = playlist.artwork_url || items[0]?.artwork_url || details.get(items[0]?.id)?.artwork_url;
  return {
    playlist: true, title: playlist.title || 'Плейлист', artist: String(playlist.user?.username || '').slice(0, 120),
    artwork: typeof image === 'string' && /^https:\/\/[a-z0-9-]+\.sndcdn\.com\//i.test(image) ? image : '',
    tracks
  };
}

async function profileTrackInfo(track, signal) {
  const duration = Math.max(0, Math.floor(Number(track.duration) / 1000) || 0);
  const info = { duration, samples: [] };
  // Публичные амплитуды для шкалы, без запроса аудиопотока.
  if (!/^https:\/\/wave\.sndcdn\.com\/[\w.-]+\.json$/.test(track.waveform_url || '')) return info;
  try {
    const waveSignal = AbortSignal.any([signal, AbortSignal.timeout(4000)]);
    const data = await (await musicRequest(track.waveform_url, waveSignal)).json();
    if (Array.isArray(data.samples)) {
      info.samples = data.samples.slice(0, 4096).map(v => Math.min(1, Math.max(0, Number(v) / (data.height || 140) || 0)));
    }
  } catch (_) { /* Длительность и маркеры доступны без рисунка волны. */ }
  return info;
}

async function resolveSoundCloud(link, signal, refresh = false, skipped = [], infoOnly = false) {
  if (link.startsWith('https://on.soundcloud.com/')) {
    // При redirect: manual браузер скрывает Location. HEAD не загружает страницу трека.
    const response = await musicRequest(link, signal, { method: 'HEAD', redirect: 'follow' });
    const target = new URL(response.url);
    link = normalizeProfileMusicUrl(target.origin + target.pathname);
    if (!link.startsWith('https://soundcloud.com/')) throw new Error('share');
  }
  const id = await soundCloudClient(signal, refresh);
  async function api(endpoint) {
    endpoint.searchParams.set('client_id', id);
    return (await musicRequest(endpoint.href, signal)).json();
  }
  try {
    const endpoint = new URL('https://api-v2.soundcloud.com/resolve');
    endpoint.searchParams.set('url', link);
    let track;
    try { track = await api(endpoint); }
    catch (error) {
      if (/^(404|410)$/.test(error.message)) throw new Error('track');
      throw error;
    }
    if (track.kind === 'playlist' && track.policy !== 'BLOCK') return await soundCloudPlaylist(track, api, signal);
    if (track.kind !== 'track' || track.policy === 'BLOCK') throw new Error('track');
    if (infoOnly) return profileTrackInfo(track, signal);
    const title = soundCloudTrackTitle(track);
    const permalink = normalizeProfileMusicUrl(track.permalink_url);
    const publicUrl = permalink.startsWith('https://soundcloud.com/') ? permalink : link;
    const formats = (track.media?.transcodings || []).filter(f => !f.snipped && f.url && f.format);
    // Передаём виджету только публичную ссылку, без адресов защищённых потоков.
    const hasWidget = formats.some(f => ['cbc-encrypted-hls', 'ctr-encrypted-hls'].includes(f.format.protocol));
    const choices = [
      ...formats.filter(f => f.format.protocol === 'progressive' && f.format.mime_type === 'audio/mpeg'),
      ...formats.filter(f =>
        f.format.protocol === 'hls' && /^audio\/(mp4|aac|mpeg|mpegurl)\b/i.test(f.format.mime_type))
    ];
    // При повторе меняем тип плейлиста и протокол до смены битрейта.
    const attempted = skipped.map(index => choices[index]?.format).filter(Boolean);
    const remaining = choices.map((_, index) => index).filter(index => !skipped.includes(index));
    const priority = index => {
      const format = choices[index].format;
      const sameType = attempted.some(item => item.mime_type === format.mime_type);
      const sameProtocol = attempted.some(item => item.protocol === format.protocol);
      const samePair = attempted.some(item => item.mime_type === format.mime_type && item.protocol === format.protocol);
      return 4 * Number(samePair) + 2 * Number(sameType) + Number(sameProtocol);
    };
    remaining.sort((a, b) => priority(a) - priority(b));
    for (const index of remaining) {
      const format = choices[index];
      const media = new URL(format.url);
      if (media.origin !== endpoint.origin || !media.pathname.startsWith('/media/')) continue;
      if (track.track_authorization) media.searchParams.set('track_authorization', track.track_authorization);
      try {
        const { url } = await api(media);
        if (allowedMusicStream(url, 'sndcdn.com') || allowedMusicStream(url, 'media-streaming.soundcloud.cloud')) {
          return {
            url, title, hls: format.format.protocol === 'hls', hasWidget,
            variant: index, hasAlternative: remaining.length > 1, publicUrl
          };
        }
      } catch (error) {
        if (signal.aborted || !/^(404|410)$/.test(error.message)) throw error;
      }
    }
    if (hasWidget) return { widget: true, url: publicUrl, title };
    throw new Error('format');
  } catch (error) {
    if (!refresh && /^(401|403)$/.test(error.message)) return resolveSoundCloud(link, signal, true, skipped, infoOnly);
    throw error;
  }
}

async function resolveYouTube(link) {
  const url = normalizeProfileMusicUrl(link);
  if (!url.startsWith('https://youtu.be/')) throw new Error('youtubeEmbed');
  return { youtube: true, url, title: 'YouTube' };
}

function resolveProfileMusic(link, skipped = [], signal = AbortSignal.timeout(18000)) {
  const cached = profileMusicCache.get(link);
  if (!skipped.length && cached?.until > Date.now()) return cached.request;
  const source = link.startsWith('https://youtu.be/')
    ? resolveYouTube(link) : resolveSoundCloud(link, signal, false, skipped);
  const request = source.then(stream => ({
    ...stream, title: String(stream.title || 'Трек').slice(0, 160)
  })).catch(error => {
    if (profileMusicCache.get(link)?.request === request) profileMusicCache.delete(link);
    throw error;
  });
  if (profileMusicCache.size >= 32) profileMusicCache.delete(profileMusicCache.keys().next().value);
  profileMusicCache.set(link, { until: Date.now() + 90000, request });
  return request;
}
