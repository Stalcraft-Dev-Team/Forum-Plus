// @ts-nocheck
// Черновик профиля и запросы коротких кодов `FPP2` (`requestShortProfilePublish`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Forum+ Own-Profile Button, Bio Profile Renderer & Overlay Profile Editor Modal
var profileDraft = typeof core.normalizeProfileCustomization === 'function'
  ? core.normalizeProfileCustomization(null)
  : {};
var profilePresets = core.PROFILE_PRESETS || {};

try {
  var savedProfileDraftRaw = window.localStorage.getItem(PROFILE_DRAFT_KEY);
  if (savedProfileDraftRaw && typeof core.decodeProfileCode === 'function') {
    var decodedSaved = core.decodeProfileCode(savedProfileDraftRaw);
    if (decodedSaved.ok) {
      profileDraft = decodedSaved.profile;
    }
  }
} catch (_err) {
  // ignore localStorage access failures
}

function saveProfileDraftLocal() {
  try {
    if (typeof core.encodeProfileCode === 'function') {
      window.localStorage.setItem(PROFILE_DRAFT_KEY, core.encodeProfileCode(profileDraft));
    }
  } catch (_err) {
    // ignore
  }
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
var shortResolveFailed = {};
var shortPublishTimer = null;
var latestWantedFpp1 = '';

function sendBgMessage(msg) {
  return new Promise(function (resolve) {
    if (!chrome || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
      resolve({ ok: false });
      return;
    }
    try {
      chrome.runtime.sendMessage(msg, function (res) {
        if (chrome.runtime.lastError || !res) {
          resolve({ ok: false });
          return;
        }
        resolve(res);
      });
    } catch (_err) {
      resolve({ ok: false });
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

function requestShortProfileResolve(remoteToken) {
  if (shortResolveCache[remoteToken]) {
    return Promise.resolve({ ok: true, payload: shortResolveCache[remoteToken] });
  }
  if (shortResolveInflight[remoteToken]) {
    return shortResolveInflight[remoteToken];
  }
  var p = sendBgMessage({ type: 'FP_RESOLVE_SHORT_PROFILE', token: remoteToken }).then(function (res) {
    delete shortResolveInflight[remoteToken];
    if (res && res.ok && res.payload) {
      shortResolveCache[remoteToken] = res.payload;
      delete shortResolveFailed[remoteToken];
      return { ok: true, payload: res.payload };
    }
    shortResolveFailed[remoteToken] = true;
    return { ok: false };
  });
  shortResolveInflight[remoteToken] = p;
  return p;
}
