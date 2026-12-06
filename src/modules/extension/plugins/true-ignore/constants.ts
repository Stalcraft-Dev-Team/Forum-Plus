export const PAGE_ELEMENT_TIMEOUT = 60000;
export const OPTIONAL_ELEMENT_TIMEOUT = 10000;

export const LEGACY_STORAGE_KEYS = [
  'hideDiscussions',
  'hideMessages',
  'hideNotifications',
] as const;

export const KEY_SETTINGS = 'settings';
export const KEY_MANUAL_USERS = 'manualIgnoredUsers';
export const KEY_FORUM_IGNORE = 'forumIgnoreSnapshot';
export const FORUM_IGNORE_EVENT = 'fpp-ti:ignore-changed';

export const TI_CLASSES = {
  HasEvent: 'trueIgnore-hasEvent',
  HideElement: 'trueIgnore-hideElement',
  HideNode: 'trueIgnore-hideNode',
  TrimmedReplies: 'trueIgnore-trimmedReplies',
  HiddenUser: 'trueIgnore-hiddenUser',
  HiddenNotification: 'trueIgnore-hiddenNotification',
  BlurredProfile: 'trueIgnore-blurredProfile',
  BlurredProfileCard: 'trueIgnore-blurredProfileCard',
  StripProfile: 'trueIgnore-stripProfile',
} as const;

export interface TrueIgnoreSettings {
  hideDiscussions: boolean;
  hideMessages: boolean;
  hideNotifications: boolean;
  ignoredReactionNotifications: string[];
  blurIgnoredProfiles: boolean;
  stripIgnoredProfiles: boolean;
}

export const DEFAULT_SETTINGS: TrueIgnoreSettings = {
  hideDiscussions: true,
  hideMessages: true,
  hideNotifications: true,
  ignoredReactionNotifications: [],
  blurIgnoredProfiles: true,
  stripIgnoredProfiles: true,
};

export function normalizeIgnoredReactionKeys(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.filter((value): value is string => typeof value === 'string' && /^[^:\s]+:.{1,160}$/.test(value))));
}

export function getNotificationReactionKey(reaction: { type?: string | null; identifier?: string | null }): string {
  return String(reaction.type || 'emoji').trim() + ':' + String(reaction.identifier || '').trim();
}

export function normalizeTrueIgnoreSettings(raw: unknown): TrueIgnoreSettings {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const boolOr = (k: 'hideDiscussions' | 'hideMessages' | 'hideNotifications' | 'blurIgnoredProfiles' | 'stripIgnoredProfiles', fallback: boolean): boolean =>
    typeof src[k] === 'boolean' ? (src[k] as boolean) : fallback;
  return {
    hideDiscussions: boolOr('hideDiscussions', DEFAULT_SETTINGS.hideDiscussions),
    hideMessages: boolOr('hideMessages', DEFAULT_SETTINGS.hideMessages),
    hideNotifications: boolOr('hideNotifications', DEFAULT_SETTINGS.hideNotifications),
    ignoredReactionNotifications: normalizeIgnoredReactionKeys(src.ignoredReactionNotifications),
    blurIgnoredProfiles: boolOr('blurIgnoredProfiles', DEFAULT_SETTINGS.blurIgnoredProfiles),
    stripIgnoredProfiles: boolOr('stripIgnoredProfiles', DEFAULT_SETTINGS.stripIgnoredProfiles),
  };
}

export function normalizeIgnoredUsers(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.replace(/\s+/g, ' ').trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}
