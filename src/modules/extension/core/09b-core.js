  function applyComposerTypography(rawText) {
    var text = String(rawText || '');
    if (!text) return '';
    return withProtectedComposerMentions(text, function (safeText) {
      return safeText
        .replace(/(^|[\s(\[>])"([^"\n]+)"/g, '$1«$2»')
        .replace(/(\s)--(\s)/g, '$1—$2')
        .replace(/\.\.\./g, '…')
        .replace(/[ \t]+([,.;:!?])/g, '$1');
    });
  }

  function cleanupComposerWhitespace(rawText) {
    var text = String(rawText || '');
    if (!text) return '';
    return withProtectedComposerMentions(text, function (safeText) {
      return safeText
        .split(/\r\n|\r|\n/)
        .map(function (line) {
          var trimmedEnd = line.replace(/[ \t]+$/g, '');
          if (/^\s*\|/.test(trimmedEnd) || /^\s{2,}/.test(trimmedEnd)) {
            return trimmedEnd;
          }
          return trimmedEnd.replace(/([^\s])[ \t]{2,}/g, '$1 ');
        })
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    });
  }

  function cycleComposerTextCase(rawText) {
    var text = String(rawText || '');
    if (!text) return '';
    var hasLetters = /[a-zA-Zа-яА-ЯёЁ]/.test(text);
    if (!hasLetters) return text;

    var upper = text.toLocaleUpperCase('ru-RU');
    var lower = text.toLocaleLowerCase('ru-RU');
    if (text === upper) {
      return lower.replace(/(^|[\s(\[«"'-])([a-zа-яё])/g, function (_m, lead, ch) {
        return lead + ch.toLocaleUpperCase('ru-RU');
      });
    }
    var titled = lower.replace(/(^|[\s(\[«"'-])([a-zа-яё])/g, function (_m, lead, ch) {
      return lead + ch.toLocaleUpperCase('ru-RU');
    });
    if (text === titled) {
      return lower;
    }
    return upper;
  }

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

  function findBalancedQuoteBlockEnd(text, openEndIdx) {
    var tagRx = /\[(\/?)quote(?:\s[^\]]*|=[^\]]*)?\]/gi;
    tagRx.lastIndex = openEndIdx;
    var depth = 1;
    var m;
    while ((m = tagRx.exec(text)) !== null) {
      if (m[1]) {
        depth -= 1;
        if (depth === 0) {
          return m.index + m[0].length;
        }
      } else {
        depth += 1;
      }
    }
    return -1;
  }

  function splitComposerGradientParts(rawText) {
    var text = String(rawText == null ? '' : rawText);
    var tokenRx = new RegExp([
      '```[\\s\\S]*?```',
      '~~~[\\s\\S]*?~~~',
      '`[^`\\n]+`',
      '\\[upl-[a-z0-9-]+(?:\\s+[^\\]]*)?\\](?:[^\\[\\]]*\\[\\/upl-[a-z0-9-]+\\])?',
      '\\[color=[^\\]]+\\][\\s\\S]*?\\[\\/color\\]',
      '\\[code\\][\\s\\S]*?\\[\\/code\\]',
      '\\[url=[^\\]]+\\][\\s\\S]*?\\[\\/url\\]',
      '\\[url\\][\\s\\S]*?\\[\\/url\\]',
      '\\[img(?:=[^\\]]*|\\s+[^\\]]*)?\\][\\s\\S]*?\\[\\/img\\]',
      '\\[media(?:=[^\\]]*|\\s+[^\\]]*)?\\][\\s\\S]*?\\[\\/media\\]',
      '\\[video(?:=[^\\]]*|\\s+[^\\]]*)?\\][\\s\\S]*?\\[\\/video\\]',
      '\\[audio(?:=[^\\]]*|\\s+[^\\]]*)?\\][\\s\\S]*?\\[\\/audio\\]',
      '!\\[[^\\]]*\\]\\([^)\\n]+\\)',
      '\\[[^\\]\\n]+\\]\\([^)\\n]+\\)',
      '\\[\\/?[a-zA-Z0-9_*-]+(?:(?:\\s+|=)[^\\]]*)?\\]',
      '>!|!<|\\|\\|',
      '^[ \\t]*\\|?(?:[ \\t]*:?-{2,}:?[ \\t]*\\|)+[ \\t]*(?::?-{2,}:?[ \\t]*\\|?)?[ \\t]*(?=\\r?\\n|$)',
      '^[ \\t]*(?:---+|___+|\\*\\*\\*+)[ \\t]*(?=\\r?\\n|$)',
      '^[ \\t]*>(?!!)[^\\r\\n]*',
      '^[ \\t]*#{1,6}[ \\t]+',
      '^[ \\t]*[-*+][ \\t]+\\[[ xX]\\][ \\t]+',
      '^[ \\t]*[-*+][ \\t]+',
      '^[ \\t]*\\d+[.)][ \\t]+',
      '<https?:\\/\\/[^\\s>]+>',
      'https?:\\/\\/[^\\s<>\\[\\]]+'
    ].concat(getComposerMentionPatterns(), [
      ':[a-zA-Z0-9_+-]{2,32}:',
      '\\\\[\\\\`*_{}\\[\\]()#+\\-.!>|~]',
      '\\*\\*\\*|\\*\\*|__|~~',
      '(?<=^|[\\s(\\[\\"\'«>])[*_](?=\\S)|(?<=\\S)[*_](?=$|[\\s).,!?:;\\]\\"\'»<])',
      '\\|'
    ]).join('|'), 'gmi');

    var parts = [];
    var plainCharTotal = 0;
    var lastIdx = 0;
    var match;
    while ((match = tokenRx.exec(text)) !== null) {
      if (match[0].length === 0) {
        tokenRx.lastIndex += 1;
        continue;
      }
      if (match.index > lastIdx) {
        var plain = text.slice(lastIdx, match.index);
        parts.push({ type: 'plain', text: plain });
        plainCharTotal += plain.replace(/\s+/g, '').length;
      }
      var keepText = match[0];
      if (/^\[quote(?:\s|=|\])/i.test(keepText)) {
        var quoteEndIdx = findBalancedQuoteBlockEnd(text, match.index + keepText.length);
        if (quoteEndIdx > match.index) {
          keepText = text.slice(match.index, quoteEndIdx);
          tokenRx.lastIndex = quoteEndIdx;
        }
      }
      parts.push({ type: 'keep', text: keepText });
      lastIdx = match.index + keepText.length;
    }
    if (lastIdx < text.length) {
      var tail = text.slice(lastIdx);
      parts.push({ type: 'plain', text: tail });
      plainCharTotal += tail.replace(/\s+/g, '').length;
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

  function flushPendingGradientText(pendingText, activeColor) {
    if (!pendingText) return '';
    var endM = pendingText.match(/(\s+)$/);
    var endWs = endM ? endM[1] : '';
    var inner = endWs ? pendingText.slice(0, -endWs.length) : pendingText;
    if (inner && activeColor) {
      return '[color=' + activeColor + ']' + inner + '[/color]' + endWs;
    }
    return pendingText;
  }

  function renderMultiStopGradientParts(parsed, stops, seenOffset, stepSize) {
    var totalPlain = parsed.plainCharTotal;
    if (totalPlain === 0) return '';
    var bucketCount = stepSize === 1 ? totalPlain : Math.ceil(totalPlain / stepSize);
    var out = '';
    var vPos = seenOffset || 0;

    for (var p = 0; p < parsed.parts.length; p++) {
      var part = parsed.parts[p];
      if (part.type === 'keep') {
        out += part.text;
        continue;
      }
      var chars = Array.from(part.text);
      var activeColor = '';
      var pendingText = '';
      for (var i = 0; i < chars.length; i++) {
        var ch = chars[i];
        if (ch === '\r' || ch === '\n') {
          out += flushPendingGradientText(pendingText, activeColor) + ch;
          pendingText = '';
          activeColor = '';
        } else if (/\s/.test(ch)) {
          pendingText += ch;
        } else {
          var bucketIdx = stepSize === 1 ? vPos : Math.floor(vPos / stepSize);
          var t = bucketCount <= 1 ? 0 : Math.min(1, bucketIdx / Math.max(1, bucketCount - 1));
          var col = sampleGradientStopsColor(stops, t);
          if (activeColor && activeColor !== col) {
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

  function buildComposerGradientBbcode(rawText, stopsOrStart, endOpt) {
    var text = String(rawText || '');
    if (!text) return '';
    var stops = Array.isArray(stopsOrStart)
      ? normalizeComposerGradientStops(stopsOrStart)
      : normalizeComposerGradientStops([stopsOrStart, endOpt]);
    var parsed = splitComposerGradientParts(text);
    if (parsed.plainCharTotal === 0) return text;
    var stepSize = computeGradientStepSize(parsed.plainCharTotal, stops.length);
    return renderMultiStopGradientParts(parsed, stops, 0, stepSize);
  }

  function applyAutoGradientToComposerText(rawText, stopsOrStart, endOpt) {
    var text = String(rawText == null ? '' : rawText);
    if (!text || !/\S/.test(text)) return text;
    var stops = Array.isArray(stopsOrStart)
      ? normalizeComposerGradientStops(stopsOrStart)
      : normalizeComposerGradientStops([stopsOrStart, endOpt]);
    var parsed = splitComposerGradientParts(text);
    if (parsed.plainCharTotal === 0) return text;
    var stepSize = computeGradientStepSize(parsed.plainCharTotal, stops.length);
    return renderMultiStopGradientParts(parsed, stops, 0, stepSize);
  }

