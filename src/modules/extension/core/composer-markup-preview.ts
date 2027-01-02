// @ts-nocheck
// Предпросмотр разметки поста и счётчики композитора (`renderComposerMarkupPreview`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Предпросмотр и «Снять оформление» закрывают зачёркивание только парой ~~.
// Одиночная тильда в тексте, например в «Цена ~500», остаётся на месте.
var composerStrikePattern = /~~([^~\n](?:[^~\n]|~(?!~))*)~~/g;

function escapePreviewHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizePreviewHref(rawUrl) {
  var s = String(rawUrl || '').trim();
  if (!/^https?:\/\/[^\s"'<>]+$/i.test(s) || /&#FP(?:CODE|INLINE|TARGET)/.test(s)) {
    return '';
  }
  return s;
}

function countComposerStats(rawText) {
  var text = String(rawText || '');
  var trimmed = text.trim();
  return {
    chars: text.length,
    charsNoSpaces: text.replace(/\s+/g, '').length,
    words: trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0,
    lines: text ? text.split(/\r\n|\r|\n/).length : 0
  };
}

function renderPreviewColors(html, inlineTokens) {
  // Все примеры кода уже заменены метками. После преобразования списка в HTML
  // отступ перед заголовком выглядел бы как начало нового блока кода.
  var colors = collectComposerColorBlocks(html, true);
  if (!colors.size) return html;
  // Теги цвета не образуют границу слова перед @. Отложим их до разбора упоминаний.
  function colorToken(value) {
    return '&#FPCOLOR' + (inlineTokens.push(value) - 1) + ';';
  }
  var closing = new Set();
  return html.replace(/\[(?:color=[^\[\]\r\n]+|\/color)\]/gi, function (tag, index) {
    if (closing.has(index)) return colorToken('</span>');
    var block = colors.get(index);
    if (!block || !/^(?:#[0-9a-f]{3,6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|[a-z]{3,20})$/i.test(block.color)) return tag;
    closing.add(block.close);
    return colorToken('<span style="color:' + block.color + '">');
  });
}

var composerPreviewSpoilerOpen = '<details class="fp-prev-spoiler" open><summary>Спойлер</summary><div>';
var composerPreviewSpoilerClose = '</div></details>';

function renderPreviewInlineSpoilers(html) {
  if (!html.includes('||') && !html.includes('&gt;!')) return html;
  var replacements = new Map(), tail = '';
  var images = html.includes('&gt;![') ? scanComposerMarkdownLinks(html, true) : null;
  // EXBO включает маркеры, написанные вплотную к пути URL, в сам адрес.
  // После одного домена без пути (https://ex.bo||текст||) спойлер работает.
  var urlEnds = new Set();
  if (/https?:\/\//i.test(html)) {
    var pattern = new RegExp(composerBareUrlHead + createComposerBareUrlTail(composerUrlChar), 'gi');
    forEachComposerUrl(html, pattern, true, function (from, to) {
      if (/^https?:\/\/[^/]+\//i.test(html.slice(from, to))) urlEnds.add(to);
    });
  }
  scanComposerSpoilers(html, true, function (from, to, width, throughEnd) {
    // Перед пробелом или началом Markdown-ссылки EXBO отделяет маркер от пути.
    if (urlEnds.has(from) && !/^(?:!?\s|\[)/.test(html.slice(from + width, from + width + 2))) {
      replacements.set(from, '<span class="fp-prev-warning" role="note">Текст может быть виден в ссылке. Поставьте пробел между адресом и спойлером.</span> ' +
        (width === 2 ? '|' : '&gt;!'));
      return;
    }
    if (width !== 2 && images?.get(from + width - 1)?.image) {
      // >![текст](адрес)!< EXBO разбирает как картинку без спойлера.
      // Предупредим автора, не запрашивая картинку вместо ссылки.
      replacements.set(from, '<span class="fp-prev-warning" role="note">Ссылка не скрыта. Поставьте пробел после &gt;! перед ссылкой.</span> ');
      replacements.set(to - width, '');
      return;
    }
    replacements.set(from, composerPreviewSpoilerOpen);
    if (width === 2) replacements.set(from + 1, '');
    if (throughEnd) tail += composerPreviewSpoilerClose;
    else {
      replacements.set(to - width, composerPreviewSpoilerClose);
      if (width === 2) replacements.set(to - 1, '');
    }
  });
  // Заменяем только метки. Вложение двух разных видов спойлеров не меняет
  // смещения, а соседние пары не забирают друг у друга закрывающие черты.
  var depth = 0;
  return html.replace(/&gt;!(?:&lt;)?|!&lt;|\|/g, function (mark, index) {
    // В &gt;!&lt; сканер может выбрать как начало, так и конец спойлера.
    var before = '', after = '';
    if (mark === '&gt;!&lt;') {
      if (replacements.has(index + 4)) {
        before = '&gt;';
        index += 4;
        mark = '!&lt;';
      } else {
        mark = '&gt;!';
        after = '&lt;';
      }
    }
    var replacement = replacements.get(index);
    if (replacement === composerPreviewSpoilerOpen) depth++;
    if (replacement === composerPreviewSpoilerClose) depth--;
    if (replacement == null && depth && mark === '&gt;!') replacement = '&#62;!';
    return before + (replacement ?? mark) + after;
  }) + tail;
}

function renderPreviewLists(html) {
  html = html.replace(/(^|\n)[-*+] \[( |x|X)\] ([^\n]+)/g, function (_m, lead, checked, label) {
    var mark = checked.toLowerCase() === 'x' ? '☑' : '☐';
    return lead + '<div class="fp-prev-task"><span class="fp-prev-task-box">' + mark + '</span> ' + label + '</div>';
  });
  html = html.replace(/(^|\n)((?:[ \t]*[-*+][ \t]+[^\n]+(?:\n|$))+)/g, function (_m, lead, listBlock) {
    var items = listBlock.replace(/\n$/, '').split('\n').map(function (l) {
      return '<li>' + l.replace(/^[ \t]*[-*+][ \t]+/, '') + '</li>';
    }).join('');
    return lead + '<ul class="fp-prev-list">' + items + '</ul>' + (listBlock.endsWith('\n') ? '\n' : '');
  });
  html = html.replace(/(^|\n)((?:[ \t]*\d+[.)][ \t]+[^\n]+(?:\n|$))+)/g, function (_m, lead, listBlock) {
    var items = listBlock.replace(/\n$/, '').split('\n').map(function (l) {
      return '<li>' + l.replace(/^[ \t]*\d+[.)][ \t]+/, '') + '</li>';
    }).join('');
    return lead + '<ol class="fp-prev-list">' + items + '</ol>' + (listBlock.endsWith('\n') ? '\n' : '');
  });
  return html;
}

function renderPreviewQuoteBlocks(html) {
  if (!html.includes('&gt;')) return html;
  var lines = html.split('\n');
  var blocks = [], last = -1;
  for (var i = 0; i <= lines.length; i++) {
    var line = lines[i];
    if (line != null && !line.trim()) continue;
    var quote = readComposerQuotePrefix(line || '', 0, true, blocks.length);
    // У цитаты и блочного спойлера один синтаксис. При одном пустом
    // абзаце сохраняются уровни, на которых повторился маркер.
    var keep = line == null || i - last > 2 ? 0 : i - last === 2 ? quote.levels.length : blocks.length;
    while (blocks.length > keep) {
      lines[last] += blocks.pop().spoiler ? composerPreviewSpoilerClose : '</blockquote>';
    }
    if (line == null) break;
    var prefix = '';
    for (var level = 0; level < quote.levels.length; level++) {
      var spoiler = quote.levels[level];
      if (!blocks[level]) {
        blocks.push({ spoiler: spoiler, warned: false });
        prefix += spoiler ? composerPreviewSpoilerOpen : '<blockquote class="fp-prev-quote">';
      } else if (spoiler && !blocks[level].spoiler && !blocks[level].warned) {
        blocks[level].warned = true;
        prefix += '<span class="fp-prev-warning" role="note">Текст после цитаты виден. Оставьте две пустые строки перед спойлером.</span>';
      }
    }
    lines[i] = prefix + line.slice(quote.end);
    last = i;
  }
  return lines.join('\n');
}

// На EXBO «Тема\n---» — заголовок, а «\n\n---» — тире.
function renderPreviewHeadingRules(html, codeTokens) {
  var rule = new RegExp('^(?:[ \\t]*(?:&gt;!? ?)+)?[ \\t]*' + composerRuleLine, 'm');
  if (!rule.test(html)) return html;
  var lines = html.split('\n');
  for (var i = 0; i < lines.length; i++) {
    if (!rule.test(lines[i])) continue;
    var quote = readComposerQuotePrefix(lines[i], 0, true, 0);
    var prefix = lines[i].slice(0, quote.end);
    var mark = lines[i].slice(quote.end).replace(/\r$/, '');
    if (lines[i - 1]) {
      var previous = readComposerQuotePrefix(lines[i - 1], 0, true, 0);
      var title = lines[i - 1].slice(previous.end).trimEnd();
      var sameLevel = previous.levels.length === quote.levels.length;
      if (sameLevel && /^\s*(?:[-*+]|\d+\.)[ \t]/.test(title)) {
        // Без пустой строки EXBO продолжает пункт списка обычным текстом.
        lines[i - 1] += '<br>' + mark.replace(/---/g, '—').replace(/--/g, '–');
        lines[i] = null;
        continue;
      }
      var code = /^\s*&#FPCODE(\d+);/.exec(title);
      if (sameLevel && title && /^(?:=+|-+)[ \t]*$/.test(mark) && !/^[ \t]/.test(prefix) &&
          !/^\s*<(?:div|hr|table|blockquote)\b/.test(title) &&
          !(code && codeTokens[code[1]]?.html.startsWith('<pre'))) {
        var level = !prefix && mark[0] === '=' ? 1 : 2;
        lines[i - 1] = lines[i - 1].slice(0, previous.end) + '<div class="fp-prev-h fp-prev-h' + level + '">' + title + '</div>';
        lines[i] = null;
        continue;
      }
    }
    if (mark === '---' || mark === '--') {
      lines[i] = prefix + (mark === '---' ? '—' : '–');
    } else if (!mark.includes('=') && mark.trim().length >= 3) {
      lines[i] = prefix + '<hr class="fp-prev-hr">';
    }
  }
  return lines.filter(function (line) { return line !== null; }).join('\n');
}

function renderComposerMarkupPreview(rawText) {
  var text = String(rawText || '');
  if (!text.trim()) {
    return '<span class="fp-prev-empty">Начните печатать сообщение — здесь появится предпросмотр Markdown и BBCode.</span>';
  }
  var codeTokens = [];
  // Метки ставим после экранирования, поэтому буквальная метка из сообщения
  // не превратится в разметку. Для alt берём текст кода, для сообщения — тег.
  var html = escapePreviewHtml(text);
  // Прячем адрес и подсказку до разбора блоков, чтобы || в них
  // не открывали спойлер. Подпись по-прежнему может содержать разметку.
  var previewTargets = new Map();
  if (html.includes('](')) {
    html = replaceComposerMarkdownTargets(html, scanComposerMarkdownLinks(html, true), function (target, targetStart) {
      var targetUrl = target.angleUrl ?? html.slice(targetStart, target.urlEnd ?? target.end - 1);
      if (target.angleUrl == null && (/&[lg]t;/.test(targetUrl) || !sanitizePreviewHref(targetUrl))) return null;
      var marker = '&#FPTARGET' + previewTargets.size + ';';
      previewTargets.set(marker, { url: targetUrl, title: target.title, source: html.slice(targetStart, target.end - 1) });
      return marker;
    });
  }
  html = replaceComposerCode(html, function (match, fence, tilde, bbcode, inline, index) {
    var code = inline ?? fence ?? tilde ?? bbcode;
    // Убираем только уровни цитаты и спойлера перед открывающим маркером.
    // У кода с отступом префиксы уже сняты при разборе.
    if (match.includes('\n') && (bbcode == null || match[0] === '[')) {
      var depth = getComposerCodePrefix(html, index).depth;
      if (depth) {
        var prefix = new RegExp('^(?: {0,3}&gt;!? ?){1,' + depth + '}', 'gm');
        code = code.replace(prefix, function (mark, offset) {
          return offset || fence != null || tilde != null ? '' : mark;
        });
      }
    }
    if (inline == null) code = code.replace(/^[\r\n]+|(?<![\r\n])[\r\n]+$/g, '');
    codeTokens.push({
      hasSpoilerClose: /(?:^|[^\\])(?:\\\\)*!&lt;/.test(match.split('\n', 1)[0]),
      text: code,
      html: inline != null
        ? '<code class="fp-prev-inline-code">' + code + '</code>'
        : '<pre class="fp-prev-code"><code>' + code + '</code></pre>'
    });
    return '&#FPCODE' + (codeTokens.length - 1) + ';';
  });

  // В уже экранированном тексте временно прячем служебные символы от Markdown и BBCode.
  // Введённое вручную &#95; здесь имеет вид &amp;#95; и останется буквальным.
  var protectPreviewChar = function (ch) { return '&#' + ch.charCodeAt(0) + ';'; };
  var protectPreviewName = function (name) { return name.replace(/_/g, protectPreviewChar); };

  // Blockquotes & spoilers (BBCode + Markdown > quote)
  html = html.replace(/\[quote(?:=([^\[\]]+))?\](?!\(&#FPTARGET)([\s\S]*?)(\[\/quote\]|$)/gi, function (_m, author, body, close) {
    if (!close) return _m;
    var cleanAuthor = author ? author.trim().replace(/^(?:&quot;|&#39;|"|')+|(?:&quot;|&#39;|"|')+$/g, '').trim() : '';
    var head = cleanAuthor ? '<div class="fp-prev-quote-author">' + protectPreviewName(cleanAuthor) + '</div>' : '';
    return '<blockquote class="fp-prev-quote">' + head + body.trim() + '</blockquote>';
  });
  html = html.replace(/\[spoiler(?:=([^\[\]]+))?\](?!\(&#FPTARGET)([\s\S]*?)(\[\/spoiler\]|$)/gi, function (_m, title, body, close) {
    if (!close) return _m;
    var cap = title ? title.trim().replace(/^(?:&quot;|&#39;|"|')+|(?:&quot;|&#39;|"|')+$/g, '').trim() : 'Спойлер';
    return '<details class="fp-prev-spoiler" open><summary>' + cap + '</summary><div>' + body.trim() + '</div></details>';
  });
  html = html.replace(/\[list(?:=([1aAiI]))?\]([\s\S]*?)(\[\/list\]|$)/gi, function (_m, ordered, inner, close) {
    if (!close) return _m;
    var tag = ordered ? 'ol' : 'ul';
    var parts = String(inner || '').split(/\[\*\]/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!parts.length) return '';
    return '<' + tag + ' class="fp-prev-list">' + parts.map(function (item) {
      return '<li>' + item + '</li>';
    }).join('') + '</' + tag + '>';
  });
  html = maskComposerBbcodePipes(html, '&#124;');
  // Markdown tables (header | separator | rows)
  html = html.replace(composerTablePattern, function (_m, lead, block) {
    var rows = block.trim().split('\n');
    if (rows.length < 2) return lead + block;
    var parseCells = function (r) {
      return r.replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
    };
    var headers = parseCells(rows[0]);
    var bodyRows = rows.slice(2).map(parseCells);
    var thead = '<thead><tr>' + headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead>';
    var tbody = bodyRows.length
      ? '<tbody>' + bodyRows.map(function (cells) {
          // У неполных строк не размножаем пустые ячейки по ширине всей таблицы.
          var missing = headers.length - cells.length;
          var padding = missing > 1 ? '<td colspan="' + missing + '"></td>' : missing === 1 ? '<td></td>' : '';
          return '<tr>' + cells.map(function (cell) {
            return '<td>' + cell + '</td>';
          }).join('') + padding + '</tr>';
      }).join('') + '</tbody>'
      : '';
    return lead + '<table class="fp-prev-table">' + thead + tbody + '</table>';
  });

  html = maskComposerBareUrlPipes(html, true);
  html = renderPreviewInlineSpoilers(html);
  // Закрытый строчный спойлер уже разобран. Если EXBO увидит !< внутри
  // примера до разбора кода, оставшийся >! не откроет блочный спойлер.
  if (codeTokens.some(function (code) { return code.hasSpoilerClose; })) {
    html = html.replace(/^ {0,3}&gt;![^\n]*/gm, function (line) {
      for (var token of line.matchAll(/&#FPCODE(\d+);/g)) {
        if (codeTokens[token[1]].hasSpoilerClose) {
          return '<span class="fp-prev-warning" role="note">Из-за !&lt; внутри кода форум может показать текст. Вынесите пример за спойлер.</span> ' + line;
        }
      }
      return line;
    });
  }
  html = html.replace(/&#124;/g, '|');
  function renderHeading(_m, lead, hashes, heading) {
    return lead + '<div class="fp-prev-h fp-prev-h' + hashes.length + '">' +
      trimComposerHeading(heading).replace(/\\#/g, '#') + '</div>';
  }
  html = html.replace(/^((?: {0,3}(?:&gt;!? ?)+)?[ \t]*(?:(?:[-*+]|\d+\.)[ \t]+)?)(#{1,6})[ \t]+([^\r\n]*)/gm, renderHeading);
  html = renderPreviewHeadingRules(html, codeTokens);
  // Общий префикс цитаты остаётся перед списком. Внутри разбираем те же
  // пункты, что и в основном тексте, включая заголовки и задачи.
  html = html.replace(/^((?: {0,3}&gt;!? ?)+)(?:[-*+]|\d+\.)[ \t][^\n]*(?:\n\1(?:[-*+]|\d+\.)[ \t][^\n]*)*/gm, function (block, prefix) {
    var items = block.split('\n').map(function (line) { return line.slice(prefix.length); });
    return prefix + renderPreviewLists(items.join('\n'));
  });
  html = renderPreviewLists(html);
  html = renderPreviewQuoteBlocks(html).replace(/&#62;!/g, '&gt;!');
  html = html.replace(/\\+(?=\||&gt;!|!&lt;|<details class="fp-prev-spoiler")/g, function (slashes) {
    return slashes.slice(0, Math.floor(slashes.length / 2));
  });

  // Картинка — единый элемент внутри выделения. Не даём разметке менять
  // её атрибуты и адреса ссылок. Пользовательский амперсанд уже экранирован.
  var inlineTokens = [];
  function stashPreviewInline(value) {
    return '&#FPINLINE' + (inlineTokens.push(value) - 1) + ';';
  }
  function previewAttribute(value) {
    return value.replace(/<[^>]*>/g, '').replace(/"/g, '&quot;')
      .replace(/&#FPCODE(\d+);/g, function (_m, index) { return codeTokens[index].text; });
  }
  function previewTitle(value) {
    return value ? ' title="' + previewAttribute(value) + '"' : '';
  }
  function previewImage(url, alt, title) {
    return stashPreviewInline('<img class="fp-prev-img" src="' + url + '" alt="' + previewAttribute(alt) + '"' + previewTitle(title) + ' referrerpolicy="no-referrer">');
  }
  function previewLink(url, label, title) {
    // Маркеры позволяют выделить и подпись, и целую фразу со ссылкой.
    return stashPreviewInline('<a class="fp-prev-link" href="' + url + '"' + previewTitle(title) + ' target="_blank" rel="noopener noreferrer">') +
      label + stashPreviewInline('</a>');
  }
  function markdownLinks(value, images) {
    var links = scanComposerMarkdownLinks(value, true);
    if (!links.size) return value;
    var out = '';
    var offset = 0;
    for (var i = 0; i < value.length; i++) {
      var link = links.get(i);
      if (!link || link.image !== images) continue;
      var url = link.angleUrl ?? value.slice(link.labelEnd + 2, link.urlEnd ?? link.end - 1);
      var target = previewTargets.get(url);
      if (target) {
        url = target.url;
        link.title = target.title;
      }
      var safe = sanitizePreviewHref(url.replace(/\\([\\()[\]]|&[lg]t;)/g, '$1'));
      if (!safe) continue;
      var label = value.slice(link.labelStart, link.labelEnd);
      out += value.slice(offset, i);
      if (images) {
        out += previewImage(safe, label, link.title);
      } else {
        label = label.replace(/\\([\\[\]])/g, function (_m, ch) { return protectPreviewChar(ch); });
        out += previewLink(safe, label, link.title);
      }
      offset = link.end;
      i = offset - 1;
    }
    return out + value.slice(offset);
  }
  html = markdownLinks(html, true);
  html = html.replace(new RegExp('\\[img\\](' + composerHttpUrl + ')\\[\\/img\\]', 'gi'), function (_m, url) {
    var safe = sanitizePreviewHref(url);
    if (!safe) return '';
    return previewImage(safe, 'Изображение');
  });
  html = html.replace(composerUploadTag, function (_m, attrs) {
    var values = {};
    var attr = /(?:^|\s)(url|alt)=(?:&quot;([\s\S]*?)&quot;|&#39;([\s\S]*?)&#39;|([\s\S]*?)(?=\s+[\w-]+=|$))/gi;
    var part;
    while ((part = attr.exec(attrs))) values[part[1].toLowerCase()] = (part[2] ?? part[3] ?? part[4]).trim();
    var safe = sanitizePreviewHref(values.url);
    if (!safe) return '';
    return previewImage(safe, values.alt && values.alt !== '{TEXT?}' ? values.alt : 'Изображение');
  });
  html = markdownLinks(html, false);
  html = html.replace(new RegExp('\\[url=(' + composerHttpUrl + ')\\]([\\s\\S]*?)(\\[\\/url\\]|$)', 'gi'), function (_m, url, label, close) {
    if (!close) return _m;
    var safe = sanitizePreviewHref(url);
    if (!safe) return label;
    return previewLink(safe, label);
  });
  html = html.replace(new RegExp('\\[url\\](' + composerHttpUrl + ')\\[\\/url\\]', 'gi'), function (_m, url) {
    var safe = sanitizePreviewHref(url);
    if (!safe) return url;
    return previewLink(safe, stashPreviewInline(safe));
  });

  // В обычном адресе символы Markdown остаются частью адреса. Оставляем
  // за его пределами внешнее выделение и служебные метки предпросмотра.
  var protectedHtml = '', urlOffset = 0;
  var plainUrl = new RegExp(/&lt;https?:\/\/(?:(?!&[lg]t;)[^\s<>])+&gt;/.source + '|' + composerHttpUrl, 'gi');
  forEachComposerUrl(html, plainUrl, true, function (from, to) {
    protectedHtml += html.slice(urlOffset, from) + stashPreviewInline(html.slice(from, to));
    urlOffset = to;
  });
  html = protectedHtml + html.slice(urlOffset);
  // Inline BBCode + Markdown emphasis
  // Внутри выделения встречаются и короткие имена (:cat_:), и коды каталога (:7tv~ID~имя:).
  html = html.replace(composerEmotePattern, function (code) {
    return code.replace(/[_~*^]/g, protectPreviewChar);
  });
  html = html.replace(/\*(?=\uFE0F?\u20E3)/g, protectPreviewChar);
  // После экранирования \" занимает семь символов. Считываем их целиком.
  var quotedPreviewName = /&quot;(?:\\(?:&quot;|(?!&quot;)[^\n])|(?!&quot;)[^\\\n])+&quot;|"[^"\n]+"/.source;
  var previewMentionPattern = new RegExp(
    '(?:@(?:&amp;)?(?:' + quotedPreviewName + '|[a-zA-Zа-яА-ЯёЁ0-9_.-]{1,64}#[pgu]?\\d+|[a-zA-Zа-яА-ЯёЁ0-9_-]{2,32})(?:#[pgu]?\\d+)?' +
    '|#(?:&amp;)?(?:' + quotedPreviewName + '|[a-zA-Zа-яА-ЯёЁ0-9_.-]{1,64})#[pgu]?\\d+)', 'g');
  // В простых @ник и @&группа оставляем закрывающий маркер у _@ник_.
  // Подчёркивания внутри имени после дефиса не должны открывать курсив.
  html = html.replace(previewMentionPattern, function (mention) {
    if (/[#"]|&quot;/.test(mention)) return mention.replace(/[_*()]/g, protectPreviewChar);
    return mention.replace(/-(_+)(?=[^_])/g, function (_match, marks) {
      return '-' + protectPreviewChar('_').repeat(marks.length);
    });
  });
  // Выделение может охватывать ссылку, цвет или другое выделение целиком.
  // Когда в пару попал только край тега, оставляем маркеры обычным текстом.
  function isWholePreviewFragment(inner) {
    if (!/[<\[]|&#FPINLINE/.test(inner)) return true;
    var stack = [];
    // На разных этапах здесь встречаются исходный BBCode и уже созданные HTML-теги.
    for (var marker of inner.matchAll(/&#FPINLINE(\d+);|<(\/?)([a-z]+)\b[^>]*>|\[(\/?)(color|[bius]|su[bp]|size|center)(?:=[^\]\r\n]+)?\]/gi)) {
      if (marker[1]) {
        var token = inlineTokens[marker[1]];
        if (token.startsWith('<a ')) stack.push('a');
        if (token === '</a>' && stack.pop() !== 'a') return false;
      } else {
        var name = marker[3] || '[' + marker[5].toLowerCase();
        if (name === 'hr' || name === 'br' || name === 'img') continue;
        if (!marker[2] && !marker[4]) stack.push(name);
        else if (stack.pop() !== name) return false;
      }
    }
    return stack.length === 0;
  }
  var pairBody = /(_{1,3})(?![\s_])((?:[^\n<>_]|(?<=\S)_)+?)(?<![\\\s_]|_\[\/color\]\[color=#[a-f\d]{6}\])\1/.source;
  // Цифра в эмодзи 1️⃣ за закрывающим __ не продолжает слово.
  var pair = new RegExp(pairBody + /(?!(?:\[color=#[a-f\d]{6}\])?[\p{L}\p{N}_](?!\uFE0F?\u20E3))/.source, 'iyu');
  var acrossColors;
  function renderPreviewEmphasis(value) {
    if (!value.includes('_')) return value;
    // Одиночное подчёркивание между пробелами остаётся текстом даже
    // на границе цветовых сегментов. Оно не разрывает внешнее выделение.
    value = value.replace(/(?<=\s(?:\[color=#[a-f\d]{6}\])?)_(?=(?:\[\/color\])?\s)/gi, '&#95;');
    // Учитываем буквы соседнего цветового сегмента, иначе теги сами создадут курсив.
    // В *файл_1*_Б_ подчёркивание внутри имени может начинать цветовой сегмент.
    // Если до конца цвета нет пары, оно не может открыть выделение.
    var start = /<[^>]+>|https?:\/\/(?:(?!&#FPGROUP)[^\s<>])+|(?<![\\@\p{L}\p{N}_](?:\[\/color\])?|@&amp;)(_{1,3})(?![\s_]|[^\n<>\[_]*\[\/color\])/giu;
    var plain = /(?:[^\n<>_]|(?<=\S)_)+/yu;
    var checked = [0, 0, 0, 0];
    var checkedColors = [0, 0, 0, 0];
    var result = '', offset = 0, mark;
    while ((mark = start.exec(value))) {
      if (!mark[1]) continue;
      var width = mark[1].length;
      if (mark.index < checked[width]) continue;
      pair.lastIndex = mark.index;
      var match = pair.exec(value);
      if (!match) {
        // До границы обычного текста нет пары такой длины. Не проверяем
        // оставшуюся строку заново для каждого одиночного подчёркивания.
        plain.lastIndex = start.lastIndex;
        if (plain.test(value)) checked[width] = plain.lastIndex;
        continue;
      }
      var inner = match[2];
      if (isWholePreviewFragment(inner)) {
        start.lastIndex = pair.lastIndex;
      } else {
        // В _main.js и «__test_1__» одиночный _ может пересечь тег цвета.
        // Пропускаем проверенный отрезок только для маркеров той же длины.
        checked[width] = pair.lastIndex;
        // В _file__id_ подчёркивание внутри слова может закончить сегмент градиента.
        // Если пара пересекла край цвета, ищем её конец за соседними сегментами.
        if (mark.index < checkedColors[width] || !value.startsWith('[/color][color=', pair.lastIndex)) continue;
        if (!acrossColors) acrossColors = new RegExp(pairBody + /(?!(?:(?:\[\/color\])?\[color=#[a-f\d]{6}\])?[\p{L}\p{N}_])/.source, 'iyu');
        acrossColors.lastIndex = mark.index;
        match = acrossColors.exec(value);
        if (!match) {
          plain.lastIndex = pair.lastIndex;
          if (plain.test(value)) checkedColors[width] = plain.lastIndex;
          continue;
        }
        // Если и эта пара пересекла тег, не проверяем тот же хвост с каждого подчёркивания.
        checkedColors[width] = acrossColors.lastIndex;
        if (!isWholePreviewFragment(match[2])) continue;
        inner = match[2];
        start.lastIndex = acrossColors.lastIndex;
      }
      if (width >= 2) inner = '<strong>' + inner + '</strong>';
      result += value.slice(offset, mark.index) + (width === 2 ? inner : '<em>' + inner + '</em>');
      offset = start.lastIndex;
    }
    return result + value.slice(offset);
  }
  // Если пара не нашлась, оставляем остаток строки целиком. Иначе при вводе
  // незакрытых тегов поиск одной и той же пары повторяется с каждого из них.
  function wrapPreviewBbcode(open, close) {
    return function (match, inner, end) {
      return end ? open + inner + close : match;
    };
  }
  // Разбираем выделение внутри спойлера отдельно от окружающего текста.
  function renderPreviewInlineMarkup(value) {
    value = renderPreviewEmphasis(value);
    if (/\[\/(?:center|size|su[bp]|[bius])\]/i.test(value)) {
      value = value
        .replace(/\[center\]([\s\S]*?)(\[\/center\]|$)/gi, wrapPreviewBbcode('<div class="fp-prev-center">', '</div>'))
        .replace(/\[size=(\d{1,2})\]([\s\S]*?)(\[\/size\]|$)/gi, function (match, sz, inner, end) {
          if (!end) return match;
          var clamped = clampNumber(sz, 10, 32, 14);
          return '<span style="font-size:' + clamped + 'px">' + inner + '</span>';
        })
        .replace(/\[sup\]([\s\S]*?)(\[\/sup\]|$)/gi, wrapPreviewBbcode('<sup>', '</sup>'))
        .replace(/\[sub\]([\s\S]*?)(\[\/sub\]|$)/gi, wrapPreviewBbcode('<sub>', '</sub>'))
        .replace(/\[b\]([\s\S]*?)(\[\/b\]|$)/gi, wrapPreviewBbcode('<strong>', '</strong>'))
        .replace(/\[i\]([\s\S]*?)(\[\/i\]|$)/gi, wrapPreviewBbcode('<em>', '</em>'))
        .replace(/\[u\]([\s\S]*?)(\[\/u\]|$)/gi, wrapPreviewBbcode('<u>', '</u>'))
        .replace(/\[s\]([\s\S]*?)(\[\/s\]|$)/gi, wrapPreviewBbcode('<del>', '</del>'));
    }
    return value
      .replace(/\*\*([^*\n]+)\*\*/g, function (match, inner) {
        return isWholePreviewFragment(inner) ? '<strong>' + inner + '</strong>' : match;
      })
      // Тег цвета сам по себе не граница слова. Проверяем знак по другую сторону тега.
      .replace(/(^|(?:[\s(>«…–—„“”]|&quot;|&#39;)(?:\[\/color\])?|~~|&#FP(?:CODE|INLINE|GROUP)\d+;)\*([^*\n]+)\*(?=(?:\[color=#[a-f\d]{6}\])?(?:[\s).,!?:;<»…–—„“”\p{Extended_Pictographic}\p{Regional_Indicator}]|(?:[#0-9]|&#42;)\uFE0F?\u20E3|&quot;|&#39;)|$|~~|&#FP(?:CODE|INLINE|GROUP)\d+;)/giu, function (match, lead, inner) {
        return isWholePreviewFragment(inner) ? lead + '<em>' + inner + '</em>' : match;
      })
      .replace(composerStrikePattern, function (match, inner) {
        return isWholePreviewFragment(inner) ? '<del>' + inner + '</del>' : match;
      });
  }
  // Спойлеры, индексы и подписи ссылок разбираем изнутри наружу.
  // Незакрытый маркер в соседней подписи не должен забирать начало пары.
  var previewGroups = [];
  function renderPreviewGroupContent(value) {
    if (/[_*~\[]/.test(value)) value = renderPreviewInlineMarkup(value);
    return value.replace(/&#FPGROUP(\d+);/g, function (_m, index) {
      return previewGroups[index];
    });
  }
  function renderPreviewGroup(value) {
    if (value.includes('~') || value.includes('^')) {
      value = value.replace(composerShortIndexPattern, function (match) {
        var element = match[0] === '^' ? 'sup' : 'sub';
        var index = previewGroups.push('<' + element + '>' + match.slice(1, -1) + '</' + element + '>') - 1;
        return '&#FPGROUP' + index + ';';
      });
    }
    // У подписи уже своя группа. Скобка в её тексте не закроет внешний индекс.
    if (value.includes('^(') || value.includes('~(')) {
      // Перед ~(2) могут стоять пары ~~ от соседних зачёркиваний. В ~~(2) индекса нет.
      value = value.replace(/(<[^>]+>)|(\^|(?=~\()(?<=(?:^|[^~])(?:~~)*)~)\(([^<>()\n]+)\)/g, function (match, tag, marker, inner) {
        if (tag || !isWholePreviewFragment(inner)) return match;
        var element = marker === '^' ? 'sup' : 'sub';
        var index = previewGroups.push('<' + element + '>' + renderPreviewGroupContent(inner) + '</' + element + '>') - 1;
        return '&#FPGROUP' + index + ';';
      });
    }
    return renderPreviewGroupContent(value);
  }
  var previewGroupStack = [];
  var previewGroup = '', previewGroupOffset = 0;
  for (var previewGroupTag of html.matchAll(/<details class="fp-prev-spoiler" open>|<\/details>|&#FPINLINE(\d+);/g)) {
    var tag = previewGroupTag[0];
    var element = previewGroupTag[1] == null ? tag : inlineTokens[previewGroupTag[1]];
    var kind = /^<\/?(details|a)\b/.exec(element)?.[1];
    if (!kind) continue;
    previewGroup += html.slice(previewGroupOffset, previewGroupTag.index);
    if (element[1] !== '/') {
      previewGroupStack.push({ before: previewGroup, open: tag, kind: kind });
      previewGroup = '';
    } else if (previewGroupStack.at(-1)?.kind === kind) {
      var parent = previewGroupStack.pop();
      var index = previewGroups.push(parent.open + renderPreviewGroup(previewGroup) + tag) - 1;
      previewGroup = parent.before + '&#FPGROUP' + index + ';';
    } else {
      // Пока идёт ввод, один край спойлера может попасть в alt картинки.
      previewGroup += tag;
    }
    previewGroupOffset = previewGroupTag.index + tag.length;
  }
  var unclosed = previewGroupStack.map(function (item) { return item.before + item.open; }).join('');
  html = renderPreviewGroup(unclosed + previewGroup + html.slice(previewGroupOffset));
  html = renderPreviewColors(html, inlineTokens)
    .replace(/&#(40|41|42|91|92|93|94|95|126);/g, function (_m, code) { return String.fromCharCode(code); })
    .replace(
      new RegExp('(<[^>]+>)|(?=[@#])(?<=(?:^|[\\s(>])(?:&#FPCOLOR\\d+;)*)(' + previewMentionPattern.source + '\\p{M}*)', 'gu'),
      function (match, tag, mention) {
        if (tag) return match;
        return '<span class="fp-prev-mention">' + mention + '</span>';
      }
    );

  html = html.replace(/\r\n|\r|\n/g, '<br>');
  html = html
    .replace(/<\/blockquote><br>/g, '</blockquote>')
    .replace(/<\/table><br>/g, '</table>')
    .replace(/<\/div><br>/g, '</div>')
    .replace(/<hr class="fp-prev-hr"><br>/g, '<hr class="fp-prev-hr">')
    .replace(/<\/ul><br>/g, '</ul>')
    .replace(/<\/ol><br>/g, '</ol>');

  html = html.replace(/&#FP(?:INLINE|COLOR)(\d+);/g, function (_m, index) { return inlineTokens[index]; });
  html = html.replace(/&#FPCODE(\d+);/g, function (_m, index) { return codeTokens[index].html; });
  // Если схема запрещена или ссылка не разобрана, возвращаем экранированный исходник.
  return html.replace(/&#FPTARGET\d+;/g, function (marker) { return previewTargets.get(marker)?.source ?? marker; });
}

function sanitizeGalleryImageUrl(rawUrl) {
  var s = String(rawUrl || '').trim();
  if (!s) return '';
  if (/^data:image\/(?:png|jpeg|jpg|gif|webp|avif|svg\+xml)(?:;charset=utf-8)?[,;]/i.test(s)) {
    return s.length <= 2000000 ? s : '';
  }
  if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) {
    return s.slice(0, 2048);
  }
  return '';
}

function isLikelyEmojiOrIconImage(src, className) {
  var cls = String(className || '').toLowerCase();
  var url = String(src || '').toLowerCase();
  if (/(?:^|\s)(?:emoji|twemoji|avatar|reaction)/i.test(cls)) {
    return true;
  }
  if (/twemoji|\/reactions\/|\/emojis\//i.test(url)) {
    return true;
  }
  return false;
}
