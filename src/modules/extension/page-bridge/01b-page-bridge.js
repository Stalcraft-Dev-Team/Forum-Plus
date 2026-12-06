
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
