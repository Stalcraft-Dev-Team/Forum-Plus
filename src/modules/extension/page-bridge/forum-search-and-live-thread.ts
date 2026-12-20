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

// Для подсказок хватает уже известных форуму имён и штатного поиска пользователей.
// Не занимаем очередь страниц сообщений, пока пользователь набирает ник.
var forumSearchUsersRetryAt = 0;
var forumSearchUsersDenied = '';

async function handleForumSearchUsers(payload) {
  var app = window.app;
  var prefix = typeof payload?.prefix === 'string' ? payload.prefix.trim().replace(/^@/, '').trim() : '';
  if (!app || prefix.length < 2 || prefix.length > 80 || /[@,\s]/.test(prefix)) return { ok: false };
  var account = app.session?.user?.id?.() || '';
  var key = prefix.toLowerCase();
  var matches = new Map();
  function add(attributes) {
    var name = attributes?.username;
    if (typeof name !== 'string' || name.length > 80 || /[@,\s]/.test(name)) return;
    var lower = name.toLowerCase();
    if (!lower.includes(key) || matches.has(lower)) return;
    matches.set(lower, {
      author: name, avatar: typeof attributes.avatarUrl === 'string' ? attributes.avatarUrl : '',
      rank: lower === key ? 0 : (lower.startsWith(key) ? 1 : 2)
    });
  }
  var local = true;
  if (account && forumSearchUsersDenied !== account && app.forum && typeof app.request === 'function' &&
      Date.now() >= Math.max(forumPageRetryAt, forumSearchUsersRetryAt)) {
    var xhr;
    try {
      var response = await forumRead(app, 'users', {
        filter: { q: prefix }, page: { limit: 6 }, fields: { users: 'username,avatarUrl' }
      }, {
        errorHandler: function () {},
        config: function (request) {
          xhr = request;
          if (request) request.timeout = 5000;
          return request;
        }
      });
      if (app.session?.user?.id?.() !== account) return { ok: false };
      if (Array.isArray(response?.data)) {
        response.data.forEach(function (user) { if (user.type === 'users') add(user.attributes); });
        local = false;
      }
    } catch (error) {
      var status = Number(xhr?.status || error?.status || error?.code);
      if (status === 401 || status === 403) forumSearchUsersDenied = account;
      var retry = xhr?.getResponseHeader?.('Retry-After');
      var now = Date.now();
      var retryAt = /^\d+$/.test(retry || '') ? now + Number(retry) * 1000 : Date.parse(retry || '');
      forumSearchUsersRetryAt = Math.max(now + 1000, retryAt || now + (status === 429 ? 30000 : 5000));
    }
  }
  if (typeof app.store?.all === 'function') {
    for (var user of app.store.all('users') || []) add(user?.data?.attributes);
  }
  var rows = Array.from(matches.values()).sort(function (a, b) { return a.rank - b.rank; }).slice(0, 6);
  return { ok: true, rows: rows, local: local };
}

function forumSearchHasImage(fragment) {
  for (var img of fragment.querySelectorAll('img')) {
    if (/(?:^|\s)(?:emoji|twemoji|avatar|reaction)/i.test(img.className) ||
        img.closest('.PostMention, .UserMention, .GroupMention, .Reactions')) continue;
    var src = img.getAttribute('data-src') || img.getAttribute('data-original') ||
      img.getAttribute('data-lazy-src') || img.getAttribute('data-full-src') || img.getAttribute('data-url') ||
      img.getAttribute('data-srcset') || img.getAttribute('srcset') || img.getAttribute('src') || '';
    if (src.trim() && !/twemoji|\/reactions\/|\/emojis?\/|^data:image\/gif;base64,R0lGODlhAQAB/i.test(src)) return true;
  }
  return false;
}

function forumSearchHasLink(fragment) {
  for (var link of fragment.querySelectorAll('a[href]')) {
    // Упоминание и ссылка для раскрытия картинки не являются отдельной ссылкой в тексте.
    if (link.closest('.PostMention, .UserMention, .GroupMention') || !link.textContent.trim()) continue;
    if (/^(?:https?:\/\/|\/)\S+/i.test((link.getAttribute('href') || '').trim())) return true;
  }
  return false;
}

function readForumSearchPost(html, filters) {
  var template = document.createElement('template');
  template.innerHTML = String(html || '');
  template.content.querySelectorAll('script, style').forEach(function (node) { node.remove(); });
  template.content.querySelectorAll('p, br, li, blockquote, div').forEach(function (node) { node.after(' '); });
  var text = (template.content.textContent || '').replace(/\s+/g, ' ').trim();
  if (!filters) return text;
  var lower = text.toLowerCase();
  if (!filters.words.every(function (word) { return lower.includes(word); })) return null;
  var groups = [];
  if (filters.keywords.length) {
    var contains = function (part) { return lower.includes(part); };
    groups.push(filters.keywordMode === 'and' ? filters.keywords.every(contains) : filters.keywords.some(contains));
  }
  var content = [];
  if (filters.images) content.push(forumSearchHasImage(template.content));
  if (filters.links) content.push(forumSearchHasLink(template.content));
  if (content.length) groups.push(filters.contentMode === 'and' ? content.every(Boolean) : content.some(Boolean));
  var matched = !groups.length || (filters.filterMode === 'or' ? groups.some(Boolean) : groups.every(Boolean));
  return matched ? text : null;
}

