// @ts-nocheck
// Поиск моделей постов Flarum и контекст постов (`handleGetContext`, `getPostModel`).
// Часть общей области видимости моста страницы: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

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
