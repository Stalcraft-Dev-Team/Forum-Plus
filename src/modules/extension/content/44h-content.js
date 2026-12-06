    function openComposerExtraInlineForm(formEl, _sideEl, mode) {
      var closeInline = function () {
        formEl.hidden = true;
        composerSideFormMode = '';
      };

      if (mode === 'heading') {
        [
          { pfx: '# ', lbl: 'H1 Крупный' },
          { pfx: '## ', lbl: 'H2 Средний' },
          { pfx: '### ', lbl: 'H3 Подзаголовок' }
        ].forEach(function (h) {
          var hb = document.createElement('button');
          hb.type = 'button';
          hb.className = 'fp-cs-fmt-btn';
          hb.textContent = h.lbl;
          hb.addEventListener('click', function () {
            var active = findActiveAnyComposer();
            if (active && active.textarea) {
              insertOrWrapComposerSelection(active.textarea, h.pfx, '', 'Заголовок', true);
              syncComposerHelpers();
            }
            closeInline();
          });
          formEl.appendChild(hb);
        });
      } else if (mode === 'quote') {
        var qAuthor = document.createElement('input');
        qAuthor.type = 'text';
        qAuthor.className = 'fp-cs-input';
        qAuthor.placeholder = 'Автор цитаты (необязательно)';

        var mdQ = document.createElement('button');
        mdQ.type = 'button';
        mdQ.className = 'fp-composer-toggle';
        mdQ.textContent = '> Цитата';
        mdQ.addEventListener('click', function () {
          var active = findActiveAnyComposer();
          var ta = active && active.textarea;
          if (!ta) return;
          var hasSel = typeof ta.selectionStart === 'number' && typeof ta.selectionEnd === 'number' && ta.selectionEnd > ta.selectionStart;
          if (hasSel && typeof core.formatComposerListLines === 'function') {
            applyComposerTransformToSelection(ta, function (slice) { return core.formatComposerListLines(slice, 'quote'); });
          } else {
            insertOrWrapComposerSelection(ta, '> ', '', 'Текст цитаты', true);
          }
          syncComposerHelpers();
          closeInline();
        });

        var bbQ = document.createElement('button');
        bbQ.type = 'button';
        bbQ.className = 'fp-composer-toggle';
        bbQ.textContent = '[quote] Блок';
        bbQ.addEventListener('click', function () {
          var active = findActiveAnyComposer();
          if (active && active.textarea) {
            var who = String(qAuthor.value || '').trim().replace(/[\[\]]/g, '');
            var openTag = who ? ('[quote="' + who + '"]\n') : '[quote]\n';
            insertOrWrapComposerSelection(active.textarea, openTag, '\n[/quote]', 'Текст цитаты', true);
            syncComposerHelpers();
          }
          closeInline();
        });
        formEl.append(qAuthor, mdQ, bbQ);
      } else if (mode === 'spoiler') {
        var spTitle = document.createElement('input');
        spTitle.type = 'text';
        spTitle.className = 'fp-cs-input';
        spTitle.placeholder = 'Подпись перед спойлером (необязательно)';
        spTitle.setAttribute('aria-label', spTitle.placeholder);

        var insertSpoiler = document.createElement('button');
        insertSpoiler.type = 'button';
        insertSpoiler.className = 'fp-composer-toggle';
        insertSpoiler.textContent = 'Скрыть текст';
        insertSpoiler.addEventListener('click', function () {
          var active = findActiveAnyComposer();
          if (!active) return;
          var ta = active.textarea;
          var caption = spTitle.value.trim();
          var label = caption ? caption + '\n\n' : '';
          var selected = ta.value.slice(ta.selectionStart, ta.selectionEnd);
          var lead = ta.selectionStart > 0 ? '\n\n' : '';
          if (selected.includes('\n')) {
            applyComposerTransformToSelection(ta, function (slice) {
              var block = slice.split('\n').map(function (line) {
                return line ? '>! ' + line : '>!';
              }).join('\n');
              return lead + label + block + '\n\n';
            });
          } else {
            var prefix = (caption ? lead + label : '') + '>!';
            insertOrWrapComposerSelection(ta, prefix, '!<', 'скрытый текст');
          }
          syncComposerHelpers();
          closeInline();
        });

        formEl.append(spTitle, insertSpoiler);
      } else if (mode === 'code') {
        var langSel = document.createElement('select');
        langSel.className = 'fp-cs-input';
        langSel.innerHTML = [
          '<option value="">Обычный блок</option>',
          '<option value="js">JavaScript</option>',
          '<option value="ts">TypeScript</option>',
          '<option value="json">JSON</option>',
          '<option value="css">CSS</option>',
          '<option value="lua">Lua</option>',
          '<option value="bash">Bash</option>'
        ].join('');

        var inCodeBtn = document.createElement('button');
        inCodeBtn.type = 'button';
        inCodeBtn.className = 'fp-composer-toggle';
        inCodeBtn.textContent = '`В строке`';
        inCodeBtn.addEventListener('click', function () {
          var active = findActiveAnyComposer();
          if (active && active.textarea) {
            insertOrWrapComposerSelection(active.textarea, '`', '`', 'код');
            syncComposerHelpers();
          }
          closeInline();
        });

        var blkCodeBtn = document.createElement('button');
        blkCodeBtn.type = 'button';
        blkCodeBtn.className = 'fp-composer-toggle';
        blkCodeBtn.textContent = '``` Блок кода';
        blkCodeBtn.addEventListener('click', function () {
          var active = findActiveAnyComposer();
          if (active && active.textarea) {
            var lang = String(langSel.value || '');
            insertOrWrapComposerSelection(active.textarea, '```' + lang + '\n', '\n```', '// код', true);
            syncComposerHelpers();
          }
          closeInline();
        });
        formEl.append(langSel, inCodeBtn, blkCodeBtn);
      } else if (mode === 'link') {
        var lText = document.createElement('input');
        lText.type = 'text';
        lText.className = 'fp-cs-input';
        lText.placeholder = 'Текст ссылки';
        var lUrl = document.createElement('input');
        lUrl.type = 'url';
        lUrl.className = 'fp-cs-input';
        lUrl.placeholder = 'https://...';

        var insLinkBtn = document.createElement('button');
        insLinkBtn.type = 'button';
        insLinkBtn.className = 'fp-composer-toggle';
        insLinkBtn.textContent = 'Вставить';
        insLinkBtn.addEventListener('click', function () {
          var active = findActiveAnyComposer();
          var ta = active && active.textarea;
          var url = String(lUrl.value || '').trim() || 'https://';
          var txt = String(lText.value || '').trim();
          if (ta) {
            if (txt) {
              insertOrWrapComposerSelection(ta, '[' + txt + '](' + url + ')', '', '', false);
            } else {
              insertOrWrapComposerSelection(ta, '[', '](' + url + ')', 'текст ссылки', false);
            }
            syncComposerHelpers();
          }
          closeInline();
        });
        formEl.append(lText, lUrl, insLinkBtn);
      } else if (mode === 'image') {
        var imgUrl = document.createElement('input');
        imgUrl.type = 'url';
        imgUrl.className = 'fp-cs-input';
        imgUrl.placeholder = 'URL картинки (https://...)';
        var imgAlt = document.createElement('input');
        imgAlt.type = 'text';
        imgAlt.className = 'fp-cs-input';
        imgAlt.placeholder = 'Описание (alt, необязательно)';

        var mdImgBtn = document.createElement('button');
        mdImgBtn.type = 'button';
        mdImgBtn.className = 'fp-composer-toggle';
        mdImgBtn.textContent = 'Markdown';
        mdImgBtn.addEventListener('click', function () {
          var active = findActiveAnyComposer();
          if (active && active.textarea) {
            var u = String(imgUrl.value || '').trim() || 'https://';
            var a = String(imgAlt.value || '').trim() || 'Изображение';
            insertOrWrapComposerSelection(active.textarea, '![' + a + '](' + u + ')', '', '', false);
            syncComposerHelpers();
          }
          closeInline();
        });

        var bbImgBtn = document.createElement('button');
        bbImgBtn.type = 'button';
        bbImgBtn.className = 'fp-composer-toggle';
        bbImgBtn.textContent = '[img]';
        bbImgBtn.addEventListener('click', function () {
          var active = findActiveAnyComposer();
          if (active && active.textarea) {
            var u = String(imgUrl.value || '').trim();
            if (u) {
              insertOrWrapComposerSelection(active.textarea, '[img]' + u + '[/img]', '', '', false);
            } else {
              insertOrWrapComposerSelection(active.textarea, '[img]', '[/img]', 'https://...', false);
            }
            syncComposerHelpers();
          }
          closeInline();
        });
        formEl.append(imgUrl, imgAlt, mdImgBtn, bbImgBtn);
      }
    }
