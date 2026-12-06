  var USER_PROFILE_CACHE_TTL_MS = 15 * 60 * 1000;
  var USER_PROFILE_CACHE_MAX_ENTRIES = 250;

  function normalizeProfileCacheUsername(raw) {
    return typeof raw === 'string'
      ? raw.trim().replace(/^@+/, '').toLowerCase()
      : '';
  }

  function extractPostAvatarProfileSummary(rawProfile) {
    if (!rawProfile || typeof rawProfile !== 'object') {
      return {
        hasProfile: false,
        avatarUrl: '',
        avatarPosX: DEFAULT_PROFILE_THEME.avatarPosX,
        avatarPosY: DEFAULT_PROFILE_THEME.avatarPosY,
        avatarZoom: DEFAULT_PROFILE_THEME.avatarZoom,
        avatarFreezeFrame: DEFAULT_PROFILE_THEME.avatarFreezeFrame,
        frameUrl: '',
        frameStyle: 'none',
        accentColor: DEFAULT_PROFILE_THEME.accentColor
      };
    }
    var norm = normalizeProfileCustomization(rawProfile);
    var hasAvatarVisual = Boolean(
      norm.avatarUrl ||
      norm.frameUrl ||
      (norm.frameStyle && norm.frameStyle !== 'none') ||
      norm.avatarFreezeFrame >= 0
    );
    return {
      hasProfile: hasAvatarVisual,
      avatarUrl: norm.avatarUrl,
      avatarPosX: norm.avatarPosX,
      avatarPosY: norm.avatarPosY,
      avatarZoom: norm.avatarZoom,
      avatarFreezeFrame: norm.avatarFreezeFrame,
      frameUrl: norm.frameUrl,
      frameStyle: norm.frameStyle,
      accentColor: norm.accentColor
    };
  }

  function buildUserProfileCacheEntry(rawProfile, nowMs, visited) {
    var ts = typeof nowMs === 'number' && Number.isFinite(nowMs) ? Math.floor(nowMs) : Date.now();
    var summary = extractPostAvatarProfileSummary(rawProfile);
    return {
      ts: ts,
      visited: Boolean(visited),
      hasProfile: summary.hasProfile,
      avatarUrl: summary.avatarUrl,
      avatarPosX: summary.avatarPosX,
      avatarPosY: summary.avatarPosY,
      avatarZoom: summary.avatarZoom,
      avatarFreezeFrame: summary.avatarFreezeFrame,
      frameUrl: summary.frameUrl,
      frameStyle: summary.frameStyle,
      accentColor: summary.accentColor
    };
  }

  function shouldSkipUserProfileFetch(entry, nowMs, ttlMs) {
    if (!entry || typeof entry !== 'object') {
      return false;
    }
    var ts = Number(entry.ts);
    if (!Number.isFinite(ts) || ts <= 0) {
      return false;
    }
    var now = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
    var ttl = typeof ttlMs === 'number' && ttlMs > 0 ? ttlMs : USER_PROFILE_CACHE_TTL_MS;
    return (now - ts) >= 0 && (now - ts) < ttl;
  }

  function pruneUserProfileCacheMap(rawMap, nowMs, ttlMs, maxEntries) {
    var src = rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap) ? rawMap : {};
    var now = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
    var ttl = typeof ttlMs === 'number' && ttlMs > 0 ? ttlMs : USER_PROFILE_CACHE_TTL_MS;
    var limit = typeof maxEntries === 'number' && maxEntries > 0 ? maxEntries : USER_PROFILE_CACHE_MAX_ENTRIES;
    var validEntries = [];

    Object.keys(src).forEach(function (rawKey) {
      var key = normalizeProfileCacheUsername(rawKey);
      var item = src[rawKey];
      if (!key || !item || typeof item !== 'object') {
        return;
      }
      var ts = Number(item.ts);
      if (!Number.isFinite(ts) || ts <= 0 || (now - ts) >= ttl || (ts - now) > 60000) {
        return;
      }
      var summary = item.hasProfile
        ? extractPostAvatarProfileSummary(item)
        : {
            hasProfile: false,
            avatarUrl: '',
            avatarPosX: DEFAULT_PROFILE_THEME.avatarPosX,
            avatarPosY: DEFAULT_PROFILE_THEME.avatarPosY,
            avatarZoom: DEFAULT_PROFILE_THEME.avatarZoom,
            avatarFreezeFrame: DEFAULT_PROFILE_THEME.avatarFreezeFrame,
            frameUrl: '',
            frameStyle: 'none',
            accentColor: DEFAULT_PROFILE_THEME.accentColor
          };
      validEntries.push({
        key: key,
        val: {
          ts: Math.floor(ts),
          visited: Boolean(item.visited),
          hasProfile: summary.hasProfile,
          avatarUrl: summary.avatarUrl,
          avatarPosX: summary.avatarPosX,
          avatarPosY: summary.avatarPosY,
          avatarZoom: summary.avatarZoom,
          avatarFreezeFrame: summary.avatarFreezeFrame,
          frameUrl: summary.frameUrl,
          frameStyle: summary.frameStyle,
          accentColor: summary.accentColor
        }
      });
    });

    validEntries.sort(function (a, b) {
      return b.val.ts - a.val.ts;
    });

    var out = {};
    for (var i = 0; i < validEntries.length && i < limit; i++) {
      out[validEntries[i].key] = validEntries[i].val;
    }
    return out;
  }

  function extractBioLinksFromHtml(bioHtml) {
    var html = typeof bioHtml === 'string' ? bioHtml : '';
    if (!html) {
      return { plainText: '', hrefs: [] };
    }
    var hrefs = [];
    var hrefRe = /href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    var m;
    while ((m = hrefRe.exec(html)) !== null) {
      var rawHref = (m[1] || m[2] || '').replace(/&amp;/gi, '&').trim();
      if (rawHref) {
        hrefs.push(rawHref);
      }
    }
    var plainText = html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
    return {
      plainText: plainText,
      hrefs: hrefs
    };
  }

  function extractFlarumUserBioRecord(apiJsonOrUser) {
    if (!apiJsonOrUser || typeof apiJsonOrUser !== 'object') {
      return null;
    }
    var userNode = apiJsonOrUser.data && apiJsonOrUser.data.type === 'users'
      ? apiJsonOrUser.data
      : (apiJsonOrUser.type === 'users' ? apiJsonOrUser : null);
    if (!userNode || !userNode.attributes || typeof userNode.attributes !== 'object') {
      return null;
    }
    var attrs = userNode.attributes;
    var username = typeof attrs.username === 'string' ? attrs.username.trim() : '';
    var slug = typeof attrs.slug === 'string' ? attrs.slug.trim() : username;
    var rawBio = typeof attrs.bio === 'string' ? attrs.bio : '';
    var rawBioHtml = typeof attrs.bioHtml === 'string' ? attrs.bioHtml : '';
    var hasBioField = typeof attrs.bio === 'string' || typeof attrs.bioHtml === 'string';
    var parsedHtml = extractBioLinksFromHtml(rawBioHtml);
    var combinedText = [rawBio, parsedHtml.plainText].filter(Boolean).join(' ').trim();
    return {
      userId: userNode.id != null ? String(userNode.id).trim() : '',
      username: username,
      slug: slug,
      hasBioField: hasBioField,
      bioText: combinedText,
      hrefs: parsedHtml.hrefs
    };
  }
