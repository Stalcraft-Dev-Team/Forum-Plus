// @ts-nocheck
// Карточки одного обновления в общем диалоге. Имена ключей остались от анонса 7TV.
const sevenTvSeenKey = 'fpp_last_seen_version';
const releaseIntroCards = [
  {
    title: 'Смайлы 7TV',
    alt: 'Поиск смайлов по названию в каталоге 7TV',
    still: 'setting-examples/seven-tv-picker.png',
    motion: 'assets/whats-new-7tv.gif',
    text: 'По умолчанию 7TV выключен. Включите «Смайлы 7TV» в разделе «Удобства форума» → «Сообщения и редактор», чтобы видеть смайлы в постах и искать их в редакторе. Звёздочка ☆ добавит смайл в избранное.'
  }
];

function whenForumAppReady(show, signal?: AbortSignal) {
  // На том же домене может открыться промежуточная страница защиты EXBO.
  if (signal?.aborted) return;
  if (document.querySelector('.App-content')) return show();
  const stop = () => {
    observer.disconnect();
    window.clearTimeout(timeout);
    signal?.removeEventListener('abort', stop);
  };
  const observer = new MutationObserver(() => {
    if (!document.querySelector('.App-content')) return;
    stop();
    show();
  });
  // Карточку обновления можно отложить. Обязательный первый выбор ждёт
  // форум, пока его не отменит смена этапа в этой или соседней вкладке.
  const timeout = signal ? undefined : window.setTimeout(stop, 15000);
  signal?.addEventListener('abort', stop, { once: true });
  observer.observe(document.body, { childList: true, subtree: true });
}

function scheduleSevenTvIntro() {
  if (!isForumPlusActive() || window !== window.top) return;
  if (document.hidden) {
    document.addEventListener('visibilitychange', scheduleSevenTvIntro, { once: true });
    return;
  }

  async function shouldShow() {
    const data = await safeStorageGet(['fpp_7tv_intro_version', sevenTvSeenKey], 'local');
    if (!data || document.hidden || !isForumPlusActive()) return false;
    const version = chrome.runtime.getManifest().version;
    return data.fpp_7tv_intro_version === version && data[sevenTvSeenKey] !== version;
  }

  // В Firefox Web Locks не удерживает Promise из изолированного мира контентного скрипта.
  whenForumAppReady(async () => {
    if (document.hidden) return scheduleSevenTvIntro();
    let port;
    try {
      if (!await shouldShow()) return;
      port = chrome.runtime.connect({ name: 'FP_RELEASE_INTRO' });
    } catch { return; } // Расширение перезапущено.
    const owner = new AbortController();
    let keepAlive;
    function release() {
      if (owner.signal.aborted) return;
      owner.abort();
      window.removeEventListener('pagehide', release);
      window.clearInterval(keepAlive);
      try { port.disconnect(); } catch { /* Порт уже закрыт. */ }
    }
    window.addEventListener('pagehide', release);
    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      release();
    });
    port.onMessage.addListener(async granted => {
      if (granted !== true || owner.signal.aborted) return;
      try {
        // Пока открывался порт, другая вкладка могла успеть завершить показ.
        if (!await shouldShow() || owner.signal.aborted) return;
        keepAlive = window.setInterval(() => {
          try { port.postMessage(true); } catch { release(); }
        }, 20000);
        await openSevenTvIntro({ signal: owner.signal });
      } finally {
        // В том числе дожидаемся записи отметки при штатном закрытии.
        release();
      }
    });
  });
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
  whenForumAppReady(show);
  return true;
}

function openSevenTvIntro({ markSeen = true, signal = null } = {}) {
  if (!isForumPlusActive() || document.getElementById('fp-7tv-intro')) return;
  const version = chrome.runtime.getManifest().version;
  const dialog = document.createElement('dialog');
  dialog.id = 'fp-7tv-intro';
  dialog.dataset.fppPluginNode = 'release-intro';
  dialog.setAttribute('aria-labelledby', 'fp-7tv-intro-title');
  dialog.setAttribute('aria-describedby', 'fp-7tv-intro-text');
  const sheet = document.createElement('div');
  sheet.className = 'fp-7tv-sheet';
  const eyebrow = document.createElement('span');
  const title = document.createElement('h2');
  title.setAttribute('aria-live', 'polite');
  title.id = 'fp-7tv-intro-title';
  const image = document.createElement('img');
  image.onerror = () => { image.hidden = true; };
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let step = 0;
  let completed = false;
  function syncMotion() {
    const card = releaseIntroCards[step];
    image.hidden = false;
    image.src = chrome.runtime.getURL(motion.matches ? card.still : card.motion);
  }
  motion.addEventListener('change', syncMotion);
  const text = document.createElement('p');
  text.id = 'fp-7tv-intro-text';
  const actions = document.createElement('div');
  actions.className = 'fp-intro-actions';
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = 'Назад';
  const button = document.createElement('button');
  button.type = 'button';
  actions.append(back, button);
  sheet.append(eyebrow, title, image, text, actions);
  dialog.append(sheet);
  document.body.append(dialog);
  const deadline = performance.now() + (markSeen ? 5000 : 0);
  let timer = 0;
  function tick() {
    window.clearTimeout(timer);
    const remaining = Math.max(0, deadline - performance.now());
    const last = step === releaseIntroCards.length - 1;
    const seconds = last ? Math.ceil(remaining / 1000) : 0;
    button.disabled = seconds > 0;
    button.textContent = !last ? 'Далее' : seconds ? 'Понятно (' + seconds + 'с)' : 'Понятно';
    if (seconds) timer = window.setTimeout(tick, Math.ceil(remaining - (seconds - 1) * 1000));
  }
  function showStep() {
    const card = releaseIntroCards[step];
    eyebrow.textContent = releaseIntroCards.length > 1
      ? 'Что нового в Forum+ · ' + (step + 1) + ' из ' + releaseIntroCards.length
      : 'Что нового в Forum+';
    title.textContent = card.title;
    text.textContent = card.text;
    image.alt = card.alt;
    back.hidden = step === 0;
    dialog.scrollTop = 0;
    syncMotion();
    tick();
  }
  showStep();
  dialog.showModal();

  function dismiss() {
    if (performance.now() < deadline) return;
    completed = true;
    dialog.close();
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
  back.addEventListener('click', () => {
    if (step > 0) { step--; showStep(); button.focus(); }
  });
  button.addEventListener('click', () => {
    if (step === releaseIntroCards.length - 1) return dismiss();
    step++;
    showStep();
    if (button.disabled) back.focus();
  });
  return new Promise<void>(resolve => {
    const interrupt = () => dialog.close();
    signal?.addEventListener('abort', interrupt);
    dialog.addEventListener('close', async () => {
      signal?.removeEventListener('abort', interrupt);
      window.clearTimeout(timer);
      motion.removeEventListener('change', syncMotion);
      window.removeEventListener('keydown', onEscape, true);
      dialog.remove();
      if (completed && markSeen && !signal?.aborted && isForumPlusActive()) {
        await safeStorageSet({ [sevenTvSeenKey]: version }, 'local');
      }
      resolve();
    }, { once: true });
  });
}
