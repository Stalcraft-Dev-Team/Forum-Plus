// @ts-nocheck
// PNG-карточка: колонки, адаптивная раскладка 9:16 → 16:9 и сетка медиа (`planAdaptivePostCardLayout`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function splitTextRunsIntoParagraphChunks(runsOrText) {
  var runs = Array.isArray(runsOrText) && runsOrText.length
    ? runsOrText
    : [{ text: String(runsOrText || ''), color: '', bold: false, italic: false }];
  var chunks = [[]];
  for (var i = 0; i < runs.length; i++) {
    var seg = runs[i];
    if (!seg || !seg.text) continue;
    if (seg.loadedImg) {
      chunks[chunks.length - 1].push(seg);
      continue;
    }
    var parts = String(seg.text).split(/\n{2,}/);
    for (var p = 0; p < parts.length; p++) {
      if (p > 0) chunks.push([]);
      if (parts[p]) {
        chunks[chunks.length - 1].push({
          text: parts[p],
          color: seg.color || '',
          bold: Boolean(seg.bold),
          italic: Boolean(seg.italic),
          bg: seg.bg || ''
        });
      }
    }
  }
  return chunks.filter(function (c) {
    return c.some(function (s) { return /\S/.test(s.text); });
  });
}

// useGallery: several images in a row of the post become a justified gallery (rows of one height that fill
// the column); without it they are stacked one under another. By default only the wide layout uses it.
function buildSingleColumnLayoutBlocks(mCtx, cleanBlocks, colW, fonts, isWide, useGallery) {
  var items = [];
  var mediaBatch = [];
  var galleryOn = useGallery === undefined ? Boolean(isWide) : Boolean(useGallery);
  var maxLineCap = isWide ? 40 : 200;
  var maxQuoteCap = isWide ? 24 : 80;
  var mediaCount = cleanBlocks.filter(function (b) { return b.type === 'image' || b.type === 'media'; }).length;
  var maxTopImgH = isWide ? 240 : (mediaCount <= 1 ? 380 : 280);

  var pushSingleMedia = function (mb) {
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
  };

  // Images that follow each other: rows of one height, each row fills the column width, so there are
  // no empty margins around narrow or tall pictures (the split into rows is computed in core).
  var pushGallery = function (group) {
    var aspects = [];
    var hardMaxH = [];
    for (var gi = 0; gi < group.length; gi++) {
      var im = group[gi].loadedImg;
      var natW = Math.max(1, Number(im.naturalWidth) || Number(im.width) || Number(group[gi].widthHint) || 480);
      var natH = Math.max(1, Number(im.naturalHeight) || Number(im.height) || Number(group[gi].heightHint) || 270);
      aspects.push(natW / natH);
      hardMaxH.push(natH * 1.6);
    }
    var gridGap = 10;
    var targetH = Math.max(170, Math.min(260, Math.round(colW * 0.38)));
    var maxPerRow = colW >= 460 ? 3 : 2;
    var rows = core.planJustifiedRows(aspects, colW, gridGap, targetH, Math.round(targetH * 1.45), maxPerRow, hardMaxH);
    for (var ri = 0; ri < rows.length; ri++) {
      var row = rows[ri];
      var rowCells = [];
      for (var ci = 0; ci < row.cells.length; ci++) {
        var info = row.cells[ci];
        var cellBlk = group[info.index];
        var cellMetric = { isPlaceholder: false, img: cellBlk.loadedImg, drawW: info.w, drawH: row.h, alt: cellBlk.alt || '' };
        if (cellBlk.type === 'image') {
          rowCells.push({ kind: 'image', metric: cellMetric, x: info.x, w: info.w });
        } else {
          rowCells.push({
            kind: 'media',
            metric: cellMetric,
            x: info.x,
            w: info.w,
            mediaKind: cellBlk.mediaKind || 'file',
            title: cellBlk.title || 'Медиафайл',
            subtitle: cellBlk.subtitle || '',
            badge: cellBlk.badge || '🎬 МЕДИА'
          });
        }
      }
      items.push({ type: 'mediaRow', cells: rowCells, gridGap: gridGap, totalH: row.h });
    }
  };

  var flushMediaBatch = function () {
    if (!mediaBatch.length) return;
    var group = [];
    var closeGroup = function () {
      if (group.length === 1) pushSingleMedia(group[0]);
      else if (group.length > 1) pushGallery(group);
      group = [];
    };
    for (var mi = 0; mi < mediaBatch.length; mi++) {
      var mb = mediaBatch[mi];
      // Pictures that failed to load (no pixels) keep their own placeholder box.
      if (galleryOn && mb.loadedImg) {
        group.push(mb);
        continue;
      }
      closeGroup();
      pushSingleMedia(mb);
    }
    closeGroup();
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
        qTextH += getCanvasRichLineHeight(qLines[qi], fonts.quoteLineHeight, 11);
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
            tTextH += getCanvasRichLineHeight(chunkLines[ti], fonts.bodyLineHeight, 13);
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

// Splits the items into `cols` columns in reading order so that the tallest column is as short as possible.
// Returns the columns, the height of the tallest one and the height of everything in one column.
function distributeItemsAcrossColumns(items, cols, blockGap) {
  var heights = [];
  var gaps = [];
  var totalH = 0;
  for (var i = 0; i < items.length; i++) {
    var h = getLayoutItemHeight(items[i]);
    var g = items[i].type === 'reply' ? 9 : blockGap;
    heights.push(h);
    gaps.push(g);
    totalH += h + (i < items.length - 1 ? g : 0);
  }
  if (cols <= 1) {
    return { columns: [items], maxColH: totalH, totalH: totalH };
  }
  var part = core.partitionIntoColumns(heights, gaps, cols);
  var columns = part.groups.map(function (grp) { return items.slice(grp[0], grp[1]); });
  while (columns.length < cols) columns.push([]);
  return { columns: columns, maxColH: part.maxH, totalH: totalH };
}
function planAdaptivePostCardLayout(mCtx, cleanBlocks, fonts, hasBgImg, estChromeH, blockGap) {
  var padX = 34;
  var cardX = hasBgImg ? 28 : 20;
  var cardY = hasBgImg ? 28 : 20;
  var colGap = 24;
  var NARROW_MAX_H = 960;

  var baseInnerW = 760 - cardX * 2 - padX * 2;
  var buildNarrowPlan = function (useGallery) {
    var items = buildSingleColumnLayoutBlocks(mCtx, cleanBlocks, baseInnerW, fonts, false, useGallery);
    var dist = distributeItemsAcrossColumns(items, 1, blockGap);
    return {
      width: 760,
      cardX: cardX,
      cardY: cardY,
      padX: padX,
      innerW: baseInnerW,
      colW: baseInnerW,
      colGap: 0,
      cols: 1,
      columns: dist.columns,
      contentH: dist.maxColH,
      isWide: false
    };
  };

  var mediaCount = 0;
  var totalChars = 0;
  for (var i = 0; i < cleanBlocks.length; i++) {
    var cb = cleanBlocks[i];
    if (!cb) continue;
    if (cb.type === 'image' || cb.type === 'media') mediaCount++;
    if (cb.text) totalChars += cb.text.length;
    if (cb.type === 'quote' && Array.isArray(cb.images)) mediaCount += cb.images.length;
  }
  var longText = totalChars > 1250;

  // 1. A post that fits a normal portrait card stays one: the number of pictures alone never widens it.
  var stackedPlan = buildNarrowPlan(false);
  if (!longText && stackedPlan.contentH <= NARROW_MAX_H) return stackedPlan;

  // 2. Several pictures one under another made it tall: as a justified gallery they often fit the same card.
  var galleryPlan = mediaCount >= 2 ? buildNarrowPlan(true) : null;
  if (!longText && galleryPlan && galleryPlan.contentH <= NARROW_MAX_H) return galleryPlan;

  // 3. Really long or tall: balanced columns, the width that gives a shape closest to 16:9.
  var candidates = [
    { width: 1280, cols: 2 },
    { width: 1480, cols: 2 },
    { width: 1640, cols: 3 },
    { width: 1840, cols: 3 },
    { width: 2040, cols: 3 },
    { width: 2280, cols: 4 }
  ];

  var targetRatio = 16 / 9;
  var bestPlan = null;
  var bestScore = Infinity;

  for (var ci = 0; ci < candidates.length; ci++) {
    var cand = candidates[ci];
    var innerW = cand.width - cardX * 2 - padX * 2;
    var colW = Math.floor((innerW - colGap * (cand.cols - 1)) / cand.cols);
    var items = buildSingleColumnLayoutBlocks(mCtx, cleanBlocks, colW, fonts, true, true);
    var dist = distributeItemsAcrossColumns(items, cand.cols, blockGap);
    var usedCols = dist.columns.filter(function (col) { return col.length > 0; }).length;
    // Never spend width on columns that stay empty.
    if (usedCols < cand.cols) continue;
    var totalH = estChromeH + Math.max(44, dist.maxColH) + cardY * 2;
    var ratio = cand.width / Math.max(1, totalH);
    var ratioDiff = Math.abs(ratio - targetRatio);
    var portraitPenalty = ratio < 1.25 ? (1.25 - ratio) * 1.4 : 0;
    // Columns of very different height leave empty areas: prefer the split that fills the card.
    var fill = dist.totalH / Math.max(1, cand.cols * dist.maxColH);
    var score = ratioDiff + portraitPenalty + (1 - Math.min(1, fill)) * 0.6;

    if (score < bestScore) {
      bestScore = score;
      bestPlan = {
        width: cand.width,
        cardX: cardX,
        cardY: cardY,
        padX: padX,
        innerW: innerW,
        colW: colW,
        colGap: colGap,
        cols: cand.cols,
        columns: dist.columns,
        contentH: dist.maxColH,
        isWide: true
      };
    }
  }

  if (bestPlan) return bestPlan;
  // Not enough content to fill even two columns: the shorter portrait card.
  return galleryPlan && galleryPlan.contentH < stackedPlan.contentH ? galleryPlan : stackedPlan;
}

// Draws one gallery row: every picture has its own size (all of the row's height), no empty tiles around them.
function drawCanvasMediaRow(ctx, rowBlk, curX, curY, paletteColors) {
  var cells = rowBlk.cells || [];
  for (var ci = 0; ci < cells.length; ci++) {
    var cell = cells[ci];
    if (!cell.metric) continue;
    var cx = curX + (cell.x || 0);
    var cw = cell.w;
    var cellH = drawCanvasImageBox(
      ctx,
      cell.metric,
      cx,
      curY,
      cw,
      paletteColors.quoteBorderHex,
      paletteColors.quoteBgHex,
      paletteColors.textHex,
      paletteColors.mutedHex,
      paletteColors.accentHex
    );

    if (cell.kind === 'media') {
      if (cell.mediaKind === 'video' || cell.mediaKind === 'youtube') {
        var pcx = cx + cw / 2;
        var pcy = curY + cellH / 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(pcx, pcy, 18, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(10, 14, 26, 0.78)';
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(pcx - 5, pcy - 7);
        ctx.lineTo(pcx + 8, pcy);
        ctx.lineTo(pcx - 5, pcy + 7);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();
      }
      ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      var bTxt = cell.badge || '▶ МЕДИА';
      var bW = ctx.measureText(bTxt).width + 12;
      if (bW + 16 <= cw) {
        drawCanvasRoundRect(ctx, cx + 8, curY + cellH - 24, bW, 18, 5);
        ctx.fillStyle = 'rgba(10, 14, 26, 0.84)';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(bTxt, cx + 14, curY + cellH - 11);
      }
    }
  }
}
