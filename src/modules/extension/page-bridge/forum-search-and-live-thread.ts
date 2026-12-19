// @ts-nocheck
// Поиск и обновление темы через штатное API и поток сообщений Flarum.

function forumRead(app, endpoint, params, options) {
  var api = new URL(app.forum.attribute('apiUrl') || '/api', location.origin);
  if (api.origin !== location.origin) throw new Error('API форума недоступно.');
  return app.request(Object.assign({
    method: 'GET', url: api.href.replace(/\/$/, '') + '/' + endpoint,
    params: params, background: true
  }, options));
}

var forumPageReadPending = false;
var forumPageReadStarted = 0;
var forumPageReadGeneration = 0;
var forumPageLastRequest = 0;
var forumPageRetryAt = 0;
var forumPageTimeoutMs = 15000;

async function readPacedForumPage(app, endpoint, params) {
  if (forumPageRetryAt > Date.now()) return { ok: false, retryAt: forumPageRetryAt };
  if (forumPageReadPending) {
    // Зависший запрос не должен блокировать поиск навсегда: после таймаута разрешаем новую попытку.
    if (Date.now() - forumPageReadStarted < forumPageTimeoutMs) return { ok: false, busy: true };
    forumPageReadPending = false;
  }
  var generation = ++forumPageReadGeneration;
  forumPageReadPending = true;
  forumPageReadStarted = Date.now();
  var xhr;
  try {
    var delay = forumPageLastRequest + 650 - Date.now();
    if (delay > 0) await new Promise(function (resolve) { window.setTimeout(resolve, delay); });
    forumPageLastRequest = Date.now();
    forumPageReadStarted = Date.now();
    return { ok: true, data: await forumRead(app, endpoint, params, {
      errorHandler: function () {},
      config: function (request) {
        xhr = request;
        if (request) request.timeout = forumPageTimeoutMs;
        return request;
      }
    }) };
  } catch (error) {
    var status = Number(xhr?.status) || Number(error?.status) || Number(error?.code) || 0;
    if (status === 429) {
      var now = Date.now();
      var header = xhr?.getResponseHeader?.('Retry-After');
      var seconds = /^\d+$/.test(header || '') ? Number(header) : NaN;
      var retryAt = Number.isFinite(seconds) ? now + seconds * 1000 : Date.parse(header || '');
      forumPageRetryAt = Math.max(now + 1000, retryAt || now + 30000);
      return { ok: false, retryAt: forumPageRetryAt };
    }
    return { ok: false, status: status, temporary: status === 0 || status === 408 || status >= 500 };
  } finally {
    if (generation === forumPageReadGeneration) forumPageReadPending = false;
  }
}

function forumSearchText(html) {
  var template = document.createElement('template');
  template.innerHTML = String(html || '');
  template.content.querySelectorAll('script, style').forEach(function (node) { node.remove(); });
  template.content.querySelectorAll('p, br, li, blockquote, div').forEach(function (node) { node.after(' '); });
  return (template.content.textContent || '').replace(/\s+/g, ' ').trim();
}

function forumSearchSnippet(text, query) {
  var searchable = text.toLowerCase();
  var terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  var first = terms.map(function (term) { return searchable.indexOf(term); }).filter(function (index) { return index >= 0; });
  var index = first.length ? Math.min(...first) : -1;
  var start = Math.max(0, index - 60);
  var snippet = text.slice(start, start + 230);
  return (start ? '…' : '') + snippet + (start + snippet.length < text.length ? '…' : '');
}

var forumSearchPages = new Map();

