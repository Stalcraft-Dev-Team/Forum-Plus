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
  getFavoriteReactions,
  getReactionById,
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
  postStatusMap: Map<string, PostStatusEntry>;
  openFavPostId: string | null;
}

// Синхронизация может повторяться при прокрутке без изменения поста.
// Повторная запись даже того же значения будит наблюдателей за DOM.
function setQrAttribute(el: HTMLElement, name: string, value: string): void {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

function syncQrButtonLabel(btn: HTMLElement, postId: string, title: string): void {
  setQrAttribute(btn, 'data-post-id', postId);
  setQrAttribute(btn, 'title', title);
  setQrAttribute(btn, 'aria-label', title);
}

function updateReactionGroupVisuals(
  li: HTMLElement,
  postId: string,
  reaction: ReactionCatalogItem,
  modelState: PostModelState,
  deps: RenderDeps
): void {
  const isLoading = deps.inFlightPosts.has(postId);
  const isActive = Boolean(
    modelState && modelState.userReaction != null && String(modelState.userReaction) === String(reaction.id)
  );
  const btn = li.querySelector<HTMLButtonElement>('.exbo-qr-btn');
  if (!btn) return;
  const label = formatReactionLabel(reaction);

  setQrAttribute(btn, 'data-reaction-id', String(reaction.id));
  btn.classList.toggle('is-active', isActive);
  btn.classList.toggle('is-loading', isLoading);
  if (btn.disabled !== isLoading) btn.disabled = isLoading;
  setQrAttribute(btn, 'aria-pressed', String(isActive));
  const title = isLoading
    ? 'Отправляется реакция...'
    : isActive
      ? 'Убрать быструю реакцию: ' + label
      : 'Быстрая реакция: ' + label;
  syncQrButtonLabel(btn, postId, title);

  const iconSig = `${isLoading ? 1 : 0}:${reaction.id}:${reaction.url || ''}:${reaction.uc || ''}`;
  let iconWrap = btn.querySelector<HTMLElement>(':scope > .exbo-qr-btn__icon');
  let textSpan = btn.querySelector<HTMLElement>(':scope > .exbo-qr-btn__label');
  if (!iconWrap || !textSpan || btn.dataset.fpQrIconSig !== iconSig) {
    while (btn.firstChild) btn.removeChild(btn.firstChild);
    iconWrap = document.createElement('span');
    iconWrap.className = 'exbo-qr-btn__icon';
    if (isLoading) {
      const spinner = document.createElement('span');
      spinner.className = 'exbo-qr-spinner';
      spinner.setAttribute('aria-hidden', 'true');
      iconWrap.appendChild(spinner);
    } else {
      appendReactionIcon(iconWrap, reaction, 'exbo-qr-btn');
    }
    textSpan = document.createElement('span');
    textSpan.className = 'Button-label exbo-qr-btn__label';
    btn.append(iconWrap, textSpan);
    btn.dataset.fpQrIconSig = iconSig;
  }
  const buttonText = isLoading ? 'Отправка' : isActive ? 'Снять' : 'Быстро';
  if (textSpan.textContent !== buttonText) textSpan.textContent = buttonText;

  const favToggle = li.querySelector<HTMLButtonElement>('.exbo-qr-fav-toggle');
  const favMenu = li.querySelector<HTMLElement>('.exbo-qr-fav-menu');
  const menuOpen = deps.openFavPostId === postId;

  if (favToggle) {
    if (favToggle.disabled !== isLoading) favToggle.disabled = isLoading;
    setQrAttribute(favToggle, 'data-post-id', postId);
    setQrAttribute(favToggle, 'aria-expanded', String(menuOpen));
  }

  if (favMenu) {
    favMenu.classList.toggle('is-hidden', !menuOpen);
    const favorites = menuOpen ? getFavoriteReactions(deps.settings, deps.reactionMap) : [];
    const activeRid = modelState && modelState.userReaction != null ? String(modelState.userReaction) : '';
    const menuSig = menuOpen ? favorites.map((f) => `${f.id}:${activeRid === String(f.id) ? 1 : 0}`).join(',') : 'closed';
    if (favMenu.dataset.fpQrMenuSig !== menuSig) {
      while (favMenu.firstChild) favMenu.removeChild(favMenu.firstChild);
      if (menuOpen) {
        favorites.forEach((fav) => {
          const opt = document.createElement('button');
          opt.type = 'button';
          opt.className = 'exbo-qr-fav-option';
          if (activeRid && activeRid === String(fav.id)) opt.classList.add('is-active');
          opt.dataset.postId = postId;
          opt.dataset.reactionId = String(fav.id);
          opt.title = formatReactionLabel(fav);
          opt.setAttribute('aria-label', 'Избранная реакция: ' + opt.title);
          appendReactionIcon(opt, fav, 'exbo-qr-fav-option');
          favMenu.appendChild(opt);
        });
        const settingsButton = document.createElement('button');
        settingsButton.type = 'button';
        settingsButton.className = 'exbo-qr-fav-option exbo-qr-fav-settings';
        settingsButton.title = 'Настроить избранные реакции';
        settingsButton.setAttribute('aria-label', settingsButton.title);
        settingsButton.textContent = '⚙︎';
        favMenu.appendChild(settingsButton);
      }
      favMenu.dataset.fpQrMenuSig = menuSig;
    }
  }

  const statusEl = li.querySelector<HTMLElement>('.exbo-qr-status');
  if (statusEl) {
    const statusInfo = deps.postStatusMap.get(postId);
    const text = statusInfo?.text ?? '';
    const className = statusInfo ? 'exbo-qr-status exbo-qr-status--' + statusInfo.kind : 'exbo-qr-status';
    const display = statusInfo ? '' : 'none';
    if (statusEl.textContent !== text) statusEl.textContent = text;
    if (statusEl.className !== className) statusEl.className = className;
    if (statusEl.style.display !== display) statusEl.style.display = display;
  }
}

function createReactionGroupElement(): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'item-exbo-qr';
  li.setAttribute('data-fpp-plugin-node', 'exbo-quick-reaction');
  const group = document.createElement('div');
  group.className = 'exbo-qr-group';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'Button Button--link exbo-qr-btn';

  const favToggle = document.createElement('button');
  favToggle.type = 'button';
  favToggle.className = 'Button Button--link exbo-qr-fav-toggle';
  favToggle.title = 'Выбрать из избранных реакций';
  favToggle.setAttribute('aria-label', 'Избранные реакции');
  favToggle.textContent = '▾';

  const favMenu = document.createElement('div');
  favMenu.className = 'exbo-qr-fav-menu is-hidden';
  favMenu.setAttribute('role', 'group');
  favMenu.setAttribute('aria-label', 'Избранные реакции');

  group.append(btn, favToggle, favMenu);
  li.appendChild(group);

  const statusEl = document.createElement('span');
  statusEl.className = 'exbo-qr-status';
  statusEl.setAttribute('role', 'status');
  statusEl.style.display = 'none';
  li.appendChild(statusEl);
  return li;
}

