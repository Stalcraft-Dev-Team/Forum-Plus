// @ts-nocheck
// Карточки модулей в тематических разделах и в настройках (`renderModulesTab`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var modulesStyle = document.createElement('style');
modulesStyle.id = 'forumplus-modules-style';
modulesStyle.textContent = [
  '#exbo-qr-theme-panel .fp-mod-list{display:flex;flex-direction:column;gap:8px;}',
  '#exbo-qr-theme-panel [data-modules-section]:not(:empty){margin-bottom:10px;}',
  '#exbo-qr-theme-panel .fp-mod-card{display:flex;flex-direction:column;gap:7px;padding:10px 11px;border-radius:var(--fp-ext-card-radius);border:1px solid var(--fp-ext-border-soft);background:var(--fp-ext-card-inner);transition:border-color .22s ease,background .22s ease;}',
  '#exbo-qr-theme-panel .fp-mod-card.is-clickable{cursor:pointer;}',
  '#exbo-qr-theme-panel .fp-mod-card.is-clickable:hover{border-color:var(--fp-ext-border);background:var(--fp-ext-card);}',
  '#exbo-qr-theme-panel .fp-mod-card.is-open{border-color:var(--fp-ext-accent);box-shadow:inset 0 0 0 1px var(--fp-ext-accent);}',
  '#exbo-qr-theme-panel .fp-mod-card.is-soon{opacity:0.74;}',
  '#exbo-qr-theme-panel .fp-mod-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;}',
  '#exbo-qr-theme-panel .fp-mod-title{font-size:12.5px;font-weight:700;color:var(--fp-ext-title);line-height:1.25;}',
  '#exbo-qr-theme-panel .fp-mod-meta{font-size:10.5px;color:var(--fp-ext-muted);margin-top:2px;}',
  '#exbo-qr-theme-panel .fp-mod-badge{padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;white-space:nowrap;flex-shrink:0;}',
  '#exbo-qr-theme-panel .fp-mod-badge.is-on{background:rgba(16,185,129,0.18);color:#34d399;border:1px solid rgba(16,185,129,0.4);}',
  '#exbo-qr-theme-panel .fp-mod-badge.is-off{background:rgba(148,163,184,0.14);color:var(--fp-ext-muted);border:1px solid var(--fp-ext-border-soft);}',
  '#exbo-qr-theme-panel .fp-mod-badge.is-soon{background:rgba(245,158,11,0.14);color:#fbbf24;border:1px solid rgba(245,158,11,0.34);}',
  '#exbo-qr-theme-panel .fp-mod-badge.is-err{background:rgba(239,68,68,0.18);color:#fca5a5;border:1px solid rgba(239,68,68,0.42);}',
  '#exbo-qr-theme-panel .fp-mod-desc{font-size:11.5px;line-height:1.4;color:var(--fp-ext-text);white-space:pre-line;}',
  '#exbo-qr-theme-panel .fp-mod-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:4px;border-top:1px solid var(--fp-ext-border-soft);}',
  '#exbo-qr-theme-panel .fp-mod-open-btn{padding:4px 9px;font-size:11px;font-weight:650;border-radius:calc(var(--fp-ext-btn-radius) - 1px);}',
  '#exbo-qr-theme-panel .fp-mod-switch-wrap{display:inline-flex;align-items:center;gap:6px;margin-left:auto;font-size:11px;color:var(--fp-ext-muted);cursor:pointer;}',

  '#forumplus-plugin-side-panel{position:fixed;top:14px;bottom:14px;z-index:2147483001;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;background:var(--fp-ext-bg);background-image:var(--fp-ext-panel-overlay);backdrop-filter:blur(22px) saturate(180%);-webkit-backdrop-filter:blur(22px) saturate(180%);color:var(--fp-ext-text);border:1px solid var(--fp-ext-border);border-radius:var(--fp-ext-radius);box-shadow:var(--fp-ext-shadow);font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI","Inter",system-ui,sans-serif;animation:fp-tab-in .22s cubic-bezier(.16,1,.3,1);contain:layout style;transition:border-radius .2s ease;}',
  '#exbo-qr-theme-panel.fp-has-side-panel[data-side-dock="left"]{border-top-left-radius:0;border-bottom-left-radius:0;border-left-color:var(--fp-ext-border-soft);}',
  '#exbo-qr-theme-panel.fp-has-side-panel[data-side-dock="right"]{border-top-right-radius:0;border-bottom-right-radius:0;border-right-color:var(--fp-ext-border-soft);}',
  '#forumplus-plugin-side-panel[data-side="left"]:not(.is-stacked-fallback){border-top-right-radius:0;border-bottom-right-radius:0;border-right:0;}',
  '#forumplus-plugin-side-panel[data-side="right"]:not(.is-stacked-fallback){border-top-left-radius:0;border-bottom-left-radius:0;border-left:0;}',
  '#forumplus-plugin-side-panel[hidden]{display:none!important;}',
  '#forumplus-plugin-side-panel *{box-sizing:border-box;}',
  '#forumplus-plugin-side-panel[data-ext-theme="zone"],#forumplus-plugin-side-panel[data-ext-theme="cyberpunk"]{background-size:18px 18px;}',
  '#forumplus-plugin-side-panel .fp-panel-snowcap,#forumplus-plugin-side-panel .fp-panel-garland{display:none;pointer-events:none;}',
  '#forumplus-plugin-side-panel[data-ext-theme="newyear"] .fp-panel-snowcap{display:block;position:absolute;top:0;left:0;right:0;height:22px;z-index:4;overflow:hidden;filter:drop-shadow(0 3px 6px rgba(186,230,253,0.4));}',
  '#forumplus-plugin-side-panel[data-ext-theme="newyear"] .fp-panel-snowcap svg{width:100%;height:100%;display:block;}',
  '#forumplus-plugin-side-panel[data-ext-theme="newyear"] .fp-panel-garland{display:flex;align-items:flex-start;justify-content:space-between;position:absolute;top:4px;left:12px;right:12px;height:18px;z-index:5;}',
  '#forumplus-plugin-side-panel[data-ext-theme="newyear"] .fp-pg-bulb{width:8px;height:12px;border-radius:4px 4px 50% 50%;background:var(--bcol,#fbbf24);box-shadow:0 0 8px var(--bcol,#fbbf24),0 0 14px var(--bcol,#fbbf24);transform-origin:top center;animation:fp-pg-twinkle 1.9s ease-in-out infinite alternate;}',
  '#forumplus-plugin-side-panel[data-ext-theme="newyear"] .fp-pg-bulb:nth-child(4n+1){--bcol:#fb7185;animation-delay:0s;}',
  '#forumplus-plugin-side-panel[data-ext-theme="newyear"] .fp-pg-bulb:nth-child(4n+2){--bcol:#fde047;animation-delay:.45s;margin-top:2px;}',
  '#forumplus-plugin-side-panel[data-ext-theme="newyear"] .fp-pg-bulb:nth-child(4n+3){--bcol:#38bdf8;animation-delay:.9s;}',
  '#forumplus-plugin-side-panel[data-ext-theme="newyear"] .fp-pg-bulb:nth-child(4n){--bcol:#4ade80;animation-delay:1.35s;margin-top:2px;}',
  '#forumplus-plugin-side-panel[data-ext-theme="newyear"] .fp-plug-side-head{padding-top:25px;}',
  '#forumplus-plugin-side-panel[data-ext-theme="newyear"] .fp-plug-box,#forumplus-plugin-side-panel[data-ext-theme="newyear"] .qr-card{box-shadow:inset 0 2px 0 rgba(241,248,255,0.28);}',
  '#forumplus-plugin-side-panel .fp-plug-side-head{position:relative;z-index:2;display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:13px 14px 11px;border-bottom:1px solid var(--fp-ext-border-soft);flex-shrink:0;}',
  '#forumplus-plugin-side-panel .fp-plug-side-titles{min-width:0;flex:1;}',
  '#forumplus-plugin-side-panel h4{margin:0;font-size:14.5px;font-weight:750;color:var(--fp-ext-title);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
  '#forumplus-plugin-side-panel .fp-plug-side-sub{font-size:11px;color:var(--fp-ext-muted);margin-top:2px;}',
  '#forumplus-plugin-side-panel .fp-close-btn{width:28px;height:28px;padding:0;border-radius:var(--fp-ext-btn-radius);border:1px solid var(--fp-ext-border-soft);background:var(--fp-ext-btn);color:var(--fp-ext-title);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;transition:background .22s ease,border-color .22s ease;}',
  '#forumplus-plugin-side-panel .fp-close-btn:hover{background:var(--fp-ext-btn-hover);border-color:var(--fp-ext-border);}',
  '#forumplus-plugin-side-panel .fp-plug-side-body{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:11px 12px 14px;display:flex;flex-direction:column;gap:9px;}',
  '#forumplus-plugin-side-panel .fp-plug-side-body::-webkit-scrollbar{width:6px;}',
  '#forumplus-plugin-side-panel .fp-plug-side-body::-webkit-scrollbar-thumb{background:rgba(148,163,184,0.28);border-radius:999px;}',
  '#forumplus-plugin-side-panel .fp-plug-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px;padding:3px;border-radius:calc(var(--fp-ext-btn-radius) + 2px);background:var(--fp-ext-tab-track);border:1px solid var(--fp-ext-border-soft);flex-shrink:0;}',
  '#forumplus-plugin-side-panel .fp-plug-tab{padding:5px 3px;border:0;border-radius:var(--fp-ext-btn-radius);background:transparent;color:var(--fp-ext-muted);font:inherit;font-size:10.5px;font-weight:650;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:background .2s ease,color .2s ease;}',
  '#forumplus-plugin-side-panel .fp-plug-tab[aria-selected="true"]{background:var(--fp-ext-tab-pill);color:var(--fp-ext-title);box-shadow:0 2px 8px rgba(0,0,0,0.18);}',
  '#forumplus-plugin-side-panel .fp-plug-tab:hover:not([aria-selected="true"]){color:var(--fp-ext-title);background:rgba(255,255,255,0.04);}',
  '#forumplus-plugin-side-panel .fp-plug-box{border:1px solid var(--fp-ext-border-soft);border-radius:var(--fp-ext-card-radius);padding:10px;background:var(--fp-ext-card);display:flex;flex-direction:column;gap:8px;}',
  '#forumplus-plugin-side-panel .fp-plug-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:var(--fp-ext-text);}',
  '#forumplus-plugin-side-panel .fp-plug-row label{flex:1;cursor:pointer;line-height:1.3;}',
  '#forumplus-plugin-side-panel .fp-plug-subhint{display:block;font-size:10.5px;color:var(--fp-ext-muted);margin-top:1px;}',
  '#forumplus-plugin-side-panel .fp-switch{position:relative;appearance:none;-webkit-appearance:none;width:36px;height:20px;border-radius:999px;background:rgba(148,163,184,0.26);border:1px solid var(--fp-ext-border);cursor:pointer;flex-shrink:0;transition:background .28s ease,border-color .28s ease;}',
  '#forumplus-plugin-side-panel .fp-switch::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,0.35);transition:transform .3s cubic-bezier(.16,1,.3,1);}',
  '#forumplus-plugin-side-panel .fp-switch:checked{background:var(--fp-ext-primary);border-color:var(--fp-ext-accent);}',
  '#forumplus-plugin-side-panel .fp-switch:checked::after{transform:translateX(16px);}',
  '#forumplus-plugin-side-panel .fp-plug-seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;}',
  '#forumplus-plugin-side-panel .fp-plug-seg button{padding:5px 6px;border-radius:var(--fp-ext-btn-radius);border:1px solid var(--fp-ext-border-soft);background:var(--fp-ext-card-inner);color:var(--fp-ext-muted);font:inherit;font-size:11px;font-weight:600;cursor:pointer;}',
  '#forumplus-plugin-side-panel .fp-plug-seg button[aria-pressed="true"]{background:var(--fp-ext-btn-hover);border-color:var(--fp-ext-accent);color:var(--fp-ext-title);}',
  '#forumplus-plugin-side-panel .fp-plug-search{width:100%;padding:6px 9px;border-radius:var(--fp-ext-btn-radius);border:1px solid var(--fp-ext-border);background:var(--fp-ext-input);color:var(--fp-ext-text);font:inherit;font-size:12px;}',
  '#forumplus-plugin-side-panel .fp-plug-sec-title{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;font-weight:700;color:var(--fp-ext-title);}',
  '#forumplus-plugin-side-panel .fp-plug-pill.is-ok{padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;background:rgba(16,185,129,0.18);color:#34d399;border:1px solid rgba(16,185,129,0.4);}',
  '#forumplus-plugin-side-panel .fp-plug-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;}',
  '#forumplus-plugin-side-panel .fp-plug-metric{display:flex;flex-direction:column;gap:2px;padding:7px 8px;border-radius:calc(var(--fp-ext-card-radius) - 2px);border:1px solid var(--fp-ext-border-soft);background:var(--fp-ext-card-inner);}',
  '#forumplus-plugin-side-panel .fp-plug-metric strong{font-size:16px;font-weight:750;color:var(--fp-ext-accent);font-variant-numeric:tabular-nums;line-height:1.15;}',
  '#forumplus-plugin-side-panel .fp-plug-metric span{font-size:10.5px;color:var(--fp-ext-muted);}',
  '#forumplus-plugin-side-panel .fp-plug-top-list{display:flex;flex-direction:column;gap:5px;}',
  '#forumplus-plugin-side-panel .fp-plug-top-row{display:grid;grid-template-columns:minmax(0,1fr) 74px auto;align-items:center;gap:7px;font-size:11px;}',
  '#forumplus-plugin-side-panel .fp-plug-top-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--fp-ext-text);display:inline-flex;align-items:center;gap:4px;}',
  '#forumplus-plugin-side-panel .fp-plug-top-bar{height:6px;border-radius:999px;background:rgba(148,163,184,0.2);overflow:hidden;}',
  '#forumplus-plugin-side-panel .fp-plug-top-bar i{display:block;height:100%;border-radius:999px;background:var(--fp-ext-accent);}',
  '#forumplus-plugin-side-panel .fp-plug-muted{font-size:11px;color:var(--fp-ext-muted);line-height:1.4;}',
  '#forumplus-plugin-side-panel .fp-qr-presets{display:flex;flex-wrap:wrap;gap:5px;}',
  '#forumplus-plugin-side-panel .fp-qr-preset-btn{padding:4px 8px;border-radius:var(--fp-ext-btn-radius);border:1px solid var(--fp-ext-border-soft);background:var(--fp-ext-card-inner);color:var(--fp-ext-title);font:inherit;font-size:10.5px;font-weight:600;cursor:pointer;}',
  '#forumplus-plugin-side-panel .fp-qr-preset-btn:hover{border-color:var(--fp-ext-accent);background:var(--fp-ext-btn-hover);}',
  '#forumplus-plugin-side-panel .fp-qr-fav-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;}',
  '#forumplus-plugin-side-panel .fp-qr-fav-chip{position:relative;height:34px;padding:0;border-radius:var(--fp-ext-btn-radius);border:1px solid var(--fp-ext-border-soft);background:var(--fp-ext-card-inner);color:var(--fp-ext-title);font-size:16px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:border-color .18s ease,background .18s ease,transform .15s ease;}',
  '#forumplus-plugin-side-panel .fp-qr-fav-chip:hover{background:var(--fp-ext-btn-hover);border-color:var(--fp-ext-border);transform:translateY(-1px);}',
  '#forumplus-plugin-side-panel .fp-qr-fav-chip.is-selected{border-color:var(--fp-ext-accent);background:var(--fp-ext-btn-hover);box-shadow:inset 0 0 0 1px var(--fp-ext-accent);}',
  '#forumplus-plugin-side-panel .fp-qr-fav-idx{position:absolute;top:2px;right:3px;font-size:8.5px;font-weight:800;color:var(--fp-ext-accent);line-height:1;}',
  '#forumplus-plugin-side-panel .fp-qr-emoji-img{width:18px;height:18px;object-fit:contain;display:block;pointer-events:none;}',
  '#forumplus-plugin-side-panel .fp-qr-chance-bar{height:8px;border-radius:999px;background:rgba(148,163,184,0.22);overflow:hidden;border:1px solid var(--fp-ext-border-soft);}',
  '#forumplus-plugin-side-panel .fp-qr-chance-bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--fp-ext-primary),var(--fp-ext-accent));transition:width .25s ease;}',
  '#forumplus-plugin-side-panel .fp-qr-roll-res{padding:8px 10px;border-radius:var(--fp-ext-btn-radius);border:1px solid var(--fp-ext-border);background:var(--fp-ext-card-inner);font-size:12px;color:var(--fp-ext-title);}',
  '#forumplus-plugin-side-panel .fp-plug-actions{display:flex;gap:6px;flex-wrap:wrap;}',
  '#forumplus-plugin-side-panel .fp-plug-actions button{flex:1;min-width:110px;padding:7px 9px;border-radius:var(--fp-ext-btn-radius);border:1px solid var(--fp-ext-border-soft);background:var(--fp-ext-btn);color:var(--fp-ext-title);font:inherit;font-size:11.5px;font-weight:600;cursor:pointer;transition:background .2s ease,border-color .2s ease;}',
  '#forumplus-plugin-side-panel .fp-plug-actions button:hover{background:var(--fp-ext-btn-hover);border-color:var(--fp-ext-accent);}',
  '#forumplus-plugin-side-panel .fp-plug-actions button.qr-primary{background:var(--fp-ext-primary);border-color:var(--fp-ext-primary);color:var(--fp-ext-on-primary);}',
  '#forumplus-plugin-side-panel .fp-plug-actions button.qr-primary:hover{background:var(--fp-ext-primary-hover);border-color:var(--fp-ext-primary-hover);}',
  '@media(max-width:480px){#forumplus-plugin-side-panel{top:8px;bottom:8px;left:8px!important;right:8px!important;width:auto!important;z-index:2147483002;}}'
].join('\n');
document.documentElement.appendChild(modulesStyle);
var pendingModuleToggles = Object.create(null);

