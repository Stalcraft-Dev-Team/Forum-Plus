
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

  function sendResponse(requestId, result) {
    document.dispatchEvent(new CustomEvent(RES_EVENT, {
      detail: JSON.stringify({ requestId: requestId, result: result })
    }));
  }

  document.addEventListener(REQ_EVENT, function (event) {
    var msg;
    try { msg = JSON.parse(event.detail); } catch (_err) { return; }
    if (!msg || !msg.requestId) return;

    if (msg.action === 'get-context') {
      try { sendResponse(msg.requestId, handleGetContext(msg.payload)); }
      catch (err) { sendResponse(msg.requestId, { ok: false, error: formatFlarumError(err) }); }
      return;
    }
    if (msg.action === 'get-notification-reactions') {
      try { sendResponse(msg.requestId, handleGetNotificationReactions()); }
      catch (err) { sendResponse(msg.requestId, { ok: false, error: formatFlarumError(err) }); }
      return;
    }
    if (msg.action === 'get-user-bios') {
      try { sendResponse(msg.requestId, handleGetUserBios(msg.payload)); }
      catch (err) { sendResponse(msg.requestId, { ok: false, users: {}, error: formatFlarumError(err) }); }
      return;
    }
    var asyncAction = msg.action === 'get-ignored-list' ? handleGetIgnoredList
      : msg.action === 'get-ignored-meta' ? handleGetIgnoredMeta
      : msg.action === 'react' ? handleReact
      : msg.action === 'quick-reply' ? handleQuickReply
      : null;
    if (!asyncAction) return;
    Promise.resolve().then(function () { return asyncAction(msg.payload); })
      .then(function (res) { sendResponse(msg.requestId, res); })
      .catch(function (err) {
        sendResponse(msg.requestId, { ok: false, code: msg.action === 'react' ? 'REQUEST_FAILED' : undefined, error: formatFlarumError(err) });
      });
  });

  function notifyRouteChange() {
    document.dispatchEvent(new CustomEvent(ROUTE_EVENT, {
      detail: JSON.stringify({ href: window.location.href })
    }));
  }

  var origPushState = window.history.pushState;
  var origReplaceState = window.history.replaceState;

  window.history.pushState = function () {
    var ret = origPushState.apply(this, arguments);
    notifyRouteChange();
    return ret;
  };

  window.history.replaceState = function () {
    var ret = origReplaceState.apply(this, arguments);
    notifyRouteChange();
    return ret;
  };

  window.addEventListener('popstate', notifyRouteChange);
})();
