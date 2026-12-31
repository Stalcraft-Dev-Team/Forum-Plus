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

// A failed transport says nothing about the user's bio. Keep it out of the 15-minute cache.
var avatarRetryAt = new Map();
// Ответ от старой очереди не должен запускать новый запрос или затирать свежий кэш.
var avatarRequestEpoch = 0;
var pendingAvatarHttp = [];
var avatarSyncPending = false;
var avatarVisibilityWaiters = new Set();

// Уже полученный ответ сохраняем до возврата, чтобы не повторять запрос и
// не начинать поиск по имени или загрузку FPP2 в скрытой вкладке.
function waitForAvatarVisibility() {
  return new Promise(function (resolve) { avatarVisibilityWaiters.add(resolve); });
}

function releaseAvatarWaiters() {
  avatarVisibilityWaiters.forEach(function (resolve) { resolve(); });
  avatarVisibilityWaiters.clear();
}

document.addEventListener('visibilitychange', function () {
  if (document.hidden) {
    if (avatarQueueTimer) clearTimeout(avatarQueueTimer);
    avatarQueueTimer = null;
    return;
  }
  releaseAvatarWaiters();
  if (!isProfileThemesActive()) return;
  if (avatarSyncPending) syncThreadAvatars();
  if (avatarQueue.length || pendingAvatarHttp.length) schedulePumpQueue(50);
});

function resetAvatarFetchQueue() {
  avatarRequestEpoch++;
  releaseAvatarWaiters();
  if (avatarQueueTimer) clearTimeout(avatarQueueTimer);
  avatarQueueTimer = null;
  avatarQueue.length = 0;
  pendingAvatarHttp.length = 0;
  avatarQueuedSet.clear();
  avatarInflightSet.clear();
}

function deferAvatarFetch(key) {
  if (avatarRetryAt.size >= 250) avatarRetryAt.delete(avatarRetryAt.keys().next().value);
  avatarRetryAt.set(key, Date.now() + 30000);
}

// Пока вкладка скрыта или запрос в пути, другая вкладка может обновить профиль через storage.
function hasFreshAvatarProfile(key, slugKey, now) {
  if (typeof userProfileCache === 'undefined' || typeof core.shouldSkipUserProfileFetch !== 'function') return false;
  var entry = userProfileCache[key] || (slugKey ? userProfileCache[slugKey] : null);
  return core.shouldSkipUserProfileFetch(entry, now, USER_CACHE_TTL_MS);
}

function resolveExtractedBioAndCache(userKey, bioText, hrefs, slugKey) {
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
    var epoch = avatarRequestEpoch;
    return requestShortProfileResolve(extracted.remoteToken, true).then(function (res) {
      if (epoch !== avatarRequestEpoch || hasFreshAvatarProfile(userKey, slugKey)) return;
      if (res && res.ok && res.payload && typeof core.decodeProfileCode === 'function') {
        var dec = core.decodeProfileCode(res.payload);
        if (dec && dec.ok && dec.profile) {
          recordUserProfileCacheEntry(userKey, dec.profile, false);
          return;
        }
      }
      deferAvatarFetch(userKey);
    }).catch(function () {
      if (epoch === avatarRequestEpoch && !hasFreshAvatarProfile(userKey, slugKey)) deferAvatarFetch(userKey);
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
      if (rec.hasBioField || rec.userId) {
        if (rec.username) map[rec.username.toLowerCase()] = rec;
        if (rec.slug) map[rec.slug.toLowerCase()] = rec;
      }
    }
  }
  return map;
}

async function readAvatarApi(path) {
  var resp = await fetch(getForumOrigin() + '/api/users' + path, {
    method: 'GET',
    credentials: 'same-origin',
    signal: AbortSignal.timeout(8000),
    headers: { Accept: 'application/vnd.api+json' }
  });
  if (resp.status === 429) {
    var retry = resp.headers?.get('Retry-After');
    var until = Number.isFinite(Number(retry)) ? Date.now() + Number(retry) * 1000 : Date.parse(retry);
    avatarRateLimitedUntil = Math.max(avatarRateLimitedUntil, Date.now() + 20000, until || 0);
  }
  if (resp.status === 404) return null;
  if (!resp.ok) throw new Error('HTTP ' + resp.status);
  return resp.json();
}

