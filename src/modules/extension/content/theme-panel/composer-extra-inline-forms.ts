// @ts-nocheck
// Инлайн-формы студии: заголовки, цитаты, спойлеры, код, ссылки, изображения (`openComposerExtraInlineForm`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var COMPOSER_SIGNATURE_STORAGE_KEY = 'forumPlusComposerSignature';

function renderComposerSignatureForm(formEl) {
  var signatureField = document.createElement('textarea');
  signatureField.className = 'fp-cs-input';
  signatureField.rows = 3;
  signatureField.maxLength = 500;
  signatureField.placeholder = 'Текст подписи';
  signatureField.setAttribute('aria-label', 'Текст подписи к сообщению');

  var actions = document.createElement('div');
  actions.className = 'fp-cs-find-row';
  var saveButton = document.createElement('button');
  saveButton.type = 'button';
  saveButton.className = 'fp-composer-toggle';
  saveButton.textContent = 'Сохранить подпись';
  var insertButton = document.createElement('button');
  insertButton.type = 'button';
  insertButton.className = 'fp-composer-toggle';
  insertButton.textContent = 'Вставить в конец';
  insertButton.disabled = true;
  var status = document.createElement('div');
  status.setAttribute('role', 'status');

  saveButton.disabled = true;
  signatureField.readOnly = true;
  safeStorageGet([COMPOSER_SIGNATURE_STORAGE_KEY], 'local').then(function (saved) {
    var value = saved && saved[COMPOSER_SIGNATURE_STORAGE_KEY];
    signatureField.value = typeof value === 'string' ? value.slice(0, 500) : '';
    insertButton.disabled = !signatureField.value.trim();
    saveButton.disabled = false;
    signatureField.readOnly = false;
  });

  signatureField.addEventListener('input', function () {
    insertButton.disabled = !signatureField.value.trim();
    status.textContent = '';
  });
  saveButton.addEventListener('click', function () {
    var signature = signatureField.value.trim().slice(0, 500);
    saveButton.disabled = true;
    safeStorageSet({ [COMPOSER_SIGNATURE_STORAGE_KEY]: signature }, 'local').then(function (saved) {
      saveButton.disabled = false;
      status.textContent = saved ? (signature ? 'Подпись сохранена' : 'Подпись удалена') : 'Не удалось сохранить подпись';
    });
  });
  insertButton.addEventListener('click', function () {
    var active = findActiveAnyComposer();
    var field = active && active.textarea;
    var signature = signatureField.value.trim().slice(0, 500);
    if (!field || !signature) return;
    if (field.value.trim() === signature || field.value.trimEnd().endsWith('\n---\n\n' + signature)) {
      status.textContent = 'Подпись уже есть в сообщении';
      return;
    }
    var gap = field.value.endsWith('\n\n') ? '' : field.value.endsWith('\n') ? '\n' : '\n\n';
    var next = field.value.trim() ? field.value + gap + '---\n\n' + signature : signature;
    setNativeFieldValue(field, next);
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
    syncComposerHelpers();
    status.textContent = 'Подпись добавлена в черновик';
  });

  actions.append(saveButton, insertButton);
  formEl.append(signatureField, actions, status);
}