var modulePanelSections = {
  'thread-preview': { group: 'feed', terms: 'предпросмотр тем' },
  'exbo-quick-reaction': { group: 'editor', terms: 'быстрые реакции быстрый ответ' },
  'true-ignore': { group: 'authors', terms: 'игнор чс чёрный список' },
  'zone-anonymizer': { group: 'authors', terms: 'анонимизация скрыть ники позывные' }
};

function renderModulesTab() {
  var lists = panel.querySelectorAll('[data-modules-list], [data-modules-section]');
  var api = window.__FPP_PLUGIN_SYSTEM__;
  if (!api || typeof api.getSnapshots !== 'function') return;

  var items = api.getSnapshots();
  var openId = api.getOpenPanelPluginId?.();
  lists.forEach(function (list) {
    var group = list.dataset.modulesSection;
    var cards = items.filter(function (mod) {
      return !group || modulePanelSections[mod.id]?.group === group;
    }).map(function (mod) {
      return buildModuleCard(mod, api, openId, !group);
    });
    var focusedCard = list.contains(document.activeElement) && document.activeElement.closest('[data-module-id]');
    var focusedExampleControl = document.activeElement?.closest('.fp-setting-example') && document.activeElement;
    var focusSelector = document.activeElement?.matches('.fp-mod-open-btn') ? '.fp-mod-open-btn' : '.fp-switch';
    var previousExample = list.querySelector('.fp-setting-example');
    var nextExample = cards.find(function (card) { return card.dataset.moduleId === 'thread-preview'; })?.querySelector('.fp-setting-example');
    if (previousExample && nextExample) nextExample.replaceWith(previousExample);
    list.replaceChildren(...cards);
    if (focusedCard) {
      var replacement = cards.find(function (card) { return card.dataset.moduleId === focusedCard.dataset.moduleId; });
      (focusedExampleControl || replacement?.querySelector(focusSelector) || replacement)?.focus({ preventScroll: true });
    }
  });
  syncPanelSectionCounts();
}

