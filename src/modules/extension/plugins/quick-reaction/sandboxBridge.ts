const REQ_EVENT = 'fpp-qr:request';
const RES_EVENT = 'fpp-qr:response';
const ROUTE_EVENT = 'fpp-qr:route-change';

interface PendingReq {
  resolve: (val: any) => void;
  reject: (err: Error) => void;
  timer: number;
}

const pendingRequests = new Map<string, PendingReq>();
let requestSeq = 0;
let responseListenerBound = false;

function ensureResponseListener(): void {
  if (responseListenerBound) return;
  responseListenerBound = true;
  document.addEventListener(RES_EVENT, (event) => {
    let parsed: any;
    try {
      parsed = JSON.parse((event as CustomEvent<string>).detail);
    } catch {
      return;
    }
    if (!parsed?.requestId) return;
    const pending = pendingRequests.get(parsed.requestId);
    if (!pending) return;
    pendingRequests.delete(parsed.requestId);
    window.clearTimeout(pending.timer);
    pending.resolve(parsed.result);
  });
}

// In the local React sandbox, window.app lives in the same JS world as plugins,
// whereas on forum.exbo.net the MAIN-world page-bridge.js handles requests.
export function ensureInPageBridgeIfAppPresent(): void {
  const win = window as any;
  const runtimeId = win.chrome?.runtime?.id;
  // Never attach inside a real MV3 extension ISOLATED world (on forum.exbo.net <div id="app"> makes win.app truthy via HTML named access).
  if (runtimeId && runtimeId !== 'forum-plus-theme-sandbox') return;
  if (!win.app || typeof win.app !== 'object' || 'nodeType' in win.app) return;
  if (typeof win.app.store?.getById !== 'function' || typeof win.app.forum?.reactions !== 'function') return;
  if (win.__fppQrBridgeInstalled) return;
  win.__fppQrBridgeInstalled = true;

  const readId = (raw: any): string | null => {
    if (raw == null || raw === false || raw === '') return null;
    if (typeof raw === 'object') {
      if (typeof raw.reaction === 'function') {
        const nested = readId(raw.reaction());
        if (nested != null) return nested;
      }
      if (typeof raw.reactionId === 'function') {
        const rid = raw.reactionId();
        if (rid != null && rid !== false && rid !== '') return String(rid);
      }
      const relId = raw.data?.relationships?.reaction?.data?.id ?? raw.relationships?.reaction?.data?.id;
      if (relId != null && relId !== '') return String(relId);
      const attrRid = raw.data?.attributes?.reaction_id ?? raw.attributes?.reaction_id ?? raw.reaction_id;
      if (attrRid != null && attrRid !== '') return String(attrRid);
      const mType = raw.data?.type ?? raw.type;
      if (mType === 'post_reactions' || mType === 'post-reactions') return null;
      if (typeof raw.id === 'function') {
        const fid = raw.id();
        return fid != null && fid !== false && fid !== '' ? String(fid) : null;
      }
      if (raw.id != null && raw.id !== false && raw.id !== '') return String(raw.id);
      return null;
    }
    return String(raw);
  };

  const getPost = (postId: string) => {
    const idStr = String(postId);
    const byId = win.app?.store?.getById?.('posts', idStr) || (/^\d+$/.test(idStr) ? win.app?.store?.getById?.('posts', Number(idStr)) : null);
    let model = byId || win.app?.store?.data?.posts?.[idStr] || null;
    if (!model && typeof win.app?.store?.all === 'function') {
      const all = win.app.store.all('posts');
      if (Array.isArray(all)) model = all.find((p: any) => String(typeof p?.id === 'function' ? p.id() : p?.data?.id) === idStr) || null;
    }
    if (!model) return null;
    const rawId = typeof model.id === 'function' ? model.id() : model.data?.id;
    return rawId == null || String(rawId) === idStr ? model : null;
  };
  const isComment = (p: any) => {
    if (!p) return false;
    const ct = typeof p.contentType === 'function' ? p.contentType() : (typeof p.contentType === 'string' ? p.contentType : p.data?.attributes?.contentType);
    if (ct === 'comment') return true;
    if (ct != null && ct !== '') return false;
    return typeof p.canReact === 'function' || typeof p.userReaction === 'function' || typeof p.save === 'function';
  };
  const sendRes = (requestId: string, result: unknown) => {
    document.dispatchEvent(new CustomEvent(RES_EVENT, { detail: JSON.stringify({ requestId, result }) }));
  };

  document.addEventListener(REQ_EVENT, (event) => {
    let msg: any;
    try {
      msg = JSON.parse((event as CustomEvent<string>).detail);
    } catch {
      return;
    }
    if (!msg?.requestId) return;

    if (msg.action === 'get-context') {
      const appReady = Boolean(win.app?.store && win.app?.forum);
      const isAuth = Boolean(appReady && win.app?.session?.user);
      const sessId = isAuth && typeof win.app.session.user.id === 'function' ? String(win.app.session.user.id()) : null;
      const reactions = (win.app?.forum?.reactions?.() || [])
        .filter((r: any) => (typeof r?.enabled === 'function' ? Boolean(r.enabled()) : true))
        .map((r: any) => ({
          id: String(r.id()),
          identifier: typeof r.identifier === 'function' ? r.identifier() : '',
          display: typeof r.display === 'function' ? r.display() || null : null,
          type: typeof r.type === 'function' ? r.type() : 'emoji',
          enabled: true,
          uc: r?.data?.attributes?.uc || null,
          url: r?.data?.attributes?.url || null,
        }));
      const posts: Record<string, any> = {};
      for (const rawId of msg.payload?.postIds || []) {
        const id = String(rawId);
        const post = getPost(id);
        if (!post || !isComment(post)) {
          posts[id] = { exists: false, isComment: false, canReact: false, canReply: false, isOwn: false, userReaction: null };
          continue;
        }
        const ur = typeof post.userReaction === 'function' ? post.userReaction() : null;
        const pUser = typeof post.user === 'function' ? post.user() : null;
        const aId = pUser && typeof pUser.id === 'function' ? String(pUser.id()) : null;
        const disc = typeof post.discussion === 'function' ? post.discussion() : null;
        posts[id] = {
          exists: true,
          isComment: true,
          canReact: typeof post.canReact === 'function' ? Boolean(post.canReact()) : false,
          canReply: Boolean(isAuth && (disc?.canReply ? disc.canReply() : true) && (post.canReply ? post.canReply() : true)),
          isOwn: Boolean(sessId && aId && sessId === aId),
          userReaction: readId(ur),
        };
      }
      sendRes(msg.requestId, { ok: true, appReady, isAuthenticated: isAuth, allowAnonymous: false, reactions, posts });
      return;
    }

    if (msg.action === 'react') {
      const postId = String(msg.payload?.postId || '');
      const targetId = String(msg.payload?.reactionId || '');
      const trigger = String(msg.payload?.trigger || 'button');
      const post = getPost(postId);
      const redrawSafe = () => { try { win.m?.redraw?.(); } catch { /* ignore redraw failure */ } };
      if (post && !isComment(post)) {
        sendRes(msg.requestId, { ok: false, error: 'На этот тип элемента нельзя поставить реакцию.' });
        return;
      }
      if (!post && typeof win.app?.request !== 'function') {
        sendRes(msg.requestId, { ok: false, error: 'Не удалось получить данные поста форума.' });
        return;
      }
      const prevId = post ? readId(typeof post.userReaction === 'function' ? post.userReaction() : null) : null;
      if ((trigger === 'dblclick' || trigger === 'hotkey') && prevId === targetId) {
        sendRes(msg.requestId, { ok: true, action: 'already_set', prevReactionId: prevId, nextReactionId: prevId, targetReactionId: targetId });
        return;
      }
      const savePromise = post && typeof post.save === 'function'
        ? Promise.resolve(post.save({ reaction: targetId }))
        : Promise.resolve(win.app.request({
            method: 'PATCH',
            url: '/api/posts/' + encodeURIComponent(postId),
            body: { data: { type: 'posts', id: postId, attributes: { reaction: targetId } } },
          }));
      savePromise
        .then((updated: any) => {
          const tp = (updated && typeof updated.userReaction === 'function' ? updated : null) || post;
          const nextId = tp ? readId(typeof tp.userReaction === 'function' ? tp.userReaction() : null) : (prevId === targetId ? null : targetId);
          redrawSafe();
          sendRes(msg.requestId, { ok: true, action: nextId === targetId ? 'added' : 'removed', prevReactionId: prevId, nextReactionId: nextId, targetReactionId: targetId });
        })
        .catch((err: any) => {
          const curId = post ? readId(typeof post.userReaction === 'function' ? post.userReaction() : null) : null;
          const persisted = post ? (prevId === targetId ? curId !== targetId : curId === targetId) : false;
          redrawSafe();
          if (persisted) {
            sendRes(msg.requestId, { ok: true, action: curId === targetId ? 'added' : 'removed', prevReactionId: prevId, nextReactionId: curId, targetReactionId: targetId });
            return;
          }
          sendRes(msg.requestId, { ok: false, error: err?.message || 'Ошибка при отправке реакции.' });
        });
      return;
    }

    if (msg.action === 'quick-reply') {
      const postId = String(msg.payload?.postId || '');
      const text = String(msg.payload?.text || '');
      if (!win.app?.session?.user) {
        sendRes(msg.requestId, { ok: false, error: 'Войдите на форум, чтобы написать ответ.' });
        return;
      }
      if (win.app?.composer?.openReply) {
        win.app.composer.openReply(postId, text);
        sendRes(msg.requestId, { ok: true });
      } else {
        sendRes(msg.requestId, { ok: false, error: 'Не удалось открыть окно ответа форума.' });
      }
    }
  });
}

export function callBridge(action: string, payload?: Record<string, unknown>, timeoutMs = 8000): Promise<any> {
  ensureResponseListener();
  ensureInPageBridgeIfAppPresent();
  const requestId = 'qr_' + (++requestSeq) + '_' + Date.now();
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      pendingRequests.delete(requestId);
      reject(new Error('Таймаут ожидания ответа от страницы форума.'));
    }, timeoutMs);
    pendingRequests.set(requestId, { resolve, reject, timer });
    document.dispatchEvent(new CustomEvent(REQ_EVENT, {
      detail: JSON.stringify({ requestId, action, payload: payload || {} }),
    }));
  });
}

export { ROUTE_EVENT };
