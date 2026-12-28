// @ts-nocheck
// Подбор палитры из фоновой картинки или GIF (`extractPaletteFromImageUrl`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// #35 Auto-palette extraction from background image (CORS-safe background proxy + GIF/OffscreenCanvas support)
var paletteExtractSeq = 0;
var previousAutoPalette = null;
var pendingPaletteWrite = null;
var bgUndoPaletteBtn = panel.querySelector('[data-bg-undo-palette]');

function applyBackgroundPalette(palette, checkAppearance, undoStep) {
  settings = core.normalizeSettings(Object.assign({}, settings, {
    forumTheme: palette.forumTheme,
    enabled: palette.enabled,
    customTheme: palette.customTheme
  }));
  gradient = core.normalizeGradient(palette.gradient);
  if (undoStep) undoStep.applied = backgroundPaletteSignature(settings, gradient);
  if (bgUndoPaletteBtn) bgUndoPaletteBtn.disabled = true;
  syncForumThemeRoot();
  syncUiControls();
  syncGradientControls();
  renderColorControls();
  var saving = saveStorage(null, { replaceTheme: true, checkAppearance: checkAppearance });
  pendingPaletteWrite = saving;
  return saving.then(async function (saved) {
    // Пока есть следующая правка, панель может показывать результат неудачной
    // отмены. Только последняя запись применит или откатит весь снимок.
    var awaitedPanelWrite = saving;
    while (pendingPaletteWrite === saving && pendingLocalSettingsWrite && pendingLocalSettingsWrite !== awaitedPanelWrite) {
      awaitedPanelWrite = pendingLocalSettingsWrite;
      await awaitedPanelWrite;
    }
    // Поздний ответ после потери порта не должен менять историю нового подбора.
    if (pendingPaletteWrite !== saving) return saved;
    pendingPaletteWrite = null;
    if (saved) previousAutoPalette = undoStep || null;
    // При отказе записи можно повторить отмену, пока цвета остались прежними.
    if (previousAutoPalette && previousAutoPalette.applied !== backgroundPaletteSignature(settings, gradient)) {
      previousAutoPalette = null;
    }
    if (bgUndoPaletteBtn) {
      bgUndoPaletteBtn.hidden = !previousAutoPalette;
      bgUndoPaletteBtn.disabled = false;
    }
    return saved;
  });
}

if (bgUndoPaletteBtn) {
  bgUndoPaletteBtn.addEventListener('click', async function () {
    if (pendingPaletteWrite || !previousAutoPalette) return;
    var palette = previousAutoPalette;
    function matchesAppliedPalette(current, currentGradient) {
      return backgroundPaletteSignature(current, currentGradient) === palette.applied;
    }
    var changed = 'Цвета уже изменены. Отмена недоступна.';
    if (!matchesAppliedPalette(settings, gradient)) {
      previousAutoPalette = null;
      bgUndoPaletteBtn.hidden = true;
      setStatus(changed);
      return;
    }
    var seq = ++paletteExtractSeq;
    // Повторяем проверку под блокировкой до записи, даже если onChanged ещё не пришло.
    var saved = await applyBackgroundPalette(palette, matchesAppliedPalette);
    if (seq !== paletteExtractSeq) return;
    if (saved) setStatus('Прежние цвета восстановлены');
    else setStatus(previousAutoPalette ? 'Не удалось восстановить цвета. Повторите попытку.' : changed);
  });
}

function applyDerivedPalettePixels(rgbaData, seq, isManual, checkAppearance) {
  var derived = typeof core.deriveThemePaletteFromPixels === 'function'
    ? core.deriveThemePaletteFromPixels(rgbaData, {
        bgDimPct: settings.ui.bgImageDim,
        bgEnabled: settings.ui.bgImageEnabled
      })
    : null;
  if (!derived || !derived.theme) {
    return false;
  }
  var undoStep = isManual ? null : {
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
  }, checkAppearance, undoStep).then(function (saved) {
    if (seq !== paletteExtractSeq) return;
    if (!saved) {
      if (isManual) setStatus('Палитру не удалось применить. Проверьте фон и попробуйте ещё раз.');
      return;
    }
    setStatus(derived.isMonochrome
      ? 'Монохромная палитра подобрана из фона'
      : 'Палитра подобрана из фоновой картинки');
  });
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

function backgroundPaletteSignature(source, sourceGradient) {
  return safeJsonSignature([source.forumTheme, source.customTheme, core.normalizeGradient(sourceGradient)]);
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
  // Долгая загрузка не должна отменять более свежий ручной выбор.
  // Остальные настройки, например радиус карточек, подбору не мешают.
  var originalPalette = backgroundPaletteSignature(settings, gradient);
  function checkAppearance(current, currentGradient) {
    return seq === paletteExtractSeq && current.ui.bgImageUrl === clean &&
      (isManual || current.ui.bgAutoPaletteEnabled) &&
      backgroundPaletteSignature(current, currentGradient) === originalPalette;
  }
  function stale() {
    return !checkAppearance(settings, gradient);
  }
  function useSample(result) {
    return result?.pixels && applyDerivedPalettePixels(result.pixels, seq, isManual, checkAppearance);
  }
  if (/^(?:data|blob):/i.test(clean)) {
    samplePixelsFromImageSource(clean, false).then(function (res) {
      if (stale()) return;
      if (!useSample(res)) {
        if (isManual) setStatus('Не удалось прочитать картинку для подбора палитры');
      }
    });
    return;
  }

  if (isManual) {
    setStatus('Подбираем цвета из фоновой картинки…');
  }
  samplePixelsViaBackground(clean).then(function (bgRes) {
    if (stale() || useSample(bgRes)) return true;
    if (bgRes && bgRes.dataUrl) {
      return samplePixelsFromImageSource(bgRes.dataUrl, false).then(function (res) {
        return stale() || useSample(res);
      });
    }
    return false;
  }).then(function (done) {
    if (done || stale()) return true;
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
      if (stale()) return true;
      if (!resp || !resp.ok) return false;
      return resp.blob().then(function (blob) {
        if (stale()) return true;
        if (!blob || !blob.size) return false;
        var objUrl = URL.createObjectURL(blob);
        return samplePixelsFromImageSource(objUrl, false).then(function (res) {
          try { URL.revokeObjectURL(objUrl); } catch (_e) {}
          return stale() || useSample(res);
        });
      });
    }).catch(function () {
      return false;
    });
  }).then(function (done) {
    if (done || stale()) return;
    samplePixelsFromImageSource(clean, true).then(function (res) {
      if (stale() || useSample(res)) return;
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
