import type { ReactionCatalogItem } from './catalog';
import {
  extractPostDescriptor,
  formatReactionLabel,
  shouldShowQuickReactionButton,
  shouldShowQuickReplyButton,
  type PostDescriptor,
  type PostModelState,
  type QrSettings,
} from './coreLogic';
import {
  appendReactionIcon,
  findActionsList,
  findReactionsMenu,
  getFavoriteReactions,
} from './postToast';
import { resolveProfileHoveredPostItem } from './profilePosts';

export { showPostToast } from './postToast';

export interface PostStatusEntry {
  kind: string;
  text: string;
  timer: number | null;
}

export interface RenderDeps {
  settings: QrSettings;
  reactionMap: Map<string, ReactionCatalogItem>;
  inFlightPosts: Set<string>;
  inFlightReactionIds: Map<string, string>;
  postStatusMap: Map<string, PostStatusEntry>;
}

function removeQuickMenuSection(postEl: HTMLElement): void {
  postEl.querySelectorAll('.fp-qr-reactions-quick').forEach((n) => n.remove());
}

function renderQuickMenuSection(
  descriptor: PostDescriptor,
  modelState: PostModelState,
  deps: RenderDeps
): void {
  const menu = findReactionsMenu(descriptor);
  if (!menu) {
    removeQuickMenuSection(descriptor.postEl);
    return;
  }

  const postId = descriptor.postId;
  const favorites = getFavoriteReactions(deps.settings, deps.reactionMap);
  const isLoading = deps.inFlightPosts.has(postId);
  const pendingRid = deps.inFlightReactionIds.get(postId) || '';
  const activeRid = modelState && modelState.userReaction != null ? String(modelState.userReaction) : '';
  const statusInfo = deps.postStatusMap.get(postId);
  const signature = favorites
    .map((fav) => `${fav.id}:${fav.url || ''}:${fav.uc || ''}:${activeRid === String(fav.id) ? 1 : 0}:${pendingRid === String(fav.id) ? 1 : 0}`)
    .join(',') + '|' + (isLoading ? 1 : 0) + '|' + (statusInfo ? `${statusInfo.kind}:${statusInfo.text}` : '');

  descriptor.postEl.querySelectorAll<HTMLElement>('.fp-qr-reactions-quick').forEach((el) => {
    if (el.parentElement !== menu) el.remove();
  });

  let sections = Array.from(menu.querySelectorAll<HTMLElement>(':scope > .fp-qr-reactions-quick'));
  for (let i = 1; i < sections.length; i++) sections[i].remove();
  let section = sections[0] || null;
  const list = menu.querySelector<HTMLElement>(':scope > .Reactions--Ul');

  if (!section) {
    section = document.createElement('div');
    section.className = 'fp-qr-reactions-quick';
    section.setAttribute('data-fpp-plugin-node', 'exbo-quick-reaction');
    section.setAttribute('role', 'group');
    section.setAttribute('aria-label', 'Быстрые реакции');
    if (list) menu.insertBefore(section, list);
    else menu.insertBefore(section, menu.firstChild);
  } else if (list && section.nextElementSibling !== list) {
    menu.insertBefore(section, list);
  }

  if (section.dataset.fpQrMenuSig === signature && section.querySelector(':scope > .fp-qr-quick-head')) return;
  section.dataset.fpQrMenuSig = signature;
  while (section.firstChild) section.removeChild(section.firstChild);

  const head = document.createElement('div');
  head.className = 'fp-qr-quick-head';

  const title = document.createElement('span');
  title.className = 'fp-qr-quick-title';
  title.textContent = 'Быстрые реакции';

  const statusEl = document.createElement('span');
  statusEl.className = 'exbo-qr-status fp-qr-quick-status';
  statusEl.setAttribute('role', 'status');
  if (statusInfo) {
    statusEl.textContent = statusInfo.text;
    statusEl.classList.add('exbo-qr-status--' + statusInfo.kind);
  } else {
    statusEl.style.display = 'none';
  }

  const settingsButton = document.createElement('button');
  settingsButton.type = 'button';
  settingsButton.className = 'fp-qr-quick-settings';
  settingsButton.title = 'Настроить быстрые реакции';
  settingsButton.setAttribute('aria-label', settingsButton.title);
  settingsButton.textContent = '⚙︎';

  head.append(title, statusEl, settingsButton);

  const grid = document.createElement('div');
  grid.className = 'fp-qr-quick-grid';
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Избранные реакции');

  if (!favorites.length) {
    const empty = document.createElement('button');
    empty.type = 'button';
    empty.className = 'fp-qr-quick-empty';
    empty.title = 'Настроить быстрые реакции';
    empty.setAttribute('aria-label', empty.title);
    empty.textContent = 'Добавить быстрые реакции';
    grid.appendChild(empty);
  } else {
    favorites.forEach((fav) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fp-qr-quick-item';
      btn.dataset.postId = postId;
      btn.dataset.reactionId = String(fav.id);
      const isActive = Boolean(activeRid && activeRid === String(fav.id));
      const tileLoading = Boolean(isLoading && pendingRid === String(fav.id));
      btn.classList.toggle('is-active', isActive);
      btn.classList.toggle('is-loading', tileLoading);
      btn.disabled = isLoading;
      const label = formatReactionLabel(fav);
      btn.title = tileLoading
        ? 'Отправляется реакция...'
        : isActive
          ? 'Убрать реакцию: ' + label
          : 'Быстрая реакция: ' + label;
      btn.setAttribute('aria-label', btn.title);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      if (tileLoading) {
        const spinner = document.createElement('span');
        spinner.className = 'exbo-qr-spinner';
        spinner.setAttribute('aria-hidden', 'true');
        btn.appendChild(spinner);
      } else {
        appendReactionIcon(btn, fav, 'fp-qr-quick-item');
      }
      grid.appendChild(btn);
    });
  }

  const allTitle = document.createElement('div');
  allTitle.className = 'fp-qr-all-title';
  allTitle.textContent = 'Все реакции';

  section.append(head, grid, allTitle);
}

