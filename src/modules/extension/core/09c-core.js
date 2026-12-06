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
      '@"(?:\\\\.|[^"\\n])+"(?:#[pgu]?\\d+)?',
      '@&"(?:\\\\.|[^"\\n])+"(?:#[pgu]?\\d+)?',
      '#&?"(?:\\\\.|[^"\\n])+"#[pgu]?\\d+',
      '[@#]&?[^\\s@"\'\\[\\]()<>#]{1,64}#[pgu]?\\d+',
      '@&[a-zA-Zа-яА-ЯёЁ0-9_-]{2,32}',
      '@[a-zA-Zа-яА-ЯёЁ0-9_-]{2,32}'
    ];
  }

  function withProtectedComposerMentions(rawText, transformFn) {
    var text = String(rawText == null ? '' : rawText);
    if (!text || typeof transformFn !== 'function') return text;
    var saved = [];
    var mentionRx = new RegExp(getComposerMentionPatterns().join('|'), 'g');
    var stashed = text.replace(mentionRx, function (match) {
      var idx = saved.length;
      saved.push(match);
      return '\uE000FPMNT' + idx + '\uE001';
    });
    var result = transformFn(stashed);
    if (!saved.length || typeof result !== 'string') return result;
    return result.replace(/\uE000FPMNT(\d+)\uE001/g, function (_m, idxStr) {
      var idx = Number(idxStr);
      return idx >= 0 && idx < saved.length ? saved[idx] : _m;
    });
  }

  function stripComposerFormatting(rawText) {
    var text = String(rawText == null ? '' : rawText);
    if (!text) return '';
    return withProtectedComposerMentions(text, function (safeText) {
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
        .replace(/[\^~]\(([^()\n]+)\)/g, '$1')
        .replace(/\*\*([^*\n]+)\*\*/g, '$1')
        .replace(/__([^_\n]+)__/g, '$1')
        .replace(/~~([^~\n]+)~~/g, '$1')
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

  var EN_TO_RU_LAYOUT_MAP = {
    '`': 'ё', '~': 'Ё',
    'q': 'й', 'w': 'ц', 'e': 'у', 'r': 'к', 't': 'е', 'y': 'н', 'u': 'г', 'i': 'ш', 'o': 'щ', 'p': 'з', '[': 'х', ']': 'ъ',
    'Q': 'Й', 'W': 'Ц', 'E': 'У', 'R': 'К', 'T': 'Е', 'Y': 'Н', 'U': 'Г', 'I': 'Ш', 'O': 'Щ', 'P': 'З', '{': 'Х', '}': 'Ъ',
    'a': 'ф', 's': 'ы', 'd': 'в', 'f': 'а', 'g': 'п', 'h': 'р', 'j': 'о', 'k': 'л', 'l': 'д', ';': 'ж', "'": 'э',
    'A': 'Ф', 'S': 'Ы', 'D': 'В', 'F': 'А', 'G': 'П', 'H': 'Р', 'J': 'О', 'K': 'Л', 'L': 'Д', ':': 'Ж', '"': 'Э',
    'z': 'я', 'x': 'ч', 'c': 'с', 'v': 'м', 'b': 'и', 'n': 'т', 'm': 'ь', ',': 'б', '.': 'ю', '/': '.',
    'Z': 'Я', 'X': 'Ч', 'C': 'С', 'V': 'М', 'B': 'И', 'N': 'Т', 'M': 'Ь', '<': 'Б', '>': 'Ю', '?': ','
  };

  var RU_TO_EN_LAYOUT_MAP = {
    'ё': '`', 'Ё': '~',
    'й': 'q', 'ц': 'w', 'у': 'e', 'к': 'r', 'е': 't', 'н': 'y', 'г': 'u', 'ш': 'i', 'щ': 'o', 'з': 'p', 'х': '[', 'ъ': ']',
    'Й': 'Q', 'Ц': 'W', 'У': 'E', 'К': 'R', 'Е': 'T', 'Н': 'Y', 'Г': 'U', 'Ш': 'I', 'Щ': 'O', 'З': 'P', 'Х': '{', 'Ъ': '}',
    'ф': 'a', 'ы': 's', 'в': 'd', 'а': 'f', 'п': 'g', 'р': 'h', 'о': 'j', 'л': 'k', 'д': 'l', 'ж': ';', 'э': "'",
    'Ф': 'A', 'Ы': 'S', 'В': 'D', 'А': 'F', 'П': 'G', 'Р': 'H', 'О': 'J', 'Л': 'K', 'Д': 'L', 'Ж': ':', 'Э': '"',
    'я': 'z', 'ч': 'x', 'с': 'c', 'м': 'v', 'и': 'b', 'т': 'n', 'ь': 'm', 'б': ',', 'ю': '.',
    'Я': 'Z', 'Ч': 'X', 'С': 'C', 'М': 'V', 'И': 'B', 'Т': 'N', 'Ь': 'M', 'Б': '<', 'Ю': '>'
  };

  function convertKeyboardLayout(rawText, direction) {
    var text = String(rawText == null ? '' : rawText);
    if (!text) return '';
    var dir = direction === 'en-to-ru' || direction === 'ru-to-en' ? direction : 'auto';
    if (dir === 'auto') {
      var latCount = (text.match(/[A-Za-z]/g) || []).length;
      var cyrCount = (text.match(/[А-Яа-яЁё]/g) || []).length;
      dir = latCount >= cyrCount ? 'en-to-ru' : 'ru-to-en';
    }
    var map = dir === 'en-to-ru' ? EN_TO_RU_LAYOUT_MAP : RU_TO_EN_LAYOUT_MAP;
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      out += Object.prototype.hasOwnProperty.call(map, ch) ? map[ch] : ch;
    }
    return out;
  }

