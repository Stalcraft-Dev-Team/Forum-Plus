// @ts-nocheck
// PNG-карточка: данные шапки поста (`extractPostHeaderMetaForPng`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function extractPostHeaderMetaForPng(postComment, isOp, isVip) {
  var avatarUrl = '';
  var avatarDomImg = null;
  var avatarColor = '';
  var badges = [];
  var seenKeys = new Set();

  if (postComment && postComment.querySelector) {
    var avImg = postComment.querySelector('.Post-header img.Avatar, .PostUser img.Avatar, .Post-header .Avatar img, .PostUser .Avatar img');
    if (avImg) {
      var rawAv = avImg.currentSrc || (avImg.getAttribute && (avImg.getAttribute('src') || avImg.getAttribute('data-src'))) || '';
      avatarUrl = resolvePngImageUrl(rawAv);
      if (avatarUrl) {
        avatarDomImg = avImg;
      }
    }
    var avBox = postComment.querySelector('.Post-header .Avatar, .PostUser .Avatar');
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
    badges: badges
  };
}
