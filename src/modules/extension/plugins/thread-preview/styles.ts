import { THREAD_PREVIEW_REACTIONS_CSS } from './stylesReactions';

export const THREAD_PREVIEW_CSS = `
.fp-tp-feed-btn {
  display: inline-flex; align-items: center; justify-content: center;
  flex-shrink: 0; white-space: nowrap; gap: 4px;
  height: 24px; padding: 0 8px; margin-left: 6px;
  border-radius: calc(min(var(--exbo-qr-card-radius, 12px), 10px));
  border: 1px solid var(--exbo-qr-theme-border, var(--fp-ext-border, rgba(148, 163, 184, 0.26)));
  background: var(--exbo-qr-theme-control, var(--fp-ext-btn, rgba(148, 163, 184, 0.12)));
  color: var(--exbo-qr-theme-muted, var(--fp-ext-muted, #94a3b8));
  font-size: 11px; font-weight: 600; cursor: pointer;
  opacity: 0; pointer-events: none;
  transition: opacity 0.14s ease, border-color 0.14s ease, color 0.14s ease, background-color 0.14s ease, transform 0.12s ease;
}
.DiscussionListItem-content > .fp-tp-feed-btn {
  position: absolute; right: 14px; bottom: 11px; z-index: 3; margin-left: 0;
}
html.fp-compact-feed .DiscussionListItem-content > .fp-tp-feed-btn { bottom: 7px; }
.DiscussionListItem:has(> .DiscussionListItem-controls.open) .fp-tp-feed-btn { visibility: hidden; }
.DiscussionListItem:hover .fp-tp-feed-btn,
.DiscussionListItem:focus-within .fp-tp-feed-btn,
.exbo-row:hover .fp-tp-feed-btn,
.exbo-row:focus-within .fp-tp-feed-btn,
.fp-tp-feed-btn.is-active { opacity: 1; pointer-events: auto; }
.fp-pinned-carousel-card > .fp-tp-feed-btn {
  position: absolute;
  inset-inline-end: 7px;
  inset-block-end: 7px;
  margin: 0;
  opacity: 1;
  pointer-events: auto;
}
.fp-pinned-carousel-card:has(> .fp-tp-feed-btn) > .fp-pinned-carousel-link {
  padding-inline-end: 38px;
}
/* Touch screens have no hover: the button is always shown (its row space is reserved anyway). */
@media (hover: none) {
  .DiscussionListItem-content > .fp-tp-feed-btn { opacity: 1; pointer-events: auto; }
}
.fp-tp-feed-btn:hover,
.fp-tp-feed-btn.is-active {
  color: var(--exbo-qr-theme-accent, var(--fp-ext-accent, #38bdf8));
  border-color: var(--exbo-qr-theme-accent, var(--fp-ext-accent, #38bdf8));
  background: rgba(var(--exbo-qr-theme-accent-rgb, 56, 189, 248), 0.14);
}
html.exbo-qr-custom-font .fp-tp-feed-btn,
html.exbo-qr-custom-font #fp-thread-preview-card,
html.exbo-qr-custom-font #fp-thread-preview-card .fp-tp-title,
html.exbo-qr-custom-font #fp-thread-preview-card .fp-tp-body {
  font-family: var(--exbo-qr-post-font-family) !important;
}

#fp-thread-preview-card {
  --fp-tp-bg: var(--fp-ext-bg, rgba(18, 22, 34, 0.96));
  --fp-tp-popover: var(--fp-ext-popover, rgba(15, 19, 30, 0.98));
  --fp-tp-control: var(--fp-ext-btn, rgba(255, 255, 255, 0.08));
  --fp-tp-control-hover: var(--fp-ext-btn-hover, rgba(255, 255, 255, 0.15));
  --fp-tp-shaded: var(--fp-ext-card-inner, rgba(0, 0, 0, 0.22));
  --fp-tp-border: var(--fp-ext-border, rgba(148, 163, 184, 0.26));
  --fp-tp-border-soft: var(--fp-ext-border-soft, rgba(148, 163, 184, 0.16));
  --fp-tp-text: var(--fp-ext-text, #f1f5f9);
  --fp-tp-heading: var(--fp-ext-title, #ffffff);
  --fp-tp-muted: var(--fp-ext-muted, #94a3b8);
  --fp-tp-accent: var(--fp-ext-accent, #818cf8);
  --fp-tp-accent-rgb: 129, 140, 248;
  --fp-tp-radius: var(--exbo-qr-card-radius, min(var(--fp-ext-radius, 16px), 18px));
  --fp-tp-shadow: var(--fp-ext-shadow, 0 22px 54px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.08));

  position: fixed;
  z-index: 2147482900;
  width: min(440px, calc(100vw - 24px));
  max-height: min(520px, calc(100vh - 28px));
  display: flex;
  flex-direction: column;
  border-radius: var(--fp-tp-radius);
  border: 1px solid var(--fp-tp-border);
  background: var(--fp-tp-bg);
  color: var(--fp-tp-text);
  box-shadow: var(--fp-tp-shadow);
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", system-ui, sans-serif;
  overflow: visible;
}
html.exbo-qr-themed #fp-thread-preview-card {
  --fp-tp-bg: var(--exbo-qr-theme-surface-rgba, var(--exbo-qr-theme-surface, #1b2232));
  --fp-tp-popover: var(--exbo-qr-theme-surface, #1b2232);
  --fp-tp-control: var(--exbo-qr-theme-control, rgba(255, 255, 255, 0.08));
  --fp-tp-control-hover: rgba(var(--exbo-qr-theme-accent-rgb, 56, 189, 248), 0.16);
  --fp-tp-shaded: var(--exbo-qr-theme-shaded, rgba(0, 0, 0, 0.2));
  --fp-tp-border: var(--exbo-qr-theme-border, rgba(255, 255, 255, 0.16));
  --fp-tp-border-soft: var(--exbo-qr-theme-border, rgba(255, 255, 255, 0.14));
  --fp-tp-text: var(--exbo-qr-theme-text, #f1f5f9);
  --fp-tp-heading: var(--exbo-qr-theme-heading, #ffffff);
  --fp-tp-muted: var(--exbo-qr-theme-muted, #94a3b8);
  --fp-tp-accent: var(--exbo-qr-theme-accent, #38bdf8);
  --fp-tp-accent-rgb: var(--exbo-qr-theme-accent-rgb, 56, 189, 248);
  --fp-tp-radius: var(--exbo-qr-card-radius, 14px);
}
html.exbo-qr-has-blur #fp-thread-preview-card {
  backdrop-filter: blur(var(--exbo-qr-card-blur, 14px)) saturate(145%) !important;
  -webkit-backdrop-filter: blur(var(--exbo-qr-card-blur, 14px)) saturate(145%) !important;
}
html.fp-new-year-mode.fp-ny-glow #fp-thread-preview-card {
  box-shadow:
    inset 0 1px 0 rgba(186, 230, 253, 0.24),
    0 0 0 1px rgba(56, 189, 248, 0.28),
    0 16px 40px rgba(14, 165, 233, 0.18);
}
html.fp-ambient-aurora #fp-thread-preview-card {
  background: rgba(var(--exbo-qr-theme-surface-rgb, 15, 23, 42), 0.56) !important;
  backdrop-filter: blur(20px) saturate(175%) !important;
  -webkit-backdrop-filter: blur(20px) saturate(175%) !important;
}
html.fp-ambient-aurora.exbo-qr-theme-light #fp-thread-preview-card,
html.fp-ambient-aurora:not(.exbo-qr-theme-dark) #fp-thread-preview-card[data-ext-theme="light"] {
  background: rgba(255, 255, 255, 0.68) !important;
}
html.fp-ambient-liquid-glass #fp-thread-preview-card {
  background-color: rgba(var(--exbo-qr-theme-surface-rgb, 24, 32, 48), 0.24) !important;
  background-image: linear-gradient(
    138deg,
    rgba(255, 255, 255, 0.24) 0%,
    rgba(255, 255, 255, 0.05) 36%,
    rgba(255, 255, 255, 0.015) 68%,
    rgba(255, 255, 255, 0.14) 100%
  ) !important;
  border-color: rgba(255, 255, 255, 0.34) !important;
  border-radius: var(--exbo-qr-card-radius, 14px) !important;
  backdrop-filter: blur(18px) saturate(215%) contrast(1.06) brightness(1.08) !important;
  -webkit-backdrop-filter: blur(18px) saturate(215%) contrast(1.06) brightness(1.08) !important;
  box-shadow:
    inset 0 1.5px 0 rgba(255, 255, 255, 0.56),
    inset 1.5px 0 0 rgba(255, 255, 255, 0.24),
    inset -1px -1px 0 rgba(255, 255, 255, 0.12),
    inset 0 0 24px rgba(255, 255, 255, 0.05),
    0 18px 44px rgba(0, 0, 0, 0.32) !important;
}
html.fp-ambient-liquid-glass.exbo-qr-theme-light #fp-thread-preview-card,
html.fp-ambient-liquid-glass:not(.exbo-qr-theme-dark) #fp-thread-preview-card[data-ext-theme="light"] {
  background-color: rgba(255, 255, 255, 0.42) !important;
  background-image: linear-gradient(
    138deg,
    rgba(255, 255, 255, 0.74) 0%,
    rgba(255, 255, 255, 0.22) 44%,
    rgba(255, 255, 255, 0.52) 100%
  ) !important;
  border-color: rgba(255, 255, 255, 0.86) !important;
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, 0.96),
    inset 1.5px 0 0 rgba(255, 255, 255, 0.72),
    0 14px 36px rgba(15, 23, 42, 0.16) !important;
}
html.fp-ambient-liquid-glass.fp-ambient-rain #fp-thread-preview-card {
  border-color: rgba(186, 230, 253, 0.46) !important;
  box-shadow:
    inset 0 2px 0 rgba(240, 249, 255, 0.72),
    inset 1.5px 0 0 rgba(186, 230, 253, 0.36),
    inset -1px -1px 0 rgba(125, 211, 252, 0.22),
    inset 0 0 28px rgba(186, 230, 253, 0.08),
    0 18px 44px rgba(2, 12, 27, 0.36) !important;
}
html.fp-ambient-liquid-glass .fp-tp-feed-btn,
html.fp-ambient-liquid-glass #fp-thread-preview-card .fp-tp-react-pill:not(.is-active),
html.fp-ambient-liquid-glass #fp-thread-preview-card .fp-tp-quote,
html.fp-ambient-liquid-glass #fp-thread-preview-card .fp-tp-spoiler {
  background-color: rgba(255, 255, 255, 0.09) !important;
  background-image: linear-gradient(135deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0.03)) !important;
  border-color: rgba(255, 255, 255, 0.28) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 4px 12px rgba(0, 0, 0, 0.14) !important;
}
html.exbo-qr-smooth #fp-thread-preview-card {
  animation: fp-tp-in 0.17s cubic-bezier(0.16, 1, 0.3, 1);
  transition: border-color 0.22s ease, box-shadow 0.22s ease, background-color 0.22s ease;
}
#fp-thread-preview-card[hidden] { display: none !important; }
@keyframes fp-tp-in {
  from { opacity: 0; transform: translateY(5px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.fp-tp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px 10px;
  border-bottom: 1px solid var(--fp-tp-border-soft);
}
.fp-tp-head-main { min-width: 0; flex: 1; }
.fp-tp-title {
  display: block;
  color: var(--fp-tp-heading);
  font-size: 14.5px;
  font-weight: 700;
  line-height: 1.3;
  text-decoration: none;
  word-break: break-word;
}
.fp-tp-title:hover { color: var(--fp-tp-accent); }
.fp-tp-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 5px;
  font-size: 11.5px;
  color: var(--fp-tp-muted);
}
.fp-tp-avatar {
  width: 18px;
  height: 18px;
  border-radius: 999px;
  object-fit: cover;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 9px;
  font-weight: 700;
  color: #fff;
  flex-shrink: 0;
}
.fp-tp-head-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
.fp-tp-icon-btn {
  width: 24px;
  height: 24px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--fp-tp-muted);
  font-size: 12px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.fp-tp-icon-btn:hover,
.fp-tp-icon-btn.is-pinned {
  color: var(--fp-tp-accent);
  background: var(--fp-tp-control);
  border-color: var(--fp-tp-border);
}

.fp-tp-body {
  padding: 11px 14px;
  overflow-y: auto;
  flex: 1;
  min-height: 44px;
  font-size: 13px;
  line-height: var(--exbo-qr-post-line-height, 1.5);
  color: var(--fp-tp-text);
  word-break: break-word;
}
.fp-tp-body p { margin: 0 0 8px; }
.fp-tp-body p:last-child { margin-bottom: 0; }
.fp-tp-body a { color: var(--fp-tp-accent); text-decoration: none; }
.fp-tp-body a:hover { text-decoration: underline; }
.fp-tp-quote {
  margin: 6px 0;
  padding: 6px 10px;
  border-left: 3px solid var(--fp-tp-accent);
  border-radius: 0 calc(min(var(--fp-tp-radius), 10px)) calc(min(var(--fp-tp-radius), 10px)) 0;
  background: var(--fp-tp-shaded);
  color: var(--fp-tp-muted);
  font-size: 12.5px;
}
.fp-tp-spoiler {
  margin: 6px 0;
  padding: 6px 9px;
  border-radius: calc(min(var(--fp-tp-radius), 10px));
  border: 1px solid var(--fp-tp-border-soft);
  background: var(--fp-tp-shaded);
}
.fp-tp-emoji { width: 17px; height: 17px; vertical-align: -3px; display: inline-block; }
.fp-tp-img-wrap {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  margin: 6px 0 8px;
  border-radius: calc(min(var(--fp-tp-radius), 12px));
  border: 1px solid var(--fp-tp-border);
  background: var(--fp-tp-shaded);
  overflow: hidden;
  cursor: zoom-in;
}
.fp-tp-img {
  display: block;
  width: 100%;
  max-height: 210px;
  object-fit: cover;
  transition: transform 0.16s ease;
}
.fp-tp-img-wrap:hover .fp-tp-img { transform: scale(1.015); }
.fp-tp-img-pill {
  position: absolute;
  left: 8px;
  top: 8px;
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(8, 12, 22, 0.78);
  color: #f8fafc;
  font-size: 10.5px;
  font-weight: 600;
  pointer-events: none;
}
.fp-tp-status { font-size: 12px; color: var(--fp-tp-muted); padding: 10px 2px; }
` + THREAD_PREVIEW_REACTIONS_CSS;
