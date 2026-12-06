import { TRUE_IGNORE_PANEL_CSS } from './stylesPanel';

const TRUE_IGNORE_BASE_CSS = `
/* True Ignore (for EXBO Forum) — isolated plugin styles */
.trueIgnore-hideNode,
.trueIgnore-hiddenNotification {
  display: none !important;
}
.trueIgnore-trimmedReplies {
  font-size: 0 !important;
}
.trueIgnore-trimmedReplies > *,
.trueIgnore-trimmedReplies::after {
  font-size: var(--trueIgnore-fontSize) !important;
}
.trueIgnore-hiddenUser {
  display: none !important;
}
.trueIgnore-trimmedReplies > a:not(.trueIgnore-hiddenUser) ~ a:not(.trueIgnore-hiddenUser)::before {
  content: ", ";
}
.trueIgnore-trimmedReplies::after {
  content: attr(data-true-ignore-tail);
}
.UserPage.trueIgnore-blurredProfile {
  position: relative !important;
  overflow: hidden !important;
  min-height: 360px !important;
}
.UserPage.trueIgnore-blurredProfile > *:not(.trueIgnore-profile-overlay) {
  filter: blur(22px) saturate(0.6) !important;
  opacity: 0.42 !important;
  pointer-events: none !important;
  user-select: none !important;
  -webkit-user-select: none !important;
}
.UserCard.trueIgnore-blurredProfileCard {
  position: relative !important;
  overflow: hidden !important;
}
.UserCard.trueIgnore-blurredProfileCard > *:not(.trueIgnore-profile-overlay) {
  filter: blur(22px) saturate(0.6) !important;
  opacity: 0.42 !important;
  pointer-events: none !important;
  user-select: none !important;
  -webkit-user-select: none !important;
}
.trueIgnore-profile-overlay {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 64px 16px 24px;
  pointer-events: none;
}
.UserCard.trueIgnore-blurredProfileCard > .trueIgnore-profile-overlay {
  align-items: center;
  padding: 16px;
}
.trueIgnore-profile-overlay-card {
  position: sticky;
  top: 120px;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  max-width: 340px;
  padding: 16px 20px;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.86);
  border: 1px solid rgba(148, 163, 184, 0.34);
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.48);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: #f8fafc;
  text-align: center;
}
.trueIgnore-profile-overlay-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: rgba(61, 171, 225, 0.16);
  border: 1px solid rgba(61, 171, 225, 0.4);
  color: #3dabe1;
}
.trueIgnore-profile-overlay-title {
  font-size: 14px;
  font-weight: 700;
  color: #f8fafc;
}
.trueIgnore-profile-overlay-sub {
  font-size: 12px;
  line-height: 1.4;
  color: #94a3b8;
}
.trueIgnore-profile-reveal-btn {
  margin-top: 4px;
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid rgba(61, 171, 225, 0.55);
  background: rgba(61, 171, 225, 0.18);
  color: #e0f2fe;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}
.trueIgnore-profile-reveal-btn:hover {
  background: rgba(61, 171, 225, 0.3);
  border-color: #3dabe1;
}
html.exbo-qr-themed:not(.exbo-qr-sandbox) .UserPage.trueIgnore-stripProfile .UserCard.fp-profile-customized,
html.exbo-qr-themed .UserCard.fp-profile-customized.trueIgnore-stripProfile,
html .UserPage.trueIgnore-stripProfile .UserHero,
html .UserPage.trueIgnore-stripProfile .UserCard,
html .UserCard.trueIgnore-stripProfile {
  background-image: none !important;
  background: var(--hero-bg, var(--body-bg, #161a23)) !important;
  background-color: var(--hero-bg, var(--body-bg, #161a23)) !important;
  color: var(--hero-color, var(--text-color, #e2e8f0)) !important;
  --fp-prof-bg-img: none !important;
}
html .trueIgnore-stripProfile .UserCard-profile,
html .trueIgnore-stripProfile .UserCard-identity,
html .trueIgnore-stripProfile .UserCard-name,
html .trueIgnore-stripProfile .username,
html .trueIgnore-stripProfile .UserCard-info,
html .trueIgnore-stripProfile .UserCard-lastSeen {
  color: var(--hero-color, var(--text-color, #e2e8f0)) !important;
}
html .trueIgnore-stripProfile .fp-profile-bg-layer,
html .trueIgnore-stripProfile .fp-profile-banner,
html .trueIgnore-stripProfile .UserCard-background,
html .trueIgnore-stripProfile .Hero-background,
html .trueIgnore-stripProfile .UserHero-banner,
html .trueIgnore-stripProfile .Hero-banner,
html .trueIgnore-stripProfile .UserCard-banner,
html .trueIgnore-stripProfile .ProfileCover,
html .trueIgnore-stripProfile .UserCard-avatar,
html .trueIgnore-stripProfile .UserCard .Avatar,
html .trueIgnore-stripProfile .fp-av-clip,
html .trueIgnore-stripProfile .fp-profile-custom-avatar,
html .trueIgnore-stripProfile .fp-profile-avatar-frame,
html .trueIgnore-stripProfile .UserBio,
html .trueIgnore-stripProfile .item-bio,
html .trueIgnore-stripProfile .fp-profile-status-row,
html .trueIgnore-stripProfile .fp-profile-links-bar,
html .trueIgnore-stripProfile .fp-profile-bio-warn,
html .trueIgnore-stripProfile .item-best-answer,
html .trueIgnore-stripProfile .item-best-answer-count,
html .trueIgnore-stripProfile .item-bestAnswerCount,
html .trueIgnore-stripProfile .item-likes,
html .trueIgnore-stripProfile .item-likes-received,
html .trueIgnore-stripProfile .item-likesReceived,
html .trueIgnore-stripProfile .item-reactions,
html .trueIgnore-stripProfile .item-reactions-received,
html .trueIgnore-stripProfile .item-reactionsReceived,
html .trueIgnore-stripProfile .item-private-discussions,
html .trueIgnore-stripProfile .item-privateDiscussions,
html .trueIgnore-stripProfile .item-byobu,
html .trueIgnore-stripProfile .item-mentions,
html .trueIgnore-stripProfile .item-lastSeen,
html .trueIgnore-stripProfile .UserCard-lastSeen,
html .trueIgnore-stripProfile .PostsUserPage,
html .trueIgnore-stripProfile .DiscussionsUserPage {
  display: none !important;
}
`;

export const TRUE_IGNORE_CSS = `${TRUE_IGNORE_BASE_CSS}\n${TRUE_IGNORE_PANEL_CSS}`;
