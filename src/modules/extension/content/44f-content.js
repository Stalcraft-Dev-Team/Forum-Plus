    function renderComposerTableAndReplaceTab(sideEl) {
      var wrap = sideEl.querySelector('[data-cs-tools-list]');
      if (!wrap || wrap.dataset.bound === '1') return;
      wrap.dataset.bound = '1';
      wrap.innerHTML = [
        '<div class="fp-cs-tools-box">',
        '  <div class="fp-cs-snippet-card">',
        '    <div class="fp-cs-snippet-meta">',
        '      <div class="fp-cs-snippet-title">' + DEFAULT_COMPOSER_TABLE_TEMPLATE.title + '</div>',
        '      <div class="fp-cs-snippet-sub">' + DEFAULT_COMPOSER_TABLE_TEMPLATE.desc + '</div>',
        '    </div>',
        '    <button type="button" class="fp-composer-toggle" data-cs-ins-default-tbl>Вставить</button>',
        '  </div>',
        '  <div class="fp-cs-section-lbl">Своя таблица (строки × столбцы)</div>',
        '  <div class="fp-cs-find-row">',
        '    <input type="number" class="fp-cs-input" data-cs-tbl-r min="2" max="10" value="4" title="Строк">',
        '    <input type="number" class="fp-cs-input" data-cs-tbl-c min="2" max="8" value="3" title="Столбцов">',
        '    <select class="fp-cs-input" data-cs-tbl-align title="Выравнивание ячеек">',
        '      <option value="left">Слева</option>',
        '      <option value="center">Центр</option>',
        '      <option value="right">Справа</option>',
        '    </select>',
        '    <button type="button" class="fp-composer-toggle" data-cs-tbl-build>Создать</button>',
        '  </div>',
        '</div>',
        '<div class="fp-cs-tools-box">',
        '  <div class="fp-cs-section-lbl">Поиск и замена в тексте</div>',
        '  <div class="fp-cs-find-row">',
        '    <input type="text" class="fp-cs-input" data-cs-find-q maxlength="500" placeholder="Найти...">',
        '    <input type="text" class="fp-cs-input" data-cs-find-rep maxlength="2000" placeholder="Заменить на...">',
        '  </div>',
        '  <div class="fp-cs-find-row" style="justify-content:space-between;align-items:center">',
        '    <label class="fp-cs-chk"><input type="checkbox" data-cs-find-case> Учитывать регистр</label>',
        '    <div style="display:flex;align-items:center;gap:6px">',
        '      <span class="fp-cs-snippet-sub" data-cs-find-status></span>',
        '      <button type="button" class="fp-composer-toggle" data-cs-find-go>Заменить всё</button>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('');

      var insTbl = wrap.querySelector('[data-cs-ins-default-tbl]');
      if (insTbl) {
        insTbl.addEventListener('click', function () {
          var active = findActiveAnyComposer();
          if (active && active.textarea) {
            insertOrWrapComposerSelection(active.textarea, DEFAULT_COMPOSER_TABLE_TEMPLATE.body, '', '', true);
            syncComposerHelpers();
          }
        });
      }
      var buildBtn = wrap.querySelector('[data-cs-tbl-build]');
      if (buildBtn) {
        buildBtn.addEventListener('click', function () {
          var rIn = wrap.querySelector('[data-cs-tbl-r]');
          var cIn = wrap.querySelector('[data-cs-tbl-c]');
          var aIn = wrap.querySelector('[data-cs-tbl-align]');
          var tbl = buildComposerMarkdownTable(rIn && rIn.value, cIn && cIn.value, aIn && aIn.value);
          var active = findActiveAnyComposer();
          if (active && active.textarea) {
            insertOrWrapComposerSelection(active.textarea, tbl, '', '', true);
            syncComposerHelpers();
          }
        });
      }
      var findBtn = wrap.querySelector('[data-cs-find-go]');
      if (findBtn) {
        findBtn.addEventListener('click', function () {
          var qEl = wrap.querySelector('[data-cs-find-q]');
          var rEl = wrap.querySelector('[data-cs-find-rep]');
          var cEl = wrap.querySelector('[data-cs-find-case]');
          var stEl = wrap.querySelector('[data-cs-find-status]');
          var needle = qEl ? String(qEl.value || '') : '';
          var repl = rEl ? String(rEl.value || '') : '';
          var active = findActiveAnyComposer();
          if (!needle || !active || !active.textarea) return;
          if (needle.length > 500 || repl.length > 2000) {
            if (stEl) stEl.textContent = 'Слишком длинный запрос';
            return;
          }
          var src = String(active.textarea.value || '');
          var flags = (cEl && cEl.checked) ? 'g' : 'gi';
          var esc = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          var rx = new RegExp(esc, flags);
          var count = 0;
          var parts = [];
          var lastIdx = 0;
          var outLen = 0;
          var aborted = false;
          var match;
          while ((match = rx.exec(src)) !== null) {
            count += 1;
            outLen += (match.index - lastIdx) + repl.length;
            if (count > 5000 || outLen > 250000) {
              aborted = true;
              break;
            }
            parts.push(src.slice(lastIdx, match.index), repl);
            lastIdx = match.index + match[0].length;
            if (match[0].length === 0) break;
          }
          if (aborted) {
            if (stEl) stEl.textContent = 'Слишком много замен (>5000)';
            return;
          }
          if (count > 0) {
            parts.push(src.slice(lastIdx));
            setNativeFieldValue(active.textarea, parts.join(''));
            syncComposerHelpers();
          }
          if (stEl) stEl.textContent = count > 0 ? ('Заменено: ' + count) : 'Не найдено';
        });
      }
    }

