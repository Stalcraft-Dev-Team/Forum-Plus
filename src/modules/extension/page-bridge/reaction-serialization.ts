// @ts-nocheck
// Список реакций и уведомлений о реакциях для страницы (`serializeReactions`).
// Часть общей области видимости моста страницы: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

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
