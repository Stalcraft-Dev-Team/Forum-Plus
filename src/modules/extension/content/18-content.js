          ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
          var bText = drawBlk.badge || '▶ МЕДИА';
          var bW = ctx.measureText(bText).width + 16;
          drawCanvasRoundRect(ctx, curX + 10, curY + mH - 30, bW, 20, 6);
          ctx.fillStyle = 'rgba(10, 14, 26, 0.84)';
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillText(bText, curX + 18, curY + mH - 16);
        } else {
          drawCanvasRoundRect(ctx, curX, curY, colW, drawBlk.totalH, 10);
          ctx.fillStyle = quoteBgHex;
          ctx.fill();
          ctx.strokeStyle = quoteBorderHex;
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
          var mBadge = drawBlk.badge || '🎬 МЕДИА';
          var mbW = Math.min(130, ctx.measureText(mBadge).width + 18);
          drawCanvasRoundRect(ctx, curX + 12, curY + 14, mbW, 34, 8);
          ctx.fillStyle = core.mixHexColors(surfaceHex, accentHex, 0.24);
          ctx.fill();
          ctx.strokeStyle = accentHex;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = accentHex;
          ctx.fillText(mBadge, curX + 21, curY + 35);

          var textStartX = curX + 12 + mbW + 12;
          var availW = Math.max(80, colW - (12 + mbW + 24));
          ctx.fillStyle = headingHex;
          ctx.font = '600 13.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
          var mTitle = String(drawBlk.title || 'Медиафайл');
          while (mTitle.length > 8 && ctx.measureText(mTitle).width > availW) {
            mTitle = mTitle.slice(0, -2) + '…';
          }
          ctx.fillText(mTitle, textStartX, curY + 28);

          ctx.fillStyle = mutedHex;
          ctx.font = '400 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
          var mSub = String(drawBlk.subtitle || '');
          while (mSub.length > 8 && ctx.measureText(mSub).width > availW) {
            mSub = mSub.slice(0, -2) + '…';
          }
          if (mSub) {
            ctx.fillText(mSub, textStartX, curY + 46);
          }
        }
        curY += drawBlk.totalH;
      } else {
        drawCanvasRichLines(ctx, drawBlk.lines, curX, curY, 16, drawBlk.lineH, 13, bodyFont, textHex);
        curY += drawBlk.textH;
      }
      if (biDraw < colBlocks.length - 1) {
        curY += drawBlk.type === 'reply' ? 9 : blockGap;
      }
    }
    }
    curX = headerStartX;
    curY = bodyStartY + bodyH + 18;

    // Footer separator & branding
    ctx.beginPath();
    ctx.moveTo(curX, curY);
    ctx.lineTo(curX + innerW, curY);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = mutedHex;
    ctx.font = '600 11.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(payload.permalinkShort || 'forum.exbo.net', curX, curY + 24);

    ctx.textAlign = 'right';
    ctx.fillStyle = accentHex;
    ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('Forum+', curX + innerW, curY + 24);
    ctx.textAlign = 'left';

    return canvas;
  }
