'use strict';

// Asks for the optional access to images on other sites. permissions.request() needs a user
// gesture in an extension page, so it is called directly from the click handler.
// There is deliberately no revoke button: in Chrome, permissions.remove() with the broad
// patterns also withholds the required hosts (forum-cdn, dpaste), even when the broad access
// was never granted. Revoking is left to the browser's extension settings.
(function () {
  var ORIGINS = ['https://*/*', 'http://*/*'];
  var REASONS = {
    palette: 'Картинку на фоне не удалось загрузить, поэтому цвета темы подобрать не получилось.',
    png: 'Часть картинок не попала в PNG-снимок поста: их сайт не отдаёт картинки без этого разрешения.',
    save: 'Фото не удалось сохранить: его сайт не отдаёт картинку без этого разрешения.'
  };

  var reasonEl = document.getElementById('reason');
  var statusEl = document.getElementById('status');
  var grantBtn = document.getElementById('grant');
  var closeBtn = document.getElementById('close');

  var reason = new URLSearchParams(window.location.search).get('reason') || '';
  reasonEl.textContent = REASONS[reason] || '';
  reasonEl.hidden = !REASONS[reason];

  function setStatus(text, ok) {
    statusEl.textContent = text;
    statusEl.classList.toggle('ok', Boolean(ok));
  }

  function render(granted) {
    grantBtn.hidden = granted;
    closeBtn.textContent = granted ? 'Закрыть' : 'Не сейчас';
    if (granted) setStatus('Доступ выдан. Повторите действие на форуме.', true);
  }

  function closeSoon() {
    window.setTimeout(function () { window.close(); }, 1600);
  }

  chrome.permissions.contains({ origins: ORIGINS }, function (granted) {
    void chrome.runtime.lastError;
    render(Boolean(granted));
  });

  grantBtn.addEventListener('click', function () {
    chrome.permissions.request({ origins: ORIGINS }, function (granted) {
      if (chrome.runtime.lastError || !granted) {
        setStatus('Доступ не выдан. Остальные функции Forum+ работают как обычно.', false);
        return;
      }
      render(true);
      closeSoon();
    });
  });

  closeBtn.addEventListener('click', function () { window.close(); });
})();
