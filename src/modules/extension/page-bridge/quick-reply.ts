// @ts-nocheck
// Быстрый ответ через композитор Flarum (`handleQuickReply`).
// Часть общей области видимости моста страницы: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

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
    : '@"ZIV"#4 при-и-и-и-вет!!!';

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
