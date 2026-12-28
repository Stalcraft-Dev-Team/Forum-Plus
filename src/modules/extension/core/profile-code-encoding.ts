// @ts-nocheck
// Кодирование и разбор кода профиля `FPP1:` (`encodeProfileCode`, `decodeProfileCode`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function encodeProfilePayload(rawProfile) {
  var p = normalizeProfileCustomization(rawProfile);
  var presetId = findBestProfilePresetMatch(p);
  var base = presetId ? normalizeProfileCustomization(PROFILE_PRESETS[presetId]) : DEFAULT_PROFILE_THEME;
  var compact = presetId ? { p: presetId } : { v: 1 };
  if (p.musicUrl) compact.m = packProfileUrl(p.musicUrl);
  if (p.musicTrackId) compact.mi = p.musicTrackId;
  if (p.musicEnd) compact.mt = [p.musicStart, p.musicEnd];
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
      musicUrl: parsed.m !== undefined ? unpackProfileUrl(parsed.m) : parsed.musicUrl,
      musicTrackId: parsed.mi !== undefined ? parsed.mi : parsed.musicTrackId,
      musicStart: Array.isArray(parsed.mt) ? parsed.mt[0] : parsed.musicStart,
      musicEnd: Array.isArray(parsed.mt) ? parsed.mt[1] : parsed.musicEnd,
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
