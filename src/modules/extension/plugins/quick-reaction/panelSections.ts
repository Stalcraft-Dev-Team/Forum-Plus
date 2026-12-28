import type { ReactionCatalogItem } from './catalog';
import {
  DEFAULT_QUICK_REPLY_TEXT,
  formatHotkeyLabel,
  normalizeDailyCounter,
  type ActivationMode,
  type DailyCounter,
  type QrSettings,
} from './coreLogic';
import { appendSelectedPreview } from './panelGrid';

export function buildCounterCard(opts: {
  counter: number;
  dailyCounter: DailyCounter;
  selectedReaction: ReactionCatalogItem | undefined;
  confirmingReset: boolean;
  onResetClick: () => void;
}): HTMLElement {
  const card = document.createElement('section');
  card.className = 'qr-card qr-counter-card';
  card.setAttribute('aria-live', 'polite');

  const todayVal = normalizeDailyCounter(opts.dailyCounter).count;
  const metrics = document.createElement('div');
  metrics.className = 'qr-counter-card__metrics';
  metrics.innerHTML =
    `<div class="qr-counter-card__info"><span class="qr-counter-card__label">Всего</span><strong class="qr-counter-card__value">${opts.counter}</strong></div>` +
    '<div class="qr-counter-card__divider" aria-hidden="true"></div>' +
    `<div class="qr-counter-card__info"><span class="qr-counter-card__label">За сегодня</span><strong class="qr-counter-card__value qr-counter-card__value--today">${todayVal}</strong></div>`;

  const right = document.createElement('div');
  right.className = 'qr-counter-card__right';

  const preview = document.createElement('div');
  preview.className = 'qr-selected-pill';
  preview.title = 'Выбранная реакция';
  appendSelectedPreview(preview, opts.selectedReaction);

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'qr-btn-secondary' + (opts.confirmingReset ? ' is-confirming' : '');
  resetBtn.textContent = opts.confirmingReset ? 'Подтв.' : 'Сброс';
  resetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    opts.onResetClick();
  });

  right.append(preview, resetBtn);
  card.append(metrics, right);
  return card;
}

export function buildModeCard(
  activationMode: ActivationMode,
  onSelect: (mode: ActivationMode) => void
): HTMLElement {
  const card = document.createElement('section');
  card.className = 'qr-card';
  card.innerHTML = '<div class="qr-section-head"><h2 class="qr-section-title">Способ активации</h2></div>';

  const modeGroup = document.createElement('div');
  modeGroup.className = 'qr-mode-group';
  modeGroup.setAttribute('role', 'radiogroup');
  const modes: Array<{ value: ActivationMode; label: string }> = [
    { value: 'button', label: 'Кнопка' },
    { value: 'dblclick', label: 'Двойной клик' },
    { value: 'both', label: 'Оба способа' },
  ];

  modes.forEach((m) => {
    const lbl = document.createElement('label');
    lbl.className = 'qr-mode-option' + (activationMode === m.value ? ' is-selected' : '');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'qrActivationMode';
    radio.value = m.value;
    radio.checked = activationMode === m.value;
    radio.addEventListener('change', () => {
      if (radio.checked) onSelect(m.value);
    });
    const txt = document.createElement('span');
    txt.textContent = m.label;
    lbl.append(radio, txt);
    modeGroup.appendChild(lbl);
  });

  card.appendChild(modeGroup);
  return card;
}

export function buildHotkeyCard(opts: {
  hotkey: string;
  recordingHotkey: boolean;
  onToggleRecord: () => void;
  onClear: () => void;
}): HTMLElement {
  const card = document.createElement('section');
  card.className = 'qr-card';
  const badgeTxt = opts.recordingHotkey ? 'Нажмите клавишу...' : formatHotkeyLabel(opts.hotkey);
  card.innerHTML = `<div class="qr-section-head"><h2 class="qr-section-title">Хоткей (на наведённый пост)</h2><span class="qr-section-meta">${badgeTxt}</span></div>`;

  const row = document.createElement('div');
  row.className = 'qr-hotkey-row';

  const recBtn = document.createElement('button');
  recBtn.type = 'button';
  recBtn.className = 'qr-btn-secondary qr-hotkey-btn' + (opts.recordingHotkey ? ' is-recording' : '');
  recBtn.textContent = opts.recordingHotkey ? 'Ожидание ввода...' : 'Назначить клавишу';
  recBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    opts.onToggleRecord();
  });

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'qr-btn-secondary';
  clearBtn.textContent = 'Очистить';
  clearBtn.disabled = !opts.hotkey && !opts.recordingHotkey;
  clearBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    opts.onClear();
  });

  row.append(recBtn, clearBtn);
  card.appendChild(row);
  return card;
}

export function buildQuickReplyCard(opts: {
  settings: QrSettings;
  draft?: string;
  getReplyText: () => string;
  onEdit: (value: string) => void;
  onToggle: (enabled: boolean) => void;
  onTextInput: (text: string) => void;
  onResetText: () => void;
}): HTMLElement {
  const card = document.createElement('section');
  card.className = 'qr-card';

  const row = document.createElement('label');
  row.className = 'qr-toggle-row';
  const txt = document.createElement('span');
  txt.className = 'qr-toggle-row__text';
  txt.textContent = 'Кнопка быстрого ответа';
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = opts.settings.showQuickReplyButton;
  cb.addEventListener('change', () => opts.onToggle(cb.checked));
  row.append(txt, cb);

  const form = document.createElement('form');
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'qr-search-input qr-reply-input';
  input.setAttribute('aria-label', 'Текст быстрого ответа');
  input.placeholder = DEFAULT_QUICK_REPLY_TEXT;
  input.value = opts.draft ?? opts.settings.quickReplyText;

  const actions = document.createElement('div');
  actions.className = 'qr-reply-actions';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'submit';
  saveBtn.className = 'qr-btn-secondary qr-btn-compact';
  saveBtn.textContent = 'Сохранить текст';

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'qr-btn-secondary qr-btn-compact';
  resetBtn.textContent = 'Вернуть исходный текст';
  const updateActions = () => {
    // Пока одна правка в очереди, возврат к прежнему тексту тоже требует записи.
    const current = opts.getReplyText();
    saveBtn.disabled = input.value.trim() === '' || input.value === current;
    resetBtn.disabled = input.value === DEFAULT_QUICK_REPLY_TEXT && current === DEFAULT_QUICK_REPLY_TEXT;
  };
  updateActions();
  input.addEventListener('input', () => {
    opts.onEdit(input.value);
    updateActions();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!saveBtn.disabled) {
      opts.onTextInput(input.value);
      updateActions();
    }
  });
  resetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    opts.onResetText();
    updateActions();
  });

  actions.append(saveBtn, resetBtn);
  form.append(input, actions);
  card.append(row, form);
  return card;
}

export function buildToggleCard(
  label: string,
  checked: boolean,
  onChange: (val: boolean) => void
): HTMLElement {
  const card = document.createElement('section');
  card.className = 'qr-card';
  const row = document.createElement('label');
  row.className = 'qr-toggle-row';
  const txt = document.createElement('span');
  txt.className = 'qr-toggle-row__text';
  txt.textContent = label;
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = checked;
  cb.addEventListener('change', () => onChange(cb.checked));
  row.append(txt, cb);
  card.appendChild(row);
  return card;
}
