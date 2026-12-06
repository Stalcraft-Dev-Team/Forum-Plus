// @ts-nocheck
// Общие утилиты рисования на canvas (`drawCanvasRoundRect`, `wrapCanvasTextLines`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// #12 Post Screenshot Card (PNG) Renderer + Clipboard/Download
function drawCanvasRoundRect(ctx, x, y, w, h, r) {
  var rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function wrapCanvasTextLines(ctx, rawText, maxWidth, maxLines) {
  var normalized = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!normalized) return ['(сообщение без текста)'];

  var paragraphs = normalized.split('\n');
  var lines = [];
  var truncated = false;

  for (var p = 0; p < paragraphs.length; p++) {
    var para = paragraphs[p].trim();
    if (!para) {
      if (lines.length && lines[lines.length - 1] !== '') {
        lines.push('');
        if (lines.length >= maxLines) {
          truncated = p < paragraphs.length - 1;
          break;
        }
      }
      continue;
    }
    var words = para.split(/\s+/);
    var current = '';
    for (var w = 0; w < words.length; w++) {
      var word = words[w];
      var candidate = current ? (current + ' ' + word) : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          if (lines.length >= maxLines) {
            truncated = true;
            break;
          }
        }
        // Break ultra-long word/URL if needed
        if (ctx.measureText(word).width > maxWidth) {
          var chunk = '';
          for (var c = 0; c < word.length; c++) {
            var nextChunk = chunk + word[c];
            if (ctx.measureText(nextChunk).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = word[c];
              if (lines.length >= maxLines) {
                truncated = true;
                break;
              }
            } else {
              chunk = nextChunk;
            }
          }
          current = truncated ? '' : chunk;
        } else {
          current = word;
        }
      }
      if (truncated) break;
    }
    if (truncated) break;
    if (current) {
      lines.push(current);
      if (lines.length >= maxLines) {
        truncated = p < paragraphs.length - 1;
        break;
      }
    }
  }

  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    truncated = true;
  }
  if (truncated && lines.length) {
    var last = lines[lines.length - 1];
    while (last.length > 3 && ctx.measureText(last + '…').width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[lines.length - 1] = last + '…';
  }
  return lines;
}
