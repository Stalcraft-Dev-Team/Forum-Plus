const S = '#forumplus-plugin-side-panel[data-plugin-id="exbo-quick-reaction"]';

export const QUICK_REACTION_SUBVIEWS_CSS = `
${S} .qr-chances-stage {
  min-height: 100%; display: flex; flex-direction: column; padding: 16px 14px;
  background: transparent;
  color: var(--fp-ext-text, #f1f5f9);
}
${S} .qr-chances-card {
  flex: 1; display: flex; flex-direction: column; align-items: center;
  justify-content: center; text-align: center; gap: 16px; padding: 16px 4px;
}
${S} .qr-chances-title {
  margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.02em; color: var(--fp-ext-title, #f8fafc);
  opacity: 0; transform: translateY(10px);
  transition: opacity 0.65s ease, transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
}
${S} .qr-chances-number {
  margin: 0; max-width: 100%; min-height: 2em;
  font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12.5px; line-height: 1.75; font-weight: 700; overflow-wrap: anywhere; word-break: break-all;
  background-image: linear-gradient(115deg, var(--fp-ext-title, #f8fafc) 0%, var(--fp-ext-accent, #38bdf8) 28%, #fbbf24 56%, #34d399 80%, #f87171 100%);
  background-size: 200% auto; -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: exbo-qr-winter-flow 9s ease-in-out infinite alternate;
}
${S} .qr-chances-card.is-revealed .qr-chances-title { opacity: 1; transform: translateY(0); }
@keyframes exbo-qr-winter-flow { 0% { background-position: 0% 50%; } 100% { background-position: 100% 50%; } }
${S} .qr-chances-meta {
  margin: 0; font-size: 12.5px; color: var(--fp-ext-muted, #94a3b8); line-height: 1.45;
  opacity: 0; transition: opacity 0.8s ease 0.45s;
}
${S} .qr-chances-card.is-revealed .qr-chances-meta { opacity: 1; }
${S} .qr-chances-close-btn {
  margin-top: 6px; padding: 8px 18px; border-radius: var(--fp-ext-btn-radius, 8px);
  border: 1px solid var(--fp-ext-border, #334155);
  background: var(--fp-ext-btn, rgba(15, 23, 42, 0.85)); color: var(--fp-ext-title, #cbd5e1);
  font-size: 13px; font-weight: 600;
  cursor: pointer; opacity: 0; transition: opacity 0.7s ease 0.5s, background-color 0.15s ease, color 0.15s ease;
}
${S} .qr-chances-card.is-revealed .qr-chances-close-btn { opacity: 1; }
${S} .qr-chances-close-btn:hover { background: var(--fp-ext-btn-hover, #1e293b); border-color: var(--fp-ext-accent, #38bdf8); }

${S} .qr-wn-stage {
  min-height: 100%; padding: 14px;
  background: transparent;
  color: var(--fp-ext-text, #e2e8f0);
}
${S} .qr-wn-card {
  background: var(--fp-ext-card, #111827); border: 1px solid var(--fp-ext-border, #263047);
  border-radius: var(--fp-ext-card-radius, 14px); padding: 16px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25); display: flex; flex-direction: column; gap: 14px;
}
${S} .qr-wn-header {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding-bottom: 12px; border-bottom: 1px solid var(--fp-ext-border-soft, #1e293b);
}
${S} .qr-wn-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
${S} .qr-wn-logo { width: 32px; height: 32px; object-fit: contain; flex-shrink: 0; border-radius: calc(var(--fp-ext-btn-radius, 6px) - 1px); }
${S} .qr-wn-kicker { font-size: 11px; font-weight: 600; color: var(--fp-ext-accent, #38bdf8); }
${S} .qr-wn-title { margin: 2px 0 0; font-size: 16px; font-weight: 800; color: var(--fp-ext-title, #f8fafc); letter-spacing: -0.01em; }
${S} .qr-wn-version {
  padding: 5px 9px; border-radius: var(--fp-ext-btn-radius, 8px);
  border: 1px solid var(--fp-ext-accent, rgba(56, 189, 248, 0.4));
  background: color-mix(in srgb, var(--fp-ext-accent, #38bdf8) 14%, transparent);
  color: var(--fp-ext-accent, #7dd3fc);
  font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace; font-size: 11.5px; font-weight: 700; flex-shrink: 0;
}
${S} .qr-wn-section {
  background: var(--fp-ext-card-inner, #0f172a);
  border: 1px solid var(--fp-ext-border-soft, #1e293b);
  border-radius: var(--fp-ext-card-radius, 12px); padding: 13px;
}
${S} .qr-wn-section--mystery {
  border-color: rgba(251, 191, 36, 0.32);
  background: color-mix(in srgb, #fbbf24 6%, var(--fp-ext-card-inner, #0f172a));
}
${S} .qr-wn-section--stats { padding: 11px 13px; }
${S} .qr-wn-section-title {
  margin: 0 0 8px; font-size: 11.5px; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.04em; color: var(--fp-ext-muted, #94a3b8);
}
${S} .qr-wn-section--mystery .qr-wn-section-title { color: #fbbf24; }
${S}[data-ext-theme="light"] .qr-wn-section--mystery .qr-wn-section-title { color: #b45309; }
${S} .qr-wn-mystery-lead { margin: 0 0 8px; font-size: 12.5px; line-height: 1.45; color: var(--fp-ext-muted, #cbd5e1); }
${S} .qr-wn-list {
  margin: 0; padding-left: 17px; display: flex; flex-direction: column;
  gap: 7px; font-size: 12.5px; line-height: 1.45; color: var(--fp-ext-text, #e2e8f0);
}
${S} .qr-wn-list--mystery { color: var(--fp-ext-text, #fef3c7); }
${S} .qr-wn-stats-note { margin: 0; font-size: 12px; color: var(--fp-ext-muted, #94a3b8); line-height: 1.45; }
${S} .qr-wn-footer { display: flex; justify-content: flex-end; padding-top: 2px; }
${S} .qr-wn-close-btn {
  width: 100%; padding: 9px 16px; border-radius: var(--fp-ext-btn-radius, 9px); border: none;
  background: var(--fp-ext-primary, #38bdf8); color: var(--fp-ext-on-primary, #090d16);
  font-size: 13px; font-weight: 700; cursor: pointer;
  transition: background-color 0.15s ease;
}
${S} .qr-wn-close-btn:hover { background: var(--fp-ext-primary-hover, #7dd3fc); }
`;
