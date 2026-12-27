// @ts-nocheck
// Подбор палитры из фоновой картинки или GIF (`extractPaletteFromImageUrl`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// #35 Auto-palette extraction from background image (CORS-safe background proxy + GIF/OffscreenCanvas support)
var paletteExtractSeq = 0;
var previousAutoPalette = null;
var bgUndoPaletteBtn = panel.querySelector('[data-bg-undo-palette]');

function applyBackgroundPalette(palette) {
  settings = core.normalizeSettings(Object.assign({}, settings, {
    forumTheme: palette.forumTheme,
    enabled: palette.enabled,
    customTheme: palette.customTheme
  }));
  gradient = core.normalizeGradient(palette.gradient);
  if (bgUndoPaletteBtn) bgUndoPaletteBtn.hidden = !previousAutoPalette;
  syncForumThemeRoot();
  syncUiControls();
  syncGradientControls();
  renderColorControls();
  saveStorage(null, { replaceTheme: true });
}

if (bgUndoPaletteBtn) {
  bgUndoPaletteBtn.addEventListener('click', function () {
    if (!previousAutoPalette) return;
    var palette = previousAutoPalette;
    previousAutoPalette = null;
    paletteExtractSeq++;
    applyBackgroundPalette(palette);
    setStatus('Прежние цвета восстановлены');
  });
}

function applyDerivedPalettePixels(rgbaData, seq, sourceUrl, isManual) {
  if (seq !== paletteExtractSeq || settings.ui.bgImageUrl !== sourceUrl ||
    (!isManual && !settings.ui.bgAutoPaletteEnabled)) {
    return true;
  }
  var derived = typeof core.deriveThemePaletteFromPixels === 'function'
    ? core.deriveThemePaletteFromPixels(rgbaData, {
        bgDimPct: settings.ui.bgImageDim,
        bgEnabled: settings.ui.bgImageEnabled
      })
    : null;
  if (!derived || !derived.theme) {
    return false;
  }
  previousAutoPalette = isManual ? null : {
    forumTheme: settings.forumTheme,
    enabled: settings.enabled,
    customTheme: Object.assign({}, settings.customTheme),
    gradient: Object.assign({}, gradient)
  };
  applyBackgroundPalette({
    forumTheme: 'custom',
    enabled: true,
    customTheme: derived.theme,
    gradient: derived.gradient
  });
  setStatus(
    derived.isMonochrome
      ? 'Монохромная палитра подобрана из фона'
      : 'Палитра подобрана из фоновой картинки'
  );
  return true;
}

function samplePixelsViaBackground(url) {
  return new Promise(function (resolve) {
    var settled = false;
    var timer = window.setTimeout(function () {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 12000);
    var finish = function (val) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val || null);
    };
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
        chrome.runtime.sendMessage({ type: 'FP_SAMPLE_IMAGE_PIXELS', url: url }, function (resp) {
          if (chrome.runtime.lastError || !resp || !resp.ok) {
            finish(null);
            return;
          }
          finish(resp);
        });
        return;
      }
    } catch (_err) {
      // ignore outside extension
    }
    finish(null);
  });
}

function samplePixelsFromImageSource(src, useAnonymousCors) {
  return new Promise(function (resolve) {
    if (!src) {
      resolve({ pixels: null, corsError: false });
      return;
    }
    var settled = false;
    var probe = new Image();
    var timer = window.setTimeout(function () {
      if (!settled) {
        settled = true;
        resolve({ pixels: null, corsError: false });
      }
    }, 10000);
    var finish = function (res) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(res);
    };
    if (useAnonymousCors) {
      probe.crossOrigin = 'anonymous';
    }
    probe.onload = function () {
      try {
        var canvas = document.createElement('canvas');
        canvas.width = 48;
        canvas.height = 48;
        var ctx = canvas.getContext('2d');
        if (!ctx) {
          finish({ pixels: null, corsError: false });
          return;
        }
        ctx.fillStyle = '#0b0e17';
        ctx.fillRect(0, 0, 48, 48);
        ctx.drawImage(probe, 0, 0, 48, 48);
        var data = ctx.getImageData(0, 0, 48, 48).data;
        finish({ pixels: data, corsError: false });
      } catch (_err) {
        finish({ pixels: null, corsError: true });
      }
    };
    probe.onerror = function () {
      finish({ pixels: null, corsError: false });
    };
    probe.src = src;
  });
}

function extractPaletteFromImageUrl(imgUrl, isManual) {
  var clean = core.normalizeBackgroundUrl(imgUrl);
  if (!clean) {
    if (isManual) {
      setStatus('Сначала укажите или загрузите фоновую картинку');
    }
    return;
  }
  var seq = ++paletteExtractSeq;
  if (/^(?:data|blob):/i.test(clean)) {
    samplePixelsFromImageSource(clean, false).then(function (res) {
      if (seq !== paletteExtractSeq) return;
      if (!res || !res.pixels || !applyDerivedPalettePixels(res.pixels, seq, clean, isManual)) {
        if (isManual) setStatus('Не удалось прочитать картинку для подбора палитры');
      }
    });
    return;
  }

  if (isManual) {
    setStatus('Подбираем цвета из фоновой картинки…');
  }
  samplePixelsViaBackground(clean).then(function (bgRes) {
    if (seq !== paletteExtractSeq) return true;
    if (bgRes && bgRes.pixels && applyDerivedPalettePixels(bgRes.pixels, seq, clean, isManual)) {
      return true;
    }
    if (bgRes && bgRes.dataUrl) {
      return samplePixelsFromImageSource(bgRes.dataUrl, false).then(function (res) {
        if (seq !== paletteExtractSeq) return true;
        return Boolean(res && res.pixels && applyDerivedPalettePixels(res.pixels, seq, clean, isManual));
      });
    }
    return false;
  }).then(function (done) {
    if (done || seq !== paletteExtractSeq) return true;
    var isSameOrigin = false;
    try {
      isSameOrigin = new URL(clean, window.location.href).origin === window.location.origin;
    } catch (_err) {
      isSameOrigin = false;
    }
    if (typeof window.fetch !== 'function') return false;
    return window.fetch(clean, {
      mode: 'cors',
      credentials: isSameOrigin ? 'include' : 'omit',
      cache: 'default'
    }).then(function (resp) {
      if (!resp || !resp.ok) return false;
      return resp.blob().then(function (blob) {
        if (!blob || !blob.size) return false;
        var objUrl = URL.createObjectURL(blob);
        return samplePixelsFromImageSource(objUrl, false).then(function (res) {
          try { URL.revokeObjectURL(objUrl); } catch (_e) {}
          if (seq !== paletteExtractSeq) return true;
          return Boolean(res && res.pixels && applyDerivedPalettePixels(res.pixels, seq, clean, isManual));
        });
      });
    }).catch(function () {
      return false;
    });
  }).then(function (done) {
    if (done || seq !== paletteExtractSeq) return;
    samplePixelsFromImageSource(clean, true).then(function (res) {
      if (seq !== paletteExtractSeq) return;
      if (res && res.pixels && applyDerivedPalettePixels(res.pixels, seq, clean, isManual)) return;
      if (isManual) {
        requestExternalImageAccess(clean, 'palette');
        setStatus(
          res && res.corsError
            ? 'Внешняя картинка не позволяет считать цвета (CORS) — загрузите файл или настройте вручную'
            : 'Не удалось прочитать картинку для подбора палитры'
        );
      }
    });
  });
}