function forumSearchSnippet(text, terms) {
  var searchable = text.toLowerCase();
  var first = terms.map(function (term) { return searchable.indexOf(term); }).filter(function (index) { return index >= 0; });
  var index = first.length ? Math.min(...first) : -1;
  var start = Math.max(0, index - 60);
  var snippet = text.slice(start, start + 230);
  return (start ? '…' : '') + snippet + (start + snippet.length < text.length ? '…' : '');
}

var forumSearchPages = new Map();

async function readForumSearchPage(app, endpoint, params) {
  var account = app.session?.user?.id?.() || '';
  var allAuthors = endpoint === 'posts' && !params.filter.author;
  var firstPage = allAuthors && params.page.offset === 0 && params.page.limit > 1;
  var key = JSON.stringify([account, endpoint, params]);
  var cached = forumSearchPages.get(key);
  if (cached && Date.now() - cached.at < (firstPage ? 15000 : 5 * 60 * 1000)) {
    forumSearchPages.delete(key);
    forumSearchPages.set(key, cached);
    return cached.result;
  }
  var result = await readPacedForumPage(app, endpoint, params);
  if (result.ok) {
    // Новые сообщения сдвигают смещения следующих страниц и проб по датам.
    if (firstPage) {
      for (var [pageKey, page] of forumSearchPages) {
        if (page.allAuthorsAccount === account) forumSearchPages.delete(pageKey);
      }
    }
    if (forumSearchPages.size >= 48) forumSearchPages.delete(forumSearchPages.keys().next().value);
    forumSearchPages.set(key, { at: Date.now(), result: result, allAuthorsAccount: allAuthors ? account : null });
  }
  return result;
}

async function handleForumSearch(payload) {
  var app = window.app;
  if (!app || !app.forum || typeof app.request !== 'function') return { ok: false };
  var input = payload || {};
  var query = typeof input.query === 'string' ? input.query.trim().slice(0, 160) : '';
  var author = typeof input.author === 'string' ? input.author.trim().replace(/^@/, '').trim() : '';
  var keywords = typeof input.keywords === 'string' ? input.keywords.slice(0, 320).toLowerCase().split(',')
    .map(function (part) { return part.trim().replace(/\s+/g, ' '); }).filter(Boolean) : [];
  var filters = {
    words: query.toLowerCase().split(/\s+/).filter(Boolean), keywords: Array.from(new Set(keywords)),
    images: input.images === true, links: input.links === true,
    keywordMode: input.keywordMode, contentMode: input.contentMode, filterMode: input.filterMode
  };
  var byPost = Boolean(author || keywords.length || filters.images || filters.links);
  var from = Number(input.from) || 0;
  var until = Number(input.until) || 0;
  var offset = Number.isSafeInteger(input.offset) && input.offset >= 0 ? input.offset : 0;
  if (((from || until) && !byPost) || (!query && !byPost) || author.length > 80 || /[@,\s]/.test(author) ||
      (from && until && from >= until)) {
    return { ok: false, error: 'Уточните запрос, ник автора или даты.' };
  }
  var postFilter = author ? { author: author, type: 'comment' } : { type: 'comment' };
  if (byPost && until && input.probe === true) {
    var probe = await readForumSearchPage(app, 'posts', {
      filter: postFilter, sort: '-createdAt',
      page: { offset: offset, limit: 1 }, include: 'user', fields: { posts: 'createdAt' }
    });
    if (!probe.ok) return probe;
    if (!Array.isArray(probe.data?.data)) return { ok: false };
    var entry = probe.data.data[0];
    var date = Date.parse(entry?.attributes?.createdAt);
    return { ok: true, empty: !entry, date: Number.isFinite(date) ? date : null };
  }
  var limit = byPost ? 50 : 30;
  var terms = filters.words.concat(filters.keywords);
  var rows = [];
  var result = await readForumSearchPage(app, byPost ? 'posts' : 'discussions', byPost ? {
    filter: postFilter, sort: '-createdAt',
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
    var discussion = byPost ? (discussionLink && included.get('discussions:' + discussionLink.id)) : item;
    var post = byPost ? item : (postLink && included.get('posts:' + postLink.id));
    var attributes = post?.attributes || {};
    var date = Date.parse(attributes.createdAt);
    if (!Number.isFinite(date) || date < until) newerThanPeriod = false;
    if (byPost && from && date < from) {
      olderThanPeriod = true;
      break;
    }
    if (byPost && (from || until) && (!Number.isFinite(date) || (until && date >= until))) continue;
    scanned++;
    if (Number.isFinite(date)) throughDate = throughDate === null ? date : Math.min(throughDate, date);
    if (!discussion || discussion.type !== 'discussions' || !/^\d+$/.test(discussion.id)) continue;
    var userLink = post?.relationships?.user?.data;
    var user = userLink && included.get('users:' + userLink.id);
    var username = String(user?.attributes?.username || author);
    if (author && user && username.toLowerCase() !== author.toLowerCase()) continue;
    var number = Number(attributes.number);
    var hasNumber = Number.isSafeInteger(number) && number > 0;
    if (byPost && (!hasNumber || post.type !== 'posts' || attributes.isHidden ||
        (attributes.contentType && attributes.contentType !== 'comment'))) continue;
    var body = readForumSearchPost(attributes.contentHtml, byPost ? filters : null);
    if (body === null) continue;
    rows.push({
      path: '/d/' + discussion.id + (hasNumber ? '/' + number : ''),
      title: String(discussion.attributes?.title || '').slice(0, 240),
      snippet: forumSearchSnippet(body, terms),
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
