// @ts-nocheck
// Цвет и градиент по тексту: разбор, шаги, BBCode (`buildComposerGradientBbcode`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function parseColorInputToHex(raw, fallback) {
  if (typeof raw !== 'string') {
    return fallback;
  }
  var trimmed = raw.trim();
  if (!trimmed) {
    return fallback;
  }
  var hex = normalizeHexColor(trimmed, '');
  if (hex) {
    return hex;
  }
  var rgbMatch = trimmed.match(/^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*[\d.]+%?)?\s*\)$/i);
  if (!rgbMatch) {
    rgbMatch = trimmed.match(/^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/);
  }
  if (!rgbMatch) {
    return fallback;
  }
  var r = Number(rgbMatch[1]);
  var g = Number(rgbMatch[2]);
  var b = Number(rgbMatch[3]);
  if (r > 255 || g > 255 || b > 255) {
    return fallback;
  }
  return rgbToHex(r, g, b);
}

function formatHexAsRgbString(raw) {
  var tuple = hexToRgbTuple(parseColorInputToHex(raw, '#38bdf8'));
  return 'rgb(' + tuple[0] + ', ' + tuple[1] + ', ' + tuple[2] + ')';
}

function normalizeComposerGradientStops(stopsInput, fallbackC1, fallbackC2) {
  var def1 = parseColorInputToHex(typeof fallbackC1 === 'string' ? fallbackC1 : '', '#38bdf8');
  var def2 = parseColorInputToHex(typeof fallbackC2 === 'string' ? fallbackC2 : '', '#f472b6');
  var rawList = Array.isArray(stopsInput) ? stopsInput : [stopsInput, fallbackC2];
  var stops = [];
  for (var i = 0; i < rawList.length && stops.length < 8; i++) {
    var parsed = parseColorInputToHex(rawList[i], '');
    if (parsed) {
      stops.push(parsed);
    }
  }
  if (stops.length === 0) {
    return [def1, def2];
  }
  if (stops.length === 1) {
    return [stops[0], parseColorInputToHex(typeof fallbackC2 === 'string' ? fallbackC2 : '', stops[0])];
  }
  return stops;
}

function sampleGradientStopsColor(stops, tRaw) {
  if (!Array.isArray(stops) || stops.length === 0) return '#38bdf8';
  if (stops.length === 1) return stops[0];
  var t = typeof tRaw === 'number' && Number.isFinite(tRaw) ? Math.max(0, Math.min(1, tRaw)) : 0;
  if (t <= 0) return stops[0];
  if (t >= 1) return stops[stops.length - 1];
  var scaled = t * (stops.length - 1);
  var idx = Math.min(stops.length - 2, Math.floor(scaled));
  var localT = scaled - idx;
  return mixHexColors(stops[idx], stops[idx + 1], localT);
}

// Незавершённые цитаты нередки при вставке. Для каждой открывающей
// скобки не перечитываем весь оставшийся черновик.
function collectComposerQuoteEnds(text) {
  var ends = new Map(), stack = [];
  text = maskComposerCodeForUrls(text);
  var tags = /\[(\/?)quote(?:[\s=][^\[\]]*)?\]/gi;
  var tag;
  while ((tag = tags.exec(text))) {
    if (!tag[1]) stack.push(tag.index);
    else if (stack.length) ends.set(stack.pop(), tags.lastIndex);
  }
  return ends;
}

// В Markdown между кодом и границей слова могут стоять _, __ или их сочетание ___.
// Проверяем символ за ними, чтобы сохранить __:AYAYA:__, но не принять host_:name: за смайл.
// Не захватываем разметку и двоеточие из https://, разрешаем точки в именах (Texas.Time).
var composerEmotePattern = /:7tv~[A-Za-z0-9]{24,26}~[A-Za-z0-9%-]{1,1200}:|(?<=(?:^|[^\p{L}\p{N}_])_{0,3}):[^\s:\[\]<>\x60/]{1,100}:(?!\/\/)(?=_{0,3}(?:$|[^\p{L}\p{N}_]))/gu;

// EXBO распознаёт также H~2~O и м^2^. Отдельная тильда в «Цена ~500»
// и парные тильды зачёркивания в эту запись не входят.
var composerShortIndexPattern = /(?<![~\\])~[\p{L}\p{N}]+~(?!~)|(?<![\^\\])\^[\p{L}\p{N}]+\^(?!\^)/gu;

