// @ts-nocheck
// Боковая студия: вкладки, предпросмотр и сама панель (`ensureComposerSidePanel`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function syncComposerSideTabs(sideEl) {
  sideEl.querySelectorAll('[data-cs-tab]').forEach(function (b) {
    var selected = b.getAttribute('data-cs-tab') === composerSideTab;
    b.classList.toggle('is-active', selected);
    b.setAttribute('aria-pressed', String(selected));
  });
  var prevWrap = sideEl.querySelector('[data-cs-preview-wrap]');
  var toolsWrap = sideEl.querySelector('[data-cs-tools-wrap]');
  if (prevWrap) prevWrap.hidden = composerSideTab !== 'preview';
  if (toolsWrap) toolsWrap.hidden = composerSideTab !== 'tools';
}

var composerPreviewContentCache = new WeakMap();

function getComposerPreviewContent(composer, rawBody) {
  var autoFormat = isForumPlusActive() ? getComposerAutoGradState() : null;
  var preview = composerPreviewContentCache.get(composer);
  if (preview && preview.rawBody === rawBody && preview.autoFormat === autoFormat) return preview;

  var statsText = null;
  if (typeof core.countComposerStats === 'function') {
    var st = core.countComposerStats(rawBody);
    var sec = Math.max(1, Math.round(st.words / 3.2));
    statsText = st.chars + ' симв. · ' + st.words + ' сл. · ~' + sec + 'с';
  }
  preview = {
    rawBody: rawBody,
    autoFormat: autoFormat,
    statsText: statsText,
    html: typeof core.renderComposerMarkupPreview === 'function'
      ? core.renderComposerMarkupPreview(formatComposerBodyForPreview(rawBody))
      : null
  };
  composerPreviewContentCache.set(composer, preview);
  return preview;
}

function updateComposerPreview(panel, active) {
  var statsEl = panel.querySelector('[data-fp-composer-stats]');
  var tagsEl = panel.querySelector('[data-fp-composer-tags]');
  var titleEl = panel.querySelector('[data-fp-composer-title]');
  var bodyEl = panel.querySelector('[data-fp-composer-preview]');
  var rawTitle = active.titleInput ? active.titleInput.value.trim() : '';
  var rawBody = active.textarea.value || '';

  var tags = active.isNewTopic ? collectNewTopicComposerTags(active.composer) : [];
  tagsEl.hidden = tags.length === 0;
  tagsEl.replaceChildren(...tags.map(function (tag) {
    var chip = document.createElement('span');
    chip.className = 'fp-topic-preview-tag';
    chip.textContent = tag.text;
    if (tag.bg) chip.style.borderColor = tag.bg;
    return chip;
  }));

  titleEl.hidden = !active.isNewTopic;
  titleEl.textContent = rawTitle || 'Заголовок новой темы...';
  titleEl.classList.toggle('is-placeholder', !rawTitle);

  var preview = getComposerPreviewContent(active.composer, rawBody);
  if (bodyEl._fpComposerPreviewContent !== preview) {
    if (preview.statsText !== null) statsEl.textContent = preview.statsText;
    if (preview.html !== null) bodyEl.innerHTML = preview.html;
    bodyEl._fpComposerPreviewContent = preview;
  }
}

function preserveComposerSelection(event) {
  if (event.target.closest('button')) event.preventDefault();
}

function setComposerMoreOpen(sideEl, open) {
  sideEl.querySelector('#forumplus-composer-more').hidden = !open;
  sideEl.querySelector('[data-cs-more]').setAttribute('aria-expanded', String(open));
}

function setComposerStudioVisibility(composer, open) {
  composer.dataset.fpStudioVisibility = open ? 'open' : 'closed';
  if (open) composerPreviewExpanded = true;
  syncComposerHelpers();
}