function createQuickReplyButtonElement(postId: string, quickReplyText: string): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'item-exbo-qr-reply';
  li.setAttribute('data-fpp-plugin-node', 'exbo-quick-reaction');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'Button Button--link exbo-qr-reply-btn';
  btn.dataset.postId = postId;
  btn.title = 'Быстрый ответ: ' + quickReplyText;
  btn.setAttribute('aria-label', btn.title);

  const icon = document.createElement('span');
  icon.className = 'exbo-qr-reply-btn__icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = '💬';

  const textSpan = document.createElement('span');
  textSpan.className = 'Button-label exbo-qr-reply-btn__label';
  textSpan.textContent = 'Быстрый ответ';

  btn.append(icon, textSpan);
  li.appendChild(btn);
  return li;
}

export function removeAllExtensionNodesFromRoot(root?: ParentNode): void {
  (root || document).querySelectorAll('.item-exbo-qr, .item-exbo-qr-reply, .fp-qr-reactions-quick, .exbo-qr-toast').forEach((n) => n.remove());
}

export function removeButtonFromPost(itemEl: Element): void {
  itemEl.querySelectorAll('.item-exbo-qr, .item-exbo-qr-reply, .fp-qr-reactions-quick').forEach((n) => n.remove());
}

export function renderPostActions(
  descriptor: PostDescriptor,
  modelState: PostModelState | undefined,
  deps: RenderDeps
): void {
  if (!deps.settings.enabled || !modelState || !modelState.exists || !modelState.isComment) {
    removeButtonFromPost(descriptor.itemEl);
    return;
  }
  const actionsUl = findActionsList(descriptor);
  descriptor.postEl.querySelectorAll('.item-exbo-qr').forEach((n) => n.remove());

  if (!shouldShowQuickReactionButton(deps.settings, modelState) || modelState.canReact === false) {
    removeQuickMenuSection(descriptor.postEl);
  } else {
    renderQuickMenuSection(descriptor, modelState, deps);
  }

  if (!actionsUl) return;

  const hasNativeReplyAction = Boolean(actionsUl.querySelector('.item-reply'));
  const showReplyButton = shouldShowQuickReplyButton(deps.settings, modelState, hasNativeReplyAction);
  const existingReplyItems = Array.from(actionsUl.querySelectorAll<HTMLElement>(':scope > .item-exbo-qr-reply'));
  if (!showReplyButton) {
    existingReplyItems.forEach((n) => n.remove());
  } else {
    for (let k = 1; k < existingReplyItems.length; k++) existingReplyItems[k].remove();
    let replyLi: HTMLElement | null = existingReplyItems[0] || null;
    if (replyLi) {
      const replyBtn = replyLi.querySelector<HTMLElement>('.exbo-qr-reply-btn');
      if (replyBtn) {
        replyBtn.dataset.postId = descriptor.postId;
        replyBtn.title = 'Быстрый ответ: ' + deps.settings.quickReplyText;
        replyBtn.setAttribute('aria-label', replyBtn.title);
      } else {
        replyLi.remove();
        replyLi = null;
      }
    }
    if (!replyLi) {
      const newReplyLi = createQuickReplyButtonElement(descriptor.postId, deps.settings.quickReplyText);
      const anchor = actionsUl.querySelector(':scope > .item-react');
      if (anchor && anchor.nextSibling) actionsUl.insertBefore(newReplyLi, anchor.nextSibling);
      else if (anchor) actionsUl.appendChild(newReplyLi);
      else actionsUl.insertBefore(newReplyLi, actionsUl.firstChild);
    }
  }
}

export function resolveHoveredPostItem(target: EventTarget | null): HTMLElement | null {
  const node = target as Node | null;
  const el = (node && node.nodeType === 3 ? node.parentElement : node) as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return null;
  const itemEl = el.closest<HTMLElement>('.PostStream-item[data-id][data-type="comment"]');
  if (itemEl && !itemEl.querySelector('.ReplyPlaceholder')) return itemEl;
  const fallbackItem = el.closest<HTMLElement>('.PostStream-item');
  if (fallbackItem && fallbackItem.querySelector('.CommentPost') && !fallbackItem.querySelector('.ReplyPlaceholder')) return fallbackItem;
  return resolveProfileHoveredPostItem(el);
}

export function collectDescriptors(): PostDescriptor[] {
  const items = document.querySelectorAll('.PostStream-item[data-id], .PostsUserPage-list > li[data-fp-post-id], .PostsUserPage-list > li[data-id]');
  const list: PostDescriptor[] = [];
  items.forEach((el) => { const desc = extractPostDescriptor(el); if (desc) list.push(desc); });
  return list;
}
