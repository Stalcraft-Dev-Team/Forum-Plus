// @ts-nocheck
// Подгрузка аватаров: мост страницы, очередь запросов и наблюдатель (`syncThreadAvatars`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function requestUserBiosFromBridge(usernames) {
  return new Promise(function (resolve) {
    if (!Array.isArray(usernames) || !usernames.length || detectSandboxEnv()) {
      resolve({});
      return;
    }
    var reqId = 'fp-bio-' + (++bridgeReqSeq) + '-' + Date.now();
    var done = false;
    var timer = window.setTimeout(function () {
      if (done) return;
      done = true;
      document.removeEventListener(BRIDGE_RES_EVENT, onRes);
      resolve({});
    }, 600);
    function onRes(ev) {
      if (done) return;
      var parsed;
      try { parsed = JSON.parse(ev.detail); } catch (_e) { return; }
      if (!parsed || parsed.requestId !== reqId) return;
      done = true;
      clearTimeout(timer);
      document.removeEventListener(BRIDGE_RES_EVENT, onRes);
      resolve((parsed.result && parsed.result.users) || {});
    }
    document.addEventListener(BRIDGE_RES_EVENT, onRes);
    document.dispatchEvent(new CustomEvent(BRIDGE_REQ_EVENT, {
      detail: JSON.stringify({ requestId: reqId, action: 'get-user-bios', payload: { usernames: usernames } })
    }));
  });
}

function resolveExtractedBioAndCache(userKey, bioText, hrefs) {
  if (typeof core.extractProfileCodeFromBio !== 'function') {
    recordUserProfileCacheEntry(userKey, null, false);
    return Promise.resolve();
  }
  var extracted = core.extractProfileCodeFromBio(bioText || '', hrefs || []);
  if (extracted && extracted.found && extracted.profile) {
    recordUserProfileCacheEntry(userKey, extracted.profile, false);
    return Promise.resolve();
  }
  if (extracted && extracted.needsRemote && extracted.remoteToken && typeof requestShortProfileResolve === 'function') {
    return requestShortProfileResolve(extracted.remoteToken).then(function (res) {
      if (res && res.ok && res.payload && typeof core.decodeProfileCode === 'function') {
        var dec = core.decodeProfileCode(res.payload);
        if (dec && dec.ok && dec.profile) {
          recordUserProfileCacheEntry(userKey, dec.profile, false);
          return;
        }
      }
      recordUserProfileCacheEntry(userKey, null, false);
    }).catch(function () {
      recordUserProfileCacheEntry(userKey, null, false);
    });
  }
  recordUserProfileCacheEntry(userKey, null, false);
  return Promise.resolve();
}

function readBioFromInitialPayloadMap() {
  var payload = readFlarumInitialPayload();
  var map = {};
  if (!payload || !payload.apiDocument) return map;
  var nodes = [];
  if (payload.apiDocument.data) nodes.push(payload.apiDocument.data);
  if (Array.isArray(payload.apiDocument.included)) nodes = nodes.concat(payload.apiDocument.included);
  for (var i = 0; i < nodes.length; i++) {
    var rec = typeof core.extractFlarumUserBioRecord === 'function' ? core.extractFlarumUserBioRecord(nodes[i]) : null;
    if (rec) {
      if (rec.userId && typeof recordVerifiedUserIdHook === 'function') {
        recordVerifiedUserIdHook(rec.username, rec.slug, rec.userId);
      }
      if (rec.hasBioField) {
        if (rec.username) map[rec.username.toLowerCase()] = rec;
        if (rec.slug) map[rec.slug.toLowerCase()] = rec;
      }
    }
  }
  return map;
}

