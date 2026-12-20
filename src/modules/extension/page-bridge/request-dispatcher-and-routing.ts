// @ts-nocheck
// Приём запросов от расширения и сообщения о смене маршрута SPA.
// Часть общей области видимости моста страницы: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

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
    : msg.action === 'forum-search' ? handleForumSearch
    : msg.action === 'forum-search-users' ? handleForumSearchUsers
    : msg.action === 'thread-post-page' ? handleThreadPostPage
    : msg.action === 'thread-post-jump' ? handleThreadPostJump
    : msg.action === 'feed-discussion-dates' ? handleFeedDiscussionDates
    : msg.action === 'pinned-discussion-details' ? handlePinnedDiscussionDetails
    : msg.action === 'refresh-discussion' ? handleRefreshDiscussion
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
