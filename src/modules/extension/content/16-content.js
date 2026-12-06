    var contentH = plan.contentH;

    var headerStartX = cardX + padX;
    var headerStartY = cardY + 28;
    var avR = 22;
    var avCxLayout = headerStartX + avR;
    var avCyLayout = headerStartY + avR;

    var rawHeaderBadges = Array.isArray(payload.badges) && payload.badges.length
      ? payload.badges
      : (payload.badgeText ? [{ kind: 'textPill', label: payload.badgeText, bg: '', fg: '', icon: '', isAccent: true }] : []);

    var circleBadges = [];
    var pillBadges = [];
    for (var hSplit = 0; hSplit < rawHeaderBadges.length; hSplit++) {
      var hItem = rawHeaderBadges[hSplit];
      if (!hItem) continue;
      if (hItem.kind === 'avatarCircle') {
        if (circleBadges.length < 5) circleBadges.push(hItem);
      } else if (hItem.label) {
        pillBadges.push(hItem);
      }
    }

    var badgeCircleR = 8.5;
    var badgeFirstX = avCxLayout + avR * 0.56;
    var badgeFirstY = avCyLayout - avR * 0.60;
    var badgeStepX = badgeCircleR * 1.38;
    var lastCircleRight = circleBadges.length
      ? (badgeFirstX + (circleBadges.length - 1) * badgeStepX + badgeCircleR)
      : (headerStartX + avR * 2);

    var nameX = Math.max(headerStartX + avR * 2 + 13, lastCircleRight + 10);
    var nameLabel = payload.author ? ('@' + payload.author.replace(/^@/, '')) : '@Участник';
    mCtx.font = '700 17px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    var nameW = mCtx.measureText(nameLabel).width;

    var badgeLayouts = [];
    var bxCursor = nameX + nameW + 10;
    var byCursor = headerStartY + 4;
    var badgeRowIdx = 0;
    mCtx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    for (var hbi = 0; hbi < pillBadges.length; hbi++) {
      var hb = pillBadges[hbi];
      if (!hb || !hb.label) continue;
      var displayLbl = (hb.icon ? (hb.icon + ' ') : '') + hb.label;
      var maxBadgeW = Math.max(80, (headerStartX + innerW) - nameX);
      while (displayLbl.length > 6 && mCtx.measureText(displayLbl).width + 14 > maxBadgeW) {
        displayLbl = displayLbl.slice(0, -2) + '…';
      }
      var bw = Math.min(maxBadgeW, Math.ceil(mCtx.measureText(displayLbl).width) + 14);
      if (bxCursor + bw > headerStartX + innerW) {
        badgeRowIdx++;
        bxCursor = nameX;
        byCursor = headerStartY + 26 + (badgeRowIdx - 1) * 23;
      }
      badgeLayouts.push({
        x: bxCursor,
        y: byCursor,
        w: bw,
        h: 19,
        text: displayLbl,
        bg: hb.bg || '',
        fg: hb.fg || '',
        isAccent: Boolean(hb.isAccent || !hb.bg)
      });
      bxCursor += bw + 6;
    }

    var metaOffsetY = badgeRowIdx > 0 ? ((byCursor - headerStartY) + 19 + 16) : 39;
    var headerH = Math.max(66, metaOffsetY + 26);
    var threadRowH = payload.threadTitle ? 32 : 8;
    var bodyH = Math.max(44, contentH);
    var footerH = 44;
    var cardH = 26 + headerH + threadRowH + bodyH + 20 + footerH + 18;
    var height = cardH + cardY * 2;
    if (width * scale > 4800 || height * scale > 4800) {
      scale = 1.5;
    }
    if (width * scale > 6000 || height * scale > 6000) {
      scale = 1;
    }

    var canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(scale, scale);

    // Outer ambient backdrop (custom background image -> custom theme gradient -> default gradient)
    if (hasBgImg) {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, width, height);
      var bgImg = payload.bgImage;
      var blurPx = Math.max(0, Math.min(24, Number(settings.ui && settings.ui.bgImageBlur) || 0));
      var dimAlpha = Math.max(0, Math.min(0.92, (Number(settings.ui && settings.ui.bgImageDim) || 0) / 100));
      var bwNat = Number(bgImg.naturalWidth) || Number(bgImg.width) || width;
      var bhNat = Number(bgImg.naturalHeight) || Number(bgImg.height) || height;
      var blurPad = blurPx > 0 ? Math.ceil(blurPx * 2.5) : 0;
      var coverScale = Math.max((width + blurPad * 2) / bwNat, (height + blurPad * 2) / bhNat);
      var drawBgW = bwNat * coverScale;
      var drawBgH = bhNat * coverScale;

      ctx.save();
      if (blurPx > 0) {
        ctx.filter = 'blur(' + blurPx + 'px)';
      }
      ctx.drawImage(bgImg, (width - drawBgW) / 2, (height - drawBgH) / 2, drawBgW, drawBgH);
      ctx.restore();

      if (dimAlpha > 0) {
        ctx.fillStyle = 'rgba(10, 12, 20, ' + dimAlpha.toFixed(3) + ')';
        ctx.fillRect(0, 0, width, height);
      }
    } else if (hasGradient) {
      var gIntensity = Math.max(0, Math.min(100, Number(gradient.intensity) || 0)) / 100;
      var secondHex = core.mixHexColors(bgHex, gradient.color, gIntensity);
      var rad = ((Number(gradient.angle) || 90) - 90) * Math.PI / 180;
      var gx = Math.cos(rad) * width * 0.5;
      var gy = Math.sin(rad) * height * 0.5;
      var customGrad = ctx.createLinearGradient(width * 0.5 - gx, height * 0.5 - gy, width * 0.5 + gx, height * 0.5 + gy);
      customGrad.addColorStop(0, bgHex);
      customGrad.addColorStop(1, secondHex);
      ctx.fillStyle = customGrad;
      ctx.fillRect(0, 0, width, height);
    } else {
      var bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, bgHex);
      bgGrad.addColorStop(1, core.mixHexColors(bgHex, accentHex, 0.16));
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);
    }

    var rawCardOpacity = Number(settings.ui && settings.ui.cardOpacity);
    var cardAlpha = Number.isFinite(rawCardOpacity) ? (rawCardOpacity / 100) : 1;
    if (hasBgImg) {
      cardAlpha = Math.max(0.58, Math.min(0.92, cardAlpha));
    } else if (hasGradient) {
      cardAlpha = Math.max(0.68, Math.min(0.98, cardAlpha));
    } else {
      cardAlpha = 1;
    }

    // Card shadow + container
    ctx.save();
    ctx.shadowColor = hasBgImg ? 'rgba(0, 0, 0, 0.56)' : 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = hasBgImg ? 28 : 24;
    ctx.shadowOffsetY = 10;
    drawCanvasRoundRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.fillStyle = cardAlpha < 0.995 ? hexToRgbaString(surfaceHex, cardAlpha) : surfaceHex;
    ctx.fill();
    ctx.restore();

    // Accent top bar clipped inside card
    ctx.save();
    drawCanvasRoundRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.clip();
    ctx.fillStyle = accentHex;
    ctx.fillRect(cardX, cardY, cardW, 4);
    ctx.restore();

    drawCanvasRoundRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.strokeStyle = hasBgImg ? hexToRgbaString(borderHex, 0.85) : borderHex;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    var curX = headerStartX;
    var curY = headerStartY;

    // Avatar circle (real user image or colored initials fallback)
    var avCx = curX + avR;
    var avCy = curY + avR;
    if (payload.avatarImg) {
      var avImgEl = payload.avatarImg;
      var avNw = Number(avImgEl.naturalWidth) || Number(avImgEl.width) || 96;
      var avNh = Number(avImgEl.naturalHeight) || Number(avImgEl.height) || 96;
      var avD = avR * 2;
      var avScale = Math.max(avD / avNw, avD / avNh);
      var avDw = avNw * avScale;
      var avDh = avNh * avScale;
      ctx.save();
      ctx.beginPath();
      ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avImgEl, avCx - avDw / 2, avCy - avDh / 2, avDw, avDh);
      ctx.restore();

      ctx.beginPath();
      ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
      ctx.strokeStyle = core.mixHexColors(borderHex, accentHex, 0.45);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      var baseAvColor = payload.avatarColor || accentHex;
      var avGrad = ctx.createLinearGradient(curX, curY, curX + avR * 2, curY + avR * 2);
      avGrad.addColorStop(0, baseAvColor);
      avGrad.addColorStop(1, core.mixHexColors(baseAvColor, bgHex, 0.45));
      ctx.beginPath();
      ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
      ctx.fillStyle = avGrad;
      ctx.fill();

      var initials = String(payload.author || 'U').replace(/^@/, '').slice(0, 2).toUpperCase() || 'U';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initials, avCx, avCy + 1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }

    // Forum user circle badges overlapping top-right edge of avatar (original Flarum look)
    for (var cbi = 0; cbi < circleBadges.length; cbi++) {
      var cb = circleBadges[cbi];
      var cbx = badgeFirstX + cbi * badgeStepX;
      var cby = badgeFirstY;
      var cbBg = cb.bg || accentHex;

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetX = -1;
      ctx.shadowOffsetY = 1;
      ctx.beginPath();
      ctx.arc(cbx, cby, badgeCircleR, 0, Math.PI * 2);
      ctx.fillStyle = cbBg;
      ctx.fill();
      ctx.restore();

