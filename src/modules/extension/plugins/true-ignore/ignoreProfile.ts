import { TI_CLASSES } from './constants';
import { FirstText, GetExtensionUserNickname } from './describe';
import { buildIgnoredMatcher, extractSlugFromHref, matchesNameOrHref } from './matcher';

const OVERLAY_CLASS = 'trueIgnore-profile-overlay';
const EYE_OFF_ICON =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

export function getProfileRouteSlug(): string {
  return extractSlugFromHref(location.pathname);
}

export function clearProfileBlurDom(): void {
  document.querySelectorAll(`.${TI_CLASSES.BlurredProfile}`).forEach((el) => {
    el.classList.remove(TI_CLASSES.BlurredProfile);
  });
  document.querySelectorAll(`.${TI_CLASSES.BlurredProfileCard}`).forEach((el) => {
    el.classList.remove(TI_CLASSES.BlurredProfileCard);
  });
  document.querySelectorAll(`.${TI_CLASSES.StripProfile}`).forEach((el) => {
    el.classList.remove(TI_CLASSES.StripProfile);
  });
  document.querySelectorAll<HTMLElement>('[data-true-ignore-orig-badge]').forEach((el) => {
    el.textContent = el.dataset.trueIgnoreOrigBadge || '';
    delete el.dataset.trueIgnoreOrigBadge;
  });
  document.querySelectorAll<HTMLElement>('[data-true-ignore-profile-hidden]').forEach((el) => {
    el.classList.remove(TI_CLASSES.HideNode);
    delete el.dataset.trueIgnoreProfileHidden;
  });
  document.querySelectorAll(`.${OVERLAY_CLASS}`).forEach((el) => {
    el.remove();
  });
  document.querySelectorAll<HTMLElement>('[data-true-ignore-revealed]').forEach((el) => {
    delete el.dataset.trueIgnoreRevealed;
  });
}

function syncProfileCounters(userPage: Element, zeroOut: boolean): void {
  const badges = userPage.querySelectorAll<HTMLElement>(
    '.item-posts .Button-badge, .item-discussions .Button-badge, .item-posts .badge, .item-discussions .badge, .item-posts .Badge, .item-discussions .Badge',
  );
  badges.forEach((badge) => {
    if (zeroOut) {
      if (badge.textContent?.trim() !== '0') {
        badge.dataset.trueIgnoreOrigBadge = badge.textContent || '';
        badge.textContent = '0';
      }
      return;
    }
    if (badge.dataset.trueIgnoreOrigBadge !== undefined) {
      badge.textContent = badge.dataset.trueIgnoreOrigBadge;
      delete badge.dataset.trueIgnoreOrigBadge;
    }
  });
}

function toggleProfileHiddenNode(el: HTMLElement, hide: boolean): void {
  if (hide) {
    el.classList.add(TI_CLASSES.HideNode);
    el.dataset.trueIgnoreProfileHidden = '1';
  } else if (el.dataset.trueIgnoreProfileHidden) {
    el.classList.remove(TI_CLASSES.HideNode);
    delete el.dataset.trueIgnoreProfileHidden;
  }
}

function syncProfileExtraSections(root: Element, strip: boolean): void {
  root.querySelectorAll<HTMLElement>('.UserCard-info > li, .UserCard-info > div').forEach((item) => {
    const cls = item.className || '';
    const text = (item.textContent || '').replace(/\s+/g, ' ').trim();
    const isExtraStat =
      /best[-_]?answer|likes|reactions|last[-_]?seen/i.test(cls) ||
      Boolean(item.querySelector('.UserCard-lastSeen, .fa-clock')) ||
      /(?:лучш\w*\s+ответ|одобрени|симпати|реакци|минут\w*\s+назад|час\w*\s+назад|дн\w*\s+назад|в\s+сети|онлайн|best\s*answer|likes?\s*received|reactions?\s*received)/i.test(
        text,
      );
    if (isExtraStat) toggleProfileHiddenNode(item, strip);
  });

  root.querySelectorAll<HTMLElement>('.UserPage-nav li, .sideNav li').forEach((li) => {
    const cls = li.className || '';
    if (/\bitem-(?:posts|discussions)\b/.test(cls)) return;
    const href = li.querySelector('a')?.getAttribute('href') || '';
    const label = (li.textContent || '').replace(/\s+/g, ' ').trim();
    const isHiddenTab =
      /likes|reactions|private[-_]?discussions|byobu|mentions/i.test(cls) ||
      /\/(?:likes|reactions|private-discussions|byobu|mentions)(?:[/?#]|$)/i.test(href) ||
      /^(?:симпатии|переписки|упоминания|likes|reactions|private\s*discussions|mentions)\b/i.test(label);
    if (isHiddenTab) toggleProfileHiddenNode(li, strip);
  });
}

function removeOverlayFrom(host: Element): void {
  Array.from(host.children).forEach((child) => {
    if (child.classList.contains(OVERLAY_CLASS)) child.remove();
  });
}

function ensureOverlay(host: Element, displayTarget: string, onReveal: () => void): void {
  const existing = Array.from(host.children).find((c): c is HTMLElement => c.classList.contains(OVERLAY_CLASS));
  if (existing && existing.dataset.target === displayTarget) return;
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.className = OVERLAY_CLASS;
  overlay.dataset.target = displayTarget;
  overlay.setAttribute('data-fpp-plugin-node', 'true-ignore');

  const card = document.createElement('div');
  card.className = 'trueIgnore-profile-overlay-card';

  const icon = document.createElement('div');
  icon.className = 'trueIgnore-profile-overlay-icon';
  icon.innerHTML = EYE_OFF_ICON;

  const title = document.createElement('div');
  title.className = 'trueIgnore-profile-overlay-title';
  title.textContent = 'Профиль скрыт';

  const sub = document.createElement('div');
  sub.className = 'trueIgnore-profile-overlay-sub';
  sub.textContent = 'Пользователь находится в чёрном списке True Ignore';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'trueIgnore-profile-reveal-btn';
  btn.textContent = 'Показать профиль';
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onReveal();
  });

  card.appendChild(icon);
  card.appendChild(title);
  card.appendChild(sub);
  card.appendChild(btn);
  overlay.appendChild(card);
  host.appendChild(overlay);
}

