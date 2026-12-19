export const ZONE_ANONYMIZER_CSS = `
.DiscussionListItem-author.fp-za-has-avatar .Avatar:not(.fp-za-avatar-wrap),
.fp-tp-meta.fp-za-has-avatar .fp-tp-avatar:not(.fp-za-avatar-wrap),
.PostUser.fp-za-has-avatar .Avatar:not(.fp-za-avatar-wrap),
.PostUser.fp-za-has-avatar .PostUser-avatar:not(.fp-za-avatar-wrap),
.fp-za-has-avatar .fp-post-avatar-host,
.PostUser.fp-za-has-avatar .fp-post-avatar-native-freeze,
.exbo-post-head.fp-za-has-avatar .exbo-avatar:not(.fp-za-avatar-wrap),
.PostPreview-content.fp-za-has-avatar .Avatar:not(.fp-za-avatar-wrap),
.PostPreview-content.fp-za-has-avatar .fp-post-avatar-host {
  display: none !important;
}
/* A preview can be built while its dropdown is still hidden, so its size is not measured. */
.PostPreview-content .fp-za-avatar-wrap {
  width: 24px !important;
  height: 24px !important;
  vertical-align: top;
}
.fp-za-has-avatar .fp-za-avatar-wrap[data-fpp-plugin-node] {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  padding: 0 !important;
  background: transparent !important;
  background-image: none !important;
  border-radius: 9999px !important;
  overflow: hidden !important;
  flex-shrink: 0 !important;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.38);
}
.exbo-post-head .fp-za-avatar-wrap {
  width: 40px !important;
  height: 40px !important;
}
.fp-za-avatar-img {
  width: 100% !important;
  height: 100% !important;
  object-fit: cover !important;
  display: block !important;
  border-radius: 9999px !important;
}

.fp-za-sig {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 10px 0 6px;
  padding: 7px 11px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.56);
  border: 1px solid rgba(148, 163, 184, 0.22);
  backdrop-filter: blur(6px);
  max-width: 100%;
}
.fp-za-sig.is-legend {
  border-color: rgba(251, 191, 36, 0.45);
  background: linear-gradient(90deg, rgba(245, 158, 11, 0.13), rgba(15, 23, 42, 0.58) 55%);
}
.fp-za-sig.is-master {
  border-color: rgba(244, 63, 94, 0.4);
  background: linear-gradient(90deg, rgba(225, 29, 72, 0.13), rgba(15, 23, 42, 0.58) 55%);
}
.fp-za-sig-icon-box {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(2, 6, 23, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.24);
  overflow: hidden;
}
.fp-za-sig.is-legend .fp-za-sig-icon-box {
  border-color: rgba(251, 191, 36, 0.55);
  box-shadow: 0 0 10px rgba(251, 191, 36, 0.2);
}
.fp-za-sig.is-master .fp-za-sig-icon-box {
  border-color: rgba(244, 63, 94, 0.5);
  box-shadow: 0 0 10px rgba(244, 63, 94, 0.18);
}
.fp-za-sig-icon {
  width: 28px;
  height: 28px;
  object-fit: contain;
  display: block;
}
.fp-za-sig-info {
  min-width: 0;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.fp-za-sig-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  line-height: 1.25;
}
.fp-za-sig-rarity {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  padding: 1px 6px;
  border-radius: 5px;
}
.fp-za-sig.is-legend .fp-za-sig-rarity {
  color: #fde68a;
  background: rgba(245, 158, 11, 0.24);
  border: 1px solid rgba(251, 191, 36, 0.45);
}
.fp-za-sig.is-master .fp-za-sig-rarity {
  color: #fecdd3;
  background: rgba(225, 29, 72, 0.24);
  border: 1px solid rgba(244, 63, 94, 0.45);
}
.fp-za-sig-name {
  font-weight: 700;
  color: #f8fafc;
}
.fp-za-sig-quote {
  font-size: 11.5px;
  font-style: italic;
  color: #cbd5e1;
  line-height: 1.3;
  white-space: normal;
  word-break: break-word;
}

.fp-za-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 12px;
  color: var(--fp-ext-text, #f1f5f9);
}
.fp-za-panel-card {
  padding: 10px;
  border-radius: 10px;
  border: 1px solid var(--fp-ext-border, rgba(148, 163, 184, 0.22));
  background: var(--fp-ext-card, rgba(15, 23, 42, 0.48));
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.fp-za-panel-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
}
.fp-za-panel-btn {
  width: 100%;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid rgba(56, 189, 248, 0.42);
  background: rgba(56, 189, 248, 0.16);
  color: inherit;
  font-weight: 650;
  font-size: 12px;
  cursor: pointer;
  transition: background-color 0.15s ease;
}
.fp-za-panel-btn:hover {
  background: rgba(56, 189, 248, 0.28);
}
.fp-za-panel-btn.is-secondary {
  border-color: var(--fp-ext-border, rgba(148, 163, 184, 0.3));
  background: rgba(148, 163, 184, 0.12);
}
.fp-za-panel-meta {
  font-size: 11px;
  color: var(--fp-ext-muted, #94a3b8);
  line-height: 1.35;
}
`;
