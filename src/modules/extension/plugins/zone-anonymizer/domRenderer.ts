import { getGearIconUrl } from './catalog';
import { hashZoneIdentity } from './callsigns';
import type { ZaPersona } from './types';

export const ATTR_NODE = 'data-fpp-plugin-node';
export const NODE_TAG = 'zone-anonymizer';

export const maskedZaText = new WeakMap<Text, { original: string; rendered: string }>();
const maskedZaAttributes = new WeakMap<Element, Map<string, { original: string; rendered: string }>>();

function getLeafTextTarget(el: HTMLElement | null): Text | null {
  return (Array.from(el?.childNodes || []).find(
    (node) => node.nodeType === Node.TEXT_NODE && Boolean(node.nodeValue?.trim())
  ) as Text | undefined) || null;
}

export function getRawTargetText(el: HTMLElement | null): string {
  const node = getLeafTextTarget(el);
  const saved = node ? maskedZaText.get(node) : undefined;
  if (saved && node && node.nodeValue === saved.rendered) return saved.original;
  return node?.nodeValue ?? el?.textContent ?? '';
}

export function restoreTextEl(el: HTMLElement): void {
  const node = getLeafTextTarget(el);
  const saved = node ? maskedZaText.get(node) : undefined;
  if (saved && node) {
    if (node.nodeValue === saved.rendered) node.nodeValue = saved.original;
    maskedZaText.delete(node);
  }
  el.removeAttribute('data-fp-za-orig');
}

export function applyTextEl(el: HTMLElement, original: string, rendered: string): void {
  const node = getLeafTextTarget(el);
  if (!node || original === rendered) return;
  if (node.nodeValue !== rendered) {
    maskedZaText.set(node, { original, rendered });
    node.nodeValue = rendered;
  }
  if (!el.hasAttribute('data-fp-za-orig')) el.setAttribute('data-fp-za-orig', '');
}

export function getZaAttribute(el: Element, name: string): string | null {
  const value = el.getAttribute(name);
  const saved = maskedZaAttributes.get(el)?.get(name);
  return saved && value === saved.rendered ? saved.original : value;
}

export function maskZaAttribute(el: Element, name: string, original: string, rendered: string): void {
  if (original === rendered || el.getAttribute(name) === rendered) return;
  let attributes = maskedZaAttributes.get(el);
  if (!attributes) {
    attributes = new Map();
    maskedZaAttributes.set(el, attributes);
    el.setAttribute('data-fp-za-attributes', '');
  }
  attributes.set(name, { original, rendered });
  el.setAttribute(name, rendered);
}

export function restoreZaAttributes(el: Element): void {
  for (const [name, saved] of maskedZaAttributes.get(el) || []) {
    if (el.getAttribute(name) === saved.rendered) el.setAttribute(name, saved.original);
  }
  maskedZaAttributes.delete(el);
  el.removeAttribute('data-fp-za-attributes');
}

export function restoreAvatarWrap(postUserScope: HTMLElement): void {
  postUserScope.classList.remove('fp-za-has-avatar');
  postUserScope.removeAttribute('data-fp-za-av-nonce');
  postUserScope.querySelectorAll('.fp-za-avatar-wrap').forEach((w) => w.remove());
}

export function findOriginalAvatarNode(postUserScope: HTMLElement): HTMLElement | null {
  const candidates = postUserScope.querySelectorAll<HTMLElement>('.PostUser-avatar, .Avatar, .exbo-avatar, .fp-tp-avatar');
  for (let i = 0; i < candidates.length; i++) {
    const el = candidates[i];
    if (
      el.classList.contains('fp-za-avatar-wrap') ||
      el.classList.contains('fp-post-avatar-host') ||
      el.classList.contains('fp-post-avatar-img') ||
      el.classList.contains('fp-post-avatar-native-freeze')
    ) {
      continue;
    }
    return el;
  }
  return null;
}

export function applyAvatarWrap(
  postUserScope: HTMLElement,
  origAv: HTMLElement,
  persona: ZaPersona,
): void {
  const sig = String(hashZoneIdentity(persona.origKey));
  const existing = postUserScope.querySelector('.fp-za-avatar-wrap') as HTMLElement | null;
  if (existing && postUserScope.getAttribute('data-fp-za-av-nonce') === sig) {
    if (!postUserScope.classList.contains('fp-za-has-avatar')) {
      postUserScope.classList.add('fp-za-has-avatar');
    }
    return;
  }

  const visibleRef =
    existing || (postUserScope.querySelector('.fp-post-avatar-host') as HTMLElement | null) || origAv;
  const rect = visibleRef.getBoundingClientRect();
  const cs = window.getComputedStyle(visibleRef);
  const wPx = rect.width >= 16 ? Math.round(rect.width) : parseFloat(cs.width) || 64;
  const hPx = rect.height >= 16 ? Math.round(rect.height) : parseFloat(cs.height) || 64;
  existing?.remove();

  postUserScope.classList.add('fp-za-has-avatar');
  postUserScope.setAttribute('data-fp-za-av-nonce', sig);

  const baseCls = (origAv.className || 'Avatar PostUser-avatar')
    .replace(/\bfp-[^\s]+/g, '')
    .trim();

  const wrap = document.createElement('span');
  wrap.className = (baseCls ? baseCls + ' ' : 'Avatar PostUser-avatar ') + 'fp-za-avatar-wrap';
  wrap.setAttribute(ATTR_NODE, NODE_TAG);
  wrap.title = persona.fakeName + ' · ' + persona.faction.name;
  wrap.style.width = wPx + 'px';
  wrap.style.height = hPx + 'px';

  const img = document.createElement('img');
  img.className = 'fp-za-avatar-img';
  img.src = persona.avatarDataUrl;
  img.alt = persona.faction.name;
  wrap.appendChild(img);

  origAv.insertAdjacentElement('afterend', wrap);
}

export function buildSignatureEl(persona: ZaPersona, sigKey: string): HTMLElement {
  const gear = persona.gear!;
  const isLegend = gear.rarity === 'RANK_LEGEND';
  const root = document.createElement('div');
  root.className = 'fp-za-sig ' + (isLegend ? 'is-legend' : 'is-master');
  root.setAttribute(ATTR_NODE, NODE_TAG);
  root.setAttribute('data-fp-za-sig-key', sigKey);

  const iconBox = document.createElement('div');
  iconBox.className = 'fp-za-sig-icon-box';

  const iconUrl = getGearIconUrl(gear.iconPath);
  if (iconUrl) {
    const img = document.createElement('img');
    img.className = 'fp-za-sig-icon';
    img.src = iconUrl;
    img.alt = gear.name;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => {
      img.remove();
      iconBox.textContent = isLegend ? '★' : '◆';
    });
    iconBox.appendChild(img);
  } else {
    iconBox.textContent = isLegend ? '★' : '◆';
  }

  const info = document.createElement('div');
  info.className = 'fp-za-sig-info';

  const top = document.createElement('div');
  top.className = 'fp-za-sig-top';

  const rarity = document.createElement('span');
  rarity.className = 'fp-za-sig-rarity';
  rarity.textContent = isLegend ? 'Легендарное' : 'Мастерское';

  const itemName = document.createElement('span');
  itemName.className = 'fp-za-sig-name';
  itemName.textContent = gear.name;

  top.append(rarity, itemName);

  const quote = document.createElement('div');
  quote.className = 'fp-za-sig-quote';
  quote.textContent = '«' + (persona.quote || '') + '»';

  info.append(top, quote);
  root.append(iconBox, info);
  return root;
}
