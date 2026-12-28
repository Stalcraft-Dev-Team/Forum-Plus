import type { ReactionCatalogItem } from './catalog';
import {
  DEFAULT_QUICK_REPLY_TEXT,
  EXTENSION_VERSION,
  formatHotkeyFromEvent,
  type DailyCounter,
  type QrSettings,
} from './coreLogic';
import { ICON48_DATA_URL, createReactionGridCard, createTopReactionsCard, getQrIconUrl } from './panelGrid';
import {
  buildCounterCard,
  buildHotkeyCard,
  buildModeCard,
  buildQuickReplyCard,
  buildToggleCard,
} from './panelSections';
import { renderChancesSubView, renderWhatsNewSubView } from './panelSubViews';

export interface QrPanelState {
  settings: QrSettings;
  reactions: ReactionCatalogItem[];
  counter: number;
  dailyCounter: DailyCounter;
  reactionStats: Record<string, number>;
  snowmanMisses: number;
}

type QrPanelEdit = Partial<Omit<QrSettings, 'favoriteReactionIds'>> | { favorite: { id: string; selected: boolean } };

export interface QrPanelCallbacks {
  getState: () => QrPanelState;
  saveSettings: (partial: QrPanelEdit, onResult?: (saved: boolean) => void) => Promise<void>;
  resetCounters: () => Promise<boolean>;
  markWhatsNewSeen: () => void;
}

type SubView = 'main' | 'chances' | 'whats-new';

