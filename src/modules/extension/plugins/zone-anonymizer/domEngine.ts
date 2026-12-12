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
  const draftMentions = new Map<string, string>();
  const replyInputSelector = '.Composer textarea, textarea.TextEditor-editor';
  const postSelector = '.PostStream .CommentPost, .exbo-thread-posts .exbo-post';
  const feedSelector = '.DiscussionListItem, .DiscussionList-discussions > li';
  const userSelector = '.PostUser-name .username, .exbo-post-author';
  const mentionsSelector = [
    '.PostStream :is(.UserMention, .PostMention, .Post-mentionedBy-summary a, .PostPreview .username)',
    '.exbo-thread-posts :is(.UserMention, .PostMention)',
    '.MentionedByModal-list .PostPreview .username',
    '.DiscussionListItem :is(.UserMention, .PostMention)',
    '.Composer :is(.UserMention, .PostMention, .PostPreview .username)',
    '.MentionsDropdown .username',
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

  function rewriteReplyMentions(textarea: HTMLTextAreaElement, mask: boolean): boolean {
    const thread = extractThreadIdentity();
    const originalValue = textarea.value;
    const edits: { start: number; end: number; length: number }[] = [];
    const nextValue = originalValue.replace(/@["“]([^"”\r\n]+)["”]#p?\d+\b/g, (token, label: string, start: number) => {
      const previous = draftMentions.get(token);
      let replacement = token;
      if (mask) {
        if (previous) return token;
        // Flarum resolves both mention forms by ID. Keep the ID and replace the display name.
        const alias = getPersona(label, thread).fakeName;
        replacement = token.slice(0, 2) + alias + token.slice(2 + label.length);
        if (replacement !== token && !draftMentions.has(replacement)) draftMentions.set(replacement, token);
      } else if (previous) {
        replacement = previous;
      }
      if (replacement !== token) edits.push({ start, end: start + token.length, length: replacement.length });
      return replacement;
    });
    if (!edits.length) return false;

    function updateCursor(position: number): number {
      let shift = 0;
      for (const edit of edits) {
        if (position <= edit.start) break;
        if (position < edit.end) return edit.start + shift + Math.min(position - edit.start, edit.length);
        shift += edit.length - (edit.end - edit.start);
      }
      return position + shift;
    }

    const { selectionStart, selectionEnd, selectionDirection, scrollTop } = textarea;
    textarea.value = nextValue;
    textarea.setSelectionRange(updateCursor(selectionStart), updateCursor(selectionEnd), selectionDirection);
    textarea.scrollTop = scrollTop;
    return true;
  }

  function syncReplyMentions(mask: boolean): void {
    document.querySelectorAll<HTMLTextAreaElement>(replyInputSelector).forEach((textarea) => {
      if (rewriteReplyMentions(textarea, mask)) textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    if (!mask) draftMentions.clear();
  }

  function onReplyInput(event: Event): void {
    const target = event.target;
    if (ready && !destroyed && settings.enabled && settings.replaceNames
      && !(event instanceof InputEvent && event.isComposing)
      && target instanceof HTMLTextAreaElement && target.matches(replyInputSelector)) {
      rewriteReplyMentions(target, true);
    }
  }
  document.addEventListener('input', onReplyInput, true);

  function restoreAllDom() {
    syncReplyMentions(false);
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

  function syncNameAttributes(element: HTMLElement, name: string, alias: string): void {
    if (!settings.replaceNames) {
      restoreZaAttributes(element);
      return;
    }
    for (const attribute of authorLabelAttrs) {
      const value = getZaAttribute(element, attribute);
      if (value?.includes(name)) maskZaAttribute(element, attribute, value, value.replaceAll(name, alias));
    }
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
      syncNameAttributes(user, name, persona.fakeName);
      const authorLink = user.closest<HTMLElement>('a');
      if (authorLink) syncNameAttributes(authorLink, name, persona.fakeName);
      replaceAvatar(post.querySelector<HTMLElement>('.PostUser, .exbo-post-head'), persona);
      const postBody = post.querySelector<HTMLElement>('.Post-body, .exbo-post-body');
      const oldSignature = post.querySelector<HTMLElement>('.fp-za-sig');
      if (!settings.showGearSignature || !postBody) {
        oldSignature?.remove();
        return;
      }
      if (!persona.gear) Object.assign(persona, pickRandomGearAndQuote(getActiveCatalog(), settings.includeSkins));
      const sig = gearRevision + '/' + hashZoneIdentity(persona.origKey) + '/' + persona.gear!.id;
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
      syncNameAttributes(author, name, persona.fakeName);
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
      replaceName(label, original, persona, prefix + persona.fakeName + attribution);
      syncNameAttributes(mention, nickname, persona.fakeName);
      if (label !== mention) syncNameAttributes(label, nickname, persona.fakeName);
      // A reply preview shows the author's avatar next to the nickname: it is replaced as well.
      const preview = persona ? mention.closest<HTMLElement>('.PostPreview') : null;
      if (preview) replaceAvatar(preview.querySelector<HTMLElement>('.PostPreview-content') || preview, persona);
    });

    syncReplyMentions(settings.replaceNames);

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
          parent?.closest('.PostStream, .DiscussionList-discussions, .exbo-thread-posts, .MentionedByModal-list, .Composer, .MentionsDropdown') &&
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
      document.removeEventListener('input', onReplyInput, true);
      restoreAllDom();
      personas.clear();
      avatarCache.clear();
    },
    getAssignedCount() {
      return personas.size;
    },
  };
}
