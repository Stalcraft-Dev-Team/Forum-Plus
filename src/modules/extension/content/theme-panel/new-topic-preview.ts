// @ts-nocheck
// Окно предпросмотра новой темы над композитором (`ensureTopicPreviewAbove`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var topicPreviewAboveExpanded = true;

function collectNewTopicComposerTags(composerEl) {
  var tags = [];
  if (!composerEl) return tags;
  var tagNodes = composerEl.querySelectorAll('.ComposerBody-header .TagLabel, .DiscussionComposer-changeTags .TagLabel, .TagsLabel .TagLabel');
  tagNodes.forEach(function (node) {
    if (!node || node.classList.contains('untagged')) return;
    var labelEl = node.querySelector('.TagLabel-text') || node;
    var txt = String(labelEl.textContent || '').trim();
    if (!txt || /^(выбрать теги|choose tags|теги)$/i.test(txt)) return;
    var bg = '';
    try {
      bg = node.style.backgroundColor || node.style.getPropertyValue('--tag-bg') || '';
    } catch (_e) {}
    tags.push({ text: txt, bg: bg });
  });
  var pollInput = composerEl.querySelector('.DiscussionComposer-poll input, [data-fp-topic-poll]');
  if (pollInput && String(pollInput.value || '').trim()) {
    tags.push({ text: '📊 Опрос: ' + String(pollInput.value).trim(), bg: '' });
  }
  return tags;
}

function ensureTopicPreviewAbove() {
  var aboveEl = document.getElementById('forumplus-topic-preview-above');
  if (aboveEl) return aboveEl;

  aboveEl = document.createElement('section');
  aboveEl.id = 'forumplus-topic-preview-above';
  aboveEl.className = 'fp-topic-preview-above is-fixed-docked' + (topicPreviewAboveExpanded ? '' : ' is-collapsed');
  aboveEl.setAttribute('aria-label', 'Предпросмотр создаваемой темы Forum+');

  aboveEl.innerHTML = `
      <div class="fp-topic-preview-head">
        <span class="fp-topic-preview-badge">Предпросмотр новой темы</span>
        <div class="fp-topic-preview-head-right">
          <span class="fp-composer-stats" data-fp-composer-stats></span>
          <button type="button" class="fp-composer-toggle" data-fp-above-collapse aria-controls="forumplus-topic-preview-body" title="Свернуть или развернуть предпросмотр">▾</button>
          <button type="button" class="fp-composer-toggle" data-fp-above-close aria-label="Скрыть предпросмотр над редактором" title="Скрыть предпросмотр над редактором">✕</button>
        </div>
      </div>
      <div class="fp-topic-preview-body-wrap" id="forumplus-topic-preview-body">
        <div class="fp-topic-preview-tags" data-fp-composer-tags hidden></div>
        <h3 class="fp-topic-preview-title is-placeholder" data-fp-composer-title></h3>
        <div class="fp-composer-preview" data-fp-composer-preview></div>
      </div>`;

  aboveEl.addEventListener('mousedown', preserveComposerSelection);
  aboveEl.querySelector('[data-fp-above-collapse]').addEventListener('click', function () {
    topicPreviewAboveExpanded = !topicPreviewAboveExpanded;
    syncComposerFloatingPositions();
  });
  aboveEl.querySelector('[data-fp-above-close]').addEventListener('click', function () {
    aboveEl._fpComposerRef.dataset.fpAbovePreviewDismissed = '1';
    syncComposerFloatingPositions();
  });

  aboveEl.hidden = true;
  document.body.appendChild(aboveEl);
  return aboveEl;
}