export function createQrPanelRenderer(callbacks: QrPanelCallbacks): {
  render: (container: HTMLElement) => void;
  cleanup: () => void;
  isRecordingHotkey: () => boolean;
  requestFavoritesFocus: () => void;
} {
  let activeSubView: SubView = 'main';
  let searchQuery = '';
  let confirmingReset = false;
  let confirmResetTimer = 0;
  let recordingHotkey = false;
  const status = document.createElement('span');
  status.className = 'qr-footer__status';
  status.setAttribute('aria-live', 'polite');
  const defaultStatus = 'Настройки сохраняются автоматически';
  status.textContent = defaultStatus;
  const pendingSaves = new Map<string, number>();
  const failedSaves = new Map<string, string>();
  let saveRevision = 0;
  let savedStatus = defaultStatus;
  let cleanupChances: (() => void) | null = null;
  let hotkeyListenerBound = false;
  let didInitialScroll = false;
  let focusFavorites = false;
  const pendingFavorites = new Map<string, { id: string; selected: boolean }>();
  let pendingPower: { enabled: boolean } | undefined;
  let replyDraft: { text: string } | undefined;
  let pendingReply: { quickReplyText: string } | undefined;

  const refreshSaveStatus = () => {
    const errors = [...new Set(failedSaves.values())];
    if (pendingSaves.size) errors.push('Сохранение…');
    else if (errors.length) errors.push('Повторите попытку.');
    status.textContent = errors.join(' ') || savedStatus;
  };

  // Новая отправка заменяет только прежний запрос того же поля. Например,
  // запись звезды не подтверждает сохранение текста быстрого ответа.
  const beginSave = (key: string, message: string, error: string) => {
    const revision = ++saveRevision;
    pendingSaves.set(key, revision);
    refreshSaveStatus();
    return (saved: boolean) => {
      if (pendingSaves.get(key) !== revision) return;
      pendingSaves.delete(key);
      if (saved) {
        failedSaves.delete(key);
        if (revision === saveRevision) savedStatus = message;
      } else failedSaves.set(key, error);
      refreshSaveStatus();
    };
  };

  const save = (partial: QrPanelEdit, message = 'Сохранено', onResult?: (saved: boolean) => void) => {
    const key = 'favorite' in partial ? 'favorite:' + partial.favorite.id : Object.keys(partial)[0];
    const error = 'quickReplyText' in partial ? 'Не удалось сохранить текст быстрого ответа.'
      : 'favorite' in partial ? 'Не удалось сохранить избранное.' : 'Не удалось сохранить настройки.';
    const finish = beginSave(key, message, error);
    return callbacks.saveSettings(partial, saved => {
      finish(saved);
      onResult?.(saved);
    });
  };

  const stopChancesAnim = () => {
    if (cleanupChances) {
      cleanupChances();
      cleanupChances = null;
    }
  };

  const onDocumentKeyDown = (event: KeyboardEvent) => {
    if (event.code === 'Escape' && activeSubView !== 'main') {
      event.preventDefault();
      event.stopPropagation();
      activeSubView = 'main';
      const sideBody = document.querySelector<HTMLElement>('#forumplus-plugin-side-panel [data-plug-panel-body]');
      if (sideBody) render(sideBody);
      return;
    }
    if (!recordingHotkey) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.code === 'Escape') {
      recordingHotkey = false;
      const sideBody = document.querySelector<HTMLElement>('#forumplus-plugin-side-panel [data-plug-panel-body]');
      if (sideBody) render(sideBody);
      return;
    }
    const formatted = formatHotkeyFromEvent(event);
    if (!formatted) return;
    recordingHotkey = false;
    void save({ hotkey: formatted });
  };

  const ensureHotkeyListener = () => {
    if (hotkeyListenerBound) return;
    hotkeyListenerBound = true;
    document.addEventListener('keydown', onDocumentKeyDown, true);
  };

  function cleanup(): void {
    stopChancesAnim();
    recordingHotkey = false;
    activeSubView = 'main';
    focusFavorites = false;
    replyDraft = undefined;
    status.remove();
    failedSaves.clear();
    savedStatus = defaultStatus;
    refreshSaveStatus();
    confirmingReset = false;
    didInitialScroll = false;
    clearTimeout(confirmResetTimer);
    if (hotkeyListenerBound) {
      document.removeEventListener('keydown', onDocumentKeyDown, true);
      hotkeyListenerBound = false;
    }
  }

  function render(container: HTMLElement): void {
    stopChancesAnim();
    const { settings, reactions, counter, dailyCounter, reactionStats, snowmanMisses } = callbacks.getState();

    const prevScroll = container.scrollTop;
    const active = document.activeElement as HTMLInputElement | null;
    const focusSearch = active?.id === 'qrPanelSearch';
    const focusReply = active?.classList.contains('qr-reply-input');
    const start = active?.selectionStart;
    const end = active?.selectionEnd;

    container.innerHTML = '';
    ensureHotkeyListener();

    if (activeSubView === 'chances') {
      cleanupChances = renderChancesSubView(container, snowmanMisses, () => {
        activeSubView = 'main';
        render(container);
      });
      return;
    }
    if (activeSubView === 'whats-new') {
      callbacks.markWhatsNewSeen();
      renderWhatsNewSubView(container, counter, () => {
        activeSubView = 'main';
        render(container);
      });
      return;
    }

    const main = document.createElement('main');
    main.className = 'qr-popup';

    const header = document.createElement('header');
    header.className = 'qr-header';
    const brand = document.createElement('div');
    brand.className = 'qr-header__brand';
    const logo = document.createElement('img');
    logo.className = 'qr-header__logo';
    logo.src = getQrIconUrl('icons/icon48.png');
    logo.onerror = () => {
      if (logo.src !== ICON48_DATA_URL) logo.src = ICON48_DATA_URL;
    };
    logo.alt = 'E';
    logo.width = 26;
    logo.height = 26;
    const titleWrap = document.createElement('div');
    titleWrap.innerHTML =
      '<h1 class="qr-header__title">Quick Reaction</h1><p class="qr-header__sub">Только для forum.exbo.net</p>';
    brand.append(logo, titleWrap);

    const actions = document.createElement('div');
    actions.className = 'qr-header__actions';
    const wnBtn = document.createElement('button');
    wnBtn.type = 'button';
    wnBtn.className = 'qr-version-pill';
    wnBtn.title = 'Что нового в обновлении';
    wnBtn.textContent = 'v' + EXTENSION_VERSION;
    wnBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activeSubView = 'whats-new';
      render(container);
    });

    const on = settings.enabled !== false;
    const powerBtn = document.createElement('button');
    powerBtn.type = 'button';
    powerBtn.className = 'qr-power-btn ' + (on ? 'is-on' : 'is-off');
    powerBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    powerBtn.textContent = on ? 'Вкл' : 'Выкл';
    powerBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const change = { enabled: !(pendingPower?.enabled ?? on) };
      pendingPower = change;
      try {
        await save(change);
      } finally {
        if (pendingPower === change) pendingPower = undefined;
      }
    });

    actions.append(wnBtn, powerBtn);
    header.append(brand, actions);
    main.appendChild(header);

    if (!on) {
      const notice = document.createElement('div');
      notice.className = 'qr-disabled-banner';
      notice.textContent = 'Расширение отключено. Кнопки, двойной клик и хоткей на форуме приостановлены.';
      main.appendChild(notice);
    }

    if (settings.showCounter) {
      const selectedReaction = reactions.find((r) => String(r.id) === String(settings.reactionId)) || reactions[0];
      main.appendChild(buildCounterCard({
        counter,
        dailyCounter,
        selectedReaction,
        confirmingReset,
        onResetClick: async () => {
          if (!confirmingReset) {
            confirmingReset = true;
            clearTimeout(confirmResetTimer);
            confirmResetTimer = window.setTimeout(() => { confirmingReset = false; render(container); }, 3000);
            render(container);
            return;
          }
          confirmingReset = false;
          clearTimeout(confirmResetTimer);
          const finish = beginSave('counters', 'Счётчики и топ реакций сброшены', 'Не удалось сбросить счётчики.');
          finish(await callbacks.resetCounters());
        },
      }));
    }

    main.appendChild(createTopReactionsCard(settings, reactions, reactionStats, (id) => save({ reactionId: id })));
    main.appendChild(buildModeCard(settings.activationMode, (mode) => save({ activationMode: mode })));

    const chancesCard = document.createElement('section');
    chancesCard.className = 'qr-card';
    const showChancesBtn = document.createElement('button');
    showChancesBtn.type = 'button';
    showChancesBtn.className = 'qr-btn-secondary qr-btn-full';
    showChancesBtn.textContent = 'Показать шансы';
    showChancesBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activeSubView = 'chances';
      render(container);
    });
    chancesCard.appendChild(showChancesBtn);
    main.appendChild(chancesCard);

    main.appendChild(buildHotkeyCard({
      hotkey: settings.hotkey,
      recordingHotkey,
      onToggleRecord: () => { recordingHotkey = !recordingHotkey; render(container); },
      onClear: () => { recordingHotkey = false; save({ hotkey: '' }); },
    }));

    // Обновление звёзд и отказ записи тоже перерисовывают всю панель.
    // Текст до нажатия «Сохранить» не должен попадать в другие правки.
    if (!pendingReply && replyDraft?.text === settings.quickReplyText) replyDraft = undefined;
    const saveReply = (quickReplyText: string, message?: string) => {
      const change = { quickReplyText };
      const submittedDraft = replyDraft;
      pendingReply = change;
      return save(change, message, saved => {
        if (pendingReply !== change) return;
        // До перерисовки вернём сравнение с хранилищем, в том числе при отказе записи.
        pendingReply = undefined;
        if (saved && replyDraft === submittedDraft) replyDraft = undefined;
      });
    };
    main.appendChild(buildQuickReplyCard({
      settings,
      draft: replyDraft?.text,
      getReplyText: () => pendingReply?.quickReplyText ?? settings.quickReplyText,
      onEdit: value => { replyDraft = !pendingReply && value === settings.quickReplyText ? undefined : { text: value }; },
      onToggle: (v) => save({ showQuickReplyButton: v }),
      onTextInput: text => {
        // Пока сброс в очереди, прежний текст можно отправить без события input.
        replyDraft = { text };
        void saveReply(text);
      },
      onResetText: () => saveReply(DEFAULT_QUICK_REPLY_TEXT, 'Возвращён исходный текст ответа'),
    }));

    main.appendChild(buildToggleCard('Показывать счётчик реакций', settings.showCounter, (v) => save({ showCounter: v })));

    const { card: gridCard, searchInput, gridEl } = createReactionGridCard({
      settings,
      reactions,
      searchQuery,
      onSearchChange: (q) => { searchQuery = q; },
      onSelectReaction: (idStr) => save({ reactionId: idStr }),
      onToggleFavorite: async (id) => {
        // Пока запись ждёт очереди, кнопка ещё показывает прежнее состояние звезды.
        const selected = pendingFavorites.get(id)?.selected ?? settings.favoriteReactionIds.includes(id);
        const favorite = { id, selected: !selected };
        pendingFavorites.set(id, favorite);
        try {
          await save({ favorite });
        } finally {
          if (pendingFavorites.get(id) === favorite) pendingFavorites.delete(id);
        }
      },
    });
    main.appendChild(gridCard);

    const footer = document.createElement('footer');
    footer.className = 'qr-footer';
    footer.appendChild(status);
    main.appendChild(footer);

    container.appendChild(main);
    container.scrollTop = prevScroll;

    if (focusFavorites) {
      focusFavorites = false;
      didInitialScroll = true;
      requestAnimationFrame(() => {
        if (!searchInput.isConnected || searchInput.closest('[hidden]')) return;
        gridCard.scrollIntoView({ block: 'start' });
        searchInput.focus({ preventScroll: true });
      });
    } else if (!didInitialScroll) {
      didInitialScroll = true;
      gridEl.querySelector('.qr-reaction-item.is-selected')?.scrollIntoView?.({ block: 'nearest' });
    }
    if (focusSearch || focusReply) {
      const input = focusSearch ? searchInput : main.querySelector<HTMLInputElement>('.qr-reply-input');
      input?.focus({ preventScroll: true });
      if (start != null && end != null) input?.setSelectionRange(start, end);
    }
  }

  return {
    render, cleanup,
    isRecordingHotkey: () => recordingHotkey,
    requestFavoritesFocus: () => { activeSubView = 'main'; focusFavorites = true; },
  };
}