function fetchSingleUserProfileViaApi(task) {
  if (typeof fetch !== 'function') return Promise.resolve(null);
  var origin = getForumOrigin();
  var isNumericSlug = /^\d+$/.test(String(task.slug || ''));
  var url = origin + '/api/users/' + encodeURIComponent(task.slug) + (isNumericSlug ? '' : '?bySlug=true');
  return fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/vnd.api+json' }
  }).then(function (resp) {
    if (!resp) throw new Error('no-response');
    if (resp.status === 429) {
      avatarRateLimitedUntil = Date.now() + 20000;
      return null;
    }
    if (!resp.ok) {
      recordUserProfileCacheEntry(task.key, null, false);
      return null;
    }
    return resp.json().then(function (json) {
      var rec = typeof core.extractFlarumUserBioRecord === 'function' ? core.extractFlarumUserBioRecord(json) : null;
      if (!rec) {
        recordUserProfileCacheEntry(task.key, null, false);
        return null;
      }
      if (rec.userId && typeof recordVerifiedUserIdHook === 'function') {
        recordVerifiedUserIdHook(rec.username || task.username, rec.slug || task.slug, rec.userId);
      }
      return resolveExtractedBioAndCache(task.key, rec.bioText, rec.hrefs);
    });
  }).catch(function () {
    if (avatarRateLimitedUntil <= Date.now()) {
      recordUserProfileCacheEntry(task.key, null, false);
    }
  });
}

function schedulePumpQueue(delayMs) {
  if (avatarQueueTimer) return;
  avatarQueueTimer = window.setTimeout(function () {
    avatarQueueTimer = null;
    pumpAvatarFetchQueue();
  }, delayMs);
}

function pumpAvatarFetchQueue() {
  if (!isForumPlusActive() || (settings.ui && settings.ui.threadCustomAvatarsEnabled === false)) return;
  if (!avatarQueue.length) return;
  var now = Date.now();
  if (avatarRateLimitedUntil > now) {
    schedulePumpQueue(Math.min(20000, avatarRateLimitedUntil - now + 100));
    return;
  }

  if (detectSandboxEnv()) {
    var sandboxBios = {};
    try {
      sandboxBios = JSON.parse(window.localStorage.getItem('exboSandboxProfileBios') || '{}') || {};
    } catch (_e) { sandboxBios = {}; }
    var lowerBioMap = {};
    Object.keys(sandboxBios).forEach(function (k) {
      lowerBioMap[k.toLowerCase()] = sandboxBios[k];
    });
    while (avatarQueue.length) {
      var sbTask = avatarQueue.shift();
      avatarQueuedSet.delete(sbTask.key);
      var rawBio = lowerBioMap[sbTask.key] || '';
      resolveExtractedBioAndCache(sbTask.key, rawBio, []);
    }
    return;
  }

  var payloadBios = readBioFromInitialPayloadMap();
  var bridgeCandidates = [];
  var bridgeLookupNames = [];
  var bridgeSeenNames = new Set();
  var remaining = [];
  while (avatarQueue.length) {
    var t = avatarQueue.shift();
    avatarQueuedSet.delete(t.key);
    var cachedItem = userProfileCache[t.key] || (t.slugKey ? userProfileCache[t.slugKey] : null);
    if (typeof core.shouldSkipUserProfileFetch === 'function' && core.shouldSkipUserProfileFetch(cachedItem, Date.now(), USER_CACHE_TTL_MS)) {
      continue;
    }
    var pRec = payloadBios[t.key] || payloadBios[t.slug.toLowerCase()];
    var pHasContent = Boolean(pRec && pRec.hasBioField && ((pRec.bioText && pRec.bioText.trim()) || (pRec.hrefs && pRec.hrefs.length)));
    if (pHasContent) {
      resolveExtractedBioAndCache(t.key, pRec.bioText, pRec.hrefs);
    } else {
      bridgeCandidates.push(t);
      [t.username, t.slug].forEach(function (n) {
        var clean = String(n || '').trim();
        if (clean && !bridgeSeenNames.has(clean.toLowerCase())) {
          bridgeSeenNames.add(clean.toLowerCase());
          bridgeLookupNames.push(clean);
        }
      });
    }
  }
  if (!bridgeCandidates.length) return;

  // While the bridge answers (up to 600 ms) these users are already out of the queue: mark them in
  // flight, otherwise every post sync in that window queues them again and repeats the requests.
  bridgeCandidates.forEach(function (cand) { avatarInflightSet.add(cand.key); });
  requestUserBiosFromBridge(bridgeLookupNames).then(function (bridgeUsers) {
    bridgeCandidates.forEach(function (cand) { avatarInflightSet.delete(cand.key); });
    bridgeCandidates.forEach(function (cand) {
      var hit = bridgeUsers[cand.key] || bridgeUsers[cand.slug.toLowerCase()];
      if (hit && hit.id && typeof recordVerifiedUserIdHook === 'function') {
        recordVerifiedUserIdHook(cand.username, cand.slug, hit.id);
      }
      var hitHasContent = Boolean(hit && hit.hasBioField && ((hit.bio && hit.bio.trim()) || (hit.bioHtml && hit.bioHtml.trim())));
      if (hitHasContent) {
        var htmlInfo = typeof core.extractBioLinksFromHtml === 'function' ? core.extractBioLinksFromHtml(hit.bioHtml || '') : { plainText: '', hrefs: [] };
        var combined = [hit.bio || '', htmlInfo.plainText].filter(Boolean).join(' ').trim();
        resolveExtractedBioAndCache(cand.key, combined, htmlInfo.hrefs);
      } else if (!avatarInflightSet.has(cand.key)) {
        remaining.push(cand);
      }
    });
    runHttpAvatarBatch(remaining);
  });
}

