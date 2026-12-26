// @ts-nocheck
// Предпросмотр разметки поста и счётчики композитора (`renderComposerMarkupPreview`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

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
  if (!/^https?:\/\/[^\s"'<>]+$/i.test(s)) {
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

function renderPreviewColors(html) {
  var colors = collectComposerColorBlocks(html);
  if (!colors.size) return html;
  var closing = new Set();
  return html.replace(/\[(?:color=[^\]\r\n]+|\/color)\]/gi, function (tag, index) {
    if (closing.has(index)) return '</span>';
    var block = colors.get(index);
    if (!block || !/^(?:#[0-9a-f]{3,6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|[a-z]{3,20})$/i.test(block.color)) return tag;
    closing.add(block.close);
    return '<span style="color:' + block.color + '">';
  });
}

function renderComposerMarkupPreview(rawText) {
  var text = String(rawText || '');
  if (!text.trim()) {
    return '<span class="fp-prev-empty">Начните печатать сообщение — здесь появится предпросмотр Markdown и BBCode.</span>';
  }
  var MAX_MARKUP_PREVIEW_CHARS = 12000;
  if (text.length > MAX_MARKUP_PREVIEW_CHARS) {
    var headEscaped = escapePreviewHtml(text.slice(0, MAX_MARKUP_PREVIEW_CHARS)).replace(/\r\n|\r|\n/g, '<br>');
    return '<div class="fp-prev-empty">Упрощённый предпросмотр: показаны первые ' + MAX_MARKUP_PREVIEW_CHARS + ' из ' + text.length + ' симв.</div><br>' + headEscaped;
  }

  var codeTokens = [];
  var stashCode = function (codeContent, isBlock) {
    var token = '@@FPCODE' + codeTokens.length + '@@';
    codeTokens.push(
      isBlock
        ? '<pre class="fp-prev-code"><code>' + escapePreviewHtml(codeContent.replace(/^\n+|\n+$/g, '')) + '</code></pre>'
        : '<code class="fp-prev-inline-code">' + escapePreviewHtml(codeContent) + '</code>'
    );
    return token;
  };

  var staged = text
    .replace(/```([a-z0-9_-]*)\n?([\s\S]*?)```/gi, function (_m, _lang, inner) {
      return stashCode(inner, true);
    })
    .replace(/~~~([a-z0-9_-]*)\n?([\s\S]*?)~~~/gi, function (_m, _lang, inner) {
      return stashCode(inner, true);
    })
    .replace(/\[code\]([\s\S]*?)\[\/code\]/gi, function (_m, inner) {
      return stashCode(inner, true);
    })
    .replace(/`([^`\n]+)`/g, function (_m, inner) {
      return stashCode(inner, false);
    });

  // В уже экранированном тексте временно прячем служебные символы от Markdown и BBCode.
  // Введённое вручную &#95; здесь имеет вид &amp;#95; и останется буквальным.
  var protectPreviewChar = function (ch) { return '&#' + ch.charCodeAt(0) + ';'; };
  var protectPreviewName = function (name) { return name.replace(/_/g, protectPreviewChar); };
  var html = escapePreviewHtml(staged);

  // Blockquotes & spoilers (BBCode + Markdown > quote)
  html = html.replace(/\[quote(?:=([^\]]+))?\]([\s\S]*?)\[\/quote\]/gi, function (_m, author, body) {
    var cleanAuthor = author ? author.trim().replace(/^(?:&quot;|&#39;|"|')+|(?:&quot;|&#39;|"|')+$/g, '').trim() : '';
    var head = cleanAuthor ? '<div class="fp-prev-quote-author">' + protectPreviewName(cleanAuthor) + '</div>' : '';
    return '<blockquote class="fp-prev-quote">' + head + body.trim() + '</blockquote>';
  });
  html = html.replace(/\[spoiler(?:=([^\]]+))?\]([\s\S]*?)\[\/spoiler\]/gi, function (_m, title, body) {
    var cap = title ? title.trim().replace(/^(?:&quot;|&#39;|"|')+|(?:&quot;|&#39;|"|')+$/g, '').trim() : 'Спойлер';
    return '<details class="fp-prev-spoiler" open><summary>' + cap + '</summary><div>' + body.trim() + '</div></details>';
  });
  html = html.replace(/\[list(?:=([1aAiI]))?\]([\s\S]*?)\[\/list\]/gi, function (_m, ordered, inner) {
    var tag = ordered ? 'ol' : 'ul';
    var parts = String(inner || '').split(/\[\*\]/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!parts.length) return '';
    return '<' + tag + ' class="fp-prev-list">' + parts.map(function (item) {
      return '<li>' + item + '</li>';
    }).join('') + '</' + tag + '>';
  });
  // Markdown tables (header | separator | rows)
  html = html.replace(/(^|\n)(\|[^\n]+\|\n\|(?:[ \t]*:?-{1,}:?[ \t]*\|)+(?:\n\|[^\n]+\|)*)/g, function (_m, lead, block) {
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
        return '<tr>' + headers.map(function (_h, idx) {
          return '<td>' + (cells[idx] != null ? cells[idx] : '') + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody>'
      : '';
    return lead + '<table class="fp-prev-table">' + thead + tbody + '</table>';
  });

  html = html.replace(/&gt;!([^\n]*?)!&lt;/g, function (_m, body) {
    return '<details class="fp-prev-spoiler" open><summary>Спойлер</summary><div>' + body.trim() + '</div></details>';
  });
  html = html.replace(/(^|\n)((?:&gt;![^\n]*(?:\n|$))+)/g, function (_m, lead, block) {
    var body = block.trimEnd().split('\n').map(function (line) {
      return line.replace(/^&gt;! ?/, '');
    }).join('\n');
    return lead + '<details class="fp-prev-spoiler" open><summary>Спойлер</summary><div>' + body + '</div></details>';
  });
  html = html.replace(/\|\|([^|\n]+)\|\|/g, function (_m, body) {
    return '<details class="fp-prev-spoiler" open><summary>Спойлер</summary><div>' + body.trim() + '</div></details>';
  });
  html = html.replace(/(^|\n)((?:&gt;(?!!)[ \t]?[^\n]*(?:\n|$))+)/g, function (_m, lead, qBlock) {
    var lines = qBlock.replace(/\n$/, '').split('\n').map(function (l) {
      return l.replace(/^&gt;[ \t]?/, '');
    });
    return lead + '<blockquote class="fp-prev-quote">' + lines.join('\n') + '</blockquote>';
  });
  html = html.replace(/(^|\n)(#{1,3})[ \t]+([^\n]+)/g, function (_m, lead, hashes, heading) {
    return lead + '<div class="fp-prev-h fp-prev-h' + hashes.length + '">' + heading + '</div>';
  });
  html = html.replace(/(^|\n)(?:---|\*\*\*|___)[ \t]*(?=\n|$)/g, '$1<hr class="fp-prev-hr">');
  html = html.replace(/(^|\n)[-*+] \[( |x|X)\] ([^\n]+)/g, function (_m, lead, checked, label) {
    var mark = checked.toLowerCase() === 'x' ? '☑' : '☐';
    return lead + '<div class="fp-prev-task"><span class="fp-prev-task-box">' + mark + '</span> ' + label + '</div>';
  });
  html = html.replace(/(^|\n)((?:[ \t]*[-*+][ \t]+[^\n]+(?:\n|$))+)/g, function (_m, lead, listBlock) {
    var items = listBlock.replace(/\n$/, '').split('\n').map(function (l) {
      return '<li>' + l.replace(/^[ \t]*[-*+][ \t]+/, '') + '</li>';
    }).join('');
    return lead + '<ul class="fp-prev-list">' + items + '</ul>';
  });
  html = html.replace(/(^|\n)((?:[ \t]*\d+[.)][ \t]+[^\n]+(?:\n|$))+)/g, function (_m, lead, listBlock) {
    var items = listBlock.replace(/\n$/, '').split('\n').map(function (l) {
      return '<li>' + l.replace(/^[ \t]*\d+[.)][ \t]+/, '') + '</li>';
    }).join('');
    return lead + '<ol class="fp-prev-list">' + items + '</ol>';
  });

  // Картинка — единый элемент внутри выделения. Не даём разметке менять
  // её атрибуты и адреса ссылок. Пользовательский амперсанд уже экранирован.
  var inlineTokens = [];
  function stashPreviewInline(value) {
    return '&#FPINLINE' + (inlineTokens.push(value) - 1) + ';';
  }
  function previewImage(url, alt) {
    return stashPreviewInline('<img class="fp-prev-img" src="' + url + '" alt="' + alt + '" referrerpolicy="no-referrer">');
  }
  function markdownLinks(value, images) {
    var links = scanComposerMarkdownLinks(value);
    if (!links.size) return value;
    var out = '';
    var offset = 0;
    for (var i = 0; i < value.length; i++) {
      var link = links.get(i);
      if (!link || link.image !== images) continue;
      var url = value.slice(link.labelEnd + 2, link.end - 1).replace(/\\([\\()[\]])/g, '$1');
      var safe = sanitizePreviewHref(url);
      if (!safe) continue;
      var label = value.slice(link.labelStart, link.labelEnd);
      out += value.slice(offset, i);
      if (images) {
        out += previewImage(safe, label.replace(/<[^>]*>/g, '').replace(/"/g, '&quot;'));
      } else {
        label = label.replace(/\\([\\[\]])/g, function (_m, ch) { return protectPreviewChar(ch); });
        out += '<a class="fp-prev-link" href="' + stashPreviewInline(safe) + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
      }
      offset = link.end;
      i = offset - 1;
    }
    return out + value.slice(offset);
  }
  html = markdownLinks(html, true);
  html = html.replace(/\[img\](https?:\/\/[^\s\[]+)\[\/img\]/gi, function (_m, url) {
    var safe = sanitizePreviewHref(url);
    if (!safe) return '';
    return previewImage(safe, 'Изображение');
  });
  html = html.replace(/\[upl-image-preview\b([^\]]*)\]/gi, function (_m, attrs) {
    var urlM = attrs.match(/\burl=(?:&quot;|&#39;|"|')?(https?:\/\/[^\s"'\]<>]+)(?:&quot;|&#39;|"|')?/i);
    var rawUrl = urlM ? urlM[1].replace(/&amp;/g, '&') : '';
    var safe = sanitizePreviewHref(rawUrl);
    if (!safe) return '';
    var altM = attrs.match(/\balt=(?:&quot;|&#39;|"|')?([^"'\]]+)/i);
    var altTxt = altM && altM[1] && altM[1] !== '{TEXT?}' ? altM[1].trim() : 'Изображение';
    return previewImage(safe.replace(/&/g, '&amp;'), altTxt);
  });
  html = markdownLinks(html, false);
  html = html.replace(/\[url=(https?:\/\/[^\s\]]+)\]([\s\S]*?)\[\/url\]/gi, function (_m, url, label) {
    var safe = sanitizePreviewHref(url);
    if (!safe) return label;
    return '<a class="fp-prev-link" href="' + safe + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
  });
  html = html.replace(/\[url\](https?:\/\/[^\s\[]+)\[\/url\]/gi, function (_m, url) {
    var safe = sanitizePreviewHref(url);
    if (!safe) return url;
    return '<a class="fp-prev-link" href="' + safe + '" target="_blank" rel="noopener noreferrer">' + safe + '</a>';
  });

  // Inline BBCode + Markdown emphasis
  // Внутри выделения встречаются и короткие имена (:cat_:), и коды каталога (:7tv~ID~имя:).
  html = html.replace(composerEmotePattern, function (code) {
    return code.replace(/[_~*^]/g, protectPreviewChar);
  });
  html = html.replace(/(<[^>]+>)|([\^~])\(([^<>()\n]+)\)/g, function (match, tag, marker, value) {
    if (tag) return match;
    var element = marker === '^' ? 'sup' : 'sub';
    return '<' + element + '>' + value + '</' + element + '>';
  });
  var previewMentionPattern = /(?:@(?:&amp;)?(?:&quot;(?:(?!&quot;)[^\n])+&quot;|"[^"\n]+"|[a-zA-Zа-яА-ЯёЁ0-9_.-]{1,64}#[pgu]?\d+|[a-zA-Zа-яА-ЯёЁ0-9_-]{2,32})(?:#[pgu]?\d+)?|#(?:&amp;)?(?:&quot;(?:(?!&quot;)[^\n])+&quot;|"[^"\n]+"|[a-zA-Zа-яА-ЯёЁ0-9_.-]{1,64})#[pgu]?\d+)/g;
  // В простом @ник начало выделения уже запрещено после @. Оставляем закрывающий _ у _@ник_.
  html = html.replace(previewMentionPattern, function (mention) {
    return /[&#]/.test(mention) ? protectPreviewName(mention) : mention;
  });
  // Выделение может охватывать индекс целиком, но не пересекать границы прочих HTML-тегов.
  var previewEmphasis = /<[^>]+>|https?:\/\/[^\s<>]+|(?<![\\@\p{L}\p{N}_])(_{1,3})(?![\s_])((?:[^\n<>_]|(?<=\S)_|<sub>[^<>\n]+<\/sub>|<sup>[^<>\n]+<\/sup>)+?)(?<![\\\s_])\1(?![\p{L}\p{N}_])/giu;
  html = html
    .replace(previewEmphasis, function (match, marks, inner) {
      if (!marks) return match;
      if (marks.length >= 2) inner = '<strong>' + inner + '</strong>';
      return marks.length === 2 ? inner : '<em>' + inner + '</em>';
    })
    .replace(/\[center\]([\s\S]*?)\[\/center\]/gi, '<div class="fp-prev-center">$1</div>')
    .replace(/\[size=(\d{1,2})\]([\s\S]*?)\[\/size\]/gi, function (_m, sz, inner) {
      var clamped = clampNumber(sz, 10, 32, 14);
      return '<span style="font-size:' + clamped + 'px">' + inner + '</span>';
    })
    .replace(/\[sup\]([\s\S]*?)\[\/sup\]/gi, '<sup>$1</sup>')
    .replace(/\[sub\]([\s\S]*?)\[\/sub\]/gi, '<sub>$1</sub>')
    .replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<strong>$1</strong>')
    .replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<em>$1</em>')
    .replace(/\[u\]([\s\S]*?)\[\/u\]/gi, '<u>$1</u>')
    .replace(/\[s\]([\s\S]*?)\[\/s\]/gi, '<del>$1</del>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>')
    .replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
  html = renderPreviewColors(html)
    .replace(/&#(42|91|92|93|94|95|126);/g, function (_m, code) { return String.fromCharCode(code); })
    .replace(
      new RegExp('(<[^>]+>)|(?<=^|[\\s(>])(' + previewMentionPattern.source + ')', 'g'),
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

  html = html.replace(/&#FPINLINE(\d+);/g, function (_m, index) { return inlineTokens[index]; });
  for (var i = 0; i < codeTokens.length; i++) {
    // split/join instead of replace: a string replacement would expand `$$`, `$&` and `$'` in code.
    html = html.split('@@FPCODE' + i + '@@').join(codeTokens[i]);
  }
  return html;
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
