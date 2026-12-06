    // Background image controls (URL, local file picker, clipboard paste)
    function applyImageBlobAsBackground(fileOrBlob, label) {
      if (!fileOrBlob) {
        return;
      }
      var isGif = fileOrBlob.type === 'image/gif';
      var reader = new FileReader();
      reader.onload = function () {
        var rawDataUrl = String(reader.result || '');
        if (!rawDataUrl) {
          setStatus('Не удалось прочитать картинку');
          return;
        }
        var finalize = function (finalUrl) {
          var clean = core.normalizeBackgroundUrl(finalUrl);
          if (!clean) {
            setStatus('Изображение слишком большое — выберите файл меньше 4 МБ');
            return;
          }
          var nextUi = Object.assign({}, settings.ui, {
            bgImageUrl: clean,
            bgImageEnabled: true
          });
          settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
          syncForumThemeRoot();
          syncUiControls();
          saveStorage();
          if (settings.ui.bgAutoPaletteEnabled) {
            extractPaletteFromImageUrl(clean, false);
          } else {
            setStatus(label || 'Фоновая картинка установлена');
          }
        };

        if (isGif || rawDataUrl.length <= 1200000) {
          finalize(rawDataUrl);
          return;
        }

        // Compress large local images smoothly onto a canvas to keep forum rendering fast
        var tempImg = new Image();
        tempImg.onload = function () {
          var maxDim = 1920;
          var w = tempImg.naturalWidth || 1280;
          var h = tempImg.naturalHeight || 720;
          var ratio = Math.min(1, maxDim / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * ratio));
          var ch = Math.max(1, Math.round(h * ratio));
          var canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          var ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(tempImg, 0, 0, cw, ch);
            finalize(canvas.toDataURL('image/webp', 0.85));
          } else {
            finalize(rawDataUrl);
          }
        };
        tempImg.onerror = function () {
          finalize(rawDataUrl);
        };
        tempImg.src = rawDataUrl;
      };
      reader.onerror = function () {
        setStatus('Не удалось загрузить файл изображения');
      };
      reader.readAsDataURL(fileOrBlob);
    }

    var bgUrlInput = panel.querySelector('[data-bg-url]');
    var bgPickBtn = panel.querySelector('[data-bg-pick]');
    var bgFileInput = panel.querySelector('[data-bg-file]');
    var bgClearBtn = panel.querySelector('[data-bg-clear]');
    var bgExtractBtn = panel.querySelector('[data-bg-extract]');

    if (bgUrlInput) {
      bgUrlInput.addEventListener('focus', function () {
        if (bgUrlInput.value === '[Локальная картинка установлена]') {
          bgUrlInput.value = '';
        }
      });
      bgUrlInput.addEventListener('blur', function () {
        if (!bgUrlInput.value.trim() && settings.ui.bgImageUrl && settings.ui.bgImageUrl.indexOf('data:image/') === 0) {
          bgUrlInput.value = '[Локальная картинка установлена]';
        }
      });
      bgUrlInput.addEventListener('input', function (e) {
        var raw = String(e.target.value || '').trim();
        if (raw === '[Локальная картинка установлена]') {
          return;
        }
        var candidate = raw;
        if (candidate && !/^(?:https?|data|javascript|file):/i.test(candidate) && /^[\w.-]+\.[a-z]{2,}\/.+$/i.test(candidate)) {
          candidate = 'https://' + candidate;
        }
        var clean = core.normalizeBackgroundUrl(candidate);
        var nextUi = Object.assign({}, settings.ui, {
          bgImageUrl: clean,
          bgImageEnabled: raw ? (clean ? true : settings.ui.bgImageEnabled) : false
        });
        settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
        syncForumThemeRoot();
        syncUiControls();
        saveStorage();
        if (!raw) {
          setStatus('Фоновая картинка очищена');
        } else if (clean) {
          if (settings.ui.bgAutoPaletteEnabled) {
            extractPaletteFromImageUrl(clean, false);
          } else {
            setStatus('Фоновая картинка обновлена');
          }
        } else {
          setStatus('Укажите ссылку https://... или выберите файл');
        }
      });
      function extractPastedImageFile(clip) {
        if (!clip) {
          return null;
        }
        if (clip.items) {
          for (var i = 0; i < clip.items.length; i++) {
            var item = clip.items[i];
            if (item && item.type && item.type.indexOf('image/') === 0) {
              var asFile = item.getAsFile();
              if (asFile) return asFile;
            }
          }
        }
        if (clip.files) {
          for (var j = 0; j < clip.files.length; j++) {
            var file = clip.files[j];
            if (file && file.type && file.type.indexOf('image/') === 0) {
              return file;
            }
          }
        }
        return null;
      }

      bgUrlInput.addEventListener('paste', function (e) {
        var pastedImg = extractPastedImageFile(e.clipboardData);
        if (pastedImg) {
          e.preventDefault();
          applyImageBlobAsBackground(pastedImg, 'Картинка вставлена из буфера');
        }
      });

      panel.addEventListener('paste', function (e) {
        if (e.defaultPrevented || activeTab !== 'look') {
          return;
        }
        var pastedImg = extractPastedImageFile(e.clipboardData);
        if (pastedImg) {
          e.preventDefault();
          applyImageBlobAsBackground(pastedImg, 'Картинка вставлена из буфера');
        }
      });
    }

    if (bgPickBtn && bgFileInput) {
      bgPickBtn.addEventListener('click', function () {
        bgFileInput.value = '';
        bgFileInput.click();
      });
      bgFileInput.addEventListener('change', function () {
        var file = bgFileInput.files && bgFileInput.files[0];
        if (file) {
          applyImageBlobAsBackground(file, 'Картинка загружена с компьютера');
        }
      });
    }

    if (bgClearBtn) {
      bgClearBtn.addEventListener('click', function () {
        var nextUi = Object.assign({}, settings.ui, { bgImageUrl: '', bgImageEnabled: false });
        settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
        syncForumThemeRoot();
        syncUiControls();
        saveStorage();
        setStatus('Фоновая картинка удалена');
      });
    }

    if (bgExtractBtn) {
      bgExtractBtn.addEventListener('click', function () {
        extractPaletteFromImageUrl(settings.ui.bgImageUrl, true);
      });
    }

    // Font family selector + live "Теперь текст выглядит так" preview popup + On-demand Font Catalog
    var BUILTIN_FONT_OPTIONS = Array.isArray(core.FONT_OPTIONS) && core.FONT_OPTIONS.length
      ? core.FONT_OPTIONS
      : [
          { id: 'system', label: 'Системный (по умолчанию)', category: 'UI' },
          { id: 'arial', label: 'Arial (классический)', category: 'Без засечек' },
          { id: 'trebuchet', label: 'Trebuchet MS (мягкий)', category: 'Без засечек' },
          { id: 'tahoma', label: 'Tahoma (чёткий UI)', category: 'Без засечек' },
          { id: 'verdana', label: 'Verdana (широкий)', category: 'Без засечек' },
          { id: 'inter', label: 'Inter / Sans (современный)', category: 'Без засечек' },
          { id: 'georgia', label: 'Georgia (книжный)', category: 'С засечками' },
          { id: 'times', label: 'Times New Roman (газетный)', category: 'С засечками' },
          { id: 'palatino', label: 'Palatino (литературный)', category: 'С засечками' },
          { id: 'jetbrains', label: 'JetBrains Mono / Consolas (моно)', category: 'Моноширинный' },
          { id: 'courier', label: 'Courier New (машинопись)', category: 'Моноширинный' },
          { id: 'comic', label: 'Comic Sans MS (свободный)', category: 'Рукописный' },
          { id: 'impact', label: 'Impact (жирный акцент)', category: 'Акцентный' }
        ];
    var fontSelect = panel.querySelector('[data-font-family]');
    var fontTriggerBtn = panel.querySelector('[data-font-picker-trigger]');
    var fontTriggerGlyph = panel.querySelector('[data-font-trigger-glyph]');
    var fontTriggerName = panel.querySelector('[data-font-trigger-name]');
