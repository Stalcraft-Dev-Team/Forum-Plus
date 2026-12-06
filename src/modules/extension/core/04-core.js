  function normalizePostBookmarks(raw, maxItems) {
    var limit = typeof maxItems === 'number' && maxItems > 0 ? maxItems : 100;
    if (!Array.isArray(raw)) {
      return [];
    }
    var seen = new Set();
    var out = [];
    for (var i = 0; i < raw.length && out.length < limit; i++) {
      var item = raw[i];
      if (!item || typeof item !== 'object') continue;
      var threadKey = typeof item.threadKey === 'string' ? item.threadKey.trim().slice(0, 80) : '';
      var postNumber = clampNumber(item.postNumber, 1, 9999999, 1);
      var postId = typeof item.postId === 'string' ? item.postId.trim().slice(0, 64) : '';
      var key = typeof item.key === 'string' && item.key.trim()
        ? item.key.trim().slice(0, 120)
        : (threadKey ? (threadKey + ':' + postNumber) : postId);
      var path = typeof item.path === 'string' ? item.path.trim().slice(0, 512) : '';
      var originalUrl = typeof item.originalUrl === 'string' ? item.originalUrl.trim().slice(0, 512) : '';
      var threadTitle = typeof item.threadTitle === 'string' ? item.threadTitle.trim().slice(0, 160) : '';
      if (!key || !path || !/^(\/|https?:\/\/)/i.test(path) || seen.has(key)) continue;
      if (originalUrl && !/^https?:\/\//i.test(originalUrl)) {
        originalUrl = 'https://forum.exbo.net' + (path.charAt(0) === '/' ? path : '/' + path);
      }
      seen.add(key);
      out.push({
        key: key,
        postId: postId,
        postNumber: postNumber,
        threadKey: threadKey,
        threadTitle: threadTitle || ('Тема #' + (threadKey || '?')),
        author: typeof item.author === 'string' ? item.author.trim().slice(0, 48) : 'Аноним',
        createdAt: typeof item.createdAt === 'string' ? item.createdAt.trim().slice(0, 48) : '',
        excerpt: typeof item.excerpt === 'string' ? item.excerpt.trim().replace(/\s+/g, ' ').slice(0, 280) : '',
        path: path,
        originalUrl: originalUrl || ('https://forum.exbo.net' + (path.charAt(0) === '/' ? path : '/' + path)),
        ts: Number.isFinite(Number(item.ts)) ? Number(item.ts) : Date.now()
      });
    }
    return out;
  }

  function extractThreadKeyFromPath(pathOrUrl) {
    var rawPath = String(pathOrUrl || '').split(/[?#]/)[0].trim();
    if (!rawPath) {
      return '';
    }
    var match = rawPath.match(/\/d\/([^/?#]+)/);
    if (!match || !match[1]) {
      return '';
    }
    var numMatch = match[1].match(/^(\d+)/);
    return numMatch ? numMatch[1] : match[1].slice(0, 80);
  }

  function normalizeReadKeys(raw, maxItems) {
    var limit = typeof maxItems === 'number' && maxItems > 0 ? maxItems : 200;
    if (!Array.isArray(raw)) {
      return [];
    }
    var seen = new Set();
    var out = [];
    for (var i = 0; i < raw.length && out.length < limit; i++) {
      var k = typeof raw[i] === 'string' ? raw[i].trim().slice(0, 80) : '';
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.push(k);
    }
    return out;
  }

  function normalizeSeenFeatures(raw) {
    if (!Array.isArray(raw)) {
      return [];
    }
    var seen = new Set();
    var out = [];
    for (var i = 0; i < raw.length && out.length < 100; i++) {
      var id = typeof raw[i] === 'string' ? raw[i].trim().slice(0, 64) : '';
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
    return out;
  }

  function normalizeBackgroundUrl(raw) {
    if (typeof raw !== 'string') {
      return '';
    }
    var trimmed = raw.trim();
    if (!trimmed) {
      return '';
    }
    if (/^data:image\/(?:png|jpeg|jpg|gif|webp|avif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
      return trimmed.length <= 4500000 ? trimmed : '';
    }
    var urlCandidate = trimmed.slice(0, 2048);
    if (typeof URL === 'function') {
      try {
        var parsed = new URL(urlCandidate);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          return '';
        }
        return parsed.href;
      } catch (_err) {
        return '';
      }
    }
    return /^https?:\/\/[^\s"'<>]+$/i.test(urlCandidate) ? urlCandidate : '';
  }

  function getCatalogFontById(id) {
    return typeof id === 'string' && Object.prototype.hasOwnProperty.call(FREE_FONT_MAP, id)
      ? FREE_FONT_MAP[id]
      : null;
  }

  function getCatalogFontUrl(id) {
    var entry = getCatalogFontById(id);
    if (!entry) {
      return '';
    }
    return 'https://fonts.googleapis.com/css2?family=' + entry.googleFamily + '&display=swap';
  }

  function normalizeCatalogFontList(raw) {
    if (!Array.isArray(raw)) {
      return [];
    }
    var seen = new Set();
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var id = raw[i];
      if (typeof id !== 'string' || !getCatalogFontById(id) || seen.has(id)) {
        continue;
      }
      seen.add(id);
      out.push(id);
    }
    return out;
  }

  function normalizeLayoutOrderList(raw, defaultIds) {
    var allowed = new Set(defaultIds);
    var seen = new Set();
    var out = [];
    if (Array.isArray(raw)) {
      for (var i = 0; i < raw.length; i++) {
        var id = raw[i];
        if (typeof id !== 'string' || !allowed.has(id) || seen.has(id)) {
          continue;
        }
        seen.add(id);
        out.push(id);
      }
    }
    for (var j = 0; j < defaultIds.length; j++) {
      if (!seen.has(defaultIds[j])) {
        seen.add(defaultIds[j]);
        out.push(defaultIds[j]);
      }
    }
    return out;
  }

  function normalizeLayoutHiddenList(raw, defaultIds) {
    if (!Array.isArray(raw)) {
      return [];
    }
    var allowed = new Set(defaultIds);
    var seen = new Set();
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var id = raw[i];
      if (typeof id !== 'string' || !allowed.has(id) || seen.has(id)) {
        continue;
      }
      seen.add(id);
      out.push(id);
    }
    return out;
  }

  function normalizePanelLayout(raw) {
    var input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    var primaryTabsOrder = normalizeLayoutOrderList(input.primaryTabsOrder, PANEL_LAYOUT_IDS.primaryTabs);
    var primaryTabsHidden = normalizeLayoutHiddenList(input.primaryTabsHidden, PANEL_LAYOUT_IDS.primaryTabs);
    var quickTabsOrder = normalizeLayoutOrderList(input.quickTabsOrder, PANEL_LAYOUT_IDS.quickTabs);
    var quickTabsHidden = normalizeLayoutHiddenList(input.quickTabsHidden, PANEL_LAYOUT_IDS.quickTabs);

    var visiblePrimaryCount = primaryTabsOrder.length - primaryTabsHidden.length;
    var visibleQuickCount = quickTabsOrder.length - quickTabsHidden.length;
    if (visiblePrimaryCount + visibleQuickCount <= 0) {
      var keepTab = primaryTabsOrder[0] || 'colors';
      primaryTabsHidden = primaryTabsHidden.filter(function (id) {
        return id !== keepTab;
      });
    }

    return {
      primaryTabsOrder: primaryTabsOrder,
      primaryTabsHidden: primaryTabsHidden,
      quickTabsOrder: quickTabsOrder,
      quickTabsHidden: quickTabsHidden,
      fastButtonsOrder: normalizeLayoutOrderList(input.fastButtonsOrder, PANEL_LAYOUT_IDS.fastButtons),
      fastButtonsHidden: normalizeLayoutHiddenList(input.fastButtonsHidden, PANEL_LAYOUT_IDS.fastButtons),
      heroButtonsOrder: normalizeLayoutOrderList(input.heroButtonsOrder, PANEL_LAYOUT_IDS.heroButtons),
      heroButtonsHidden: normalizeLayoutHiddenList(input.heroButtonsHidden, PANEL_LAYOUT_IDS.heroButtons),
      postButtonsOrder: normalizeLayoutOrderList(input.postButtonsOrder, PANEL_LAYOUT_IDS.postButtons),
      postButtonsHidden: normalizeLayoutHiddenList(input.postButtonsHidden, PANEL_LAYOUT_IDS.postButtons),
      panelExtraHidden: normalizeLayoutHiddenList(input.panelExtraHidden, PANEL_LAYOUT_IDS.panelExtraButtons),
      postFeaturesOrder: normalizeLayoutOrderList(input.postFeaturesOrder, PANEL_LAYOUT_IDS.postFeatures),
      postFeaturesHidden: normalizeLayoutHiddenList(input.postFeaturesHidden, PANEL_LAYOUT_IDS.postFeatures),
      authorFeaturesOrder: normalizeLayoutOrderList(input.authorFeaturesOrder, PANEL_LAYOUT_IDS.authorFeatures),
      authorFeaturesHidden: normalizeLayoutHiddenList(input.authorFeaturesHidden, PANEL_LAYOUT_IDS.authorFeatures),
      featureSectionsOrder: normalizeLayoutOrderList(input.featureSectionsOrder, PANEL_LAYOUT_IDS.featureSections),
      featureSectionsHidden: normalizeLayoutHiddenList(input.featureSectionsHidden, PANEL_LAYOUT_IDS.featureSections)
    };
  }

  function getFontFamilyStack(id) {
    var catFont = getCatalogFontById(id);
    if (catFont) {
      return catFont.stack;
    }
    return FONT_FAMILY_STACKS[VALID_FONT_FAMILIES.has(id) ? id : 'system'];
  }

  function getNewYearCountdown(nowInput) {
    var now = nowInput instanceof Date ? nowInput : (nowInput ? new Date(nowInput) : new Date());
    if (Number.isNaN(now.getTime())) {
      now = new Date();
    }
    var y = now.getFullYear();
    var m = now.getMonth();
    var d = now.getDate();
    var isHolidaySeason = (m === 0 && d < 11) || m === 10 || m === 11;
    var targetYear = m === 0 && d < 11 ? y : y + 1;
    var target = new Date(targetYear, 0, 11, 0, 0, 0, 0);
    var remainingMs = Math.max(0, target.getTime() - now.getTime());
    var totalSeconds = Math.floor(remainingMs / 1000);
    var days = Math.floor(totalSeconds / 86400);
    var hours = Math.floor((totalSeconds % 86400) / 3600);
    var minutes = Math.floor((totalSeconds % 3600) / 60);
    var seconds = totalSeconds % 60;
    return {
      targetYear: targetYear,
      targetTimestamp: target.getTime(),
      isHolidaySeason: isHolidaySeason,
      remainingMs: remainingMs,
      days: days,
      hours: hours,
      minutes: minutes,
      seconds: seconds
    };
  }

