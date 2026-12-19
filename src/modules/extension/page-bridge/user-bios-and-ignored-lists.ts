// @ts-nocheck
// Биографии пользователей и список игнорируемых (`handleGetUserBios`, `handleGetIgnoredList`).
// Часть общей области видимости моста страницы: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function handleGetUserBios(payload) {
  var names = Array.isArray(payload && payload.usernames) ? payload.usernames : [];
  var out = {};
  if (!window.app || !window.app.store || typeof window.app.store.all !== 'function') {
    return { ok: true, users: out };
  }
  var wanted = {};
  for (var i = 0; i < names.length; i++) {
    var clean = String(names[i] || '').replace(/^@+/, '').trim().toLowerCase();
    if (clean) wanted[clean] = true;
  }
  var users = window.app.store.all('users') || [];
  for (var uIdx = 0; uIdx < users.length; uIdx++) {
    var u = users[uIdx];
    if (!u) continue;
    var uname = typeof u.username === 'function' ? u.username() : (u.data && u.data.attributes && u.data.attributes.username);
    var uslug = typeof u.slug === 'function' ? u.slug() : (u.data && u.data.attributes && u.data.attributes.slug);
    var keyName = String(uname || '').trim().toLowerCase();
    var keySlug = String(uslug || '').trim().toLowerCase();
    if ((!keyName || !wanted[keyName]) && (!keySlug || !wanted[keySlug])) continue;

    var uid = typeof u.id === 'function' ? u.id() : (u.data && u.data.id);
    var strId = uid != null ? String(uid).trim() : '';
    var attrs = (u.data && u.data.attributes) || {};
    var rawBio = typeof u.bio === 'function' ? u.bio() : attrs.bio;
    var rawBioHtml = typeof u.bioHtml === 'function' ? u.bioHtml() : attrs.bioHtml;
    var hasBioField = typeof rawBio === 'string' || typeof rawBioHtml === 'string';
    if (!hasBioField && !strId) continue;

    var rawCover = typeof u.cover === 'function' ? u.cover() : attrs.cover;
    var rawCoverThumbnail = typeof u.cover_thumbnail === 'function' ? u.cover_thumbnail() : attrs.cover_thumbnail;
    var rec = {
      id: strId,
      hasBioField: hasBioField,
      bio: typeof rawBio === 'string' ? rawBio : '',
      bioHtml: typeof rawBioHtml === 'string' ? rawBioHtml : '',
      cover: typeof rawCover === 'string' ? rawCover : '',
      coverThumbnail: typeof rawCoverThumbnail === 'string' ? rawCoverThumbnail : ''
    };
    if (keyName && wanted[keyName]) out[keyName] = rec;
    if (keySlug && wanted[keySlug]) out[keySlug] = rec;
  }
  return { ok: true, users: out };
}

function extractBridgeUserMeta(u) {
  if (!u) return null;
  var uid = typeof u.id === 'function' ? u.id() : (u.data && u.data.id);
  if (uid == null || uid === '') return null;
  var attrs = (u.data && u.data.attributes) || {};
  return {
    id: String(uid),
    displayName: typeof u.displayName === 'function' ? (u.displayName() || '') : (attrs.displayName || ''),
    slug: typeof u.slug === 'function' ? (u.slug() || '') : (attrs.slug || ''),
    username: typeof u.username === 'function' ? (u.username() || '') : (attrs.username || '')
  };
}

var nativeIgnorePrototypes = new WeakSet();
var ignoredListChangedEvent = 'fpp-ti:ignore-changed';

function observeNativeIgnoreSaves(user) {
  var prototype = Object.getPrototypeOf(user);
  if (!prototype || typeof prototype.save !== 'function' || nativeIgnorePrototypes.has(prototype)) return;

  var save = prototype.save;
  prototype.save = function (attributes) {
    var ignored = attributes?.ignored;
    var owner = typeof ignored === 'boolean' ? window.app?.session?.user : null;
    var result = save.apply(this, arguments);
    if (owner && result && typeof result.then === 'function') {
      var changedUser = this;
      result.then(function () {
        var accountId = owner?.id?.();
        var meta = extractBridgeUserMeta(changedUser);
        if (!accountId || !meta || window.app?.session?.user !== owner) return;
        document.dispatchEvent(new CustomEvent(ignoredListChangedEvent, {
          detail: JSON.stringify({ accountId: String(accountId), user: meta, ignored: ignored })
        }));
      }).catch(function () {});
    }
    return result;
  };
  nativeIgnorePrototypes.add(prototype);
}

