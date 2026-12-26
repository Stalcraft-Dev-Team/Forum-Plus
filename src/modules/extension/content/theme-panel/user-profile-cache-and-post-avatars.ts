// @ts-nocheck
// Кэш профилей и замена аватаров в постах (`recordUserProfileCacheEntry`, `applyAvatarToPostItem`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var USER_CACHE_TTL_MS = core.USER_PROFILE_CACHE_TTL_MS || (15 * 60 * 1000);
var saveUserCacheTimer = null;
var postAvatarObserver = null;
var avatarQueue = [];
var avatarQueuedSet = new Set();
var avatarInflightSet = new Set();
var activeAvatarRequests = 0;
var avatarQueueTimer = null;
var avatarRateLimitedUntil = 0;
var bridgeReqSeq = 0;
var BRIDGE_REQ_EVENT = 'fpp-qr:request';
var BRIDGE_RES_EVENT = 'fpp-qr:response';
var cachedThreadAvMetrics = null;

function syncProfileCacheStats() {
  var badge = panel && panel.querySelector ? panel.querySelector('[data-profile-cache-count]') : null;
  if (!badge) return;
  var keys = userProfileCache && typeof userProfileCache === 'object' ? Object.keys(userProfileCache) : [];
  var withVisual = 0;
  for (var i = 0; i < keys.length; i++) {
    if (userProfileCache[keys[i]] && userProfileCache[keys[i]].hasProfile) withVisual++;
  }
  badge.textContent = keys.length + ' в кэше' + (withVisual > 0 ? (' · ' + withVisual + ' оформ.') : '');
}

syncProfileCacheStatsHook = syncProfileCacheStats;
syncProfileCacheStats();

function saveUserProfileCacheDebounced() {
  if (saveUserCacheTimer) clearTimeout(saveUserCacheTimer);
  saveUserCacheTimer = window.setTimeout(function () {
    saveUserCacheTimer = null;
    if (typeof core.pruneUserProfileCacheMap === 'function') {
      userProfileCache = core.pruneUserProfileCacheMap(userProfileCache, Date.now(), USER_CACHE_TTL_MS);
    }
    safeStorageSet({ [USER_PROFILE_CACHE_KEY]: userProfileCache }, 'local');
    syncProfileCacheStats();
  }, 280);
}

// Avatar URLs that failed to load in this tab (see applyAvatarToPostItem).
var failedPostAvatarUrls = new Set();
// Users whose cache entry changed; their posts are updated once per frame, not once per user.
var pendingAvatarRefreshKeys = new Set();
var pendingAvatarRefreshRaf = 0;

function applyCachedAvatarToMatchingPosts(targetKey) {
  if (!targetKey) return;
  pendingAvatarRefreshKeys.add(targetKey);
  if (pendingAvatarRefreshRaf) return;
  pendingAvatarRefreshRaf = window.requestAnimationFrame(function () {
    pendingAvatarRefreshRaf = 0;
    var keys = pendingAvatarRefreshKeys;
    pendingAvatarRefreshKeys = new Set();
    if (document.hidden && isProfileThemesActive()) {
      avatarSyncPending = true;
      return;
    }
    syncProfileCacheStats();
    var items = document.querySelectorAll('.PostStream-item, .PostsUserPage-list > li');
    for (var i = 0; i < items.length; i++) {
      var desc = getPostAuthorDescriptor(items[i]);
      if (desc && (keys.has(desc.key) || (desc.slugKey && keys.has(desc.slugKey)))) {
        applyAvatarToPostItem(items[i], desc);
      }
    }
    // Small avatars are cheap to re-check and only apply what is cached (no new requests).
    syncSessionAvatar(false, 0);
    if (typeof syncReactionModalAvatars === 'function') syncReactionModalAvatars(false, 0);
    syncPreviewAvatars(false, 0);
    syncNotificationAvatars(false, 0);
    syncReplyPlaceholderAvatar(false, 0);
    syncComposerAvatar(false, 0);
    syncDiscussionListAvatars(false, 0);
  });
}

function recordUserProfileCacheEntry(username, rawProfile, visited) {
  var key = typeof core.normalizeProfileCacheUsername === 'function'
    ? core.normalizeProfileCacheUsername(username)
    : String(username || '').replace(/^@+/, '').trim().toLowerCase();
  if (!key || typeof core.buildUserProfileCacheEntry !== 'function') return;
  userProfileCache[key] = core.buildUserProfileCacheEntry(rawProfile, Date.now(), Boolean(visited));
  saveUserProfileCacheDebounced();
  applyCachedAvatarToMatchingPosts(key);
}

