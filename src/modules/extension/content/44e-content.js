    var composerGradFormatMode = 'hex';

    function formatGradientStopDisplay(hex) {
      if (composerGradFormatMode === 'rgb' && typeof core.formatHexAsRgbString === 'function') {
        return core.formatHexAsRgbString(hex);
      }
      return typeof core.normalizeHexColor === 'function' ? core.normalizeHexColor(hex, '#38bdf8') : hex;
    }

    function pickNextGradientStopColor(existingStops) {
      var palette = ['#38bdf8', '#a855f7', '#f472b6', '#fbbf24', '#34d399', '#fb7185', '#60a5fa', '#e2e8f0'];
      for (var i = 0; i < palette.length; i++) {
        if (existingStops.indexOf(palette[i]) === -1) {
          return palette[i];
        }
      }
      if (existingStops.length >= 2 && typeof core.mixHexColors === 'function') {
        return core.mixHexColors(existingStops[0], existingStops[existingStops.length - 1], 0.5);
      }
      return '#a855f7';
    }

    function renderComposerGradientForm(formEl, sideEl) {
      if (!formEl) return;
      var gradColors = getComposerAutoGradState().colors.slice();
      formEl.innerHTML = '';

      var wrap = document.createElement('div');
      wrap.className = 'fp-cs-grad-box';

      var head = document.createElement('div');
      head.className = 'fp-cs-grad-head';

      var title = document.createElement('span');
      title.className = 'fp-cs-section-lbl';
      title.textContent = 'Настройки градиента';

      var headRight = document.createElement('div');
      headRight.className = 'fp-cs-grad-head-actions';

      var fmtBtn = document.createElement('button');
      fmtBtn.type = 'button';
      fmtBtn.className = 'fp-composer-toggle';
      fmtBtn.title = 'Переключить отображение HEX / RGB (ввод поддерживается в обоих форматах)';
      fmtBtn.textContent = composerGradFormatMode.toUpperCase();

      var addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'fp-composer-toggle';
      addBtn.title = 'Добавить дополнительный цвет (до 8 цветов)';
      addBtn.textContent = '+ Цвет';

      var closeFormBtn = document.createElement('button');
      closeFormBtn.type = 'button';
      closeFormBtn.className = 'fp-composer-toggle';
      closeFormBtn.title = 'Свернуть настройки градиента';
      closeFormBtn.textContent = '✕';
      closeFormBtn.addEventListener('click', function () {
        formEl.hidden = true;
        composerSideFormMode = '';
      });

      headRight.append(fmtBtn, addBtn, closeFormBtn);
      head.append(title, headRight);

      var previewBar = document.createElement('div');
      previewBar.className = 'fp-cs-grad-bar';

      var stopsWrap = document.createElement('div');
      stopsWrap.className = 'fp-cs-grad-stops';

      var hintEl = document.createElement('div');
      hintEl.className = 'fp-cs-grad-hint';

      var updateLiveGradient = function (shouldSyncPreview) {
        gradColors = normalizeAutoGradColorsList(gradColors);
        saveComposerAutoGradState({ colors: gradColors });
        previewBar.style.background = 'linear-gradient(90deg, ' + gradColors.join(', ') + ')';
        addBtn.disabled = gradColors.length >= 8;
        syncComposerAutoGradToolbarBtn(sideEl);
        if (shouldSyncPreview && getComposerAutoGradState().enabled) {
          syncComposerHelpers();
        }
      };

      var rebuildStopsUi = function () {
        stopsWrap.innerHTML = '';
        gradColors.forEach(function (hexVal, idx) {
          var stopItem = document.createElement('div');
          stopItem.className = 'fp-cs-grad-stop';

          var picker = document.createElement('input');
          picker.type = 'color';
          picker.className = 'fp-cs-color-picker';
          picker.value = hexVal;
          picker.title = 'Цвет #' + (idx + 1);

          var codeIn = document.createElement('input');
          codeIn.type = 'text';
          codeIn.className = 'fp-cs-input fp-cs-grad-code';
          codeIn.value = formatGradientStopDisplay(hexVal);
          codeIn.placeholder = '#38bdf8 / rgb(56,189,248)';
          codeIn.title = 'Поддерживается #HEX или rgb(R, G, B)';

          picker.addEventListener('input', function () {
            gradColors[idx] = picker.value;
            codeIn.value = formatGradientStopDisplay(picker.value);
            codeIn.classList.remove('is-invalid');
            updateLiveGradient(true);
          });

          codeIn.addEventListener('input', function () {
            var parsed = typeof core.parseColorInputToHex === 'function'
              ? core.parseColorInputToHex(codeIn.value, '')
              : core.normalizeHexColor(codeIn.value, '');
            if (parsed) {
              gradColors[idx] = parsed;
              picker.value = parsed;
              codeIn.classList.remove('is-invalid');
              updateLiveGradient(true);
            } else {
              codeIn.classList.add('is-invalid');
            }
          });

          codeIn.addEventListener('blur', function () {
            codeIn.classList.remove('is-invalid');
            codeIn.value = formatGradientStopDisplay(gradColors[idx]);
          });

          stopItem.append(picker, codeIn);

          if (gradColors.length > 2) {
            var rmBtn = document.createElement('button');
            rmBtn.type = 'button';
            rmBtn.className = 'fp-cs-grad-rm';
            rmBtn.title = 'Удалить цвет';
            rmBtn.textContent = '×';
            rmBtn.addEventListener('click', function () {
              if (gradColors.length <= 2) return;
              gradColors.splice(idx, 1);
              updateLiveGradient(true);
              rebuildStopsUi();
            });
            stopItem.appendChild(rmBtn);
          }

          stopsWrap.appendChild(stopItem);
        });
        updateLiveGradient(false);
      };

      fmtBtn.addEventListener('click', function () {
        composerGradFormatMode = composerGradFormatMode === 'hex' ? 'rgb' : 'hex';
        fmtBtn.textContent = composerGradFormatMode.toUpperCase();
        rebuildStopsUi();
      });

      addBtn.addEventListener('click', function () {
        if (gradColors.length >= 8) return;
        gradColors.push(pickNextGradientStopColor(gradColors));
        updateLiveGradient(true);
        rebuildStopsUi();
      });

      var actionRow = document.createElement('div');
      actionRow.className = 'fp-cs-find-row';

      var gText = document.createElement('input');
      gText.type = 'text';
      gText.className = 'fp-cs-input';
      gText.placeholder = 'Текст (или выделите / весь ответ)';

      var applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = 'fp-composer-toggle';
      applyBtn.textContent = 'Применить';
      applyBtn.title = 'Окрасить выделенный текст, поле ввода или весь ответ без закрытия настроек';

      applyBtn.addEventListener('click', function () {
        var active = findActiveAnyComposer();
        var ta = active && active.textarea;
        if (!ta || typeof core.buildComposerGradientBbcode !== 'function') return;
        updateLiveGradient(false);

        var start = typeof ta.selectionStart === 'number' ? ta.selectionStart : 0;
        var end = typeof ta.selectionEnd === 'number' ? ta.selectionEnd : 0;
        var hasSel = end > start;
        var sel = hasSel ? String(ta.value || '').slice(start, end) : '';
        var typed = (gText.value || '').trim();

        if (sel) {
          applyComposerTransformToSelection(ta, function (slice) {
            return core.buildComposerGradientBbcode(slice, gradColors);
          });
          hintEl.textContent = '';
        } else if (typed) {
          var resTyped = core.buildComposerGradientBbcode(typed, gradColors);
          insertOrWrapComposerSelection(ta, resTyped, '', '', false);
          gText.value = '';
          hintEl.textContent = '';
        } else if (String(ta.value || '').trim()) {
          applyComposerTransformToSelection(ta, function (slice) {
            return core.buildComposerGradientBbcode(slice, gradColors);
          });
          hintEl.textContent = '';
        } else {
          hintEl.textContent = 'Введите текст в поле выше или напишите сообщение в редакторе.';
          gText.focus();
          return;
        }
        syncComposerHelpers();
      });

      var autoGradBtn = createComposerAutoGradToggleBtn(function () {
        return gradColors.slice();
      }, sideEl);

      actionRow.append(gText, applyBtn, autoGradBtn);
      wrap.append(head, previewBar, stopsWrap, actionRow, hintEl);
      formEl.appendChild(wrap);
      rebuildStopsUi();
    }
