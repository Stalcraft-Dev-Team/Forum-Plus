import type { ReactionCatalogItem } from './catalog';
import { findPostItemElementById, syncProfilePostRefState } from './profilePosts';

export const EXTENSION_VERSION = '1.1.0';
export const DEFAULT_QUICK_REPLY_TEXT = '@"ZIV"#4 при-и-и-и-вет!!!';
// Former default texts. Settings store the whole object, so a user who never edited the text has
// the old default saved: it is replaced by the current default instead of being kept forever.
const LEGACY_QUICK_REPLY_TEXTS = new Set(['@ZIV при-и-и-и-вет!!!', '@"kravv285"#1459207 дроноеб']);
export const DEFAULT_REACTION_ID = '35';
export const DEFAULT_FAVORITE_IDS = [DEFAULT_REACTION_ID, '89', '33', '34'];

export type ActivationMode = 'button' | 'dblclick' | 'both';

export interface QrSettings {
  enabled: boolean;
  reactionId: string;
  favoriteReactionIds: string[];
  activationMode: ActivationMode;
  showCounter: boolean;
  hotkey: string;
  showQuickReplyButton: boolean;
  quickReplyText: string;
}

export interface DailyCounter {
  date: string;
  count: number;
}

export interface PostDescriptor {
  postId: string;
  itemEl: HTMLElement;
  postEl: HTMLElement;
}

export interface PostModelState {
  exists: boolean;
  isComment: boolean;
  canReact: boolean;
  canReply?: boolean;
  isOwn?: boolean;
  userReaction: string | null;
}

export const DEFAULT_SETTINGS: QrSettings = {
  enabled: true,
  reactionId: DEFAULT_REACTION_ID,
  favoriteReactionIds: DEFAULT_FAVORITE_IDS.slice(),
  activationMode: 'both',
  showCounter: true,
  hotkey: '',
  showQuickReplyButton: true,
  quickReplyText: DEFAULT_QUICK_REPLY_TEXT,
};

const VALID_MODES = new Set<string>(['button', 'dblclick', 'both']);

export const INTERACTIVE_SELECTOR = [
  'a', 'button', 'input', 'textarea', 'select', 'option', 'label',
  'summary', 'details', 'video', 'audio', '[role="button"]', '[role="link"]',
  '[role="menuitem"]', '[contenteditable="true"]', '[data-reaction]', '.Avatar',
  '.Reactions', '.CommentPost--Reactions', '.Reactions--react', '.Dropdown-menu',
  '.Post-actions', '.Post-header', '.Post-footer', '.Post-mentionedBy',
  '.Post-mentionedBy-preview', '.PostMention', '.UserMention', '.GroupMention',
  '.FoFUpload--Upl-Image-Preview', '.ReplyPlaceholder', '.exbo-qr-group',
  '.exbo-qr-btn', '.exbo-qr-fav-toggle', '.exbo-qr-fav-menu',
  '.exbo-qr-reply-btn', '.exbo-qr-status', '.exbo-qr-toast',
  '.fp-qr-reactions-quick', '.fp-qr-quick-item', '.fp-qr-quick-settings', '.fp-qr-quick-empty',
].join(', ');

const MODIFIER_CODES = new Set([
  'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight',
  'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight',
]);
const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta']);

export function normalizeHotkeyString(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const parts = raw.trim().split('+').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return '';
  const keyCode = parts[parts.length - 1];
  if (!keyCode || MODIFIER_CODES.has(keyCode) || MODIFIER_KEYS.has(keyCode)) return '';
  const mods = new Set(parts.slice(0, -1));
  const ordered: string[] = [];
  if (mods.has('Ctrl')) ordered.push('Ctrl');
  if (mods.has('Alt')) ordered.push('Alt');
  if (mods.has('Shift')) ordered.push('Shift');
  if (mods.has('Meta')) ordered.push('Meta');
  ordered.push(keyCode);
  return ordered.join('+');
}

