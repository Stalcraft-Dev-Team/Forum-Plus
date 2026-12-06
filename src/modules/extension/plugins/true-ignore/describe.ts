import { getRawTargetText, getZaAttribute } from '../zone-anonymizer/domRenderer';

export function FirstText(root: Element, selectors: string[]): string {
  for (const selector of selectors) {
    const found = root.querySelector(selector);
    if (found === null) continue;
    for (const candidate of [
      found.hasAttribute('data-fp-za-orig') ? getRawTargetText(found as HTMLElement) : found.textContent,
      getZaAttribute(found, 'title'),
      found.getAttribute('alt'),
    ]) {
      const text = (candidate || '').replace(/\s+/g, ' ').trim();
      if (text.length > 0) return text;
    }
  }
  return '';
}

export function Shorten(text: string, max = 80): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function GetDiscussionAuthor(li: Element): string {
  const authorLink = li.querySelector('.DiscussionListItem-author');
  if (authorLink === null) return '';

  for (const attribute of ['aria-label', 'data-original-title', 'title']) {
    const value = (getZaAttribute(authorLink, attribute) || '').replace(/\s+/g, ' ').trim();
    if (value.length === 0) continue;
    const verb = value.search(/\s+(создал|опубликовал|created|posted)/i);
    return verb > 0 ? value.slice(0, verb) : value;
  }

  return '';
}

export function DescribeDiscussion(li: Element): string {
  const title = Shorten(FirstText(li, ['.DiscussionListItem-title', 'h3', 'a[href*="/d/"]']));
  const author = GetDiscussionAuthor(li);
  const id = (li as HTMLElement).dataset?.id;

  const parts: string[] = [title || '(без заголовка)', `автор: ${author || '(не определён)'}`];
  if (id) parts.push(`id ${id}`);
  return parts.join(' | ');
}

export function DescribePost(div: HTMLElement): string {
  const nickname = GetMessageCreatorNickname(div) || '(ник не определён)';
  const number = div.dataset?.number;
  const id = div.dataset?.id;

  const parts: string[] = [`автор: ${nickname}`];
  if (number) parts.push(`сообщение №${number}`);
  if (id) parts.push(`id ${id}`);
  return parts.join(' | ');
}

export function GetMessageCreatorNickname(div: HTMLElement): string {
  const visible = FirstText(div, ['.PostUser-name .username', '.PostUser .username']);
  if (visible.length > 0) return visible;

  const postUserDiv = div.querySelector('.PostUser');
  const a = postUserDiv?.getElementsByTagName('a')[0];
  return (a?.href || '/u/').split('/u/')[1] || '';
}

export function GetExtensionUserNickname(): string {
  const header = document.querySelector('.Header-secondary');
  if (!header) return '';
  return FirstText(header, [
    '.item-session .username',
    '.SessionDropdown .username',
    '.username',
  ]);
}
