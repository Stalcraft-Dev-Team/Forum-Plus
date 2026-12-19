import type { ReactionCatalogItem } from './catalog';
import {
  formatReactionLabel,
  type PostDescriptor,
  type QrSettings,
} from './coreLogic';

export function getReactionById(
  reactionMap: Map<string, ReactionCatalogItem>,
  id: string | number
): ReactionCatalogItem {
  const key = String(id);
  return reactionMap.get(key) || {
    id: key,
    identifier: 'reaction_' + key,
    display: null,
    uc: '✨',
    url: null,
    type: 'emoji',
    enabled: true,
  };
}

export function getFavoriteReactions(
  settings: QrSettings,
  reactionMap: Map<string, ReactionCatalogItem>
): ReactionCatalogItem[] {
  const ids = Array.isArray(settings.favoriteReactionIds) ? settings.favoriteReactionIds : [];
  const out: ReactionCatalogItem[] = [];
  for (const id of ids) {
    const r = reactionMap.get(String(id));
    if (r) out.push(r);
  }
  return out;
}

export function findActionsList(descriptor: PostDescriptor): HTMLElement | null {
  return (
    descriptor.postEl.querySelector<HTMLElement>('.Post-actions > ul') ||
    descriptor.postEl.querySelector<HTMLElement>('.Post-actions ul')
  );
}

export function findReactionsMenu(descriptor: PostDescriptor): HTMLElement | null {
  return (
    descriptor.postEl.querySelector<HTMLElement>('.Reactions .CommentPost--Reactions') ||
    descriptor.postEl.querySelector<HTMLElement>('.CommentPost--Reactions')
  );
}

export function showPostToast(descriptor: PostDescriptor, message: string, variant?: string): void {
  const itemEl = descriptor.itemEl;
  const existing = itemEl.querySelector<HTMLElement & { _dismissTimer?: number }>('.exbo-qr-toast');
  if (existing) {
    if (existing._dismissTimer) clearTimeout(existing._dismissTimer);
    existing.remove();
  }

  const toast = document.createElement('div') as HTMLElement & { _dismissTimer?: number };
  toast.className = 'exbo-qr-toast exbo-qr-toast--' + (variant || 'info');
  toast.setAttribute('role', 'status');
  toast.textContent = message;

  const actionsEl = descriptor.postEl.querySelector('.Post-actions');
  if (actionsEl && actionsEl.parentNode) {
    actionsEl.parentNode.insertBefore(toast, actionsEl.nextSibling);
  } else {
    descriptor.postEl.appendChild(toast);
  }

  toast._dismissTimer = window.setTimeout(() => {
    toast.remove();
  }, 3200);
}

export function appendReactionIcon(
  container: HTMLElement,
  reaction: Partial<ReactionCatalogItem>,
  clsPrefix: string
): void {
  if (reaction.url) {
    const img = document.createElement('img');
    img.className = clsPrefix + '__emoji';
    img.src = reaction.url;
    img.alt = reaction.uc || formatReactionLabel(reaction);
    img.width = 16;
    img.height = 16;
    img.draggable = false;
    container.appendChild(img);
  } else {
    const glyph = document.createElement('span');
    glyph.className = clsPrefix + '__glyph';
    glyph.textContent = reaction.uc || '⚡';
    container.appendChild(glyph);
  }
}
