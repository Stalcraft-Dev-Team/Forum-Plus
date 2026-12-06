  function deriveThemePaletteFromPixels(rgbaData, options) {
    if (!rgbaData || typeof rgbaData.length !== 'number' || rgbaData.length < 4) {
      return null;
    }

    var opts = options && typeof options === 'object' ? options : {};
    var bgEnabled = opts.bgEnabled !== false;
    var rawDimPct = opts.bgDimPct == null ? 0 : clampNumber(opts.bgDimPct, 0, 92, 0);
    var dimAlpha = bgEnabled ? rawDimPct / 100 : 0;
    var keepImg = 1 - dimAlpha;
    var scrimR = 10 * dimAlpha;
    var scrimG = 12 * dimAlpha;
    var scrimB = 20 * dimAlpha;

    var BUCKET_COUNT = 24;
    var buckets = [];
    for (var b = 0; b < BUCKET_COUNT; b++) {
      buckets.push({ count: 0, bgWeight: 0, accWeight: 0, sumR: 0, sumG: 0, sumB: 0, satSum: 0 });
    }

    var sumR = 0;
    var sumG = 0;
    var sumB = 0;
    var sumEffLum = 0;
    var total = 0;
    var chromaticCount = 0;

    for (var i = 0; i + 3 < rgbaData.length; i += 4) {
      if (rgbaData[i + 3] < 120) continue;
      var r = rgbaData[i];
      var g = rgbaData[i + 1];
      var bVal = rgbaData[i + 2];
      var effR = r * keepImg + scrimR;
      var effG = g * keepImg + scrimG;
      var effB = bVal * keepImg + scrimB;

      sumR += r;
      sumG += g;
      sumB += bVal;
      var rawLum = (0.2126 * r + 0.7152 * g + 0.0722 * bVal) / 255;
      var effLum = (0.2126 * effR + 0.7152 * effG + 0.0722 * effB) / 255;
      sumEffLum += effLum;
      total++;

      var max = Math.max(r, g, bVal);
      var min = Math.min(r, g, bVal);
      var chroma = max - min;
      var sat = max === 0 ? 0 : chroma / max;

      // Ignore compression noise / grayscale pixels (chroma < 18 or low sat)
      if (chroma >= 18 && sat >= 0.14) {
        chromaticCount++;
        var pxHex = rgbToHex(r, g, bVal);
        var pxHsl = hexToHsl(pxHex);
        var bucketIdx = Math.floor(((pxHsl.h % 360) + 360) % 360 / 15) % BUCKET_COUNT;
        var bucket = buckets[bucketIdx];
        var bgW = (0.85 + Math.min(0.45, sat * 0.55)) * Math.max(0.28, 1 - Math.abs(rawLum - 0.36) * 0.8);
        var accW = (0.15 + sat * sat * 1.4) * (rawLum > 0.14 && rawLum < 0.9 ? 1.45 : 0.45);
        bucket.count += 1;
        bucket.bgWeight += bgW;
        bucket.accWeight += accW;
        bucket.sumR += r;
        bucket.sumG += g;
        bucket.sumB += bVal;
        bucket.satSum += sat;
      }
    }

    if (!total) return null;

    var avgHex = rgbToHex(sumR / total, sumG / total, sumB / total);
    var avgHsl = hexToHsl(avgHex);
    var avgLumPct = (sumEffLum / total) * 100;
    var isLightPhoto = avgLumPct > 68;
    var chromaticRatio = chromaticCount / total;
    var isMonochrome = chromaticRatio < 0.04 || chromaticCount < 6;

    var baseHue;
    var baseSat;
    var accentHex;
    var gradientConfig;

    if (isMonochrome) {
      // Genuine grayscale or subtle monochrome tint (no muddy brown/neon-green artifacts)
      var hasSubtleTint = avgHsl.s >= 9;
      baseHue = hasSubtleTint ? avgHsl.h : 215;
      baseSat = hasSubtleTint ? Math.min(10, avgHsl.s) : 5;
      accentHex = isLightPhoto
        ? hslToHex(baseHue, hasSubtleTint ? 28 : 22, 36)
        : hslToHex(baseHue, hasSubtleTint ? 28 : 24, 72);
      gradientConfig = {
        enabled: false,
        color: hslToHex(baseHue, baseSat + 6, isLightPhoto ? 88 : 20),
        angle: 135,
        intensity: 40
      };
    } else {
      var minClusterPixels = Math.max(3, Math.floor(chromaticCount * 0.04));
      var bestBgIdx = -1;
      var bestBgScore = -1;
      var bestAccIdx = -1;
      var bestAccScore = -1;

      for (var k = 0; k < BUCKET_COUNT; k++) {
        var prevB = buckets[(k - 1 + BUCKET_COUNT) % BUCKET_COUNT];
        var curB = buckets[k];
        var nextB = buckets[(k + 1) % BUCKET_COUNT];
        var areaWeight = 0.45 + 0.55 * (curB.count / Math.max(1, chromaticCount));
        var smoothedBg = (curB.bgWeight + (prevB.bgWeight + nextB.bgWeight) * 0.35) * areaWeight;
        if (curB.count > 0 && smoothedBg > bestBgScore) {
          bestBgScore = smoothedBg;
          bestBgIdx = k;
        }
        if (curB.count >= minClusterPixels) {
          var avgAcc = curB.accWeight / curB.count;
          var accArea = Math.sqrt(curB.count / Math.max(1, chromaticCount));
          var accScore = avgAcc * (0.35 + 0.65 * accArea);
          if (accScore > bestAccScore) {
            bestAccScore = accScore;
            bestAccIdx = k;
          }
        }
      }

      if (bestAccIdx === -1) {
        bestAccIdx = bestBgIdx;
      }

      var bgBucket = buckets[bestBgIdx];
      var bgClusterHex = rgbToHex(bgBucket.sumR / bgBucket.count, bgBucket.sumG / bgBucket.count, bgBucket.sumB / bgBucket.count);
      var bgClusterHsl = hexToHsl(bgClusterHex);
      var avgBucketSatPct = (bgBucket.satSum / bgBucket.count) * 100;
      var dominanceScale = Math.min(1, chromaticRatio * 2.2);

      baseHue = bgClusterHsl.h;
      baseSat = clampNumber(Math.round(avgBucketSatPct * 0.36 * dominanceScale), 8, 32, 18);

      var accBucket = buckets[bestAccIdx];
      var accClusterHex = rgbToHex(accBucket.sumR / accBucket.count, accBucket.sumG / accBucket.count, accBucket.sumB / accBucket.count);
      var accClusterHsl = hexToHsl(accClusterHex);
      var accSat = clampNumber(accClusterHsl.s, 46, 80, 64);
      var accLight = isLightPhoto ? 40 : 64;
      accentHex = hslToHex(accClusterHsl.h, accSat, accLight);

      gradientConfig = {
        enabled: true,
        color: hslToHex((accClusterHsl.h + 18) % 360, clampNumber(Math.round(accSat * 0.55), 20, 48, 32), isLightPhoto ? 86 : 20),
        angle: 135,
        intensity: 46
      };
    }

    var bgLight = isLightPhoto ? 94 : clampNumber(Math.round(8 + (avgLumPct / 68) * 5), 8, 13, 10);
    var surfaceLight = isLightPhoto ? 100 : bgLight + 5;
    var bgHex = isLightPhoto
      ? hslToHex(baseHue, Math.min(16, baseSat), bgLight)
      : hslToHex(baseHue, baseSat, isMonochrome ? 9 : bgLight);
    var surfaceHex = isLightPhoto
      ? '#ffffff'
      : hslToHex(baseHue, Math.max(isMonochrome ? 4 : 8, baseSat - 5), isMonochrome ? 14 : surfaceLight);
    var textHex = isLightPhoto
      ? '#161b26'
      : hslToHex(baseHue, isMonochrome ? 6 : 12, 93);

    if (getContrastRatio(accentHex, surfaceHex) < 4.0) {
      var ah = hexToHsl(accentHex);
      for (var step = 0; step < 8; step++) {
        var candidateL = isLightPhoto ? Math.max(24, ah.l - step * 4) : Math.min(82, ah.l + step * 4);
        var candidate = hslToHex(ah.h, ah.s, candidateL);
        if (getContrastRatio(candidate, surfaceHex) >= 4.0) {
          accentHex = candidate;
          break;
        }
      }
    }

    if (getContrastRatio(textHex, surfaceHex) < 7.0) {
      textHex = isLightPhoto ? '#0f172a' : '#f1f5f9';
    }

    var mutedHex = mixHexColors(textHex, bgHex, 0.42);
    if (getContrastRatio(mutedHex, surfaceHex) < 3.4) {
      mutedHex = mixHexColors(textHex, bgHex, 0.3);
    }

    return {
      isMonochrome: isMonochrome,
      isLightPhoto: isLightPhoto,
      theme: {
        bg: bgHex,
        surface: surfaceHex,
        text: textHex,
        accent: accentHex,
        header: mixHexColors(bgHex, '#000000', isLightPhoto ? 0.03 : 0.22),
        control: mixHexColors(surfaceHex, textHex, 0.11),
        border: mixHexColors(surfaceHex, textHex, 0.2),
        muted: mutedHex
      },
      gradient: gradientConfig
    };
  }

  function buildKeywordHighlightRegex(keywords) {
    if (!Array.isArray(keywords) || !keywords.length) {
      return null;
    }
    var cleaned = [];
    var seen = new Set();
    for (var i = 0; i < keywords.length; i++) {
      var kw = String(keywords[i] || '').trim();
      if (kw.length < 2) continue;
      var lower = kw.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      cleaned.push(kw);
    }
    if (!cleaned.length) {
      return null;
    }
    cleaned.sort(function (a, b) { return b.length - a.length; });
    var escaped = cleaned.map(function (w) {
      return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    });
    try {
      return new RegExp('(' + escaped.join('|') + ')', 'gi');
    } catch (_err) {
      return null;
    }
  }

  function getLocalTimezoneLabel(dateInput) {
    var d = dateInput instanceof Date ? dateInput : (dateInput ? new Date(dateInput) : new Date());
    if (!d || !Number.isFinite(d.getTime())) {
      d = new Date();
    }
    var offsetMinutes = -d.getTimezoneOffset();
    if (!Number.isFinite(offsetMinutes) || offsetMinutes === 0) {
      return 'UTC+0';
    }
    var sign = offsetMinutes > 0 ? '+' : '-';
    var abs = Math.abs(offsetMinutes);
    var hh = Math.floor(abs / 60);
    var mm = abs % 60;
    return 'UTC' + sign + hh + (mm ? (':' + (mm < 10 ? ('0' + mm) : mm)) : '');
  }

