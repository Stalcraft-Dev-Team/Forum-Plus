// @ts-nocheck
// Подключение 7TV к композитору, постам и фоновому кэшу.
// Часть общей области видимости content-скрипта. Порядок файлов задаёт bundles.json.

const sevenTvToolbar = '.TextEditor-controls';
const sevenTvKnownNamesKey = 'fpp_mod_seven-tv_knownNames';
const sevenTvGlobalEmotesKey = 'fpp_mod_seven-tv_globalEmotes';
const sevenTvContentSelector = '.Post-body, .Post-preview, [data-fp-composer-preview]';
let sevenTvSession: ReturnType<typeof startSevenTv> = null;

function syncSevenTvState() {
  const active = isForumPlusActive();
  if (!active) document.getElementById('fp-7tv-intro')?.close();
  if (active && settings.ui.sevenTvEnabled) {
    sevenTvSession ??= startSevenTv();
    if (sevenTvSession) syncSevenTvZoomState();
  } else if (sevenTvSession) {
    sevenTvSession.destroy();
    sevenTvSession = null;
  }
  if ((!sevenTvSession || settings.ui.mediaLightboxEnabled === false) && typeof closeSevenTvMediaHook === 'function') {
    closeSevenTvMediaHook();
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

function sevenTvMessageTime() {
  const wall = Date.now();
  const mono = Number.isFinite(globalThis.performance?.timeOrigin)
    ? Math.floor(performance.timeOrigin + performance.now()) : wall;
  return { wall, mono };
}

function sevenTvWaitMs(result: { retryAt: number; retryAfterMs?: number; retryUntil?: number; retryAtRequest?: number }, started: ReturnType<typeof sevenTvMessageTime>) {
  const now = sevenTvMessageTime();
  const remaining = result.retryAfterMs;
  const wallLeft = result.retryAt - now.wall;
  const left = Number.isSafeInteger(result.retryUntil) ? result.retryUntil - now.mono : wallLeft;
  if (!Number.isSafeInteger(remaining)) return Math.max(0, left);
  // Пока системные часы шли ровно, они общие для вкладки и фона. Разницу
  // timeOrigin иначе можно принять за часть времени доставки долгого запроса.
  const elapsed = Math.max(0, now.mono - started.mono);
  const earliestDelay = remaining - elapsed;
  const wallElapsed = now.wall - started.wall;
  const elapsedSkew = Math.abs(wallElapsed - elapsed);
  const wallEarliestDelay = remaining - wallElapsed;
  const wallComparable = elapsedSkew <= 100 && wallLeft <= remaining;
  // При переводе часов абсолютный срок фона и timeOrigin вкладки могут
  // расходиться одновременно. Вычитаем только длительность по таймеру
  // вкладки из срока, рассчитанного фоном по часам в начале сообщения.
  if (Number.isSafeInteger(result.retryAtRequest)) {
    const requestLeft = result.retryAtRequest - started.wall - elapsed;
    // Сдвиг мог произойти ещё до получения запроса фоном. Не используем
    // срок, который противоречит длительности ожидания даже с округлением.
    if (requestLeft >= earliestDelay - 100 && requestLeft <= remaining + 100) {
      // Начало запроса могло попасть перед границей округления, а конец
      // сразу после неё. В пределах погрешности ждём более позднего срока.
      const safeLeft = wallLeft - requestLeft <= 100 ? Math.max(requestLeft, wallLeft) : requestLeft;
      return Math.max(0, Math.min(remaining, safeLeft));
    }
  }
  // После небольшой поправки часов назад фон мог отправить ответ по системному
  // времени чуть раньше начала запроса. При разных timeOrigin монотонный срок
  // тоже ненадёжен. Берём системный остаток, но вычитаем не больше времени,
  // которое вкладка действительно ждала ответ по своему таймеру.
  if (wallComparable && wallLeft < wallEarliestDelay && wallLeft >= earliestDelay - 100) {
    return Math.max(0, earliestDelay, wallLeft);
  }
  // При разных timeOrigin монотонный срок может выглядеть допустимым,
  // хотя пауза уже истекла. Сначала сверяем системный срок с длительностью
  // по тем же часам, пока расхождение длительностей укладывается в округление.
  const wallFits = wallComparable && wallLeft >= wallEarliestDelay;
  if (wallFits && (elapsedSkew <= 1 || Math.abs(left - wallLeft) > 100)) return Math.max(0, wallLeft);
  // Поправка часов вперёд и округление таймера могут дать по 100 мс.
  // Неизвестно, какая часть сдвига пришлась на доставку после 429.
  // Оставляем запас на всю измеренную разницу, но не больше исходной паузы.
  if (wallElapsed - elapsed > 100 && elapsedSkew <= 200 &&
      wallLeft >= wallEarliestDelay && wallLeft <= remaining) {
    return Math.min(remaining, Math.max(0, wallLeft + elapsedSkew));
  }
  if (left <= remaining && left >= earliestDelay) return Math.max(0, left);
  if (wallFits || (wallLeft <= remaining && wallLeft >= earliestDelay)) return Math.max(0, wallLeft);
  // При большом переводе часов учитываем округление только монотонного срока.
  if (elapsedSkew > 100 && Number.isSafeInteger(result.retryUntil) &&
      left < earliestDelay && earliestDelay - left <= 100) {
    return Math.max(0, earliestDelay);
  }
  return remaining;
}

function startSevenTv() {
  if (!isForumPlusActive() || !settings.ui.sevenTvEnabled || !document.body || typeof document.createTreeWalker !== 'function') return null;
  let stopped = false;
  let timestamp: number | undefined;
  let catalog: SevenTvCatalog | null = null;
  let cacheReady = false;
  const knownNames: SevenTvCatalog = new Map();
  const pending = new Map<string, { waiting: Set<Element>; port: chrome.runtime.Port }>();
  const nextPages = new Map<string, number>();
  // Пропуски конкретного поста живут дольше минутного кэша во время длинной очереди.
  const missed = new WeakMap<Element, Set<string>>();
  const retryAt = new Map<string, { at: number; retry: boolean }>();
  const deferred = new Map<Element, Set<string>>();
  const posts = new Set<Element>();
  const editingPosts = new WeakSet<Element>();
  let resuming: Set<string> | null = null;
  let resumeTimer = 0;
  let resumeAt = 0;
  let pauseUntil = 0;
  let pauseRoundingMs = 0;
  let catalogRetry: 'waiting' | 'loading' | 'paused' | null = null;
  let catalogClockOffset = 0;
  let catalogFailures = 0;
  const catalogWaitNames = new Set<string>();
  let request: Promise<void> | null = null;
  const lookupNow = () => globalThis.performance?.now() ?? Date.now();

  // Готовые ID работают сразу. По сети ищем только рядом с экраном.
  let pageHidden = false;
  const postRoutes = new WeakMap<Element, { discussion: string; id: string | null }>();
  let nearby = new WeakMap<Element, boolean>();
  const viewport = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    if (stopped) return;
    for (const { target, isIntersecting } of entries) {
      // После смены темы может прийти уже запланированная запись старого наблюдателя.
      if (!nearby.has(target)) continue;
      if (isIntersecting && target.isConnected) {
        nearby.set(target, true);
        renderPost(target);
      } else {
        nearby.set(target, false);
        deferred.delete(target);
        missed.delete(target);
        for (const [name, job] of pending) {
          if (job.waiting.delete(target) && !job.waiting.size) {
            pending.delete(name);
            job.port.disconnect();
          }
        }
        resumeLookups();
        if (!target.isConnected) {
          nearby.delete(target);
          viewport.unobserve(target);
        }
      }
    }
  }, { rootMargin: '400px 0px' }) : null;

  function deferLookup(body: Element, name: string) {
    if (!body.isConnected) return;
    if (!deferred.has(body)) deferred.set(body, new Set());
    deferred.get(body).add(name);
  }

  function rememberPause(result: { retryAt: number }, delay: number) {
    const deadline = lookupNow() + delay;
    if (deadline > pauseUntil) {
      pauseUntil = deadline;
      // Округление performance.now() может завысить задержку. В системный
      // срок один раз проверяем таймер вкладки без обращения к фону.
      const difference = delay - (result.retryAt - Date.now());
      pauseRoundingMs = difference > 0 && difference <= 100 ? difference : 0;
    }
    return deadline;
  }

  // Перечитываем живой DOM только для отложенных имён. Иначе при длинной
  // очереди истечёт кэш промахов и поиск начнётся снова с первого слова.
  function resumeLookups(at = 0, minDelay = 0) {
    if (stopped || pageHidden || document.hidden || !cacheReady || pending.size >= 4) return;
    if (catalogRetry ? catalogRetry !== 'waiting' : !deferred.size) return;
    const deadline = Math.max(pauseUntil, at);
    if (resumeTimer && resumeAt <= deadline) return;
    window.clearTimeout(resumeTimer);
    resumeAt = deadline;
    const advance = deadline === pauseUntil ? pauseRoundingMs : 0;
    const scheduledAt = lookupNow();
    pauseRoundingMs = 0;
    resumeTimer = window.setTimeout(() => {
      resumeTimer = 0;
      if (stopped || pageHidden || document.hidden) return;
      const now = lookupNow();
      // При грубом округлении несколько коротких таймеров подряд могут
      // видеть одно и то же время. Не опрашиваем часы каждую миллисекунду.
      if (pauseUntil > now) return resumeLookups(0, now === scheduledAt ? 20 : 0);
      if (catalogRetry === 'waiting') {
        // Пока загружается глобальный набор, не подменяем его точным поиском.
        catalogRetry = 'loading';
        void load();
        return;
      }
      for (const [body, names] of Array.from(deferred)) {
        if (pending.size >= 4) break;
        deferred.delete(body);
        if (!body.isConnected || !body.matches(sevenTvContentSelector)) continue;
        resuming = names;
        try { renderPost(body); } finally { resuming = null; }
      }
    }, Math.min(2147483647, Math.max(minDelay, deadline - scheduledAt - advance)));
  }

  const getId = (name: string) => cacheReady ? catalog?.get(name) ?? knownNames.get(name) : undefined;
  const render = createSevenTvPostRenderer(getId, (name, body) => {
    if (stopped || !cacheReady || document.hidden) return;
    if (missed.get(body)?.has(name) || (resuming && !resuming.has(name))) return;
    if (viewport && !nearby.get(body)) {
      if (!nearby.has(body)) {
        nearby.set(body, false);
        viewport.observe(body);
      }
      return;
    }
    const current = pending.get(name);
    if (current) {
      current.waiting.add(body);
      return;
    }
    const failure = retryAt.get(name);
    if (failure && failure.at > lookupNow()) {
      if (failure.retry) {
        deferLookup(body, name);
        resumeLookups(failure.at);
      }
      return;
    }
    // В отличие от очереди DOM-узлов, имена переживают скрытие вкладки
    // и перерисовку постов. Только новый видимый код снимает остановку.
    if (catalogRetry) {
      if (catalogRetry === 'paused' && !request && !catalogWaitNames.has(name)) catalogRetry = 'waiting';
      catalogWaitNames.add(name);
    }
    if (catalogRetry || pending.size >= 4 || pauseUntil > lookupNow()) {
      deferLookup(body, name);
      resumeLookups();
      return;
    }
    const waiting = new Set([body]);
    const started = sevenTvMessageTime();
    let port: chrome.runtime.Port;
    function finish(id: unknown) {
      if (stopped || pending.get(name)?.waiting !== waiting) return;
      pending.delete(name);
      nextPages.delete(name);
      if (isSevenTvEmoteId(id) && !knownNames.has(name)) {
        knownNames.set(name, id);
        renderPreviews();
      }
      const paused = id && typeof id === 'object' && 'retryAt' in id && Number.isSafeInteger(id.retryAt);
      if (paused) rememberPause(id, sevenTvWaitMs(id, started));
      if (getId(name)) {
        retryAt.delete(name);
        waiting.forEach(renderPost);
      } else if (paused && !id.rateLimited) {
        // Запрос не отправляли: заняты локальные слоты или действует пауза другой вкладки.
        if (id.page === 2) nextPages.set(name, 2);
        waiting.forEach(post => deferLookup(post, name));
      } else {
        // При временной ошибке даём имени одну повторную попытку. Пустая
        // выдача и второй сбой завершают поиск для этих постов.
        const retry = !id?.missing && !failure?.retry;
        if (retry) {
          if (paused && id.page === 2) nextPages.set(name, 2);
          waiting.forEach(post => deferLookup(post, name));
        } else {
          for (const post of waiting) {
            if (!missed.has(post)) missed.set(post, new Set());
            missed.get(post).add(name);
          }
        }
        const oldest = retryAt.keys().next().value;
        if (retryAt.size >= 1024 && oldest !== undefined) retryAt.delete(oldest);
        retryAt.set(name, { at: paused && retry ? pauseUntil : lookupNow() + 60_000, retry });
      }
      resumeLookups();
    }
    try {
      port = chrome.runtime.connect({ name: 'FP_RESOLVE_7TV_EMOTE' });
      pending.set(name, { waiting, port });
      port.onMessage.addListener(result => {
        finish(result);
        port.disconnect();
      });
      port.onDisconnect.addListener(() => {
        void chrome.runtime.lastError;
        finish(null);
      });
      port.postMessage({ name, page: nextPages.get(name) ?? 1 });
    } catch {
      pending.delete(name);
      port?.disconnect();
      retryAt.set(name, { at: lookupNow() + 60_000, retry: false });
    }
  });

  function isCurrentPost(body: Element) {
    const item = body.closest('.PostStream-item');
    if (!item) return true; // Отдельное окно предпросмотра живёт и при смене темы.
    // До ответа Flarum старые посты продолжают жить в DOM. Определяем смену поста
    // и при переиспользовании того же узла Mithril по его стабильному data-id.
    const id = item.getAttribute('data-id');
    const previous = postRoutes.get(body);
    if (previous?.id && !id) return false;
    if (previous && previous.id === id) return previous.discussion === discussion;
    if (previous) missed.delete(body);
    postRoutes.set(body, { discussion, id });
    return true;
  }

  function canOpenPost(body: Element, item: Element) {
    // URL может обновиться раньше события маршрута, а лента — позже него.
    // При клике только сверяем сохранённую привязку, не меняя её для старого DOM.
    const route = postRoutes.get(body);
    return !stopped && !pageHidden && body.isConnected && !!route?.discussion &&
      route.discussion === discussionKey() && route.id === item.getAttribute('data-id');
  }

  function renderPost(body: Element) {
    if (stopped || pageHidden || !body.isConnected || !isCurrentPost(body)) return;
    const editing = body.closest('.CommentPost.editing');
    if (editing) editingPosts.add(editing);
    render(body);
  }

  function renderThreadCard() {
    document.querySelectorAll(sevenTvThreadBody).forEach(renderPost);
  }

  function renderLoadedPosts() {
    document.querySelectorAll(sevenTvContentSelector).forEach(renderPost);
    renderThreadCard();
  }

  function renderPreviews() {
    // Предпросмотры не входят в очередь сетевого поиска. Проверяем их отдельно
    // при пополнении кэша, не обходя все опубликованные сообщения.
    document.querySelectorAll('.Post-preview, [data-fp-composer-preview], :is(.Composer,.TextEditor,.Post--preview,.CommentPost.editing) .Post-body')
      .forEach(renderPost);
    renderThreadCard();
  }

  function suspendLookups() {
    window.clearTimeout(resumeTimer);
    resumeTimer = 0;
    deferred.clear();
    for (const [name, { port }] of pending) {
      pending.delete(name);
      port.disconnect();
    }
  }

  function onVisibilityChange() {
    if (document.hidden || pageHidden) suspendLookups();
    else if (!cacheReady) void initCatalog();
    else {
      renderLoadedPosts();
      resumeLookups();
    }
  }

  function onPageHide() {
    pageHidden = true;
    leavePage();
  }

  function onPageShow() {
    pageHidden = false;
    onVisibilityChange();
  }

  function leavePage() {
    suspendLookups();
    viewport?.disconnect();
    nearby = new WeakMap();
    posts.clear();
  }

  function discussionKey() {
    return /^\/d\/(\d+)/.exec(window.location.pathname)?.[1] ?? '';
  }
  let discussion = discussionKey();
  function onRouteChange() {
    const next = discussionKey();
    if (discussion === next) return;
    // Запомнить также посты, для которых ещё не выполнился отложенный кадр.
    posts.forEach(isCurrentPost);
    discussion = next;
    leavePage();
    nextPages.clear();
    resumeLookups();
  }
  document.addEventListener('visibilitychange', onVisibilityChange);
  document.addEventListener('fpp-qr:route-change', onRouteChange);
  document.addEventListener('fpp-thread-preview-render', renderThreadCard);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('pageshow', onPageShow);

  function readGlobalSet(data: unknown) {
    const now = Date.now();
    // После перевода часов метка в будущем не должна мешать свежей загрузке.
    if (!data || typeof data !== 'object' || !('timestamp' in data) || typeof data.timestamp !== 'number' ||
        !Number.isSafeInteger(data.timestamp) || data.timestamp < 0 || data.timestamp > now ||
        (timestamp !== undefined && timestamp <= now && data.timestamp <= timestamp) ||
        !('emotes' in data) || !data.emotes || typeof data.emotes !== 'object' || Array.isArray(data.emotes)) return;
    const next: SevenTvCatalog = new Map();
    for (const [name, id] of Object.entries(data.emotes)) {
      if (!/^[^\s:]{1,100}$/u.test(name) || !isSevenTvEmoteId(id)) return;
      next.set(name, id);
    }
    catalog = next;
    timestamp = data.timestamp;
    picker.refreshCatalog?.();
    if (cacheReady) {
      refreshSevenTvShortCodes(getId);
      renderLoadedPosts();
    }
  }

  function resetCatalogRetry() {
    catalogRetry = null;
    catalogFailures = 0;
    catalogWaitNames.clear();
  }

  let receivedNamesChange = false;
  function onNamesChanged(changes, area) {
    if (stopped || area !== 'local') return;
    if (changes[sevenTvGlobalEmotesKey]) {
      const data = changes[sevenTvGlobalEmotesKey].newValue;
      const before = timestamp;
      readGlobalSet(data);
      if (catalogRetry && before !== timestamp && !data.retryAt) {
        // Успешная загрузка в другой вкладке также снимает ожидание.
        resetCatalogRetry();
        resumeLookups();
      }
    }
    const change = changes[sevenTvKnownNamesKey];
    if (!change) return;
    receivedNamesChange = true;
    const affected = new Set<Element>();
    let renderMisses = false;
    let updated = false;
    let replaced = false;
    for (const [name, id] of readSevenTvKnownNames(change.newValue)) {
      if (knownNames.get(name) === id) continue;
      if (knownNames.has(name) && !catalog?.has(name)) replaced = true;
      knownNames.set(name, id);
      updated = true;
      pending.get(name)?.waiting.forEach((body) => affected.add(body));
      if (retryAt.delete(name)) renderMisses = true;
    }
    if (replaced && cacheReady) refreshSevenTvShortCodes(getId);
    if (renderMisses) renderLoadedPosts();
    else if (updated && cacheReady) {
      affected.forEach(renderPost);
      renderPreviews();
    }
  }
  if (getExtensionStorage('local')) chrome.storage.onChanged.addListener(onNamesChanged);
  const localNames = safeStorageGet([sevenTvKnownNamesKey, sevenTvGlobalEmotesKey], 'local').then((stored) => {
    if (stopped) return;
    if (!receivedNamesChange) {
      for (const [name, id] of readSevenTvKnownNames(stored?.[sevenTvKnownNamesKey])) knownNames.set(name, id);
    }
    readGlobalSet(stored?.[sevenTvGlobalEmotesKey]);
  });

  async function loadCatalog() {
    try {
      const started = sevenTvMessageTime();
      const data = await chrome.runtime.sendMessage({ type: 'FP_GET_7TV_GLOBAL_EMOTES' });
      if (stopped) return;
      // Фон возвращает retryUntil, только если запрос отклонили или отложили.
      // Даже если ответ пришёл после паузы, каталог ещё нужно загрузить.
      // Сам по себе истёкший retryAt из старого кэша повтор не запускает.
      const delay = Number.isSafeInteger(data?.retryAt) ? sevenTvWaitMs(data, started) : 0;
      if (data?.rateLimited === true || Number.isSafeInteger(data?.retryUntil) || delay > 0) {
        if (data.rateLimited) catalogFailures++;
        catalogRetry = data.rateLimited && catalogFailures >= 3 ? 'paused' : 'waiting';
        const deadline = rememberPause(data, delay);
        catalogClockOffset = data.retryAt - deadline;
      } else {
        resetCatalogRetry();
      }
      readGlobalSet(data);
    } catch {
      // Контекст расширения мог исчезнуть, пока вкладка оставалась открытой.
      resetCatalogRetry();
    }
  }

  function load() {
    request ??= loadCatalog().finally(() => {
      request = null;
      resumeLookups();
    });
    return request;
  }

  async function loadPickerCatalog() {
    const now = lookupNow();
    // При переводе часов фон должен уточнить сохранённый срок до перезапуска.
    // Пока его пауза действует, он вернёт резервный набор без запроса к 7TV.
    if (catalogRetry && pauseUntil > now && Math.abs(Date.now() - now - catalogClockOffset) <= 100) {
      catalogRetry = 'waiting';
      resumeLookups();
      return;
    }
    await load();
  }

  const picker = createSevenTvPicker(loadPickerCatalog, () => catalog);
  document.querySelectorAll(sevenTvToolbar).forEach(picker.mount);
  const tools = new Set<Element>();
  let frame = 0;
  let recheckPicker = false;
  // Показываем явные ID и запоминаем принадлежность постов до первого асинхронного ответа.
  renderLoadedPosts();
  // Дать переключателю записать настройки. Не заменяем короткий код, пока фоновый
  // скрипт не вернул глобальный набор (с учётом TTL) или не завершился с ошибкой.
  async function initCatalog() {
    if (stopped || pageHidden || document.hidden || cacheReady) return;
    await Promise.all([localNames, load()]);
    if (stopped || cacheReady) return;
    cacheReady = true;
    renderLoadedPosts();
    resumeLookups();
  }
  queueMicrotask(initCatalog);

  function sync(mutations: MutationRecord[]) {
    for (const mutation of mutations) {
      const target = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
      if (!target || target.closest('[data-fpp-plugin-node]')) continue;
      if (mutation.type === 'attributes') {
        // Mithril может переиспользовать весь пост, включая уже готовую кнопку смайла.
        if (mutation.attributeName === 'data-id' && target.matches('.PostStream-item')) {
          target.querySelectorAll('.Post-body').forEach(body => posts.add(body));
          continue;
        }
        if (mutation.attributeName !== 'class') continue;
        // Flarum может оставить текст предпросмотра и только снять editing.
        if (editingPosts.has(target) && !target.classList.contains('editing')) {
          editingPosts.delete(target);
          target.querySelectorAll('.Post-body').forEach(body => posts.add(body));
        }
        if (!target.matches('.Composer')) continue;
      }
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
    viewport?.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    document.removeEventListener('fpp-qr:route-change', onRouteChange);
    document.removeEventListener('fpp-thread-preview-render', renderThreadCard);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('pageshow', onPageShow);
    suspendLookups();
    if (getExtensionStorage('local')) chrome.storage.onChanged.removeListener(onNamesChanged);
    picker.destroy();
    document.querySelectorAll('.fp-7tv-text[data-fpp-plugin-node="seven-tv"]').forEach(span => {
      const original = sevenTvOriginals.get(span);
      if (original) span.replaceWith(original);
    });
  }

  return { sync, destroy, canOpenPost };
}