function runHttpAvatarBatch(list) {
  if (!list.length) return;
  var idx = 0;
  function next() {
    if (!isForumPlusActive() || avatarRateLimitedUntil > Date.now()) return;
    while (activeAvatarRequests < 2 && idx < list.length) {
      var item = list[idx++];
      if (!item || avatarInflightSet.has(item.key)) continue;
      if (typeof core.shouldSkipUserProfileFetch === 'function' && core.shouldSkipUserProfileFetch(userProfileCache[item.key], Date.now(), USER_CACHE_TTL_MS)) {
        continue;
      }
      avatarInflightSet.add(item.key);
      activeAvatarRequests++;
      (function (task) {
        fetchSingleUserProfileViaApi(task).finally(function () {
          avatarInflightSet.delete(task.key);
          activeAvatarRequests = Math.max(0, activeAvatarRequests - 1);
          window.setTimeout(next, 120);
        });
      })(item);
    }
  }
  next();
}

function enqueueAuthorIfNeeded(desc) {
  if (!desc || !desc.key) return;
  if (!isForumPlusActive() || (settings.ui && settings.ui.threadCustomAvatarsEnabled === false)) return;
  var cachedItem = userProfileCache[desc.key] || (desc.slugKey ? userProfileCache[desc.slugKey] : null);
  if (typeof core.shouldSkipUserProfileFetch === 'function' && core.shouldSkipUserProfileFetch(cachedItem, Date.now(), USER_CACHE_TTL_MS)) {
    return;
  }
  if (avatarQueuedSet.has(desc.key) || avatarInflightSet.has(desc.key)) return;
  avatarQueuedSet.add(desc.key);
  avatarQueue.push(desc);
  schedulePumpQueue(50);
}

function ensurePostAvatarObserver() {
  if (postAvatarObserver || typeof IntersectionObserver !== 'function') return postAvatarObserver;
  postAvatarObserver = new IntersectionObserver(function (entries) {
    for (var i = 0; i < entries.length; i++) {
      if (!entries[i].isIntersecting) continue;
      var itemEl = entries[i].target;
      postAvatarObserver.unobserve(itemEl);
      var desc = getPostAuthorDescriptor(itemEl);
      if (desc) enqueueAuthorIfNeeded(desc);
    }
  }, { rootMargin: '240px 0px' });
  return postAvatarObserver;
}