function invalidateUserProfileCacheEntry(username) {
  var key = typeof core.normalizeProfileCacheUsername === 'function'
    ? core.normalizeProfileCacheUsername(username)
    : String(username || '').replace(/^@+/, '').trim().toLowerCase();
  if (!key || !Object.prototype.hasOwnProperty.call(userProfileCache, key)) return;
  delete userProfileCache[key];
  saveUserProfileCacheDebounced();
  syncProfileCacheStats();
}

recordUserProfileCacheHook = recordUserProfileCacheEntry;
invalidateUserProfileCacheHook = invalidateUserProfileCacheEntry;

if (panel && typeof panel.querySelector === 'function') {
  var openProfEditorBtn = panel.querySelector('[data-open-profile-editor]');
  if (openProfEditorBtn) {
    openProfEditorBtn.addEventListener('click', function () {
      if (typeof openProfileEditorHook === 'function') {
        openProfileEditorHook();
      }
    });
  }
  var clearProfCacheBtn = panel.querySelector('[data-clear-profile-cache]');
  if (clearProfCacheBtn) {
    clearProfCacheBtn.addEventListener('click', function () {
      userProfileCache = {};
      avatarRetryAt.clear();
      failedPostAvatarUrls.clear();
      failedProfileBanners = new WeakMap();
      shortResolveRetryAt = {};
      profileWorkerRetryAt = 0;
      resetAvatarFetchQueue();
      if (saveUserCacheTimer) {
        clearTimeout(saveUserCacheTimer);
        saveUserCacheTimer = null;
      }
      safeStorageSet({ [USER_PROFILE_CACHE_KEY]: {} }, 'local');
      document.querySelectorAll('.PostStream-item').forEach(function (itemEl) {
        delete itemEl.dataset.fpPostAvatarSig;
      });
      syncProfileCacheStats();
      if (typeof syncProfileEnhancementsHook === 'function') {
        syncProfileEnhancementsHook(true);
      }
      if (typeof syncThreadAvatarsHook === 'function') {
        syncThreadAvatarsHook();
      }
      if (typeof setStatus === 'function') {
        setStatus('Кэш профилей очищен — аватары обновляются');
      }
    });
  }
}

