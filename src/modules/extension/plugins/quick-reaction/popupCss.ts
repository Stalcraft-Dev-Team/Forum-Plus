import { QUICK_REACTION_SUBVIEWS_CSS } from './popupSubViewsCss';

const S = '#forumplus-plugin-side-panel[data-plugin-id="exbo-quick-reaction"]';

export const QUICK_REACTION_POPUP_CSS = `
${S} .fp-plug-side-head {
  background: transparent;
  border-bottom: 1px solid var(--fp-ext-border-soft, #1e293b);
  padding: 11px 14px;
}
${S}[data-ext-theme="newyear"] .fp-plug-side-head {
  padding-top: 25px;
}
${S} .fp-plug-side-head h4 { color: var(--fp-ext-title, #f8fafc); font-size: 13px; }
${S} .fp-plug-side-sub { color: var(--fp-ext-muted, #94a3b8); font-size: 10.5px; }
${S} .fp-plug-side-body {
  padding: 0;
  background: transparent;
  color: var(--fp-ext-text, #e2e8f0);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 13px;
}
${S} .qr-popup {
  padding: 12px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  background: transparent;
  color: var(--fp-ext-text, #e2e8f0);
  min-height: 100%;
}
${S} .qr-sr-only {
  position: absolute; width: 1px; height: 1px;
  overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap;
}
${S} .qr-header {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
}
${S} .qr-header__brand {
  display: flex; align-items: center; gap: 9px; min-width: 0;
}
${S} .qr-header__logo {
  width: 26px; height: 26px; object-fit: contain; flex-shrink: 0;
  border-radius: calc(var(--fp-ext-btn-radius, 7px) - 2px);
}
${S} .qr-header__title {
  margin: 0; font-size: 15px; font-weight: 700; color: var(--fp-ext-title, #f8fafc); line-height: 1.2;
}
${S} .qr-header__sub {
  margin: 2px 0 0; font-size: 11px; color: var(--fp-ext-muted, #94a3b8);
}
${S} .qr-header__actions {
  display: flex; align-items: center; gap: 6px; flex-shrink: 0;
}
${S} .qr-version-pill {
  padding: 5px 8px;
  border-radius: var(--fp-ext-btn-radius, 7px);
  border: 1px solid var(--fp-ext-border, #334155);
  background: var(--fp-ext-card-inner, #1e293b);
  color: var(--fp-ext-muted, #94a3b8);
  font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
  font-size: 11px; font-weight: 600; cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}
${S} .qr-version-pill:hover {
  border-color: var(--fp-ext-accent, #38bdf8);
  color: var(--fp-ext-accent, #38bdf8);
  background: var(--fp-ext-btn-hover, rgba(255, 255, 255, 0.1));
}
${S} .qr-power-btn {
  padding: 6px 12px;
  border-radius: var(--fp-ext-btn-radius, 8px);
  border: 1px solid #16a34a;
  background: rgba(22, 163, 74, 0.18); color: #86efac;
  font-size: 12px; font-weight: 700; cursor: pointer; flex-shrink: 0;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
${S}[data-ext-theme="light"] .qr-power-btn { color: #15803d; background: rgba(22, 163, 74, 0.14); }
${S} .qr-power-btn.is-off {
  border-color: #ef4444; background: rgba(239, 68, 68, 0.16); color: #fca5a5;
}
${S}[data-ext-theme="light"] .qr-power-btn.is-off { color: #b91c1c; }
${S} .qr-disabled-banner {
  padding: 8px 10px; border-radius: var(--fp-ext-btn-radius, 8px);
  background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.35);
  color: #fca5a5; font-size: 12px; line-height: 1.35;
}
${S}[data-ext-theme="light"] .qr-disabled-banner { color: #b91c1c; }
${S} .qr-card {
  background: var(--fp-ext-card, #1e293b);
  border: 1px solid var(--fp-ext-border-soft, #293548);
  border-radius: var(--fp-ext-card-radius, 10px);
  padding: 10px 12px;
}
${S} .qr-counter-card {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
}
${S} .qr-counter-card__metrics { display: flex; align-items: center; gap: 12px; }
${S} .qr-counter-card__divider { width: 1px; height: 28px; background: var(--fp-ext-border, #334155); }
${S} .qr-counter-card__info { display: flex; flex-direction: column; gap: 2px; }
${S} .qr-counter-card__right { display: flex; align-items: center; gap: 6px; }
${S} .qr-counter-card__label { font-size: 11px; color: var(--fp-ext-muted, #94a3b8); }
${S} .qr-counter-card__value {
  font-size: 19px; font-weight: 700; color: var(--fp-ext-accent, #38bdf8); font-variant-numeric: tabular-nums;
}
${S} .qr-counter-card__value--today { color: #34d399; }
${S}[data-ext-theme="light"] .qr-counter-card__value--today { color: #059669; }
${S} .qr-selected-pill {
  display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px;
  border-radius: var(--fp-ext-btn-radius, 8px);
  background: var(--fp-ext-card-inner, #0f172a);
  border: 1px solid var(--fp-ext-border, #334155);
  font-size: 11px; font-weight: 600; color: var(--fp-ext-accent, #38bdf8);
  max-width: 110px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
${S} .qr-selected-pill img { width: 15px; height: 15px; flex-shrink: 0; }
${S} .qr-btn-secondary {
  padding: 6px 10px;
  border-radius: var(--fp-ext-btn-radius, 7px);
  border: 1px solid var(--fp-ext-border, #334155);
  background: var(--fp-ext-btn, #0f172a);
  color: var(--fp-ext-title, #cbd5e1);
  font: inherit; font-size: 12px; cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
${S} .qr-btn-secondary:hover:not(:disabled) {
  background: var(--fp-ext-btn-hover, #334155);
  border-color: var(--fp-ext-accent, #38bdf8);
  color: var(--fp-ext-title, #f8fafc);
}
${S} .qr-btn-secondary:disabled { opacity: 0.45; cursor: default; }
${S} .qr-btn-compact { padding: 4px 8px; font-size: 11px; }
${S} .qr-btn-full { width: 100%; font-weight: 600; }
${S} .qr-btn-secondary.is-confirming {
  border-color: #ef4444; color: #fca5a5; background: rgba(239, 68, 68, 0.15);
}
${S} .qr-btn-secondary.is-recording {
  border-color: var(--fp-ext-accent, #38bdf8);
  color: var(--fp-ext-accent, #38bdf8);
  background: color-mix(in srgb, var(--fp-ext-accent, #38bdf8) 14%, transparent);
}
${S} .qr-section-head {
  display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;
}
${S} .qr-section-title {
  margin: 0; font-size: 12px; font-weight: 600; color: var(--fp-ext-title, #cbd5e1);
  text-transform: uppercase; letter-spacing: 0.03em;
}
${S} .qr-section-meta { font-size: 11px; color: var(--fp-ext-muted, #94a3b8); font-variant-numeric: tabular-nums; }
${S} .qr-top-list { display: flex; flex-wrap: wrap; gap: 6px; }
${S} .qr-top-chip {
  display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px;
  border-radius: var(--fp-ext-btn-radius, 7px);
  border: 1px solid var(--fp-ext-border, #334155);
  background: var(--fp-ext-card-inner, #0f172a);
  color: var(--fp-ext-text, #e2e8f0);
  font-size: 12px; cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
${S} .qr-top-chip:hover { border-color: var(--fp-ext-accent, #38bdf8); background: var(--fp-ext-btn-hover, rgba(255,255,255,0.08)); }
${S} .qr-top-chip.is-selected {
  border-color: var(--fp-ext-accent, #38bdf8);
  background: color-mix(in srgb, var(--fp-ext-accent, #38bdf8) 18%, var(--fp-ext-card-inner, #0f172a));
}
${S} .qr-top-chip img { width: 16px; height: 16px; }
${S} .qr-top-chip__count { font-weight: 700; color: var(--fp-ext-accent, #38bdf8); font-variant-numeric: tabular-nums; }
${S} .qr-top-empty { font-size: 12px; color: var(--fp-ext-muted, #64748b); }
${S} .qr-hotkey-row { display: flex; gap: 6px; }
${S} .qr-hotkey-btn { flex: 1; }
${S} .qr-mode-group { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
${S} .qr-mode-option {
  position: relative; display: flex; align-items: center; justify-content: center;
  gap: 5px; padding: 7px 6px;
  border-radius: var(--fp-ext-btn-radius, 7px);
  border: 1px solid var(--fp-ext-border, #334155);
  background: var(--fp-ext-card-inner, #0f172a);
  color: var(--fp-ext-muted, #cbd5e1); font-size: 12px; cursor: pointer; text-align: center;
  transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}
${S} .qr-mode-option:hover { border-color: var(--fp-ext-border); color: var(--fp-ext-title); }
${S} .qr-mode-option input { position: absolute; opacity: 0; pointer-events: none; }
${S} .qr-mode-option.is-selected {
  border-color: var(--fp-ext-accent, #38bdf8);
  background: color-mix(in srgb, var(--fp-ext-accent, #38bdf8) 16%, var(--fp-ext-card-inner, #0f172a));
  color: var(--fp-ext-title, #f8fafc); font-weight: 600;
}
${S} .qr-toggle-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; cursor: pointer;
}
${S} .qr-toggle-row__text { font-size: 13px; color: var(--fp-ext-text, #e2e8f0); }
${S} .qr-toggle-row input[type="checkbox"] {
  width: 17px; height: 17px; accent-color: var(--fp-ext-accent, #38bdf8); cursor: pointer; flex-shrink: 0;
}
${S} .qr-search-input {
  width: 100%; padding: 7px 10px; margin-bottom: 8px;
  border-radius: var(--fp-ext-btn-radius, 7px);
  border: 1px solid var(--fp-ext-border, #334155);
  background: var(--fp-ext-input, #0f172a);
  color: var(--fp-ext-text, #f8fafc);
  font: inherit; font-size: 12px; outline: none;
}
${S} .qr-search-input::placeholder { color: var(--fp-ext-muted, #64748b); }
${S} .qr-search-input:focus { border-color: var(--fp-ext-accent, #38bdf8); }
${S} .qr-reply-input { margin-top: 8px; margin-bottom: 6px; }
${S} .qr-reply-actions { display: flex; justify-content: flex-end; }
${S} .qr-reaction-grid {
  display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px;
  max-height: 204px; overflow-y: auto; padding: 2px 2px 2px 0;
}
${S} .qr-reaction-tile { position: relative; height: 40px; }
${S} .qr-reaction-item {
  width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;
  border-radius: var(--fp-ext-btn-radius, 8px);
  border: 1px solid var(--fp-ext-border-soft, #334155);
  background: var(--fp-ext-card-inner, #0f172a); cursor: pointer; padding: 0;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
${S} .qr-reaction-item:hover {
  border-color: var(--fp-ext-border, #64748b);
  background: var(--fp-ext-btn-hover, #172033);
}
${S} .qr-reaction-item.is-favorite { border-color: rgba(250, 204, 21, 0.42); }
${S} .qr-reaction-item.is-selected {
  border-color: var(--fp-ext-accent, #38bdf8);
  background: color-mix(in srgb, var(--fp-ext-accent, #38bdf8) 20%, var(--fp-ext-card-inner, #0f172a));
}
${S} .qr-reaction-item img { width: 21px; height: 21px; object-fit: contain; }
${S} .qr-reaction-item span { font-size: 17px; line-height: 1; }
${S} .qr-reaction-star {
  position: absolute; top: 1px; right: 1px; width: 16px; height: 16px; padding: 0;
  border: none; border-radius: 4px; background: transparent; color: var(--fp-ext-muted, #64748b);
  font-size: 11px; line-height: 16px; text-align: center; cursor: pointer;
}
${S} .qr-reaction-star:hover { color: #facc15; background: var(--fp-ext-popover, rgba(15, 23, 42, 0.85)); }
${S} .qr-reaction-star.is-active { color: #facc15; }
${S} .qr-reaction-empty {
  grid-column: 1 / -1; text-align: center; padding: 16px 8px; color: var(--fp-ext-muted, #94a3b8); font-size: 12px;
}
${S} .qr-footer { text-align: center; }
${S} .qr-footer__status { font-size: 11px; color: var(--fp-ext-muted, #64748b); }
` + QUICK_REACTION_SUBVIEWS_CSS;
