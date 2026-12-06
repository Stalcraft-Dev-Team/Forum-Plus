    var peResetBtn = profileEditorModal.querySelector('[data-pe-reset]');
    if (peResetBtn) {
      peResetBtn.addEventListener('click', function () {
        profileDraft = core.normalizeProfileCustomization(null);
        syncProfileEditorFieldsFromDraft();
        setProfileEditorStatus('Настройки профиля сброшены.', false);
      });
    }

    var peCloseBtn = profileEditorModal.querySelector('[data-pe-close]');
    if (peCloseBtn) {
      peCloseBtn.addEventListener('click', closeProfileEditorModal);
    }
    var peBackdropPointerDown = false;
    profileEditorModal.addEventListener('pointerdown', function (e) {
      peBackdropPointerDown = (e.target === profileEditorModal);
    });
    profileEditorModal.addEventListener('click', function (e) {
      var startedOnBackdrop = peBackdropPointerDown;
      peBackdropPointerDown = false;
      if (startedOnBackdrop && e.target === profileEditorModal) {
        closeProfileEditorModal();
      }
    });

    document.addEventListener('keydown', function (e) {
      var mlbOpenEl = document.getElementById('forumplus-media-lightbox');
      if ((mlbOpenEl && !mlbOpenEl.hidden) || galleryModal.hidden || galleryActiveIdx < 0 || !galleryItemsList.length) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        galleryActiveIdx = (galleryActiveIdx - 1 + galleryItemsList.length) % galleryItemsList.length;
        renderThreadGalleryModal();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        galleryActiveIdx = (galleryActiveIdx + 1) % galleryItemsList.length;
        renderThreadGalleryModal();
      }
    });

    // Side Composer Studio Helpers (works for both Replies & New Topics)
    var DEFAULT_COMPOSER_TABLE_TEMPLATE = {
      id: 'table',
      title: 'Таблица сравнения 3×3',
      desc: 'Готовая Markdown-сетка',
      body: '| Предмет | Характеристика | Примечание |\n| --- | --- | --- |\n| Вариант А | — | |\n| Вариант Б | — | |'
    };

    function findActiveAnyComposer() {
      var composers = document.querySelectorAll('.Composer, .ComposerBody');
      for (var i = 0; i < composers.length; i++) {
        var comp = composers[i];
        if (!comp || comp.closest('#exbo-qr-theme-panel, #forumplus-bookmarks-feed-modal, #forumplus-font-catalog-modal, #forumplus-note-popover, #forumplus-composer-side')) {
          continue;
        }
        var rootComp = comp.closest('.Composer') || comp;
        if (rootComp.classList.contains('minimized')) continue;
        var ta = rootComp.querySelector('textarea.TextEditor-editor, textarea.Composer-flexible, .TextEditor textarea, textarea');
        if (!ta) continue;
        var rect = rootComp.getBoundingClientRect();
        if (!rect || rect.height < 40 || rect.width < 80) continue;

        var titleInput = rootComp.querySelector('.ComposerBody-header input[type="text"], .ComposerBody-header input:not([type]), input[data-fp-topic-title]');
        var isNewTopic = Boolean(rootComp.classList.contains('DiscussionComposer') || rootComp.querySelector('.DiscussionComposer') || titleInput);
        return { composer: rootComp, textarea: ta, titleInput: titleInput, isNewTopic: isNewTopic };
      }
      return null;
    }

    function setNativeFieldValue(el, nextValue) {
      if (!el) return;
      var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement && window.HTMLTextAreaElement.prototype : window.HTMLInputElement && window.HTMLInputElement.prototype;
      var desc = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
      if (desc && typeof desc.set === 'function') {
        desc.set.call(el, nextValue);
      } else {
        el.value = nextValue;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function insertOrWrapComposerSelection(fieldEl, prefix, suffix, placeholder, isLineStart) {
      if (!fieldEl) return;
      var val = String(fieldEl.value || '');
      var start = typeof fieldEl.selectionStart === 'number' ? fieldEl.selectionStart : val.length;
      var end = typeof fieldEl.selectionEnd === 'number' ? fieldEl.selectionEnd : val.length;
      var selected = val.slice(start, end);
      var inner = selected || placeholder || '';
      var lead = '';
      if (isLineStart && start > 0 && val.charAt(start - 1) !== '\n') {
        lead = '\n';
      }
      var inserted = lead + (prefix || '') + inner + (suffix || '');
      var nextFull = val.slice(0, start) + inserted + val.slice(end);
      setNativeFieldValue(fieldEl, nextFull);
      try {
        fieldEl.focus();
        var selStart = start + lead.length + (prefix || '').length;
        var selEnd = selStart + inner.length;
        fieldEl.setSelectionRange(selStart, selEnd);
      } catch (_errSel) {
        // ignore selection errors
      }
    }

    function applyComposerTransformToSelection(fieldEl, transformFn) {
      if (!fieldEl || typeof transformFn !== 'function') return false;
      var val = String(fieldEl.value || '');
      if (!val) return false;
      var start = typeof fieldEl.selectionStart === 'number' ? fieldEl.selectionStart : 0;
      var end = typeof fieldEl.selectionEnd === 'number' ? fieldEl.selectionEnd : 0;
      var hasSel = end > start;
      var slice = hasSel ? val.slice(start, end) : val;
      var converted = String(transformFn(slice));
      if (converted === slice) return false;
      var nextFull = hasSel ? (val.slice(0, start) + converted + val.slice(end)) : converted;
      setNativeFieldValue(fieldEl, nextFull);
      try {
        fieldEl.focus();
        if (hasSel) fieldEl.setSelectionRange(start, start + converted.length);
        else fieldEl.setSelectionRange(nextFull.length, nextFull.length);
      } catch (_errSel) {
        // ignore
      }
      return true;
    }

    function buildComposerMarkdownTable(rows, cols, alignMode) {
      var rCount = core.clampNumber(rows, 2, 10, 3);
      var cCount = core.clampNumber(cols, 2, 8, 3);
      var sepToken = alignMode === 'center' ? ':---:' : (alignMode === 'right' ? '---:' : '---');
      var headCells = [];
      var sepCells = [];
      for (var c = 1; c <= cCount; c++) {
        headCells.push('Колонка ' + c);
        sepCells.push(sepToken);
      }
      var lines = ['| ' + headCells.join(' | ') + ' |', '| ' + sepCells.join(' | ') + ' |'];
      for (var r = 1; r < rCount; r++) {
        var rowCells = [];
        for (var c2 = 1; c2 <= cCount; c2++) {
          rowCells.push('Данные ' + r + '.' + c2);
        }
        lines.push('| ' + rowCells.join(' | ') + ' |');
      }
      return lines.join('\n');
    }

    function fixComposerFieldLayout(fieldEl, feedbackBtn) {
      if (!fieldEl || typeof core.convertKeyboardLayout !== 'function') return false;
      var val = String(fieldEl.value || '');
      if (!val) return false;
      var start = typeof fieldEl.selectionStart === 'number' ? fieldEl.selectionStart : 0;
      var end = typeof fieldEl.selectionEnd === 'number' ? fieldEl.selectionEnd : 0;
      var hasSelection = end > start;
      var targetSlice = hasSelection ? val.slice(start, end) : val;
      var converted = core.convertKeyboardLayout(targetSlice, 'auto');
      if (converted === targetSlice) return false;

      var nextFull = hasSelection
        ? (val.slice(0, start) + converted + val.slice(end))
        : converted;
      setNativeFieldValue(fieldEl, nextFull);

      if (typeof fieldEl.setSelectionRange === 'function') {
        try {
          if (hasSelection) {
            fieldEl.setSelectionRange(start, start + converted.length);
          } else {
            fieldEl.setSelectionRange(nextFull.length, nextFull.length);
          }
        } catch (_err) {
          // ignore non-selectable inputs
        }
      }
      markFeatureSeen('f-composer-layout');
      if (feedbackBtn) {
        var lbl = feedbackBtn.querySelector('[data-layout-lbl]');
        if (lbl) {
          lbl.textContent = '✓ En⇄Ru';
          window.setTimeout(function () {
            if (lbl.isConnected) lbl.textContent = 'En⇄Ru · Alt+R';
          }, 1200);
        }
      }
      return true;
    }
