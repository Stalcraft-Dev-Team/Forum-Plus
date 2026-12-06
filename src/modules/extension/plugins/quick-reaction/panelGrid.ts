import type { ReactionCatalogItem } from './catalog';
import {
  formatReactionLabel,
  sortReactionsWithFavorites,
  type QrSettings,
} from './coreLogic';
import { getTopReactions } from './snowmanLogic';

export const ICON48_DATA_URL =
  'data:image/png;base64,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';

export function getQrIconUrl(path = 'icons/icon48.png'): string {
  try {
    const rt = (window as unknown as { chrome?: { runtime?: { id?: string; getURL?: (p: string) => string } } }).chrome?.runtime;
    if (rt && rt.id && typeof rt.getURL === 'function') {
      return rt.getURL(path);
    }
  } catch {
    // fallback below
  }
  return path === 'icons/icon48.png' ? ICON48_DATA_URL : '/' + path.replace(/^\/+/, '');
}

export function appendSelectedPreview(
  target: HTMLElement,
  reaction: ReactionCatalogItem | undefined
): void {
  target.innerHTML = '';
  if (!reaction) return;
  if (reaction.url) {
    const img = document.createElement('img');
    img.src = reaction.url;
    img.alt = reaction.uc || reaction.identifier;
    target.appendChild(img);
  } else if (reaction.uc) {
    const sp = document.createElement('span');
    sp.textContent = reaction.uc;
    target.appendChild(sp);
  }
  const lbl = document.createElement('span');
  lbl.textContent = formatReactionLabel(reaction);
  target.appendChild(lbl);
}

export function createTopReactionsCard(
  settings: QrSettings,
  reactions: ReactionCatalogItem[],
  reactionStats: Record<string, number>,
  onSelect: (reactionId: string) => void
): HTMLElement {
  const card = document.createElement('section');
  card.className = 'qr-card';
  card.innerHTML =
    '<div class="qr-section-head"><h2 class="qr-section-title">Топ реакций</h2><span class="qr-section-meta">За всё время</span></div>';

  const list = document.createElement('div');
  list.className = 'qr-top-list';
  const top = getTopReactions(reactionStats, reactions, 5);
  if (top.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'qr-top-empty';
    empty.textContent = 'Пока нет поставленных реакций';
    list.appendChild(empty);
  } else {
    top.forEach((item) => {
      const r = item.reaction;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'qr-top-chip' + (String(r.id) === String(settings.reactionId) ? ' is-selected' : '');
      chip.title = 'Выбрать ' + formatReactionLabel(r) + ' (' + item.count + ')';
      if (r.url) {
        const img = document.createElement('img');
        img.src = r.url;
        img.alt = r.uc || r.identifier;
        chip.appendChild(img);
      } else {
        const glyph = document.createElement('span');
        glyph.textContent = r.uc || '✨';
        chip.appendChild(glyph);
      }
      const cnt = document.createElement('span');
      cnt.className = 'qr-top-chip__count';
      cnt.textContent = String(item.count);
      chip.appendChild(cnt);
      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelect(String(r.id));
      });
      list.appendChild(chip);
    });
  }
  card.appendChild(list);
  return card;
}

export function createReactionGridCard(opts: {
  settings: QrSettings;
  reactions: ReactionCatalogItem[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectReaction: (id: string) => void;
  onToggleFavorite: (id: string) => void;
}): { card: HTMLElement; searchInput: HTMLInputElement; gridEl: HTMLElement } {
  const { settings, reactions, searchQuery } = opts;
  const card = document.createElement('section');
  card.className = 'qr-card';

  const head = document.createElement('div');
  head.className = 'qr-section-head';
  const title = document.createElement('h2');
  title.className = 'qr-section-title';
  title.textContent = 'Реакции и избранное (★)';
  const badge = document.createElement('span');
  badge.className = 'qr-section-meta';
  head.append(title, badge);

  const searchLabel = document.createElement('label');
  searchLabel.className = 'qr-sr-only';
  searchLabel.htmlFor = 'qrPanelSearch';
  searchLabel.textContent = 'Поиск реакции';

  const searchInput = document.createElement('input');
  searchInput.id = 'qrPanelSearch';
  searchInput.type = 'search';
  searchInput.className = 'qr-search-input';
  searchInput.placeholder = 'Поиск по названию (например: snowman, fire)...';
  searchInput.autocomplete = 'off';
  searchInput.value = searchQuery;

  const gridEl = document.createElement('div');
  gridEl.className = 'qr-reaction-grid';
  gridEl.setAttribute('role', 'listbox');
  gridEl.setAttribute('aria-label', 'Список реакций');

  const renderGrid = () => {
    const q = searchInput.value.trim().toLowerCase();
    const favSet = new Set(settings.favoriteReactionIds || []);
    const ordered = sortReactionsWithFavorites(reactions, settings.favoriteReactionIds);
    const filtered = ordered.filter((r) => {
      if (!q) return true;
      return (
        String(r.id).includes(q) ||
        (r.identifier || '').toLowerCase().includes(q) ||
        (r.display || '').toLowerCase().includes(q)
      );
    });
    badge.textContent = '★ ' + favSet.size + ' · ' + filtered.length + '/' + reactions.length;
    gridEl.innerHTML = '';
    if (filtered.length === 0) {
      const emp = document.createElement('div');
      emp.className = 'qr-reaction-empty';
      emp.textContent = 'Реакции не найдены';
      gridEl.appendChild(emp);
      return;
    }
    filtered.forEach((r) => {
      const idStr = String(r.id);
      const isSelected = idStr === String(settings.reactionId);
      const isFav = favSet.has(idStr);
      const label = formatReactionLabel(r);

      const tile = document.createElement('div');
      tile.className = 'qr-reaction-tile';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'qr-reaction-item' + (isSelected ? ' is-selected' : '') + (isFav ? ' is-favorite' : '');
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      btn.title = label + ' (ID ' + r.id + ')';
      btn.setAttribute('aria-label', btn.title);
      if (r.url) {
        const img = document.createElement('img');
        img.src = r.url;
        img.alt = r.uc || label;
        img.loading = 'lazy';
        btn.appendChild(img);
      } else {
        const sp = document.createElement('span');
        sp.textContent = r.uc || label;
        btn.appendChild(sp);
      }
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        opts.onSelectReaction(idStr);
      });

      const starBtn = document.createElement('button');
      starBtn.type = 'button';
      starBtn.className = 'qr-reaction-star' + (isFav ? ' is-active' : '');
      starBtn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
      starBtn.textContent = isFav ? '★' : '☆';
      starBtn.title = isFav ? 'Убрать из избранных' : 'Добавить в избранные';
      starBtn.setAttribute('aria-label', starBtn.title + ': ' + label);
      starBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        opts.onToggleFavorite(idStr);
      });

      tile.append(btn, starBtn);
      gridEl.appendChild(tile);
    });
  };

  searchInput.addEventListener('input', () => {
    opts.onSearchChange(searchInput.value);
    renderGrid();
  });

  renderGrid();
  card.append(head, searchLabel, searchInput, gridEl);
  return { card, searchInput, gridEl };
}