function readNativeIgnoredUsers(user, store) {
  var related = user.ignoredUsers?.();
  var relationship = user.data?.relationships?.ignoredUsers?.data;
  if (!Array.isArray(relationship) && !(Array.isArray(related) && related.length)) return null;

  var users = new Map();
  if (Array.isArray(related)) {
    for (var entry of related) {
      var meta = extractBridgeUserMeta(entry);
      if (meta) users.set(meta.id, meta);
    }
  }
  if (!Array.isArray(relationship)) return Array.from(users.values());

  return relationship.filter(function (ref) {
    return /^\d+$/.test(String(ref?.id || ''));
  }).map(function (ref) {
    var id = String(ref.id);
    return users.get(id) || extractBridgeUserMeta(store.getById?.('users', id)) || { id: id };
  });
}

async function handleGetIgnoredList(payload) {
  var app = window.app;
  if (!app?.store || !app.session) return { ok: false };
  var user = app.session.user;
  if (!user) return { ok: true, accountId: null, users: [] };
  var accountId = String(user.id());
  observeNativeIgnoreSaves(user);

  var users = readNativeIgnoredUsers(user, app.store);
  if ((payload?.reload || users === null) && typeof app.store.find === 'function') {
    try {
      var loaded = await app.store.find('users', accountId, { include: 'ignoredUsers' });
      if (app.session.user !== user) return { ok: false };
      var loadedUser = loaded || user;
      users = readNativeIgnoredUsers(loadedUser, app.store);
      if (users === null && Array.isArray(loadedUser.ignoredUsers?.())) users = [];
    } catch (_err) {
      return { ok: false, accountId: accountId };
    }
  }
  return { ok: users !== null, accountId: accountId, users: users };
}

function handleGetIgnoredMeta(payload) {
  var store = window.app && window.app.store;
  if (!store) return Promise.resolve({ ok: true, usersById: {}, discussionAuthors: {}, postAuthors: {} });
  var ids = Array.isArray(payload && payload.ids) ? payload.ids : [];
  var discIds = Array.isArray(payload && payload.discussionIds) ? payload.discussionIds : [];
  var postIds = Array.isArray(payload && payload.postIds) ? payload.postIds : [];
  var profileSlug = payload && typeof payload.profileSlug === 'string' ? payload.profileSlug.trim() : '';
  var usersById = {}, discussionAuthors = {}, postAuthors = {}, fetches = [];

  ids.forEach(function (rawId) {
    var uid = String(rawId || '').trim();
    if (!/^\d+$/.test(uid)) return;
    var meta = extractBridgeUserMeta(typeof store.getById === 'function' ? store.getById('users', uid) : null);
    if (meta) usersById[uid] = meta;
    else if (typeof store.find === 'function') {
      fetches.push(Promise.resolve(store.find('users', uid)).then(function (loaded) {
        var m = extractBridgeUserMeta(loaded);
        if (m) usersById[uid] = m;
      }).catch(function () {}));
    }
  });
  if (profileSlug) {
    var slugKey = profileSlug.toLowerCase();
    var foundProfileUser = null;
    var curUser = window.app && window.app.current && (
      (typeof window.app.current.get === 'function' && window.app.current.get('user')) ||
      (window.app.current.data && window.app.current.data.user)
    );
    var curMeta = extractBridgeUserMeta(curUser);
    if (curMeta && (curMeta.id === profileSlug || curMeta.slug.toLowerCase() === slugKey || curMeta.username.toLowerCase() === slugKey)) {
      usersById[curMeta.id] = curMeta;
      foundProfileUser = curMeta;
    }
    if (!foundProfileUser && typeof store.all === 'function') {
      var allUsers = store.all('users') || [];
      for (var ui = 0; ui < allUsers.length; ui++) {
        var um = extractBridgeUserMeta(allUsers[ui]);
        if (um && (um.id === profileSlug || um.slug.toLowerCase() === slugKey || um.username.toLowerCase() === slugKey)) {
          usersById[um.id] = um;
          foundProfileUser = um;
          break;
        }
      }
    }
    if (!foundProfileUser && typeof store.find === 'function') {
      fetches.push(Promise.resolve(store.find('users', profileSlug)).then(function (loaded) {
        var m = extractBridgeUserMeta(loaded);
        if (m) usersById[m.id] = m;
      }).catch(function () {}));
    }
  }
  discIds.forEach(function (did) {
    var k = String(did || '').trim();
    var disc = k && typeof store.getById === 'function' ? store.getById('discussions', k) : null;
    var m = disc && typeof disc.user === 'function' ? extractBridgeUserMeta(disc.user()) : null;
    if (m) discussionAuthors[k] = m;
  });
  postIds.forEach(function (pid) {
    var k = String(pid || '').trim();
    var post = k && typeof store.getById === 'function' ? store.getById('posts', k) : null;
    var m = post && typeof post.user === 'function' ? extractBridgeUserMeta(post.user()) : null;
    if (m) postAuthors[k] = m;
  });
  return Promise.all(fetches).then(function () {
    return { ok: true, usersById: usersById, discussionAuthors: discussionAuthors, postAuthors: postAuthors };
  });
}
