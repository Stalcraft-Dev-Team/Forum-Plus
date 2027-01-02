// @ts-nocheck
// Постоянный цвет, защита упоминаний, снятие форматирования, списки.
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function wrapPlainSegmentSolidColor(segment, hexColor) {
  if (!segment) return '';
  var chunks = String(segment).split(/(\r?\n)/);
  var out = '';
  for (var i = 0; i < chunks.length; i++) {
    var chunk = chunks[i];
    if (!chunk || chunk === '\n' || chunk === '\r\n' || !/\S/.test(chunk)) {
      out += chunk;
      continue;
    }
    // В [color=…](текст) форум распознаёт Markdown-ссылку.
    var start = chunk.search(/[^ \t(]/);
    var end = getComposerColorEnd(chunk, true);
    if (start < 0 || end <= start) {
      out += chunk;
      continue;
    }
    out += chunk.slice(0, start) + '[color=' + hexColor + ']' + chunk.slice(start, end) + '[/color]' + chunk.slice(end);
  }
  return out;
}

function shouldSplitComposerColor(text, start, end) {
  if (getComposerBlockMarkerEnd(text, start) !== -1 || text.slice(start, end).includes('\n')) return true;
  // Индекс может начаться до выделения и закончиться за ним.
  var lineStart = start > 0 ? text.lastIndexOf('\n', start - 1) + 1 : 0;
  var lineEnd = text.indexOf('\n', end);
  return text.slice(lineStart, lineEnd < 0 ? text.length : lineEnd).search(composerShortIndexPattern) !== -1 ||
    classifyComposerCodeSelection(text, start, end) !== '';
}

function buildComposerSolidColorBbcode(rawText, colorInput, selectionStart, selectionEnd) {
  var text = String(rawText == null ? '' : rawText);
  if (!text || !/\S/.test(text)) return text.slice(selectionStart, selectionEnd);
  var hex = parseColorInputToHex(colorInput, '#38bdf8');
  var parsed = splitComposerGradientParts(text, selectionStart, selectionEnd);
  if (parsed.plainCharTotal === 0) return text.slice(selectionStart, selectionEnd);
  var out = '';
  for (var p = 0; p < parsed.parts.length; p++) {
    var part = parsed.parts[p];
    if (part.type === 'keep') {
      out += part.text;
    } else {
      out += wrapPlainSegmentSolidColor(part.text, hex);
    }
  }
  return out;
}

function applyAutoSolidColorToComposerText(rawText, colorInput) {
  return buildComposerSolidColorBbcode(rawText, colorInput);
}

function getComposerMentionPatterns() {
  return [
    // Обратная косая черта входит только в пару с экранированным символом.
    // Иначе незакрытое имя вынуждает перебирать все способы разбить цепочку слешей.
    /@&?"(?:\\.|[^"\\\n])+"(?:#[pgu]?\d+)?/.source,
    /#&?"(?:\\.|[^"\\\n])+"#[pgu]?\d+/.source,
    '[@#]&?[^\\s@"\'\\[\\]()<>#]{1,64}#[pgu]?\\d+',
    '@&[a-zA-Zа-яА-ЯёЁ0-9_-]{2,32}',
    '@[a-zA-Zа-яА-ЯёЁ0-9_-]{2,32}'
  ];
}

