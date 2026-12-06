      if (cb.loadedIconImg) {
        var iconDrawSize = badgeCircleR * 1.18;
        ctx.drawImage(
          cb.loadedIconImg,
          cbx - iconDrawSize / 2,
          cby - iconDrawSize / 2,
          iconDrawSize,
          iconDrawSize
        );
      } else if (cb.iconGlyph && cb.iconFontFamily) {
        ctx.save();
        ctx.fillStyle = cb.iconColor || cb.fg || '#131722';
        ctx.font = (cb.iconFontStyle || 'normal') + ' ' + (cb.iconFontWeight || '900') + ' ' + Math.round(badgeCircleR * 1.14) + 'px ' + cb.iconFontFamily;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cb.iconGlyph, cbx, cby + 0.5);
        ctx.restore();
      } else if (cb.icon) {
        ctx.save();
        ctx.fillStyle = cb.iconColor || cb.fg || '#131722';
        ctx.font = '700 ' + Math.round(badgeCircleR * 1.08) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cb.icon, cbx, cby + 0.5);
        ctx.restore();
      }
    }

    // Author handle & user role/group badges
    ctx.fillStyle = headingHex;
    ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(nameLabel, nameX, curY + 19);

    ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    for (var bDrawIdx = 0; bDrawIdx < badgeLayouts.length; bDrawIdx++) {
      var bl = badgeLayouts[bDrawIdx];
      drawCanvasRoundRect(ctx, bl.x, bl.y, bl.w, bl.h, 9);
      if (bl.isAccent) {
        ctx.fillStyle = core.mixHexColors(surfaceHex, accentHex, 0.24);
        ctx.fill();
        ctx.strokeStyle = accentHex;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = accentHex;
      } else {
        ctx.fillStyle = bl.bg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = bl.fg || '#ffffff';
      }
      ctx.fillText(bl.text, bl.x + 7, bl.y + 13);
    }

    // Post number + date subline
    var metaLine = '#' + payload.postNumber + (payload.dateText ? (' · ' + payload.dateText) : '');
    ctx.fillStyle = mutedHex;
    ctx.font = '500 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(metaLine, nameX, curY + metaOffsetY);

    curY += headerH;

    // Thread title line
    if (payload.threadTitle) {
      ctx.fillStyle = accentHex;
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      var maxTitle = 'Тема: ' + payload.threadTitle;
      while (maxTitle.length > 12 && ctx.measureText(maxTitle).width > innerW) {
        maxTitle = maxTitle.slice(0, -2) + '…';
      }
      ctx.fillText(maxTitle, curX, curY + 4);
      curY += threadRowH;
    } else {
      curY += 8;
    }

    // Body blocks across 1 or N balanced columns (replies + quotes + images/mediaGrid + text paragraphs)
    var bodyStartY = curY;
    var paletteColorsObj = {
      quoteBgHex: quoteBgHex,
      quoteBorderHex: quoteBorderHex,
      textHex: textHex,
      mutedHex: mutedHex,
      accentHex: accentHex,
      headingHex: headingHex
    };
    if (plan.cols > 1) {
      ctx.save();
      ctx.strokeStyle = hexToRgbaString(borderHex, 0.45);
      ctx.lineWidth = 1;
      for (var divCol = 1; divCol < plan.cols; divCol++) {
        var divX = headerStartX + divCol * plan.colW + (divCol - 0.5) * plan.colGap;
        ctx.beginPath();
        ctx.moveTo(divX, bodyStartY);
        ctx.lineTo(divX, bodyStartY + bodyH);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (var colDrawIdx = 0; colDrawIdx < plan.columns.length; colDrawIdx++) {
      var colBlocks = plan.columns[colDrawIdx];
      var colX = headerStartX + colDrawIdx * (plan.colW + plan.colGap);
      var colW = plan.colW;
      curX = colX;
      curY = bodyStartY;
      for (var biDraw = 0; biDraw < colBlocks.length; biDraw++) {
        var drawBlk = colBlocks[biDraw];
        if (drawBlk.type === 'mediaRow') {
          drawCanvasMediaRow(ctx, drawBlk, curX, curY, paletteColorsObj);
          curY += drawBlk.totalH;
        } else if (drawBlk.type === 'reply') {
          for (var rpi = 0; rpi < drawBlk.pills.length; rpi++) {
            var rp = drawBlk.pills[rpi];
            var rx = curX + rp.x;
            var ry = curY + rp.y;
            drawCanvasRoundRect(ctx, rx, ry, rp.w, rp.h, 12);
            ctx.fillStyle = replyFillHex;
            ctx.fill();
            ctx.strokeStyle = replyBorderHex;
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.save();
            ctx.strokeStyle = replyTintHex;
            ctx.lineWidth = 1.75;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            var ax = rx + 10;
            var ay = ry + 7;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(ax, ay + 6.5);
            ctx.lineTo(ax + 7.5, ay + 6.5);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(ax + 4.8, ay + 3.8);
            ctx.lineTo(ax + 8, ay + 6.5);
            ctx.lineTo(ax + 4.8, ay + 9.2);
            ctx.stroke();
            ctx.restore();

            ctx.fillStyle = headingHex;
            ctx.font = quoteAuthorFont;
            ctx.fillText(rp.label, rx + 23, ry + 16);
          }
          curY += drawBlk.totalH;
        } else if (drawBlk.type === 'quote') {
          drawCanvasRoundRect(ctx, curX, curY, colW, drawBlk.boxH, 10);
          ctx.fillStyle = quoteBgHex;
          ctx.fill();
          ctx.strokeStyle = quoteBorderHex;
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.save();
          drawCanvasRoundRect(ctx, curX, curY, colW, drawBlk.boxH, 10);
          ctx.clip();
          ctx.fillStyle = accentHex;
          ctx.fillRect(curX, curY, 4, drawBlk.boxH);
          ctx.restore();

          var qx = curX + drawBlk.padLeft;
          var qy = curY + drawBlk.padY;

          if (drawBlk.author) {
            ctx.font = quoteAuthorFont;
            var mentionLabel = '❝ Цитата · @' + drawBlk.author.replace(/^@+/, '');
            var maxPillW = colW - drawBlk.padLeft - drawBlk.padRight;
            while (mentionLabel.length > 8 && ctx.measureText(mentionLabel).width + 16 > maxPillW) {
              mentionLabel = mentionLabel.slice(0, -2) + '…';
            }
            var pillW = Math.min(maxPillW, ctx.measureText(mentionLabel).width + 16);
            drawCanvasRoundRect(ctx, qx, qy, pillW, 20, 10);
            ctx.fillStyle = core.mixHexColors(surfaceHex, accentHex, 0.22);
            ctx.fill();
            ctx.strokeStyle = core.mixHexColors(borderHex, accentHex, 0.35);
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = headingHex;
            ctx.fillText(mentionLabel, qx + 8, qy + 14);
            qy += drawBlk.authorRowH;
          }

          qy = drawCanvasRichLines(ctx, drawBlk.lines, qx, qy, 15, drawBlk.lineH, 11, quoteFont, quoteTextHex);

          if (Array.isArray(drawBlk.images) && drawBlk.images.length) {
            if (drawBlk.lines.length || drawBlk.author) qy += 8;
            var qImgMaxW = colW - drawBlk.padLeft - drawBlk.padRight;
            for (var qdi = 0; qdi < drawBlk.images.length; qdi++) {
              var drawnQH = drawCanvasImageBox(
                ctx,
                drawBlk.images[qdi],
                qx,
                qy,
                qImgMaxW,
                quoteBorderHex,
                surfaceHex,
                quoteTextHex,
                mutedHex,
                accentHex
              );
              qy += drawnQH + 8;
            }
          }

          curY += drawBlk.boxH;
        } else if (drawBlk.type === 'image') {
          var drawnH = drawCanvasImageBox(
            ctx,
            drawBlk.metric,
            curX,
            curY,
            colW,
            quoteBorderHex,
            quoteBgHex,
            textHex,
            mutedHex,
            accentHex
          );
          if (drawBlk.showCap) {
            ctx.fillStyle = mutedHex;
            ctx.font = captionFont;
            var capTxt = drawBlk.metric.alt;
            while (capTxt.length > 8 && ctx.measureText(capTxt).width > colW) {
              capTxt = capTxt.slice(0, -2) + '…';
            }
            ctx.fillText(capTxt, curX, curY + drawnH + 15);
          }
          curY += drawBlk.totalH;
        } else if (drawBlk.type === 'media') {
          if (drawBlk.metric && !drawBlk.metric.isPlaceholder) {
            var mW = Math.min(colW, drawBlk.metric.drawW);
            var mH = drawCanvasImageBox(
              ctx,
              drawBlk.metric,
              curX,
              curY,
              colW,
              quoteBorderHex,
              quoteBgHex,
              textHex,
              mutedHex,
              accentHex
            );
          if (drawBlk.mediaKind === 'video' || drawBlk.mediaKind === 'youtube') {
            var cx = curX + mW / 2;
            var cy = curY + mH / 2;
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, 24, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(10, 14, 26, 0.78)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx - 7, cy - 10);
            ctx.lineTo(cx + 12, cy);
            ctx.lineTo(cx - 7, cy + 10);
            ctx.closePath();
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.restore();
          }
