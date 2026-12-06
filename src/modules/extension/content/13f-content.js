  function planAdaptivePostCardLayout(mCtx, cleanBlocks, fonts, hasBgImg, estChromeH, blockGap) {
    var padX = 34;
    var cardX = hasBgImg ? 28 : 20;
    var cardY = hasBgImg ? 28 : 20;
    var colGap = 24;

    var baseInnerW = 760 - cardX * 2 - padX * 2;
    var baseItems = buildSingleColumnLayoutBlocks(mCtx, cleanBlocks, baseInnerW, fonts, false);
    var baseDist = distributeItemsAcrossColumns(baseItems, 1, blockGap);

    var mediaCount = 0;
    var totalChars = 0;
    for (var i = 0; i < cleanBlocks.length; i++) {
      var cb = cleanBlocks[i];
      if (!cb) continue;
      if (cb.type === 'image' || cb.type === 'media') mediaCount++;
      if (cb.text) totalChars += cb.text.length;
      if (cb.type === 'quote' && Array.isArray(cb.images)) mediaCount += cb.images.length;
    }

    var shouldUseWide = mediaCount >= 4 || totalChars > 1250 || baseDist.maxColH > 960;
    if (!shouldUseWide) {
      return {
        width: 760,
        cardX: cardX,
        cardY: cardY,
        padX: padX,
        innerW: baseInnerW,
        colW: baseInnerW,
        colGap: 0,
        cols: 1,
        columns: baseDist.columns,
        contentH: baseDist.maxColH,
        isWide: false
      };
    }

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
      var items = buildSingleColumnLayoutBlocks(mCtx, cleanBlocks, colW, fonts, true);
      var dist = distributeItemsAcrossColumns(items, cand.cols, blockGap);
      var totalH = estChromeH + Math.max(44, dist.maxColH) + cardY * 2;
      var ratio = cand.width / Math.max(1, totalH);
      var ratioDiff = Math.abs(ratio - targetRatio);
      var portraitPenalty = ratio < 1.25 ? (1.25 - ratio) * 1.4 : 0;
      var score = ratioDiff + portraitPenalty;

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

    return bestPlan;
  }

  function drawCanvasMediaRow(ctx, rowBlk, curX, curY, paletteColors) {
    var cells = rowBlk.cells || [];
    var rowH = rowBlk.totalH || 56;
    for (var ci = 0; ci < cells.length; ci++) {
      var cell = cells[ci];
      var cx = curX + ci * (rowBlk.cellW + rowBlk.gridGap);
      var cw = rowBlk.cellW;

      drawCanvasRoundRect(ctx, cx, curY, cw, rowH, 10);
      ctx.fillStyle = paletteColors.quoteBgHex;
      ctx.fill();
      ctx.strokeStyle = paletteColors.quoteBorderHex;
      ctx.lineWidth = 1;
      ctx.stroke();

      if (cell.kind === 'image' && cell.metric) {
        var dx = cx + Math.max(0, Math.round((cw - cell.metric.drawW) / 2));
        var dy = curY + Math.max(0, Math.round((rowH - cell.metric.drawH) / 2));
        drawCanvasImageBox(
          ctx,
          cell.metric,
          dx,
          dy,
          cw,
          paletteColors.quoteBorderHex,
          paletteColors.quoteBgHex,
          paletteColors.textHex,
          paletteColors.mutedHex,
          paletteColors.accentHex
        );
      } else if (cell.kind === 'media') {
        if (cell.metric && !cell.metric.isPlaceholder) {
          var mdx = cx + Math.max(0, Math.round((cw - cell.metric.drawW) / 2));
          var mdy = curY + Math.max(0, Math.round((rowH - cell.metric.drawH) / 2));
          var mH = drawCanvasImageBox(
            ctx,
            cell.metric,
            mdx,
            mdy,
            cw,
            paletteColors.quoteBorderHex,
            paletteColors.quoteBgHex,
            paletteColors.textHex,
            paletteColors.mutedHex,
            paletteColors.accentHex
          );
          if (cell.mediaKind === 'video' || cell.mediaKind === 'youtube') {
            var pcx = mdx + Math.min(cw, cell.metric.drawW) / 2;
            var pcy = mdy + mH / 2;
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
          drawCanvasRoundRect(ctx, mdx + 8, mdy + mH - 24, bW, 18, 5);
          ctx.fillStyle = 'rgba(10, 14, 26, 0.84)';
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillText(bTxt, mdx + 14, mdy + mH - 11);
        } else {
          ctx.fillStyle = paletteColors.accentHex;
          ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
          ctx.fillText(cell.badge || '🎬 МЕДИА', cx + 10, curY + 20);
          ctx.fillStyle = paletteColors.headingHex;
          ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
          var tStr = String(cell.title || 'Медиафайл');
          while (tStr.length > 6 && ctx.measureText(tStr).width > cw - 20) tStr = tStr.slice(0, -2) + '…';
          ctx.fillText(tStr, cx + 10, curY + 38);
          if (cell.subtitle) {
            ctx.fillStyle = paletteColors.mutedHex;
            ctx.font = '400 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
            var sStr = String(cell.subtitle);
            while (sStr.length > 6 && ctx.measureText(sStr).width > cw - 20) sStr = sStr.slice(0, -2) + '…';
            ctx.fillText(sStr, cx + 10, curY + 54);
          }
        }
      }
    }
  }
