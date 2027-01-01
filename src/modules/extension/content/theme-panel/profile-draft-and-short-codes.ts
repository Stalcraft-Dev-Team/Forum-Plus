// @ts-nocheck
// Черновик профиля и запросы коротких кодов `FPP2` (`requestShortProfilePublish`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Forum+ Own-Profile Button, Bio Profile Renderer & Overlay Profile Editor Modal
var profileDraft = typeof core.normalizeProfileCustomization === 'function'
  ? core.normalizeProfileCustomization(null)
  : {};
var profilePresets = core.PROFILE_PRESETS || {};

// Перечитываем при открытии: в другой вкладке могли продолжить редактирование.
var lastProfileDraft = null;
var profileDraftWriteFailed = false;
function readProfileDraftLocal() {
  if (profileDraftWriteFailed) return lastProfileDraft;
  try {
    var raw = window.localStorage.getItem(PROFILE_DRAFT_KEY);
    var decoded = raw && core.decodeProfileCode(raw);
    lastProfileDraft = decoded && decoded.ok ? decoded.profile : null;
  } catch (_err) {
    // При отказе чтения оставляем последнюю известную копию этой вкладки.
  }
  return lastProfileDraft;
}

function saveProfileDraftLocal() {
  cancelProfileImport();
  cancelProfileCopy();
  lastProfileDraft = profileDraft;
  try {
    window.localStorage.setItem(PROFILE_DRAFT_KEY, core.encodeProfileCode(profileDraft));
    profileDraftWriteFailed = false;
  } catch (_err) {
    // До следующей успешной записи черновик в памяти новее содержимого localStorage.
    profileDraftWriteFailed = true;
  }
}

var pendingProfileImport = null;
function cancelProfileImport() {
  if (!pendingProfileImport) return;
  pendingProfileImport = null;
  setProfileEditorStatus('', false);
}

function setProfileEditorStatus(msg, isError) {
  var el = profileEditorModal.querySelector('[data-pe-status]');
  if (!el) return;
  el.textContent = msg || '';
  el.classList.toggle('is-err', Boolean(isError));
}

var shortPublishCache = {};
var shortPublishInflight = {};
var shortResolveCache = {};
var shortResolveInflight = {};
var shortResolveRetryAt = {};
var profileWorkerRetryAt = 0;
var shortPublishTimer = null;
var latestWantedFpp1 = '';
var pendingProfileCopy = null;
function cancelProfileCopy() {
  if (!pendingProfileCopy) return;
  pendingProfileCopy = null;
  setProfileEditorStatus('', false);
}

function sendBgMessage(msg) {
  return new Promise(function (resolve) {
    if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
      resolve({ ok: false, unavailable: true });
      return;
    }
    try {
      chrome.runtime.sendMessage(msg, function (res) {
        if (chrome.runtime.lastError || !res) {
          resolve({ ok: false, unavailable: true });
          return;
        }
        resolve(res);
      });
    } catch (_err) {
      resolve({ ok: false, unavailable: true });
    }
  });
}

function getCachedDpasteProfileToken(fpp1Code) {
  var token = shortPublishCache[fpp1Code];
  return token && token.indexOf('d:') === 0 ? token : '';
}

function requestShortProfilePublish(fpp1Code) {
  var cachedToken = getCachedDpasteProfileToken(fpp1Code);
  if (cachedToken) return Promise.resolve({ ok: true, token: cachedToken });
  if (shortPublishInflight[fpp1Code]) {
    return shortPublishInflight[fpp1Code];
  }
  var p = sendBgMessage({ type: 'FP_PUBLISH_SHORT_PROFILE', payload: fpp1Code }).then(function (res) {
    delete shortPublishInflight[fpp1Code];
    if (res && res.ok && res.token) {
      shortPublishCache[fpp1Code] = res.token;
      return { ok: true, token: res.token };
    }
    return { ok: false, error: (res && res.error) || 'Не удалось сократить код до 65 симв.' };
  });
  shortPublishInflight[fpp1Code] = p;
  return p;
}

function waitForProfileReply(promise, ms) {
  return new Promise(function (resolve) {
    var timer = window.setTimeout(finish, ms);
    function finish(value) {
      window.clearTimeout(timer);
      resolve(value);
    }
    promise.then(finish, function () { finish(); });
  });
}

