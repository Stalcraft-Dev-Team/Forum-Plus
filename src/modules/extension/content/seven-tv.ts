// @ts-nocheck
// Подключение 7TV к композитору, постам и фоновому кэшу.
// Часть общей области видимости content-скрипта. Порядок файлов задаёт bundles.json.

const sevenTvToolbar = '.TextEditor-controls';
const sevenTvKnownNamesKey = 'fpp_mod_seven-tv_knownNames';
const sevenTvGlobalEmotesKey = 'fpp_mod_seven-tv_globalEmotes';
const sevenTvContentSelector = '.Post-body, .Post-preview, [data-fp-composer-preview]';
let sevenTvSession: ReturnType<typeof startSevenTv> = null;

function syncSevenTvState() {
  if (isForumPlusActive()) {
    sevenTvSession ??= startSevenTv();
  } else if (sevenTvSession) {
    sevenTvSession.destroy();
    sevenTvSession = null;
  }
}

function isSevenTvEmoteId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z\d]{24,26}$/i.test(value);
}

function readSevenTvKnownNames(value: unknown): SevenTvCatalog {
  const names: SevenTvCatalog = new Map();
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry?.name === 'string' && /^[^\s:]{1,100}$/u.test(entry.name) &&
          isSevenTvEmoteId(entry.id)) {
        names.set(entry.name, entry.id);
      }
    }
  }
  return names;
}

function collectSevenTvElements(root: Element, selector: string, matches: Set<Element>) {
  if (root.matches(selector)) matches.add(root);
  root.querySelectorAll(selector).forEach((element) => matches.add(element));
}