async function fetchSingleUserProfileViaApi(task) {
  if (typeof fetch !== 'function') return;
  var epoch = avatarRequestEpoch;
  function obsolete() {
    return epoch !== avatarRequestEpoch || hasFreshAvatarProfile(task.key, task.slugKey);
  }
  async function readVisibleAvatar(path) {
    var result = await readAvatarApi(path);
    if (epoch === avatarRequestEpoch && document.hidden) await waitForAvatarVisibility();
    return result;
  }
  try {
    var slug = String(task.slug || task.username || '').trim();
    var id = task.userId || (typeof resolveVerifiedUserId === 'function' && resolveVerifiedUserId(task.username, slug));
    if (!/^\d+$/.test(id)) id = /^\d+$/.test(slug) ? slug : '';
    var json;
    if (!id && slug && slug !== '.' && slug !== '..') {
      json = await readVisibleAvatar('/' + encodeURIComponent(slug) + '?bySlug=true');
      if (obsolete()) return;
      if (!json) {
        // Some installations reject bySlug. Never pick a fuzzy match or an arbitrary first result.
        var list = await readVisibleAvatar('?filter[q]=' + encodeURIComponent(slug) + '&page[limit]=10');
        if (obsolete()) return;
        var exact = Array.isArray(list?.data) && list.data.filter(function (user) {
          return user?.type === 'users' && /^\d+$/.test(user.id) &&
            [user.attributes?.username, user.attributes?.slug].some(function (name) {
              return typeof name === 'string' && name.trim().toLowerCase() === slug.toLowerCase();
            });
        });
        if (exact && exact.length === 1) id = String(exact[0].id);
      }
    }
    if (id) json = await readVisibleAvatar('/' + id);
    if (obsolete()) return;
    var rec = core.extractFlarumUserBioRecord(json);
    if (!rec || !rec.hasBioField || (id && rec.userId !== String(id))) {
      deferAvatarFetch(task.key);
      return;
    }
    if (rec.userId && typeof recordVerifiedUserIdHook === 'function') {
      recordVerifiedUserIdHook(rec.username, rec.slug, rec.userId);
    }
    return await resolveExtractedBioAndCache(task.key, rec.bioText, rec.hrefs, task.slugKey);
  } catch (_err) {
    if (!obsolete()) deferAvatarFetch(task.key);
  }
}

function schedulePumpQueue(delayMs) {
  if (document.hidden || avatarQueueTimer) return;
  avatarQueueTimer = window.setTimeout(function () {
    avatarQueueTimer = null;
    pumpAvatarHttp();
    pumpAvatarFetchQueue();
  }, delayMs);
}

