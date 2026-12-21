// @ts-nocheck
// Пикер 7TV в редакторе и поиск по публичному каталогу.
// Часть общей области видимости content-скрипта. Порядок файлов задаёт bundles.json.

const sevenTvControlsSelector = '.TextEditor-controls';
const sevenTvPickerId = 'forumplus-7tv-picker';
const sevenTvSearchDelayMs = 300;

function getSevenTvComposerField(controls: Element): HTMLTextAreaElement | null {
  return controls.closest('.TextEditor')?.querySelector<HTMLTextAreaElement>('textarea') ?? null;
}

function createSevenTvPicker(load: () => Promise<SevenTvCatalog | null>, remember: (emote: SevenTvEmote) => void) {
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
  panel.append(search, status, grid, more);

  let anchor: HTMLButtonElement | null = null;
  let field: HTMLTextAreaElement | null = null;
  let catalog: SevenTvCatalog | null = null;
  let opening = 0;
  let searchTimer: number | undefined;
  let searchVersion = 0;
  let nextPage = 0;
  let online = false;
  const choices = new WeakMap<HTMLButtonElement, SevenTvEmote>();
  const displayedIds = new Set<string>();

  function position() {
    if (!anchor) return;
    const { left, top, bottom } = anchor.getBoundingClientRect();
    const inset = 8;
    const viewport = window.visualViewport;
    const viewLeft = viewport?.offsetLeft ?? 0;
    const viewTop = viewport?.offsetTop ?? 0;
    const viewRight = viewLeft + (viewport?.width ?? window.innerWidth);
    const viewBottom = viewTop + (viewport?.height ?? window.innerHeight);
    const roomAbove = top - viewTop - 2 * inset;
    const roomBelow = viewBottom - bottom - 2 * inset;
    const above = roomAbove > roomBelow;
    const height = Math.min(290, Math.max(100, above ? roomAbove : roomBelow));
    panel.style.maxHeight = height + 'px';
    panel.style.maxWidth = Math.max(0, viewRight - viewLeft - 2 * inset) + 'px';
    panel.style.left = Math.max(viewLeft + inset, Math.min(left, viewRight - panel.offsetWidth - inset)) + 'px';
    panel.style.top = Math.max(viewTop + inset, above ? top - panel.offsetHeight - inset : bottom + inset) + 'px';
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

  function renderItems(items: SevenTvEmote[], append = false) {
    if (!append) {
      grid.replaceChildren();
      displayedIds.clear();
    }
    const buttons = [];
    for (const emote of items) {
      if (displayedIds.has(emote.id)) continue;
      displayedIds.add(emote.id);
      const button = document.createElement('button');
      button.type = 'button';
      button.title = emote.name;
      button.append(createSevenTvEmoteImage(emote.name, emote.id));
      choices.set(button, emote);
      buttons.push(button);
    }
    grid.append(...buttons);
  }

  function renderGlobals() {
    const query = search.value.trim().toLowerCase();
    const matches = [...(catalog ?? [])]
      .filter(([name]) => name.toLowerCase().includes(query))
      .map(([name, id]) => ({ name, id }));
    renderItems(matches);
    showStatus(matches.length ? '' : query ? 'Поиск в каталоге 7TV…' : 'Введите имя смайла для поиска в 7TV.');
    position();
  }

  async function searchOnline(page: number) {
    const version = ++searchVersion;
    online = true;
    more.hidden = true;
    showStatus('Поиск в каталоге 7TV…');
    position();

    let result: SevenTvSearchPage | null = null;
    try {
      result = await chrome.runtime.sendMessage({
        type: 'FP_SEARCH_7TV_EMOTES', query: search.value.trim(), page,
      });
    } catch { /* The extension may have been reloaded. */ }
    if (version !== searchVersion) return;
    if (result) {
      renderItems(result.items, page > 1);
      showStatus(displayedIds.size ? '' : 'Смайлы не найдены.');
    } else {
      if (page === 1) renderGlobals();
      showStatus('Поиск 7TV недоступен. Попробуйте ещё раз.');
    }
    nextPage = result ? page + 1 : page;
    more.hidden = result ? !result.hasMore : page === 1;
    position();
  }

  async function toggle(button: HTMLButtonElement, textarea: HTMLTextAreaElement) {
    if (anchor === button) {
      close();
      return;
    }
    close();
    const request = opening;
    anchor = button;
    field = textarea;
    anchor.setAttribute('aria-expanded', 'true');
    search.value = '';
    online = false;
    more.hidden = true;
    panel.hidden = false;
    if (catalog) {
      renderGlobals();
    } else {
      renderItems([]);
      showStatus('Загрузка глобальных смайлов…');
      position();
    }
    search.focus({ preventScroll: true });
    const loaded = await load();
    if (opening !== request) return;
    catalog = loaded;
    if (!online) renderGlobals();
  }

  function mount(controls: Element) {
    if (!getSevenTvComposerField(controls) || controls.querySelector('.fp-7tv-trigger')) return;
    const item = document.createElement(controls.matches('ul, ol') ? 'li' : 'span');
    item.className = 'fp-7tv-control';
    item.dataset.fppPluginNode = 'seven-tv';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'Button Button--icon fp-7tv-trigger';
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
      void toggle(trigger, textarea);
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
    const textarea = field;
    const { selectionStart: start, selectionEnd: end, value } = textarea;
    const prefix = start && /\S/.test(value[start - 1]) ? ' ' : '';
    const suffix = end < value.length && /\S/.test(value[end]) ? ' ' : '';
    close();
    textarea.focus({ preventScroll: true });
    textarea.setRangeText(prefix + ':' + emote.name + ':' + suffix, start, end, 'end');
    remember(emote);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
  function scheduleSearch() {
    searchVersion += 1;
    window.clearTimeout(searchTimer);
    online = false;
    more.hidden = true;
    renderGlobals();
    if (search.value.trim()) searchTimer = window.setTimeout(() => { void searchOnline(1); }, sevenTvSearchDelayMs);
  }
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
    if (event.key !== 'Enter' || event.isComposing || !search.value.trim()) return;
    event.preventDefault();
    window.clearTimeout(searchTimer);
    void searchOnline(1);
  });
  more.addEventListener('click', () => { void searchOnline(nextPage); });
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onEscape, true);
  window.addEventListener('resize', position);
  window.addEventListener('scroll', position, true);
  window.visualViewport?.addEventListener('resize', position);
  window.visualViewport?.addEventListener('scroll', position);
  document.body.append(panel);

  return {
    mount,
    sync() {
      if (anchor && (!anchor.isConnected || !field?.isConnected || !anchor.getClientRects().length)) close();
    },
  };
}