function startSevenTv() {
  if (!isForumPlusActive() || !document.body || typeof document.createTreeWalker !== 'function') return null;
  let stopped = false;
  let timestamp: number | undefined;
  let catalog: SevenTvCatalog | null = null;
  let cacheReady = false;
  const knownNames: SevenTvCatalog = new Map();
  const pending = new Map<string, Set<Element>>();
  const retryAt = new Map<string, number>();
  let request: Promise<SevenTvCatalog | null> | null = null;

  const getId = (name: string) => knownNames.get(name) ?? catalog?.get(name);
  const renderPost = createSevenTvPostRenderer(getId, (name, body) => {
    if (stopped || !cacheReady || (retryAt.get(name) ?? 0) > Date.now()) return;
    const current = pending.get(name);
    if (current) {
      current.add(body);
      return;
    }
    const waiting = new Set([body]);
    pending.set(name, waiting);
    void Promise.resolve()
      .then(() => stopped ? null : chrome.runtime.sendMessage({ type: 'FP_RESOLVE_7TV_EMOTE', name }))
      .catch(() => null)
      .then((id: unknown) => {
        if (stopped) return;
        pending.delete(name);
        if (isSevenTvEmoteId(id) && !knownNames.has(name)) knownNames.set(name, id);
        if (getId(name)) {
          retryAt.delete(name);
          waiting.forEach(renderPost);
        } else {
          const oldest = retryAt.keys().next().value;
          if (retryAt.size >= 1024 && oldest !== undefined) retryAt.delete(oldest);
          retryAt.set(name, Date.now() + 60_000);
        }
      });
  });

  function renderLoadedPosts() {
    document.querySelectorAll(sevenTvContentSelector).forEach(renderPost);
  }

  function remember({ name, id }: SevenTvEmote) {
    const previous = getId(name);
    knownNames.set(name, id);
    if (previous && previous !== id) {
      document.querySelectorAll<HTMLElement>('.fp-7tv-text[data-emote-name]').forEach((span) => {
        if (span.dataset.emoteName === name) span.replaceChildren(createSevenTvZoomButton(name, id));
      });
    }
  }

  function readGlobalSet(data: unknown) {
    if (!data || typeof data !== 'object' || !('timestamp' in data) || typeof data.timestamp !== 'number' ||
        !Number.isFinite(data.timestamp) || (timestamp !== undefined && data.timestamp <= timestamp) ||
        !('emotes' in data) || !data.emotes || typeof data.emotes !== 'object' || Array.isArray(data.emotes)) return;
    catalog = new Map(Object.entries(data.emotes)
      .filter((entry): entry is [string, string] => /^[^\s:]{1,100}$/u.test(entry[0]) && isSevenTvEmoteId(entry[1])));
    timestamp = data.timestamp;
  }

  let receivedNamesChange = false;
  function onNamesChanged(changes, area) {
    const change = changes[sevenTvKnownNamesKey];
    if (stopped || area !== 'local' || !change) return;
    receivedNamesChange = true;
    const affected = new Set<Element>();
    let renderMisses = false;
    for (const [name, id] of readSevenTvKnownNames(change.newValue)) {
      if (knownNames.get(name) === id) continue;
      remember({ name, id });
      pending.get(name)?.forEach((body) => affected.add(body));
      if (retryAt.delete(name)) renderMisses = true;
    }
    if (renderMisses) renderLoadedPosts();
    else affected.forEach(renderPost);
  }
  if (getExtensionStorage('local')) chrome.storage.onChanged.addListener(onNamesChanged);
  void safeStorageGet([sevenTvKnownNamesKey, sevenTvGlobalEmotesKey], 'local').then((stored) => {
    if (stopped) return;
    if (!receivedNamesChange) {
      for (const [name, id] of readSevenTvKnownNames(stored?.[sevenTvKnownNamesKey])) remember({ name, id });
    }
    readGlobalSet(stored?.[sevenTvGlobalEmotesKey]);
    cacheReady = true;
    renderLoadedPosts();
  });

  async function loadCatalog() {
    try {
      const data = await chrome.runtime.sendMessage({ type: 'FP_GET_7TV_GLOBAL_EMOTES' });
      if (stopped) return null;
      readGlobalSet(data);
      renderLoadedPosts();
    } catch {
      // The extension context can disappear while a forum tab stays open.
    }
    return catalog;
  }

  function load() {
    request ??= loadCatalog().finally(() => { request = null; });
    return request;
  }

  const picker = createSevenTvPicker(load, (emote) => {
    remember(emote);
    renderLoadedPosts();
    void Promise.resolve()
      .then(() => chrome.runtime.sendMessage({ type: 'FP_REMEMBER_7TV_EMOTE', ...emote }))
      .catch(() => {});
  });
  document.querySelectorAll(sevenTvToolbar).forEach(picker.mount);
  const posts = new Set<Element>();
  const tools = new Set<Element>();
  let frame = 0;
  let recheckPicker = false;
  void load();

  function sync(mutations: MutationRecord[]) {
    for (const mutation of mutations) {
      const target = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
      if (!target || target.closest('[data-fpp-plugin-node]')) continue;
      if (mutation.type === 'attributes' && (mutation.attributeName !== 'class' || !target.matches('.Composer'))) continue;
      const post = target.closest(sevenTvContentSelector);
      if (post) posts.add(post);
      if (mutation.type === 'characterData') continue;
      const editor = target.closest('.TextEditor, .Composer');
      if (editor) collectSevenTvElements(editor, sevenTvToolbar, tools);
      if (mutation.removedNodes.length || editor) recheckPicker = true;

      mutation.addedNodes.forEach((node) => {
        if (!(node instanceof Element) || node.hasAttribute('data-fpp-plugin-node')) return;
        collectSevenTvElements(node, sevenTvContentSelector, posts);
        collectSevenTvElements(node, sevenTvToolbar, tools);
      });
    }
    if (frame || (!posts.size && !tools.size && !recheckPicker)) return;
    frame = window.requestAnimationFrame(() => {
      frame = 0;
      if (recheckPicker) picker.sync();
      recheckPicker = false;
      posts.forEach(renderPost);
      tools.forEach(picker.mount);
      posts.clear();
      tools.clear();
    });
  }

  function destroy() {
    stopped = true;
    if (frame) window.cancelAnimationFrame(frame);
    if (getExtensionStorage('local')) chrome.storage.onChanged.removeListener(onNamesChanged);
    pending.clear();
    picker.destroy();
    document.getElementById('fp-7tv-intro')?.close();
    document.querySelectorAll('.fp-7tv-text[data-fpp-plugin-node="seven-tv"]').forEach(span => {
      const original = sevenTvOriginals.get(span);
      if (original) span.replaceWith(original);
    });
  }

  return { sync, destroy };
}
