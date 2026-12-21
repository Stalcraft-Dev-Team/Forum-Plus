// @ts-nocheck
// Отдельный анонс 7TV. Общая страница обновлений работает независимо.
const sevenTvSeenKey = 'fpp_last_seen_version';

function scheduleSevenTvIntro() {
  // На том же домене может открыться промежуточная страница защиты EXBO.
  if (window !== window.top || !document.querySelector('.App-content')) return;
  if (document.hidden) {
    document.addEventListener('visibilitychange', scheduleSevenTvIntro, { once: true });
    return;
  }

  async function checkVersion() {
    const data = await safeStorageGet(['fpp_7tv_intro_version', sevenTvSeenKey], 'local');
    const version = chrome.runtime.getManifest().version;
    if (data?.fpp_7tv_intro_version === version && data[sevenTvSeenKey] !== version) {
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

function openSevenTvIntro() {
  if (document.getElementById('fp-7tv-intro')) return;
  const version = chrome.runtime.getManifest().version;
  const dialog = document.createElement('dialog');
  dialog.id = 'fp-7tv-intro';
  dialog.dataset.fppPluginNode = 'seven-tv';
  dialog.setAttribute('aria-labelledby', 'fp-7tv-intro-title');
  dialog.setAttribute('aria-describedby', 'fp-7tv-intro-text');
  dialog.innerHTML = [
    '<div class="fp-7tv-sheet">',
    '  <span>Что нового в Forum+</span>',
    '  <h2 id="fp-7tv-intro-title">Смайлы 7TV</h2>',
    '  <img alt="Поиск смайлов по названию в каталоге 7TV">',
    '  <p id="fp-7tv-intro-text">Нажмите <strong>7TV</strong> справа на панели редактора. Найдите смайл по имени и нажмите на него для вставки. Звёздочка ☆ добавит его в избранное.</p>',
    '  <button type="button" disabled>Понятно (5с)</button>',
    '</div>'
  ].join('');
  const image = dialog.querySelector('img');
  image.onerror = () => { image.hidden = true; };
  image.src = chrome.runtime.getURL('assets/whats-new-7tv.gif');
  const button = dialog.querySelector('button');
  document.body.append(dialog);
  dialog.showModal();
  const deadline = performance.now() + 5000;

  function tick() {
    const remaining = Math.max(0, deadline - performance.now());
    const seconds = Math.ceil(remaining / 1000);
    button.disabled = seconds > 0;
    button.textContent = seconds ? 'Понятно (' + seconds + 'с)' : 'Понятно';
    if (seconds) window.setTimeout(tick, Math.ceil(remaining - (seconds - 1) * 1000));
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
      window.removeEventListener('keydown', onEscape, true);
      dialog.remove();
      await safeStorageSet({ [sevenTvSeenKey]: version }, 'local');
      resolve();
    }, { once: true });
  });
}
