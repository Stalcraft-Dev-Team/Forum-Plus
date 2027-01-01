// @ts-nocheck
// Шаблоны профиля и нормализация оформления (`PROFILE_PRESETS`, `normalizeProfileCustomization`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var VALID_PROFILE_FRAME_STYLES = new Set(['none', 'glow', 'gradient', 'dashed']);

var DEFAULT_PROFILE_THEME = {
  musicUrl: '',
  musicTrackId: 0,
  musicStart: 0,
  musicEnd: 0,
  bannerUrl: '',
  bannerPosX: 50,
  bannerPosY: 50,
  bannerZoom: 100,
  avatarUrl: '',
  avatarPosX: 50,
  avatarPosY: 50,
  avatarZoom: 110,
  avatarFreezeFrame: -1,
  frameUrl: '',
  bgUrl: '',
  accentColor: '#38bdf8',
  surfaceColor: '#131722',
  textColor: '#f1f5f9',
  cardOpacity: 88,
  cardBlur: 10,
  radius: 16,
  status: '',
  frameStyle: 'none',
  links: []
};

var PROFILE_PRESETS = {
  cyber: {
    bannerUrl: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1200&q=80',
    bgUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80',
    accentColor: '#38bdf8',
    surfaceColor: '#0f172a',
    textColor: '#f1f5f9',
    cardOpacity: 84,
    cardBlur: 10,
    radius: 18,
    frameStyle: 'glow',
    status: 'Кибер-режим Forum+'
  },
  zone: {
    bannerUrl: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=80',
    bgUrl: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1200&q=80',
    accentColor: '#34d399',
    surfaceColor: '#0d1b16',
    textColor: '#ecfdf5',
    cardOpacity: 86,
    cardBlur: 8,
    radius: 14,
    frameStyle: 'gradient',
    status: 'В рейде по Зоне'
  },
  sunset: {
    bannerUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80',
    bgUrl: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80',
    accentColor: '#fb7185',
    surfaceColor: '#1f1224',
    textColor: '#fdf2f8',
    cardOpacity: 85,
    cardBlur: 12,
    radius: 20,
    frameStyle: 'gradient',
    status: 'Тёплый закат'
  },
  ice: {
    bannerUrl: 'https://images.unsplash.com/photo-1483728642387-6c3bdd6c93e5?auto=format&fit=crop&w=1200&q=80',
    bgUrl: 'https://images.unsplash.com/photo-1516912481808-3406841bd33c?auto=format&fit=crop&w=1200&q=80',
    accentColor: '#7dd3fc',
    surfaceColor: '#0c1829',
    textColor: '#f0f9ff',
    cardOpacity: 86,
    cardBlur: 12,
    radius: 16,
    frameStyle: 'glow',
    status: 'Ледяной фронт'
  }
};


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
  var musicUrl = normalizeProfileMusicUrl(src.musicUrl);
  var clip = musicUrl && Number.isSafeInteger(src.musicStart) && Number.isSafeInteger(src.musicEnd) &&
    src.musicStart >= 0 && src.musicEnd > src.musicStart && src.musicEnd <= 86400;
  return {
    musicUrl: musicUrl,
    musicTrackId: musicUrl && !musicUrl.startsWith('https://youtu.be/') &&
      Number.isSafeInteger(src.musicTrackId) && src.musicTrackId > 0 ? src.musicTrackId : 0,
    musicStart: clip ? src.musicStart : 0,
    musicEnd: clip ? src.musicEnd : 0,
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
    p.musicUrl ||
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
