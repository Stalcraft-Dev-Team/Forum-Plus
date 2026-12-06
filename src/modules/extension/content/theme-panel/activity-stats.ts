// @ts-nocheck
// Статистика активности (`renderActivityStats`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

// #94 Activity Stats View + Header Fast-Bar Controls
var statsGridEl = panel.querySelector('[data-stats-grid]');
var statsExtraEl = panel.querySelector('[data-stats-extra]');
var statsOpenFeedBtn = panel.querySelector('[data-stats-open-feed]');
var statsResetOpensBtn = panel.querySelector('[data-stats-reset-opens]');

function renderActivityStats() {
  if (!statsGridEl || !statsExtraEl || typeof core.computeActivitySummary !== 'function') return;
  var summary = core.computeActivitySummary(settings, threadsData, presets);
  statsGridEl.innerHTML = '';
  var primaryCards = [
    { val: summary.totalOpens, lbl: 'Переходов в темы' },
    { val: summary.uniqueRead, lbl: 'Прочитано уникальных' },
    { val: summary.postBookmarksCount, lbl: 'Закладок постов' },
    { val: summary.threadBookmarksCount, lbl: 'Закладок тем' }
  ];
  primaryCards.forEach(function (c) {
    var card = document.createElement('div');
    card.className = 'fp-stat-card';
    var v = document.createElement('span');
    v.className = 'fp-stat-val';
    v.textContent = String(c.val);
    var l = document.createElement('span');
    l.className = 'fp-stat-lbl';
    l.textContent = c.lbl;
    card.append(v, l);
    statsGridEl.appendChild(card);
  });

  statsExtraEl.innerHTML = '';
  var rows = [
    ['В истории посещений', summary.historyCount + ' / 25'],
    ['Заметок об авторах', String(summary.notesCount)],
    ['Важных авторов (VIP)', String(summary.vipCount)],
    ['Ключевых слов / стоп-слов', summary.keywordsCount + ' / ' + summary.stopWordsCount],
    ['Шрифтов / своих шаблонов', summary.catalogFontsCount + ' / ' + summary.presetsCount]
  ];
  rows.forEach(function (pair) {
    var r = document.createElement('div');
    r.className = 'fp-stats-row';
    var sp = document.createElement('span');
    sp.textContent = pair[0];
    var st = document.createElement('strong');
    st.textContent = pair[1];
    r.append(sp, st);
    statsExtraEl.appendChild(r);
  });
}

syncStatsUiHook = renderActivityStats;

if (statsOpenFeedBtn) {
  statsOpenFeedBtn.addEventListener('click', function () {
    if (typeof openBookmarksFeedModal === 'function') {
      openBookmarksFeedModal();
    }
  });
}
if (statsResetOpensBtn) {
  statsResetOpensBtn.addEventListener('click', function () {
    threadsData.stats = { totalOpens: 0 };
    lastCountedOpenKey = '';
    persistThreadsData();
    setStatus('Счётчик переходов в темы сброшен');
  });
}

panel.querySelectorAll('[data-open-tab]').forEach(function (btn) {
  btn.addEventListener('click', function () {
    var target = btn.dataset.openTab;
    if (target) {
      switchTab(target);
    }
  });
});