function createQuickReplyButtonElement(postId: string, quickReplyText: string): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'item-exbo-qr-reply';
  li.setAttribute('data-fpp-plugin-node', 'exbo-quick-reaction');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'Button Button--link exbo-qr-reply-btn';
  syncQrButtonLabel(btn, postId, 'Быстрый ответ: ' + quickReplyText);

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
  (root || document).querySelectorAll('.item-exbo-qr, .item-exbo-qr-reply, .exbo-qr-toast').forEach((n) => n.remove());
}

export function removeButtonFromPost(itemEl: Element): void {
  itemEl.querySelectorAll('.item-exbo-qr, .item-exbo-qr-reply').forEach((n) => n.remove());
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
  if (!actionsUl) return;

  if (!shouldShowQuickReactionButton(deps.settings, modelState)) {
    actionsUl.querySelectorAll(':scope > .item-exbo-qr').forEach((n) => n.remove());
  } else {
    const reaction = getReactionById(deps.reactionMap, deps.settings.reactionId);
    const existingItems = Array.from(actionsUl.querySelectorAll<HTMLElement>(':scope > .item-exbo-qr'));
    for (let i = 1; i < existingItems.length; i++) existingItems[i].remove();
    let existingLi = existingItems[0];
    if (
      !existingLi ||
      !existingLi.querySelector('.exbo-qr-btn') ||
      !existingLi.querySelector('.exbo-qr-fav-toggle') ||
      !existingLi.querySelector('.exbo-qr-status') ||
      !existingLi.querySelector('.exbo-qr-fav-menu')
    ) {
      existingLi?.remove();
      existingLi = createReactionGroupElement();
      const reactLi = actionsUl.querySelector(':scope > .item-react');
      if (reactLi && reactLi.nextSibling) actionsUl.insertBefore(existingLi, reactLi.nextSibling);
      else if (reactLi) actionsUl.appendChild(existingLi);
      else actionsUl.insertBefore(existingLi, actionsUl.firstChild);
    }
    updateReactionGroupVisuals(existingLi, descriptor.postId, reaction, modelState, deps);
  }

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
        syncQrButtonLabel(replyBtn, descriptor.postId, 'Быстрый ответ: ' + deps.settings.quickReplyText);
      } else {
        replyLi.remove();
        replyLi = null;
      }
    }
    if (!replyLi) {
      const newReplyLi = createQuickReplyButtonElement(descriptor.postId, deps.settings.quickReplyText);
      const anchor = actionsUl.querySelector(':scope > .item-exbo-qr') || actionsUl.querySelector(':scope > .item-react');
      if (anchor && anchor.nextSibling) actionsUl.insertBefore(newReplyLi, anchor.nextSibling);
      else actionsUl.appendChild(newReplyLi);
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
