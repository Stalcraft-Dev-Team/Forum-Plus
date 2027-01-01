import { canReactToPreview, renderPreviewReactionsFooter } from './reactionBar';
import { getCachedReactionCatalog } from './bridge';
import { resolvePreviewReactions } from './sanitize';
import type { ThreadPreviewData, ThreadPreviewSettings } from './types';

export interface PreviewCardController {
  showLoading: (anchorEl: HTMLElement, discussionId: string, title: string, url: string) => void;
  showData: (data: ThreadPreviewData, settings: ThreadPreviewSettings) => void;
  updateSettings: (settings: ThreadPreviewSettings) => void;
  showError: (msg: string) => void;
  hide: (force?: boolean) => void;
  scheduleHide: (delayMs?: number) => void;
  cancelHide: () => void;
  containsNode: (node: Node | null) => boolean;
  setHovered: (val: boolean) => void;
  isPinned: () => boolean;
  isHovered: () => boolean;
  isVisible: () => boolean;
  isAnchor: (node: HTMLElement) => boolean;
  getActiveDiscussionId: () => string;
  destroy: () => void;
}

function formatPreviewTime(raw: string): string {
  if (!raw) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(dt.getDate())}.${pad(dt.getMonth() + 1)}.${dt.getFullYear()} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export function createPreviewCardController(options: {
  onToggleReaction: (data: ThreadPreviewData, reactionId: string) => Promise<void>;
  onNavigateUrl: (url: string) => void;
}): PreviewCardController {
  const card = document.createElement('div');
  card.id = 'fp-thread-preview-card';
  card.hidden = true;
  card.setAttribute('data-fpp-plugin-node', 'thread-preview');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Превью темы');

  let activeId = '';
  let reactionPostId = '';
  let shownData: ThreadPreviewData | null = null;
  const imageSlots = new Map<HTMLButtonElement, Comment>();
  let currentAnchor: HTMLElement | null = null;
  let pinned = false;
  let hovered = false;
  let pickerOpen = false;
  let hideTimer = 0;
  const pendingReactions = new Set<string>();

  const cancelHide = () => {
    if (hideTimer) {
      window.clearTimeout(hideTimer);
      hideTimer = 0;
    }
  };

  const syncThemeAttr = () => {
    const host = document.getElementById('exbo-qr-theme-panel');
    const theme = host?.getAttribute('data-ext-theme') || 'classic';
    card.setAttribute('data-ext-theme', theme);
  };

  const positionCard = (anchorEl: HTMLElement) => {
    const viewport = window.visualViewport;
    const vw = viewport?.width || window.innerWidth || 1280;
    const vh = viewport?.height || window.innerHeight || 800;
    const x = viewport?.offsetLeft || 0;
    const y = viewport?.offsetTop || 0;
    card.style.maxWidth = Math.max(0, vw - 24) + 'px';
    card.style.maxHeight = Math.max(0, Math.min(520, vh - 28)) + 'px';
    const rect = anchorEl.getBoundingClientRect();
    const right = x + vw - (card.offsetWidth || Math.min(440, vw - 24)) - 12;
    const bottom = y + vh - card.offsetHeight - 12;
    const left = rect.right + 12 <= right ? rect.right + 12 : rect.left + Math.min(180, rect.width * 0.35);
    card.style.left = Math.round(Math.max(x + 12, Math.min(right, left))) + 'px';
    card.style.top = Math.round(Math.max(y + 12, Math.min(bottom, rect.top - 12))) + 'px';
  };

  let positionFrame = 0;
  const reposition = () => {
    if (card.hidden || positionFrame) return;
    positionFrame = window.requestAnimationFrame(() => {
      positionFrame = 0;
      if (!card.hidden && currentAnchor) positionCard(currentAnchor);
    });
  };
  // Высота меняется и после загрузки изображений в открытом превью.
  const sizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(reposition) : null;
  sizeObserver?.observe(card);
  window.addEventListener('resize', reposition);
  window.visualViewport?.addEventListener('resize', reposition);
  window.visualViewport?.addEventListener('scroll', reposition);

  card.addEventListener('pointerenter', () => {
    hovered = true;
    cancelHide();
  });
  card.addEventListener('pointerleave', (event) => {
    hovered = false;
    // Touch scrolling ends with pointercancel/pointerleave even inside the card.
    if (event.pointerType === 'mouse' && !pinned) scheduleHide(240);
  });

  function hide(force = false): void {
    cancelHide();
    if (pinned && !force) return;
    if (positionFrame) window.cancelAnimationFrame(positionFrame);
    positionFrame = 0;
    pinned = false;
    hovered = false;
    pickerOpen = false;
    activeId = '';
    reactionPostId = '';
    shownData = null;
    imageSlots.clear();
    currentAnchor = null;
    card.hidden = true;
    card.innerHTML = '';
  }

  // При увеличении картинки или смайла курсор переходит с карточки на просмотрщик.
  const isMediaViewerOpen = () => document.getElementById('forumplus-media-lightbox')?.hidden === false;

  function scheduleHide(delayMs = 240): void {
    cancelHide();
    if (pinned || isMediaViewerOpen()) return;
    hideTimer = window.setTimeout(() => {
      if (!hovered && !pinned && !isMediaViewerOpen()) hide(true);
    }, delayMs);
  }

  function renderHeader(title: string, url: string, metaText: string, avatarUrl: string, authorName: string, authorColor: string): void {
    const head = card.querySelector<HTMLElement>('.fp-tp-head') ?? document.createElement('div');
    head.className = 'fp-tp-head';

    const main = document.createElement('div');
    main.className = 'fp-tp-head-main';

    const titleLink = document.createElement('a');
    titleLink.className = 'fp-tp-title';
    titleLink.href = url || '#';
    titleLink.textContent = title || 'Загрузка темы...';
    titleLink.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (url) {
        e.preventDefault();
        hide(true);
        options.onNavigateUrl(url);
      }
    });
    main.appendChild(titleLink);

    if (metaText) {
      const meta = document.createElement('div');
      meta.className = 'fp-tp-meta';
      if (avatarUrl) {
        const av = document.createElement('img');
        av.className = 'fp-tp-avatar';
        av.src = avatarUrl;
        av.alt = authorName;
        meta.appendChild(av);
      } else if (authorName) {
        const avFallback = document.createElement('span');
        avFallback.className = 'fp-tp-avatar';
        avFallback.style.backgroundColor = authorColor || '#38bdf8';
        avFallback.textContent = authorName.slice(0, 2).toUpperCase();
        meta.appendChild(avFallback);
      }
      const txt = document.createElement('span');
      txt.textContent = metaText;
      meta.appendChild(txt);
      main.appendChild(meta);
    }

    const actions = document.createElement('div');
    actions.className = 'fp-tp-head-actions';

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.textContent = '📌';
    const syncPin = () => {
      pinBtn.className = 'fp-tp-icon-btn' + (pinned ? ' is-pinned' : '');
      pinBtn.title = pinned ? 'Открепить превью' : 'Закрепить превью';
      pinBtn.setAttribute('aria-label', pinBtn.title);
    };
    syncPin();
    pinBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      pinned = !pinned;
      syncPin();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'fp-tp-icon-btn';
    closeBtn.textContent = '✕';
    closeBtn.title = 'Закрыть превью (Esc)';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      hide(true);
    });

    actions.append(pinBtn, closeBtn);
    head.replaceChildren(main, actions);
    if (!head.parentElement) card.appendChild(head);
  }

  // При смене настройки возвращаем картинки на свои места, сохраняя текст, спойлеры и смайлы.
  function syncImages(visible: boolean) {
    for (const [button, marker] of imageSlots) {
      if (visible) {
        button.disabled = !document.documentElement.classList.contains('fp-media-lightbox-on');
        if (marker.parentNode) marker.replaceWith(button);
      } else if (button.parentNode) {
        button.replaceWith(marker);
      }
    }
  }

  function renderBody(message: ThreadPreviewData, showImages: boolean) {
    imageSlots.clear();
    const body = document.createElement('div');
    body.className = 'fp-tp-body';
    if (message.bodyHtml) {
      body.innerHTML = message.bodyHtml;
    } else {
      const p = document.createElement('p');
      p.textContent = message.plainExcerpt || '(Пустое сообщение)';
      body.appendChild(p);
    }
    body.querySelectorAll<HTMLButtonElement>('.fp-tp-img-wrap').forEach((imgBtn) => {
      imageSlots.set(imgBtn, document.createComment(''));
      imgBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const data = shownData;
        if (!data || !card.contains(imgBtn)) return;
        const idx = Number(imgBtn.getAttribute('data-tp-img-idx') || 0);
        const openLb = (window as unknown as Record<string, any>).__FPP_OPEN_LIGHTBOX__;
        if (typeof openLb === 'function' && data.images.length) {
          const masked = card.querySelector('.fp-tp-meta [data-fp-za-orig]')?.textContent;
          const author = masked?.replace(/^@/, '').split(' · ')[0] || data.authorName;
          const lbItems = data.images.map((im) => ({
            kind: 'image',
            src: im.src,
            thumbSrc: im.src,
            href: im.src,
            postId: data.firstPostId,
            discussionId: data.discussionId,
            postNumber: data.firstPostNumber,
            author,
            alt: im.alt,
          }));
          openLb(lbItems, idx);
        }
      });
    });
    syncImages(showImages);
    card.appendChild(body);
  }

  return {
    showLoading(anchorEl, discussionId, title, url) {
      cancelHide();
      syncThemeAttr();
      activeId = discussionId;
      reactionPostId = '';
      shownData = null;
      imageSlots.clear();
      currentAnchor = anchorEl;
      pickerOpen = false;
      card.innerHTML = '';
      renderHeader(title, url, 'Загрузка первого сообщения...', '', '', '');
      const body = document.createElement('div');
      body.className = 'fp-tp-body';
      const st = document.createElement('div');
      st.className = 'fp-tp-status';
      st.textContent = '⏳ Загружаем содержимое...';
      body.appendChild(st);
      card.appendChild(body);
      if (!card.isConnected) (document.documentElement || document.body).appendChild(card);
      card.hidden = false;
      positionCard(anchorEl);
    },

    updateSettings(settings) {
      if (shownData) this.showData(shownData, settings);
    },

    showData(data, settings) {
      if (data.discussionId !== activeId) return;
      syncThemeAttr();
      // До ответа на реакцию и после него сообщение обычно остаётся тем же.
      // Сверяем исходный HTML, чтобы не терять прокрутку, спойлеры и уже подставленные смайлы.
      const prev = shownData;
      const sameBody = prev && prev.firstPostId === data.firstPostId &&
        prev.bodyHtml === data.bodyHtml && prev.plainExcerpt === data.plainExcerpt;
      const sameHeader = sameBody && prev.title === data.title && prev.url === data.url &&
        prev.createdAt === data.createdAt && prev.replyCount === data.replyCount &&
        prev.authorAvatar === data.authorAvatar && prev.authorName === data.authorName && prev.authorColor === data.authorColor;
      shownData = data;
      if (sameBody) {
        syncImages(settings.showImages);
        card.querySelector('.fp-tp-foot')?.remove();
        card.querySelector('.fp-tp-err')?.remove();
      } else {
        card.innerHTML = '';
      }
      if (!sameHeader) {
        const timeLabel = formatPreviewTime(data.createdAt);
        const metaParts = [`@${data.authorName}`];
        if (timeLabel) metaParts.push(timeLabel);
        if (data.replyCount > 0) metaParts.push(`💬 ${data.replyCount}`);
        renderHeader(data.title, data.url, metaParts.join(' · '), data.authorAvatar, data.authorName, data.authorColor);
      }
      if (!sameBody) renderBody(data, settings.showImages);

      reactionPostId = settings.showReactions && canReactToPreview(data) ? data.firstPostId : '';
      if (!reactionPostId) pickerOpen = false;
      if (settings.showReactions) {
        const resolved = resolvePreviewReactions(data, getCachedReactionCatalog());
        const foot = renderPreviewReactionsFooter({
          data: resolved,
          pickerOpen,
          reactingBusy: pendingReactions.has(data.discussionId),
          onPickerToggle: (next) => { pickerOpen = next; },
          onReact: (reactionId) => {
            const id = data.discussionId;
            if (!card.contains(foot) || id !== activeId || pendingReactions.has(id) || !reactionPostId || data.firstPostId !== reactionPostId) return;
            pendingReactions.add(id);
            void options.onToggleReaction(resolved, reactionId).finally(() => {
              pendingReactions.delete(id);
              // Обновлённое превью могло прийти уже с запретом на реакции.
              if (id === activeId && reactionPostId) {
                card.querySelectorAll<HTMLButtonElement>('.fp-tp-foot button').forEach((btn) => { btn.disabled = false; });
              }
            });
          },
        });
        card.appendChild(foot);
      }

      if (!card.isConnected) (document.documentElement || document.body).appendChild(card);
      card.hidden = false;
      if (!sameHeader) document.dispatchEvent(new Event('fpp-thread-preview-render'));
      if (currentAnchor) positionCard(currentAnchor);
    },

    showError(msg) {
      if (card.hidden) return;
      if (!shownData) {
        const status = card.querySelector('.fp-tp-status');
        if (status) status.className = 'fp-tp-err';
        card.querySelector('.fp-tp-meta')?.remove();
      }
      let errEl = card.querySelector('.fp-tp-err');
      if (!errEl) {
        errEl = document.createElement('div');
        errEl.className = 'fp-tp-err';
        card.appendChild(errEl);
      }
      errEl.textContent = msg;
    },

    hide,
    scheduleHide,
    cancelHide,
    containsNode: (node) => Boolean(node && card.contains(node)),
    setHovered: (val) => { hovered = Boolean(val); },
    isPinned: () => pinned,
    isHovered: () => hovered,
    isVisible: () => !card.hidden,
    isAnchor: (node) => currentAnchor === node,
    getActiveDiscussionId: () => activeId,
    destroy() {
      hide(true);
      sizeObserver?.disconnect();
      window.removeEventListener('resize', reposition);
      window.visualViewport?.removeEventListener('resize', reposition);
      window.visualViewport?.removeEventListener('scroll', reposition);
      card.remove();
    },
  };
}
