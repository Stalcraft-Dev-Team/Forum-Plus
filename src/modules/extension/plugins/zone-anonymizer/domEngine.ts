import { GetDiscussionAuthor } from '../true-ignore/describe';
import { extractSlugFromHref } from '../true-ignore/matcher';
import { getActiveCatalog } from './catalog';
import {
  applyAvatarWrap,
  applyTextEl,
  buildSignatureEl,
  findOriginalAvatarNode,
  getRawTargetText,
  getZaAttribute,
  maskZaAttribute,
  maskedZaText,
  restoreAvatarWrap,
  restoreTextEl,
  restoreZaAttributes,
} from './domRenderer';
import {
  ZONE_FACTIONS,
  buildFactionAvatarDataUrl,
  getStableCallsign,
  hashZoneIdentity,
  pickRandomGearAndQuote,
} from './namesAndFactions';
import type { ZaPersona, ZaSettings } from './types';

function norm(value: string | null | undefined): string {
  return String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function extractThreadIdentity(): string {
  const path = window.location.pathname || '/';
  const match = path.match(/^\/d\/(\d+)/);
  if (match) return 'd:' + match[1];
  const sandboxTitle = document.querySelector('.exbo-thread-title');
  if (sandboxTitle) return 'sb:' + (sandboxTitle.textContent || '').trim();
  return '';
}

export interface ZoneAnonymizerEngine {
  tick: () => void;
  resetGear: () => void;
  setSeeds: (next: Record<string, number> | unknown) => void;
  updateSettings: (next: ZaSettings) => void;
  destroy: () => void;
  getAssignedCount: () => number;
}

export function createZoneAnonymizerEngine(initialSettings: ZaSettings): ZoneAnonymizerEngine {
  let settings: ZaSettings = { ...initialSettings };
  let ready = false;
  let destroyed = false;
  let seeds: Record<string, number> = {};
  let gearRevision = 0;
  let activeScope: string | null = null;
  let rafId = 0;

  const personas = new Map<string, ZaPersona>();
  const avatarCache = new Map<string, string>();
  const postSelector = '.PostStream .CommentPost, .exbo-thread-posts .exbo-post';
  const feedSelector = '.DiscussionListItem, .DiscussionList-discussions > li';
  const userSelector = '.PostUser-name .username, .exbo-post-author';
  const mentionsSelector = [
    '.PostStream :is(.UserMention, .PostMention, .Post-mentionedBy-summary a, .PostPreview .username)',
    '.exbo-thread-posts :is(.UserMention, .PostMention)',
    '.MentionedByModal-list .PostPreview .username',
    '.DiscussionListItem :is(.UserMention, .PostMention)',
  ].join(', ');
  const authorLabelAttrs = ['data-original-title', 'title', 'aria-label'];

  function getPersona(name: string, threadKey: string): ZaPersona {
    const identity = norm(name);
    const seed = seeds[threadKey] || 0;
    const key = seed + '/' + identity;
    let persona = personas.get(key);
    if (!persona) {
      const faction = ZONE_FACTIONS[hashZoneIdentity('faction/' + key) % ZONE_FACTIONS.length];
      if (!avatarCache.has(faction.id)) avatarCache.set(faction.id, buildFactionAvatarDataUrl(faction));
      persona = {
        origKey: key,
        fakeName: getStableCallsign(key),
        faction,
        avatarDataUrl: avatarCache.get(faction.id)!,
      };
      personas.set(key, persona);
    }
    return persona;
  }

  function restoreAllDom() {
    document.querySelectorAll<HTMLElement>('[data-fp-za-orig]').forEach(restoreTextEl);
    document.querySelectorAll<HTMLElement>('[data-fp-za-attributes]').forEach(restoreZaAttributes);
    document.querySelectorAll<HTMLElement>('.fp-za-has-avatar').forEach(restoreAvatarWrap);
    document.querySelectorAll<HTMLElement>('.fp-za-sig').forEach((el) => el.remove());
  }

  function replaceName(el: HTMLElement, original: string, persona: ZaPersona, rendered = persona.fakeName) {
    if (!settings.replaceNames) {
      restoreTextEl(el);
      return;
    }
    const match = /^(\s*)[\s\S]*?(\s*)$/.exec(original);
    const leading = match?.[1] || '';
    const trailing = match?.[2] || '';
    applyTextEl(el, original, leading + rendered + trailing);
  }

  function replaceAvatar(scope: HTMLElement | null, persona: ZaPersona) {
    if (!scope) return;
    if (!settings.replaceAvatars) {
      if (scope.classList.contains('fp-za-has-avatar')) restoreAvatarWrap(scope);
      return;
    }
    const original = findOriginalAvatarNode(scope);
    if (original) applyAvatarWrap(scope, original, persona);
  }

  function feedThreadKey(item: Element | null): string {
    const href = item?.querySelector('a.DiscussionListItem-main[href*="/d/"], a.fp-tp-title[href*="/d/"]')?.getAttribute('href') || '';
    const id = /\/d\/(\d+)/.exec(href)?.[1] || item?.getAttribute('data-id') || '';
    return /^\d+$/.test(id) ? 'd:' + id : '';
  }

  function resetGear() {
    for (const persona of personas.values()) delete persona.gear;
    gearRevision++;
  }

  function applyNow() {
    if (destroyed || !ready || !settings.enabled) return;
    const currentThread = extractThreadIdentity();
    const scope = currentThread || location.pathname;
    if (scope !== activeScope) {
      personas.clear();
      activeScope = scope;
    }

    const aliases = new Map<string, string>();
    const postAuthors = new Map<string, string>();
    const rememberAlias = (name: string, link: Element | null | undefined) => {
      const slug = extractSlugFromHref(link?.getAttribute('href'));
      if (slug && name) aliases.set(norm(slug), name);
    };

    document.querySelectorAll<HTMLElement>(postSelector).forEach((post) => {
      const user = post.querySelector<HTMLElement>(userSelector);
      const original = getRawTargetText(user);
      const name = original.trim();
      if (!user || !name) return;
      const id = post.closest('.PostStream-item')?.getAttribute('data-id');
      if (id) postAuthors.set(id, name);
      rememberAlias(name, user.closest('a[href*="/u/"]'));
      const persona = getPersona(name, currentThread);
      replaceName(user, original, persona);
      replaceAvatar(post.querySelector<HTMLElement>('.PostUser, .exbo-post-head'), persona);
      const postBody = post.querySelector<HTMLElement>('.Post-body, .exbo-post-body');
      const oldSignature = post.querySelector<HTMLElement>('.fp-za-sig');
      if (!settings.showGearSignature || !postBody) {
        oldSignature?.remove();
        return;
      }
      if (!persona.gear) Object.assign(persona, pickRandomGearAndQuote(getActiveCatalog(), settings.includeSkins));
      const sig = gearRevision + '/' + persona.origKey + '/' + persona.gear!.id;
      if (oldSignature?.getAttribute('data-fp-za-sig-key') === sig) return;
      oldSignature?.remove();
      postBody.insertAdjacentElement('afterend', buildSignatureEl(persona, sig));
    });

    document.querySelectorAll<HTMLElement>('.DiscussionListItem-author').forEach((author) => {
      const label = author.parentElement ? GetDiscussionAuthor(author.parentElement) : '';
      const name = label || extractSlugFromHref(author.getAttribute('href'));
      if (!name) return;
      rememberAlias(name, author);
      const persona = getPersona(name, feedThreadKey(author.closest(feedSelector)));
      replaceAvatar(author, persona);
      if (!settings.replaceNames) {
        restoreZaAttributes(author);
        return;
      }
      for (const attribute of authorLabelAttrs) {
        const value = getZaAttribute(author, attribute);
        if (value && value.includes(name)) maskZaAttribute(author, attribute, value, value.replace(name, persona.fakeName));
      }
    });

    document
      .querySelectorAll<HTMLElement>('.DiscussionListItem .item-terminalPost .username, .DiscussionList-discussions .item-terminalPost .username')
      .forEach((user) => {
        const original = getRawTargetText(user);
        const name = original.trim();
        if (!name) return;
        rememberAlias(name, user.closest('a[href*="/u/"]'));
        replaceName(user, original, getPersona(name, feedThreadKey(user.closest(feedSelector))));
      });

    document.querySelectorAll<HTMLElement>(mentionsSelector).forEach((mention) => {
      const label = mention.querySelector<HTMLElement>('.username') || mention;
      const original = getRawTargetText(label);
      const parts = /^(@?)(.+?)(\s+(?:писал(?:\(а\)|а)?|wrote|said)\s*:?)?$/i.exec(original.trim());
      if (!parts) return;
      const [, prefix, nickname, attribution = ''] = parts;
      const fromPost = mention.classList.contains('PostMention')
        ? postAuthors.get(mention.getAttribute('data-id') || '')
        : '';
      const name = fromPost || aliases.get(norm(nickname)) || nickname;
      const threadKey = currentThread || feedThreadKey(mention.closest(feedSelector));
      const persona = getPersona(name, threadKey);
      if (persona) replaceName(label, original, persona, prefix + persona.fakeName + attribution);
      // A reply preview shows the author's avatar next to the nickname: it is replaced as well.
      const preview = persona ? mention.closest<HTMLElement>('.PostPreview') : null;
      if (preview) replaceAvatar(preview.querySelector<HTMLElement>('.PostPreview-content') || preview, persona);
    });

    const preview = document.querySelector<HTMLElement>('#fp-thread-preview-card');
    const previewMeta = preview?.querySelector<HTMLElement>('.fp-tp-meta') || null;
    const previewAuthor = previewMeta?.querySelector<HTMLElement>('span:last-child') || null;
    const previewText = getRawTargetText(previewAuthor);
    const previewMatch = /^@(.+?)(\s+·.*)?$/.exec(previewText);
    if (previewMatch && previewAuthor) {
      const [, nickname, suffix = ''] = previewMatch;
      const persona = getPersona(aliases.get(norm(nickname)) || nickname, feedThreadKey(preview));
      replaceName(previewAuthor, previewText, persona, '@' + persona.fakeName + suffix);
      replaceAvatar(previewMeta, persona);
    }
  }

  function scheduleApply() {
    if (destroyed || !ready || !settings.enabled || rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      applyNow();
    });
  }

  const characterObserver = new MutationObserver((mutations) => {
    if (
      mutations.some(({ target }) => {
        const parent = (target as Node).parentElement;
        return (
          parent?.closest('.PostStream, .DiscussionList-discussions, .exbo-thread-posts, .MentionedByModal-list') &&
          maskedZaText.get(target as Text)?.rendered !== target.nodeValue
        );
      })
    ) {
      scheduleApply();
    }
  });

  function updateSettings(next: ZaSettings) {
    const previous = settings;
    settings = { ...next };
    if (previous.includeSkins !== settings.includeSkins) resetGear();
    characterObserver.disconnect();
    if (!settings.enabled) {
      restoreAllDom();
    } else {
      characterObserver.observe(document.body, { characterData: true, subtree: true });
      scheduleApply();
    }
  }

  return {
    tick: scheduleApply,
    resetGear() {
      resetGear();
      scheduleApply();
    },
    setSeeds(next) {
      seeds = next && typeof next === 'object' ? (next as Record<string, number>) : {};
      personas.clear();
      ready = true;
      updateSettings(settings);
    },
    updateSettings,
    destroy() {
      destroyed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      characterObserver.disconnect();
      restoreAllDom();
      personas.clear();
      avatarCache.clear();
    },
    getAssignedCount() {
      return personas.size;
    },
  };
}