function openComposerExtraInlineForm(formEl, _sideEl, mode) {
  var closeInline = function () {
    formEl.hidden = true;
    composerSideFormMode = '';
  };

  if (mode === 'signature') {
    renderComposerSignatureForm(formEl);
  } else if (mode === 'heading') {
    [
      { pfx: '# ', lbl: 'H1 Крупный' },
      { pfx: '## ', lbl: 'H2 Средний' },
      { pfx: '### ', lbl: 'H3 Подзаголовок' },
      { pfx: '#### ', lbl: 'H4 Раздел' },
      { pfx: '##### ', lbl: 'H5 Подраздел' },
      { pfx: '###### ', lbl: 'H6 Малый' }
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

    var spoilerHint = document.createElement('div');
    spoilerHint.className = 'fp-cs-grad-hint';
    spoilerHint.setAttribute('role', 'status');
    var insertSpoiler = document.createElement('button');
    insertSpoiler.type = 'button';
    insertSpoiler.className = 'fp-composer-toggle';
    insertSpoiler.textContent = 'Скрыть текст';
    insertSpoiler.addEventListener('click', function () {
      var active = findActiveAnyComposer();
      if (!active) return;
      var ta = active.textarea;
      if (!prepareComposerSpoilerSelection(ta, spoilerHint)) return;
      var caption = spTitle.value.trim();
      // EXBO продолжает цитату через одну пустую строку.
      var label = caption ? caption + (caption.startsWith('>') ? '\n\n\n' : '\n\n') : '';
      var selected = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      var lead = ta.selectionStart > 0 ? '\n\n' : '';
      var code = core.classifyComposerCodeSelection(ta.value, ta.selectionStart, ta.selectionEnd);
      if (code === 'partial') {
        spoilerHint.textContent = 'Внутри кода текст останется видимым. Закройте блок и выделите код целиком вместе с отступом или маркерами.';
        return;
      }
      if (core.splitsComposerUrl(ta.value, ta.selectionStart, ta.selectionEnd)) {
        spoilerHint.textContent = 'Форум покажет часть адреса. Выделите ссылку целиком или только её подпись.';
        return;
      }
      // Уже окрашенный фрагмент скрываем штатным блочным спойлером:
      // в нём EXBO прячет весь блок и сохраняет все оттенки градиента.
      // В начале строки >!…>!< может скрыть и остаток абзаца. Отделяем
      // такой фрагмент от следующего текста как самостоятельный блок.
      var lineStart = ta.value.lastIndexOf('\n', ta.selectionStart - 1) + 1;
      var asBlock = code === 'block' || selected.includes('\n') || selected.includes('>!') || /\[color=/i.test(selected) ||
        (selected.endsWith('>') && (caption || /^ {0,3}$/.test(ta.value.slice(lineStart, ta.selectionStart)))) ||
        (selected && (hasComposerEscapeAt(ta.value, ta.selectionStart) || hasComposerEscapeAt(ta.value, ta.selectionEnd)));
      // EXBO выбирает между блоком и строкой до разбора кода. Даже внутри
      // обратных кавычек !< может оставить весь абзац без спойлера.
      if (selected.includes('!<') && (asBlock
        ? /(?:^|[^\\])(?:\\\\)*!</.test(selected)
        : core.collectComposerInlineSpoilers('>! ' + selected).has(0))) {
        spoilerHint.textContent = 'Из-за метки !< форум может показать текст. В обычном тексте введите \\!<, а пример с этой меткой вынесите за спойлер.';
        return;
      }
      if (asBlock) {
        if (!applyComposerRangeTransform(ta, function (text, start, end) {
          var slice = text.slice(start, end);
          // Через одну пустую строку EXBO продолжает предыдущую цитату.
          // Отделяем её от скрытого блока с обеих сторон.
          var before = text.slice(0, start);
          var paragraph = before.slice(before.lastIndexOf('\n\n') + 1);
          if (!label && !before.endsWith('\n') && /^ {0,3}>/m.test(paragraph)) lead += '\n';
          var after = /^ {0,3}>/.test(text.slice(end, end + 4)) ? '\n\n\n' : '\n\n';
          var block = slice.split('\n').map(function (line) {
            return line ? '>! ' + line : '>!';
          }).join('\n');
          return lead + label + block + after;
        })) return;
      } else {
        // Без пробела >![подпись](адрес) превращается на форуме в картинку.
        var prefix = (caption ? lead + label : hasComposerEscapeAt(ta.value, ta.selectionStart) ? ' ' : '') +
          (selected.startsWith('[') ? '>! ' : '>!');
        if (!insertOrWrapComposerSelection(ta, prefix, '!<', 'скрытый текст')) return;
      }
      syncComposerHelpers();
      closeInline();
    });

    formEl.append(spTitle, insertSpoiler, spoilerHint);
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
