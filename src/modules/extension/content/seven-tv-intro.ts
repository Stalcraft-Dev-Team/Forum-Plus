// @ts-nocheck
// Отдельный анонс 7TV. Общая страница обновлений работает независимо.
const sevenTvSeenKey = 'fpp_last_seen_version';

function scheduleSevenTvIntro() {
  // На том же домене может открыться промежуточная страница защиты EXBO.
  if (!isForumPlusActive() || window !== window.top || !document.querySelector('.App-content')) return;
  if (document.hidden) {
    document.addEventListener('visibilitychange', scheduleSevenTvIntro, { once: true });
    return;
  }

  async function checkVersion() {
    const data = await safeStorageGet(['fpp_7tv_intro_version', sevenTvSeenKey], 'local');
    const version = chrome.runtime.getManifest().version;
    if (isForumPlusActive() && data?.fpp_7tv_intro_version === version && data[sevenTvSeenKey] !== version) {
      await openSevenTvIntro();
    }
  }

  // Удерживаем блокировку до записи версии, чтобы несколько вкладок не показали окно одновременно.
  if (navigator.locks) {
    void navigator.locks.request('forumplus-7tv-intro', { ifAvailable: true }, lock => {
      if (lock) return checkVersion();
    });
  } else {
    void checkVersion();
  }
}

function startOnboardingSimulation(navigatedUrl?: string) {
  if (window !== window.top) return false;
  const url = new URL(window.location.href);
  const navigation = performance.getEntriesByType('navigation')[0];
  const original = navigation && new URL(navigation.name);
  const readEntry = address => address.searchParams.get('forumplus-welcome') ??
    new URLSearchParams(address.hash.slice(1)).get('forumplus-welcome');
  // Flarum может удалить параметры до запуска контентного скрипта.
  const requested = navigatedUrl ? new URL(navigatedUrl) : url;
  const entry = readEntry(requested) ?? (!navigatedUrl && original && readEntry(original));
  if (requested.pathname !== '/' || (entry !== '1' && entry !== 'update')) return false;
  if (readEntry(url) === entry) {
    url.searchParams.delete('forumplus-welcome');
    if (url.hash.startsWith('#forumplus-welcome=')) url.hash = '';
    window.history.replaceState(window.history.state, '', url.href);
  }
  function show() {
    if (entry === '1') startOnboardingGuideHook?.(true, false, true);
    else void openSevenTvIntro({ markSeen: false });
  }
  if (document.querySelector('.App-content')) show();
  else {
    const observer = new MutationObserver(() => {
      if (!document.querySelector('.App-content')) return;
      observer.disconnect();
      clearTimeout(timeout);
      show();
    });
    const timeout = window.setTimeout(() => observer.disconnect(), 15000);
    observer.observe(document.body, { childList: true, subtree: true });
  }
  return true;
}

function openSevenTvIntro({ markSeen = true } = {}) {
  if (!isForumPlusActive() || document.getElementById('fp-7tv-intro')) return;
  const version = chrome.runtime.getManifest().version;
  const dialog = document.createElement('dialog');
  dialog.id = 'fp-7tv-intro';
  dialog.dataset.fppPluginNode = 'seven-tv';
  dialog.setAttribute('aria-labelledby', 'fp-7tv-intro-title');
  dialog.setAttribute('aria-describedby', 'fp-7tv-intro-text');
  const sheet = document.createElement('div');
  sheet.className = 'fp-7tv-sheet';
  const eyebrow = document.createElement('span');
  eyebrow.textContent = 'Что нового в Forum+';
  const title = document.createElement('h2');
  title.id = 'fp-7tv-intro-title';
  title.textContent = 'Смайлы 7TV';
  const image = document.createElement('img');
  image.alt = 'Поиск смайлов по названию в каталоге 7TV';
  image.onerror = () => { image.hidden = true; };
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function syncMotion() {
    image.hidden = false;
    image.src = chrome.runtime.getURL(motion.matches ? 'setting-examples/seven-tv-picker.png' : 'assets/whats-new-7tv.gif');
  }
  syncMotion();
  motion.addEventListener('change', syncMotion);
  const text = document.createElement('p');
  text.id = 'fp-7tv-intro-text';
  text.textContent = 'По умолчанию 7TV выключен. Включите «Смайлы 7TV» в разделе «Удобства форума» → «Сообщения и редактор», чтобы видеть смайлы в постах и искать их в редакторе. Звёздочка ☆ добавит смайл в избранное.';
  const button = document.createElement('button');
  button.type = 'button';
  button.disabled = true;
  sheet.append(eyebrow, title, image, text, button);
  dialog.append(sheet);
  document.body.append(dialog);
  dialog.showModal();
  const deadline = performance.now() + 5000;

  let timer = 0;
  function tick() {
    const remaining = Math.max(0, deadline - performance.now());
    const seconds = Math.ceil(remaining / 1000);
    button.disabled = seconds > 0;
    button.textContent = seconds ? 'Понятно (' + seconds + 'с)' : 'Понятно';
    if (seconds) timer = window.setTimeout(tick, Math.ceil(remaining - (seconds - 1) * 1000));
  }
  tick();

  function dismiss() {
    if (!button.disabled && performance.now() >= deadline) dialog.close();
  }
  function onEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    dismiss();
  }
  window.addEventListener('keydown', onEscape, true);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dismiss();
  });
  button.addEventListener('click', dismiss);
  return new Promise<void>(resolve => {
    dialog.addEventListener('close', async () => {
      window.clearTimeout(timer);
      motion.removeEventListener('change', syncMotion);
      window.removeEventListener('keydown', onEscape, true);
      dialog.remove();
      if (markSeen) await safeStorageSet({ [sevenTvSeenKey]: version }, 'local');
      resolve();
    }, { once: true });
  });
}