function ensureComposerSidePanel() {
  var sideEl = document.getElementById('forumplus-composer-side');
  if (sideEl) return sideEl;

  sideEl = document.createElement('aside');
  sideEl.id = 'forumplus-composer-side';
  sideEl.className = 'fp-composer-side' + (composerPreviewExpanded ? '' : ' is-collapsed');
  sideEl.setAttribute('data-fp-topic-preview', '1');
  sideEl.setAttribute('aria-label', 'Студия редактора Forum+');
  sideEl.hidden = true;

  sideEl.innerHTML = `
      <div class="fp-composer-side-head">
        <div class="fp-cs-heading">
          <span class="fp-topic-preview-badge">Студия редактора</span>
          <span class="fp-composer-stats" data-fp-composer-stats></span>
        </div>
        <div class="fp-topic-preview-head-right">
          <button type="button" class="fp-composer-toggle" data-cs-above-toggle aria-controls="forumplus-topic-preview-above" aria-expanded="false" title="Предпросмотр над редактором" hidden>Тема</button>
          <button type="button" class="fp-composer-toggle" data-cs-flip aria-label="Переместить Студию на другую сторону" title="Переместить Студию на другую сторону" hidden>⇄</button>
          <button type="button" class="fp-composer-toggle" data-fp-preview-collapse aria-controls="forumplus-composer-studio-content">▾</button>
          <button type="button" class="fp-composer-toggle" data-cs-close aria-label="Закрыть Студию" title="Закрыть Студию">✕</button>
        </div>
      </div>
      <div id="forumplus-composer-studio-content">
        <div class="fp-cs-tabs" role="group" aria-label="Разделы Студии">
          <button type="button" class="fp-cs-tab" data-cs-tab="preview" aria-controls="forumplus-composer-preview">Предпросмотр</button>
          <button type="button" class="fp-cs-tab" data-cs-tab="tools" aria-controls="forumplus-composer-tools">Таблица и правка</button>
        </div>
        <div class="fp-cs-toolbar" role="group" aria-label="Форматирование">
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="bold" title="Жирный (**текст**)"><strong>B</strong></button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="italic" title="Курсив (*текст*)"><em>I</em></button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="underline" title="Подчёркнутый ([u]...[/u])"><u>U</u></button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="strike" title="Зачёркнутый (~~текст~~)"><s>S</s></button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="color" title="Цвет текста ([color=#...]) и постоянный цвет">Цвет</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="gradient" title="Градиентный перелив цвета текста">Градиент</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="size" title="Размер текста ([size=...])">Размер текста</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-more aria-controls="forumplus-composer-more" aria-expanded="false">Ещё</button>
        </div>
        <div class="fp-cs-toolbar" id="forumplus-composer-more" role="group" aria-label="Дополнительное форматирование" hidden>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="heading" title="Заголовки H1 / H2 / H3">Заголовок</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="center" title="По центру ([center]...[/center])">По центру</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="sup" title="Надстрочный текст">Верхний индекс</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="sub" title="Подстрочный текст">Нижний индекс</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="quote" title="Цитата (> / [quote=Автор])">Цитата</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="spoiler" title="Скрыть текст под спойлером">Спойлер</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="code" title="Встроенный код или блок кода">Код</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="ul" title="Маркированный список (- пункт)">Список</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="ol" title="Нумерованный список (1. пункт)">Нумерованный список</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="checklist" title="Чек-лист (- [ ] пункт)">Чек-лист</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="hr" title="Разделительная линия (***)">Разделитель</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="table" title="Вставить Markdown-таблицу">Таблица</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="link" title="Вставить ссылку ([текст](url))">Ссылка</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="image" title="Вставить изображение (![alt](url) / [img])">Изображение</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="case" title="Сменить регистр выделения (ВСЕ / Как в заг. / строчные)">Регистр</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="typography" title="Типограф: «ёлочки», длинное тире —, …">Типографика</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="cleanup" title="Убрать лишние пробелы и пустые строки">Очистить пробелы</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="strip" title="Снять теги форматирования ([color], [b], [size]...)">Снять оформление</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="layout" title="Исправить раскладку En⇄Ru">Исправить раскладку</button>
          <button type="button" class="fp-cs-fmt-btn" data-cs-fmt="signature">Подпись</button>
        </div>
        <div class="fp-cs-inline-form" data-cs-inline-form hidden></div>
        <div class="fp-cs-body">
          <div id="forumplus-composer-preview" data-cs-preview-wrap>
            <div class="fp-topic-preview-tags" data-fp-composer-tags hidden></div>
            <h4 class="fp-topic-preview-title is-placeholder" data-fp-composer-title hidden></h4>
            <div class="fp-composer-preview" data-fp-composer-preview></div>
          </div>
          <div id="forumplus-composer-tools" data-cs-tools-wrap hidden>
            <div class="fp-cs-snippets" data-cs-tools-list></div>
          </div>
        </div>
      </div>`;

  sideEl.addEventListener('mousedown', preserveComposerSelection);

  var moreBtn = sideEl.querySelector('[data-cs-more]');
  moreBtn.addEventListener('click', function () {
    setComposerMoreOpen(sideEl, moreBtn.getAttribute('aria-expanded') === 'false');
  });

  var INLINE_FORM_KINDS = { color: 1, gradient: 1, size: 1, table: 1, heading: 1, quote: 1, spoiler: 1, code: 1, link: 1, image: 1, signature: 1 };

  sideEl.querySelectorAll('[data-cs-fmt]').forEach(function (btn) {
    btn.addEventListener('click', function (event) {
      var fromMore = Boolean(btn.closest('#forumplus-composer-more'));
      if (fromMore) setComposerMoreOpen(sideEl, false);
      var kind = btn.getAttribute('data-cs-fmt');
      var active = findActiveAnyComposer();
      var ta = active && active.textarea;
      markFeatureSeen('f-composer-preview');
      if (INLINE_FORM_KINDS[kind]) {
        openComposerInlineForm(sideEl, kind);
        if (event.detail === 0) {
          var formControl = sideEl.querySelector('[data-cs-inline-form]:not([hidden]) :is(input, select, textarea, button)');
          (formControl || (fromMore ? moreBtn : btn)).focus();
        }
        return;
      }
      if (!ta) return;
      if (kind === 'bold') insertOrWrapComposerSelection(ta, '**', '**', 'жирный текст');
      else if (kind === 'italic') insertOrWrapComposerSelection(ta, '*', '*', 'курсив');
      else if (kind === 'underline') insertOrWrapComposerSelection(ta, '[u]', '[/u]', 'подчёркнутый текст');
      else if (kind === 'strike') insertOrWrapComposerSelection(ta, '~~', '~~', 'зачёркнутый текст');
      else if (kind === 'center') insertOrWrapComposerSelection(ta, '[center]', '[/center]', 'Текст по центру', true);
      else if (kind === 'sup') insertOrWrapComposerSelection(ta, '^(', ')', '2');
      else if (kind === 'sub') insertOrWrapComposerSelection(ta, '~(', ')', '2');
      else if (kind === 'ul' || kind === 'ol' || kind === 'checklist') {
        var hasSelList = typeof ta.selectionStart === 'number' && typeof ta.selectionEnd === 'number' && ta.selectionEnd > ta.selectionStart;
        if (hasSelList && typeof core.formatComposerListLines === 'function') {
          var mode = kind === 'ol' ? 'ordered' : kind;
          applyComposerTransformToSelection(ta, function (slice) { return core.formatComposerListLines(slice, mode); });
        } else {
          var pfx = kind === 'ol' ? '1. ' : (kind === 'checklist' ? '- [ ] ' : '- ');
          insertOrWrapComposerSelection(ta, pfx, '', 'Пункт списка', true);
        }
      }
      else if (kind === 'hr') insertOrWrapComposerSelection(ta, '\n***\n', '', '', false);
      else if (kind === 'case' && typeof core.cycleComposerTextCase === 'function') {
        applyComposerTransformToSelection(ta, core.cycleComposerTextCase);
      } else if (kind === 'typography' && typeof core.applyComposerTypography === 'function') {
        applyComposerTransformToSelection(ta, core.applyComposerTypography);
      } else if (kind === 'cleanup' && typeof core.cleanupComposerWhitespace === 'function') {
        applyComposerTransformToSelection(ta, core.cleanupComposerWhitespace);
      } else if (kind === 'strip' && typeof core.stripComposerFormatting === 'function') {
        applyComposerTransformToSelection(ta, core.stripComposerFormatting);
      } else if (kind === 'layout') {
        fixComposerFieldLayout(ta, null);
      }
      syncComposerHelpers();
      if (fromMore && event.detail === 0 && document.activeElement === document.body) moreBtn.focus();
    });
  });

  sideEl.querySelectorAll('[data-cs-tab]').forEach(function (tabBtn) {
    tabBtn.addEventListener('click', function () {
      composerSideTab = tabBtn.getAttribute('data-cs-tab') || 'preview';
      syncComposerSideTabs(sideEl);
      if (composerSideTab === 'tools' && !sideEl.querySelector('[data-cs-tbl-build]')) renderComposerTableAndReplaceTab(sideEl);
    });
  });

  var aboveToggleBtn = sideEl.querySelector('[data-cs-above-toggle]');
  if (aboveToggleBtn) {
    aboveToggleBtn.addEventListener('click', function () {
      var compRef = sideEl._fpComposerRef;
      if (!compRef) return;
      if (compRef.dataset.fpAbovePreviewDismissed === '1') {
        delete compRef.dataset.fpAbovePreviewDismissed;
      } else {
        compRef.dataset.fpAbovePreviewDismissed = '1';
      }
      syncComposerHelpers();
    });
  }
  sideEl.querySelector('[data-cs-flip]').addEventListener('click', function () {
    var layout = getComposerPanelLayout(sideEl._fpComposerRef);
    composerSideAlign = layout.alignment === 'left' ? 'right' : 'left';
    syncComposerFloatingPositions();
  });
  sideEl.querySelector('[data-fp-preview-collapse]').addEventListener('click', function () {
    composerPreviewExpanded = !composerPreviewExpanded;
    syncComposerHelpers();
    markFeatureSeen('f-composer-preview');
  });
  sideEl.querySelector('[data-cs-close]').addEventListener('click', function () {
    closeComposerStudio(sideEl);
  });

  syncComposerSideTabs(sideEl);
  if (composerSideTab === 'tools') renderComposerTableAndReplaceTab(sideEl);
  document.body.appendChild(sideEl);
  return sideEl;
}
