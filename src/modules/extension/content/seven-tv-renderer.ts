// @ts-nocheck
// Рендеринг смайлов 7TV в постах и предпросмотре.
// Часть общей области видимости content-скрипта. Порядок файлов задаёт bundles.json.

type SevenTvCatalog = Map<string, string>;
type SevenTvEmote = { name: string; id: string };
type SevenTvSearchPage = { items: SevenTvEmote[]; hasMore: boolean };

// Карточка принадлежит плагину. Читаем только текст сообщения, пропуская подписи картинок и вложенные узлы плагинов.
const sevenTvThreadCard = '#fp-thread-preview-card[data-fpp-plugin-node="thread-preview"]';
const sevenTvThreadBody = sevenTvThreadCard + ' > .fp-tp-body';
const sevenTvIgnoredSelector = 'code, pre, a, script, style, textarea, .fp-tp-img-wrap, [data-fpp-plugin-node]:not(' + sevenTvThreadCard + ')';
const sevenTvPreviewSelector = '.Composer, .TextEditor, .Post-preview, .Post--preview, .CommentPost.editing, [data-fp-composer-preview], ' + sevenTvThreadBody;
const sevenTvIdentifiedEmote = ':7tv~([A-Za-z0-9]{24,26})~([A-Za-z0-9%-]{1,1200}):';
const sevenTvTokens = new RegExp(sevenTvIdentifiedEmote + '|(?<![\\p{L}\\p{N}_]):([^\\s:]{1,100}):(?![\\p{L}\\p{N}_])', 'gu');
const sevenTvOriginals = new WeakMap<Element, string | DocumentFragment>();
const sevenTvShortCodes = new WeakMap<Element, SevenTvEmote>();

// Подсветка и строчная разметка делят слово на несколько узлов. Ищем
// соседний символ только на краю узла, без чтения стилей и всего текста поста.
const sevenTvTextBreak = /^(?:BR|HR|IMG|VIDEO|AUDIO|BUTTON|P|DIV|LI|UL|OL|BLOCKQUOTE|PRE|H[1-6]|TABLE|TR|TD|TH|SECTION|ARTICLE|FIGURE|FIGCAPTION)$/;

function sevenTvWordAtEdge(node: Text, before: boolean) {
  let cursor: Node | null = node;
  while (cursor) {
    const adjacent = before ? cursor.previousSibling : cursor.nextSibling;
    if (!adjacent) {
      cursor = cursor.parentElement;
      if (!cursor || sevenTvTextBreak.test(cursor.nodeName)) return false;
      continue;
    }
    cursor = adjacent;
    while (cursor.nodeType === 1) {
      if (sevenTvTextBreak.test(cursor.nodeName)) return false;
      const child = before ? cursor.lastChild : cursor.firstChild;
      if (!child) break;
      cursor = child;
    }
    if (cursor.nodeType === 3 && cursor.nodeValue) {
      return before ? /[\p{L}\p{N}_]$/u.test(cursor.nodeValue) : /^[\p{L}\p{N}_]/u.test(cursor.nodeValue);
    }
  }
  return false;
}

function sevenTvTouchesWord(node: Text, match: RegExpMatchArray) {
  return !match[1] && ((match.index === 0 && sevenTvWordAtEdge(node, true)) ||
    (match.index + match[0].length === node.data.length && sevenTvWordAtEdge(node, false)));
}

function canResolveSevenTvName(node: Text, name: string) {
  // Вложенный предпросмотр Flarum тоже может иметь класс Post-body.
  const parent = node.parentElement;
  return /^[\p{L}\p{N}_-]{1,100}$/u.test(name) && !/^\d+$/u.test(name) &&
    !parent?.closest(sevenTvPreviewSelector) &&
    !!parent?.closest('.PostStream-item[data-number] .CommentPost .Post-body');
}