export function normalizeFavoriteIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return DEFAULT_FAVORITE_IDS.slice();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of raw) {
    if (v == null) continue;
    const id = String(v).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function normalizeSettings(raw: unknown): QrSettings {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_SETTINGS.enabled,
    reactionId: input.reactionId != null && String(input.reactionId).trim() !== ''
      ? String(input.reactionId).trim()
      : DEFAULT_SETTINGS.reactionId,
    favoriteReactionIds: normalizeFavoriteIds(input.favoriteReactionIds),
    activationMode: typeof input.activationMode === 'string' && VALID_MODES.has(input.activationMode)
      ? (input.activationMode as ActivationMode)
      : DEFAULT_SETTINGS.activationMode,
    showCounter: typeof input.showCounter === 'boolean' ? input.showCounter : DEFAULT_SETTINGS.showCounter,
    hotkey: normalizeHotkeyString(input.hotkey),
    showQuickReplyButton: typeof input.showQuickReplyButton === 'boolean'
      ? input.showQuickReplyButton
      : DEFAULT_SETTINGS.showQuickReplyButton,
    quickReplyText:
      typeof input.quickReplyText === 'string' &&
      input.quickReplyText.trim() !== '' &&
      !LEGACY_QUICK_REPLY_TEXTS.has(input.quickReplyText)
        ? input.quickReplyText
        : DEFAULT_SETTINGS.quickReplyText,
  };
}

export function getLocalDateKey(date?: Date): string {
  const d = date instanceof Date ? date : new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export function normalizeDailyCounter(raw: unknown, dateKey?: string): DailyCounter {
  const targetDate = typeof dateKey === 'string' && dateKey ? dateKey : getLocalDateKey();
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!obj || obj.date !== targetDate) return { date: targetDate, count: 0 };
  const count = typeof obj.count === 'number' && Number.isFinite(obj.count) && obj.count >= 0
    ? Math.floor(obj.count)
    : 0;
  return { date: targetDate, count };
}

export function sortReactionsWithFavorites(catalogList: ReactionCatalogItem[], favoriteIds: string[]): ReactionCatalogItem[] {
  const list = Array.isArray(catalogList) ? catalogList : [];
  const favSet = new Set(normalizeFavoriteIds(favoriteIds));
  if (favSet.size === 0) return list.slice();
  const favItems: ReactionCatalogItem[] = [];
  const restItems: ReactionCatalogItem[] = [];
  for (const item of list) {
    if (!item || item.id == null) continue;
    if (favSet.has(String(item.id))) favItems.push(item);
    else restItems.push(item);
  }
  return favItems.concat(restItems);
}

export function extractPostDescriptor(node: EventTarget | null): PostDescriptor | null {
  const rawNode = node as Node | null;
  const el = (rawNode && rawNode.nodeType === 3 ? rawNode.parentElement : rawNode) as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return null;
  const itemEl = el.closest<HTMLElement>('.PostStream-item, .PostsUserPage-list > li');
  if (!itemEl || itemEl.querySelector('.ReplyPlaceholder') || itemEl.querySelector('.EventPost')) return null;
  const isStreamItem = itemEl.classList.contains('PostStream-item');
  if (isStreamItem) {
    const dtype = itemEl.getAttribute('data-type');
    if (dtype && dtype !== 'comment') return null;
    if (!dtype && !itemEl.querySelector('.CommentPost')) return null;
  } else {
    syncProfilePostRefState(itemEl);
    if (!itemEl.querySelector('.CommentPost')) return null;
  }
  const postId = itemEl.getAttribute('data-id') || (isStreamItem ? null : itemEl.dataset.fpPostId || null);
  if (!postId || !/^\d+$/.test(postId)) return null;
  const postEl = itemEl.querySelector<HTMLElement>('.CommentPost.Post') || itemEl.querySelector<HTMLElement>('.Post');
  if (!postEl || postEl.classList.contains('ReplyPlaceholder') || postEl.classList.contains('EventPost')) return null;
  return { postId, itemEl, postEl };
}