function pumpAvatarFetchQueue() {
  if (document.hidden || !isProfileThemesActive()) return;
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
      resolveExtractedBioAndCache(sbTask.key, rawBio, [], sbTask.slugKey);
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
    if (hasFreshAvatarProfile(t.key, t.slugKey, now)) continue;
    var pRec = payloadBios[t.slug.toLowerCase()] || payloadBios[t.key];
    if (pRec && /^\d+$/.test(pRec.userId)) t.userId = pRec.userId;
    var pHasContent = Boolean(pRec && pRec.hasBioField && ((pRec.bioText && pRec.bioText.trim()) || (pRec.hrefs && pRec.hrefs.length)));
    if (pHasContent) {
      loadKnownAvatarBio(t, pRec.bioText, pRec.hrefs);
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
  var epoch = avatarRequestEpoch;
  requestUserBiosFromBridge(bridgeLookupNames).then(async function (bridgeUsers) {
    if (epoch === avatarRequestEpoch && document.hidden) await waitForAvatarVisibility();
    if (epoch !== avatarRequestEpoch) return;
    bridgeCandidates.forEach(function (cand) { avatarInflightSet.delete(cand.key); });
    if (!isProfileThemesActive()) return;
    bridgeCandidates.forEach(function (cand) {
      if (hasFreshAvatarProfile(cand.key, cand.slugKey)) return;
      var hit = bridgeUsers[cand.slug.toLowerCase()] || bridgeUsers[cand.key];
      if (hit && /^\d+$/.test(hit.id)) {
        cand.userId = String(hit.id);
        if (typeof recordVerifiedUserIdHook === 'function') recordVerifiedUserIdHook(cand.username, cand.slug, hit.id);
      }
      var hitHasContent = Boolean(hit && hit.hasBioField && ((hit.bio && hit.bio.trim()) || (hit.bioHtml && hit.bioHtml.trim())));
      if (hitHasContent) {
        var htmlInfo = typeof core.extractBioLinksFromHtml === 'function' ? core.extractBioLinksFromHtml(hit.bioHtml || '') : { plainText: '', hrefs: [] };
        var combined = [hit.bio || '', htmlInfo.plainText].filter(Boolean).join(' ').trim();
        loadKnownAvatarBio(cand, combined, htmlInfo.hrefs);
      } else if (!avatarInflightSet.has(cand.key)) {
        remaining.push(cand);
      }
    });
    runHttpAvatarBatch(remaining);
  });
}

function loadKnownAvatarBio(task, text, hrefs) {
  var epoch = avatarRequestEpoch;
  avatarInflightSet.add(task.key);
  resolveExtractedBioAndCache(task.key, text, hrefs, task.slugKey).finally(function () {
    if (epoch === avatarRequestEpoch) avatarInflightSet.delete(task.key);
  });
}

// Keep one queue across successive bridge replies, including while both HTTP slots are busy.
function runHttpAvatarBatch(list) {
  list.forEach(function (item) {
    if (avatarInflightSet.has(item.key)) return;
    avatarInflightSet.add(item.key);
    pendingAvatarHttp.push(item);
  });
  pumpAvatarHttp();
}

function pumpAvatarHttp() {
  if (!pendingAvatarHttp.length) return;
  if (!isProfileThemesActive()) {
    pendingAvatarHttp.splice(0).forEach(function (item) { avatarInflightSet.delete(item.key); });
    return;
  }
  if (document.hidden) return;
  if (avatarRateLimitedUntil > Date.now()) {
    schedulePumpQueue(Math.min(20000, avatarRateLimitedUntil - Date.now() + 100));
    return;
  }
  while (activeAvatarRequests < 2 && pendingAvatarHttp.length) {
    var item = pendingAvatarHttp.shift();
    if (hasFreshAvatarProfile(item.key, item.slugKey)) {
      avatarInflightSet.delete(item.key);
      continue;
    }
    activeAvatarRequests++;
    (function (task) {
      var epoch = avatarRequestEpoch;
      fetchSingleUserProfileViaApi(task).finally(function () {
        if (epoch === avatarRequestEpoch) avatarInflightSet.delete(task.key);
        activeAvatarRequests--;
        if (!document.hidden && pendingAvatarHttp.length) window.setTimeout(pumpAvatarHttp, 120);
      });
    })(item);
  }
}

function enqueueAuthorIfNeeded(desc) {
  if (!desc || !desc.key) return;
  if (avatarRetryAt.get(desc.key) > Date.now()) return;
  avatarRetryAt.delete(desc.key);
  if (!isProfileThemesActive()) return;
  if (hasFreshAvatarProfile(desc.key, desc.slugKey)) return;
  if (avatarQueuedSet.has(desc.key) || avatarInflightSet.has(desc.key)) return;
  avatarQueuedSet.add(desc.key);
  // The queue can outlive a whole discussion during a rate limit. Keep only lookup data.
  avatarQueue.push({ key: desc.key, slugKey: desc.slugKey, username: desc.username, slug: desc.slug });
  schedulePumpQueue(50);
}

var visibleDiscussionAvatars = new WeakSet();
function ensurePostAvatarObserver() {
  if (postAvatarObserver || typeof IntersectionObserver !== 'function') return postAvatarObserver;
  postAvatarObserver = new IntersectionObserver(function (entries) {
    if (!isProfileThemesActive()) return;
    for (var i = 0; i < entries.length; i++) {
      var itemEl = entries[i].target;
      // Несколько копий одного анимированного аватара нагружают Firefox
      // даже за экраном. Сам контейнер сохраняет размер и остаётся наблюдаемым.
      if (itemEl.classList.contains('fp-post-avatar-host')) {
        if (itemEl.isConnected) itemEl.classList.toggle('fp-avatar-offscreen', !entries[i].isIntersecting);
        else postAvatarObserver?.unobserve(itemEl);
        continue;
      }
      if (itemEl.classList.contains('DiscussionListItem')) {
        if (entries[i].isIntersecting && itemEl.isConnected) {
          visibleDiscussionAvatars.add(itemEl);
          if (document.hidden) avatarSyncPending = true;
          else syncDiscussionAvatar(itemEl, true, Date.now());
        } else {
          visibleDiscussionAvatars.delete(itemEl);
        }
        continue;
      }
      if (!entries[i].isIntersecting) continue;
      postAvatarObserver.unobserve(itemEl);
      var desc = getPostAuthorDescriptor(itemEl);
      if (desc) enqueueAuthorIfNeeded(desc);
    }
  }, { rootMargin: '240px 0px' });
  return postAvatarObserver;
}

function needsAuthorProfileFetch(desc, now) {
  if (avatarRetryAt.get(desc.key) > now) return false;
  return !hasFreshAvatarProfile(desc.key, desc.slugKey, now) && !avatarQueuedSet.has(desc.key) && !avatarInflightSet.has(desc.key);
}

// Descriptor for an avatar that has only a nickname next to it (reply previews, the header).
// A nickname replaced by the stalker anonymizer is skipped: it is not a real user.
// `slug` is optional: the window with who reacted to a post links to /u/<slug> next to the nickname.
function buildMiniAvatarDescriptor(unameEl, fallbackName, slug) {
  if (unameEl && unameEl.hasAttribute('data-fp-za-orig')) return null;
  var raw = String((unameEl && unameEl.textContent) || fallbackName || '').replace(/^@+/, '').trim();
  if (!raw) return null;
  var key = typeof core.normalizeProfileCacheUsername === 'function'
    ? core.normalizeProfileCacheUsername(raw)
    : raw.toLowerCase();
  if (!key) return null;
  var rawSlug = String(slug || '').replace(/^@+/, '').trim();
  var slugKey = rawSlug
    ? (typeof core.normalizeProfileCacheUsername === 'function' ? core.normalizeProfileCacheUsername(rawSlug) : rawSlug.toLowerCase())
    : '';
  return { key: key, slugKey: slugKey && slugKey !== key ? slugKey : '', username: raw, slug: rawSlug || raw, header: null };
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

// Уведомления в колокольчике: у строки сетка с именованной областью "avatar",
// поэтому host с классом Avatar встаёт на место скрытой картинки.
function syncNotificationAvatars(active, now) {
  document.querySelectorAll('.Notification').forEach(function (notifEl) {
    var origAv = notifEl.querySelector(':scope > .Avatar:not(.fp-post-avatar-host)');
    if (!origAv) return;
    var unameEl = notifEl.querySelector('.Notification-content .username');
    var desc = buildMiniAvatarDescriptor(unameEl);
    if (!desc) return;
    applyCustomAvatarHost(notifEl, origAv, desc, true);
    if (active && needsAuthorProfileFetch(desc, now)) enqueueAuthorIfNeeded(desc);
  });
}

// «Смотреть реакции» и «Сообщение понравилось…» используют разные списки.
// В обоих случаях берём размер штатной аватарки из ссылки на профиль.
function syncReactionModalAvatars(active, now) {
  document.querySelectorAll('.ReactionsModal-user, .PostLikesModal-list > li > a[href*="/u/"]').forEach(function (userEl) {
    var origAv = userEl.querySelector(':scope > .Avatar:not(.fp-post-avatar-host):not(.fp-za-avatar-wrap)');
    if (!origAv) return;
    var unameEl = userEl.querySelector('.username');
    var slug = '';
    var hrefMatch = String(userEl.getAttribute('href') || '').match(/\/u\/([^/?#]+)/i);
    if (hrefMatch && hrefMatch[1]) {
      try { slug = decodeURIComponent(hrefMatch[1]); } catch (_hrefErr) { slug = hrefMatch[1]; }
    }
    var desc = buildMiniAvatarDescriptor(unameEl, slug, slug);
    if (!desc) return;
    applyCustomAvatarHost(userEl, origAv, desc, true);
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

// Your own avatar in the "write a reply" placeholder at the end of a thread.
// It is a full-size post avatar (64 px), so it gets the same frames and crop as avatars in posts.
function syncReplyPlaceholderAvatar(active, now) {
  var placeholder = document.querySelector('.ReplyPlaceholder');
  if (!placeholder) return;
  var origAv = findOriginalPostAvatar(placeholder, placeholder);
  if (!origAv) return;
  var desc = buildMiniAvatarDescriptor(null, getCurrentSessionUsername());
  if (!desc) return;
  applyCustomAvatarHost(placeholder, origAv, desc, false);
  if (active && needsAuthorProfileFetch(desc, now)) enqueueAuthorIfNeeded(desc);
}

// Your own avatar in the opened reply composer (the reply box at the bottom of a thread).
// Flarum keeps the composer body empty until it is opened, so this runs on every DOM pass.
function syncComposerAvatar(active, now) {
  var body = document.querySelector('.ComposerBody');
  if (!body) return;
  var origAv = body.querySelector(':scope > .ComposerBody-avatar:not(.fp-post-avatar-host)');
  if (!origAv) return;
  var desc = buildMiniAvatarDescriptor(null, getCurrentSessionUsername());
  if (!desc) return;
  applyCustomAvatarHost(body, origAv, desc, false);
  if (active && needsAuthorProfileFetch(desc, now)) enqueueAuthorIfNeeded(desc);
}

// Аватары авторов в списках тем: лента (все темы, теги, подписки) и «Темы» в профиле — везде 50 px,
// поэтому аватар автора получает ту же картинку, кроп и обводку Forum+, что и в постах.
function syncDiscussionAvatar(itemEl, active, now) {
  var link = itemEl.querySelector('.DiscussionListItem-author');
  var origAv = (link || itemEl).querySelector('.Avatar:not(.fp-post-avatar-host):not(.fp-za-avatar-wrap)');
  if (!origAv) return;
  var slug = '';
  var match = link ? String(link.getAttribute('href') || '').match(/\/u\/([^/?#]+)/i) : null;
  if (match && match[1]) {
    try { slug = decodeURIComponent(match[1]); } catch (_error) { slug = match[1]; }
  }
  var desc = buildMiniAvatarDescriptor(null, slug || origAv.getAttribute('alt') || '');
  if (!desc) return;
  applyCustomAvatarHost(itemEl, origAv, desc, false);
  if (active && needsAuthorProfileFetch(desc, now)) enqueueAuthorIfNeeded(desc);
}

function syncDiscussionListAvatars(active, now) {
  // Ограничиваем и запрос профиля, и загрузку уже известной картинки. При выключении чистим всю ленту.
  var lazy = isProfileThemesActive() && typeof IntersectionObserver === 'function';
  var obs = lazy && active ? ensurePostAvatarObserver() : null;
  document.querySelectorAll('.DiscussionListItem').forEach(function (itemEl) {
    if (obs) obs.observe(itemEl);
    if (lazy && !visibleDiscussionAvatars.has(itemEl)) return;
    syncDiscussionAvatar(itemEl, active, now);
  });
}

function syncThreadAvatars() {
  var active = isProfileThemesActive();
  avatarSyncPending = active && document.hidden;
  if (avatarSyncPending) return;
  if (!active) {
    if (postAvatarObserver) {
      postAvatarObserver.disconnect();
      postAvatarObserver = null;
      visibleDiscussionAvatars = new WeakSet();
    }
    if (avatarQueue.length || avatarInflightSet.size || avatarQueueTimer || avatarVisibilityWaiters.size) resetAvatarFetchQueue();
  }
  var now = Date.now();
  syncSessionAvatar(active, now);
  syncReactionModalAvatars(active, now);
  syncPreviewAvatars(active, now);
  syncNotificationAvatars(active, now);
  syncReplyPlaceholderAvatar(active, now);
  syncComposerAvatar(active, now);
  syncDiscussionListAvatars(active, now);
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
