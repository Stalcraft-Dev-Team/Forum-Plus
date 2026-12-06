import type { ThreadPreviewSettings } from './types';

export function renderThreadPreviewPanel(
  container: HTMLElement,
  settings: ThreadPreviewSettings,
  onSavePartial: (partial: Partial<ThreadPreviewSettings>) => Promise<void>
): void {
  container.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'fp-tp-panel';
  wrap.innerHTML = `
    <div class="fp-tp-panel-card">
      <label class="fp-tp-panel-row"><span>Превью тем в ленте</span><input type="checkbox" class="fp-switch" data-tp-set="enabled"></label>
      <label class="fp-tp-panel-row"><span>Показывать картинки в превью</span><input type="checkbox" class="fp-switch" data-tp-set="showImages"></label>
      <label class="fp-tp-panel-row"><span>Реакции не входя в тред</span><input type="checkbox" class="fp-switch" data-tp-set="showReactions"></label>
      <div class="fp-tp-panel-row">
        <span>Открытие превью</span>
        <select class="fp-tp-panel-sel" data-tp-mode>
          <option value="hover">Наведение + кнопка 👁</option>
          <option value="button">Только кнопка 👁</option>
        </select>
      </div>
      <div class="fp-tp-panel-row">
        <span>Задержка наведения: <strong data-tp-delay-lbl>${settings.hoverDelayMs} мс</strong></span>
        <input type="range" min="100" max="800" step="20" value="${settings.hoverDelayMs}" data-tp-delay>
      </div>
    </div>
    <div class="fp-tp-panel-card">
      <div style="font-weight:700;">Об авторе модуля</div>
      <div style="color:var(--fp-ext-muted);line-height:1.45;">Оригинальная идея и концепция предпросмотра тем с реакциями не входя в тред: <strong>tплюсТет</strong>.</div>
    </div>
  `;
  (['enabled', 'showImages', 'showReactions'] as const).forEach((k) => {
    const inp = wrap.querySelector<HTMLInputElement>(`[data-tp-set="${k}"]`);
    if (!inp) return;
    inp.checked = Boolean(settings[k]);
    inp.addEventListener('change', () => void onSavePartial({ [k]: inp.checked }));
  });
  const modeSel = wrap.querySelector<HTMLSelectElement>('[data-tp-mode]');
  if (modeSel) {
    modeSel.value = settings.triggerMode;
    modeSel.addEventListener('change', () => void onSavePartial({ triggerMode: modeSel.value === 'button' ? 'button' : 'hover' }));
  }
  const delayInp = wrap.querySelector<HTMLInputElement>('[data-tp-delay]');
  const delayLbl = wrap.querySelector<HTMLElement>('[data-tp-delay-lbl]');
  delayInp?.addEventListener('input', () => {
    if (delayLbl) delayLbl.textContent = `${delayInp.value} мс`;
  });
  delayInp?.addEventListener('change', () => void onSavePartial({ hoverDelayMs: Number(delayInp.value) }));
  container.appendChild(wrap);
}