// Разбираем весь черновик, даже если выделен только фрагмент кода или адреса.
// Подпись ссылки остаётся доступной для удаления оформления.
function addComposerStripRanges(text, ranges) {
  var urlText = maskComposerCodeForUrls(text, ranges);
  for (var token of text.matchAll(composerBbcodeTargetPattern)) ranges.push([token.index, token.index + token[0].length]);
  for (var link of scanComposerMarkdownLinks(text).values()) {
    // У цветного текста в скобках [color=…]([/color]… тоже есть последовательность «](».
    var label = text.slice(link.labelStart, link.labelEnd);
    if (/^\/?(?:color|size|b|i|u|s|sub|sup|center)(?:=[^\]]*)?$/i.test(label)) {
      if (!link.image && !sanitizePreviewHref(link.angleUrl ?? text.slice(link.labelEnd + 2, link.urlEnd ?? link.end - 1))) continue;
      ranges.push([link.start, link.labelEnd + 1]);
    }
    ranges.push([link.labelEnd + 1, link.end]);
  }
  // За кавычкой или концом спойлера может сразу начинаться следующий адрес.
  var bareUrl = composerBareUrlHead + createComposerBareUrlTail('(?:(?!"|\\|\\|https?://)' + composerUrlChar + ')');
  var plainUrl = new RegExp(/<https?:\/\/[^\s<>]+>/.source + '|' + bareUrl, 'gi');
  forEachComposerUrl(urlText, plainUrl, false, function (from, to) { ranges.push([from, to]); });
  ranges.sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; });
}

function withProtectedComposerTokens(rawText, transformFn, selectionStart, selectionEnd, protectMarkup) {
  var text = String(rawText == null ? '' : rawText);
  if (!text || typeof transformFn !== 'function') return text;
  var cursor = selectionStart == null ? 0 : selectionStart;
  var end = selectionEnd == null ? text.length : selectionEnd;
  // Метка без букв переживает смену регистра. Такую же метку из текста тоже сохраняем.
  var tokenRx = new RegExp(getComposerMentionPatterns().concat(composerEmotePattern.source, '\uE000').join('|'), 'gu');
  var ranges = [];
  for (var match of text.matchAll(tokenRx)) {
    if (match.index >= end) break;
    var token = match[0];
    // У _@ник_ последняя черта закрывает курсив. Оставляем рядом с ней
    // букву, чтобы эта же черта в @ник_—слово_ не открыла новую пару.
    if (protectMarkup && token.startsWith('@') && token.endsWith('_')) {
      token = token.replace(/[\p{L}\p{N}]_{1,3}$/u, '');
    }
    ranges.push([match.index, match.index + token.length]);
  }
  if (protectMarkup) addComposerStripRanges(text, ranges);
  var saved = [];
  var stashed = '';
  var covered = 0;
  for (var range of ranges) {
    if (range[0] >= end) break;
    // Вложенный URL не должен захватить разметку после закрывающей скобки ссылки.
    if (range[0] < covered) continue;
    covered = range[1];
    var tokenEnd = Math.min(end, range[1]);
    if (tokenEnd <= cursor) continue;
    var tokenStart = Math.max(cursor, range[0]);
    stashed += text.slice(cursor, tokenStart) + '\uE000' + saved.length + '\uE001';
    saved.push(text.slice(tokenStart, tokenEnd));
    cursor = tokenEnd;
  }
  var result = transformFn(stashed + text.slice(cursor, end));
  return result.replace(/\uE000(\d+)\uE001/g, function (_m, idx) { return saved[idx]; });
}

// Проверяем обе границы на исходном слове, даже если выделили только
// __часть__ в файл__часть__2. Не перечитываем хвост для каждого маркера.
function stripComposerUnderscorePairs(value, before, after) {
  if (!value.includes('_')) return value;
  var open = null, result = '', offset = 0;
  for (var match of value.matchAll(/[\r\n]|_+/g)) {
    var mark = match[0], start = match.index, end = start + mark.length;
    if (mark[0] !== '_') {
      open = null;
      continue;
    }
    var left = start ? value.slice(Math.max(0, start - 2), start) : before;
    var right = end < value.length ? value.slice(end, end + 3) : after;
    if (mark.length > 3 || /[\\_]$/.test(left) || right.startsWith('_')) continue;
    if (open && open[0] === mark && !/\s$/.test(left) && !/^[\p{L}\p{N}](?!\uFE0F?\u20E3)/u.test(right)) {
      result += value.slice(offset, open.index) + value.slice(open.index + mark.length, start);
      offset = end;
      open = null;
    } else if (!/(?:[@\p{L}\p{N}]|@&)$/u.test(left) && !/^\s/.test(right)) {
      open = match;
    }
  }
  return result + value.slice(offset);
}

