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
  for (var page = 0; page < (author && !from && !until ? 4 : 1); page++) {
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

async function handleThreadPostPage(payload) {
  var app = window.app;
  var id = String(payload?.id || '');
  var offset = payload?.offset;
  var activeId = /^\/d\/(\d+)(?:[-/]|$)/.exec(location.pathname)?.[1];
  if (!activeId || activeId !== id || !Number.isSafeInteger(offset) || offset < 0 ||
      !app?.forum || typeof app.request !== 'function') return { ok: false };

  var response = await forumRead(app, 'posts', {
    filter: { discussion: id, type: 'comment' }, sort: 'number',
    page: { offset: offset, limit: 50 }, include: 'user'
  });
  if (!Array.isArray(response?.data)) return { ok: false };
  var authors = new Map((response.included || []).filter(function (resource) {
    return resource.type === 'users';
  }).map(function (resource) { return [resource.id, resource.attributes?.username || '']; }));
  var rows = response.data.filter(function (post) {
    return post.type === 'posts' && !post.attributes?.isHidden && /^\d+$/.test(post.id) &&
      Number.isSafeInteger(post.attributes?.number) && post.attributes.number > 0;
  }).map(function (post) {
    return {
      id: post.id, number: post.attributes.number,
      author: authors.get(post.relationships?.user?.data?.id) || '',
      html: post.attributes.contentHtml || ''
    };
  });
  return {
    ok: true, rows: rows, scanned: offset + response.data.length,
    lastNumber: Number(response.data.at(-1)?.attributes?.number) || 0,
    next: response.data.length && response.links?.next ? offset + response.data.length : null
  };
}

async function handleThreadPostJump(payload) {
  var id = /^\/d\/(\d+)(?:[-/]|$)/.exec(location.pathname)?.[1];
  var number = payload?.number;
  var stream = window.app?.current?.get?.('stream');
  if (!id || id !== payload?.id || id !== String(stream?.discussion?.id?.()) ||
      !Number.isSafeInteger(number) || number < 1 || typeof stream.goToNumber !== 'function') return { ok: false };
  await stream.goToNumber(number);
  return { ok: true };
}

function handlePinnedDiscussionDetails(payload) {
  var store = window.app?.store;
  var ids = Array.isArray(payload?.ids) ? payload.ids.slice(0, 60) : [];
  var rows = {};
  if (typeof store?.getById !== 'function') return { ok: false };
  ids.forEach(function (id) {
    if (typeof id !== 'string' || !/^\d+$/.test(id)) return;
    var discussion = store.getById('discussions', id);
    if (!discussion) return;
    var attributes = discussion.data?.attributes || {};
    var firstPost = discussion.firstPost?.();
    var postHtml = firstPost?.contentHtml?.();
    var cover = attributes.coverUrl || attributes.thumbnailUrl || '';
    var description = attributes.description || '';
    if (typeof postHtml === 'string' && (!cover || !description)) {
      var template = document.createElement('template');
      template.innerHTML = postHtml;
      description = description || template.content.textContent;
      cover = cover || template.content.querySelector('img[src]')?.getAttribute('src') || '';
    }
    rows[id] = { cover: String(cover).slice(0, 2048), description: String(description).replace(/\s+/g, ' ').trim().slice(0, 180) };
  });
  return { ok: true, rows: rows };
}

function getLiveReplyTargets(updated, previousNumber) {
  var targets = new Set();
  var loaded = new Set(Array.from(document.querySelectorAll('.PostStream-item[data-id]'), function (item) {
    return item.getAttribute('data-id');
  }));
  (updated.included || []).forEach(function (resource) {
    if (resource.type !== 'posts' || !(Number(resource.attributes?.number) > previousNumber)) return;
    var mentions = resource.relationships?.mentionsPosts?.data;
    if (Array.isArray(mentions)) {
      mentions.forEach(function (post) { if (loaded.has(String(post.id))) targets.add(String(post.id)); });
      return;
    }
    var html = resource.attributes?.contentHtml;
    if (typeof html !== 'string' || html.indexOf('PostMention') === -1) return;
    var template = document.createElement('template');
    template.innerHTML = html;
    template.content.querySelectorAll('.PostMention[data-id]').forEach(function (link) {
      var id = link.dataset.id;
      if (loaded.has(id)) targets.add(id);
    });
  });
  return Array.from(targets).slice(0, 30);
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
    include: 'posts,posts.discussion,posts.user,posts.user.groups,posts.mentionedBy,posts.mentionedBy.user,posts.mentionedBy.discussion',
    page: { near: newest, limit: 20 }
  });
  var updatedNumber = Number(updated?.data?.attributes?.lastPostNumber);
  if (!currentStream() || !Array.isArray(updated?.data?.relationships?.posts?.data) ||
      !Number.isSafeInteger(updatedNumber) || updatedNumber <= Number(discussion.lastPostNumber())) return { ok: true };
  var oldEnd = stream.visibleEnd;
  var atEnd = stream.viewingEnd() && !stream.pagesLoading;
  var previousNumber = Number(discussion.lastPostNumber());
  var targets = updated.included?.length ? getLiveReplyTargets(updated, previousNumber) : [];
  app.store.pushPayload(updated);
  if (atEnd && oldEnd < stream.count()) {
    var end = Math.min(stream.count(), oldEnd + 20);
    await stream.loadRange(oldEnd, end);
    if (currentStream() && stream.visibleEnd === oldEnd) stream.visibleEnd = end;
  }
  if (currentStream() && targets.length) {
    try {
      var replies = await forumRead(app, 'posts', {
        filter: { id: targets.join(',') },
        include: 'mentionedBy,mentionedBy.user,mentionedBy.discussion',
        page: { limit: targets.length }
      });
      if (currentStream() && Array.isArray(replies?.data)) app.store.pushPayload(replies);
    } catch (_error) {
      // The new posts were already loaded; a failed refresh of the original posts must not undo that.
    }
  }
  if (currentStream() && window.m && typeof window.m.redraw === 'function') window.m.redraw();
  return { ok: true };
}