function readProfileInExtensionFrame(token, request) {
  return new Promise(function (resolve) {
    var frame = document.createElement('iframe');
    var channel = new MessageChannel();
    var timer = window.setTimeout(finish, 10000);
    function finish(payload) {
      window.clearTimeout(timer);
      channel.port1.close();
      frame.remove();
      resolve(payload);
    }
    try {
      var url = chrome.runtime.getURL('profile-reader.html');
      frame.hidden = true;
      frame.referrerPolicy = 'no-referrer';
      frame.onload = async function () {
        // Вкладку могли скрыть во время загрузки локальной страницы. Таймаут
        // чтения не должен истечь, пока ждём разрешения отправить ей код.
        if (request.automatic && document.hidden) {
          window.clearTimeout(timer);
          await waitForAvatarVisibility();
          if (!frame.isConnected) { finish(); return; }
          timer = window.setTimeout(finish, 10000);
        }
        if (request.automatic && (document.hidden || !isProfileThemesActive())) { finish(); return; }
        try {
          frame.contentWindow.postMessage(token, chrome.runtime.getURL('/'), [channel.port2]);
        } catch (_err) { finish(); }
      };
      frame.onerror = function () { finish(); };
      channel.port1.onmessage = function (event) { finish(event.data); };
      frame.src = url;
      document.documentElement.appendChild(frame);
    } catch (_err) { finish(); }
  });
}

async function loadShortProfilePayload(token, request) {
  if (request.automatic && document.hidden) await waitForAvatarVisibility();
  if (request.automatic && (document.hidden || !isProfileThemesActive())) return null;
  if (Date.now() >= profileWorkerRetryAt) {
    // Storage + rule initialization + the worker's 8 s fetch must fit inside this deadline.
    var res = await waitForProfileReply(sendBgMessage({ type: 'FP_RESOLVE_SHORT_PROFILE', token: token }), 12000);
    if (res && !res.unavailable) return res.ok ? res.payload : null;
    profileWorkerRetryAt = Date.now() + 30000;
  }
  var data = await waitForProfileReply(safeStorageGet(['fpShortResolveCache'], 'local'), 1000);
  var cached = data?.fpShortResolveCache?.[token];
  if (typeof cached === 'string' && core.decodeProfileCode(cached).ok) return cached;
  if (request.automatic && document.hidden) await waitForAvatarVisibility();
  if (!isForumPlusActive() || (request.automatic && (document.hidden || !isProfileThemesActive())) || detectSandboxEnv()) return null;
  return readProfileInExtensionFrame(token, request);
}

// Выключатель оформления останавливает автозагрузку, но не ручной импорт в редакторе.
function requestShortProfileResolve(remoteToken, automatic) {
  if (automatic && !isProfileThemesActive()) return Promise.resolve({ ok: false });
  if (!/^[dbr]:[A-Za-z0-9_-]{3,24}$/.test(remoteToken) || shortResolveRetryAt[remoteToken] > Date.now()) {
    return Promise.resolve({ ok: false });
  }
  if (shortResolveCache[remoteToken]) {
    return Promise.resolve({ ok: true, payload: shortResolveCache[remoteToken] });
  }
  var pending = shortResolveInflight[remoteToken];
  if (pending) {
    // Ручной импорт может присоединиться, пока ждём worker или загрузку iframe.
    if (!automatic) pending.automatic = false;
    return pending.promise;
  }
  var request = { automatic: Boolean(automatic) };
  request.promise = loadShortProfilePayload(remoteToken, request).then(function (payload) {
    if (typeof payload === 'string' && /^FPP1:[A-Za-z0-9_-]{4,32768}$/.test(payload) && core.decodeProfileCode(payload).ok) {
      shortResolveCache[remoteToken] = payload;
      delete shortResolveRetryAt[remoteToken];
      return { ok: true, payload: payload };
    }
    throw new Error('Profile unavailable');
  }).catch(function () {
    if (!request.automatic || isProfileThemesActive()) shortResolveRetryAt[remoteToken] = Date.now() + 30000;
    return { ok: false };
  }).finally(function () {
    delete shortResolveInflight[remoteToken];
  });
  shortResolveInflight[remoteToken] = request;
  return request.promise;
}
