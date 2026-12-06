import { getCachedReactionCatalog } from './bridge';
import type { ReactionInfo, ThreadPreviewData } from './types';

function buildReactionIconEl(r: ReactionInfo): HTMLElement {
  if (r.url) {
    const img = document.createElement('img');
    img.className = 'fp-tp-react-ico';
    img.src = r.url;
    img.alt = r.uc || r.identifier;
    img.loading = 'lazy';
    img.addEventListener('error', () => {
      const span = document.createElement('span');
      span.className = 'fp-tp-react-ico';
      span.textContent = r.uc || r.display || '✦';
      img.replaceWith(span);
    });
    return img;
  }
  const span = document.createElement('span');
  span.className = 'fp-tp-react-ico';
  span.textContent = r.uc || r.display || '✦';
  return span;
}

export function renderPreviewReactionsFooter(options: {
  data: ThreadPreviewData;
  pickerOpen: boolean;
  reactingBusy: boolean;
  onPickerToggle: (nextOpen: boolean) => void;
  onReact: (reactionId: string) => void;
}): HTMLElement {
  const { data, pickerOpen, reactingBusy, onPickerToggle, onReact } = options;
  const foot = document.createElement('div');
  foot.className = 'fp-tp-foot';

  const row = document.createElement('div');
  row.className = 'fp-tp-reactions';

  const catalog = getCachedReactionCatalog();
  const byId = new Map(catalog.map((r) => [String(r.id), r]));
  const entries = Object.entries(data.reactionCounts || {})
    .filter(([, count]) => Number(count) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]));

  entries.forEach(([rId, count]) => {
    const def = byId.get(String(rId)) || {
      id: String(rId),
      identifier: rId,
      uc: '✦',
      url: null,
      type: 'emoji',
      enabled: true,
    };
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'fp-tp-react-pill' + (data.userReaction === String(rId) ? ' is-active' : '');
    pill.disabled = reactingBusy || !data.firstPostId;
    pill.title = `Реакция :${def.identifier}: (${count})`;
    pill.appendChild(buildReactionIconEl(def));
    const num = document.createElement('span');
    num.textContent = String(count);
    pill.appendChild(num);
    pill.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!reactingBusy && data.firstPostId) onReact(String(rId));
    });
    row.appendChild(pill);
  });

  if (data.firstPostId && data.canReact) {
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'fp-tp-add-btn';
    addBtn.textContent = '+';
    addBtn.title = 'Поставить реакцию не входя в тему';
    addBtn.setAttribute('aria-label', 'Выбрать реакцию');
    row.appendChild(addBtn);

    const picker = document.createElement('div');
    picker.className = 'fp-tp-picker';
    picker.hidden = !pickerOpen;
    catalog.filter((r) => r.enabled).forEach((r) => {
      const pick = document.createElement('button');
      pick.type = 'button';
      pick.className = 'fp-tp-pick-btn' + (data.userReaction === String(r.id) ? ' is-active' : '');
      pick.title = `:${r.identifier}:`;
      pick.appendChild(buildReactionIconEl(r));
      pick.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        onPickerToggle(false);
        picker.hidden = true;
        if (!reactingBusy) onReact(String(r.id));
      });
      picker.appendChild(pick);
    });

    addBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const next = !picker.hidden ? false : true;
      picker.hidden = !next;
      onPickerToggle(next);
    });
    foot.appendChild(picker);
  }

  const credit = document.createElement('span');
  credit.className = 'fp-tp-credit';
  credit.textContent = 'by tплюсТет';
  credit.title = 'Модуль превью тем и быстрых реакций (автор: tплюсТет)';

  foot.append(row, credit);
  return foot;
}
