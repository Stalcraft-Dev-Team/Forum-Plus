  function splitTextRunsIntoParagraphChunks(runsOrText) {
    var runs = Array.isArray(runsOrText) && runsOrText.length
      ? runsOrText
      : [{ text: String(runsOrText || ''), color: '', bold: false, italic: false }];
    var chunks = [[]];
    for (var i = 0; i < runs.length; i++) {
      var seg = runs[i];
      if (!seg || !seg.text) continue;
      var parts = String(seg.text).split(/\n{2,}/);
      for (var p = 0; p < parts.length; p++) {
        if (p > 0) chunks.push([]);
        if (parts[p]) {
          chunks[chunks.length - 1].push({
            text: parts[p],
            color: seg.color || '',
            bold: Boolean(seg.bold),
            italic: Boolean(seg.italic)
          });
        }
      }
    }
    return chunks.filter(function (c) {
      return c.some(function (s) { return /\S/.test(s.text); });
    });
  }

  function buildSingleColumnLayoutBlocks(mCtx, cleanBlocks, colW, fonts, isWide) {
    var items = [];
    var mediaBatch = [];
    var maxLineCap = isWide ? 40 : 200;
    var maxQuoteCap = isWide ? 24 : 80;
    var mediaCount = cleanBlocks.filter(function (b) { return b.type === 'image' || b.type === 'media'; }).length;
    var maxTopImgH = isWide ? 240 : (mediaCount <= 1 ? 380 : 280);

    var flushMediaBatch = function () {
      if (!mediaBatch.length) return;
      if (!isWide || mediaBatch.length === 1) {
        for (var mi = 0; mi < mediaBatch.length; mi++) {
          var mb = mediaBatch[mi];
          if (mb.type === 'image') {
            var imgMetric = computeCanvasImageMetrics(mb, colW, maxTopImgH);
            var showCap = Boolean(!imgMetric.isPlaceholder && imgMetric.alt && !/^изображение$/i.test(imgMetric.alt));
            var capH = showCap ? 20 : 0;
            items.push({
              type: 'image',
              metric: imgMetric,
              showCap: showCap,
              capH: capH,
              totalH: imgMetric.drawH + capH
            });
          } else {
            var hasThumb = Boolean(mb.loadedImg);
            var mediaMetric = hasThumb ? computeCanvasImageMetrics(mb, colW, maxTopImgH) : null;
            items.push({
              type: 'media',
              metric: mediaMetric,
              mediaKind: mb.mediaKind || 'file',
              title: mb.title || 'Медиафайл',
              subtitle: mb.subtitle || '',
              badge: mb.badge || '🎬 МЕДИА',
              totalH: hasThumb ? mediaMetric.drawH : 62
            });
          }
        }
        mediaBatch = [];
        return;
      }

      var gridGap = 10;
      var gridCols = mediaBatch.length >= 3 && colW >= 460 ? 3 : 2;
      var cellW = Math.floor((colW - gridGap * (gridCols - 1)) / gridCols);
      var tileMaxH = gridCols >= 3 ? 190 : 230;
      for (var rStart = 0; rStart < mediaBatch.length; rStart += gridCols) {
        var slice = mediaBatch.slice(rStart, rStart + gridCols);
        var rowCells = [];
        var rowH = 0;
        for (var si = 0; si < slice.length; si++) {
          var cellBlk = slice[si];
          if (cellBlk.type === 'image') {
            var cm = computeCanvasImageMetrics(cellBlk, cellW, tileMaxH);
            rowH = Math.max(rowH, cm.drawH);
            rowCells.push({ kind: 'image', metric: cm, cellW: cellW });
          } else {
            var hasMThumb = Boolean(cellBlk.loadedImg);
            var mm = hasMThumb ? computeCanvasImageMetrics(cellBlk, cellW, tileMaxH) : null;
            var mh = hasMThumb ? mm.drawH : 62;
            rowH = Math.max(rowH, mh);
            rowCells.push({
              kind: 'media',
              metric: mm,
              cellW: cellW,
              drawH: mh,
              mediaKind: cellBlk.mediaKind || 'file',
              title: cellBlk.title || 'Медиафайл',
              subtitle: cellBlk.subtitle || '',
              badge: cellBlk.badge || '🎬 МЕДИА'
            });
          }
        }
        items.push({
          type: 'mediaRow',
          cells: rowCells,
          gridCols: gridCols,
          gridGap: gridGap,
          cellW: cellW,
          totalH: Math.max(56, rowH)
        });
      }
      mediaBatch = [];
    };

    for (var bi = 0; bi < cleanBlocks.length; bi++) {
      var blk = cleanBlocks[bi];
      if (blk.type === 'image' || blk.type === 'media') {
        mediaBatch.push(blk);
        continue;
      }
      flushMediaBatch();

      if (blk.type === 'reply') {
        mCtx.font = fonts.quoteAuthorFont;
        var replyPills = [];
        var rRowX = 0;
        var rRowY = 0;
        var rPillH = 24;
        for (var rai = 0; rai < blk.authors.length; rai++) {
          var rName = String(blk.authors[rai] || '').replace(/^@+/, '').trim();
          if (!rName) continue;
          var rLabel = 'Ответ · @' + rName;
          while (rLabel.length > 10 && mCtx.measureText(rLabel).width + 36 > colW) {
            rLabel = rLabel.slice(0, -2) + '…';
          }
          var rW = Math.min(colW, Math.ceil(mCtx.measureText(rLabel).width) + 34);
          if (rRowX > 0 && rRowX + rW > colW) {
            rRowX = 0;
            rRowY += rPillH + 6;
          }
          replyPills.push({ label: rLabel, x: rRowX, y: rRowY, w: rW, h: rPillH });
          rRowX += rW + 8;
        }
        if (replyPills.length) {
          items.push({ type: 'reply', pills: replyPills, totalH: rRowY + rPillH });
        }
      } else if (blk.type === 'quote') {
        var qPadLeft = 18;
        var qPadRight = 14;
        var qPadY = 12;
        var qInnerW = colW - qPadLeft - qPadRight;
        var hasAuthor = Boolean(blk.author);
        var qLines = [];
        if ((blk.text && blk.text.trim()) || (Array.isArray(blk.runs) && blk.runs.length)) {
          mCtx.font = fonts.quoteFont;
          qLines = wrapCanvasRichLines(
            mCtx,
            blk.runs && blk.runs.length ? blk.runs : blk.text,
            fonts.quoteFont,
            qInnerW,
            maxQuoteCap
          );
        }
        var authorRowH = hasAuthor ? (qLines.length ? 26 : 20) : 0;
        var qTextH = 0;
        for (var qi = 0; qi < qLines.length; qi++) {
          qTextH += (!qLines[qi] || !qLines[qi].length) ? 11 : fonts.quoteLineHeight;
        }
        var qImageMetrics = [];
        var qImgsH = 0;
        if (Array.isArray(blk.images) && blk.images.length) {
          for (var qii = 0; qii < blk.images.length; qii++) {
            var qm = computeCanvasImageMetrics(blk.images[qii], qInnerW, isWide ? 160 : 200);
            qImageMetrics.push(qm);
            qImgsH += qm.drawH + (qii > 0 ? 8 : 0);
          }
          if (qLines.length || hasAuthor) qImgsH += 8;
        }
        items.push({
          type: 'quote',
          author: blk.author || '',
          lines: qLines,
          images: qImageMetrics,
          boxH: qPadY * 2 + authorRowH + qTextH + qImgsH,
          padLeft: qPadLeft,
          padRight: qPadRight,
          padY: qPadY,
          authorRowH: authorRowH,
          lineH: fonts.quoteLineHeight
        });
      } else {
        var paraChunks = isWide
          ? splitTextRunsIntoParagraphChunks(blk.runs && blk.runs.length ? blk.runs : blk.text)
          : [blk.runs && blk.runs.length ? blk.runs : [{ text: blk.text, color: '', bold: false, italic: false }]];
        if (!paraChunks.length) {
          paraChunks = [[{ text: blk.text || '(сообщение без текста)', color: '', bold: false, italic: false }]];
        }
        mCtx.font = fonts.bodyFont;
        for (var pi = 0; pi < paraChunks.length; pi++) {
          var tLines = wrapCanvasRichLines(mCtx, paraChunks[pi], fonts.bodyFont, colW, maxLineCap);
          for (var sliceStart = 0; sliceStart < tLines.length; sliceStart += 16) {
            var chunkLines = isWide ? tLines.slice(sliceStart, sliceStart + 16) : tLines;
            var tTextH = 0;
            for (var ti = 0; ti < chunkLines.length; ti++) {
              tTextH += (!chunkLines[ti] || !chunkLines[ti].length) ? 13 : fonts.bodyLineHeight;
            }
            items.push({ type: 'text', lines: chunkLines, textH: tTextH, lineH: fonts.bodyLineHeight });
            if (!isWide) break;
          }
        }
      }
    }
    flushMediaBatch();
    return items;
  }

  function getLayoutItemHeight(blk) {
    if (!blk) return 0;
    if (blk.type === 'quote') return blk.boxH;
    if (blk.type === 'text') return blk.textH;
    return blk.totalH || 0;
  }

  function distributeItemsAcrossColumns(items, cols, blockGap) {
    if (cols <= 1) {
      var singleH = 0;
      for (var i = 0; i < items.length; i++) {
        singleH += getLayoutItemHeight(items[i]);
        if (i < items.length - 1) singleH += items[i].type === 'reply' ? 9 : blockGap;
      }
      return { columns: [items], maxColH: singleH };
    }

    var totalH = 0;
    for (var j = 0; j < items.length; j++) {
      totalH += getLayoutItemHeight(items[j]) + blockGap;
    }
    var targetH = Math.max(220, totalH / cols);
    var columns = Array.from({ length: cols }, function () { return []; });
    var colHeights = Array(cols).fill(0);
    var colIdx = 0;

    for (var k = 0; k < items.length; k++) {
      var item = items[k];
      var ih = getLayoutItemHeight(item);
      var gap = item.type === 'reply' ? 9 : blockGap;
      var remainingItems = items.length - k;
      var remainingCols = cols - colIdx;
      if (colIdx < cols - 1 && colHeights[colIdx] > 0) {
        if (colHeights[colIdx] + ih * 0.55 > targetH && remainingItems >= remainingCols) {
          colIdx++;
        }
      }
      if (columns[colIdx].length > 0) {
        colHeights[colIdx] += columns[colIdx][columns[colIdx].length - 1].type === 'reply' ? 9 : blockGap;
      }
      columns[colIdx].push(item);
      colHeights[colIdx] += ih;
    }

    var maxColH = 0;
    for (var c = 0; c < colHeights.length; c++) {
      if (colHeights[c] > maxColH) maxColH = colHeights[c];
    }
    return { columns: columns, maxColH: maxColH };
  }
