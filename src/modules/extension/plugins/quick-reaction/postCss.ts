import { QUICK_REACTION_POPUP_CSS } from './popupCss';

export const QUICK_REACTION_CSS = `
.Post-actions ul:has(> .item-exbo-qr, > .item-exbo-qr-reply) {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 2px 4px;
}
.Post-actions ul:has(> .item-exbo-qr, > .item-exbo-qr-reply) > li {
  margin-inline: 0;
}
.Post-actions .item-exbo-qr,
.Post-actions .item-exbo-qr-reply {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  vertical-align: middle;
  position: relative;
  gap: 4px;
}
.Post-actions .exbo-qr-reply-btn {
  display: inline-flex; align-items: center; gap: 5px;
  min-block-size: 32px; box-sizing: border-box;
  padding: 4px 8px; border-radius: 6px; font-size: 13px; line-height: 1.2;
  color: var(--muted-color, #94a3b8); background: transparent;
  border: 1px solid transparent; cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
}
.Post-actions .exbo-qr-reply-btn:hover:not(:disabled) {
  background: var(--control-bg, rgba(102, 111, 153, 0.16));
  color: var(--primary-color, #40c6ff);
}
.exbo-qr-reply-btn__icon {
  display: inline-flex; align-items: center; justify-content: center;
  width: 16px; height: 16px; flex-shrink: 0;
  font-size: 13px; line-height: 1;
}
.exbo-qr-reply-btn__label { white-space: nowrap; }
.exbo-qr-status {
  font-size: 11px; line-height: 1.2; font-weight: 600; white-space: nowrap;
  padding: 2px 6px; border-radius: 5px; margin-left: 2px;
}
.exbo-qr-status--loading { color: #38bdf8; background: rgba(56, 189, 248, 0.12); }
.exbo-qr-status--success { color: #34d399; background: rgba(16, 185, 129, 0.14); }
.exbo-qr-status--info { color: #7dd3fc; background: rgba(56, 189, 248, 0.12); }
.exbo-qr-status--error { color: #f87171; background: rgba(239, 68, 68, 0.14); }

/* Штатное меню реакций: общий вид и блок быстрых реакций */
.Reactions .CommentPost--Reactions {
  max-width: min(320px, calc(100vw - 24px)) !important;
  min-width: 240px !important;
  max-height: min(360px, 70vh) !important;
  overflow-y: auto !important;
  padding: 0 !important;
  border-radius: 12px !important;
  background: var(--fp-rd-surface, var(--exbo-qr-theme-surface, var(--body-bg, #161822))) !important;
  border: 1px solid var(--fp-rd-line, var(--exbo-qr-theme-border, var(--border-color, #2d3348))) !important;
  color: var(--fp-rd-text, var(--exbo-qr-theme-text, var(--text-color, #e2e8f0))) !important;
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.45) !important;
  line-height: 1.4 !important;
}
.Reactions .Reactions--react.qr-menu-open > .CommentPost--Reactions {
  visibility: visible;
  opacity: 1;
  transition-delay: 0s;
}
@media (hover: hover) and (pointer: fine) {
  .Reactions .Reactions--react:focus-within > .CommentPost--Reactions {
    visibility: visible;
    opacity: 1;
    transition-delay: 0s;
  }
}
.Reactions .CommentPost--Reactions ul.Reactions--Ul {
  width: 100%;
  min-width: 0;
  max-width: none;
  margin: 0;
  padding: 0 10px 6px;
  box-sizing: border-box;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-evenly;
}
.Reactions .CommentPost--Reactions ul.Reactions--Ul > li {
  display: inline-block;
  margin-top: 3px;
  margin-bottom: 3px;
}
.fp-qr-reactions-quick {
  padding: 8px 10px 0;
  margin: 0;
  color: inherit;
  font-size: 13px;
  line-height: 1.3;
}
.fp-qr-quick-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 24px;
  margin-bottom: 6px;
}
.fp-qr-quick-title {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--fp-rd-muted, var(--exbo-qr-theme-muted, var(--muted-color, #94a3b8)));
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  line-height: 1.2;
  text-transform: uppercase;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fp-qr-quick-status {
  flex: 0 0 auto;
  margin: 0 !important;
}
.fp-qr-quick-settings {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--fp-rd-muted, var(--exbo-qr-theme-muted, var(--muted-color, #94a3b8)));
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.fp-qr-quick-settings:hover,
.fp-qr-quick-settings:focus-visible {
  background: var(--fp-rd-control, var(--exbo-qr-theme-control, var(--control-bg, #262b3d)));
  color: var(--fp-rd-heading, var(--exbo-qr-theme-heading, var(--heading-color, #f8fafc)));
  outline: none;
}
.fp-qr-quick-grid {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}
.fp-qr-quick-item {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: var(--fp-rd-text, var(--exbo-qr-theme-text, var(--text-color, #e2e8f0)));
  cursor: pointer;
  box-sizing: border-box;
  transition: background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
}
.fp-qr-quick-item:hover:not(:disabled),
.fp-qr-quick-item:focus-visible {
  background: var(--fp-rd-raise, var(--exbo-qr-theme-control, var(--control-bg, #262b3d)));
  border-color: var(--fp-rd-line, var(--exbo-qr-theme-border, var(--border-color, transparent)));
  outline: none;
}
.fp-qr-quick-item.is-active {
  background: color-mix(in srgb, var(--fp-rd-accent, var(--exbo-qr-theme-accent, var(--primary-color, #40c6ff))) 16%, transparent);
  border-color: color-mix(in srgb, var(--fp-rd-accent, var(--exbo-qr-theme-accent, var(--primary-color, #40c6ff))) 45%, transparent);
}
.fp-qr-quick-item:disabled {
  opacity: 0.65;
  cursor: wait;
}
.fp-qr-quick-item__emoji {
  width: 20px;
  height: 20px;
  object-fit: contain;
  display: block;
}
.fp-qr-quick-item__glyph {
  font-size: 18px;
  line-height: 1;
  display: block;
}
.fp-qr-quick-empty {
  flex: 1 1 auto;
  min-height: 32px;
  padding: 6px 10px;
  border: 1px dashed var(--fp-rd-line, var(--exbo-qr-theme-border, var(--border-color, rgba(102, 111, 153, 0.28))));
  border-radius: 8px;
  background: transparent;
  color: var(--fp-rd-muted, var(--exbo-qr-theme-muted, var(--muted-color, #94a3b8)));
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  text-align: center;
}
.fp-qr-quick-empty:hover,
.fp-qr-quick-empty:focus-visible {
  background: var(--fp-rd-raise, var(--exbo-qr-theme-control, var(--control-bg, #262b3d)));
  color: var(--fp-rd-heading, var(--exbo-qr-theme-heading, var(--heading-color, #f8fafc)));
  outline: none;
}
.fp-qr-all-title {
  margin: 8px 0 0;
  padding: 8px 0 0;
  border-top: 1px solid var(--fp-rd-line, var(--exbo-qr-theme-border, var(--border-color, rgba(102, 111, 153, 0.28))));
  color: var(--fp-rd-muted, var(--exbo-qr-theme-muted, var(--muted-color, #94a3b8)));
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  line-height: 1.2;
  text-transform: uppercase;
}
.exbo-qr-spinner {
  width: 13px; height: 13px; border: 2px solid currentColor;
  border-right-color: transparent; border-radius: 50%; display: inline-block;
  animation: exbo-qr-spin 0.7s linear infinite;
}
@keyframes exbo-qr-spin { to { transform: rotate(360deg); } }
.exbo-qr-toast {
  margin-top: 6px; padding: 6px 10px; border-radius: 8px;
  font-size: 12px; line-height: 1.35; display: inline-block; max-width: 100%;
  background: var(--exbo-qr-theme-control, var(--control-bg, #262b3d));
  color: var(--exbo-qr-theme-text, var(--control-color, #cbd5e1));
  border: 1px solid var(--exbo-qr-theme-border, rgba(102, 111, 153, 0.28));
}
.exbo-qr-toast--error { background: rgba(239, 68, 68, 0.14); color: #f87171; border-color: rgba(239, 68, 68, 0.35); }
.exbo-qr-toast--info {
  background: color-mix(in srgb, var(--exbo-qr-theme-accent, var(--primary-color, #40c6ff)) 14%, transparent);
  color: var(--exbo-qr-theme-accent, var(--primary-color, #40c6ff));
  border-color: color-mix(in srgb, var(--exbo-qr-theme-accent, var(--primary-color, #40c6ff)) 38%, transparent);
}
.exbo-qr-fireworks-canvas {
  position: fixed; inset: 0; width: 100vw; height: 100vh;
  pointer-events: none; z-index: 2147483646; transition: opacity 0.55s ease;
}
.exbo-qr-fireworks-canvas.is-fading { opacity: 0; }
.exbo-qr-festive-banner {
  position: fixed; top: 22px; left: 50%; transform: translate(-50%, -10px);
  opacity: 0; pointer-events: none; z-index: 2147483647;
  padding: 10px 18px; border-radius: 12px; background: rgba(15, 23, 42, 0.92);
  border: 1px solid rgba(251, 191, 36, 0.55); box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
  color: #fef3c7; font-size: 14px; font-weight: 700; letter-spacing: 0.01em;
  white-space: nowrap; transition: opacity 0.35s ease, transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
}
.exbo-qr-festive-banner.is-visible { opacity: 1; transform: translate(-50%, 0); }
${QUICK_REACTION_POPUP_CSS}
`;
