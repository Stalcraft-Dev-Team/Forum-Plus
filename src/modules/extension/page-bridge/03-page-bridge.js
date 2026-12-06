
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