function getPostAuthorDescriptor(postItem) {
  if (!postItem || postItem.nodeType !== 1) return null;
  var comment = postItem.querySelector('.CommentPost');
  if (!comment) return null;
  var header = comment.querySelector('.Post-header');
  if (!header) return null;
  var unameEl = header.querySelector('.username');
  var rawUsername = unameEl && unameEl.textContent ? unameEl.textContent.trim() : '';
  var linkEl = header.querySelector('a[href*="/u/"]');
  var slug = '';
  if (linkEl) {
    var m = String(linkEl.getAttribute('href') || '').match(/\/u\/([^/?#]+)/i);
    if (m && m[1]) {
      try { slug = decodeURIComponent(m[1]); } catch (_e) { slug = m[1]; }
    }
  }
  var cleanName = rawUsername || slug;
  var key = typeof core.normalizeProfileCacheUsername === 'function'
    ? core.normalizeProfileCacheUsername(cleanName)
    : cleanName.toLowerCase();
  var slugKey = typeof core.normalizeProfileCacheUsername === 'function'
    ? core.normalizeProfileCacheUsername(slug)
    : slug.toLowerCase();
  if (!key) return null;
  return {
    key: key,
    slugKey: slugKey && slugKey !== key ? slugKey : '',
    username: rawUsername || cleanName,
    slug: slug || cleanName,
    header: header
  };
}

function findOriginalPostAvatar(header, postItem) {
  var scopes = header ? [header, postItem] : [postItem];
  for (var s = 0; s < scopes.length; s++) {
    var list = scopes[s].querySelectorAll('.PostUser-avatar, .Avatar');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (!el || !el.classList) continue;
      if (el.classList.contains('fp-post-avatar-host') ||
          el.classList.contains('fp-post-avatar-img') ||
          el.classList.contains('fp-profile-custom-avatar')) {
        continue;
      }
      // Reply previews inside a post body have their own avatar, handled by syncPreviewAvatars.
      if (el.closest && el.closest('.UserCard, .UserCard--popover, .PostUser-card, .fp-post-avatar-host, .PostPreview')) {
        continue;
      }
      return el;
    }
  }
  return null;
}

function applyAvatarToPostItem(postItem, descInput) {
  var desc = descInput || getPostAuthorDescriptor(postItem);
  if (!desc || !desc.header) return;
  var origAv = findOriginalPostAvatar(desc.header, postItem);
  if (!origAv) return;
  var avatarHost = applyCustomAvatarHost(postItem, origAv, desc, false);
  if (avatarHost && isTouchLayout()) ensurePostAvatarObserver()?.observe(avatarHost);
}

// Replaces one forum avatar `origAv` with the author's Forum+ avatar. `sigEl` keeps the signature of
// what was applied. A mini avatar (reply previews, the header) gets only the picture: frames and
// the GIF stop-frame are made for the big avatar of a post.
function applyCustomAvatarHost(sigEl, origAv, desc, mini) {
  var active = isProfileThemesActive();
  var entry = userProfileCache[desc.key] || (desc.slugKey ? userProfileCache[desc.slugKey] : null);
  var avUrl = entry && entry.avatarUrl && !failedPostAvatarUrls.has(entry.avatarUrl) ? entry.avatarUrl : '';
  var ax = entry && entry.avatarPosX != null ? core.clampNumber(entry.avatarPosX, 0, 100, 50) : 50;
  var ay = entry && entry.avatarPosY != null ? core.clampNumber(entry.avatarPosY, 0, 100, 50) : 50;
  var az = entry && entry.avatarZoom != null ? core.clampNumber(entry.avatarZoom, 100, 300, 110) : 110;
  var af = !mini && entry && typeof entry.avatarFreezeFrame === 'number' && entry.avatarFreezeFrame >= 0 ? entry.avatarFreezeFrame : -1;
  var hasVisual = mini
    ? Boolean(active && entry && entry.hasProfile && avUrl)
    : Boolean(active && entry && entry.hasProfile && (avUrl || entry.frameUrl || (entry.frameStyle && entry.frameStyle !== 'none') || af >= 0));
  var sig = hasVisual
    ? (mini ? ['mini', avUrl, ax, ay, az] : [avUrl || '', entry.frameUrl || '', entry.frameStyle || 'none', entry.accentColor || '#38bdf8', ax, ay, az, af]).join('|')
    : 'off';

  // The host is inserted right after the avatar, so it is looked up among the avatar's siblings:
  // a reply preview inside the post body has a host of its own that must not be taken for this one.
  var existingHost = origAv.parentElement ? origAv.parentElement.querySelector(':scope > .fp-post-avatar-host') : null;
  if (sigEl.dataset.fpPostAvatarSig === sig && ((sig === 'off' && !existingHost) || (sig !== 'off' && existingHost))) {
    if (sig !== 'off' && existingHost && origAv.style.display !== 'none') {
      origAv.style.setProperty('display', 'none', 'important');
    }
    return existingHost;
  }
  if (existingHost) existingHost.remove();

  if (!hasVisual) {
    if (origAv.style.display) origAv.style.removeProperty('display');
    sigEl.dataset.fpPostAvatarSig = 'off';
    return;
  }

  var isStandardThreadAv = !mini && origAv.classList.contains('PostUser-avatar') && (!origAv.closest || !origAv.closest('.UserCard'));
  var metrics = isStandardThreadAv ? cachedThreadAvMetrics : null;
  var avCs = null;
  if (!metrics) {
    if (origAv.style.display === 'none') {
      origAv.style.removeProperty('display');
    }
    avCs = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(origAv) : null;
    var avRect = typeof origAv.getBoundingClientRect === 'function' ? origAv.getBoundingClientRect() : null;
    var rawW = avRect && avRect.width >= 16 ? avRect.width : (avCs ? parseFloat(avCs.width) : 0);
    var rawH = avRect && avRect.height >= 16 ? avRect.height : (avCs ? parseFloat(avCs.height) : 0);
    metrics = {
      w: rawW >= 16 ? (Math.round(rawW) + 'px') : (origAv.classList.contains('PostUser-avatar') ? '64px' : ''),
      h: rawH >= 16 ? (Math.round(rawH) + 'px') : (origAv.classList.contains('PostUser-avatar') ? '64px' : ''),
      radius: (avCs && avCs.borderRadius && avCs.borderRadius !== '0px') ? avCs.borderRadius : '9999px',
      posStatic: !avCs || avCs.position === 'static'
    };
    if (isStandardThreadAv && rawW >= 16) {
      cachedThreadAvMetrics = metrics;
    }
  }

  var host = document.createElement('span');
  var frameCls = !mini && entry.frameStyle && entry.frameStyle !== 'none' ? (' fp-frame-' + entry.frameStyle) : '';
  host.className = (origAv.className ? origAv.className + ' ' : 'Avatar ') + 'fp-post-avatar-host' + (mini ? ' fp-post-avatar-host--mini' : '') + frameCls;
  if (metrics.w && metrics.h) {
    host.style.width = host.style.minWidth = host.style.maxWidth = metrics.w;
    host.style.height = host.style.minHeight = host.style.maxHeight = metrics.h;
  }
  host.style.borderRadius = metrics.radius;
  if (metrics.posStatic) host.setAttribute('data-fp-pos-rel', '1');

  var accent = entry.accentColor || '#38bdf8';
  var accentRgb = typeof core.hexToRgbTuple === 'function' ? core.hexToRgbTuple(accent).join(',') : '56,189,248';
  host.style.setProperty('--fp-prof-accent', accent);
  host.style.setProperty('--fp-prof-accent-rgb', accentRgb);
  host.style.setProperty('--fp-prof-av-x', ax + '%');
  host.style.setProperty('--fp-prof-av-y', ay + '%');
  host.style.setProperty('--fp-prof-av-zoom', (az / 100).toFixed(2));
  host.dataset.fpAvFreezeFrame = String(af);
  host.dataset.fpAvCrop = ax + ',' + ay + ',' + az;
  if (avUrl) host.dataset.fpAvUrl = avUrl;
  var origBgColor = origAv.style.backgroundColor || (!avUrl && !avCs && typeof window.getComputedStyle === 'function' ? window.getComputedStyle(origAv).backgroundColor : (avCs ? avCs.backgroundColor : ''));
  if (origBgColor === 'rgba(0, 0, 0, 0)') origBgColor = '';
  if (origBgColor && !avUrl) {
    host.style.setProperty('--fp-orig-av-bg', origBgColor);
  }

  var nativeImgEl = origAv.tagName === 'IMG' ? origAv : (origAv.querySelector ? origAv.querySelector('img') : null);
  if (avUrl) {
    var avClip = document.createElement('span');
    avClip.className = 'fp-av-clip';
    var avImg = document.createElement('img');
    avImg.className = 'fp-post-avatar-img';
    avImg.src = avUrl;
    avImg.alt = desc.username;
    avImg.referrerPolicy = 'no-referrer';
    avImg.addEventListener('error', function () {
      var parent = host.parentElement;
      if (!host.isConnected || !parent || parent.querySelector(':scope > .fp-post-avatar-host') !== host) return;
      // Flarum может заменить только исходный аватар, оставив наш узел на месте.
      var currentAvatar = origAv.parentElement === parent ? origAv : parent.querySelector(
        ':scope > :is(.PostUser-avatar, .Avatar, .ComposerBody-avatar):not(.fp-post-avatar-host):not(.fp-za-avatar-wrap)'
      );
      // Remember the broken URL: without this every later post sync would rebuild the avatar
      // and request the same image again.
      if (failedPostAvatarUrls.size >= 300) failedPostAvatarUrls.clear();
      failedPostAvatarUrls.add(avUrl);
      host.remove();
      currentAvatar?.style.removeProperty('display');
      if (sigEl.dataset.fpPostAvatarSig === sig) sigEl.dataset.fpPostAvatarSig = 'err';
    });
    avClip.appendChild(avImg);
    host.appendChild(avClip);
    if (af >= 0 && settings.ui && settings.ui.gifAvatarFreezeOnHover && typeof prewarmPostAvatarFreezeFrameHook === 'function') {
      prewarmPostAvatarFreezeFrameHook(avUrl, af);
    }
  } else if (nativeImgEl && nativeImgEl.getAttribute('src')) {
    var nClip = document.createElement('span');
    nClip.className = 'fp-av-clip';
    var nativeImg = document.createElement('img');
    nativeImg.className = 'fp-post-avatar-img';
    nativeImg.src = nativeImgEl.getAttribute('src') || '';
    nativeImg.alt = desc.username;
    nClip.appendChild(nativeImg);
    host.appendChild(nClip);
  } else {
    var letterSpan = document.createElement('span');
    letterSpan.className = 'fp-post-avatar-letter';
    letterSpan.textContent = (origAv.textContent || desc.username.slice(0, 2)).trim();
    var origBg = origBgColor || origAv.style.background;
    if (origBg) {
      letterSpan.style.background = origBg;
    }
    host.appendChild(letterSpan);
  }

  if (!mini && entry.frameUrl) {
    var fImg = document.createElement('img');
    fImg.className = 'fp-profile-avatar-frame fp-post-avatar-frame';
    fImg.src = entry.frameUrl;
    fImg.alt = '';
    fImg.referrerPolicy = 'no-referrer';
    fImg.addEventListener('error', function () { fImg.remove(); });
    host.appendChild(fImg);
  }

  origAv.style.setProperty('display', 'none', 'important');
  origAv.insertAdjacentElement('afterend', host);
  sigEl.dataset.fpPostAvatarSig = sig;
  return host;
}
