import { getCatalogStatusText } from './catalog';
import type { ZaSettings } from './types';

export interface ZonePanelDeps {
  getState: () => { settings: ZaSettings; assignedCount: number; refreshing: boolean };
  onSavePartial: (partial: Partial<ZaSettings>) => Promise<void>;
  onRerollThread: () => Promise<void> | void;
  onRefreshCatalog: () => Promise<void>;
}

function makeToggleRow(
  labelText: string,
  checked: boolean,
  onChange: (nextVal: boolean) => void,
): HTMLLabelElement {
  const row = document.createElement('label');
  row.className = 'fp-za-panel-row';

  const span = document.createElement('span');
  span.textContent = labelText;

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.className = 'fp-switch';
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));

  row.append(span, input);
  return row;
}

export function renderZoneAnonymizerPanel(container: HTMLElement, deps: ZonePanelDeps): void {
  const { settings, assignedCount, refreshing } = deps.getState();
  container.innerHTML = '';

  const root = document.createElement('div');
  root.className = 'fp-za-panel';

  const card1 = document.createElement('div');
  card1.className = 'fp-za-panel-card';
  card1.append(
    makeToggleRow('Включить в ленте и темах', settings.enabled, (v) => void deps.onSavePartial({ enabled: v })),
    makeToggleRow('Случайные сталкерские ники', settings.replaceNames, (v) =>
      void deps.onSavePartial({ replaceNames: v }),
    ),
    makeToggleRow('Фракционные аватарки', settings.replaceAvatars, (v) =>
      void deps.onSavePartial({ replaceAvatars: v }),
    ),
    makeToggleRow('Подпись: предмет + фраза', settings.showGearSignature, (v) =>
      void deps.onSavePartial({ showGearSignature: v }),
    ),
    makeToggleRow('Включать скины и мотивы', settings.includeSkins, (v) =>
      void deps.onSavePartial({ includeSkins: v }),
    ),
  );

  const card2 = document.createElement('div');
  card2.className = 'fp-za-panel-card';

  const rerollBtn = document.createElement('button');
  rerollBtn.type = 'button';
  rerollBtn.className = 'fp-za-panel-btn';
  rerollBtn.textContent = '🎲 Перегенерировать текущую тему';
  rerollBtn.addEventListener('click', () => void deps.onRerollThread());

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'fp-za-panel-btn is-secondary';
  refreshBtn.disabled = refreshing;
  refreshBtn.textContent = refreshing ? 'Обновление базы...' : '🔄 Обновить базу stalzone.wiki';
  refreshBtn.addEventListener('click', () => void deps.onRefreshCatalog());

  const meta = document.createElement('div');
  meta.className = 'fp-za-panel-meta';
  meta.textContent =
    'Каталог (Мастер / Легенда): ' +
    getCatalogStatusText() +
    (assignedCount > 0 ? ' · В теме: ' + assignedCount + ' чел.' : '');

  card2.append(rerollBtn, refreshBtn, meta);
  root.append(card1, card2);
  container.appendChild(root);
}
