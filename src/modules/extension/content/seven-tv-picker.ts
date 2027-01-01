// @ts-nocheck
// Пикер 7TV в редакторе и поиск по публичному каталогу.
// Часть общей области видимости content-скрипта. Порядок файлов задаёт bundles.json.

const sevenTvControlsSelector = '.TextEditor-controls';
const sevenTvPickerId = 'forumplus-7tv-picker';
const sevenTvSearchDelayMs = 300;
const sevenTvFavoritesKey = 'fpp_7tv_favorites';

function readSevenTvFavorites(value: unknown): Map<string, string> {
  return new Map(core.normalizeSevenTvFavorites(value).map(item => [item.id, item.name]));
}

// Импорт и звёздочки из разных вкладок изменяют один список под общей блокировкой.
function updateSevenTvFavorites(...args: Parameters<typeof writeSevenTvFavorites>) {
  return trackBackupWrite(writeSevenTvFavorites(...args));
}

async function writeSevenTvFavorites(
  change: (items: Map<string, string>) => void,
  persist: (favorites: SevenTvEmote[], data: Record<string, unknown>, hasLock: () => boolean) => Promise<boolean> =
    favorites => safeStorageSet({ [sevenTvFavoritesKey]: favorites }, 'local'),
  extraKeys: string[] = []
) {
  // В Firefox Web Locks может отклонить Promise контентного скрипта ещё до
  // завершения записи. Держим порт общей очереди до подтверждения хранилища.
  let port: chrome.runtime.Port | undefined;
  let disconnected = false;
  try {
    port = chrome.runtime.connect({ name: 'FP_EDIT_7TV_FAVORITES' });
    const ready = await new Promise<boolean>(resolve => {
      port.onMessage.addListener(value => resolve(value === true));
      port.onDisconnect.addListener(() => {
        disconnected = true;
        void chrome.runtime.lastError;
        resolve(false);
      });
    });
    if (!ready) return false;
    const data = await safeStorageGet([sevenTvFavoritesKey, ...extraKeys], 'local');
    if (!data || disconnected) return false;
    const items = readSevenTvFavorites(data[sevenTvFavoritesKey]);
    change(items);
    return await persist(Array.from(items, ([id, name]) => ({ id, name })), data, () => !disconnected);
  } catch {
    return false;
  } finally {
    if (!disconnected) port?.disconnect();
  }
}

function getSevenTvComposerField(controls: Element): HTMLTextAreaElement | null {
  return controls.closest('.TextEditor')?.querySelector<HTMLTextAreaElement>('textarea') ?? null;
}