async function readForumSearchPage(app, endpoint, params) {
  var account = app.session?.user?.id?.() || '';
  var key = JSON.stringify([account, endpoint, params]);
  var cached = forumSearchPages.get(key);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) {
    forumSearchPages.delete(key);
    forumSearchPages.set(key, cached);
    return cached.result;
  }
  var result = await readPacedForumPage(app, endpoint, params);
  if (result.ok) {
    if (forumSearchPages.size >= 48) forumSearchPages.delete(forumSearchPages.keys().next().value);
    forumSearchPages.set(key, { at: Date.now(), result: result });
  }
  return result;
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
  if (author && until && input.probe === true) {
    var probe = await readForumSearchPage(app, 'posts', {
      filter: { author: author, type: 'comment' }, sort: '-createdAt',
      page: { offset: offset, limit: 1 }, include: 'user', fields: { posts: 'createdAt' }
    });
    if (!probe.ok) return probe;
    if (!Array.isArray(probe.data?.data)) return { ok: false };
    var entry = probe.data.data[0];
    var date = Date.parse(entry?.attributes?.createdAt);
    return { ok: true, empty: !entry, date: Number.isFinite(date) ? date : null };
  }
  var limit = author ? 50 : 30;
  var words = query.toLowerCase().split(/\s+/).filter(Boolean);
  var rows = [];
  var result = await readForumSearchPage(app, author ? 'posts' : 'discussions', author ? {
    filter: { author: author, type: 'comment' }, sort: '-createdAt',
    page: { offset: offset, limit: limit }, include: 'discussion,user'
  } : {
    filter: { q: query }, page: { offset: offset, limit: limit }, include: 'mostRelevantPost'
  });
  if (!result.ok) return result;
  var response = result.data;
  if (!Array.isArray(response?.data)) return { ok: false };
  var included = new Map((response.included || []).map(function (item) { return [item.type + ':' + item.id, item]; }));
  var olderThanPeriod = false;
  var newerThanPeriod = Boolean(until && response.data.length);
  var scanned = 0;
  var throughDate = null;
  for (var item of response.data) {
    var postLink = item.relationships?.mostRelevantPost?.data;
    var discussionLink = item.relationships?.discussion?.data;
    var discussion = author && discussionLink ? included.get('discussions:' + discussionLink.id) : item;
    var post = author ? item : (postLink && included.get('posts:' + postLink.id));
    var attributes = post?.attributes || {};
    var date = Date.parse(attributes.createdAt);
    if (!Number.isFinite(date) || date < until) newerThanPeriod = false;
    if (author && from && date < from) {
      olderThanPeriod = true;
      break;
    }
    if (author && (from || until) && (!Number.isFinite(date) || (until && date >= until))) continue;
    scanned++;
    if (Number.isFinite(date)) throughDate = throughDate === null ? date : Math.min(throughDate, date);
    if (!discussion || discussion.type !== 'discussions' || !/^\d+$/.test(discussion.id)) continue;
    var userLink = post?.relationships?.user?.data;
    var user = userLink && included.get('users:' + userLink.id);
    var username = String(user?.attributes?.username || author);
    if (author && user && username.toLowerCase() !== author.toLowerCase()) continue;
    var body = forumSearchText(attributes.contentHtml);
    var searchable = body.toLowerCase();
    if (author && !words.every(function (word) { return searchable.includes(word); })) continue;
    var number = Number(attributes.number);
    var hasNumber = Number.isSafeInteger(number) && number > 0;
    rows.push({
      path: '/d/' + discussion.id + (hasNumber ? '/' + number : ''),
      title: String(discussion.attributes?.title || '').slice(0, 240),
      snippet: forumSearchSnippet(body, query),
      date: Number.isFinite(date) ? date : null,
      author: username.slice(0, 80),
      avatar: typeof user?.attributes?.avatarUrl === 'string' ? user.attributes.avatarUrl : '',
      number: hasNumber ? number : null
    });
  }
  var more = !olderThanPeriod && Boolean(response.links?.next) && response.data.length > 0;
  return { ok: true, rows: rows, scanned: scanned, throughDate: throughDate, newer: newerThanPeriod, next: more ? offset + response.data.length : null };
}

async function handleThreadPostPage(payload) {
  var app = window.app;
  var id = String(payload?.id || '');
  var offset = payload?.offset;
  var activeId = /^\/d\/(\d+)(?:[-/]|$)/.exec(location.pathname)?.[1];
  if (!activeId || activeId !== id || !Number.isSafeInteger(offset) || offset < 0 ||
      !app?.forum || typeof app.request !== 'function') return { ok: false };

  var result = await readPacedForumPage(app, 'posts', {
    filter: { discussion: id, type: 'comment' }, sort: 'number',
    page: { offset: offset, limit: 50 }, include: 'user'
  });
  if (!result.ok) return result;
  var response = result.data;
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
    total: Number(app.current?.get?.('stream')?.discussion?.commentCount?.()) || 0,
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

function handleFeedDiscussionDates(payload) {
  var store = window.app?.store;
  if (typeof store?.getById !== 'function' || !Array.isArray(payload?.ids)) return { ok: false };
  var rows = {};
  payload.ids.slice(0, 60).forEach(function (id) {
    if (typeof id !== 'string' || !/^\d+$/.test(id)) return;
    try {
      var discussion = store.getById('discussions', id);
      var value = discussion?.data?.attributes?.createdAt || discussion?.createdAt?.();
      if (!value) return;
      var date = new Date(value);
      if (Number.isFinite(date.getTime())) rows[id] = date.toISOString();
    } catch (_error) {
      // One incomplete model should not hide the rest of the batch.
    }
  });
  return { ok: true, rows: rows };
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
