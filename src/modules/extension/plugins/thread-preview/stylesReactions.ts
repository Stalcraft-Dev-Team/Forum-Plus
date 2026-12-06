export const THREAD_PREVIEW_REACTIONS_CSS = `
.fp-tp-foot {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 14px 11px;
  border-top: 1px solid var(--fp-tp-border-soft);
}
.fp-tp-reactions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  flex: 1;
  min-width: 0;
}
.fp-tp-react-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 27px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--fp-tp-border);
  background: var(--fp-tp-control);
  color: var(--fp-tp-text);
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, transform 0.1s ease;
}
.fp-tp-react-pill:hover:not(:disabled) {
  border-color: var(--fp-tp-accent);
  background: var(--fp-tp-control-hover);
  transform: translateY(-1px);
}
.fp-tp-react-pill.is-active {
  border-color: var(--fp-tp-accent);
  background: rgba(var(--fp-tp-accent-rgb, 56, 189, 248), 0.22);
  color: var(--fp-tp-heading);
}
.fp-tp-react-pill:disabled { opacity: 0.55; cursor: progress; }
.fp-tp-react-ico {
  width: 15px;
  height: 15px;
  object-fit: contain;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  line-height: 1;
}
.fp-tp-add-btn {
  width: 27px;
  height: 27px;
  border-radius: 999px;
  border: 1px dashed var(--fp-tp-border);
  background: transparent;
  color: var(--fp-tp-muted);
  font-size: 15px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.14s ease, color 0.14s ease, background-color 0.14s ease;
}
.fp-tp-add-btn:hover {
  border-style: solid;
  border-color: var(--fp-tp-accent);
  color: var(--fp-tp-accent);
  background: var(--fp-tp-control);
}
.fp-tp-picker {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: calc(100% + 6px);
  z-index: 5;
  padding: 8px;
  border-radius: calc(min(var(--fp-tp-radius, 12px), 14px));
  border: 1px solid var(--fp-tp-border);
  background: var(--fp-tp-popover);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 4px;
  max-height: 184px;
  overflow-y: auto;
}
.fp-tp-picker[hidden] { display: none !important; }
.fp-tp-pick-btn {
  height: 30px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.12s ease, transform 0.1s ease;
}
.fp-tp-pick-btn:hover,
.fp-tp-pick-btn.is-active {
  background: rgba(var(--fp-tp-accent-rgb, 56, 189, 248), 0.2);
  border-color: var(--fp-tp-accent);
  transform: scale(1.06);
}
.fp-tp-pick-btn img { width: 18px; height: 18px; object-fit: contain; }
.fp-tp-credit { font-size: 10.5px; color: var(--fp-tp-muted); white-space: nowrap; }
.fp-tp-err { font-size: 11px; color: #f87171; padding: 0 14px 8px; }
.fp-tp-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 12px;
  color: var(--fp-ext-text, #f1f5f9);
}
.fp-tp-panel-card {
  padding: 10px 12px;
  border-radius: var(--fp-ext-card-radius, 10px);
  border: 1px solid var(--fp-ext-border-soft, rgba(148, 163, 184, 0.2));
  background: var(--fp-ext-card, rgba(255, 255, 255, 0.04));
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.fp-tp-panel-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.fp-tp-panel-sel {
  border-radius: var(--fp-ext-btn-radius, 7px);
  border: 1px solid var(--fp-ext-border, rgba(148, 163, 184, 0.25));
  background: var(--fp-ext-input, rgba(15, 23, 42, 0.75));
  color: var(--fp-ext-text, #f1f5f9);
  padding: 4px 8px;
  font-size: 11.5px;
}
`;
