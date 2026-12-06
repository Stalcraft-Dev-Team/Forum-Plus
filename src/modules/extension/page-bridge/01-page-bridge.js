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