function createSevenTvEmoteImage(name: string, id: string): HTMLImageElement {
  const image = document.createElement('img');
  image.className = 'emoji fp-7tv-emote';
  image.alt = name;
  image.title = name + ' (7TV)';
  image.width = 28;
  image.height = 28;
  image.loading = 'lazy';
  image.referrerPolicy = 'no-referrer';
  // При повторном показе Chromium может начать запрос сразу при присваивании src.
  image.src = 'https://cdn.7tv.app/emote/' + id + '/1x.webp';
  return image;
}

let sevenTvZoomEnabled = true;

function syncSevenTvZoomState() {
  const enabled = settings.ui.mediaLightboxEnabled !== false;
  if (sevenTvZoomEnabled === enabled) return;
  sevenTvZoomEnabled = enabled;
  document.querySelectorAll('.fp-7tv-text button.fp-7tv-zoom').forEach(button => {
    button.disabled = !enabled;
  });
}

function createSevenTvZoomButton(name: string, id: string): HTMLButtonElement {
  const image = createSevenTvEmoteImage(name, id);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'fp-7tv-zoom';
  button.disabled = !sevenTvZoomEnabled;
  button.setAttribute('aria-label', 'Увеличить смайл ' + name);
  button.append(image);
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!isForumPlusActive() || settings.ui.mediaLightboxEnabled === false || typeof openMediaLightboxHook !== 'function') return;
    // Предпросмотр редактирования вложен в исходный пост и наследует его номер.
    const preview = image.closest(sevenTvPreviewSelector);
    const item = image.closest('.PostStream-item');
    const body = image.closest('.Post-body');
    if (!preview && item && body && !sevenTvSession?.canOpenPost(body, item)) return;
    const number = item?.getAttribute('data-number');
    const meta = !preview && number && /^[1-9]\d*$/.test(number) ? buildLightboxPostMeta(image) : null;
    const author = meta?.author && meta.author !== 'Аноним' ? meta.author : '';
    const source = preview ? 'Предпросмотр' : author ? '@' + author.replace(/^@+/, '') : '';
    openMediaLightboxHook([{
      kind: 'image',
      postId: meta?.postId,
      postNumber: meta?.postNumber,
      author,
      sevenTvCaption: source ? name + ' · ' + source : name,
      src: image.src.replace(/\/1x\.webp$/, '/4x.webp'),
      thumbSrc: image.src,
      domEl: image,
      alt: name,
    }], 0);
  });
  return button;
}

function createSevenTvReplacement(name: string, id: string): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'fp-7tv-text';
  span.dataset.fppPluginNode = 'seven-tv';
  span.append(createSevenTvZoomButton(name, id));
  return span;
}

// Уже подставленные картинки пропускаются при обходе текста. Меняем только
// короткие коды, сохраняя исходный текст, явные ID и обработчик увеличения.
function refreshSevenTvShortCodes(getId: (name: string) => string | undefined) {
  document.querySelectorAll('.fp-7tv-text[data-fpp-plugin-node="seven-tv"]').forEach(span => {
    const emote = sevenTvShortCodes.get(span);
    if (!emote) return;
    const id = getId(emote.name);
    if (id === emote.id) return;
    if (!id) {
      // Имя исчезло из набора. Обычный обход заново проверит код с учётом
      // видимости поста, очереди запросов и запрета на поиск из черновиков.
      span.replaceWith(sevenTvOriginals.get(span));
      return;
    }
    span.replaceChildren(createSevenTvZoomButton(emote.name, id));
    emote.id = id;
  });
}

// Flarum превращает ~ID~ в <sub>ID</sub>. Подсветка и рендерер должны видеть одни границы.
function readSevenTvSub(sub: Node | null) {
  if (sub?.nodeName !== 'SUB' || sub.childNodes.length !== 1) return null;
  const before = sub.previousSibling;
  const after = sub.nextSibling;
  const id = sub.textContent;
  if (!(before instanceof Text) || !(after instanceof Text) || !before.data.endsWith(':7tv') ||
      !/^[A-Za-z0-9]{24,26}$/.test(id)) return null;
  const label = /^([A-Za-z0-9%-]{1,1200}):/.exec(after.data);
  if (!label) return null;
  try {
    return { before, after, id, name: decodeURIComponent(label[1]), start: before.length - 4, end: label[0].length };
  } catch { return null; }
}

