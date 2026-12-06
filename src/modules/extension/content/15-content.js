        var iconGlyph = '';
        var iconFontFamily = '';
        var iconFontWeight = '900';
        var iconFontStyle = 'normal';
        var iconColor = bFg || '#131722';
        var svgDataUrl = '';
        var iconImgUrl = '';
        var iconDomImg = null;

        var glyphTarget = bEl.querySelector
          ? (bEl.querySelector('i.icon, i[class*="fa-"], .Badge-icon') || bEl)
          : bEl;
        try {
          var iconCs = window.getComputedStyle(glyphTarget);
          var beforeCs = window.getComputedStyle(glyphTarget, '::before');
          iconColor = parseCssColorToHex(beforeCs && beforeCs.color) ||
            parseCssColorToHex(iconCs && iconCs.color) ||
            bFg ||
            '#131722';
          var parsedGlyph = extractCssPseudoGlyph(beforeCs && beforeCs.content);
          if (parsedGlyph) {
            iconGlyph = parsedGlyph;
            iconFontFamily = ((beforeCs && beforeCs.fontFamily) || (iconCs && iconCs.fontFamily) || '').trim();
            iconFontWeight = ((beforeCs && beforeCs.fontWeight) || (iconCs && iconCs.fontWeight) || '900').trim();
            iconFontStyle = ((beforeCs && beforeCs.fontStyle) || (iconCs && iconCs.fontStyle) || 'normal').trim();
          }
        } catch (_errGlyph) {
          // ignore
        }

        if (!iconGlyph && bEl.querySelector) {
          var svgEl = bEl.querySelector('svg');
          if (svgEl) {
            svgDataUrl = serializeBadgeSvgToDataUrl(svgEl, iconColor);
          } else {
            var imgIcon = bEl.querySelector('img');
            if (imgIcon) {
              var rawImgSrc = imgIcon.currentSrc || (imgIcon.getAttribute && imgIcon.getAttribute('src')) || '';
              iconImgUrl = resolvePngImageUrl(rawImgSrc);
              if (iconImgUrl) iconDomImg = imgIcon;
            }
          }
        }

        var bIcon = iconGlyph ? '' : mapBadgeIconFromElement(bEl);
        if (!cleanLbl && !iconGlyph && !svgDataUrl && !iconImgUrl && !bIcon) continue;

        var badgeKind = (inUserBadges || !cleanVisibleLbl) ? 'avatarCircle' : 'textPill';
        var dedupeKey = badgeKind + ':' + (cleanLbl ? cleanLbl.toLowerCase() : ('idx_' + bi));
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);

        badges.push({
          kind: badgeKind,
          label: cleanLbl || 'Значок',
          bg: bBg,
          fg: bFg || '#ffffff',
          icon: bIcon,
          iconGlyph: iconGlyph,
          iconFontFamily: iconFontFamily,
          iconFontWeight: iconFontWeight,
          iconFontStyle: iconFontStyle,
          iconColor: iconColor,
          svgDataUrl: svgDataUrl,
          iconImgUrl: iconImgUrl,
          iconDomImg: iconDomImg,
          loadedIconImg: null,
          isAccent: !bBg
        });
      }
    }

    if (isOp && !seenKeys.has('pill:автор темы') && badges.length < 8) {
      seenKeys.add('pill:автор темы');
      badges.push({ kind: 'textPill', label: 'Автор темы', bg: '', fg: '', icon: '', isAccent: true });
    }
    if (isVip && !seenKeys.has('pill:важный') && badges.length < 8) {
      seenKeys.add('pill:важный');
      badges.push({ kind: 'textPill', label: 'Важный', bg: '#d97706', fg: '#ffffff', icon: '★', isAccent: false });
    }

    return {
      avatarUrl: avatarUrl,
      avatarDomImg: avatarDomImg,
      avatarColor: avatarColor,
      badges: badges
    };
  }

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