export function resolveButtonPostDescriptor(btn: HTMLElement): PostDescriptor | null {
  const direct = extractPostDescriptor(btn);
  if (direct) return direct;
  const pid = btn.dataset.postId;
  if (!pid || !/^\d+$/.test(pid)) return null;
  const item = findPostItemElementById(pid);
  return item ? extractPostDescriptor(item) : null;
}

export function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!target) return true;
  const node = target as Node;
  const el = (node.nodeType === 3 ? node.parentElement : node) as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return true;
  return Boolean(el.closest(INTERACTIVE_SELECTOR));
}

export function isDoubleClickOnPostContent(target: EventTarget | null): boolean {
  if (!target) return false;
  const node = target as Node;
  const el = (node.nodeType === 3 ? node.parentElement : node) as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return false;
  if (!el.closest('.Post-body') && !el.closest('.CommentPost.Post')) return false;
  return !isInteractiveTarget(el);
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target) return false;
  const node = target as Node;
  const el = (node.nodeType === 3 ? node.parentElement : node) as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName ? el.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) return true;
  return Boolean(typeof el.closest === 'function' && el.closest('[contenteditable="true"], .TextEditor'));
}

export function formatHotkeyFromEvent(event: KeyboardEvent): string {
  if (!event) return '';
  const code = event.code || '';
  const key = event.key || '';
  if ((!code && !key) || MODIFIER_CODES.has(code) || MODIFIER_KEYS.has(key)) return '';
  const token = code || (key.length === 1 ? 'Key' + key.toUpperCase() : key);
  const parts: string[] = [];
  if (event.ctrlKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  if (event.metaKey) parts.push('Meta');
  parts.push(token);
  return normalizeHotkeyString(parts.join('+'));
}

export function matchesHotkey(event: KeyboardEvent, hotkeyStr: string): boolean {
  const normalized = normalizeHotkeyString(hotkeyStr);
  if (!normalized || !event || event.repeat || isEditableElement(event.target)) return false;
  const pressed = formatHotkeyFromEvent(event);
  return pressed !== '' && pressed === normalized;
}

export function formatHotkeyLabel(hotkeyStr: string): string {
  const normalized = normalizeHotkeyString(hotkeyStr);
  if (!normalized) return 'Не назначен';
  return normalized.split('+').map((part) => {
    if (part.startsWith('Key') && part.length === 4) return part.slice(3);
    if (part.startsWith('Digit') && part.length === 6) return part.slice(5);
    return part;
  }).join(' + ');
}

export function shouldIncrementCounter(
  res: { ok?: boolean; targetReactionId?: unknown; prevReactionId?: unknown; nextReactionId?: unknown } | null
): boolean {
  if (!res || res.ok !== true) return false;
  const target = res.targetReactionId != null ? String(res.targetReactionId) : null;
  const prev = res.prevReactionId != null ? String(res.prevReactionId) : null;
  const next = res.nextReactionId != null ? String(res.nextReactionId) : null;
  return Boolean(target && next === target && prev !== target);
}

export function shouldShowQuickReactionButton(s: QrSettings, m: PostModelState): boolean {
  if (!s?.enabled) return false;
  if (s.activationMode !== 'button' && s.activationMode !== 'both') return false;
  if (!m?.exists || !m.isComment || m.isOwn) return false;
  return true;
}

export function shouldShowQuickReplyButton(s: QrSettings, m: PostModelState, hasNativeReplyAction: boolean): boolean {
  if (!s?.enabled || !s.showQuickReplyButton) return false;
  if (!m?.exists || !m.isComment || m.isOwn || m.canReply === false) return false;
  return hasNativeReplyAction !== false;
}

export function formatReactionLabel(r: Partial<ReactionCatalogItem> | null | undefined): string {
  if (!r) return 'Реакция';
  return r.display || r.identifier || ('ID ' + r.id);
}
