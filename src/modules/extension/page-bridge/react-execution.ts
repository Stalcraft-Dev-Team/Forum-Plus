// @ts-nocheck
// Поставить и снять реакцию: ошибки Flarum, CSRF, запрос через `post.save` или API (`handleReact`).
// Часть общей области видимости моста страницы: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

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
      uncertain: !status || status >= 500,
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
      ? Promise.resolve().then(function () { return window.app.store.find('posts', postId); }).catch(function () { return null; })
      : Promise.resolve(null);

    return storeFind.then(function (freshPost) {
      if (didReactionPersist(freshPost)) {
        return buildReactSuccess(freshPost);
      }
      // Потеря ответа не означает отказ. Повторный PATCH переключил бы реакцию ещё раз.
      safeRedraw();
      return {
        ok: false,
        code: 'REQUEST_FAILED',
        status: status,
        uncertain: !status || status >= 500,
        error: formatFlarumError(err)
      };
    });
  });
}