function sevenTvProtectedRanges(node: Text): Array<[number, number]> {
  if (node.parentElement?.closest(sevenTvIgnoredSelector)) return [];
  if (readSevenTvSub(node.parentElement)) return [[0, node.length]];
  const ranges: Array<[number, number]> = [];
  const previous = readSevenTvSub(node.previousSibling);
  if (previous) ranges.push([0, previous.end]);
  for (const match of node.data.matchAll(sevenTvTokens)) {
    if (sevenTvTouchesWord(node, match)) continue;
    ranges.push([match.index, match.index + match[0].length]);
  }
  const next = readSevenTvSub(node.nextSibling);
  if (next) ranges.push([next.start, node.length]);
  return ranges;
}

function renderSevenTvFormattedLegacyCodes(body: Element): void {
  if (!body.querySelector('sub')) return;
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const sub = node.parentElement;
      return sub?.tagName === 'SUB' && sub.childNodes.length === 1 && !sub.closest(sevenTvIgnoredSelector)
        ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const candidates: Text[] = [];
  while (walker.nextNode()) candidates.push(walker.currentNode as Text);
  for (const idNode of candidates.reverse()) {
    const code = readSevenTvSub(idNode.parentElement);
    if (!code) continue;
    const { before, after, start, end, name, id } = code;
    const range = document.createRange();
    // При полном совпадении забираем весь узел. Иначе после каждого
    // выключения и включения 7TV остаются пустые края текстовых узлов.
    if (start === 0) range.setStartBefore(before);
    else range.setStart(before, start);
    if (end === after.length) range.setEndAfter(after);
    else range.setEnd(after, end);
    const span = createSevenTvReplacement(name, id);
    sevenTvOriginals.set(span, range.extractContents());
    range.insertNode(span);
  }
}

function createSevenTvPostRenderer(
  getId: (name: string) => string | undefined,
  resolveName: (name: string, body: Element) => void,
): (body: Element) => void {
  const checked = new WeakMap<Text, string>();

  return (body) => {
    if (!body.isConnected) return;
    renderSevenTvFormattedLegacyCodes(body);
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.parentElement?.closest(sevenTvIgnoredSelector) || checked.get(node as Text) === node.nodeValue
          ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      },
    });
    const replacements: Array<[Text, DocumentFragment]> = [];
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      const text = node.data;
      let end = 0;
      let output: DocumentFragment | undefined;
      let unresolved = false;
      for (const match of text.matchAll(sevenTvTokens)) {
        if (sevenTvTouchesWord(node, match)) {
          // При изменении соседнего узла сам текст может остаться прежним.
          unresolved = true;
          continue;
        }
        const label = match[2];
        let name = match[3];
        if (label) {
          try { name = decodeURIComponent(label); } catch { continue; }
        }
        const id = match[1] ?? getId(name);
        if (!id) {
          unresolved = true;
          if (canResolveSevenTvName(node, name)) resolveName(name, body);
          continue;
        }
        output ??= document.createDocumentFragment();
        const span = createSevenTvReplacement(name, id);
        sevenTvOriginals.set(span, match[0]);
        if (!match[1]) sevenTvShortCodes.set(span, { name, id });
        if (match.index > end) output.append(text.slice(end, match.index));
        output.append(span);
        end = match.index + match[0].length;
      }
      if (output) {
        if (end < text.length) output.append(text.slice(end));
        replacements.push([node, output]);
      } else if (!unresolved) {
        checked.set(node, text);
      }
    }
    for (const [node, span] of replacements) node.replaceWith(span);
  };
}
