import type { ReactionCatalogItem } from '../quick-reaction/catalog';
import { getNotificationReactionKey, type TrueIgnoreSettings } from './constants';

export interface ForumIgnoredUser {
  id: string;
  displayName: string;
  username: string;
  slug: string;
}

export interface PanelDeps {
  getState: () => {
    settings: TrueIgnoreSettings;
    forumUsers: ForumIgnoredUser[];
    manualUsers: string[];
    reactions: ReactionCatalogItem[];
  };
  onSavePartial: (partial: Partial<TrueIgnoreSettings>) => Promise<void>;
  onReactionFilterChange: (key: string, ignored: boolean) => Promise<void>;
  onAddIgnoredUser: (raw: string) => Promise<void>;
  onRemoveIgnoredUser: (user: string) => Promise<void>;
  onClearIgnoredUsers: () => Promise<void>;
  onRescanIgnoredUsers: () => void;
}

const ICONS = {
  vk: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.785 16.241s.288-.032.436-.194c.136-.148.132-.427.132-.427s-.02-1.304.587-1.496c.597-.19 1.364 1.26 2.177 1.816.615.42 1.082.328 1.082.328l2.175-.03s1.138-.07.598-.964c-.044-.073-.314-.661-1.618-1.869-1.365-1.265-1.182-1.06.462-3.249.999-1.332 1.399-2.145 1.274-2.494-.119-.332-.855-.244-.855-.244l-2.448.015s-.181-.025-.316.056c-.132.079-.217.262-.217.262s-.387 1.031-.903 1.908c-1.088 1.849-1.523 1.947-1.701 1.832-.414-.267-.31-1.074-.31-1.648 0-1.792.272-2.539-.529-2.733-.266-.064-.462-.107-1.142-.114-.872-.009-1.61.003-2.028.208-.278.136-.492.44-.362.457.162.022.528.099.722.362.251.341.242 1.107.242 1.107s.144 2.111-.336 2.373c-.33.18-.781-.187-1.751-1.861-.497-.859-.873-1.81-.873-1.81s-.072-.177-.202-.272c-.156-.115-.375-.152-.375-.152l-2.327.015s-.349.01-.477.161c-.114.135-.009.413-.009.413s1.822 4.262 3.884 6.412c1.89 1.97 4.036 1.84 4.036 1.84h.974z"/></svg>',
  youtube: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.498 6.186a2.99 2.99 0 0 0-2.106-2.117C19.532 3.57 12 3.57 12 3.57s-7.532 0-9.392.499A2.99 2.99 0 0 0 .502 6.186C0 8.057 0 12 0 12s0 3.943.502 5.814a2.99 2.99 0 0 0 2.106 2.117C4.468 20.43 12 20.43 12 20.43s7.532 0 9.392-.499a2.99 2.99 0 0 0 2.106-2.117C24 15.943 24 12 24 12s0-3.943-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>',
  github: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>',
  discord: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>',
};

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderReactionNotificationFilter(
  reactions: ReactionCatalogItem[],
  ignoredKeys: string[],
  onChange: (key: string, ignored: boolean) => Promise<void>,
): HTMLElement {
  const card = document.createElement('section');
  card.className = 'ti-card';
  const title = document.createElement('strong');
  title.textContent = 'ЧС реакций в уведомлениях';
  const hint = document.createElement('p');
  hint.className = 'ti-hint';
  hint.textContent = 'Скрывает уведомления о выбранных реакциях на ваши сообщения.';
  const controls = document.createElement('div');
  controls.className = 'ti-add-row';
  const choice = document.createElement('select');
  choice.className = 'ti-add-input ti-reaction-select';
  choice.setAttribute('aria-label', 'Реакция для скрытия');
  const prompt = new Option('Выбрать реакцию', '');
  prompt.disabled = true;
  choice.append(prompt);
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'ti-mini-btn';
  add.textContent = 'Скрыть';
  add.disabled = true;

  const labels = new Map<string, string>();
  for (const reaction of reactions) {
    const key = getNotificationReactionKey(reaction);
    if (labels.has(key)) continue;
    const icon = reaction.uc || '';
    const label = reaction.display || reaction.identifier;
    const text = icon && icon !== label ? `${icon} · ${label}` : label;
    labels.set(key, text);
    if (!ignoredKeys.includes(key)) choice.append(new Option(text, key));
  }
  choice.value = '';
  choice.disabled = choice.options.length === 1;
  choice.addEventListener('change', () => { add.disabled = !choice.value; });
  add.addEventListener('click', () => { if (choice.value) void onChange(choice.value, true); });
  controls.append(choice, add);
  card.append(title, hint, controls);

  if (ignoredKeys.length) {
    const tags = document.createElement('div');
    tags.className = 'ti-ignored-tags';
    for (const key of ignoredKeys) {
      const text = labels.get(key) || key.slice(key.indexOf(':') + 1);
      const tag = document.createElement('span');
      tag.className = 'ti-ignored-tag';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'ti-tag-del';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `Вернуть уведомления о реакции ${text}`);
      remove.addEventListener('click', () => void onChange(key, false));
      tag.append(text, remove);
      tags.append(tag);
    }
    card.append(tags);
  }
  return card;
}