var composerCodeHead = /\[code(?:=(?:"|'|&quot;|&#39;)?[a-z0-9_+#.-]+(?:"|'|&quot;|&#39;)?)?\]/i;

// Сначала выделяем код. Скобки внутри примеров не относятся к ссылке или цвету.
function createComposerCodePattern() {
  // После ~~~ проверяем, есть ли индекс и парное ~~ слева (~~H~~~(2)) или справа (~~~(2)O~~).
  // Одиночная тильда может входить в формулу или адрес ссылки внутри индекса.
  var subscriptAhead = /(?=\((?:[^~\r\n]|~(?!~))*\))/.source;
  var strikeOnLeft = /(?<=(?<!~)~~[^\s~](?:[^~\r\n]|(?<!~)~)*~~~)/.source;
  var strikeOnRight = /\((?:[^~\r\n]|~(?!~))*(?<!\s)(?:~~(?!~)|~~~~~\()/.source;
  var struckIndex = subscriptAhead + '(?:' + strikeOnLeft + '|' + strikeOnRight + ')';
  // Для кода с отступом нужен новый абзац. Внутри абзаца увеличенный
  // отступ не отменяет разметку. После >! первый пробел относится к маркеру.
  var paragraph = /(?:(?<![\s\S])|(?:^|\n)(?: {0,3}(?:>|&gt;)!?)?[ \t]*\r?\n)/.source;
  var marker = /(?<codePrefix>(?: {0,3}(?:>|&gt;)!?(?: |(?! ))){1,10})?/.source;
  var indented = /(?: {4}| {0,3}\t)[^\r\n]*/.source;
  // В одной строке оставляем прежнюю запись ~~~пример~~~ и сравниваем
  // длину только в начале каждой группы. У блока читаем пока лишь открытие.
  // EXBO пропускает всю подпись, включая «js test», C++ и C#.
  var language = /[^\r\n~\x60]*\r?\n/.source;
  // В незавершённом ~~A~~~~B четыре тильды разделяют два зачёркивания.
  var tildeLanguage = /(?<!~~[^~\r\n]+~~~~)/.source + language;
  return new RegExp([
    /(?<!\x60)(\x60{3,})(?!\x60)/.source + '(?:' + language + '|[^\\r\\n]*?(?<!\\x60)\\1)',
    // Две соседние пары ~~ и индекс дают пять тильд. В ~~~(2)~~~ отдельной пары нет.
    '(?<!~)(~~~(?!~~\\()(?!' + struckIndex + ')~*)(?!~)(?:' + tildeLanguage + '|[^\\r\\n]*?(?<!~)\\2)',
    '(' + composerCodeHead.source + ')',
    /(?<!\x60)\x60((?:[^\x60\n]|\n(?![ \t]*\r?\n))+)\x60(?!\x60)/.source,
    /(?<!\x60)\x60\x60(?!\x60)(?<doubleCode>(?:[^\x60\n]|\x60(?!\x60)|\n(?![ \t]*\r?\n))+)\x60\x60(?!\x60)/.source,
    '(?<=' + paragraph + marker + ')(?<indentedCode>' + indented + '(?:\\r?\\n\\k<codePrefix>?' + indented + ')*)'
  ].join('|'), 'gi');
}
var composerCodePattern = createComposerCodePattern();

function getComposerCodePrefix(text, index) {
  var first = text.lastIndexOf('\n', index - 1) + 1;
  var prefix = text.slice(first, index);
  var quote = readComposerQuotePrefix(prefix, 0, /^ {0,3}&gt;/.test(prefix), 0);
  return {
    depth: quote.levels.length,
    block: /^[ \t]*(?:(?:[-*+]|\d+[.)])[ \t]+)?$/.test(prefix.slice(quote.end))
  };
}

// Внутри блока допустимы более короткие маркеры и другие виды кавычек.
// При открытии в начале строки закрытие занимает всю строку. У примера
// вплотную к адресу EXBO оставляет текст после кавычек снаружи.
function readComposerFence(text, match, pattern) {
  var slot = match[1] ? 1 : 2;
  var fence = match[slot];
  if (!match[0].endsWith('\n')) {
    match[slot] = match[0].slice(fence.length, -fence.length);
    return;
  }
  var prefix = getComposerCodePrefix(text, match.index);
  var closer = /^((?: {0,3}(?:>|&gt;)!?(?: |(?! ))){0,10})[ \t]*(\x60{3,}|~{3,})/gm;
  var lineEnd = /[ \t]*(?:\r?\n|$)/y;
  var body = closer.lastIndex = pattern.lastIndex;
  var line;
  while ((line = closer.exec(text))) {
    if (line[2] !== fence) continue;
    if (line[1] && line[1].match(/>|&gt;/g).length > prefix.depth) continue;
    lineEnd.lastIndex = closer.lastIndex;
    if (prefix.block && !lineEnd.test(text)) continue;
    break;
  }
  match.unclosed = !line;
  pattern.lastIndex = line ? closer.lastIndex : text.length;
  match[slot] = text.slice(body, line ? line.index : text.length);
  match[0] = text.slice(match.index, pattern.lastIndex);
}

// Читаем слева направо. После первого незакрытого [code], [img] и т. п.
// не просматриваем весь оставшийся черновик заново за каждым таким тегом.
function createComposerTagReader(text) {
  var ends = new Map();
  var urls = /https?:\/\/[^\s<>]*/gi;
  var nextCodeTag = /\[(\/?)code(?=[=\]])/gi;
  var url, labels;
  return function (name, from, start) {
    if (name === 'code') {
      // [code](…) — подпись только у завершённой ссылки. Адрес к этому
      // моменту может быть заменён пробелами или меткой предпросмотра.
      if (text[from] === '(') {
        if (!labels) labels = scanComposerMarkdownLinks(text, false, true);
        if (labels.has(start) || labels.get(start - 1)?.image) return 0;
      }
      // Ноль означает буквальный [code] в адресе или после экранирования.
      var before = start;
      while (text[before - 1] === '\\') before--;
      if ((start - before) % 2) return 0;
      while (urls && (!url || urls.lastIndex < from)) {
        url = urls.exec(text);
        if (!url) urls = null;
      }
      if (url && url.index < start) {
        // Отличаем ?filter[code]=1 от настоящей пары вплотную к ссылке.
        // Следующий [code] останавливает поиск, поэтому участки не пересекаются.
        nextCodeTag.lastIndex = from;
        if (text[from] === '=' || (!/[)\]]/.test(text[start - 1]) && !nextCodeTag.exec(text)?.[1])) return 0;
      }
    }
    if (!ends.has(name)) ends.set(name, new RegExp('\\[/' + name + '\\]', 'gi'));
    var pattern = ends.get(name);
    if (!pattern) return -1;
    pattern.lastIndex = from;
    if (pattern.test(text)) return pattern.lastIndex;
    ends.set(name, null);
    return -1;
  };
}

// После одной пустой строки EXBO продолжает список. Отступ в четыре
// пробела на уровень тогда принадлежит списку, а не блоку кода.
function isComposerListHeading(text, match) {
  var heading = /^( {4,})#{1,6}[ \t]/.exec(match[0]);
  if (!heading || !match.index) return false;
  var prefix = match.groups.codePrefix || '';
  var end = match.index - prefix.length - 1;
  var gap = text.lastIndexOf('\n', end - 1);
  if (gap < 0 || !/^\s*$/.test(text.slice(gap + 1, end).replace(prefix.trimEnd(), ''))) return false;
  // Смотрим только предыдущий абзац. Две пустые строки завершают список.
  while (gap > 0) {
    var start = text.lastIndexOf('\n', gap - 1) + 1;
    var line = text.slice(start, gap);
    if (!line.startsWith(prefix)) break;
    line = line.slice(prefix.length);
    if (!line.trim()) break;
    var item = /^( {0,3})(?:[-*+]|\d+\.)[ \t]/.exec(line);
    if (item) return heading[1].length < (item[1].length >= 2 ? 12 : 8);
    gap = start - 1;
  }
  return false;
}

function* matchComposerCode(text, includeUnclosedTags) {
  var pattern = new RegExp(composerCodePattern);
  var readEnd = createComposerTagReader(text);
  var match;
  while ((match = pattern.exec(text))) {
    if (match[1] || match[2]) {
      readComposerFence(text, match, pattern);
    } else if (match.groups.doubleCode) {
      match[4] = match.groups.doubleCode;
    } else if (match.groups.indentedCode) {
      if (isComposerListHeading(text, match)) {
        pattern.lastIndex = match.index + 1;
        continue;
      }
      var prefix = match.groups.codePrefix;
      // В >!     слово!< пробелы принадлежат строчному спойлеру.
      if (prefix?.includes('!') && /(?:^|[^\\])(?:\\\\)*!(?:<|&lt;)/.test(match[0].split('\n', 1)[0])) {
        pattern.lastIndex = match.index + 1;
        continue;
      }
      var block = prefix ? match[0].split('\n' + prefix).join('\n') : match[0];
      match[3] = block.replace(/^(?: {4}| {0,3}\t)/gm, '');
    } else if (match[3]) {
      var end = readEnd('code', pattern.lastIndex, match.index);
      if (end <= 0) {
        if (end < 0 && includeUnclosedTags) {
          match.unclosed = true;
          yield match;
        }
        continue;
      }
      match[3] = text.slice(pattern.lastIndex, end - '[/code]'.length);
      match[0] = text.slice(match.index, end);
      pattern.lastIndex = end;
    }
    yield match;
  }
}

// Внутри кода маркеры спойлера печатаются буквально. Полный блок можно
// скрыть снаружи, а разрезать его при вставке нельзя даже пустым курсором.
function classifyComposerCodeSelection(text, start, end) {
  var mode = '';
  for (var code of matchComposerCode(text, true)) {
    if (code.index >= end) break;
    if (code.unclosed) return 'partial';
    var previous = code.index + code[0].length;
    if (previous < start || (previous === start && !code.groups.indentedCode)) continue;
    if (start > code.index || end < previous) return 'partial';
    if (!code[4]) mode = 'block';
  }
  return mode;
}

function replaceComposerCode(text, replace) {
  var result = '', offset = 0;
  for (var match of matchComposerCode(text)) {
    result += text.slice(offset, match.index) + replace(match[0], match[1], match[2], match[3], match[4], match.index);
    offset = match.index + match[0].length;
  }
  return result + text.slice(offset);
}

// Один проход для редактора и предпросмотра. В подписи допустимы вложенные
// скобки и BBCode. Внутри <адреса> круглые скобки не нужно уравновешивать.
function scanComposerMarkdownLinks(text, escapedPreview, labelsOnly) {
  var links = new Map();
  if (text.indexOf('](') < 0) return links;
  // [quote](текст)[/quote] и [url=…](подпись)[/url] содержат «](»,
  // но скобки в них относятся к тексту. Одиночная [quote](ссылка) остаётся ссылкой.
  var tags = text.includes('[/') ? new Map() : null;
  var tagHead = /(\/?)(url|quote|spoiler|color|size|b|i|u|s|sub|sup|center)(?=[=\s\]])/iy;
  var labels = [];
  var targets = [];
  // Для проверки самой подписи [code] обходим скобки без повторного входа в парсер кода.
  var codes = labelsOnly ? null : matchComposerCode(text);
  var code = codes?.next().value;
  // В предпросмотре кавычки уже экранированы. Скобка в заголовке не завершает URL.
  var title = /[ \t]+(["']|&quot;|&#39;)((?:\\.|(?!\1)[^\\\r\n])*)\1[ \t]*\)/y;
  // После обратной косой черты берём весь &lt; или &gt; как один символ.
  var angleUrl = escapedPreview
    ? /[ \t]*&lt;((?:\\(?:&[lg]t;|(?!&[lg]t;)[^\r\n])|(?!&[lg]t;)[^\\<>\r\n])*)&gt;([ \t]*\))?/y
    : /[ \t]*<((?:\\[^\r\n]|[^\\<>\r\n])*)>([ \t]*\))?/y;
  for (var i = 0; i < text.length; i++) {
    while (code && code.index < i) code = codes.next().value;
    if (code && code.index === i) {
      i += code[0].length - 1;
      continue;
    }
    var ch = text[i];
    if (ch === '\\' && i + 1 < text.length && !/[\r\n]/.test(text[i + 1])) {
      i++;
    } else if (ch === '[' || (ch === '!' && text[i + 1] === '[')) {
      labels.push({ start: i, image: ch === '!', labelStart: i + (ch === '!' ? 2 : 1) });
      if (ch === '!') i++;
    } else if (ch === ']') {
      var label = labels.pop();
      // Привязываем закрытие к ближайшему открытию вне кода. В строке
      // [b](адрес) [b]текст[/b] первое [b] остаётся подписью ссылки.
      if (label && tags && (!label.image || text[i + 1] !== '(')) {
        tagHead.lastIndex = label.labelStart;
        var tag = tagHead.exec(text);
        if (tag) {
          var name = tag[2].toLowerCase();
          var stack = tags.get(name);
          if (tag[1]) {
            var start = stack?.pop();
            if (start) {
              start.paired = true;
              links.delete(start.start);
            }
          } else {
            if (!stack) tags.set(name, stack = []);
            stack.push(label);
          }
        }
      }
      if (label && text[i + 1] === '(') {
        label.labelEnd = i;
        angleUrl.lastIndex = i + 2;
        var angled = angleUrl.exec(text);
        if (angled) {
          title.lastIndex = angleUrl.lastIndex;
          var angleCaption = !angled[2] && title.exec(text);
          if (angled[2] || angleCaption) {
            label.angleUrl = angled[1];
            if (angleCaption) label.title = angleCaption[2];
            label.end = angleCaption ? title.lastIndex : angleUrl.lastIndex;
            links.set(label.start, label);
            i = label.end - 1;
            continue;
          }
        }
        targets.push(label);
        i++;
      }
    } else if (targets.length && targets[targets.length - 1] && (ch === ' ' || ch === '\t') && !/[ \t]/.test(text[i - 1])) {
      title.lastIndex = i;
      var caption = title.exec(text);
      if (caption) {
        var titled = targets.pop();
        titled.urlEnd = i;
        titled.title = caption[2];
        titled.end = title.lastIndex;
        if (!titled.paired) links.set(titled.start, titled);
        i = titled.end - 1;
      }
    } else if (targets.length && ch === '(') {
      targets.push(null);
    } else if (targets.length && ch === ')') {
      var link = targets.pop();
      if (link && !link.paired && i > link.labelEnd + 2) {
        link.end = i + 1;
        links.set(link.start, link);
      }
    } else if (ch === '\r' || ch === '\n') {
      targets.length = 0;
    }
  }
  return links;
}

// Адрес картинки в подписи идёт раньше адреса ссылки. Внутри самого адреса
// фрагмент [а](…) отдельно не заменяем. Подпись остаётся доступной разбору.
function replaceComposerMarkdownTargets(text, links, replace) {
  if (!links.size) return text;
  var ordered = Array.from(links.values()).sort(function (a, b) { return a.labelEnd - b.labelEnd; });
  var before = '', offset = 0;
  for (var target of ordered) {
    var start = target.labelEnd + 2;
    if (start < offset) continue;
    var replacement = replace(target, start);
    if (replacement == null) continue;
    before += text.slice(offset, start) + replacement;
    offset = target.end - 1;
  }
  return before + text.slice(offset);
}

// В ключе post[filter][tags][]= читаем всю цепочку скобок до знака равенства.
// Не разбираем скобки IPv6 повторно как начало ключа. Следующий [b] или
// [текст](...) без знака равенства остаётся за пределами адреса.
var composerIpv6Host = /\[[a-f\d.]*:[a-f\d.:]+\]/.source;
var composerUrlBrackets = composerIpv6Host + '|(?!' + composerIpv6Host + ')' + /(?:\[[^\s<>\[\]&=]*\])+(?==)/.source;
var composerUrlChar = '(?:' + composerUrlBrackets + '|' + /[^\s<>\[\]]/.source + ')';
var composerHttpUrl = /https?:\/\//.source + composerUrlChar + '+';
var composerBareUrlHead = /https?:\/\//.source + '(?=' + composerUrlChar + ')';
var composerUploadTag = new RegExp('\\[upl-image-preview\\b((?:' + composerUrlBrackets + '|[^\\[\\]])*)\\]', 'gi');

// Парный ||спойлер|| может примыкать к адресу. В запросе и фрагменте
// сохраняем такие же черты как часть URL.
function createComposerBareUrlTail(urlChar) {
  return '(?:(?!\\|\\|[^|\\r\\n]+\\|\\||[?#])' + urlChar + ')*(?:[?#]' + urlChar + '*)?';
}

// Символ «<» завершает адрес, сохраняя смещения и границы строк. Так ссылка
// не забирает начало кода, а маркеры из кода не участвуют в поиске пар вокруг неё.
function maskComposerCodeForUrls(text, ranges) {
  return replaceComposerCode(text, function (code, _fence, _tilde, _bbcode, _inline, index) {
    if (ranges) ranges.push([index, index + code.length]);
    return code.replace(/[^\r\n]/g, '<');
  });
}

// Одна пара может охватывать несколько ссылок. Смотрим только текст
// между ними, чтобы не перечитывать целую строку для каждого адреса.
function createComposerUrlBoundary(text, insideIndex) {
  var open = new Set(), offset = 0, parens = 0;
  var laterStars = /[^*\r\n]*(?<=\S)(\*{1,4})(?!\*)/y;
  var laterUnderscores = /[^_\r\n]*(?<=\S)(_{1,3})(?!_)/y;
  var startsWord = /(?:\[color=#[a-f\d]{6}\])?[\p{L}\p{N}]/iuy;
  var symbol = /(?:[#*0-9]\uFE0F?\u20E3|[.,!?;:…»”"'–—\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200D\uFE0F])/.source;
  var trailingSymbol = new RegExp(symbol + '$', 'u');
  var separators = new RegExp(symbol + '+', 'gu');
  function hasUnpairedMark(part, marker) {
    // В _…/file_1_—**ответ** и *…/2*2*—**ответ** знаки внутри слова
    // не образуют пару. В _…?q=x_tag__ рядом закрываются параметр и курсив.
    if ((marker[0] === '_' || marker[0] === '*') && !part.endsWith(marker + marker)) {
      part = part.replace(/(?<=[\p{L}\p{N}])(?:_{1,3}|\*{1,4})(?=[\p{L}\p{N}])/gu, ' ');
    }
    return part.split(marker).length % 2 === 0;
  }
  return function (url, index, keepClosing) {
    // В файл_1, @user_name и 2*2 знак внутри слова не открывает курсив.
    // Соседние буквы могут быть в разных цветовых сегментах градиента.
    var before = text.slice(offset, index).replace(/\[(?:color=#[a-f\d]{6}|\/color)\]/gi, '');
    for (var match of before.matchAll(/[\r\n()]|(?<=[\p{L}\p{N}])(\*|_{1,3})(?=[\p{L}\p{N}])|\*{1,4}|_{1,3}|~~|\|\|/gu)) {
      if (match[1]) continue;
      var token = match[0];
      if (token === '\r' || token === '\n') {
        open.clear();
        parens = 0;
      } else if (token === '(') parens++;
      else if (token === ')') parens = Math.max(0, parens - 1);
      else if (!open.delete(token) && (token === '||' || !/\s/.test(before[match.index + token.length]))) open.add(token);
    }
    offset = index + url.length;
    // При окраске уже известен открытый индекс. Скобка в коде перед
    // адресом не должна отменять его при беглом подсчёте скобок в строке.
    var close = insideIndex ? 1 : parens;
    if (!open.size && !close) return url.length;
    // В ||**адрес**||**текст** следующее выделение уже за спойлером.
    // Сохраняем парные || в запросе ?q=a||b||c и отделяем только внешнее закрытие.
    if (open.has('||')) {
      var pipeOffset = url.lastIndexOf('||');
      if (pipeOffset >= 0 && url.split('||').length % 2 === 0) {
        url = url.slice(0, pipeOffset);
        offset = index + pipeOffset;
      }
    }
    var end = url.length;
    // В **адрес**🏆**текст** границу первой пары ищем перед разделителем,
    // даже если оба выделения попали в один непробельный фрагмент.
    // В a(b)?_ключ_ и **a**.**b** знаки до разделителя уже парные.
    // Считаем только новый отрезок, чтобы не перечитывать длинный адрес.
    var counted = 0, balance = 0, odd = new Set();
    for (var gap of url.matchAll(separators)) {
      var next = gap.index + gap[0].length;
      if (!/^(?:[*_]|~~|[~^]\(|\|\|)/.test(url.slice(next, next + 2))) continue;
      var part = url.slice(counted, gap.index);
      counted = gap.index;
      if (close) balance += part.split(')').length - part.split('(').length;
      for (var mark of open) {
        if (hasUnpairedMark(part, mark) && !odd.delete(mark)) odd.add(mark);
      }
      if ((balance > 0 && part.endsWith(')')) ||
          Array.from(odd).some(function (mark) { return part.endsWith(mark); })) {
        end = gap.index;
        break;
      }
    }
    // У **~~адрес~~** обе пары внешние. Каждую снимаем не более одного
    // раза, а парные знаки пути a(b) или параметра ?tag[]=~~x~~ оставляем.
    // У _file.js __адрес__ ближайший открывающий маркер имеет приоритет.
    var adjacent = end;
    var pending = new Set(Array.from(open).reverse());
    if (close) {
      var prefix = url.slice(0, end);
      close = Math.min(close, prefix.split(')').length - prefix.split('(').length);
    }
    while (pending.size || close > 0) {
      // Перед поиском закрытия пропускаем пунктуацию и эмодзи. Смотрим
      // до трёх единиц UTF-16, чтобы целиком прочитать 🏆 и клавиши *️⃣.
      while (end) {
        var suffix = trailingSymbol.exec(url.slice(Math.max(0, end - 3), end));
        if (!suffix) break;
        end -= suffix[0].length;
      }
      var previous = end;
      while (close > 0 && url[end - 1] === ')') {
        end--;
        close--;
      }
      for (var marker of pending) {
        if (!url.endsWith(marker, end)) continue;
        // Если пара внутри адреса полная, а фраза заканчивается дальше
        // в строке, то не отрезаем часть запроса в _до …?q=x_tag_ после_.
        var later = marker[0] === '*' ? laterStars : marker[0] === '_' ? laterUnderscores : null;
        if (later && adjacent === url.length && url.slice(0, end).split(marker).length % 2 !== 0) {
          later.lastIndex = index + url.length;
          // После тире внутри тега цвета может начинаться новое выделение.
          if (later.exec(text)?.[1] === marker) {
            startsWord.lastIndex = later.lastIndex;
            if (!startsWord.test(text)) continue;
          }
        }
        if (marker.length > 1 && !hasUnpairedMark(url.slice(0, end), marker)) continue;
        pending.delete(marker);
        end -= marker.length;
        break;
      }
      if (previous === end) break;
      offset = index + end;
    }
    // При окраске оставляем закрывающие маркеры вместе с адресом.
    // За подтверждённой парой заново разбираем соседнее выделение.
    if (keepClosing) return offset < index + adjacent ? adjacent : url.length;
    return offset - index;
  };
}

// После отсечения разметки в том же непробельном фрагменте может быть
// ещё одна ссылка. Начинаем поиск сразу за настоящим концом первой.
function forEachComposerUrl(text, pattern, escapedPreview, visit) {
  var contentLength = createComposerUrlBoundary(text);
  var match;
  while ((match = pattern.exec(text))) {
    var url = match[0];
    if (escapedPreview && !url.startsWith('&lt;')) url = url.split(/&(?:[lg]t;|quot;|#39;|#FP)/, 1)[0];
    pattern.lastIndex = match.index + contentLength(url, match.index);
    visit(match.index, pattern.lastIndex);
  }
}

// Маркеры внутри адреса EXBO может включить в саму ссылку. В подписи
// Markdown-ссылки спойлер работает, а в её адресе или подсказке — нет.
function splitsComposerUrl(text, start, end) {
  if (!/https?:\/\//i.test(text) && !text.includes('](')) return false;
  function cuts(from, to) {
    return (start > from && start < to) || (end > from && end < to);
  }
  var links = scanComposerMarkdownLinks(text);
  for (var link of links.values()) {
    if (cuts(link.labelEnd, link.end)) return true;
  }
  var masked = replaceComposerMarkdownTargets(text, links, function (target, from) {
    return ' '.repeat(target.end - 1 - from);
  });
  var split = false;
  var pattern = new RegExp('\\[url=' + composerHttpUrl + '\\]|\\[url\\]' + composerHttpUrl +
    '\\[/url\\]|<' + composerHttpUrl + '>|' + composerBareUrlHead + createComposerBareUrlTail(composerUrlChar), 'gi');
  forEachComposerUrl(masked, pattern, false, function (from, to) {
    while (to > from && /[.,;:!?»”"']/.test(masked[to - 1])) to--;
    if (cuts(from, to)) split = true;
  });
  return split;
}

// Черты в адресе или атрибутах картинки не разделяют спойлер и ячейки таблицы.
// У [url=…] скрываем только открывающий тег, в подписи может быть свой спойлер.
var composerBbcodeTargetPattern = new RegExp(
  '\\[url=' + composerHttpUrl + '\\]|\\[(img|url)\\]' + composerHttpUrl + '\\[\\/\\1\\]|' + composerUploadTag.source, 'gi');
function maskComposerBbcodePipes(text, replacement) {
  if (!text.includes('|') || !text.includes('[') || !text.includes(']')) return text;
  return text.replace(composerBbcodeTargetPattern, function (target) {
    return target.replace(/\|/g, replacement);
  });
}

// Знаки || в запросе или фрагменте адреса не должны закрыть спойлер.
// В редакторе сохраняем смещения, в предпросмотре подставляем HTML-сущности.
function maskComposerBareUrlPipes(text, escaped) {
  if (!text.includes('||') || !/https?:\/\//i.test(text)) return text;
  var bareUrl = composerBareUrlHead + createComposerBareUrlTail('(?:(?!"|\\|\\|https?://)' + composerUrlChar + ')');
  var pattern = new RegExp(bareUrl, 'gi');
  var result = '', offset = 0;
  forEachComposerUrl(text, pattern, escaped, function (from, to) {
    var url = text.slice(from, to);
    if (!url.includes('|')) return;
    result += text.slice(offset, from) + url.replace(/\|/g, escaped ? '&#124;' : ' ');
    offset = to;
  });
  return result + text.slice(offset);
}

// В Markdown-таблице соседние черты разделяют пустые ячейки.
var composerTablePattern = /(^|\n)(\|[^\n]+\|\n\|(?:[ \t]*:?-{1,}:?[ \t]*\|)+(?:\n\|[^\n]+\|)*)/g;

// Строчный спойлер EXBO скрывает текст прозрачным цветом. Вложенный
// [color] показывает его до нажатия даже читателю без расширения.
// Смещения нужны и для частичного выделения, поэтому разбираем весь черновик.
function collectComposerInlineSpoilers(text, links) {
  var ranges = new Map();
  if (!text.includes('||') && !(text.includes('>!') && text.includes('!<'))) return ranges;
  var masked = replaceComposerMarkdownTargets(text, links || scanComposerMarkdownLinks(text), function (target, start) {
    return ' '.repeat(target.end - 1 - start);
  });
  masked = replaceComposerCode(masked, function (code) { return code.replace(/[^\r\n]/g, ' '); });
  masked = maskComposerBareUrlPipes(maskComposerBbcodePipes(masked, ' '), false);
  if (masked.includes('||')) {
    masked = masked.replace(composerTablePattern, function (table) { return table.replace(/\|/g, ' '); });
  }
  scanComposerSpoilers(masked, false, function (from, to) { ranges.set(from, to); });
  return ranges;
}

// Подчёркивание заголовка или разделитель. В разделителе допустимы
// пробелы между одинаковыми маркерами.
var composerRuleLine = /(?:=+|-+|-(?:[ \t]*-){2,}|_(?:[ \t]*_){2,}|\*(?:[ \t]*\*){2,})[ \t]*(?=\r?\n|$)/.source;

// В начале блока перед маркером нельзя вставлять даже открывающий [color].
function getComposerBlockMarkerEnd(text, start) {
  var lineStart = start > 0 ? text.lastIndexOf('\n', start - 1) + 1 : 0;
  var marker = new RegExp('(?: {0,3}>!? ?)*(?:[ \\t]*#{1,6}[ \\t]+| {0,3}(?:' + composerRuleLine +
    '|(?:[-*+]|\\d+[.)])[ \\t]+|\\t)| {4})?', 'y');
  marker.lastIndex = lineStart;
  marker.exec(text);
  return marker.lastIndex === lineStart ? -1 : marker.lastIndex;
}

// Нативный форматтер EXBO ограничивает вложенность десятью уровнями.
// Внутри строчного спойлера &#62;! может продолжить уже открытую цитату.
function readComposerQuotePrefix(text, start, escaped, previousDepth) {
  var marker = escaped ? / {0,3}(&gt;|&#62;)(?!!!&lt;)(!?) ?/y : / {0,3}(>)(?!!!<)(!?) ?/y;
  var levels = [];
  var end = start;
  while (levels.length < 10) {
    marker.lastIndex = end;
    var match = marker.exec(text);
    if (!match || (match[1] === '&#62;' && levels.length >= previousDepth)) break;
    levels.push(Boolean(match[2]));
    end = marker.lastIndex;
  }
  return { levels: levels, end: end };
}

// Один разбор границ для окраски, ручного выделения и предпросмотра.
// В HTML к этому моменту угловые скобки уже заменены на &gt; и &lt;.
function scanComposerSpoilers(masked, escaped, pair) {
  var tokens = escaped
    ? /\\(?:\|\||&gt;|[\\!|])|&lt;https?:\/\/(?:(?!&[lg]t;)[^\s<>])+&gt;|&gt;!|!&lt;|\|\||\r?\n/gi
    : /\\(?:\|\||[\\!>|])|<https?:\/\/[^\s<>]+>|>!|!<|\|\||\r?\n/gi;
  var open = escaped ? '&gt;!' : '>!';
  var close = escaped ? '!&lt;' : '!<';
  var angle = -1, pipes = -1, escapedPipes = false;
  var lineStart = 0, blockAngle = false;
  var quote = readComposerQuotePrefix(masked, 0, escaped, 0);
  var depth = quote.levels.length;
  var heading = /[ \t]*(?:(?:[-*+]|\d+\.)[ \t]+)?#{1,6}[ \t]/y;
  var rule = new RegExp('[ \\t]*' + composerRuleLine, 'y');
  var inlineStart = escaped ? /&gt;![^\n]+?!&lt;/y : />![^\n]+?!</y;
  var boundary = escaped
    ? /[ \t]*(?:\r?\n|&gt;|#{1,6}[ \t]|(?:[-*+]|\d+\.)[ \t])/y
    : /[ \t]*(?:\r?\n|>|#{1,6}[ \t]|(?:[-*+]|\d+\.)[ \t])/y;
  var token;
  while ((token = tokens.exec(masked))) {
    var mark = token[0];
    // В «ответ >!<имя>!<» последний > принадлежит тексту. Оставляем
    // восклицательный знак для закрывающей метки, в том числе после экранирования.
    if (mark === open && angle !== -1 && !blockAngle && masked.startsWith(close, tokens.lastIndex - 1)) {
      tokens.lastIndex--;
    } else if (mark === open && (angle === -1 || blockAngle)) {
      angle = token.index;
      blockAngle = angle < quote.end;
    } else if (mark === close && angle !== -1 && token.index === angle + open.length) {
      blockAngle = false;
    } else if (mark === close && angle !== -1) {
      pair(angle, tokens.lastIndex, open.length);
      angle = -1;
    } else if (mark === '||' || mark === '\\||') {
      if (pipes === -1) {
        pipes = token.index;
        escapedPipes = mark[0] === '\\';
      } else if (token.index === pipes + (escapedPipes ? 3 : 2)) {
        // EXBO требует хотя бы один символ внутри. В ||||| скрыта одна черта.
        tokens.lastIndex--;
      } else {
        // EXBO сопоставляет пару до обработки экранирования. У \||А|| вторая
        // пара черт не начинает новый спойлер, а у ||А\|| скрыт и остаток.
        if (!escapedPipes) {
          if (mark[0] === '\\') pair(pipes, masked.length, 2, true);
          else pair(pipes, tokens.lastIndex, 2);
        }
        pipes = -1;
      }
    } else if (mark.endsWith('\n')) {
      heading.lastIndex = quote.end;
      lineStart = tokens.lastIndex;
      quote = readComposerQuotePrefix(masked, lineStart, escaped, depth);
      // Повтор префикса той же цитаты на следующей строке не закрывает
      // строчный спойлер. Заголовок или новый блок завершают его.
      var continued = quote.levels.length && quote.levels.length <= depth;
      boundary.lastIndex = inlineStart.lastIndex = rule.lastIndex = continued ? quote.end : lineStart;
      if (quote.levels.length) depth = Math.max(depth, quote.levels.length);
      else if (masked[lineStart] === '\n' || masked[lineStart] === '\r') depth = 0;
      if (heading.test(masked) || rule.test(masked) || (boundary.test(masked) && !inlineStart.test(masked))) angle = pipes = -1;
      else if (blockAngle) angle = -1;
    }
  }
}

// Внутри пункта списка отступ заголовка бывает больше трёх пробелов.
// В начале абзаца настоящий блок кода перехватывается раньше решёток.
var composerHeadingPattern = /^((?: {0,3}(?:>!? ?)+)?[ \t]*(?:(?:[-*+]|\d+\.)[ \t]+)?)(#{1,6})[ \t]+([^\r\n]*)/gmd;
function trimComposerHeading(heading) {
  var title = heading.trimEnd();
  var end = title.length;
  while (end && title[end - 1] === '#') end--;
  return title[end - 1] === '\\' ? title : title.slice(0, end).trimEnd();
}

// Ручной градиент внутри уже окрашенного текста создаёт вложенные пары тегов.
function collectComposerColorBlocks(text, codeMasked) {
  var blocks = new Map();
  if (!/\[color=/i.test(text)) return blocks;
  var stack = [];
  var codes = codeMasked ? null : matchComposerCode(text);
  var code = codes?.next().value;
  var tags = /\[color=([^\[\]\r\n]+)\]|\[\/color\]/gi;
  var match;
  while ((match = tags.exec(text))) {
    while (code && code.index + code[0].length <= match.index) code = codes.next().value;
    if (code && code.index <= match.index) continue;
    if (match[1]) stack.push(match);
    else if (stack.length) {
      var open = stack.pop();
      blocks.set(open.index, { color: open[1], close: match.index, end: tags.lastIndex });
    }
  }
  return blocks;
}

// Один сегментатор для расчёта шага, окраски и границ выделения в textarea.
var composerGradientSegmenter;
function getComposerGradientSegments(text) {
  if (!composerGradientSegmenter) composerGradientSegmenter = new Intl.Segmenter();
  return composerGradientSegmenter.segment(text);
}

function splitComposerGradientParts(rawText, selectionStart, selectionEnd, forGradient, inLinkLabel) {
  var text = String(rawText == null ? '' : rawText);
  var start = selectionStart == null ? 0 : selectionStart;
  var end = selectionEnd == null ? text.length : selectionEnd;
  var partial = start > 0 || end < text.length;
  var links = scanComposerMarkdownLinks(text);
  var inlineSpoilers = collectComposerInlineSpoilers(text, links);
  var headingMarkers = new Map();
  if (text.includes('#')) {
    for (var heading of text.matchAll(composerHeadingPattern)) {
      headingMarkers.set(heading.indices[2][0], heading.indices[3][0]);
      var firstBlock = heading[1].indexOf('>!');
      // Не перескакиваем через отступ, с которого может начинаться код.
      if (firstBlock >= 0 && !/ {4}|\t/.test(heading[1])) {
        headingMarkers.set(heading.index + firstBlock, heading.indices[3][0]);
      }
      var suffix = heading.indices[3][0] + trimComposerHeading(heading[3]).length;
      var tail = text.slice(suffix, heading.indices[3][1]);
      if (tail.includes('#')) headingMarkers.set(suffix + tail.indexOf('#'), heading.indices[3][1]);
    }
  }
  var colors = collectComposerColorBlocks(text);
  var quoteEnds;
  var quoteCodes, quoteCode;
  var readEnd = createComposerTagReader(text);
  var tokenRx = new RegExp([
    composerCodePattern.source,
    '(?:' + composerUploadTag.source + '|\\[upl-[a-z0-9-]+(?:\\s[^\\[\\]]*)?\\])(?:[^\\[\\]]*\\[\\/upl-[a-z0-9-]+\\])?',
    '\\[(?<pairedTag>url|img|media|video|audio)(?:=' + composerHttpUrl + '|[=\\s][^\\[\\]]*)?\\]',
    // У незакрытого атрибута следующая открывающая скобка начинает новый тег.
    '\\[\\/?[a-zA-Z0-9_*-]+(?:[\\s=][^\\[\\]]*)?\\]',
    '!(?=\\[)|\\[',
    '^(?:[ \\t]*(?:>!? ?)+)?[ \\t]*' + composerRuleLine,
    '^[ \\t]*(?:>! ?)*(?:>(?!!)[ \\t]*)+(?<mdQuote>[^\\r\\n]*)',
    '>!(?: {0,4}(?:[-*+]|\\d+\\.)[ \\t]+)?|!<|\\|\\|',
    // У каждого отступа один хозяин. Иначе при вводе после длинного отступа
    // разбираются все варианты разделения пробелов между соседними ячейками.
    '^(?:[ \\t]*\\|)?(?:[ \\t]*:?-+:?[ \\t]*\\|)+(?:[ \\t]*:?-+:?)?[ \\t]*(?=\\r?\\n|$)',
    '^[ \\t]*[-*+][ \\t]+\\[[ xX]\\][ \\t]+',
    '^[ \\t]*[-*+][ \\t]+',
    '^[ \\t]*\\d+[.)][ \\t]+',
    '<https?:\\/\\/[^\\s<>]+>',
    '(?<bareUrl>' + composerBareUrlHead + ')'
  ].concat(getComposerMentionPatterns(), [
    composerEmotePattern.source,
    '(?<shortIndex>' + composerShortIndexPattern.source + ')',
    '(?<headingHash>#)',
    '\\\\[\\\\`*_{}\\[\\]()#+\\-.!>|~]',
    // Соседние закрывающие и открывающие маркеры нельзя разбивать цветом.
    '\\*{2,}|_{2,}|~~',
    // В **_текст_**, __*текст*__ и ~~_текст_~~ внутренний маркер
    // тоже должен находиться за пределами всех цветовых сегментов.
    '(?<=\\*\\*|~~)_(?=\\S)(?!\\*(?!\\*))|(?<=\\S)_(?=\\*\\*|~~)',
    '(?<=__|~~)\\*(?=\\S)|(?<=\\S)\\*(?=__|~~)',
    // У индекса должна быть закрывающая скобка или вложенный токен,
    // внутри которого собственные скобки и угловые скобки допустимы.
    '[~^]\\((?=[^()<>\\r\\n]*(?:\\)|\\[|\\x60|~~~|>!|\\|\\||[@#]&?"|<?https?://))|\\)',
    // В *А*_Б_ и _А_*Б* одна пара закрывается рядом с началом другой.
    // В _@ник_*Б* закрывающее подчёркивание уже вошло в упоминание.
    '\\*_(?!_)(?:\\*(?!\\*))?|_\\*(?!\\*)|(?<=_)\\*(?!\\*)',
    // Курсив может примыкать к обеим границам ссылки, BBCode или индекса.
    '(?<=^|[\\s(\\[\\]"\'«>:\\x60…–—„“”]|\\|\\||>!|!<|\\*\\*|~~)(?:\\*_(?!_)|_\\*(?!\\*)|[*_])(?=\\S)',
    '(?<=\\S)(?:\\*_|_\\*|[*_])(?=$|[\\s().,!?:;\\[\\]"\'»<@#\\x60…–—„“”\\p{Extended_Pictographic}\\p{Regional_Indicator}]|[0-9*]\\uFE0F?\\u20E3|\\|\\||>!|[~^]\\(|\\*\\*|~~|' + composerBareUrlHead + ')',
    // В (a)_tag проверяем начало курсива, а в _(а)_🙂 подчёркивание уже закрывает его.
    '(?<=\\))(?<afterParen>_\\*(?!\\*)|\\*_(?!_)|\\*|_(?=[\\p{L}\\p{N}_]))(?=\\S)',
    // Для подчёркивания подойдут любые границы слова, как в предпросмотре.
    '(?<![\\\\@\\p{L}\\p{N}_])(?:_\\*(?!\\*)|\\*_(?!_)|_)(?=\\S)',
    '(?<=\\S)(?:_\\*|\\*_|_)(?![\\p{L}\\p{N}_])',
    '\\|'
  ]).join('|'), partial ? 'dgmiu' : 'gmiu');

  var parts = [];
  var plainCharTotal = 0;
  var lastIdx = start;
  var spoilerStart = -1;
  var pipeSpoiler = false;
  var checkedTo = 0;
  var pendingIndex = null;
  var pendingIndexTokens = [];
  var indexBody = -1;
  var indexLimit = text.lastIndexOf(')');
  var urlBoundary = createComposerUrlBoundary(text, true);
  var colorBoundary;
  var inlineEnd = -1;
  var underlineWidth = 0;
  var spoilerUnderlines = [];
  var lastUnderscore = text.lastIndexOf('_');
  var mentionMarks = /\p{M}+/uy;
  // У незакрытого спойлера не сканируем остаток строки заново за каждым открытием.
  var indexSpoiler = /\|\|[^|\r\n]+\|\||>!(?:(?!>!)[^\r\n])*?!<|\[spoiler(?:=[^\]\r\n]+)?\](?:(?!\[spoiler[=\]])[^\r\n])*?\[\/spoiler\]/iy;
  var indexSpoilerText;
  var urlText;
  var urlHead = new RegExp(composerBareUrlHead, 'iy');
  var urlTail = new RegExp(createComposerBareUrlTail(composerUrlChar), 'iy');
  var pipeUrlTail = new RegExp('(?:(?!\\|\\|)' + composerUrlChar + ')+', 'iy');
  var match;
  while ((match = tokenRx.exec(text)) !== null) {
    if (match.index >= end && !pendingIndex) break;
    if (match.groups.indentedCode && isComposerListHeading(text, match)) {
      tokenRx.lastIndex = match.index + 1;
      continue;
    }
    if (match.groups.headingHash || (match[0] === '>!' && headingMarkers.has(match.index))) {
      var headingEnd = headingMarkers.get(match.index);
      if (headingEnd == null) continue;
      tokenRx.lastIndex = headingEnd;
      match[0] = text.slice(match.index, headingEnd);
    }
    if (match[1] || match[2]) {
      readComposerFence(text, match, tokenRx);
    } else if (match[3] || match.groups.pairedTag) {
      var tag = match[3] ? 'code' : match.groups.pairedTag.toLowerCase();
      var tagEnd = readEnd(tag, tokenRx.lastIndex, match.index);
      if (tagEnd > 0) {
        if (tag === 'url' && match[0][4] === '=') {
          match.urlLabel = [tokenRx.lastIndex, tagEnd - '[/url]'.length];
        }
        match[0] = text.slice(match.index, tagEnd);
        tokenRx.lastIndex = tagEnd;
      }
    }
    if (match[0].length === 0) {
      tokenRx.lastIndex += 1;
      continue;
    }
    // Учитываем и токены до начала выделения. Парные спойлеры читаем целиком ниже.
    if ((spoilerStart >= 0 || pipeSpoiler || underlineWidth || spoilerUnderlines.length) && /[\r\n]/.test(text.slice(checkedTo, match.index))) {
      underlineWidth = 0;
      spoilerUnderlines.length = 0;
      spoilerStart = -1;
      pipeSpoiler = false;
    }
    checkedTo = match.index;
    var spoilerEnd = inlineSpoilers.get(match.index);
    if (spoilerEnd != null) {
      match[0] = text.slice(match.index, spoilerEnd);
      tokenRx.lastIndex = spoilerEnd;
    } else if (match.groups.mdQuote != null) {
      // Токен цитаты поглощает всю строку, включая начало спойлера или
      // кода. Продолжаем защиту до конца такого фрагмента на другой строке.
      var through = tokenRx.lastIndex;
      if (inlineSpoilers.size) {
        for (var hidden of match[0].matchAll(/(?=>!|\|\|)/g)) {
          through = Math.max(through, inlineSpoilers.get(match.index + hidden.index) || 0);
        }
      }
      // Один проход по блокам кода для всех цитат. У кода с отступом
      // пробелы уже вошли в префикс цитаты, заново разбирать тело нельзя.
      if (!quoteCodes) {
        quoteCodes = matchComposerCode(text);
        quoteCode = quoteCodes.next().value;
      }
      while (quoteCode && quoteCode.index < tokenRx.lastIndex) {
        if (quoteCode.index >= match.index && quoteCode.groups.indentedCode) match.quotedCode = true;
        through = Math.max(through, quoteCode.index + quoteCode[0].length);
        quoteCode = quoteCodes.next().value;
      }
      if (through > tokenRx.lastIndex) {
        tokenRx.lastIndex = through;
        match[0] = text.slice(match.index, through);
        if (partial) match.indices.groups.mdQuote[1] = through;
      }
    }
    var link = links.get(match.index);
    if (match.index === spoilerStart && !match.urlLabel) {
      // Только если «!» уже вошёл в токен >!, за ним ссылка. После <URL> и в >!![фото] это картинка.
      var image = links.get(match.index - 1);
      if (image && image.image) link = { ...image, start: match.index, image: false };
    }
    if (!link && (match[0] === '[' || match[0] === '!')) continue;
    // Звёздочка клавиши *️⃣ не входит в маркер, даже сразу после **.
    if (match[0].endsWith('*') && /^\uFE0F?\u20E3/.test(text.slice(tokenRx.lastIndex, tokenRx.lastIndex + 2))) {
      if (match[0] === '*') continue;
      tokenRx.lastIndex--;
      match[0] = match[0].slice(0, -1);
    }
    // В (A+B)*C за скобкой стоит знак умножения, в [А](url)*Б* — курсив.
    if (match.groups.afterParen && match.index !== inlineEnd &&
        !(match[0].includes('_') && tokenRx.lastIndex <= lastUnderscore)) continue;
    // Цветовые теги не должны превращать x__текст__ или __текст__x в жирное
    // выделение. Учитываем парные маркеры той же длины, что и в предпросмотре.
    if ((match[0] === '__' || match[0] === '___') && (!underlineWidth || underlineWidth === match[0].length)) {
      var beforeWord = /[\p{L}\p{N}]$/u.test(text.slice(Math.max(0, match.index - 2), match.index));
      urlHead.lastIndex = tokenRx.lastIndex;
      var afterWord = /^[\p{L}\p{N}]/u.test(text.slice(tokenRx.lastIndex, tokenRx.lastIndex + 2)) && !urlHead.test(text);
      if (underlineWidth && match.index && !/\s/.test(text[match.index - 1])) {
        if (afterWord) continue;
        underlineWidth = 0;
      } else if (!beforeWord && tokenRx.lastIndex < text.length && !/\s/.test(text[tokenRx.lastIndex])) {
        underlineWidth = match[0].length;
      } else if (beforeWord && match.index !== inlineEnd && (afterWord || text[tokenRx.lastIndex] === '*')) {
        continue;
      }
    }
    // Пока нет внешней скобки, индекс может оказаться обычным текстом.
    // Храним только вложенные токены, чтобы не разбирать их повторно.
    var opensIndex = match[0] === '^(' || match[0] === '~(';
    var insideSpoiler = pendingIndex && match.index < indexBody;
    if (insideSpoiler && (opensIndex || match[0] === ')')) continue;
    if (pendingIndex && (opensIndex || /[()<>\r\n]/.test(text.slice(indexBody, match.index)))) {
      flushPendingComposerIndex();
      if (match.index >= end) break;
    }
    if (match[0] === ')' && !pendingIndex) continue;
    if (opensIndex) {
      if (match.index < indexLimit) {
        pendingIndex = match;
        indexBody = tokenRx.lastIndex;
      }
      continue;
    }
    var keepText = match[0];
    var color = colors.get(match.index);
    if (link) {
      keepText = text.slice(match.index, link.end);
      tokenRx.lastIndex = link.end;
    } else if (keepText === '>!') {
      spoilerStart = tokenRx.lastIndex;
    } else if (keepText === '!<') {
      spoilerStart = -1;
    } else if (keepText === '||') {
      pipeSpoiler = !pipeSpoiler;
    } else if ((keepText.startsWith('@') || keepText.startsWith('#')) && !/\s$/.test(keepText)) {
      // Знак ударения и клавиша 1️⃣ продолжают графему последней буквы или цифры.
      mentionMarks.lastIndex = tokenRx.lastIndex;
      if (mentionMarks.test(text)) {
        tokenRx.lastIndex = mentionMarks.lastIndex;
        keepText = text.slice(match.index, tokenRx.lastIndex);
      }
    } else if (match.groups.bareUrl) {
      // Внутри спойлера ближайшее || закрывает его, даже если за ним идёт текст.
      var tailRx = pipeSpoiler ? pipeUrlTail : urlTail;
      tailRx.lastIndex = tokenRx.lastIndex;
      if (urlText == null) urlText = maskComposerCodeForUrls(text);
      if (tailRx.test(urlText)) tokenRx.lastIndex = tailRx.lastIndex;
      if (text[tokenRx.lastIndex - 1] === '!' &&
          ((spoilerStart >= 0 && text[tokenRx.lastIndex] === '<') || links.has(tokenRx.lastIndex - 1))) {
        tokenRx.lastIndex--;
      }
      if (!colorBoundary) colorBoundary = createComposerUrlBoundary(urlText);
      var urlLength = colorBoundary(text.slice(match.index, tokenRx.lastIndex), match.index, true);
      tokenRx.lastIndex = match.index + urlLength;
      keepText = text.slice(match.index, tokenRx.lastIndex);
    } else if (color && (color.end <= start || (match.index >= start && color.end <= end))) {
      // Когда граница выделения внутри блока, защищаем отдельно его теги,
      // а текст между ними обрабатываем обычным разбором.
      keepText = text.slice(match.index, color.end);
      tokenRx.lastIndex = color.end;
    } else if (/^\[quote(?:\s|=|\])/i.test(keepText)) {
      if (!quoteEnds) quoteEnds = collectComposerQuoteEnds(text);
      var quoteEndIdx = quoteEnds.get(match.index);
      // Если граница выделения внутри цитаты, разбираем её содержимое между тегами.
      if (quoteEndIdx > match.index && (quoteEndIdx <= start || (match.index >= start && quoteEndIdx <= end))) {
        keepText = text.slice(match.index, quoteEndIdx);
        tokenRx.lastIndex = quoteEndIdx;
      }
    }
    // В предпросмотре содержимое спойлера образует отдельную группу.
    // В __текст ||__ключ__||__ внутренние маркеры не закрывают внешние.
    if (keepText === '||' || keepText === '>!' || keepText === '!<' ||
        (!link && /^\[\/?spoiler[=\]]/i.test(keepText))) {
      var boundary = keepText[0] === '[' ? (keepText[1] === '/' ? '[/spoiler]' : '[spoiler]') : keepText;
      if (spoilerUnderlines.length && spoilerUnderlines.at(-1).close === boundary) {
        underlineWidth = spoilerUnderlines.pop().width;
      } else if (boundary === '||' || boundary === '>!' || boundary === '[spoiler]') {
        var close = boundary === '||' ? '||' : boundary === '>!' ? '!<' : '[/spoiler]';
        spoilerUnderlines.push({ close: close, width: underlineWidth });
        underlineWidth = 0;
      }
    }
    // У длинного ника часть закрывающих подчёркиваний может попасть за
    // лимит в 32 символа. Не отделяем их от подчёркиваний самого имени.
    var plainMention = underlineWidth && /^@&?[\p{L}\p{N}_-]+$/u.test(keepText);
    if (plainMention && keepText.endsWith('_')) {
      var suffix = /^_{1,3}/.exec(text.slice(tokenRx.lastIndex, tokenRx.lastIndex + 3));
      if (suffix) {
        keepText += suffix[0];
        tokenRx.lastIndex += suffix[0].length;
      }
    }
    // Учитываем и токены, которые начались до выделения или заканчиваются после него.
    var tokenEnd = match.index + keepText.length;
    if (link || keepText.startsWith('@') || keepText.startsWith('#')) inlineEnd = tokenEnd;
    // В __@user__ и __https://ex.bo__ закрывающий маркер уже вошёл в токен.
    // Иначе следующее выделение в кавычках или спойлере примем за конец предыдущего.
    if (plainMention && keepText.endsWith('_'.repeat(underlineWidth))) {
      underlineWidth = 0;
    } else if (underlineWidth && (match.groups.bareUrl || plainMention)) {
      var tokenUnderline = /(?<![\\_])_{2,3}(?![\p{L}\p{N}_])/u.exec(keepText);
      if (tokenUnderline && tokenUnderline[0].length === underlineWidth) underlineWidth = 0;
    }
    // У ^(адрес) внешняя скобка попадает в токен адреса. Как в предпросмотре,
    // скобки в самом пути a(b) или a)b не завершают индекс.
    if (pendingIndex) {
      var urlClosesIndex = !insideSpoiler && match.groups.bareUrl &&
        keepText.includes(')', urlBoundary(keepText, match.index));
      if (keepText === ')' || urlClosesIndex) {
        emitComposerGradientToken(pendingIndex, null, tokenEnd);
        inlineEnd = tokenEnd;
        pendingIndex = null;
        pendingIndexTokens.length = 0;
      } else {
        if (match.index < end && tokenEnd > start) pendingIndexTokens.push({ match: match, link: link, end: tokenEnd });
        // Скобки внутри спойлера принадлежат ему. Токены продолжаем собирать
        // на случай, если у внешнего индекса не окажется закрывающей скобки.
        if (!insideSpoiler) {
          indexBody = tokenEnd;
          if (keepText === '||' || keepText === '>!' || /^\[spoiler[=\]]/i.test(keepText)) {
            // Скрываем адреса, подсказки и код, как в предпросмотре. Пробелы
            // сохраняют смещения в textarea. Одного прохода хватит всем индексам.
            if (indexSpoilerText == null) {
              indexSpoilerText = replaceComposerMarkdownTargets(text, links, function (target, start) {
                return ' '.repeat(target.end - 1 - start);
              });
              indexSpoilerText = replaceComposerCode(indexSpoilerText, function (code) { return code.replace(/[^\r\n]/g, ' '); });
              indexSpoilerText = maskComposerBbcodePipes(indexSpoilerText, ' ');
            }
            indexSpoiler.lastIndex = match.index;
            if (indexSpoiler.test(indexSpoilerText)) indexBody = indexSpoiler.lastIndex;
          }
        }
      }
    } else {
      emitComposerGradientToken(match, link, tokenEnd);
    }
  }
  if (pendingIndex) flushPendingComposerIndex();

  function flushPendingComposerIndex() {
    for (var token of pendingIndexTokens) emitComposerGradientToken(token.match, token.link, token.end);
    pendingIndexTokens.length = 0;
    pendingIndex = null;
  }
  function appendPlainGradientPart(plain) {
    var part = { type: 'plain', text: plain };
    // В обычном русском и латинском тексте один символ занимает одну единицу UTF-16.
    // В остальных случаях делим на графемы один раз. Для сплошного цвета нужен
    // только признак наличия текста, делить его на графемы не нужно.
    if (forGradient && /[^\x00-\u02ffа-яА-ЯёЁ…–—„“”]/.test(plain)) {
      part.chars = [];
      for (var item of getComposerGradientSegments(plain)) {
        part.chars.push(item.segment);
        if (!/\s/.test(item.segment)) plainCharTotal++;
      }
    } else {
      plainCharTotal += plain.replace(/\s+/g, '').length;
    }
    parts.push(part);
  }
  function emitComposerGradientToken(match, link, tokenEnd) {
    if (tokenEnd <= start) return;
    if (match.index > lastIdx) {
      appendPlainGradientPart(text.slice(lastIdx, match.index));
    }
    lastIdx = Math.min(end, tokenEnd);
    var tokenStart = Math.max(start, match.index);
    if (inlineSpoilers.has(match.index) || match.groups.shortIndex) {
      // Короткий индекс и простой спойлер получают один внешний оттенок.
      // Не трогаем чужую разметку и обрезанные выделением края.
      var fragment = text.slice(tokenStart, lastIdx);
      if (tokenStart === match.index && lastIdx === tokenEnd &&
          (match.groups.shortIndex || /^[\p{L}\p{N} .,!?…—–-]+$/u.test(fragment.slice(2, -2)))) {
        // Если за текстом сразу идёт скобка, [/color](...) станет ссылкой.
        while (lastIdx < end && text[lastIdx] === '(') lastIdx++;
        parts.push({ type: 'atomic', text: text.slice(tokenStart, lastIdx) });
        plainCharTotal++;
      } else {
        parts.push({ type: 'keep', text: fragment });
      }
      return;
    }
    if (partial && !match.quotedCode && (start > match.index || end < tokenEnd)) {
      var keepText = text.slice(match.index, tokenEnd);
      // Разбираем всю подпись или строку цитаты, чтобы распознать и обрезанные выделением смайлы.
      var ranges = match.indices.groups;
      var body = link ? (!link.image && [link.labelStart, link.labelEnd]) : ranges.mdQuote || match.urlLabel;
      // [OK] в подписи — обычное слово в скобках. Настоящие парные теги и
      // служебные одиночные теги остаются нетронутыми при выделении их части.
      if (!body && inLinkLabel && /^\[[a-z0-9_-]+\]$/i.test(keepText) &&
          !/^\[(?:br|hr|upl-[^\]]+)\]$/i.test(keepText) &&
          !text.toLowerCase().includes('[/' + keepText.slice(1).toLowerCase())) {
        body = [match.index + 1, tokenEnd - 1];
      }
      if (body && tokenStart < body[1] && lastIdx > body[0]) {
        var from = Math.max(tokenStart, body[0]);
        var to = Math.min(lastIdx, body[1]);
        var inner = splitComposerGradientParts(text.slice(body[0], body[1]), from - body[0], to - body[0], forGradient, !!link);
        if (tokenStart < from) parts.push({ type: 'keep', text: text.slice(tokenStart, from) });
        for (var part of inner.parts) parts.push(part);
        plainCharTotal += inner.plainCharTotal;
        if (to < lastIdx) parts.push({ type: 'keep', text: text.slice(to, lastIdx) });
        return;
      }
    }
    parts.push({ type: 'keep', text: text.slice(tokenStart, lastIdx) });
  }
  if (lastIdx < end) {
    appendPlainGradientPart(text.slice(lastIdx, end));
  }
  return {
    parts: parts,
    plainCharTotal: plainCharTotal
  };
}

function computeGradientStepSize(plainCharTotal, stopsCount) {
  if (plainCharTotal <= 10) return 1;
  var targetSegments = Math.max(12, Math.min(20, (Number(stopsCount) || 2) * 4));
  var minStep = plainCharTotal <= 28 ? 2 : 3;
  return Math.max(minStep, Math.ceil(plainCharTotal / targetSegments));
}

// Перед [/color] одиночный слеш экранирует скобку. Пары слешей уже
// защищены разбором токенов. Пробелы и оставшиеся слеши оставляем снаружи.
function getComposerColorEnd(text, solid) {
  var end = text.length;
  var tail = solid ? /[ \t\\]/ : /[\s\\]/;
  while (end && tail.test(text[end - 1])) end--;
  return end;
}

function flushPendingGradientText(pendingText, activeColor) {
  if (!pendingText) return '';
  var inner = pendingText.slice(0, getComposerColorEnd(pendingText, false));
  if (inner && activeColor) {
    return '[color=' + activeColor + ']' + inner + '[/color]' + pendingText.slice(inner.length);
  }
  return pendingText;
}

function renderMultiStopGradientParts(parsed, stops, seenOffset, stepSize) {
  var totalPlain = parsed.plainCharTotal;
  if (totalPlain === 0) return '';
  var bucketCount = stepSize === 1 ? totalPlain : Math.ceil(totalPlain / stepSize);
  var out = '';
  var vPos = seenOffset || 0;
  // Сегмент градиента может продолжаться после ссылки или переноса строки.
  // Цвет в нём одинаковый, достаточно смешать оттенки один раз.
  var previousBucket = -1;
  var col;

  for (var p = 0; p < parsed.parts.length; p++) {
    var part = parsed.parts[p];
    if (part.type === 'keep') {
      out += part.text;
      continue;
    }
    var chars = part.type === 'atomic' ? [part.text] : part.chars || part.text;
    var activeColor = '';
    var pendingText = '';
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      if (ch === '\r' || ch === '\n' || ch === '\r\n') {
        out += flushPendingGradientText(pendingText, activeColor) + ch;
        pendingText = '';
        activeColor = '';
      } else if (ch === '(') {
        // Скобка остаётся с предыдущей буквой или перед первым тегом.
        // Иначе EXBO читает [color=…](...) как ссылку.
        pendingText += ch;
        vPos++;
      } else if (part.type !== 'atomic' && /\s/.test(ch)) {
        pendingText += ch;
      } else {
        var bucketIdx = stepSize === 1 ? vPos : Math.floor(vPos / stepSize);
        if (bucketIdx !== previousBucket) {
          previousBucket = bucketIdx;
          var t = bucketCount <= 1 ? 0 : Math.min(1, bucketIdx / (bucketCount - 1));
          col = sampleGradientStopsColor(stops, t);
        }
        // Не ставим тег между слешем и следующей буквой пути, а также
        // внутри многоточия, которое форум оформляет одним символом.
        if (activeColor && activeColor !== col && chars[i - 1] !== '\\' &&
            !(ch === '.' && chars[i - 1] === '.')) {
          out += flushPendingGradientText(pendingText, activeColor);
          pendingText = ch;
          activeColor = col;
        } else if (!activeColor) {
          if (pendingText) out += pendingText;
          pendingText = ch;
          activeColor = col;
        } else {
          pendingText += ch;
        }
        vPos += 1;
      }
    }
    out += flushPendingGradientText(pendingText, activeColor);
  }
  return out;
}

function buildComposerGradientBbcode(rawText, stopsOrStart, endOpt, selectionStart, selectionEnd) {
  var text = String(rawText || '');
  if (!text) return '';
  var stops = Array.isArray(stopsOrStart)
    ? normalizeComposerGradientStops(stopsOrStart)
    : normalizeComposerGradientStops([stopsOrStart, endOpt]);
  var start = selectionStart ?? 0;
  var end = selectionEnd ?? text.length;
  if (start > 0 || end < text.length) {
    // Смещения textarea заданы в UTF-16. Если выбрана только часть графемы,
    // возвращаем этот край без тегов, сохраняя исходные границы замены.
    var segments = getComposerGradientSegments(text);
    var first = segments.containing(start);
    var last = segments.containing(end);
    if (first && first.index < start) start = first.index + first.segment.length;
    if (last && last.index < end) end = last.index;
    if (end <= start) return text.slice(selectionStart, selectionEnd);
  }
  var parsed = splitComposerGradientParts(text, start, end, true);
  if (parsed.plainCharTotal === 0) return text.slice(selectionStart, selectionEnd);
  var stepSize = computeGradientStepSize(parsed.plainCharTotal, stops.length);
  return text.slice(selectionStart ?? 0, start) + renderMultiStopGradientParts(parsed, stops, 0, stepSize) +
    text.slice(end, selectionEnd);
}

function applyAutoGradientToComposerText(rawText, stopsOrStart, endOpt) {
  var text = String(rawText == null ? '' : rawText);
  if (!text || !/\S/.test(text)) return text;
  var stops = Array.isArray(stopsOrStart)
    ? normalizeComposerGradientStops(stopsOrStart)
    : normalizeComposerGradientStops([stopsOrStart, endOpt]);
  var parsed = splitComposerGradientParts(text, 0, text.length, true);
  if (parsed.plainCharTotal === 0) return text;
  var stepSize = computeGradientStepSize(parsed.plainCharTotal, stops.length);
  return renderMultiStopGradientParts(parsed, stops, 0, stepSize);
}