function needsAuthorProfileFetch(desc, now) {
  var cacheHit = userProfileCache[desc.key] || (desc.slugKey ? userProfileCache[desc.slugKey] : null);
  var fresh = typeof core.shouldSkipUserProfileFetch === 'function'
    ? core.shouldSkipUserProfileFetch(cacheHit, now, USER_CACHE_TTL_MS)
    : false;
  return !fresh && !avatarQueuedSet.has(desc.key) && !avatarInflightSet.has(desc.key);
}

// Descriptor for an avatar that has only a nickname next to it (reply previews, the header).
// A nickname replaced by the stalker anonymizer is skipped: it is not a real user.
function buildMiniAvatarDescriptor(unameEl, fallbackName) {
  if (unameEl && unameEl.hasAttribute('data-fp-za-orig')) return null;
  var raw = String((unameEl && unameEl.textContent) || fallbackName || '').replace(/^@+/, '').trim();
  if (!raw) return null;
  var key = typeof core.normalizeProfileCacheUsername === 'function'
    ? core.normalizeProfileCacheUsername(raw)
    : raw.toLowerCase();
  if (!key) return null;
  return { key: key, slugKey: '', username: raw, slug: raw, header: null };
}

// Reply previews: the hover card of a post mention, the "ответили на это сообщение" list and the
// list of replies in its modal.
function syncPreviewAvatars(active, now) {
  document.querySelectorAll('.PostPreview').forEach(function (previewEl) {
    var origAv = Array.from(previewEl.querySelectorAll('.PostPreview-content .Avatar')).find(function (avatar) {
      return avatar.closest('.PostPreview') === previewEl && !avatar.closest('.fp-post-avatar-host, .fp-za-avatar-wrap');
    });
    var username = Array.from(previewEl.querySelectorAll('.username')).find(function (label) {
      return label.closest('.PostPreview') === previewEl;
    });
    var desc = buildMiniAvatarDescriptor(username);
    if (!origAv || !desc) return;
    applyCustomAvatarHost(previewEl, origAv, desc, true);
    if (active && needsAuthorProfileFetch(desc, now)) enqueueAuthorIfNeeded(desc);
  });
}

// Your own avatar on the account button in the forum header.
function syncSessionAvatar(active, now) {
  var button = document.querySelector('.SessionDropdown .Button--user');
  if (!button) return;
  var origAv = button.querySelector(':scope > .Avatar:not(.fp-post-avatar-host)');
  var desc = buildMiniAvatarDescriptor(button.querySelector('.username'), getCurrentSessionUsername());
  if (!origAv || !desc) return;
  applyCustomAvatarHost(button, origAv, desc, true);
  if (active && needsAuthorProfileFetch(desc, now)) enqueueAuthorIfNeeded(desc);
}

function syncThreadAvatars() {
  var active = isForumPlusActive() && Boolean(settings.ui && settings.ui.threadCustomAvatarsEnabled !== false);
  var now = Date.now();
  syncSessionAvatar(active, now);
  syncPreviewAvatars(active, now);
  // Posts of a thread and the post list on a profile page share the same post markup.
  var postItems = document.querySelectorAll('.PostStream-item, .PostsUserPage-list > li');
  if (!postItems.length) return;
  var obs = active ? ensurePostAvatarObserver() : null;
  for (var i = 0; i < postItems.length; i++) {
    var itemEl = postItems[i];
    var desc = getPostAuthorDescriptor(itemEl);
    if (!desc) continue;
    applyAvatarToPostItem(itemEl, desc);
    if (!active) continue;
    if (needsAuthorProfileFetch(desc, now)) {
      if (obs) {
        obs.observe(itemEl);
      } else {
        enqueueAuthorIfNeeded(desc);
      }
    }
  }
}

syncThreadAvatarsHook = syncThreadAvatars;