export function renderTrueIgnorePanel(container: HTMLElement, deps: PanelDeps): void {
  const { settings, forumUsers, manualUsers, reactions } = deps.getState();
  let privacyOpen = false;

  container.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'ti-panel';
  wrap.innerHTML = `
    <section class="ti-card">
      <label class="ti-row"><span>Удалять дискуссии</span><input type="checkbox" class="fp-switch" data-ti-toggle="hideDiscussions"></label>
      <label class="ti-row"><span>Удалять сообщения, ответы и цитаты</span><input type="checkbox" class="fp-switch" data-ti-toggle="hideMessages"></label>
      <label class="ti-row"><span>Удалять уведомления</span><input type="checkbox" class="fp-switch" data-ti-toggle="hideNotifications"></label>
      <label class="ti-row"><span>Блюрить профиль по прямой ссылке</span><input type="checkbox" class="fp-switch" data-ti-toggle="blurIgnoredProfiles"></label>
      <label class="ti-row"><span>Удалять баннер, аватар, описание и счётчики (0)</span><input type="checkbox" class="fp-switch" data-ti-toggle="stripIgnoredProfiles"></label>
      <div class="ti-ignored-bar">
        <span>ЧС форума <strong>${forumUsers.length}</strong> · Вручную <strong>${manualUsers.length}</strong></span>
        <div style="display:flex;gap:6px;">
          <button type="button" class="ti-mini-btn" data-ti-open-ignored title="Открыть список ЧС форума">Список</button>
          ${manualUsers.length > 0 ? '<button type="button" class="ti-mini-btn" data-ti-clear-ignored>Очистить ручной список</button>' : ''}
        </div>
      </div>
      <div class="ti-add-row">
        <input type="text" class="ti-add-input" data-ti-add-input placeholder="Ник или id:..." autocomplete="off">
        <button type="button" class="ti-mini-btn" data-ti-add-btn>Добавить</button>
      </div>
      <div class="ti-ignored-tags">
        ${forumUsers.map((user) => `<span class="ti-ignored-tag" title="Из ЧС форума">${escapeHtml(user.displayName || user.username || `id:${user.id}`)}</span>`).join('')}
        ${manualUsers.map((user) => `<span class="ti-ignored-tag"><span>${escapeHtml(user)}</span><button type="button" class="ti-tag-del" data-ti-remove="${escapeHtml(user)}" title="Удалить из ручного списка">×</button></span>`).join('')}
      </div>
      <p class="ti-hint">ЧС форума обновляется автоматически. Чтобы снять игнор на форуме, откройте «Список». Добавленные вручную записи действуют только в расширении.</p>
      <p class="ti-hint">Собранный список скрывает ответы, упоминания и цитаты игнорируемых пользователей внутри чужих сообщений, ответы под дискуссиями и содержимое профиля по прямой ссылке.</p>
    </section>

    <div class="ti-card">
      <div class="ti-credits-title">Разработчик: Никита Безруков</div>
      <div class="ti-links">
        <a class="ti-link-btn" href="https://vk.com/grafonmeister" target="_blank" rel="noopener noreferrer" title="VK — Никита Безруков">${ICONS.vk}</a>
        <a class="ti-link-btn" href="https://www.youtube.com/@newgrafon24" target="_blank" rel="noopener noreferrer" title="YouTube — Никита Безруков">${ICONS.youtube}</a>
        <a class="ti-link-btn" href="https://github.com/NewGrafon" target="_blank" rel="noopener noreferrer" title="GitHub — NewGrafon">${ICONS.github}</a>
      </div>
      <div class="ti-credits-title" style="margin-top:4px;">Сообщество: Stalcraft Lab</div>
      <div class="ti-links">
        <a class="ti-link-btn" href="https://vk.com/stalcraftlab" target="_blank" rel="noopener noreferrer" title="VK — Stalcraft Lab">${ICONS.vk}</a>
        <a class="ti-link-btn" href="https://github.com/Stalcraft-Dev-Team" target="_blank" rel="noopener noreferrer" title="GitHub — Stalcraft-Dev-Team">${ICONS.github}</a>
        <a class="ti-link-btn" href="https://discord.com/invite/yy2yHAa" target="_blank" rel="noopener noreferrer" title="Discord — Stalcraft Lab">${ICONS.discord}</a>
      </div>
    </div>

    <div class="ti-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <button type="button" class="ti-privacy-link" data-ti-privacy-btn>Политика конфиденциальности</button>
        <a class="ti-privacy-link" href="https://github.com/Stalcraft-Dev-Team/EXBO-Forum-True-Ignore" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
      </div>
      <div class="ti-privacy-box" data-ti-privacy-box hidden>
        True Ignore (for EXBO Forum) не собирает, не передаёт и не продаёт личные данные. Настройки и список игнорируемых (из ЧС форума и добавленных вручную) хранятся исключительно локально в вашем браузере и работают только на форуме EXBO.
      </div>
    </div>
  `;

  (['hideDiscussions', 'hideMessages', 'hideNotifications', 'blurIgnoredProfiles', 'stripIgnoredProfiles'] as const).forEach((key) => {
    const inp = wrap.querySelector<HTMLInputElement>(`[data-ti-toggle="${key}"]`);
    if (!inp) return;
    inp.checked = Boolean(settings[key]);
    inp.addEventListener('change', () => { void deps.onSavePartial({ [key]: inp.checked }); });
  });

  const addInput = wrap.querySelector<HTMLInputElement>('[data-ti-add-input]');
  const submitAdd = () => {
    const val = (addInput?.value || '').trim();
    if (!val) return;
    if (addInput) addInput.value = '';
    void deps.onAddIgnoredUser(val);
  };
  wrap.querySelector('[data-ti-add-btn]')?.addEventListener('click', submitAdd);
  addInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitAdd(); } });
  wrap.querySelectorAll('[data-ti-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-ti-remove') || '';
      if (target) void deps.onRemoveIgnoredUser(target);
    });
  });

  wrap.querySelector('[data-ti-open-ignored]')?.addEventListener('click', () => {
    if (location.pathname === '/ignoredUsers') {
      deps.onRescanIgnoredUsers();
    } else {
      window.location.href = '/ignoredUsers';
    }
  });
  wrap.querySelector('[data-ti-clear-ignored]')?.addEventListener('click', () => { void deps.onClearIgnoredUsers(); });

  const reactionSection = renderReactionNotificationFilter(reactions, settings.ignoredReactionNotifications, deps.onReactionFilterChange);
  wrap.firstElementChild?.after(reactionSection);

  const privBtn = wrap.querySelector('[data-ti-privacy-btn]');
  const privBox = wrap.querySelector<HTMLElement>('[data-ti-privacy-box]');
  privBtn?.addEventListener('click', () => {
    privacyOpen = !privacyOpen;
    if (privBox) privBox.hidden = !privacyOpen;
  });

  container.appendChild(wrap);
}
