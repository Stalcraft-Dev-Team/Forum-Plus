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
    var leadM = chunk.match(/^([ \t]*)/);
    var trailM = chunk.match(/([ \t]*)$/);
    var lead = leadM ? leadM[1] : '';
    var trail = trailM ? trailM[1] : '';
    var endIdx = trail.length ? chunk.length - trail.length : chunk.length;
    var inner = chunk.slice(lead.length, endIdx);
    if (inner) {
      out += lead + '[color=' + hexColor + ']' + inner + '[/color]' + trail;
    } else {
      out += chunk;
    }
  }
  return out;
}

function buildComposerSolidColorBbcode(rawText, colorInput) {
  var text = String(rawText == null ? '' : rawText);
  if (!text || !/\S/.test(text)) return text;
  var hex = parseColorInputToHex(colorInput, '#38bdf8');
  var parsed = splitComposerGradientParts(text);
  if (parsed.plainCharTotal === 0) return text;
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
  for (var pattern of [composerCodePattern, composerBbcodeTargetPattern]) {
    for (var token of text.matchAll(pattern)) ranges.push([token.index, token.index + token[0].length]);
  }
  for (var link of scanComposerMarkdownLinks(text).values()) {
    // У цветного текста в скобках [color=…]([/color]… тоже есть последовательность «](».
    var label = text.slice(link.labelStart, link.labelEnd);
    if (!link.image && /^\/?(?:color|size|b|i|u|s|sub|sup|center)(?:=[^\]]*)?$/i.test(label) &&
        !sanitizePreviewHref(link.angleUrl ?? text.slice(link.labelEnd + 2, link.urlEnd ?? link.end - 1))) continue;
    ranges.push([link.labelEnd + 1, link.end]);
  }
  for (var url of text.matchAll(/<https?:\/\/[^\s<>]+>|https?:\/\/[^\s<>\[\]]+/gi)) {
    var end = url.index + url[0].length;
    // У обычной ссылки закрывающая пара может стоять перед пунктуацией.
    // Сам адрес (включая его параметры) оставляем без изменений.
    var closeAt = end;
    while (closeAt > url.index && /[.,!?;:…»”]/.test(text[closeAt - 1])) closeAt--;
    var marker = text.slice(Math.max(0, url.index - 2), url.index);
    if (/^(?:~~|__|\*\*)$/.test(marker) && text.endsWith(marker, closeAt)) end = closeAt - 2;
    else if (marker.endsWith('*') && text[closeAt - 1] === '*') end = closeAt - 1;
    else if ((marker === '~(' || marker === '^(') && text[closeAt - 1] === ')') end = closeAt - 1;
    ranges.push([url.index, end]);
  }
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
    ranges.push([match.index, match.index + match[0].length]);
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

function stripComposerFormatting(rawText, selectionStart, selectionEnd) {
  var text = String(rawText == null ? '' : rawText);
  if (!text) return '';
  return withProtectedComposerTokens(text, function (safeText) {
    var prev = '';
    var cur = safeText;
    for (var pass = 0; pass < 4 && cur !== prev; pass++) {
      prev = cur;
      cur = cur
        .replace(/\[color=[^\]]+\]([\s\S]*?)\[\/color\]/gi, '$1')
        .replace(/\[size=\d{1,2}\]([\s\S]*?)\[\/size\]/gi, '$1')
        .replace(/\[(b|i|u|s|sup|sub|center)\]([\s\S]*?)\[\/\1\]/gi, '$2');
    }
    return cur
      // Как в предпросмотре, в ~~(текст)~~ обе тильды образуют пару,
      // а в ~~~(2)~~ последняя тильда открывает индекс.
      .replace(/(?:\^|(?=~\()(?<=(?:^|[^~])(?:~~)*)~)\(([^()\n]+)\)/g, '$1')
      .replace(/\*\*([^*\n]+)\*\*/g, '$1')
      .replace(/__([^_\n]+)__/g, '$1')
      .replace(composerStrikePattern, '$1')
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1$2');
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
