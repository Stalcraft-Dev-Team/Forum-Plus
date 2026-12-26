// @ts-nocheck
// Перенос строк и отрисовка цветного, жирного и курсивного текста на canvas (`drawCanvasRichLines`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// Horizontal padding of a mention chip (a piece of text with its own background) on each side.
var CANVAS_CHIP_PAD_X = 6;

function buildCanvasFontSpec(baseFont, bold, italic) {
  var raw = String(baseFont || '400 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif');
  var m = raw.match(/^(?:italic\s+|normal\s+)?(\d+|normal|bold)\s+(.+)$/i);
  if (!m) return raw;
  var weight = bold ? '700' : m[1];
  return (italic ? 'italic ' : '') + weight + ' ' + m[2];
}

function measureCanvasRichPieces(ctx, pieces, baseFont) {
  var total = 0;
  for (var i = 0; i < pieces.length; i++) {
    if (pieces[i].loadedImg) {
      total += pieces[i].drawW;
      continue;
    }
    ctx.font = buildCanvasFontSpec(baseFont, pieces[i].bold, pieces[i].italic);
    total += ctx.measureText(pieces[i].text).width;
  }
  return total;
}

function getCanvasRichLineHeight(line, lineH, blankH) {
  if (!line || !line.length) return blankH;
  for (var i = 0; i < line.length; i++) {
    if (line[i].loadedImg) lineH = Math.max(lineH, line[i].drawH);
  }
  return lineH;
}

