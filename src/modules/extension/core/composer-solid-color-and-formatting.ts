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

function withProtectedComposerTokens(rawText, transformFn, selectionStart, selectionEnd) {
  var text = String(rawText == null ? '' : rawText);
  if (!text || typeof transformFn !== 'function') return text;
  var cursor = selectionStart == null ? 0 : selectionStart;
  var end = selectionEnd == null ? text.length : selectionEnd;
  // Метка без букв переживает смену регистра. Такую же метку из текста тоже сохраняем.
  var tokenRx = new RegExp(getComposerMentionPatterns().concat(composerEmotePattern.source, '\uE000').join('|'), 'gu');
  var saved = [];
  var stashed = '';
  for (var match of text.matchAll(tokenRx)) {
    if (match.index >= end) break;
    var tokenEnd = Math.min(end, match.index + match[0].length);
    if (tokenEnd <= cursor) continue;
    var tokenStart = Math.max(cursor, match.index);
    stashed += text.slice(cursor, tokenStart) + '\uE000' + saved.length + '\uE001';
    saved.push(text.slice(tokenStart, tokenEnd));
    cursor = tokenEnd;
  }
  var result = transformFn(stashed + text.slice(cursor, end));
  return result.replace(/\uE000(\d+)\uE001/g, function (_m, idx) { return saved[idx]; });
}

function stripComposerFormatting(rawText) {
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
  });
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
