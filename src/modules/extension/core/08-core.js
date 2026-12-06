  function normalizeProfileLinks(rawLinks) {
    if (!Array.isArray(rawLinks)) {
      return [];
    }
    var out = [];
    var seen = new Set();
    for (var i = 0; i < rawLinks.length && out.length < 4; i++) {
      var item = rawLinks[i];
      var isTextBtn = Boolean(
        (Array.isArray(item) && Number(item[2]) === 1) ||
        (item && typeof item === 'object' && !Array.isArray(item) && item.kind === 'text')
      );
      var rawLabel = '';
      var rawVal = '';
      if (Array.isArray(item)) {
        rawLabel = item[0];
        rawVal = item[1];
      } else if (item && typeof item === 'object') {
        rawLabel = item.label;
        rawVal = isTextBtn ? (item.text != null ? item.text : item.value) : item.url;
      }
      var cleanLabel = typeof rawLabel === 'string'
        ? rawLabel.trim().replace(/\s+/g, ' ').slice(0, 28)
        : '';
      if (isTextBtn) {
        var cleanText = typeof rawVal === 'string'
          ? rawVal.trim().replace(/\s+/g, ' ').slice(0, 80)
          : '';
        if (!cleanText) continue;
        var textKey = 'txt:' + cleanLabel.toLowerCase() + ':' + cleanText.toLowerCase();
        if (seen.has(textKey)) continue;
        seen.add(textKey);
        out.push({
          kind: 'text',
          label: cleanLabel,
          text: cleanText
        });
        continue;
      }
      var cleanUrl = sanitizeProfileUrl(rawVal, 400);
      if (!cleanUrl || seen.has(cleanUrl)) {
        continue;
      }
      seen.add(cleanUrl);
      if (!cleanLabel) {
        try {
          cleanLabel = new URL(cleanUrl).hostname.replace(/^www\./i, '').slice(0, 28);
        } catch (_err) {
          cleanLabel = 'Ссылка';
        }
      }
      out.push({
        label: cleanLabel,
        url: cleanUrl
      });
    }
    return out;
  }

  function normalizeAvatarFreezeFrame(val) {
    if (val === null || val === undefined || val === '') return -1;
    var num = Number(val);
    if (!Number.isFinite(num) || num < 0) return -1;
    return clampNumber(num, 0, 2000, -1);
  }

  function normalizeProfileCustomization(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    var frameStyle = typeof src.frameStyle === 'string' && VALID_PROFILE_FRAME_STYLES.has(src.frameStyle)
      ? src.frameStyle
      : DEFAULT_PROFILE_THEME.frameStyle;
    var status = typeof src.status === 'string'
      ? src.status.trim().replace(/\s+/g, ' ').slice(0, 64)
      : '';
    return {
      bannerUrl: sanitizeProfileUrl(src.bannerUrl, 512),
      bannerPosX: clampNumber(src.bannerPosX == null ? DEFAULT_PROFILE_THEME.bannerPosX : src.bannerPosX, 0, 100, DEFAULT_PROFILE_THEME.bannerPosX),
      bannerPosY: clampNumber(src.bannerPosY == null ? DEFAULT_PROFILE_THEME.bannerPosY : src.bannerPosY, 0, 100, DEFAULT_PROFILE_THEME.bannerPosY),
      bannerZoom: clampNumber(src.bannerZoom == null ? DEFAULT_PROFILE_THEME.bannerZoom : src.bannerZoom, 100, 300, DEFAULT_PROFILE_THEME.bannerZoom),
      avatarUrl: sanitizeProfileUrl(src.avatarUrl, 512),
      avatarPosX: clampNumber(src.avatarPosX == null ? DEFAULT_PROFILE_THEME.avatarPosX : src.avatarPosX, 0, 100, DEFAULT_PROFILE_THEME.avatarPosX),
      avatarPosY: clampNumber(src.avatarPosY == null ? DEFAULT_PROFILE_THEME.avatarPosY : src.avatarPosY, 0, 100, DEFAULT_PROFILE_THEME.avatarPosY),
      avatarZoom: clampNumber(src.avatarZoom == null ? DEFAULT_PROFILE_THEME.avatarZoom : src.avatarZoom, 100, 300, DEFAULT_PROFILE_THEME.avatarZoom),
      avatarFreezeFrame: normalizeAvatarFreezeFrame(src.avatarFreezeFrame),
      frameUrl: sanitizeProfileUrl(src.frameUrl, 512),
      bgUrl: sanitizeProfileUrl(src.bgUrl, 512),
      accentColor: normalizeHexColor(src.accentColor, DEFAULT_PROFILE_THEME.accentColor),
      surfaceColor: normalizeHexColor(src.surfaceColor, DEFAULT_PROFILE_THEME.surfaceColor),
      textColor: normalizeHexColor(src.textColor, DEFAULT_PROFILE_THEME.textColor),
      cardOpacity: clampNumber(src.cardOpacity, 35, 100, DEFAULT_PROFILE_THEME.cardOpacity),
      cardBlur: clampNumber(src.cardBlur, 0, 24, DEFAULT_PROFILE_THEME.cardBlur),
      radius: clampNumber(src.radius, 4, 28, DEFAULT_PROFILE_THEME.radius),
      status: status,
      frameStyle: frameStyle,
      links: normalizeProfileLinks(src.links)
    };
  }

  function hasActiveProfileCustomization(raw) {
    var p = normalizeProfileCustomization(raw);
    return Boolean(
      p.bannerUrl ||
      p.bannerPosX !== DEFAULT_PROFILE_THEME.bannerPosX ||
      p.bannerPosY !== DEFAULT_PROFILE_THEME.bannerPosY ||
      p.bannerZoom !== DEFAULT_PROFILE_THEME.bannerZoom ||
      p.avatarUrl ||
      p.avatarPosX !== DEFAULT_PROFILE_THEME.avatarPosX ||
      p.avatarPosY !== DEFAULT_PROFILE_THEME.avatarPosY ||
      p.avatarZoom !== DEFAULT_PROFILE_THEME.avatarZoom ||
      p.avatarFreezeFrame !== DEFAULT_PROFILE_THEME.avatarFreezeFrame ||
      p.frameUrl ||
      p.bgUrl ||
      p.status ||
      p.frameStyle !== DEFAULT_PROFILE_THEME.frameStyle ||
      p.accentColor !== DEFAULT_PROFILE_THEME.accentColor ||
      p.surfaceColor !== DEFAULT_PROFILE_THEME.surfaceColor ||
      p.textColor !== DEFAULT_PROFILE_THEME.textColor ||
      p.cardOpacity !== DEFAULT_PROFILE_THEME.cardOpacity ||
      p.cardBlur !== DEFAULT_PROFILE_THEME.cardBlur ||
      p.radius !== DEFAULT_PROFILE_THEME.radius ||
      p.links.length > 0
    );
  }

  function findBestProfilePresetMatch(p) {
    var bestId = '';
    var bestScore = 0;
    var keys = Object.keys(PROFILE_PRESETS);
    for (var i = 0; i < keys.length; i++) {
      var pid = keys[i];
      var pre = PROFILE_PRESETS[pid];
      var score = 0;
      if (pre.bannerUrl && p.bannerUrl === pre.bannerUrl) score += 4;
      if (pre.bgUrl && p.bgUrl === pre.bgUrl) score += 4;
      if (score > bestScore) {
        bestScore = score;
        bestId = pid;
      }
    }
    return bestScore >= 4 ? bestId : '';
  }

  function encodeProfilePayload(rawProfile) {
    var p = normalizeProfileCustomization(rawProfile);
    var presetId = findBestProfilePresetMatch(p);
    var base = presetId ? normalizeProfileCustomization(PROFILE_PRESETS[presetId]) : DEFAULT_PROFILE_THEME;
    var compact = presetId ? { p: presetId } : { v: 1 };
    if (p.bannerUrl !== base.bannerUrl) compact.b = packProfileUrl(p.bannerUrl);
    if (p.bannerPosX !== base.bannerPosX) compact.bx = p.bannerPosX;
    if (p.bannerPosY !== base.bannerPosY) compact.by = p.bannerPosY;
    if (p.bannerZoom !== base.bannerZoom) compact.bz = p.bannerZoom;
    if (p.avatarUrl !== base.avatarUrl) compact.a = packProfileUrl(p.avatarUrl);
    if (p.avatarPosX !== base.avatarPosX) compact.ax = p.avatarPosX;
    if (p.avatarPosY !== base.avatarPosY) compact.ay = p.avatarPosY;
    if (p.avatarZoom !== base.avatarZoom) compact.az = p.avatarZoom;
    if (p.avatarFreezeFrame !== base.avatarFreezeFrame) compact.af = p.avatarFreezeFrame;
    if (p.frameUrl !== base.frameUrl) compact.f = packProfileUrl(p.frameUrl);
    if (p.bgUrl !== base.bgUrl) compact.g = packProfileUrl(p.bgUrl);
    if (p.accentColor !== base.accentColor) compact.ac = p.accentColor;
    if (p.surfaceColor !== base.surfaceColor) compact.sc = p.surfaceColor;
    if (p.textColor !== base.textColor) compact.tc = p.textColor;
    if (p.cardOpacity !== base.cardOpacity) compact.o = p.cardOpacity;
    if (p.cardBlur !== base.cardBlur) compact.bl = p.cardBlur;
    if (p.radius !== base.radius) compact.r = p.radius;
    if (p.status !== base.status) compact.s = p.status;
    if (p.frameStyle !== base.frameStyle) compact.fs = p.frameStyle;
    if (p.links.length > 0) {
      compact.l = p.links.map(function (lnk) {
        return lnk.kind === 'text'
          ? [lnk.label, lnk.text, 1]
          : [lnk.label, packProfileUrl(lnk.url)];
      });
    }
    return utf8ToBase64Url(JSON.stringify(compact));
  }

  function encodeProfileCode(rawProfile) {
    return 'FPP1:' + encodeProfilePayload(rawProfile);
  }

  function buildProfileShareLink(rawProfile, originInput) {
    var origin = typeof originInput === 'string' && /^https?:\/\/[^/\s]+/i.test(originInput.trim())
      ? originInput.trim().replace(/\/+$/, '')
      : 'https://forum.exbo.net';
    return origin + '/?fpp=' + encodeProfilePayload(rawProfile);
  }

  function extractProfilePayloadToken(rawInput) {
    if (typeof rawInput !== 'string') {
      return '';
    }
    var trimmed = rawInput.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    if (!trimmed) {
      return '';
    }
    var directCode = trimmed.match(/\bFPP1:([A-Za-z0-9_-]{4,})\b/);
    if (directCode && directCode[1]) {
      return directCode[1];
    }
    var queryMatch = trimmed.match(/[?#&]fpp=(?:FPP1:)?([A-Za-z0-9_-]{4,})/i);
    if (queryMatch && queryMatch[1]) {
      return queryMatch[1];
    }
    if (/^[A-Za-z0-9_-]{4,}$/.test(trimmed)) {
      return trimmed;
    }
    return '';
  }

  function decodeProfileCode(rawInput) {
    if (typeof rawInput !== 'string' || !rawInput.trim()) {
      return { ok: false, error: 'Вставьте код вида FPP1:... или ссылку Forum+ профиля.' };
    }
    var body = extractProfilePayloadToken(rawInput);
    if (!body) {
      return { ok: false, error: 'Не найден корректный код FPP1:... или ссылка ?fpp=...' };
    }
    try {
      var parsed = JSON.parse(base64UrlToUtf8(body));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: 'Повреждённый код профиля.' };
      }
      if (parsed.v != null && Number(parsed.v) !== 1) {
        return { ok: false, error: 'Неподдерживаемая версия кода профиля.' };
      }
      var presetBase = typeof parsed.p === 'string' && PROFILE_PRESETS[parsed.p]
        ? PROFILE_PRESETS[parsed.p]
        : {};
      var unpackedLinks = Array.isArray(parsed.l)
        ? parsed.l.map(function (item) {
            if (Array.isArray(item)) {
              return Number(item[2]) === 1
                ? { kind: 'text', label: item[0], text: item[1] }
                : [item[0], unpackProfileUrl(item[1])];
            }
            if (item && typeof item === 'object') {
              return item.kind === 'text'
                ? { kind: 'text', label: item.label, text: item.text }
                : { label: item.label, url: unpackProfileUrl(item.url) };
            }
            return item;
          })
        : presetBase.links;
      var profile = normalizeProfileCustomization({
        bannerUrl: parsed.b !== undefined ? unpackProfileUrl(parsed.b) : presetBase.bannerUrl,
        bannerPosX: parsed.bx !== undefined ? parsed.bx : presetBase.bannerPosX,
        bannerPosY: parsed.by !== undefined ? parsed.by : presetBase.bannerPosY,
        bannerZoom: parsed.bz !== undefined ? parsed.bz : presetBase.bannerZoom,
        avatarUrl: parsed.a !== undefined ? unpackProfileUrl(parsed.a) : presetBase.avatarUrl,
        avatarPosX: parsed.ax !== undefined ? parsed.ax : presetBase.avatarPosX,
        avatarPosY: parsed.ay !== undefined ? parsed.ay : presetBase.avatarPosY,
        avatarZoom: parsed.az !== undefined ? parsed.az : presetBase.avatarZoom,
        avatarFreezeFrame: parsed.af !== undefined ? parsed.af : presetBase.avatarFreezeFrame,
        frameUrl: parsed.f !== undefined ? unpackProfileUrl(parsed.f) : presetBase.frameUrl,
        bgUrl: parsed.g !== undefined ? unpackProfileUrl(parsed.g) : presetBase.bgUrl,
        accentColor: parsed.ac !== undefined ? parsed.ac : presetBase.accentColor,
        surfaceColor: parsed.sc !== undefined ? parsed.sc : presetBase.surfaceColor,
        textColor: parsed.tc !== undefined ? parsed.tc : presetBase.textColor,
        cardOpacity: parsed.o !== undefined ? parsed.o : presetBase.cardOpacity,
        cardBlur: parsed.bl !== undefined ? parsed.bl : presetBase.cardBlur,
        radius: parsed.r !== undefined ? parsed.r : presetBase.radius,
        status: parsed.s !== undefined ? parsed.s : presetBase.status,
        frameStyle: parsed.fs !== undefined ? parsed.fs : presetBase.frameStyle,
        links: unpackedLinks
      });
      return {
        ok: true,
        profile: profile,
        code: encodeProfileCode(profile),
        link: buildProfileShareLink(profile)
      };
    } catch (_err) {
      return { ok: false, error: 'Не удалось расшифровать код профиля.' };
    }
  }


