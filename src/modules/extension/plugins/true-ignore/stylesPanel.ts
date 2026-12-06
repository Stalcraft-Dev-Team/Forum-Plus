export const TRUE_IGNORE_PANEL_CSS = `
.trueIgnore-toast {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 2147483001;
  padding: 10px 14px;
  border-radius: 10px;
  background: #141c1f;
  color: #f2f2f2;
  border: 1px solid #3dabe1;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  font-size: 12.5px;
  font-weight: 600;
}
.ti-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 12px;
  color: var(--fp-ext-text, #f2f2f2);
}
.ti-card {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--fp-ext-card, rgba(255, 255, 255, 0.04));
  border: 1px solid var(--fp-ext-border, rgba(148, 163, 184, 0.2));
}
.ti-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
  font-size: 12.5px;
}
.ti-hint {
  margin: 0;
  color: var(--fp-ext-muted, #8fa3ab);
  font-size: 11.5px;
  line-height: 1.42;
}
.ti-ignored-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 4px;
  border-top: 1px dashed var(--fp-ext-border, rgba(148, 163, 184, 0.2));
}
.ti-mini-btn {
  padding: 4px 8px;
  border-radius: 7px;
  border: 1px solid var(--fp-ext-border, rgba(148, 163, 184, 0.28));
  background: transparent;
  color: var(--fp-ext-text, #f2f2f2);
  font-size: 11px;
  cursor: pointer;
}
.ti-mini-btn:hover {
  border-color: #3dabe1;
  color: #3dabe1;
}
.ti-ignored-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  max-height: 82px;
  overflow-y: auto;
}
.ti-add-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.ti-add-input {
  flex: 1;
  min-width: 0;
  padding: 4px 8px;
  border-radius: 7px;
  border: 1px solid var(--fp-ext-border, rgba(148, 163, 184, 0.28));
  background: rgba(0, 0, 0, 0.18);
  color: var(--fp-ext-text, #f2f2f2);
  font-size: 11.5px;
  outline: none;
}
.ti-reaction-select option {
  background: var(--fp-ext-bg, #161d2a);
  color: var(--fp-ext-text, #f2f2f2);
}
.ti-add-input:focus {
  border-color: #3dabe1;
}
.ti-ignored-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border-radius: 6px;
  background: rgba(61, 171, 225, 0.14);
  border: 1px solid rgba(61, 171, 225, 0.35);
  font-size: 11px;
}
.ti-tag-del {
  background: none;
  border: none;
  color: var(--fp-ext-muted, #8fa3ab);
  cursor: pointer;
  padding: 0 1px;
  font-size: 12px;
  line-height: 1;
}
.ti-tag-del:hover {
  color: #f87171;
}
.ti-credits-title {
  font-size: 12.5px;
  font-weight: 600;
  text-align: center;
}
.ti-links {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 14px;
}
.ti-link-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  color: var(--fp-ext-text, #f2f2f2);
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid var(--fp-ext-border, rgba(148, 163, 184, 0.2));
  transition: transform 0.15s, border-color 0.15s, color 0.15s;
}
.ti-link-btn:hover {
  transform: translateY(-1px);
  border-color: #3dabe1;
  color: #3dabe1;
}
.ti-privacy-link {
  color: #3dabe1;
  text-decoration: none;
  font-size: 11.5px;
  cursor: pointer;
  background: none;
  border: none;
  padding: 0;
  text-align: left;
}
.ti-privacy-link:hover {
  text-decoration: underline;
}
.ti-privacy-box {
  font-size: 11px;
  line-height: 1.45;
  color: var(--fp-ext-muted, #8fa3ab);
  padding: 8px;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.16);
}
`;