export function syncIgnoredProfileBlur(
  ignoredUsers: string[],
  options: { blurEnabled: boolean; stripEnabled: boolean },
  onRefresh: () => void,
): { profileSlug: string; blurred: boolean } {
  const { blurEnabled, stripEnabled } = options;
  const urlSlug = getProfileRouteSlug();
  const userPage = document.querySelector<HTMLElement>('.UserPage');
  const matcher = buildIgnoredMatcher(ignoredUsers);
  const ownNickname = GetExtensionUserNickname().toLowerCase();

  document.querySelectorAll('.UserCard--popover').forEach((pop) => {
    if ((!blurEnabled && !stripEnabled) || ignoredUsers.length === 0) {
      pop.classList.remove(TI_CLASSES.BlurredProfileCard, TI_CLASSES.StripProfile);
      syncProfileExtraSections(pop, false);
      return;
    }
    const popName = FirstText(pop, ['.UserCard-identity .username', '.UserCard-name .username', '.username']);
    const popHref = pop.querySelector('a[href*="/u/"]')?.getAttribute('href') || null;
    if (ownNickname && popName && ownNickname === popName.toLowerCase()) {
      pop.classList.remove(TI_CLASSES.BlurredProfileCard, TI_CLASSES.StripProfile);
      syncProfileExtraSections(pop, false);
      return;
    }
    const popIgnored = matchesNameOrHref(matcher, popName, popHref);
    pop.classList.toggle(TI_CLASSES.BlurredProfileCard, blurEnabled && popIgnored);
    pop.classList.toggle(TI_CLASSES.StripProfile, stripEnabled && popIgnored);
    syncProfileExtraSections(pop, stripEnabled && popIgnored);
  });

  if (!userPage) {
    return { profileSlug: urlSlug, blurred: false };
  }

  const card = userPage.querySelector<HTMLElement>('.UserCard--profile, .UserCard:not(.UserCard--popover)');
  const cardAttr = card?.getAttribute('data-fp-profile-username') || '';
  const domName = FirstText(userPage, ['.UserCard-identity .username', '.UserCard-name .username', '.UserCard .username']);
  const domHref =
    userPage.querySelector('.UserCard a[href*="/u/"], .UserCard-identity a[href*="/u/"]')?.getAttribute('href') || null;

  const targetKey = (domName || cardAttr || urlSlug || '').replace(/^@+/, '').trim().toLowerCase();
  const prevTargetKey = userPage.dataset.trueIgnoreTarget || '';
  if (targetKey && prevTargetKey !== targetKey) {
    userPage.dataset.trueIgnoreTarget = targetKey;
    delete userPage.dataset.trueIgnoreRevealed;
  }

  const isOwn = Boolean(
    ownNickname &&
      ((domName && domName.toLowerCase() === ownNickname) ||
        (cardAttr && cardAttr.toLowerCase() === ownNickname) ||
        (urlSlug && urlSlug.toLowerCase() === ownNickname)),
  );

  const isIgnored =
    !isOwn &&
    ignoredUsers.length > 0 &&
    (matchesNameOrHref(matcher, domName, domHref) ||
      matchesNameOrHref(matcher, cardAttr, null) ||
      matchesNameOrHref(matcher, urlSlug, location.pathname) ||
      (/^\d+$/.test(urlSlug) && matcher.ids.has(urlSlug)) ||
      Boolean(userPage.querySelector('.UserCard .item-user-discussion-ignored')));

  const shouldStrip = isIgnored && stripEnabled;
  userPage.classList.toggle(TI_CLASSES.StripProfile, shouldStrip);
  if (card) card.classList.toggle(TI_CLASSES.StripProfile, shouldStrip);
  syncProfileCounters(userPage, shouldStrip);
  syncProfileExtraSections(userPage, shouldStrip);

  const isRevealed = Boolean(targetKey && userPage.dataset.trueIgnoreRevealed === targetKey);
  const isSandbox = Boolean(userPage.closest('.exbo-forum-canvas'));
  const overlayHost = isSandbox && card ? card : userPage;

  if (!isIgnored || !blurEnabled || isRevealed) {
    userPage.classList.remove(TI_CLASSES.BlurredProfile);
    if (card) card.classList.remove(TI_CLASSES.BlurredProfileCard);
    removeOverlayFrom(userPage);
    if (card) removeOverlayFrom(card);
    return { profileSlug: urlSlug, blurred: false };
  }

  if (isSandbox && card) {
    userPage.classList.remove(TI_CLASSES.BlurredProfile);
    removeOverlayFrom(userPage);
    card.classList.add(TI_CLASSES.BlurredProfileCard);
  } else {
    if (card) {
      card.classList.remove(TI_CLASSES.BlurredProfileCard);
      removeOverlayFrom(card);
    }
    userPage.classList.add(TI_CLASSES.BlurredProfile);
  }

  ensureOverlay(overlayHost, targetKey || 'ignored', () => {
    if (targetKey) userPage.dataset.trueIgnoreRevealed = targetKey;
    onRefresh();
  });

  return { profileSlug: urlSlug, blurred: true };
}
