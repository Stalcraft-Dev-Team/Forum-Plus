import { EXTENSION_VERSION } from './coreLogic';
import { ICON48_DATA_URL, getQrIconUrl } from './panelGrid';
import {
  CHANGELOG_RELEASES,
  SNOWMAN_MISS_BONUS_PERCENT,
  buildAcceleratedRevealSchedule,
  formatSnowmanChancePercent,
} from './snowmanLogic';

export function renderChancesSubView(
  container: HTMLElement,
  snowmanMisses: number,
  onBack: () => void
): () => void {
  let activeRafId = 0;
  const stage = document.createElement('main');
  stage.className = 'qr-chances-stage';

  const card = document.createElement('div');
  card.className = 'qr-chances-card';

  const title = document.createElement('h1');
  title.className = 'qr-chances-title';
  title.textContent = 'Шанс на событие';

  const valueEl = document.createElement('p');
  valueEl.className = 'qr-chances-number';
  valueEl.setAttribute('aria-live', 'polite');

  const metaEl = document.createElement('p');
  metaEl.className = 'qr-chances-meta';

  const misses = Number.isFinite(snowmanMisses) && snowmanMisses > 0 ? Math.floor(snowmanMisses) : 0;
  const targetText = formatSnowmanChancePercent(misses);

  if (misses > 0) {
    const bonus = (misses * SNOWMAN_MISS_BONUS_PERCENT).toFixed(2).replace('.', ',');
    metaEl.textContent = 'Сдвиг шанса: +' + bonus + '% (попыток: ' + misses + ').';
  } else {
    metaEl.textContent = 'Подсказка: ставь реакцию снеговика на чужие сообщения (+0,99% за попытку).';
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'qr-chances-close-btn';
  closeBtn.textContent = 'Закрыть';
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onBack();
  });

  card.append(title, valueEl, metaEl, closeBtn);
  stage.appendChild(card);
  container.appendChild(stage);

  let revealRaf = requestAnimationFrame(() => {
    revealRaf = requestAnimationFrame(() => {
      revealRaf = 0;
      card.classList.add('is-revealed');
    });
  });

  if (targetText.length) {
    const schedule = buildAcceleratedRevealSchedule(targetText, 50, 0.0052);
    const startTs = performance.now();
    let revealed = 0;
    const step = (now: number) => {
      const elapsed = now - startTs;
      while (revealed < targetText.length && schedule[revealed] <= elapsed) {
        revealed += 1;
      }
      valueEl.textContent = targetText.slice(0, revealed);
      if (revealed < targetText.length) {
        activeRafId = requestAnimationFrame(step);
      } else {
        activeRafId = 0;
        valueEl.textContent = targetText;
      }
    };
    activeRafId = requestAnimationFrame(step);
  }

  return () => {
    if (revealRaf) cancelAnimationFrame(revealRaf);
    if (activeRafId) {
      cancelAnimationFrame(activeRafId);
      activeRafId = 0;
    }
  };
}

export function renderWhatsNewSubView(
  container: HTMLElement,
  counter: number,
  onBack: () => void
): void {
  const stage = document.createElement('main');
  stage.className = 'qr-wn-stage';

  const card = document.createElement('article');
  card.className = 'qr-wn-card';

  const latestRelease =
    CHANGELOG_RELEASES.find((r) => r && r.version === EXTENSION_VERSION) || CHANGELOG_RELEASES[0];

  const header = document.createElement('header');
  header.className = 'qr-wn-header';

  const brand = document.createElement('div');
  brand.className = 'qr-wn-brand';
  const logo = document.createElement('img');
  logo.className = 'qr-wn-logo';
  logo.src = getQrIconUrl('icons/icon48.png');
  logo.onerror = () => {
    if (logo.src !== ICON48_DATA_URL) logo.src = ICON48_DATA_URL;
  };
  logo.alt = 'E';
  logo.width = 32;
  logo.height = 32;

  const titles = document.createElement('div');
  const kicker = document.createElement('div');
  kicker.className = 'qr-wn-kicker';
  kicker.textContent = 'EXBO Forum Quick Reaction';
  const heading = document.createElement('h1');
  heading.className = 'qr-wn-title';
  heading.textContent = (latestRelease && latestRelease.title) || 'Что нового в обновлении';
  titles.append(kicker, heading);
  brand.append(logo, titles);

  const badge = document.createElement('span');
  badge.className = 'qr-wn-version';
  badge.textContent = 'v' + EXTENSION_VERSION;
  header.append(brand, badge);

  const highlightsSec = document.createElement('section');
  highlightsSec.className = 'qr-wn-section';
  const hlTitle = document.createElement('h2');
  hlTitle.className = 'qr-wn-section-title';
  hlTitle.textContent = 'Основные изменения и возможности';
  const hlList = document.createElement('ul');
  hlList.className = 'qr-wn-list';
  (latestRelease?.highlights || []).forEach((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    hlList.appendChild(li);
  });
  highlightsSec.append(hlTitle, hlList);

  const mysterySec = document.createElement('section');
  mysterySec.className = 'qr-wn-section qr-wn-section--mystery';
  const myTitle = document.createElement('h2');
  myTitle.className = 'qr-wn-section-title';
  myTitle.textContent = 'Скрытые условия';
  const myLead = document.createElement('p');
  myLead.className = 'qr-wn-mystery-lead';
  myLead.textContent = 'Некоторые события срабатывают при выполнении определённых условий:';
  const myList = document.createElement('ul');
  myList.className = 'qr-wn-list qr-wn-list--mystery';
  (latestRelease?.mysteries || []).forEach((hint) => {
    const li = document.createElement('li');
    li.textContent = hint;
    myList.appendChild(li);
  });
  mysterySec.append(myTitle, myLead, myList);

  const statsSec = document.createElement('section');
  statsSec.className = 'qr-wn-section qr-wn-section--stats';
  const note = document.createElement('p');
  note.className = 'qr-wn-stats-note';
  const safeCount = Number.isFinite(counter) && counter > 0 ? Math.floor(counter) : 0;
  note.textContent = safeCount > 0
    ? 'Накопленная статистика сохранена: уже поставлено реакций — ' + safeCount + '.'
    : 'Статистика реакций начнёт накапливаться автоматически и сохранится при будущих обновлениях.';
  statsSec.appendChild(note);

  const footer = document.createElement('footer');
  footer.className = 'qr-wn-footer';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'qr-wn-close-btn';
  closeBtn.textContent = 'Понятно, перейти к форуму';
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onBack();
  });
  footer.appendChild(closeBtn);

  card.append(header, highlightsSec, mysterySec, statsSec, footer);
  stage.appendChild(card);
  container.appendChild(stage);
}
