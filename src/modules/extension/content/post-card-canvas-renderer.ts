// @ts-nocheck
// Отрисовка PNG-карточки поста (`renderPostCardCanvas`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function renderPostCardCanvas(payload) {
  var palette = (settings.enabled && typeof core.resolveForumTheme === 'function' && core.resolveForumTheme(settings)) ||
    core.DEFAULT_CUSTOM_THEME;
  var bgHex = palette.bg || '#131722';
  var surfaceHex = palette.surface || '#1b2232';
  var borderHex = palette.border || '#30394b';
  var textHex = palette.text || '#e2e8f0';
  var mutedHex = palette.muted || '#94a3b8';
  var accentHex = palette.accent || '#40c6ff';
  var headingHex = palette.heading || '#ffffff';
  var isLightTheme = typeof palette.isLight === 'boolean'
    ? palette.isLight
    : (typeof core.relativeLuminance === 'function' && core.relativeLuminance(surfaceHex) > 0.42);
  var quoteBgBase = core.mixHexColors(surfaceHex, bgHex, 0.6);
  var quoteBgHex = core.mixHexColors(quoteBgBase, isLightTheme ? '#000000' : '#06080f', isLightTheme ? 0.05 : 0.26);
  var quoteBorderHex = core.mixHexColors(borderHex, surfaceHex, 0.35);
  var quoteTextHex = core.mixHexColors(textHex, mutedHex, 0.14);

  var hasBgImg = Boolean(payload && payload.bgImage);
  var hasGradient = Boolean(settings.enabled && gradient && gradient.enabled);

  var scale = 2;
  var measureCanvas = document.createElement('canvas');
  var mCtx = measureCanvas.getContext('2d');
  if (!mCtx) return null;

  var bodyFont = '400 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif';
  var quoteFont = '400 14.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif';
  var quoteAuthorFont = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  var captionFont = '400 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  var bodyLineHeight = 25;
  var quoteLineHeight = 22;
  var blockGap = 14;

  var replyTintHex = core.mixHexColors('#10b981', accentHex, 0.35);
  var replyFillHex = core.mixHexColors(surfaceHex, replyTintHex, isLightTheme ? 0.14 : 0.20);
  var replyBorderHex = core.mixHexColors(borderHex, replyTintHex, 0.65);

  var rawBlocks = Array.isArray(payload.blocks) && payload.blocks.length
    ? payload.blocks
    : [{ type: 'text', text: payload.bodyText || '' }];
  var cleanBlocks = rawBlocks.filter(function (b) {
    return b && (
      (b.text && b.text.trim()) ||
      (Array.isArray(b.runs) && b.runs.length) ||
      b.type === 'image' ||
      b.type === 'media' ||
      (b.type === 'reply' && Array.isArray(b.authors) && b.authors.length) ||
      (b.type === 'quote' && (b.author || (Array.isArray(b.images) && b.images.length)))
    );
  });
  if (!cleanBlocks.length) {
    cleanBlocks = [{ type: 'text', text: '(сообщение без текста)' }];
  }

  var fontsCfg = {
    bodyFont: bodyFont,
    quoteFont: quoteFont,
    quoteAuthorFont: quoteAuthorFont,
    bodyLineHeight: bodyLineHeight,
    quoteLineHeight: quoteLineHeight
  };
  var estChromeH = 26 + 74 + (payload.threadTitle ? 32 : 8) + 20 + 44 + 18;
  var plan = planAdaptivePostCardLayout(mCtx, cleanBlocks, fontsCfg, hasBgImg, estChromeH, blockGap);
  var width = plan.width;
  var padX = plan.padX;
  var cardX = plan.cardX;
  var cardY = plan.cardY;
  var cardW = width - cardX * 2;
  var innerW = plan.innerW;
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
  var avD = avR * 2;
  var avFrameStyle = payload.avatarFrameStyle || '';
  var avAccent = payload.avatarAccent || accentHex;
  if (avFrameStyle === 'gradient') {
    var ringGrad = ctx.createLinearGradient(avCx - avR - 3, avCy - avR - 3, avCx + avR + 3, avCy + avR + 3);
    ringGrad.addColorStop(0, avAccent);
    ringGrad.addColorStop(0.5, '#a855f7');
    ringGrad.addColorStop(1, '#ec4899');
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR + 3, 0, Math.PI * 2);
    ctx.fillStyle = ringGrad;
    ctx.fill();
  }
  if (payload.avatarImg) {
    var avImgEl = payload.avatarImg;
    var avNw = Number(avImgEl.naturalWidth) || Number(avImgEl.width) || 96;
    var avNh = Number(avImgEl.naturalHeight) || Number(avImgEl.height) || 96;
    var avCrop = payload.avatarCrop || null;
    var cropPx = avCrop && typeof avCrop.x === 'number' ? core.clampNumber(avCrop.x, 0, 100, 50) / 100 : 0.5;
    var cropPy = avCrop && typeof avCrop.y === 'number' ? core.clampNumber(avCrop.y, 0, 100, 50) / 100 : 0.5;
    var cropZoom = avCrop && typeof avCrop.z === 'number' ? Math.max(1, core.clampNumber(avCrop.z, 100, 300, 100) / 100) : 1;
    var avScale = Math.max(avD / avNw, avD / avNh);
    var avDw = avNw * avScale;
    var avDh = avNh * avScale;
    var avOx = (avD - avDw) * cropPx;
    var avOy = (avD - avDh) * cropPy;
    var avTx = avD * cropPx;
    var avTy = avD * cropPy;
    var avDx = avTx + (avOx - avTx) * cropZoom;
    var avDy = avTy + (avOy - avTy) * cropZoom;
    ctx.save();
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(avImgEl, avCx - avD / 2 + avDx, avCy - avD / 2 + avDy, avDw * cropZoom, avDh * cropZoom);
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
  if (avFrameStyle === 'glow') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
    ctx.strokeStyle = avAccent;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = avAccent;
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.restore();
  } else if (avFrameStyle === 'dashed') {
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([5, 4]);
    ctx.arc(avCx, avCy, avR + 3, 0, Math.PI * 2);
    ctx.strokeStyle = avAccent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  if (payload.avatarFrameImg) {
    var avFrameEl = payload.avatarFrameImg;
    var avFrameSize = avD * 1.28;
    try {
      ctx.drawImage(avFrameEl, avCx - avFrameSize / 2, avCy - avFrameSize / 2, avFrameSize, avFrameSize);
    } catch (_errFrame) {
      // ignore frame draw error
    }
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
