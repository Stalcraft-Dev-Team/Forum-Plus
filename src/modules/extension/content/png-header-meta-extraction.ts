// @ts-nocheck
// PNG-карточка: данные шапки поста (`extractPostHeaderMetaForPng`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function extractPostHeaderMetaForPng(postComment, isOp, isVip) {
  var avatarUrl = '';
  var avatarDomImg = null;
  var avatarColor = '';
  var avatarCrop = null;
  var avatarFrameUrl = '';
  var avatarFrameDomImg = null;
  var avatarFrameStyle = '';
  var avatarAccent = '';
  var badges = [];
  var seenKeys = new Set();

  if (postComment && postComment.querySelector) {
    // Анонимизатор скрывает штатную картинку и аватар Forum+ через CSS. Если эмблема ещё
    // не готова, используем инициалы текущего позывного, не подставляя скрытый оригинал.
    var aliasAvatarHost = postComment.querySelector('.Post-header .fp-za-has-avatar, .PostUser.fp-za-has-avatar');
    if (aliasAvatarHost) {
      var aliasAvatarImg = aliasAvatarHost.querySelector('.fp-za-avatar-wrap .fp-za-avatar-img');
      avatarUrl = resolvePngImageUrl(aliasAvatarImg?.currentSrc || aliasAvatarImg?.getAttribute('src') || '');
      if (avatarUrl) avatarDomImg = aliasAvatarImg;
    }
    // Forum+ replaces the forum avatar with its own host (picture, crop, frame).
    var fpHost = !aliasAvatarHost && postComment.querySelector('.Post-header .fp-post-avatar-host, .PostUser .fp-post-avatar-host');
    if (fpHost) {
      var hostImg = fpHost.querySelector('img.fp-post-avatar-img');
      var rawHostAv = fpHost.dataset.fpAvUrl ||
        (hostImg && (hostImg.currentSrc || (hostImg.getAttribute && hostImg.getAttribute('src')))) || '';
      avatarUrl = resolvePngImageUrl(rawHostAv);
      if (avatarUrl && hostImg) {
        avatarDomImg = hostImg;
      }
      var cropParts = String(fpHost.dataset.fpAvCrop || '').split(',');
      if (cropParts.length === 3) {
        avatarCrop = {
          x: core.clampNumber(Number(cropParts[0]), 0, 100, 50),
          y: core.clampNumber(Number(cropParts[1]), 0, 100, 50),
          z: core.clampNumber(Number(cropParts[2]), 100, 300, 110)
        };
      }
      var frameImgEl = fpHost.querySelector('img.fp-post-avatar-frame');
      if (frameImgEl) {
        var rawFrameSrc = frameImgEl.currentSrc || (frameImgEl.getAttribute && frameImgEl.getAttribute('src')) || '';
        avatarFrameUrl = resolvePngImageUrl(rawFrameSrc);
        if (avatarFrameUrl) avatarFrameDomImg = frameImgEl;
      }
      ['glow', 'gradient', 'dashed'].forEach(function (styleName) {
        if (!avatarFrameStyle && fpHost.classList && fpHost.classList.contains('fp-frame-' + styleName)) {
          avatarFrameStyle = styleName;
        }
      });
      avatarAccent = (fpHost.style && fpHost.style.getPropertyValue('--fp-prof-accent')) || '';
      if (!avatarColor) {
        avatarColor = parseCssColorToHex(fpHost.style && fpHost.style.getPropertyValue('--fp-orig-av-bg')) || '';
      }
    }
    var avImg = !aliasAvatarHost && !avatarUrl
      ? postComment.querySelector('.Post-header img.Avatar, .PostUser img.Avatar, .Post-header .Avatar img, .PostUser .Avatar img')
      : null;
    if (avImg && (!avImg.closest || !avImg.closest('.fp-post-avatar-host'))) {
      var rawAv = avImg.currentSrc || (avImg.getAttribute && (avImg.getAttribute('src') || avImg.getAttribute('data-src'))) || '';
      avatarUrl = resolvePngImageUrl(rawAv);
      if (avatarUrl) {
        avatarDomImg = avImg;
      }
    }
    var avBox = !aliasAvatarHost && postComment.querySelector('.Post-header .Avatar, .PostUser .Avatar');
    if (avBox) {
      try {
        var avCs = window.getComputedStyle(avBox);
        if (!avatarUrl && avCs && avCs.backgroundImage && avCs.backgroundImage !== 'none') {
          var urlMatch = avCs.backgroundImage.match(/url\(["']?([^"')]+)["']?\)/i);
          if (urlMatch && urlMatch[1]) {
            avatarUrl = resolvePngImageUrl(urlMatch[1]);
          }
        }
        avatarColor = parseCssColorToHex((avBox.style && avBox.style.backgroundColor) || (avCs && avCs.backgroundColor)) || '';
      } catch (_errAv) {
        // ignore computed style error
      }
    }

    var badgeNodes = postComment.querySelectorAll('.Post-header .PostUser-badges .Badge, .PostUser-badges .Badge, .Post-header .Badge, .Post-header .fp-author-badge');
    for (var bi = 0; bi < badgeNodes.length && badges.length < 8; bi++) {
      var bEl = badgeNodes[bi];
      if (!bEl) continue;
      if (bEl.classList && bEl.classList.contains('fp-author-badge')) {
        var fpLbl = (bEl.textContent || '').trim();
        var fpKey = 'pill:' + fpLbl.toLowerCase();
        if (fpLbl && !seenKeys.has(fpKey)) {
          seenKeys.add(fpKey);
          var isVipBadge = bEl.classList.contains('fp-author-badge--vip');
          badges.push({
            kind: 'textPill',
            label: fpLbl,
            bg: isVipBadge ? '#d97706' : '',
            fg: isVipBadge ? '#ffffff' : '',
            icon: isVipBadge ? '★' : '',
            isAccent: !isVipBadge
          });
        }
        continue;
      }

      var inUserBadges = Boolean(bEl.closest && bEl.closest('.PostUser-badges'));
      var lblNode = bEl.querySelector ? bEl.querySelector('.Badge-label') : null;
      var lblNodeVisible = false;
      if (lblNode && (lblNode.textContent || '').trim()) {
        try {
          var lCs = window.getComputedStyle(lblNode);
          lblNodeVisible = Boolean(lCs && lCs.display !== 'none' && lCs.visibility !== 'hidden' && lCs.opacity !== '0');
        } catch (_errLblCs) {
          lblNodeVisible = true;
        }
      }
      var rawAttrLbl = (bEl.getAttribute && (bEl.getAttribute('title') || bEl.getAttribute('aria-label') || bEl.getAttribute('data-original-title'))) || '';
      var visibleTextLbl = (lblNodeVisible && lblNode.textContent) || '';
      if (!visibleTextLbl) {
        var cloneB = bEl.cloneNode(true);
        if (cloneB.querySelectorAll) {
          cloneB.querySelectorAll('.Badge-icon, i, svg, img').forEach(function (rm) { rm.remove(); });
        }
        visibleTextLbl = cloneB.textContent || '';
      }
      var cleanVisibleLbl = visibleTextLbl.replace(/\s+/g, ' ').trim().slice(0, 26);
      var cleanAttrLbl = rawAttrLbl.replace(/\s+/g, ' ').trim().slice(0, 26);
      var cleanLbl = cleanVisibleLbl || cleanAttrLbl;

      var bBg = '';
      var bFg = '';
      try {
        var bCs = window.getComputedStyle(bEl);
        bBg = parseCssColorToHex((bEl.style && bEl.style.backgroundColor) || (bCs && bCs.backgroundColor));
        bFg = parseCssColorToHex((bEl.style && bEl.style.color) || (bCs && bCs.color));
      } catch (_errBadge) {
        // ignore
      }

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
    avatarCrop: avatarCrop,
    avatarFrameUrl: avatarFrameUrl,
    avatarFrameDomImg: avatarFrameDomImg,
    avatarFrameStyle: avatarFrameStyle,
    avatarAccent: avatarAccent,
    badges: badges
  };
}