function insertSevenTvEmote(textarea: HTMLTextAreaElement, emote: SevenTvEmote) {
  const { selectionStart: start, selectionEnd: end, value } = textarea;
  const prefix = start && /\S/.test(value[start - 1]) ? ' ' : '';
  const suffix = end < value.length && /\S/.test(value[end]) ? ' ' : '';
  // Имя не уникально. Экранируем также знаки разметки Flarum и разделитель ~.
  const label = encodeURIComponent(emote.name).replace(/[.!'()*_~]/g, ch =>
    '%' + ch.charCodeAt(0).toString(16).toUpperCase());
  const code = ':7tv~' + emote.id + '~' + label + ':';
  textarea.focus({ preventScroll: true });
  if (document.activeElement !== textarea) return false;
  textarea.setSelectionRange(start, end);
  // Одна нативная операция сохраняет Undo/Redo и сама вызывает input у Flarum.
  return document.execCommand('insertText', false, prefix + code + suffix);
}

function createSevenTvPicker(load: () => Promise<void>, getCatalog: () => SevenTvCatalog | null) {
  const panel = document.createElement('div');
  panel.id = sevenTvPickerId;
  panel.dataset.fppPluginNode = 'seven-tv';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Смайлы 7TV');
  const search = document.createElement('input');
  search.className = 'FormControl';
  search.type = 'search';
  search.placeholder = 'Поиск по каталогу 7TV';
  search.maxLength = 100;
  search.setAttribute('aria-label', search.placeholder);
  const status = document.createElement('div');
  status.className = 'fp-7tv-status';
  status.setAttribute('role', 'status');
  const grid = document.createElement('div');
  grid.className = 'fp-7tv-grid';
  const more = document.createElement('button');
  more.className = 'Button';
  more.type = 'button';
  more.textContent = 'Показать ещё';
  more.hidden = true;
  const tabs = document.createElement('div');
  tabs.className = 'fp-7tv-tabs';
  const all = document.createElement('button');
  const saved = document.createElement('button');
  all.type = saved.type = 'button';
  all.textContent = 'Каталог';
  saved.textContent = '★ Избранное';
  tabs.append(all, saved);
  const header = document.createElement('div');
  header.className = 'fp-7tv-header';
  header.append(tabs, search);
  panel.append(header, status, grid, more);

  let favorites = new Map<string, string>();
  let showingFavorites = false;
  const favoritePageSize = 100;
  let favoriteLimit = favoritePageSize;

  function updateStar(star: HTMLButtonElement, emote: SevenTvEmote) {
    const active = favorites.has(emote.id);
    star.textContent = active ? '★' : '☆';
    star.title = (active ? 'Убрать из избранного · ' : 'В избранное · ') + emote.name;
    star.setAttribute('aria-label', star.title);
    star.setAttribute('aria-pressed', String(active));
  }

  function syncFavorites(value: unknown) {
    favorites = readSevenTvFavorites(value);
    if (panel.hidden) return;
    if (showingFavorites) renderLocalItems();
    else grid.querySelectorAll('.fp-7tv-star').forEach(star => updateStar(star, choices.get(star)));
  }

  function onFavoritesChanged(changes, area) {
    if (area === 'local' && changes[sevenTvFavoritesKey]) syncFavorites(changes[sevenTvFavoritesKey].newValue);
  }
  if (getExtensionStorage('local')) chrome.storage.onChanged.addListener(onFavoritesChanged);

  async function toggleFavorite(emote: SevenTvEmote) {
    const ok = await updateSevenTvFavorites(items => {
      if (!items.delete(emote.id)) items.set(emote.id, emote.name);
    });
    if (!ok) showStatus('Не удалось сохранить избранное.');
  }

  let anchor: HTMLButtonElement | null = null;
  let field: HTMLTextAreaElement | null = null;
  let opening = 0;
  let searchTimer: number | undefined;
  let searchVersion = 0;
  let nextPage = 0;
  let online = false;
  let showingSearchResults = false;
  const choices = new WeakMap<HTMLButtonElement, SevenTvEmote>();
  const displayedIds = new Set<string>();

  function position() {
    if (!anchor) return;
    const { left, top, bottom } = anchor.getBoundingClientRect();
    const viewport = window.visualViewport;
    const viewLeft = viewport?.offsetLeft ?? 0;
    const viewTop = viewport?.offsetTop ?? 0;
    const viewWidth = viewport?.width ?? window.innerWidth;
    const viewHeight = viewport?.height ?? window.innerHeight;
    const viewRight = viewLeft + viewWidth;
    const viewBottom = viewTop + viewHeight;
    // В альбомном Firefox над Gboard бывает всего 58 px. Все элементы в одну строку.
    const strip = viewWidth >= 500 && viewHeight < 145;
    const inset = strip ? Math.min(4, Math.max(0, (viewHeight - 44) / 2)) : 8;
    const roomAbove = top - viewTop - 2 * inset;
    const roomBelow = viewBottom - bottom - 2 * inset;
    const above = roomAbove > roomBelow;
    // Если рядом с кнопкой не помещаются поиск, ряд смайлов и пагинация,
    // разрешаем каталогу перекрыть кнопку, оставаясь над клавиатурой.
    const available = Math.max(0, viewBottom - viewTop - 2 * inset);
    const room = Math.min(available, Math.max(roomAbove, roomBelow));
    const compact = room < 210;
    panel.toggleAttribute('data-compact', compact);
    panel.toggleAttribute('data-strip', strip);
    const height = Math.min(290, compact ? available : room);
    panel.style.maxHeight = height + 'px';
    panel.style.maxWidth = Math.max(0, viewRight - viewLeft - 2 * inset) + 'px';
    panel.style.left = Math.max(viewLeft + inset, Math.min(left, viewRight - panel.offsetWidth - inset)) + 'px';
    const panelHeight = panel.offsetHeight;
    const preferred = above ? top - panelHeight - inset : bottom + inset;
    panel.style.top = Math.max(viewTop + inset, Math.min(preferred, viewBottom - panelHeight - inset)) + 'px';
  }

  function close(restoreFocus = false) {
    opening += 1;
    searchVersion += 1;
    window.clearTimeout(searchTimer);
    if (anchor) {
      anchor.setAttribute('aria-expanded', 'false');
      if (restoreFocus && anchor.isConnected) anchor.focus({ preventScroll: true });
    }
    anchor = null;
    field = null;
    panel.hidden = true;
  }

  function showStatus(message: string) {
    status.hidden = !message;
    status.textContent = message;
  }

  function createEmoteCell(emote: SevenTvEmote) {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = emote.name;
    button.append(createSevenTvEmoteImage(emote.name, emote.id));
    choices.set(button, emote);
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'fp-7tv-star';
    choices.set(star, emote);
    updateStar(star, emote);
    const cell = document.createElement('div');
    cell.append(button, star);
    return cell;
  }

  function renderItems(items: SevenTvEmote[], append = false) {
    if (!append) {
      grid.replaceChildren();
      displayedIds.clear();
    }
    const buttons = [];
    for (const emote of items) {
      if (displayedIds.has(emote.id)) continue;
      displayedIds.add(emote.id);
      buttons.push(createEmoteCell(emote));
    }
    grid.append(...buttons);
  }

  function renderFavorites(query: string) {
    const scrollTop = grid.scrollTop;
    const visible = new Map<string, string>();
    more.hidden = true;
    for (const [id, name] of favorites) {
      if (query && !name.toLowerCase().includes(query)) continue;
      if (visible.size === favoriteLimit) {
        more.hidden = false;
        break;
      }
      visible.set(id, name);
    }

    // Удаляем пропавшие ячейки до сверки порядка, чтобы снятие звезды
    // не сдвигало остальные узлы DOM и не перезапускало загрузку картинок.
    const cells = new Map<string, Element>();
    for (const cell of Array.from(grid.children)) {
      const emote = choices.get(cell.firstElementChild);
      if (visible.get(emote.id) === emote.name) cells.set(emote.id, cell);
      else cell.remove();
    }
    let cursor = grid.firstElementChild;
    for (const [id, name] of visible) {
      const cell = cells.get(id) ?? createEmoteCell({ id, name });
      if (cell !== cursor) grid.insertBefore(cell, cursor);
      cursor = cell.nextElementSibling;
    }
    showStatus(visible.size ? '' : query ? 'В избранном ничего не найдено.' : 'Нажмите ☆ на смайле в каталоге, чтобы добавить его сюда.');
    position();
    grid.scrollTop = scrollTop;
  }

  function renderLocalItems() {
    showingSearchResults = false;
    const query = search.value.trim().toLowerCase();
    if (showingFavorites) return renderFavorites(query);
    const matches = [...(getCatalog() ?? [])]
      .filter(([name]) => name.toLowerCase().includes(query))
      .map(([name, id]) => ({ name, id }));
    renderItems(matches);
    if (!online) showStatus(matches.length ? '' : query ? 'Поиск в каталоге 7TV…' : 'Введите имя смайла для поиска в 7TV.');
    position();
  }

  function refreshCatalog() {
    // Пока поиск идёт или недоступен, под его статусом остаются локальные совпадения.
    if (panel.hidden || showingFavorites || showingSearchResults) return;
    const scrollTop = grid.scrollTop;
    renderLocalItems();
    grid.scrollTop = scrollTop;
  }

  async function searchOnline(page: number) {
    const version = ++searchVersion;
    online = true;
    more.hidden = true;
    showStatus('Поиск в каталоге 7TV…');
    position();

    let result: SevenTvSearchPage | { retryAt: number } | null = null;
    const started = sevenTvMessageTime();
    try {
      result = await chrome.runtime.sendMessage({
        type: 'FP_SEARCH_7TV_EMOTES', query: search.value.trim(), page,
      });
    } catch { /* The extension may have been reloaded. */ }
    if (version !== searchVersion) return;
    if (result && 'retryAt' in result) {
      if (page === 1) renderLocalItems();
      const seconds = Math.max(1, Math.ceil(sevenTvWaitMs(result, started) / 1000));
      showStatus('7TV ограничил запросы. Повторите через ' + seconds + ' с.');
      more.hidden = page === 1;
      position();
      return;
    }
    if (result) {
      showingSearchResults = true;
      renderItems(result.items, page > 1);
      showStatus(displayedIds.size ? '' : 'Смайлы не найдены.');
    } else {
      if (page === 1) renderLocalItems();
      showStatus('Поиск 7TV недоступен. Попробуйте ещё раз.');
    }
    nextPage = result ? page + 1 : page;
    more.hidden = result ? !result.hasMore : page === 1;
    position();
  }

  async function toggle(button: HTMLButtonElement, textarea: HTMLTextAreaElement, event: MouseEvent) {
    if (anchor === button) {
      close();
      return;
    }
    close();
    const request = opening;
    anchor = button;
    field = textarea;
    anchor.setAttribute('aria-expanded', 'true');
    setSection(false);
    const initialFavorites = favorites;
    void safeStorageGet([sevenTvFavoritesKey], 'local').then(data => {
      if (opening === request && favorites === initialFavorites && data) syncFavorites(data[sevenTvFavoritesKey]);
    });
    online = false;
    showingSearchResults = false;
    more.hidden = true;
    panel.hidden = false;
    if (getCatalog()) {
      renderLocalItems();
    } else {
      renderItems([]);
      showStatus('Загрузка глобальных смайлов…');
      position();
    }
    if (shouldFocusSearch(event)) search.focus({ preventScroll: true });
    await load();
    // Новый набор уже показан из readGlobalSet. Снимаем индикатор при ошибке первой загрузки.
    if (opening === request && !getCatalog()) refreshCatalog();
  }

  function mount(controls: Element) {
    if (!getSevenTvComposerField(controls) || controls.querySelector('.fp-7tv-trigger')) return;
    const item = document.createElement(controls.matches('ul, ol') ? 'li' : 'span');
    item.className = 'fp-7tv-control';
    item.dataset.fppPluginNode = 'seven-tv';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'fp-7tv-trigger';
    button.textContent = '7TV';
    button.title = 'Смайлы 7TV';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', sevenTvPickerId);
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('mousedown', (event) => event.preventDefault());
    item.append(button);
    controls.append(item);
  }

  function onClick(event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    const trigger = event.target.closest<HTMLButtonElement>('.fp-7tv-trigger');
    const controls = trigger?.closest(sevenTvControlsSelector);
    const textarea = controls && getSevenTvComposerField(controls);
    if (trigger && textarea) {
      void toggle(trigger, textarea, event);
      return;
    }
    if (!panel.contains(event.target)) close();
  }

  function onEscape(event: KeyboardEvent) {
    if (!anchor || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
  }

  grid.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button');
    const emote = button && choices.get(button);
    if (!emote || !field?.isConnected) return;
    if (button.classList.contains('fp-7tv-star')) {
      void toggleFavorite(emote);
      return;
    }
    if (insertSevenTvEmote(field, emote)) close();
    else showStatus('Не удалось вставить смайл. Вернитесь в редактор и повторите попытку.');
  });
  function scheduleSearch() {
    searchVersion += 1;
    window.clearTimeout(searchTimer);
    online = false;
    more.hidden = true;
    favoriteLimit = favoritePageSize;
    grid.scrollTop = 0;
    renderLocalItems();
    if (!showingFavorites && search.value.trim()) searchTimer = window.setTimeout(() => { void searchOnline(1); }, sevenTvSearchDelayMs);
  }
  function setSection(showSaved: boolean) {
    showingFavorites = showSaved;
    all.setAttribute('aria-pressed', String(!showSaved));
    saved.setAttribute('aria-pressed', String(showSaved));
    search.value = '';
    search.placeholder = showSaved ? 'Поиск в избранном' : 'Поиск по каталогу 7TV';
    search.setAttribute('aria-label', search.placeholder);
  }
  tabs.addEventListener('click', event => {
    if (event.target !== all && event.target !== saved) return;
    setSection(event.target === saved);
    scheduleSearch();
    if (shouldFocusSearch(event)) search.focus({ preventScroll: true });
  });
  search.addEventListener('input', (event) => {
    if ((event as InputEvent).isComposing) {
      searchVersion += 1;
      window.clearTimeout(searchTimer);
      more.hidden = true;
    } else {
      scheduleSearch();
    }
  });
  search.addEventListener('compositionend', scheduleSearch);
  search.addEventListener('keydown', (event) => {
    if (showingFavorites || event.key !== 'Enter' || event.isComposing || !search.value.trim()) return;
    event.preventDefault();
    window.clearTimeout(searchTimer);
    void searchOnline(1);
  });
  more.addEventListener('click', () => {
    if (showingFavorites) {
      favoriteLimit += favoritePageSize;
      renderLocalItems();
    } else {
      void searchOnline(nextPage);
    }
  });
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onEscape, true);
  window.addEventListener('resize', position);
  window.addEventListener('scroll', position, true);
  window.visualViewport?.addEventListener('resize', position);
  window.visualViewport?.addEventListener('scroll', position);
  document.body.append(panel);

  return {
    mount,
    refreshCatalog,
    destroy() {
      close();
      if (getExtensionStorage('local')) chrome.storage.onChanged.removeListener(onFavoritesChanged);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onEscape, true);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
      window.visualViewport?.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('scroll', position);
      panel.remove();
      document.querySelectorAll('.fp-7tv-control[data-fpp-plugin-node="seven-tv"]').forEach(el => el.remove());
    },
    sync() {
      if (anchor && (!anchor.isConnected || !field?.isConnected || !anchor.getClientRects().length)) close();
    },
  };
}