function stripComposerFormatting(rawText, selectionStart, selectionEnd) {
  var text = String(rawText == null ? '' : rawText);
  if (!text) return '';
  return withProtectedComposerTokens(text, function (safeText) {
    var prev = '';
    var before = selectionStart ? text.slice(Math.max(0, selectionStart - 2), selectionStart) : '';
    var after = selectionEnd == null ? '' : text.slice(selectionEnd, selectionEnd + 3);
    // Цветовые сегменты градиента не разделяют слова. Остальные теги
    // могут стоять вплотную к маркерам, например [b]А[/b]__Б__.
    var cur = safeText;
    for (var pass = 0; pass < 4 && cur !== prev; pass++) {
      prev = cur;
      cur = cur.replace(/\[color=[^\]]+\]([\s\S]*?)\[\/color\]/gi, '$1');
      if (pass === 0) cur = stripComposerUnderscorePairs(cur, before, after);
      cur = cur
        .replace(/\[size=\d{1,2}\]([\s\S]*?)\[\/size\]/gi, '$1')
        .replace(/\[(b|i|u|s|sup|sub|center)\]([\s\S]*?)\[\/\1\]/gi, '$2');
    }
    return cur
      .replace(composerShortIndexPattern, function (match, at, source) {
        // Выделение ~слово~ внутри ~~слово~~ не должно снимать половину зачёркивания.
        if ((!at && (before.endsWith(match[0]) || before.endsWith('\\'))) ||
            (at + match.length === source.length && after.startsWith(match[0]))) return match;
        return match.slice(1, -1);
      })
      // Как в предпросмотре, в ~~(текст)~~ обе тильды образуют пару,
      // а в ~~~(2)~~ последняя тильда открывает индекс.
      .replace(/(?:\^|(?=~\()(?<=(?:^|[^~])(?:~~)*)~)\(([^()\n]+)\)/g, '$1')
      // Звёздочка клавиши *️⃣ рядом с курсивом не образует с ним пару **.
      .replace(/\*\*(?!\uFE0F?\u20E3)([^*\n]+)\*\*(?!\uFE0F?\u20E3)/g, '$1')
      .replace(composerStrikePattern, '$1')
      .replace(/(^|[\s(«…–—„“”"']|\|\||>!)\*([^*\n]+)\*(?=[\s).,!?:;»…–—„“”"'\p{Extended_Pictographic}\p{Regional_Indicator}]|[#*0-9]\uFE0F?\u20E3|\|\||!<|$)/gu, '$1$2');
  }, selectionStart, selectionEnd, true);
}

function formatComposerListLines(rawText, mode) {
  var text = String(rawText == null ? '' : rawText);
  var lines = text.split(/\r\n|\r|\n/);
  if (mode === 'quote') {
    return lines.map(function (line) {
      return /^\s*>/.test(line) ? line : ('> ' + line);
    }).join('\n');
  }
  if (mode === 'ordered') {
    var idx = 1;
    return lines.map(function (line) {
      if (!line.trim()) return line;
      var clean = line.replace(/^\s*(?:\d+[.)]|[-*+]\s+\[[ xX]\]|[-*+])\s+/, '');
      var numbered = idx + '. ' + clean;
      idx += 1;
      return numbered;
    }).join('\n');
  }
  if (mode === 'checklist') {
    return lines.map(function (line) {
      if (!line.trim()) return line;
      if (/^\s*[-*+]\s+\[[ xX]\]\s+/.test(line)) return line;
      var clean = line.replace(/^\s*(?:\d+[.)]|[-*+])\s+/, '');
      return '- [ ] ' + clean;
    }).join('\n');
  }
  return lines.map(function (line) {
    if (!line.trim()) return line;
    if (/^\s*[-*+]\s+/.test(line)) return line;
    var clean = line.replace(/^\s*\d+[.)]\s+/, '');
    return '- ' + clean;
  }).join('\n');
}