function buildModuleCard(mod, api, openId, showDetails) {
  var isSoon = mod.status === 'soon';
  var isPending = Boolean(pendingModuleToggles[mod.id]);
  var canOpen = !isSoon && mod.enabled && mod.hasPanel;
  var isOpen = Boolean(openId && openId === mod.id);

  var card = document.createElement('div');
  card.className = 'fp-mod-card' +
    (isSoon ? ' is-soon' : '') +
    (canOpen ? ' is-clickable' : '') +
    (isOpen ? ' is-open' : '');
  card.dataset.moduleId = mod.id;
  card.dataset.searchTerms = modulePanelSections[mod.id]?.terms || '';
  card.tabIndex = -1;

  var head = document.createElement('div');
  head.className = 'fp-mod-head';

  var titleWrap = document.createElement('div');
  var title = document.createElement('div');
  title.className = 'fp-mod-title';
  title.textContent = mod.name;
  var meta = document.createElement('div');
  meta.className = 'fp-mod-meta';
  meta.textContent = 'v' + mod.version + ' · ' + mod.author;
  titleWrap.appendChild(title);
  if (showDetails) titleWrap.appendChild(meta);

  var badge = document.createElement('span');
  badge.className = 'fp-mod-badge ' + (
    isSoon ? 'is-soon' : mod.hasError ? 'is-err' : mod.enabled ? 'is-on' : 'is-off'
  );
  badge.textContent = isSoon
    ? 'Скоро / Пустой слот'
    : mod.hasError
      ? 'Ошибка'
      : mod.enabled
        ? (globalEnabled ? 'Активен' : 'Приостановлен')
        : 'Выключен';

  head.append(titleWrap, badge);

  var desc = document.createElement('div');
  desc.className = 'fp-mod-desc';
  desc.textContent = mod.description;

  var foot = document.createElement('div');
  foot.className = 'fp-mod-foot';

  if (!isSoon) {
    var openBtn = null;
    if (canOpen) {
      openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'fp-mod-open-btn';
      openBtn.disabled = isPending;
      openBtn.textContent = isOpen ? 'Закрыть настройки' : 'Настроить';
      openBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (pendingModuleToggles[mod.id]) return;
        api.openModulePanel(mod.id);
        renderModulesTab();
      });
      foot.appendChild(openBtn);
    }

    var switchLbl = document.createElement('label');
    switchLbl.className = 'fp-mod-switch-wrap';
    switchLbl.addEventListener('click', function (ev) { ev.stopPropagation(); });

    var switchTxt = document.createElement('span');
    switchTxt.textContent = mod.enabled ? 'Вкл' : 'Выкл';

    var sw = document.createElement('input');
    sw.type = 'checkbox';
    sw.className = 'fp-switch';
    sw.checked = Boolean(mod.enabled);
    sw.disabled = isPending;
    sw.setAttribute('aria-label', 'Включить модуль ' + mod.name);
    sw.addEventListener('change', async function () {
      if (pendingModuleToggles[mod.id]) return;
      var nextOn = sw.checked;
      pendingModuleToggles[mod.id] = true;
      // Оба переключателя отображают один сохранённый результат операции.
      panel.querySelectorAll('[data-module-id="' + CSS.escape(mod.id) + '"] input, [data-module-id="' + CSS.escape(mod.id) + '"] button').forEach(function (control) {
        control.disabled = true;
      });
      try {
        var result = await api.setModuleEnabled(mod.id, nextOn);
        if (result?.ok === false) {
          setStatus('Не удалось переключить модуль «' + mod.name + '»');
        } else if (result?.needsReload) {
          setStatus('Обновите страницу для применения');
        } else {
          setStatus('Модуль «' + mod.name + '» ' + (nextOn ? 'включён' : 'выключен'));
        }
      } catch (_err) {
        setStatus('Не удалось переключить модуль «' + mod.name + '»');
      } finally {
        delete pendingModuleToggles[mod.id];
        renderModulesTab();
      }
    });

    switchLbl.append(switchTxt, sw);
    foot.appendChild(switchLbl);

    card.addEventListener('click', function () {
      if (pendingModuleToggles[mod.id] || !mod.enabled || !mod.hasPanel) return;
      api.openModulePanel(mod.id);
      renderModulesTab();
    });
  } else {
    var soonHint = document.createElement('span');
    soonHint.style.cssText = 'font-size:10.5px;color:var(--fp-ext-muted);';
    soonHint.textContent = 'Изолированный слот готов к подключению';
    foot.appendChild(soonHint);
  }

  card.append(head, desc, foot);
  if (mod.id === 'thread-preview') card.appendChild(createSettingExample('thread-preview'));
  return card;
}

syncModulesUiHook = renderModulesTab;
renderModulesTab();
