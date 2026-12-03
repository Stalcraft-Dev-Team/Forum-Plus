(function () {
  'use strict';

  var REQ_EVENT = 'fpp-qr:request';
  var RES_EVENT = 'fpp-qr:response';
  var ROUTE_EVENT = 'fpp-qr:route-change';

  if (window.__fppQrBridgeInstalled) {
    return;
  }
  window.__fppQrBridgeInstalled = true;

  function serializeReactions() {
    try {
      if (!window.app || !window.app.forum || typeof window.app.forum.reactions !== 'function') {
        return [];
      }
      var fof = window.flarum && window.flarum.extensions && window.flarum.extensions['fof-reactions'];
      var emojiUtil = fof && fof.commonUtil && typeof fof.commonUtil.emoji === 'function'
        ? fof.commonUtil.emoji
        : null;

      return window.app.forum.reactions()
        .filter(function (r) {
          return r && typeof r.enabled === 'function' ? Boolean(r.enabled()) : true;
        })
        .map(function (r) {
          var id = String(r.id());
          var identifier = typeof r.identifier === 'function' ? r.identifier() : '';
          var display = typeof r.display === 'function' ? (r.display() || null) : null;
          var type = typeof r.type === 'function' ? r.type() : 'emoji';
          var emojiInfo = type === 'emoji' && emojiUtil ? emojiUtil(identifier) : null;

          return {
            id: id,
            identifier: identifier,
            display: display,
            type: type,
            enabled: true,
            uc: emojiInfo && emojiInfo.uc ? emojiInfo.uc : null,
            url: emojiInfo && emojiInfo.url ? emojiInfo.url : null
          };
        });
    } catch (_err) {
      return [];
    }
  }

  var decoratedReactionNotificationTypes = new WeakSet();

  function handleGetNotificationReactions() {
    var prototype = window.app?.notificationComponents?.postReacted?.prototype;
    if (prototype && typeof prototype.view === 'function' && !decoratedReactionNotificationTypes.has(prototype)) {
      var view = prototype.view;
      prototype.view = function () {
        var vnode = view.apply(this, arguments);
        try {
          var content = this.attrs.notification.content();
          var reaction = typeof content === 'string' ? JSON.parse(content) : content;
          if (vnode?.attrs && typeof reaction?.identifier === 'string' && reaction.identifier.trim()) {
            var key = String(reaction.type || 'emoji').trim() + ':' + reaction.identifier.trim();
            vnode.attrs['data-fp-notification-reaction'] = key;
          }
        } catch (_err) {
          // Leave older or malformed notifications as rendered by the forum.
        }
        return vnode;
      };
      decoratedReactionNotificationTypes.add(prototype);
      if (document.querySelector('.Notification--postReacted')) window.m?.redraw?.();
    }
    return { ok: true, ready: Boolean(prototype && decoratedReactionNotificationTypes.has(prototype)), reactions: serializeReactions() };
  }

  function extractReactionId(raw) {
    if (raw == null || raw === false || raw === '') {
      return null;
    }
    if (typeof raw === 'object') {
      if (typeof raw.reaction === 'function') {
        var nested = raw.reaction();
        var nestedId = extractReactionId(nested);
        if (nestedId != null) return nestedId;
      }
      if (typeof raw.reactionId === 'function') {
        var rid = raw.reactionId();
        if (rid != null && rid !== false && rid !== '') return String(rid);
      }
      var relReaction = (raw.data && raw.data.relationships && raw.data.relationships.reaction && raw.data.relationships.reaction.data) ||
        (raw.relationships && raw.relationships.reaction && raw.relationships.reaction.data);
      if (relReaction && relReaction.id != null && relReaction.id !== '') {
        return String(relReaction.id);
      }
      var attrs = (raw.data && raw.data.attributes) || raw.attributes;
      if (attrs && attrs.reaction_id != null && attrs.reaction_id !== '') {
        return String(attrs.reaction_id);
      }
      if (raw.reaction_id != null && raw.reaction_id !== '') {
        return String(raw.reaction_id);
      }
      var modelType = (raw.data && raw.data.type) || raw.type;
      if (modelType === 'post_reactions' || modelType === 'post-reactions') {
        return null;
      }
      if (typeof raw.id === 'function') {
        var fid = raw.id();
        return fid != null && fid !== false && fid !== '' ? String(fid) : null;
      }
      if (raw.id != null && raw.id !== false && raw.id !== '') {
        return String(raw.id);
      }
      return null;
    }
    return String(raw);
  }

  function findInPostsList(list, targetId) {
    if (!Array.isArray(list)) return null;
    for (var i = 0; i < list.length; i++) {
      var sp = list[i];
      if (!sp) continue;
      var sid = typeof sp.id === 'function' ? sp.id() : (sp.data && sp.data.id);
      if (sid != null && String(sid) === targetId) return sp;
    }
    return null;
  }

  function buildPostsFallbackMap() {
    var map = Object.create(null);
    var addList = function (list) {
      if (!Array.isArray(list)) return;
      for (var i = 0; i < list.length; i++) {
        var sp = list[i];
        if (!sp) continue;
        var sid = typeof sp.id === 'function' ? sp.id() : (sp.data && sp.data.id);
        if (sid != null) {
          var key = String(sid);
          if (!map[key]) map[key] = sp;
        }
      }
    };
    if (window.app && window.app.store && typeof window.app.store.all === 'function') {
      addList(window.app.store.all('posts'));
    }
    if (window.app && window.app.current) {
      var stream = typeof window.app.current.get === 'function'
        ? window.app.current.get('stream')
        : (window.app.current.data ? window.app.current.data.stream : null);
      addList(stream && typeof stream.posts === 'function' ? stream.posts() : null);
      var disc = typeof window.app.current.get === 'function'
        ? window.app.current.get('discussion')
        : (window.app.current.data ? window.app.current.data.discussion : null);
      addList(disc && typeof disc.posts === 'function' ? disc.posts() : null);
    }
    return map;
  }

  function getPostModel(postId, fallbackRef) {
    if (!window.app || !window.app.store) {
      return null;
    }
    var targetId = String(postId);
    var model = typeof window.app.store.getById === 'function'
      ? window.app.store.getById('posts', targetId)
      : null;
    if (!model && /^\d+$/.test(targetId) && typeof window.app.store.getById === 'function') {
      model = window.app.store.getById('posts', Number(targetId));
    }
    if (!model && window.app.store.data && window.app.store.data.posts) {
      model = window.app.store.data.posts[targetId] || null;
    }
    if (!model) {
      if (fallbackRef) {
        if (!fallbackRef.map) fallbackRef.map = buildPostsFallbackMap();
        model = fallbackRef.map[targetId] || null;
      } else {
        if (!model && typeof window.app.store.all === 'function') {
          model = findInPostsList(window.app.store.all('posts'), targetId);
        }
        if (!model && window.app.current) {
          var stream = typeof window.app.current.get === 'function'
            ? window.app.current.get('stream')
            : (window.app.current.data ? window.app.current.data.stream : null);
          model = findInPostsList(stream && typeof stream.posts === 'function' ? stream.posts() : null, targetId);
          if (!model) {
            var disc = typeof window.app.current.get === 'function'
              ? window.app.current.get('discussion')
              : (window.app.current.data ? window.app.current.data.discussion : null);
            model = findInPostsList(disc && typeof disc.posts === 'function' ? disc.posts() : null, targetId);
          }
        }
      }
    }
    if (!model) {
      return null;
    }
    var fid = typeof model.id === 'function' ? model.id() : null;
    var resolvedId = fid != null
      ? String(fid)
      : (model.data && model.data.id != null ? String(model.data.id) : targetId);
    if (resolvedId !== targetId) {
      return null;
    }
    return model;
  }

  function isCommentPostModel(post) {
    if (!post) {
      return false;
    }
    var contentType = typeof post.contentType === 'function'
      ? post.contentType()
      : (typeof post.contentType === 'string'
        ? post.contentType
        : (post.data && post.data.attributes ? post.data.attributes.contentType : null));
    if (contentType === 'comment') {
      return true;
    }
    if (contentType != null && contentType !== '') {
      return false;
    }
    return typeof post.canReact === 'function' || typeof post.userReaction === 'function' || typeof post.save === 'function';
  }

  function isDomCommentPost(postId) {
    var idStr = String(postId == null ? '' : postId).trim();
    if (!/^\d+$/.test(idStr)) return false;
    var safeId = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(idStr) : idStr;
    var itemEl = document.querySelector(
      '.PostStream-item[data-id="' + safeId + '"], .PostsUserPage-list > li[data-fp-post-id="' + safeId + '"], .PostsUserPage-list > li[data-id="' + safeId + '"]'
    );
    if (!itemEl) return false;
    if (itemEl.querySelector('.ReplyPlaceholder') || itemEl.querySelector('.EventPost')) return false;
    var dtype = itemEl.getAttribute('data-type');
    return !dtype || dtype === 'comment';
  }

  function buildPostContextEntry(post, isAuthenticated, sessionUserId) {
    if (!post || !isCommentPostModel(post)) {
      return {
        exists: false,
        isComment: false,
        canReact: false,
        canReply: false,
        isOwn: false,
        userReaction: null
      };
    }

    var userReaction = typeof post.userReaction === 'function' ? post.userReaction() : null;
    var canReact = typeof post.canReact === 'function' ? Boolean(post.canReact()) : false;
    var postUser = typeof post.user === 'function' ? post.user() : null;
    var postAuthorId = postUser && typeof postUser.id === 'function'
      ? String(postUser.id())
      : (post.data && post.data.relationships && post.data.relationships.user && post.data.relationships.user.data
        ? String(post.data.relationships.user.data.id)
        : null);
    var isOwn = Boolean(sessionUserId && postAuthorId && sessionUserId === postAuthorId);

    var disc = typeof post.discussion === 'function' ? post.discussion() : null;
    var discCanReply = disc && typeof disc.canReply === 'function' ? Boolean(disc.canReply()) : true;
    var postCanReply = typeof post.canReply === 'function' ? Boolean(post.canReply()) : true;
    var isHidden = typeof post.isHidden === 'function'
      ? Boolean(post.isHidden())
      : Boolean(post.data && post.data.attributes && post.data.attributes.isHidden);

    return {
      exists: true,
      isComment: true,
      canReact: canReact,
      canReply: Boolean(isAuthenticated && discCanReply && postCanReply && !isHidden),
      isOwn: isOwn,
      userReaction: extractReactionId(userReaction)
    };
  }

  function handleGetContext(payload) {
    var postIds = Array.isArray(payload && payload.postIds) ? payload.postIds : [];
    var profileRefs = Array.isArray(payload && payload.profileRefs) ? payload.profileRefs : [];
    var posts = {};
    var resolvedProfilePosts = {};
    var appReady = Boolean(window.app && window.app.store && window.app.forum);
    var allowAnon = appReady && typeof window.app.forum.attribute === 'function'
      ? Boolean(window.app.forum.attribute('fofReactionsAllowAnonymous'))
      : false;
    var isAuthenticated = Boolean(appReady && window.app.session && window.app.session.user);

    var sessionUserId = isAuthenticated && typeof window.app.session.user.id === 'function'
      ? String(window.app.session.user.id())
      : null;

    var fallbackRef = { map: null };
    for (var i = 0; i < postIds.length; i++) {
      var id = String(postIds[i]);
      posts[id] = buildPostContextEntry(getPostModel(id, fallbackRef), isAuthenticated, sessionUserId);
    }

    if (appReady && profileRefs.length > 0 && typeof resolveProfilePostModel === 'function') {
      for (var rIdx = 0; rIdx < profileRefs.length; rIdx++) {
        var ref = profileRefs[rIdx];
        if (!ref || !ref.key) continue;
        var matched = resolveProfilePostModel(ref);
        var matchedId = matched ? getPostModelId(matched) : '';
        if (!matchedId || !/^\d+$/.test(matchedId)) continue;
        resolvedProfilePosts[String(ref.key)] = matchedId;
        if (!posts[matchedId] || !posts[matchedId].exists) {
          posts[matchedId] = buildPostContextEntry(matched, isAuthenticated, sessionUserId);
        }
      }
    }

    return {
      ok: true,
      appReady: appReady,
      isAuthenticated: isAuthenticated,
      allowAnonymous: allowAnon,
      reactions: serializeReactions(),
      posts: posts,
      resolvedProfilePosts: resolvedProfilePosts
    };
  }


  function getPostModelId(post) {
    if (!post) return '';
    var pid = typeof post.id === 'function' ? post.id() : (post.data && post.data.id);
    return pid != null ? String(pid).trim() : '';
  }

  function getPostDiscussionId(post) {
    if (!post) return '';
    var disc = typeof post.discussion === 'function' ? post.discussion() : null;
    if (disc && typeof disc.id === 'function') {
      var did = disc.id();
      if (did != null && did !== '') return String(did);
    }
    var rel = post.data && post.data.relationships && post.data.relationships.discussion && post.data.relationships.discussion.data;
    if (rel && rel.id != null && rel.id !== '') return String(rel.id);
    if (typeof post.discussionId === 'function') {
      var fnDid = post.discussionId();
      if (fnDid != null && fnDid !== '') return String(fnDid);
    }
    return '';
  }

  function getPostNumberStr(post) {
    if (!post) return '';
    var num = typeof post.number === 'function'
      ? post.number()
      : (post.data && post.data.attributes ? post.data.attributes.number : null);
    return num != null && num !== '' ? String(num) : '';
  }

  function getPostCreatedMs(post) {
    if (!post) return NaN;
    var raw = typeof post.createdAt === 'function'
      ? post.createdAt()
      : (post.data && post.data.attributes ? post.data.attributes.createdAt : null);
    if (raw instanceof Date) return raw.getTime();
    return raw ? Date.parse(String(raw)) : NaN;
  }

  function resolveProfilePostModel(ref) {
    if (!ref || !window.app || !window.app.store || typeof window.app.store.all !== 'function') return null;
    var list = window.app.store.all('posts');
    if (!Array.isArray(list) || list.length === 0) return null;
    var discId = ref.discussionId ? String(ref.discussionId).trim() : '';
    var postNum = ref.postNumber ? String(ref.postNumber).trim() : '';
    var i;
    if (discId && postNum) {
      for (i = 0; i < list.length; i++) {
        var p = list[i];
        if (!p || !isCommentPostModel(p)) continue;
        if (getPostDiscussionId(p) === discId && getPostNumberStr(p) === postNum) return p;
      }
    }
    var refTs = ref.createdAt ? Date.parse(String(ref.createdAt)) : NaN;
    if (Number.isFinite(refTs)) {
      for (i = 0; i < list.length; i++) {
        var cp = list[i];
        if (!cp || !isCommentPostModel(cp)) continue;
        if (discId && getPostDiscussionId(cp) !== discId) continue;
        var pTs = getPostCreatedMs(cp);
        if (Number.isFinite(pTs) && Math.abs(pTs - refTs) <= 5000) return cp;
      }
    }
    return null;
  }

  function formatFlarumError(err) {
    if (!err) {
      return 'Не удалось выполнить запрос к форуму.';
    }
    if (err.status === 419) {
      return 'Сессия устарела (CSRF 419). Обновите страницу или перезайдите в аккаунт.';
    }
    if (err.status === 401) {
      return 'Требуется авторизация на форуме. Обновите страницу или перезайдите в аккаунт.';
    }
    if (err.status === 403) {
      return 'Нет прав или сессия устарела. Обновите страницу или перезайдите в аккаунт.';
    }
    if (err.status === 429) {
      return 'Слишком много запросов. Попробуйте чуть позже.';
    }
    if (err.response && Array.isArray(err.response.errors) && err.response.errors[0]) {
      var first = err.response.errors[0];
      if (first.detail) {
        return String(first.detail);
      }
      if (first.code) {
        return 'Ошибка форума: ' + String(first.code);
      }
    }
    if (err.message) {
      return String(err.message);
    }
    return 'Ошибка при отправке реакции.';
  }

  function refreshPageBridgeCsrfToken() {
    var apiBase = window.app && window.app.forum && typeof window.app.forum.attribute === 'function'
      ? (window.app.forum.attribute('apiUrl') || (window.location.origin + '/api'))
      : (window.location.origin + '/api');
    var url = String(apiBase).replace(/\/+$/, '') + '/discussions?page[limit]=1';
    if (typeof window.fetch !== 'function') {
      return Promise.resolve('');
    }
    return window.fetch(url, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/vnd.api+json' }
    }).then(function (resp) {
      var tok = resp && resp.headers && typeof resp.headers.get === 'function'
        ? resp.headers.get('X-CSRF-Token')
        : '';
      if (tok && window.app && window.app.session) {
        window.app.session.csrfToken = tok;
      }
      return tok || '';
    }).catch(function () {
      return '';
    });
  }

  function handleReact(payload) {
    var postId = payload && payload.postId != null ? String(payload.postId) : '';
    var targetReactionId = payload && payload.reactionId != null ? String(payload.reactionId) : '';
    var trigger = payload && payload.trigger ? String(payload.trigger) : 'button';

    if (!/^\d+$/.test(postId)) {
      return Promise.resolve({
        ok: false,
        code: 'INVALID_POST_ID',
        error: 'Некорректный ID поста.'
      });
    }

    if (!window.app || (!window.app.store && typeof window.app.request !== 'function')) {
      return Promise.resolve({
        ok: false,
        code: 'APP_NOT_READY',
        error: 'Приложение форума ещё не загрузилось.'
      });
    }

    var allowAnon = window.app.forum && typeof window.app.forum.attribute === 'function'
      ? Boolean(window.app.forum.attribute('fofReactionsAllowAnonymous'))
      : false;
    var isAuthenticated = Boolean(window.app.session && window.app.session.user);

    if (!isAuthenticated && !allowAnon) {
      return Promise.resolve({
        ok: false,
        code: 'AUTH_REQUIRED',
        error: 'Войдите на форум, чтобы ставить реакции.'
      });
    }

    var ensurePostPromise = Promise.resolve(getPostModel(postId)).then(function (found) {
      if (found) return found;
      if (window.app.store && typeof window.app.store.find === 'function') {
        return Promise.resolve(window.app.store.find('posts', postId)).then(function (loaded) {
          var candidate = Array.isArray(loaded) ? findInPostsList(loaded, postId) : loaded;
          return candidate || getPostModel(postId);
        }).catch(function () {
          return getPostModel(postId);
        });
      }
      return null;
    });

    return ensurePostPromise.then(function (post) {
      if (post && !isCommentPostModel(post) && !isDomCommentPost(postId)) {
        return {
          ok: false,
          code: 'NO_MODEL',
          error: 'На этот тип элемента нельзя поставить реакцию.'
        };
      }

      if (post && isAuthenticated && window.app.session.user) {
        var sessionId = typeof window.app.session.user.id === 'function' ? String(window.app.session.user.id()) : null;
        var postUser = typeof post.user === 'function' ? post.user() : null;
        var authorId = postUser && typeof postUser.id === 'function'
          ? String(postUser.id())
          : (post.data && post.data.relationships && post.data.relationships.user && post.data.relationships.user.data
            ? String(post.data.relationships.user.data.id)
            : null);
        if (sessionId && authorId && sessionId === authorId) {
          return {
            ok: false,
            code: 'OWN_POST',
            error: 'Нельзя поставить реакцию на собственное сообщение.'
          };
        }
      }

      if (post && typeof post.canReact === 'function' && post.canReact() === false) {
        return {
          ok: false,
          code: 'FORBIDDEN',
          error: 'Вы не можете поставить реакцию на этот пост.'
        };
      }

      if (post && typeof post.save === 'function') {
        return executeReactSave(post, postId, targetReactionId, trigger);
      }

      return executeDirectApiReact(postId, targetReactionId, trigger, post || null);
    });
  }
  function safeRedraw() {
    try {
      if (window.m && typeof window.m.redraw === 'function') {
        window.m.redraw();
      }
    } catch (_redrawErr) {
      // Ignore Flarum view redraw exceptions after persistence
    }
  }

  function resolveReactionModel(targetReactionId) {
    var forumReactions = window.app && window.app.forum && typeof window.app.forum.reactions === 'function'
      ? window.app.forum.reactions()
      : [];
    var found = Array.isArray(forumReactions)
      ? forumReactions.find(function (r) { return r && String(r.id()) === targetReactionId; })
      : null;
    if (!found && window.app && window.app.store && typeof window.app.store.getById === 'function') {
      found = window.app.store.getById('reactions', targetReactionId);
    }
    if (!found && window.app && window.app.store && typeof window.app.store.all === 'function') {
      var allReactions = window.app.store.all('reactions');
      if (Array.isArray(allReactions)) {
        found = allReactions.find(function (r) {
          return r && typeof r.id === 'function' && String(r.id()) === targetReactionId;
        }) || null;
      }
    }
    return found || null;
  }

  function computeReactResult(prevReactionId, nextReactionId, targetReactionId) {
    var action = 'updated';
    if (prevReactionId === targetReactionId && nextReactionId !== targetReactionId) {
      action = 'removed';
    } else if (prevReactionId && prevReactionId !== targetReactionId && nextReactionId === targetReactionId) {
      action = 'switched';
    } else if (nextReactionId === targetReactionId) {
      action = 'added';
    }
    return {
      ok: true,
      action: action,
      prevReactionId: prevReactionId,
      nextReactionId: nextReactionId,
      targetReactionId: targetReactionId
    };
  }

  function extractNextReactionFromPayload(payload, postId, prevReactionId, targetReactionId) {
    var fresh = getPostModel(postId);
    if (fresh && typeof fresh.userReaction === 'function') {
      return extractReactionId(fresh.userReaction());
    }
    var data = payload && payload.data ? payload.data : null;
    if (data && data.attributes && data.attributes.userReactionIdentifier !== undefined) {
      return extractReactionId(data.attributes.userReactionIdentifier);
    }
    if (data && data.attributes && data.attributes.userReaction !== undefined) {
      return extractReactionId(data.attributes.userReaction);
    }
    var rel = data && data.relationships && data.relationships.userReaction ? data.relationships.userReaction.data : undefined;
    if (rel !== undefined) {
      return extractReactionId(rel);
    }
    return prevReactionId === targetReactionId ? null : targetReactionId;
  }

  function executeDirectApiReact(postId, targetReactionId, trigger, existingPost, allowRetry) {
    var canRetry = allowRetry !== false;
    var reactionModel = resolveReactionModel(targetReactionId);
    if (reactionModel && typeof reactionModel.enabled === 'function' && !reactionModel.enabled()) {
      return Promise.resolve({
        ok: false,
        code: 'INVALID_REACTION',
        error: 'Выбранная реакция недоступна на форуме.'
      });
    }

    var prevRaw = existingPost && typeof existingPost.userReaction === 'function' ? existingPost.userReaction() : null;
    var prevReactionId = extractReactionId(prevRaw);

    if ((trigger === 'dblclick' || trigger === 'hotkey') && prevReactionId === targetReactionId) {
      return Promise.resolve({
        ok: true,
        action: 'already_set',
        prevReactionId: prevReactionId,
        nextReactionId: prevReactionId,
        targetReactionId: targetReactionId
      });
    }

    var apiBase = window.app && window.app.forum && typeof window.app.forum.attribute === 'function'
      ? (window.app.forum.attribute('apiUrl') || (window.location.origin + '/api'))
      : (window.location.origin + '/api');
    var endpoint = String(apiBase).replace(/\/+$/, '') + '/posts/' + encodeURIComponent(postId);
    var bodyPayload = {
      data: {
        type: 'posts',
        id: String(postId),
        attributes: {
          reaction: targetReactionId
        }
      }
    };

    var reqPromise;
    if (window.app && typeof window.app.request === 'function') {
      reqPromise = Promise.resolve(window.app.request({
        method: 'PATCH',
        url: endpoint,
        body: bodyPayload
      }));
    } else {
      var csrf = window.app && window.app.session && window.app.session.csrfToken
        ? String(window.app.session.csrfToken)
        : '';
      reqPromise = window.fetch(endpoint, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/vnd.api+json',
          'Accept': 'application/vnd.api+json',
          'X-CSRF-Token': csrf
        },
        body: JSON.stringify(bodyPayload)
      }).then(function (resp) {
        return resp.json().catch(function () { return {}; }).then(function (json) {
          if (!resp.ok) {
            var err = new Error('HTTP ' + resp.status);
            err.status = resp.status;
            err.response = json;
            throw err;
          }
          return json;
        });
      });
    }

    return reqPromise.then(function (respJson) {
      try {
        if (respJson && respJson.data && window.app && window.app.store && typeof window.app.store.pushPayload === 'function') {
          window.app.store.pushPayload(respJson);
        }
      } catch (_pushErr) {
        // Ignore store sync failure after successful server persistence
      }
      var nextId = extractNextReactionFromPayload(respJson, postId, prevReactionId, targetReactionId);
      safeRedraw();
      return computeReactResult(prevReactionId, nextId, targetReactionId);
    }).catch(function (err) {
      var status = err && err.status ? err.status : null;
      if (canRetry && (status === 419 || status === 401 || status === 403)) {
        return refreshPageBridgeCsrfToken().then(function () {
          return executeDirectApiReact(postId, targetReactionId, trigger, existingPost, false);
        });
      }
      safeRedraw();
      return {
        ok: false,
        code: 'REQUEST_FAILED',
        status: status,
        error: formatFlarumError(err)
      };
    });
  }

  function executeReactSave(post, postId, targetReactionId, trigger, allowRetry) {
    var canRetry = allowRetry !== false;
    var reactionModel = resolveReactionModel(targetReactionId);
    if (reactionModel && typeof reactionModel.enabled === 'function' && !reactionModel.enabled()) {
      return Promise.resolve({
        ok: false,
        code: 'INVALID_REACTION',
        error: 'Выбранная реакция недоступна на форуме.'
      });
    }

    var prevRaw = typeof post.userReaction === 'function' ? post.userReaction() : null;
    var prevReactionId = extractReactionId(prevRaw);

    if ((trigger === 'dblclick' || trigger === 'hotkey') && prevReactionId === targetReactionId) {
      return Promise.resolve({
        ok: true,
        action: 'already_set',
        prevReactionId: prevReactionId,
        nextReactionId: prevReactionId,
        targetReactionId: targetReactionId
      });
    }

    function buildReactSuccess(targetPost) {
      var p = targetPost || getPostModel(postId) || post;
      var nextRaw = p && typeof p.userReaction === 'function' ? p.userReaction() : null;
      var nextReactionId = extractReactionId(nextRaw);
      safeRedraw();
      return computeReactResult(prevReactionId, nextReactionId, targetReactionId);
    }

    function didReactionPersist(candidatePost) {
      var p = candidatePost || getPostModel(postId) || post;
      var curId = extractReactionId(p && typeof p.userReaction === 'function' ? p.userReaction() : null);
      if (prevReactionId === targetReactionId) {
        return curId !== targetReactionId;
      }
      return curId === targetReactionId;
    }

    return Promise.resolve().then(function () {
      return post.save({ reaction: targetReactionId });
    }).then(function (updatedPost) {
      return buildReactSuccess(updatedPost);
    }).catch(function (err) {
      var status = err && err.status ? err.status : null;
      if (canRetry && (status === 419 || status === 401 || status === 403)) {
        return refreshPageBridgeCsrfToken().then(function () {
          return executeReactSave(post, postId, targetReactionId, trigger, false);
        });
      }
      if (status === 419 || status === 401 || status === 403 || status === 429) {
        safeRedraw();
        return {
          ok: false,
          code: 'REQUEST_FAILED',
          status: status,
          error: formatFlarumError(err)
        };
      }

      if (didReactionPersist(post)) {
        return buildReactSuccess(post);
      }

      var storeFind = window.app && window.app.store && typeof window.app.store.find === 'function'
        ? Promise.resolve(window.app.store.find('posts', postId)).catch(function () { return null; })
        : Promise.resolve(null);

      return storeFind.then(function (freshPost) {
        if (didReactionPersist(freshPost)) {
          return buildReactSuccess(freshPost);
        }
        if (!err || !err.status) {
          return executeDirectApiReact(postId, targetReactionId, trigger, freshPost || post);
        }
        safeRedraw();
        return {
          ok: false,
          code: 'REQUEST_FAILED',
          status: err && err.status ? err.status : null,
          error: formatFlarumError(err)
        };
      });
    });
  }

  function findComposerTextarea() {
    return document.querySelector(
      '.Composer textarea.FormControl, .Composer .TextEditor-editor, .Composer textarea, .TextEditor textarea'
    );
  }

  function applyTextToComposer(text) {
    if (window.app && window.app.composer && typeof window.app.composer.setFields === 'function') {
      window.app.composer.setFields({ content: text });
    }

    var editor = window.app && window.app.composer && window.app.composer.editor;
    if (editor && typeof editor.insertAtCursor === 'function') {
      var currentVal = typeof editor.value === 'function' ? editor.value() : '';
      if (!currentVal || currentVal.indexOf(text) === -1) {
        editor.insertAtCursor((currentVal && !/\s$/.test(currentVal) ? '\n' : '') + text);
        return true;
      }
      return true;
    }

    var textarea = findComposerTextarea();
    if (!textarea) {
      return false;
    }

    var cur = textarea.value || '';
    var next = cur && cur.trim() !== ''
      ? (cur.indexOf(text) !== -1 ? cur : cur.replace(/\s*$/, '') + '\n' + text)
      : text;

    var proto = window.HTMLTextAreaElement && window.HTMLTextAreaElement.prototype;
    var setter = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
    if (setter && typeof setter.set === 'function') {
      setter.set.call(textarea, next);
    } else {
      textarea.value = next;
    }

    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.dispatchEvent(new Event('change', { bubbles: true }));
    textarea.focus();
    if (typeof textarea.setSelectionRange === 'function') {
      textarea.setSelectionRange(next.length, next.length);
    }
    return true;
  }

  function handleQuickReply(payload) {
    var postId = payload && payload.postId != null ? String(payload.postId) : '';
    var text = payload && typeof payload.text === 'string' && payload.text.trim() !== ''
      ? payload.text
      : '@ZIV при-и-и-и-вет!!!';

    if (!window.app || !window.app.session || !window.app.session.user) {
      return Promise.resolve({
        ok: false,
        error: 'Войдите на форум, чтобы написать ответ.'
      });
    }

    var targetPost = postId ? getPostModel(postId) : null;
    if (targetPost) {
      var sessId = typeof window.app.session.user.id === 'function' ? String(window.app.session.user.id()) : null;
      var pUser = typeof targetPost.user === 'function' ? targetPost.user() : null;
      var pAuthId = pUser && typeof pUser.id === 'function' ? String(pUser.id()) : null;
      var discModel = typeof targetPost.discussion === 'function' ? targetPost.discussion() : null;
      var allowDiscReply = discModel && typeof discModel.canReply === 'function' ? Boolean(discModel.canReply()) : true;
      var allowPostReply = typeof targetPost.canReply === 'function' ? Boolean(targetPost.canReply()) : true;
      if ((sessId && pAuthId && sessId === pAuthId) || !allowDiscReply || !allowPostReply) {
        return Promise.resolve({
          ok: false,
          error: 'На это сообщение нельзя отправить быстрый ответ.'
        });
      }
    }

    if (window.app.composer && typeof window.app.composer.openReply === 'function') {
      window.app.composer.openReply(postId, text);
      return Promise.resolve({ ok: true });
    }

    var safePostId = /^\d+$/.test(postId)
      ? (typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(postId) : postId)
      : '';
    var itemEl = safePostId
      ? document.querySelector('.PostStream-item[data-id="' + safePostId + '"][data-type="comment"], .PostsUserPage-list > li[data-fp-post-id="' + safePostId + '"]')
      : null;
    var nativeReplyBtn = itemEl ? itemEl.querySelector('.item-reply button') : null;
    if (nativeReplyBtn) {
      nativeReplyBtn.click();
    } else {
      var placeholder = document.querySelector('.ReplyPlaceholder');
      if (placeholder) {
        placeholder.click();
      }
    }

    return new Promise(function (resolve) {
      var attempts = 0;
      function tryFill() {
        attempts += 1;
        if (applyTextToComposer(text)) {
          resolve({ ok: true });
          return;
        }
        if (attempts >= 12) {
          resolve({
            ok: false,
            error: 'Не удалось открыть окно ответа форума.'
          });
          return;
        }
        setTimeout(tryFill, 50);
      }
      setTimeout(tryFill, 30);
    });
  }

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

      var rec = {
        id: strId,
        hasBioField: hasBioField,
        bio: typeof rawBio === 'string' ? rawBio : '',
        bioHtml: typeof rawBioHtml === 'string' ? rawBioHtml : ''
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
