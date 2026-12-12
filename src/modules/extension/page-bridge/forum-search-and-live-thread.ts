// @ts-nocheck
// Поиск и обновление темы через штатное API и поток сообщений Flarum.

function forumRead(app, endpoint, params) {
  var api = new URL(app.forum.attribute('apiUrl') || '/api', location.origin);
  if (api.origin !== location.origin) throw new Error('API форума недоступно.');
  return app.request({
    method: 'GET', url: api.href.replace(/\/$/, '') + '/' + endpoint,
    params: params, background: true
  });
}

function forumSearchText(html) {
  var template = document.createElement('template');
  template.innerHTML = String(html || '');
  template.content.querySelectorAll('script, style').forEach(function (node) { node.remove(); });
  template.content.querySelectorAll('p, br, li, blockquote, div').forEach(function (node) { node.after(' '); });
  return (template.content.textContent || '').replace(/\s+/g, ' ').trim();
}

function forumSearchSnippet(text, query) {
  var index = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  var start = Math.max(0, index - 60);
  var snippet = text.slice(start, start + 230);
  return (start ? '…' : '') + snippet + (start + snippet.length < text.length ? '…' : '');
}

async function handleForumSearch(payload) {
  var app = window.app;
  if (!app || !app.forum || typeof app.request !== 'function') return { ok: false };
  var input = payload || {};
  var query = typeof input.query === 'string' ? input.query.trim().slice(0, 160) : '';
  var author = typeof input.author === 'string' ? input.author.trim().slice(0, 80).replace(/^@/, '') : '';
  var from = Number(input.from) || 0;
  var until = Number(input.until) || 0;
  var offset = Number.isSafeInteger(input.offset) && input.offset >= 0 ? input.offset : 0;
  if (((from || until) && !author) || (!query && !author) || /[,\s]/.test(author) ||
      (from && until && from >= until)) {
    return { ok: false, error: 'Уточните запрос, ник автора или даты.' };
  }
  var limit = 30;
  var words = query.toLowerCase().split(/\s+/).filter(Boolean);
  var rows = [];
  var more = false;
  for (var page = 0; page < (author ? 4 : 1); page++) {
    var response = await forumRead(app, author ? 'posts' : 'discussions', author ? {
      filter: { author: author, type: 'comment' }, sort: '-createdAt',
      page: { offset: offset, limit: limit }, include: 'discussion,user'
    } : {
      filter: { q: query }, page: { offset: offset, limit: limit }, include: 'mostRelevantPost'
    });
    if (!Array.isArray(response && response.data)) return { ok: false };
    var included = new Map((response.included || []).map(function (item) { return [item.type + ':' + item.id, item]; }));
    var olderThanPeriod = false;
    for (var item of response.data) {
      var relationships = item.relationships || {};
      var postLink = relationships.mostRelevantPost && relationships.mostRelevantPost.data;
      var discussionLink = relationships.discussion && relationships.discussion.data;
      var discussion = author && discussionLink ? included.get('discussions:' + discussionLink.id) : item;
      var post = author ? item : (postLink && included.get('posts:' + postLink.id));
      var attributes = post && post.attributes || {};
      var date = Date.parse(attributes.createdAt);
      if (author && from && date < from) {
        olderThanPeriod = true;
        break;
      }
      if (author && (from || until) && (!Number.isFinite(date) || (until && date >= until))) continue;
      if (!discussion || discussion.type !== 'discussions' || !/^\d+$/.test(discussion.id)) continue;
      var userLink = relationships.user && relationships.user.data;
      var user = userLink && included.get('users:' + userLink.id);
      if (author && user && String(user.attributes && user.attributes.username || '').toLowerCase() !== author.toLowerCase()) continue;
      var body = forumSearchText(attributes.contentHtml);
      var searchable = body.toLowerCase();
      if (author && !words.every(function (word) {
        return searchable.includes(word);
      })) continue;
      var number = Number(attributes.number);
      rows.push({
        path: '/d/' + discussion.id + (Number.isSafeInteger(number) && number > 0 ? '/' + number : ''),
        title: String(discussion.attributes && discussion.attributes.title || '').slice(0, 240),
        snippet: forumSearchSnippet(body, query),
        date: Number.isFinite(date) ? date : null
      });
    }
    offset += response.data.length;
    more = !olderThanPeriod && Boolean(response.links && response.links.next) && response.data.length > 0;
    if (!more || rows.length >= 20) break;
  }
  return { ok: true, rows: rows, next: more ? offset : null };
}

async function handleRefreshDiscussion(payload) {
  var app = window.app;
  var id = String(payload && payload.id || '');
  if (!/^\d+$/.test(id) || document.hidden || !app || typeof app.current?.get !== 'function' ||
      !app.store || typeof app.store.pushPayload !== 'function') return { ok: true };
  var stream = app.current.get('stream');
  var discussion = stream && stream.discussion;
  if (!discussion || String(discussion.id()) !== id || typeof stream.loadRange !== 'function' ||
      typeof stream.count !== 'function' || typeof stream.viewingEnd !== 'function' || stream.pagesLoading) return { ok: true };
  var currentStream = function () {
    return !document.hidden && /^\/d\/(\d+)(?:[-/]|$)/.exec(location.pathname)?.[1] === id &&
      app.current.get('stream') === stream;
  };
  if (!currentStream()) return { ok: true };

  var summary = await forumRead(app, 'discussions/' + id, { include: '', fields: { discussions: 'lastPostNumber' } });
  var newest = Number(summary && summary.data && summary.data.attributes && summary.data.attributes.lastPostNumber);
  if (!currentStream() || !Number.isSafeInteger(newest) || newest <= Number(discussion.lastPostNumber())) return { ok: true };

  var updated = await forumRead(app, 'discussions/' + id, {
    include: 'posts,posts.discussion,posts.user,posts.user.groups',
    page: { near: newest, limit: 20 }
  });
  var updatedNumber = Number(updated?.data?.attributes?.lastPostNumber);
  if (!currentStream() || !Array.isArray(updated?.data?.relationships?.posts?.data) ||
      !Number.isSafeInteger(updatedNumber) || updatedNumber <= Number(discussion.lastPostNumber())) return { ok: true };
  var oldEnd = stream.visibleEnd;
  var atEnd = stream.viewingEnd() && !stream.pagesLoading;
  app.store.pushPayload(updated);
  if (atEnd && oldEnd < stream.count()) {
    var end = Math.min(stream.count(), oldEnd + 20);
    await stream.loadRange(oldEnd, end);
    if (currentStream() && stream.visibleEnd === oldEnd) stream.visibleEnd = end;
  }
  if (currentStream() && window.m && typeof window.m.redraw === 'function') window.m.redraw();
  return { ok: true };
}