function wrapCanvasRichLines(ctx, runsOrText, baseFont, maxWidth, maxLines) {
  var runs = Array.isArray(runsOrText) && runsOrText.length
    ? runsOrText
    : [{ text: String(runsOrText || '(сообщение без текста)'), color: '', bold: false, italic: false }];

  var paragraphs = [[]];
  for (var ri = 0; ri < runs.length; ri++) {
    var seg = runs[ri];
    if (!seg || !seg.text) continue;
    if (seg.loadedImg) {
      // Как в посте: высота 28 px, ширина по пропорциям картинки.
      var ratio = seg.loadedImg.naturalWidth / seg.loadedImg.naturalHeight;
      var drawW = Math.min(maxWidth, 28 * ratio);
      paragraphs[paragraphs.length - 1].push({
        text: seg.text, loadedImg: seg.loadedImg, drawW: drawW, drawH: drawW / ratio
      });
      continue;
    }
    var parts = String(seg.text).split('\n');
    for (var pi = 0; pi < parts.length; pi++) {
      if (pi > 0) paragraphs.push([]);
      if (parts[pi]) {
        paragraphs[paragraphs.length - 1].push({
          text: parts[pi],
          color: seg.color || '',
          bold: Boolean(seg.bold),
          italic: Boolean(seg.italic),
          bg: seg.bg || ''
        });
      }
    }
  }

  var lines = [];
  var truncated = false;
  var pushWordPiece = function (line, piece) {
    var prev = line.length ? line[line.length - 1] : null;
    if (piece.loadedImg) {
      line.push(piece);
    } else if (prev && !prev.loadedImg && prev.color === piece.color && prev.bold === piece.bold && prev.italic === piece.italic && (prev.bg || '') === (piece.bg || '')) {
      prev.text += piece.text;
    } else {
      line.push({ text: piece.text, color: piece.color, bold: piece.bold, italic: piece.italic, bg: piece.bg || '' });
    }
  };

  // Extra width of the chips that a piece list starts on a line (a chip joined to the previous segment adds none).
  var chipPadFor = function (pieces, prevSeg) {
    var extra = 0;
    var prev = prevSeg;
    for (var q = 0; q < pieces.length; q++) {
      var pc = pieces[q];
      var joined = prev && (prev.bg || '') === (pc.bg || '') && prev.color === pc.color && prev.bold === pc.bold && prev.italic === pc.italic;
      if (pc.bg && !joined) extra += CANVAS_CHIP_PAD_X * 2;
      prev = pc;
    }
    return extra;
  };

  for (var p = 0; p < paragraphs.length; p++) {
    var paraRuns = paragraphs[p];
    var hasNonWs = paraRuns.some(function (x) { return /\S/.test(x.text); });
    if (!hasNonWs) {
      if (lines.length && lines[lines.length - 1].length > 0) {
        lines.push([]);
        if (lines.length >= maxLines) {
          truncated = p < paragraphs.length - 1;
          break;
        }
      }
      continue;
    }

    var tokens = [];
    var curWord = [];
    var flushWord = function () {
      if (curWord.length) {
        tokens.push({ kind: 'word', pieces: curWord });
        curWord = [];
      }
    };
    for (var k = 0; k < paraRuns.length; k++) {
      var r = paraRuns[k];
      if (r.loadedImg) {
        flushWord();
        tokens.push({ kind: 'word', pieces: [r] });
        continue;
      }
      var subParts = r.text.split(/(\s+)/);
      for (var sp = 0; sp < subParts.length; sp++) {
        var sub = subParts[sp];
        if (!sub) continue;
        if (/^\s+$/.test(sub)) {
          flushWord();
          if (tokens.length && tokens[tokens.length - 1].kind !== 'space') {
            tokens.push({ kind: 'space', piece: { text: ' ', color: r.color, bold: r.bold, italic: r.italic, bg: r.bg || '' } });
          }
        } else {
          curWord.push({ text: sub, color: r.color, bold: r.bold, italic: r.italic, bg: r.bg || '' });
        }
      }
    }
    flushWord();
    if (tokens.length && tokens[tokens.length - 1].kind === 'space') tokens.pop();

    var curLine = [];
    var curLineW = 0;
    for (var ti = 0; ti < tokens.length; ti++) {
      var tok = tokens[ti];
      if (tok.kind === 'space') continue;
      var hasSpace = curLine.length > 0 && ti > 0 && tokens[ti - 1].kind === 'space';
      var spPiece = hasSpace ? tokens[ti - 1].piece : null;
      var spW = spPiece ? measureCanvasRichPieces(ctx, [spPiece], baseFont) : 0;
      var prevSegNow = hasSpace && spPiece ? spPiece : (curLine.length ? curLine[curLine.length - 1] : null);
      var wWidth = measureCanvasRichPieces(ctx, tok.pieces, baseFont) + chipPadFor(tok.pieces, prevSegNow);

      if (curLine.length > 0 && curLineW + spW + wWidth > maxWidth) {
        lines.push(curLine);
        curLine = [];
        curLineW = 0;
        if (lines.length >= maxLines) {
          truncated = true;
          break;
        }
        hasSpace = false;
        spW = 0;
        wWidth = measureCanvasRichPieces(ctx, tok.pieces, baseFont) + chipPadFor(tok.pieces, null);
      }

      if (wWidth <= maxWidth) {
        if (hasSpace && spPiece) {
          pushWordPiece(curLine, spPiece);
          curLineW += spW;
        }
        for (var wi = 0; wi < tok.pieces.length; wi++) {
          pushWordPiece(curLine, tok.pieces[wi]);
        }
        curLineW += wWidth;
      } else {
        for (var pi2 = 0; pi2 < tok.pieces.length && !truncated; pi2++) {
          var pc = tok.pieces[pi2];
          var chars = Array.from(pc.text);
          for (var ci = 0; ci < chars.length; ci++) {
            var chPiece = { text: chars[ci], color: pc.color, bold: pc.bold, italic: pc.italic, bg: pc.bg || '' };
            var chW = measureCanvasRichPieces(ctx, [chPiece], baseFont);
            if (curLine.length > 0 && curLineW + chW > maxWidth) {
              lines.push(curLine);
              curLine = [];
              curLineW = 0;
              if (lines.length >= maxLines) {
                truncated = true;
                break;
              }
            }
            pushWordPiece(curLine, chPiece);
            curLineW += chW;
          }
        }
      }
      if (truncated) break;
    }
    if (truncated) break;
    if (curLine.length) {
      lines.push(curLine);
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
    var lastLine = lines[lines.length - 1];
    var lastColor = lastLine.length ? lastLine[lastLine.length - 1].color : '';
    while (lastLine.length && measureCanvasRichPieces(ctx, lastLine, baseFont) + 14 > maxWidth) {
      var tailSeg = lastLine[lastLine.length - 1];
      if (!tailSeg.loadedImg && tailSeg.text.length > 1) {
        tailSeg.text = tailSeg.text.slice(0, -1);
      } else {
        lastLine.pop();
      }
    }
    pushWordPiece(lastLine, { text: '…', color: lastColor, bold: false, italic: false, bg: '' });
  }
  return lines.length ? lines : [[{ text: '(сообщение без текста)', color: '', bold: false, italic: false }]];
}

function drawCanvasRichLines(ctx, richLines, x, yStart, baselineOffset, lineH, blankH, baseFont, defaultHex) {
  var y = yStart;
  for (var i = 0; i < richLines.length; i++) {
    var line = richLines[i];
    var rowH = getCanvasRichLineHeight(line, lineH, blankH);
    if (!line || !line.length) {
      y += rowH;
      continue;
    }
    var baseline = y + baselineOffset + (rowH - lineH) / 2;
    var dx = x;
    for (var j = 0; j < line.length; j++) {
      var seg = line[j];
      if (!seg || !seg.text) continue;
      if (seg.loadedImg) {
        ctx.drawImage(seg.loadedImg, dx, y + (rowH - seg.drawH) / 2, seg.drawW, seg.drawH);
        dx += seg.drawW;
        continue;
      }
      ctx.font = buildCanvasFontSpec(baseFont, seg.bold, seg.italic);
      var segW = ctx.measureText(seg.text).width;
      if (seg.bg) {
        // A mention is a chip: its own background behind the text, like on the forum.
        var fontPx = parseFloat((/(\d+(?:\.\d+)?)px/.exec(ctx.font) || [])[1]) || 16;
        var chipH = Math.round(fontPx * 1.42);
        var chipY = baseline - Math.round(fontPx * 1.02);
        drawCanvasRoundRect(ctx, dx, chipY, segW + CANVAS_CHIP_PAD_X * 2, chipH, Math.min(11, chipH / 2));
        ctx.fillStyle = seg.bg;
        ctx.fill();
        dx += CANVAS_CHIP_PAD_X;
      }
      ctx.fillStyle = seg.color || defaultHex;
      ctx.fillText(seg.text, dx, baseline);
      dx += segW + (seg.bg ? CANVAS_CHIP_PAD_X : 0);
    }
    y += rowH;
  }
  return y;
}
