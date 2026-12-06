  function computeCanvasImageMetrics(imgBlk, maxWidth, maxHeight) {
    if (imgBlk && imgBlk.loadedImg) {
      var img = imgBlk.loadedImg;
      var natW = Math.max(1, Number(img.naturalWidth) || Number(img.width) || Number(imgBlk.widthHint) || 480);
      var natH = Math.max(1, Number(img.naturalHeight) || Number(img.height) || Number(imgBlk.heightHint) || 270);
      var maxScale = natW < 280 ? 1.5 : 1;
      var ratio = Math.min(maxWidth / natW, maxHeight / natH, maxScale);
      var drawW = Math.max(48, Math.round(natW * ratio));
      var drawH = Math.max(40, Math.round(natH * ratio));
      return {
        isPlaceholder: false,
        img: img,
        drawW: drawW,
        drawH: drawH,
        alt: imgBlk.alt || ''
      };
    }
    return {
      isPlaceholder: true,
      img: null,
      drawW: maxWidth,
      drawH: 56,
      alt: (imgBlk && imgBlk.alt) || '',
      host: (imgBlk && imgBlk.urlHost) || 'внешний ресурс'
    };
  }

  function drawCanvasImageBox(ctx, metric, x, y, maxW, borderHex, boxBgHex, textHex, mutedHex, accentHex) {
    var boxW = Math.min(maxW, metric.drawW);
    var boxH = metric.drawH;
    var drawX = x;

    if (metric.isPlaceholder) {
      drawCanvasRoundRect(ctx, drawX, y, boxW, boxH, 10);
      ctx.fillStyle = boxBgHex;
      ctx.fill();
      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = accentHex;
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      var titleLbl = '🖼 Изображение' + (metric.host ? (' (' + metric.host + ')') : '');
      ctx.fillText(titleLbl, drawX + 14, y + 24);

      ctx.fillStyle = mutedHex;
      ctx.font = '400 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      var subLbl = metric.alt || 'Хостинг запретил прямой рендер на внешний холст (CORS)';
      while (subLbl.length > 8 && ctx.measureText(subLbl).width > boxW - 28) {
        subLbl = subLbl.slice(0, -2) + '…';
      }
      ctx.fillText(subLbl, drawX + 14, y + 42);
      return boxH;
    }

    ctx.save();
    drawCanvasRoundRect(ctx, drawX, y, boxW, boxH, 10);
    ctx.fillStyle = boxBgHex;
    ctx.fill();
    ctx.clip();
    ctx.drawImage(metric.img, drawX, y, boxW, boxH);
    ctx.restore();

    drawCanvasRoundRect(ctx, drawX, y, boxW, boxH, 10);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 1;
    ctx.stroke();

    return boxH;
  }

  function parseCssColorToHex(cssColor) {
    var raw = String(cssColor || '').trim();
    if (!raw) return '';
    if (/^#[0-9a-f]{3,8}$/i.test(raw)) {
      return typeof core.normalizeHexColor === 'function' ? core.normalizeHexColor(raw, '') : raw;
    }
    var m = raw.match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i);
    if (!m) return '';
    if (m[4] !== undefined && Number(m[4]) <= 0.05) return '';
    var toHex = function (v) {
      return Math.max(0, Math.min(255, Math.round(Number(v) || 0))).toString(16).padStart(2, '0');
    };
    return '#' + toHex(m[1]) + toHex(m[2]) + toHex(m[3]);
  }

  function hexToRgbaString(hex, alpha) {
    var norm = typeof core.normalizeHexColor === 'function' ? core.normalizeHexColor(hex, '#1b2232') : '#1b2232';
    var r = parseInt(norm.slice(1, 3), 16);
    var g = parseInt(norm.slice(3, 5), 16);
    var b = parseInt(norm.slice(5, 7), 16);
    var a = Math.max(0, Math.min(1, Number(alpha)));
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + a.toFixed(3) + ')';
  }

  function extractCssPseudoGlyph(rawContent) {
    var raw = String(rawContent || '').trim();
    if (!raw || raw === 'none' || raw === 'normal' || raw === 'open-quote' || raw === 'close-quote') {
      return '';
    }
    if ((raw[0] === '"' && raw[raw.length - 1] === '"') || (raw[0] === '\'' && raw[raw.length - 1] === '\'')) {
      raw = raw.slice(1, -1);
    }
    if (!raw) return '';
    var decoded = raw
      .replace(/\\([0-9a-fA-F]{1,6})\s?/g, function (_m, hex) {
        var cp = parseInt(hex, 16);
        if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff) return '';
        try {
          return String.fromCodePoint(cp);
        } catch (_e) {
          return '';
        }
      })
      .replace(/\\(["'\\])/g, '$1');
    return /\S/.test(decoded) ? decoded : '';
  }

  function serializeBadgeSvgToDataUrl(svgEl, fillColor) {
    if (!svgEl || !svgEl.cloneNode) return '';
    try {
      var clone = svgEl.cloneNode(true);
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', '40');
      clone.setAttribute('height', '40');
      var color = fillColor || '#131722';
      if (!clone.getAttribute('fill')) {
        clone.setAttribute('fill', color);
      }
      var xml = new XMLSerializer().serializeToString(clone);
      xml = xml.replace(/currentColor/gi, color);
      return 'data:image/svg+xml;utf8,' + encodeURIComponent(xml);
    } catch (_errSvg) {
      return '';
    }
  }

  function mapBadgeIconFromElement(badgeEl) {
    if (!badgeEl || !badgeEl.querySelector) return '';
    var iconEl = badgeEl.querySelector('i.icon, i[class*="fa-"], .Badge-icon');
    if (!iconEl) return '';
    if (!iconEl.querySelector || !iconEl.querySelector('svg, img')) {
      var txt = (iconEl.textContent || '').trim();
      if (txt) return txt.slice(0, 4);
    }
    var cls = String(iconEl.className || '').toLowerCase();
    if (/handshake/.test(cls)) return '🤝';
    if (/shield|user-shield/.test(cls)) return '🛡';
    if (/code|terminal|laptop/.test(cls)) return '⌘';
    if (/wrench|cog|tools|hammer/.test(cls)) return '🛠';
    if (/crown|chess/.test(cls)) return '👑';
    if (/trophy|award|medal/.test(cls)) return '🏆';
    if (/star/.test(cls)) return '★';
    if (/check/.test(cls)) return '✓';
    if (/bolt|zap/.test(cls)) return '⚡';
    if (/bullhorn/.test(cls)) return '📢';
    if (/compass|map/.test(cls)) return '🧭';
    if (/snowflake/.test(cls)) return '❄';
    if (/fire|flame/.test(cls)) return '🔥';
    if (/gem/.test(cls)) return '◆';
    if (/heart/.test(cls)) return '❤';
    if (/bug/.test(cls)) return '🪲';
    if (/book|scroll|file-alt/.test(cls)) return '📜';
    if (/comment/.test(cls)) return '💬';
    if (/users|user-friends/.test(cls)) return '👥';
    if (/camera|image/.test(cls)) return '📷';
    if (/gamepad/.test(cls)) return '🎮';
    if (/gavel|balance/.test(cls)) return '⚖';
    return '';
  }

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

