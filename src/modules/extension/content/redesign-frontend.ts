// @ts-nocheck
// Концепт STALZONE: hero-шапка вместо штатной шапки, заголовок секции и возврат к ленте в теме (`syncStalzoneRedesignFrontend`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var stalzoneRedesignHero = null;
var stalzoneRedesignState = {
  outsideHandler: null,
  keyHandler: null,
  subClickHandler: null,
  profileSig: '',
  notifSig: '',
  searchTimer: 0,
  searchAbort: null
};

var STALZONE_REDESIGN_MENUS = [
  {
    id: 'game',
    label: 'STALZONE',
    links: [
      ['Сайт', 'https://stalzone.com/', 'globe'],
      ['Лаунчер', 'https://stalzone.net/start', 'launcher'],
      ['Steam', 'https://store.steampowered.com/app/1818450/STALZONE/', 'steam'],
      ['VK Play', 'https://vkplay.ru/play/game/stalzone-18774/', 'vk']
    ]
  },
  {
    id: 'social',
    label: 'Социальные сети',
    links: [
      ['Discord', 'https://discord.gg/stalzonerus', 'discord'],
      ['VK', 'https://vk.com/stalzone', 'vk'],
      ['Telegram', 'https://t.me/stalzone', 'telegram'],
      ['YouTube', 'https://www.youtube.com/@stalzone_rus', 'youtube'],
      ['Twitch', 'https://www.twitch.tv/exbo_official', 'twitch'],
      ['TikTok', 'https://www.tiktok.com/@stalcraft_rus', 'tiktok'],
      ['STALZONE: Store', 'https://stalzone.store', 'store']
    ]
  },
  {
    id: 'tools',
    label: 'Инструменты STALZONE',
    links: [
      ['SZ WIKI', 'https://stalzone.wiki/', 'wiki'],
      ['SZ Сборки', 'https://stalzone.wiki/builds-calculator', 'builds'],
      ['SZ Карта', 'https://stalzone.wiki/maps', 'map'],
      ['SZ ТТК', 'https://stalzone.wiki/ttk', 'shield'],
      ['SZ Торговля', 'https://stalcraft.trade/', 'shop']
    ]
  }
];

var STALZONE_REDESIGN_MENU_GLYPHS = {
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>',
  launcher: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M12 17v4m-5 0h10"/></svg>',
  steam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><circle cx="15.5" cy="8.5" r="2.1"/><circle cx="8" cy="15" r="2.4"/><path d="M9.8 13.5 13.8 10"/></svg>',
  vk: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M3 7h3.2c.4 2.6 1.4 4.5 3 5.4V7h3v5.2c1.4-.2 2.6-1.5 3.4-3.2H19c-.8 2.5-2.2 4.1-3.6 4.8 1.5.7 2.9 2.1 3.6 4.2h-3.5c-.6-1.5-1.7-2.6-3.2-2.9V18h-1C7.5 18 4.3 14.9 3 7Z"/></svg>',
  discord: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M5.5 6.5C7 5.8 8.5 5.4 10 5.2l.5 1c1-.2 2-.2 3 0l.5-1c1.5.2 3 .6 4.5 1.3 1.5 2.2 2.3 5 2.2 7.8-1.4 1-3 1.7-4.6 2.1l-.9-1.5c.5-.2 1-.5 1.5-.8-1.7.7-3.4 1-5.2 1s-3.5-.3-5.2-1c.5.3 1 .6 1.5.8l-.9 1.5c-1.6-.4-3.2-1.1-4.6-2.1-.1-2.8.7-5.6 2.2-7.8Z"/><circle cx="9.2" cy="12.4" r="1.2" fill="#0d1712"/><circle cx="14.8" cy="12.4" r="1.2" fill="#0d1712"/></svg>',
  telegram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m21 4-3 16-6-4-3 3v-5L3 11Z"/><path d="m9 14 12-10"/></svg>',
  youtube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="3.5"/><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none"/></svg>',
  twitch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v11l-4 4h-3l-3 2H8v-2H4Z"/><path d="M10 8v4m5-4v4"/></svg>',
  tiktok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4c.5 2.2 1.9 3.6 4 4v3c-1.6 0-3-.5-4-1.3V15a5 5 0 1 1-4-4.9v3.1a2 2 0 1 0 1 1.8Z"/></svg>',
  store: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h14l1 12H4Z"/><path d="M8 8a4 4 0 0 1 8 0"/><path d="M9.5 13c1.8-1 3.5-1 5 0-1.5 2-3.2 2-5 0Z"/></svg>',
  wiki: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M3 6h3l2 9 2-9h2l2 9 2-9h3l-3.5 12h-2.6L12 11.5 10.1 18H7.5Z"/></svg>',
  builds: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8m-8 4h1m3 0h1m3 0h1M9 15h1m3 0h1m3 0h1M9 18h1m3 0h1m3 0h1"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2ZM9 4v14m6-12v14"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 5.5v5.7c0 4.2 2.9 7.3 7 9.3 4.1-2 7-5.1 7-9.3V5.5Zm-3 6 6 6m0-6-6 6"/></svg>',
  shop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h16l1 3H3ZM5 12v8h14v-8M9 20v-5h6v5"/><path d="M4 9 5.5 5h13L20 9"/></svg>'
};

function stalzoneRedesignIcon(kind) {
  var icons = {
    plus: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 4v16M4 12h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M20 10a8 8 0 1 0 0 6M20 4v6h-6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    forum: '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M4 4h16q1 0 1 1v11H9l-5 4v-4H3V5q0-1 1-1ZM7 8h10M7 12h6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M20 12H4m7 7-7-7 7-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    bell: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3zM10 20q2 2 4 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    caret: '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    note: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 4H4v16h16v-8M9 15l1-4L19 2l3 3-9 9z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    pin: '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="m14 3 7 7m-2-2-5 6-1 5-8-8 5-1 6-5M9 15l-6 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    flag: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    user: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="7.5" r="4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M4.5 20c.6-3.8 3.6-6 7.5-6s6.9 2.2 7.5 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    settings: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h9M19 18h1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="15" cy="6" r="2.2" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="9" cy="12" r="2.2" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="16" cy="18" r="2.2" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
    sun: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    moon: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    logout: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M10 4H5q-1 0-1 1v14q0 1 1 1h5M14 8l4 4-4 4M18 12H9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  return icons[kind] || '';
}

function stalzoneRedesignEsc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stalzoneRedesignForumLogoUrl() {
  if (window.chrome && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
    return chrome.runtime.getURL('icons/stalzone-logo.svg');
  }
  return '';
}

function syncStalzoneRedesignForumLogo() {
  var logoSrc = stalzoneRedesignForumLogoUrl();
  if (!logoSrc) return;
  document.querySelectorAll('.App-footer .ThemeBaseFooter-logo img, .Header-logo').forEach(function (img) {
    if (!img.hasAttribute('data-fp-rd-orig-src')) {
      img.setAttribute('data-fp-rd-orig-src', img.getAttribute('src') || '');
      img.setAttribute('data-fp-rd-orig-alt', img.getAttribute('alt') || '');
    }
    if (img.getAttribute('src') !== logoSrc) img.setAttribute('src', logoSrc);
    img.setAttribute('alt', 'Логотип форума');
    img.classList.add('fp-rd-forum-logo');
  });
}

function restoreStalzoneRedesignForumLogo() {
  document.querySelectorAll('img.fp-rd-forum-logo').forEach(function (img) {
    if (img.hasAttribute('data-fp-rd-orig-src')) {
      var src = img.getAttribute('data-fp-rd-orig-src');
      if (src) img.setAttribute('src', src);
      else img.removeAttribute('src');
      img.removeAttribute('data-fp-rd-orig-src');
    }
    if (img.hasAttribute('data-fp-rd-orig-alt')) {
      var alt = img.getAttribute('data-fp-rd-orig-alt');
      if (alt) img.setAttribute('alt', alt);
      else img.removeAttribute('alt');
      img.removeAttribute('data-fp-rd-orig-alt');
    }
    img.classList.remove('fp-rd-forum-logo');
  });
}

function stalzoneRedesignMenuHtml(menu) {
  return menu.links.map(function (link) {
    var glyph = STALZONE_REDESIGN_MENU_GLYPHS[link[2]] || '';
    return '<a class="fp-rd-dd-item" role="menuitem" href="' + stalzoneRedesignEsc(link[1]) + '" target="_blank" rel="noopener noreferrer">' +
      '<span class="fp-rd-mi" aria-hidden="true">' + glyph + '</span>' +
      stalzoneRedesignEsc(link[0]) + '</a>';
  }).join('');
}

function stalzoneRedesignCloseDropdowns(except) {
  if (!stalzoneRedesignHero) return;
  stalzoneRedesignHero.querySelectorAll('.fp-rd-dd.open').forEach(function (dd) {
    if (dd !== except) {
      dd.classList.remove('open');
      var trigger = dd.querySelector('[data-fp-rd-dd-trigger]');
      if (trigger) trigger.setAttribute('aria-expanded', 'false');
    }
  });
}

function stalzoneRedesignToggleDropdown(dd) {
  var willOpen = !dd.classList.contains('open');
  stalzoneRedesignCloseDropdowns(dd);
  dd.classList.toggle('open', willOpen);
  var trigger = dd.querySelector('[data-fp-rd-dd-trigger]');
  if (trigger) trigger.setAttribute('aria-expanded', String(willOpen));
}

function stalzoneRedesignCloseSearch() {
  if (!stalzoneRedesignHero) return;
  var box = stalzoneRedesignHero.querySelector('.fp-rd-search');
  var panel = stalzoneRedesignHero.querySelector('.fp-rd-search-panel');
  if (box) box.classList.remove('open');
  if (panel) panel.hidden = true;
}

function stalzoneRedesignSetSearchPanel(html, open) {
  if (!stalzoneRedesignHero) return;
  var box = stalzoneRedesignHero.querySelector('.fp-rd-search');
  var panel = stalzoneRedesignHero.querySelector('.fp-rd-search-panel');
  if (!box || !panel) return;
  panel.innerHTML = html;
  panel.hidden = !open;
  box.classList.toggle('open', Boolean(open));
}

function stalzoneRedesignRunSearch(query) {
  var q = String(query || '').trim();
  if (!q) {
    stalzoneRedesignSetSearchPanel('', false);
    return;
  }
  if (stalzoneRedesignState.searchAbort) {
    try { stalzoneRedesignState.searchAbort.abort(); } catch (_e) {}
  }
  var controller = typeof AbortController === 'function' ? new AbortController() : null;
  stalzoneRedesignState.searchAbort = controller;
  stalzoneRedesignSetSearchPanel('<div class="fp-rd-search-empty">Поиск…</div>', true);
  fetch('/api/discussions?filter[q]=' + encodeURIComponent(q) + '&page[limit]=7', {
    credentials: 'same-origin',
    headers: { Accept: 'application/vnd.api+json' },
    signal: controller ? controller.signal : undefined
  }).then(function (response) {
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.json();
  }).then(function (json) {
    if (stalzoneRedesignState.searchAbort !== controller) return;
    var items = Array.isArray(json && json.data) ? json.data : [];
    if (!items.length) {
      stalzoneRedesignSetSearchPanel('<div class="fp-rd-search-empty">Темы не найдены</div>', true);
      return;
    }
    var html = items.map(function (item) {
      var attrs = item.attributes || {};
      var slug = attrs.slug || item.id;
      return '<a class="fp-rd-search-item" href="/d/' + stalzoneRedesignEsc(slug) + '">' +
        '<strong>' + stalzoneRedesignEsc(attrs.title || 'Без названия') + '</strong>' +
        '<span>' + stalzoneRedesignEsc(attrs.commentCount != null ? attrs.commentCount + ' ответов' : '') + '</span>' +
      '</a>';
    }).join('');
    stalzoneRedesignSetSearchPanel(html, true);
  }).catch(function (error) {
    if (error && error.name === 'AbortError') return;
    if (stalzoneRedesignState.searchAbort !== controller) return;
    stalzoneRedesignSetSearchPanel('<div class="fp-rd-search-empty">Поиск временно недоступен</div>', true);
  });
}

function stalzoneRedesignForwardButtons(cloneRoot, originalRoot) {
  if (!cloneRoot || !originalRoot) return;
  var originals = originalRoot.querySelectorAll('button');
  cloneRoot.querySelectorAll('button').forEach(function (button, index) {
    button.addEventListener('click', function (event) {
      var original = originals[index];
      if (!original) return;
      event.preventDefault();
      original.click();
    });
  });
}

function stalzoneRedesignFindNotifications() {
  // FoF DraftsDropdown наследует NotificationsDropdown и получает тот же класс,
  // поэтому выбираем именно уведомления по колокольчику/пункту меню, а не черновики.
  var candidates = Array.prototype.slice.call(
    document.querySelectorAll('.App-header .NotificationsDropdown, .App-header .item-notifications .Dropdown, .App-header [class*="NotificationsDropdown"]')
  );
  var fallback = null;
  for (var i = 0; i < candidates.length; i++) {
    var root = candidates[i];
    if (!root) continue;
    var li = root.closest ? root.closest('li') : null;
    var liClass = li ? String(li.className || '') : '';
    if (/draft|черновик/i.test(liClass)) continue;
    if (root.querySelector('.fa-edit, .fa-file, .fa-pen')) continue;
    var hasBell = Boolean(root.querySelector('.fa-bell, [class*="bell" i]'));
    var label = String(root.textContent || '').toLowerCase();
    if (hasBell || /notif|уведомл/.test(liClass.toLowerCase() + ' ' + label)) return root;
    if (!fallback) fallback = root;
  }
  return fallback;
}

function stalzoneRedesignFindSession() {
  return document.querySelector('.App-header .SessionDropdown, .App-header .item-session .Dropdown');
}

function stalzoneRedesignRefreshNotifications(hero) {
  var original = stalzoneRedesignFindNotifications();
  var trigger = hero.querySelector('[data-fp-rd-notifications-trigger]');
  var panel = hero.querySelector('[data-fp-rd-notifications-panel]');
  if (!trigger || !panel) return;
  if (!original) {
    if (stalzoneRedesignState.notifSig !== 'guest') {
      stalzoneRedesignState.notifSig = 'guest';
      trigger.innerHTML = stalzoneRedesignIcon('bell');
      panel.innerHTML = '<div class="fp-rd-search-empty">Войдите, чтобы видеть уведомления</div>';
    }
    return;
  }
  var origMenu = original.querySelector('.Dropdown-menu');
  var countEl = original.querySelector('.NotificationsDropdown-unread');
  var count = countEl ? String(countEl.textContent || '').trim() : '';
  if (count === '0') count = '';
  var menuHtml = origMenu ? origMenu.innerHTML : '';
  var sig = count + '|' + menuHtml;
  if (stalzoneRedesignState.notifSig === sig) return;
  stalzoneRedesignState.notifSig = sig;
  trigger.innerHTML = stalzoneRedesignIcon('bell') + (count ? '<span class="fp-rd-badge">' + stalzoneRedesignEsc(count) + '</span>' : '');
  panel.innerHTML = '';
  if (origMenu && origMenu.children.length) {
    var menu = origMenu.cloneNode(true);
    menu.classList.add('fp-rd-cloned-menu');
    panel.appendChild(menu);
    stalzoneRedesignForwardButtons(panel, origMenu);
  } else if (!origMenu) {
    panel.innerHTML = '<div class="fp-rd-search-empty">Уведомлений пока нет</div>';
  } else {
    panel.innerHTML = '<div class="fp-rd-search-empty">Загрузка уведомлений…</div>';
  }
}

function stalzoneRedesignPrimeNotifications() {
  var original = stalzoneRedesignFindNotifications();
  if (!original) return;
  var origMenu = original.querySelector('.Dropdown-menu');
  var origToggle = original.querySelector('.Dropdown-toggle');
  if (origToggle && (!origMenu || !origMenu.children.length)) {
    try { origToggle.click(); } catch (_error) {}
  }
  if (stalzoneRedesignHero) {
    window.setTimeout(function () {
      if (stalzoneRedesignHero) stalzoneRedesignRefreshNotifications(stalzoneRedesignHero);
    }, 350);
    window.setTimeout(function () {
      if (stalzoneRedesignHero) stalzoneRedesignRefreshNotifications(stalzoneRedesignHero);
    }, 1100);
  }
}

function stalzoneRedesignProfileMenuGlyph(text, href) {
  var value = String(text || '').trim().toLowerCase();
  if (value.indexOf('профиль') === 0 || value.indexOf('profile') === 0 || /^\/u\//.test(href)) return 'user';
  if (value.indexOf('настройк') === 0 || value.indexOf('settings') === 0) return 'settings';
  if (value.indexOf('светл') !== -1 || value.indexOf('light') !== -1) return 'sun';
  if (value.indexOf('тёмн') !== -1 || value.indexOf('темн') !== -1 || value.indexOf('dark') !== -1) return 'moon';
  if (value.indexOf('выйт') === 0 || value.indexOf('выход') === 0 || value.indexOf('log out') === 0 || value.indexOf('logout') === 0) return 'logout';
  return '';
}

function stalzoneRedesignSetProfileMenuLabel(item, text) {
  var label = item.querySelector('.Button-label, .Dropdown-label');
  if (!label) {
    item.querySelectorAll('span').forEach(function (span) {
      if (label) return;
      if (span.classList.contains('fp-rd-mi') || span.classList.contains('icon') || span.classList.contains('Button-icon')) return;
      if (span.querySelector('.icon, .Button-icon, i')) return;
      label = span;
    });
  }
  if (label) {
    label.textContent = text;
    return;
  }
  var textNode = null;
  Array.prototype.forEach.call(item.childNodes, function (node) {
    if (node.nodeType === 3 && String(node.textContent || '').trim()) textNode = node;
  });
  if (textNode) textNode.textContent = text;
  else item.appendChild(document.createTextNode(text));
}

function stalzoneRedesignDecorateProfileMenu(menu) {
  menu.querySelectorAll('a, button').forEach(function (item) {
    item.querySelectorAll('.icon, .Button-icon, i').forEach(function (icon) { icon.remove(); });
    if (item.querySelector('.fp-rd-mi')) return;
    var href = String(item.getAttribute('href') || '');
    var glyph = stalzoneRedesignProfileMenuGlyph(item.textContent, href);
    if (!glyph) return;
    var mark = document.createElement('span');
    mark.className = 'fp-rd-mi';
    mark.setAttribute('aria-hidden', 'true');
    mark.innerHTML = stalzoneRedesignIcon(glyph);
    item.insertBefore(mark, item.firstChild);
  });
}

function stalzoneRedesignRefreshProfile(hero) {
  var original = stalzoneRedesignFindSession();
  var trigger = hero.querySelector('[data-fp-rd-profile-trigger]');
  var panel = hero.querySelector('[data-fp-rd-profile-panel]');
  if (!trigger || !panel) return;
  if (!original) {
    var loginBtn = document.querySelector('.App-header .item-logIn .LogInButton, .App-header .LogInButton');
    if (stalzoneRedesignState.profileSig !== 'guest') {
      stalzoneRedesignState.profileSig = 'guest';
      trigger.innerHTML = '<span class="fp-rd-profile-avatar">?</span>';
      trigger.setAttribute('title', 'Войти');
      trigger.setAttribute('aria-label', 'Войти');
      panel.innerHTML = loginBtn ? '<button type="button" class="fp-rd-dd-item" data-fp-rd-guest-login>Войти на форум</button>' : '<div class="fp-rd-search-empty">Вход недоступен</div>';
    }
    var guestLogin = panel.querySelector('[data-fp-rd-guest-login]');
    if (guestLogin && loginBtn) {
      guestLogin.onclick = function (event) {
        event.preventDefault();
        loginBtn.click();
      };
    }
    return;
  }
  var origMenu = original.querySelector('.Dropdown-menu');
  var nameEl = original.querySelector('.username, .Button-label');
  var name = nameEl ? String(nameEl.textContent || '').trim() : 'Профиль';
  var avatarImg = original.querySelector('.Avatar img, img.Avatar, img');
  var avatarSrc = avatarImg ? String(avatarImg.currentSrc || avatarImg.getAttribute('src') || '') : '';
  var menuHtml = origMenu ? origMenu.innerHTML : '';
  var sig = name + '|' + avatarSrc + '|' + menuHtml;
  if (stalzoneRedesignState.profileSig === sig) return;
  stalzoneRedesignState.profileSig = sig;
  var avatarHtml = avatarSrc
    ? '<span class="fp-rd-profile-avatar"><img src="' + stalzoneRedesignEsc(avatarSrc) + '" alt=""></span>'
    : '<span class="fp-rd-profile-avatar">' + stalzoneRedesignEsc(name.slice(0, 1).toUpperCase() || '?') + '</span>';
  trigger.innerHTML = avatarHtml;
  trigger.setAttribute('title', name);
  trigger.setAttribute('aria-label', 'Профиль: ' + name);
  panel.innerHTML = '';
  if (origMenu && origMenu.children.length) {
    var menu = origMenu.cloneNode(true);
    menu.classList.add('fp-rd-cloned-menu');
    panel.appendChild(menu);
    var profileItem = null;
    menu.querySelectorAll('a, button').forEach(function (item) {
      if (profileItem) return;
      var text = String(item.textContent || '').trim().toLowerCase();
      var href = String(item.getAttribute('href') || '');
      if (text === 'профиль' || text === 'profile' || /^\/u\//.test(href)) profileItem = item;
    });
    if (profileItem) {
      stalzoneRedesignSetProfileMenuLabel(profileItem, 'Профиль: ' + name);
    }
    stalzoneRedesignDecorateProfileMenu(menu);
    stalzoneRedesignForwardButtons(panel, origMenu);
  } else {
    panel.innerHTML = '<div class="fp-rd-search-empty">Меню профиля загружается…</div>';
  }
}

function createStalzoneRedesignHero() {
  var hero = document.createElement('section');
  hero.className = 'fp-rd-hero';
  hero.setAttribute('data-fpp-plugin-node', 'stalzone-redesign-hero');
  hero.setAttribute('aria-label', 'Шапка форума');

  var headerLogo = document.querySelector('.App-header .Header-logo');
  var logoSrc = stalzoneRedesignForumLogoUrl() || (headerLogo && headerLogo.getAttribute('src')) || '/assets/logo-mc7qzhak.png';

  var menusHtml = STALZONE_REDESIGN_MENUS.map(function (menu) {
    return '<div class="fp-rd-dd" data-fp-rd-dd="' + menu.id + '">' +
      '<button type="button" class="fp-rd-menu-trigger" data-fp-rd-dd-trigger aria-expanded="false" aria-haspopup="menu">' +
        '<span>' + stalzoneRedesignEsc(menu.label) + '</span>' + stalzoneRedesignIcon('caret') +
      '</button>' +
      '<div class="fp-rd-dd-panel" role="menu">' + stalzoneRedesignMenuHtml(menu) + '</div>' +
    '</div>';
  }).join('');

  var path = location.pathname;
  var isIndex = path === '/' || path === '';
  var isFollowing = path.indexOf('/following') === 0;
  var isPrivate = path.indexOf('/private') === 0;

  hero.innerHTML =
    '<div class="fp-rd-hero-top">' +
      '<div class="fp-rd-hero-left">' +
        '<a class="fp-rd-brand" href="/" aria-label="На главную">' +
          '<img class="fp-rd-exbo" src="' + stalzoneRedesignEsc(logoSrc) + '" alt="Логотип форума">' +
        '</a>' +
        menusHtml +
        '<a class="fp-rd-support" href="https://support.exbo.net/ru" target="_blank" rel="noopener noreferrer">Служба поддержки</a>' +
      '</div>' +
      '<div class="fp-rd-hero-right">' +
        '<div class="fp-rd-search" role="search" aria-label="Поиск">' +
          stalzoneRedesignIcon('search') +
          '<input class="fp-rd-search-input" type="search" placeholder="Поиск" aria-label="Поиск" autocomplete="off" spellcheck="false">' +
          '<div class="fp-rd-search-panel" hidden></div>' +
        '</div>' +
        '<div class="fp-rd-dd fp-rd-notifications" data-fp-rd-dd="notifications">' +
          '<button type="button" class="fp-rd-tool-btn" data-fp-rd-dd-trigger data-fp-rd-notifications-trigger aria-label="Уведомления" aria-expanded="false" aria-haspopup="menu">' + stalzoneRedesignIcon('bell') + '</button>' +
          '<div class="fp-rd-dd-panel fp-rd-notif-panel" role="menu" data-fp-rd-notifications-panel></div>' +
        '</div>' +
        '<div class="fp-rd-dd fp-rd-profile" data-fp-rd-dd="profile">' +
          '<button type="button" class="fp-rd-tool-btn fp-rd-profile-btn" data-fp-rd-dd-trigger data-fp-rd-profile-trigger aria-label="Профиль" aria-expanded="false" aria-haspopup="menu"><span class="fp-rd-profile-avatar">?</span></button>' +
          '<div class="fp-rd-dd-panel fp-rd-profile-panel" role="menu" data-fp-rd-profile-panel></div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="fp-rd-hero-bottom">' +
      '<nav class="fp-rd-subnav" aria-label="Лента">' +
        '<a class="' + (isIndex ? 'chosen' : '') + '" href="/">Лента</a>' +
        '<a class="' + (isFollowing ? 'chosen' : '') + '" href="/following">Подписки</a>' +
        '<a class="' + (isPrivate ? 'chosen' : '') + '" href="/private">Переписки</a>' +
      '</nav>' +
      '<div class="fp-rd-hero-actions">' +
        '<a class="fp-rd-ghost fp-rd-ghost-icon" href="/drafts" title="Черновики" aria-label="Черновики">' + stalzoneRedesignIcon('note') + '</a>' +
        '<button type="button" class="fp-rd-primary" data-fp-rd-new-topic>' + stalzoneRedesignIcon('plus') + '<span>Создать тему</span></button>' +
      '</div>' +
    '</div>';

  hero.addEventListener('click', function (event) {
    var trigger = event.target && event.target.closest ? event.target.closest('[data-fp-rd-dd-trigger]') : null;
    if (trigger) {
      var dd = trigger.closest('.fp-rd-dd');
      if (dd) {
        event.preventDefault();
        event.stopPropagation();
        stalzoneRedesignToggleDropdown(dd);
        if (dd.getAttribute('data-fp-rd-dd') === 'notifications' && dd.classList.contains('open')) {
          stalzoneRedesignPrimeNotifications();
        }
        return;
      }
    }
    var newTopic = event.target && event.target.closest ? event.target.closest('[data-fp-rd-new-topic]') : null;
    if (newTopic) {
      event.preventDefault();
      var original = document.querySelector('.IndexPage-newDiscussion, .App-primaryControl .Button--primary');
      if (original) original.click();
    }
  });

  var searchInput = hero.querySelector('.fp-rd-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', function () {
      window.clearTimeout(stalzoneRedesignState.searchTimer);
      var value = searchInput.value;
      stalzoneRedesignState.searchTimer = window.setTimeout(function () {
        stalzoneRedesignRunSearch(value);
      }, 240);
    });
    searchInput.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        stalzoneRedesignCloseSearch();
        searchInput.blur();
        return;
      }
      if (event.key === 'Enter') {
        var first = hero.querySelector('.fp-rd-search-item');
        if (first && first.getAttribute('href')) {
          event.preventDefault();
          location.href = first.getAttribute('href');
        }
      }
    });
    searchInput.addEventListener('focus', function () {
      if (searchInput.value.trim()) stalzoneRedesignRunSearch(searchInput.value);
    });
  }

  stalzoneRedesignState.notifSig = '';
  stalzoneRedesignState.profileSig = '';
  stalzoneRedesignRefreshNotifications(hero);
  stalzoneRedesignRefreshProfile(hero);
  return hero;
}

function createStalzoneRedesignSectionHead() {
  var head = document.createElement('div');
  head.className = 'fp-rd-sechead';
  head.setAttribute('data-fpp-plugin-node', 'stalzone-redesign-sechead');
  head.innerHTML =
    '<div class="fp-rd-sechead-title">' + stalzoneRedesignIcon('forum') + '<h2>Обсуждения</h2></div>' +
    '<div class="fp-rd-sechead-actions" data-fp-rd-sechead-actions></div>';
  head.addEventListener('click', function (event) {
    var button = event.target && event.target.closest ? event.target.closest('[data-fp-rd-refresh]') : null;
    if (!button) return;
    window.location.reload();
  });
  return head;
}

function stalzoneRedesignSetSidebarTagsLabel(link) {
  var labelEl = link.querySelector('.Button-label') || link.querySelector('span');
  if (labelEl) {
    if (String(labelEl.textContent || '').trim() !== 'Все теги') labelEl.textContent = 'Все теги';
    return;
  }
  var textNode = null;
  Array.prototype.forEach.call(link.childNodes, function (node) {
    if (node.nodeType === 3 && String(node.textContent || '').trim()) textNode = node;
  });
  if (textNode) {
    textNode.textContent = 'Все теги';
    return;
  }
  if (!link.querySelector('svg, img, i')) link.textContent = 'Все теги';
}

function stalzoneRedesignHideSidebarDuplicates(indexPage) {
  if (!indexPage) return;
  indexPage.querySelectorAll('.IndexPage-nav .item-newDiscussion, .IndexPage-nav .App-primaryControl').forEach(function (item) {
    item.classList.add('fp-rd-sidebar-hidden');
  });
  var nav = indexPage.querySelector('.IndexPage-nav .item-nav');
  if (!nav) return;
  var ignoredTexts = { 'все темы': 1, 'подписки': 1, 'переписки': 1 };
  var ignoredHrefs = { '/': 1, '/following': 1, '/private': 1 };
  nav.querySelectorAll('.Dropdown-menu > li').forEach(function (li) {
    var link = li.querySelector('a');
    if (!link) return;
    var text = String(link.textContent || '').trim().toLowerCase();
    var href = String(link.getAttribute('href') || '').trim();
    if (href === '/tags' || text === 'теги' || text === 'все теги') {
      li.classList.remove('fp-rd-sidebar-hidden');
      stalzoneRedesignSetSidebarTagsLabel(link);
      return;
    }
    var hide = Boolean(ignoredTexts[text] || ignoredHrefs[href]);
    li.classList.toggle('fp-rd-sidebar-hidden', hide);
  });
}

function stalzoneRedesignFindSubscriptionControl(item) {
  var menu = item.querySelector('.DiscussionListItem-controls .Dropdown-menu');
  if (!menu) return null;
  var direct = menu.querySelector('.item-subscription button, .item-subscription a');
  if (direct) return direct;
  var found = null;
  menu.querySelectorAll('button, a').forEach(function (control) {
    if (found) return;
    var icon = control.querySelector('.icon, i');
    var cls = icon ? String(icon.className || '') : '';
    var text = String(control.textContent || '').toLowerCase() + ' ' + String(control.className || '').toLowerCase();
    if (cls.indexOf('fa-star') !== -1 || cls.indexOf('fa-eye') !== -1 || /избран|закладк|подпис|отслед|follow|favorite/.test(text)) {
      found = control;
    }
  });
  return found;
}

function stalzoneRedesignSyncFeedFavorite(item) {
  var content = item.querySelector(':scope > .DiscussionListItem-content');
  if (!content) return;
  var source = stalzoneRedesignFindSubscriptionControl(item);
  var existing = content.querySelector(':scope > .fp-rd-feed-flag');
  if (!source) {
    if (existing) existing.remove();
    return;
  }
  var sourceRow = source.closest('li');
  if (sourceRow) sourceRow.classList.add('fp-rd-menu-pulled');
  if (!existing) {
    existing = document.createElement('button');
    existing.type = 'button';
    existing.className = 'fp-rd-feed-flag';
    existing.setAttribute('data-fpp-plugin-node', 'stalzone-redesign-flag');
    existing.innerHTML = stalzoneRedesignIcon('flag');
    existing.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      var current = stalzoneRedesignFindSubscriptionControl(item);
      if (!current) return;
      current.click();
      window.setTimeout(function () {
        if (item.isConnected) stalzoneRedesignSyncFeedFavorite(item);
      }, 350);
    });
    content.appendChild(existing);
  }
  var icon = source.querySelector('.icon, i');
  var iconClass = icon ? String(icon.className || '') : '';
  var sourceText = String(source.textContent || '').toLowerCase();
  var active = (iconClass.indexOf('far') !== -1 && iconClass.indexOf('fa-star') !== -1) ||
    /убрать|удалить|отписаться|отслеживание|unfollow|remove/.test(sourceText);
  existing.classList.toggle('is-active', active);
  var label = active ? 'Убрать из избранного' : 'Добавить в избранное';
  existing.title = label;
  existing.setAttribute('aria-label', label);
  existing.setAttribute('aria-pressed', active ? 'true' : 'false');
}

function stalzoneRedesignSyncFeedCorners(indexPage) {
  if (!indexPage) return;
  var rows = Array.prototype.slice.call(indexPage.querySelectorAll('.DiscussionList-discussions > li'));
  var visible = [];
  rows.forEach(function (li) {
    var item = li.querySelector(':scope > .DiscussionListItem');
    if (item) item.classList.remove('fp-rd-feed-first', 'fp-rd-feed-last');
    if (!item || li.classList.contains('fp-thread-snoozed')) return;
    if (window.getComputedStyle(li).display === 'none' || window.getComputedStyle(item).display === 'none') return;
    visible.push(item);
  });
  if (visible.length) {
    visible[0].classList.add('fp-rd-feed-first');
    visible[visible.length - 1].classList.add('fp-rd-feed-last');
  }
}

function stalzoneRedesignEnhanceFeed(indexPage) {
  if (!indexPage) return;
  indexPage.querySelectorAll('.DiscussionList-discussions .DiscussionListItem').forEach(function (item) {
    var terminal = item.querySelector('.DiscussionListItem-info .item-terminalPost');
    if (terminal && terminal.getAttribute('data-fp-rd-clean') !== '1') {
      var wrapper = terminal.firstElementChild;
      var username = wrapper ? wrapper.querySelector('.username') : null;
      var timeEl = wrapper ? wrapper.querySelector('time') : null;
      if (wrapper && username && timeEl) {
        terminal.setAttribute('data-fp-rd-clean', '1');
        wrapper.querySelectorAll('.icon').forEach(function (icon) { icon.remove(); });
        var textNodes = [];
        var walker = document.createTreeWalker(wrapper, NodeFilter.SHOW_TEXT, null);
        while (walker.nextNode()) textNodes.push(walker.currentNode);
        var dotInserted = false;
        textNodes.forEach(function (node) {
          if (username.contains(node) || timeEl.contains(node)) return;
          if (!String(node.textContent || '').trim()) return;
          if (!dotInserted) {
            node.textContent = ' · ';
            dotInserted = true;
          } else {
            node.textContent = '';
          }
        });
      }
    }
    stalzoneRedesignSyncFeedFavorite(item);
  });
  stalzoneRedesignSyncFeedCorners(indexPage);
}

function createStalzoneRedesignThreadBack() {
  var link = document.createElement('a');
  link.className = 'fp-rd-back';
  link.href = '/';
  link.setAttribute('data-fpp-plugin-node', 'stalzone-redesign-back');
  link.innerHTML = stalzoneRedesignIcon('back') + '<span>Все темы</span>';
  return link;
}

function createStalzoneRedesignScrollTop() {
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'fp-rd-scroll-top';
  btn.setAttribute('data-fpp-plugin-node', 'stalzone-redesign-scroll-top');
  btn.title = 'В начало темы';
  btn.setAttribute('aria-label', 'В начало темы');
  btn.innerHTML = '<span class="fp-rd-scroll-top-glyph" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg></span>';
  btn.addEventListener('click', function () {
    var pathMatch = String(window.location.pathname || '').match(/^(\/d\/[^/]+?)(?:\/\d+)?\/?$/);
    if (pathMatch) {
      var firstUrl = pathMatch[1] + '/1';
      if (window.location.pathname !== firstUrl) {
        window.location.assign(firstUrl);
        return;
      }
    }
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); }
    catch (_e) { window.scrollTo(0, 0); }
  });
  return btn;
}

function stalzoneRedesignSubscriptionLabel(button) {
  if (button.classList.contains('SubscriptionMenu-button--follow')) return 'Вы подписаны';
  if (button.classList.contains('SubscriptionMenu-button--ignore')) return 'Тема скрыта';
  return 'Подписаться';
}

function syncStalzoneRedesignScrubberControls(root) {
  var controls = [
    ['.Scrubber-first', 'В самый верх'],
    ['.Scrubber-last', 'В самый низ']
  ];
  controls.forEach(function (entry) {
    var btn = root.querySelector(entry[0]);
    if (!btn) return;
    if (btn.getAttribute('title') !== entry[1]) btn.setAttribute('title', entry[1]);
    if (btn.getAttribute('aria-label') !== entry[1]) btn.setAttribute('aria-label', entry[1]);
    if (btn.dataset.fpScrubberKey !== '1') {
      btn.dataset.fpScrubberKey = '1';
      btn.setAttribute('role', 'button');
      btn.setAttribute('tabindex', '0');
      btn.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        btn.click();
      });
    }
  });
}

function syncStalzoneRedesignThreadControls(discussionPage) {
  if (!discussionPage) return;
  var menu = discussionPage.querySelector('.DiscussionPage-nav .SubscriptionMenu');
  if (!menu) return;
  var mainBtn = null;
  var candidates = menu.querySelectorAll('.SubscriptionMenu-button');
  for (var i = 0; i < candidates.length; i++) {
    if (!candidates[i].classList.contains('Dropdown-toggle')) { mainBtn = candidates[i]; break; }
  }
  if (!mainBtn) return;
  mainBtn.classList.add('fp-rd-sub-main');
  if (!mainBtn.hasAttribute('data-toggle')) mainBtn.setAttribute('data-toggle', 'dropdown');
  if (!mainBtn.hasAttribute('aria-haspopup')) mainBtn.setAttribute('aria-haspopup', 'menu');
  var labelText = stalzoneRedesignSubscriptionLabel(mainBtn);
  var labelEl = mainBtn.querySelector('.Button-label');
  if (labelEl && labelEl.textContent !== labelText) {
    labelEl.textContent = labelText;
  }
}

function stalzoneRedesignUpdateComposerPlaceholder(textarea, overlay) {
  if (!overlay) return;
  var hide = document.activeElement === textarea || String(textarea.value || '').length > 0;
  overlay.classList.toggle('is-hidden', hide);
}

function syncStalzoneRedesignComposerPlaceholder() {
  var editors = document.querySelectorAll('.Composer textarea.Composer-flexible, .Composer textarea.TextEditor-editor, .Composer .TextEditor textarea');
  for (var i = 0; i < editors.length; i++) {
    var ta = editors[i];
    var marked = ta.getAttribute('data-fp-rd-ph') === '1';
    var nativePh = ta.getAttribute('placeholder') || '';
    if (!marked && !/написать ответ/i.test(nativePh)) continue;
    if (!marked) {
      ta.setAttribute('data-fp-rd-ph', '1');
      ta.setAttribute('data-fp-rd-ph-orig', nativePh);
    }
    if (nativePh) ta.setAttribute('placeholder', '');
    var host = ta.closest('.TextEditor-editorContainer') || ta.parentElement;
    if (!host) continue;
    host.classList.add('fp-rd-composer-host');
    var overlay = host.querySelector('.fp-rd-composer-placeholder');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = 'fp-rd-composer-placeholder';
      overlay.setAttribute('aria-hidden', 'true');
      overlay.innerHTML =
        '<div class="fp-rd-composer-ph-title">ВЛЕТЕТЬ В ТРЕД</div>' +
        '<div class="fp-rd-composer-ph-sub">Этим глупцам не выжить без твоей мудрости!</div>';
      host.appendChild(overlay);
    }
    stalzoneRedesignUpdateComposerPlaceholder(ta, overlay);
    if (!ta.__fpRdPhBound) {
      ta.__fpRdPhBound = true;
      var refresh = function () {
        var hostEl = this.closest('.TextEditor-editorContainer') || this.parentElement;
        stalzoneRedesignUpdateComposerPlaceholder(this, hostEl ? hostEl.querySelector('.fp-rd-composer-placeholder') : null);
      };
      ta.addEventListener('focus', refresh);
      ta.addEventListener('blur', refresh);
      ta.addEventListener('input', refresh);
    }
  }
}

function syncStalzoneRedesignReplyPlaceholder() {
  var headers = document.querySelectorAll('.ReplyPlaceholder .Post-header');
  for (var i = 0; i < headers.length; i++) {
    var head = headers[i];
    if (head.querySelector('.fp-rd-reply-ph-text')) continue;
    var walker = document.createTreeWalker(head, NodeFilter.SHOW_TEXT, null);
    var textNode;
    while ((textNode = walker.nextNode())) {
      if (/написать ответ/i.test(textNode.nodeValue || '')) {
        var span = document.createElement('span');
        span.className = 'fp-rd-reply-ph-text';
        span.setAttribute('data-fp-rd-orig', textNode.nodeValue);
        span.textContent = 'Влететь в тред';
        textNode.parentNode.replaceChild(span, textNode);
        break;
      }
    }
  }
}

function stalzoneRedesignOnSubscriptionClick(event) {
  var target = event.target;
  if (!target || typeof target.closest !== 'function') return;
  var mainBtn = target.closest('.DiscussionPage-nav .SubscriptionMenu > .SubscriptionMenu-button');
  if (mainBtn) {
    event.preventDefault();
    event.stopImmediatePropagation();
    var menu = mainBtn.parentElement;
    var toggle = null;
    if (menu) {
      for (var i = 0; i < menu.children.length; i++) {
        var child = menu.children[i];
        if (child.classList && child.classList.contains('Dropdown-toggle')) { toggle = child; break; }
      }
    }
    if (toggle) toggle.click();
    return;
  }
  var option = target.closest('.DiscussionPage-nav .SubscriptionMenu .SubscriptionMenuItem');
  if (option) {
    var optionLabel = option.querySelector('strong') || option;
    var optionText = String(optionLabel.textContent || '').toLowerCase();
    var nextLabel = '';
    if (optionText.indexOf('скры') !== -1) nextLabel = 'Тема скрыта';
    else if (optionText.indexOf('отпис') !== -1) nextLabel = 'Подписаться';
    else if (optionText.indexOf('подпис') !== -1) nextLabel = 'Вы подписаны';
    var subMenu = option.closest('.SubscriptionMenu');
    var subBtn = subMenu ? subMenu.querySelector('.SubscriptionMenu-button:not(.Dropdown-toggle)') : null;
    if (subBtn && nextLabel) {
      var subLabelEl = subBtn.querySelector('.Button-label');
      if (subLabelEl) subLabelEl.textContent = nextLabel;
    }
    var page = option.closest('.DiscussionPage');
    if (page) {
      [0, 80, 250, 600, 1200].forEach(function (delay) {
        window.setTimeout(function () {
          syncStalzoneRedesignThreadControls(page);
        }, delay);
      });
    }
  }
}

function removeStalzoneRedesignNodes() {
  document.querySelectorAll('[data-fpp-plugin-node^="stalzone-redesign-"]').forEach(function (node) {
    node.remove();
  });
  document.querySelectorAll('.fp-rd-thread-page').forEach(function (node) {
    node.classList.remove('fp-rd-thread-page');
  });
  document.querySelectorAll('.fp-rd-user-offline').forEach(function (node) { node.remove(); });
  document.querySelectorAll('.SubscriptionMenu .fp-rd-sub-main').forEach(function (btn) {
    btn.classList.remove('fp-rd-sub-main');
    btn.removeAttribute('data-toggle');
    btn.removeAttribute('aria-haspopup');
  });
  document.querySelectorAll('.Composer textarea[data-fp-rd-ph="1"]').forEach(function (ta) {
    var orig = ta.getAttribute('data-fp-rd-ph-orig') || '';
    if (orig) ta.setAttribute('placeholder', orig);
    ta.removeAttribute('data-fp-rd-ph');
    ta.removeAttribute('data-fp-rd-ph-orig');
  });
  document.querySelectorAll('.fp-rd-composer-placeholder').forEach(function (el) { el.remove(); });
  document.querySelectorAll('.fp-rd-composer-host').forEach(function (el) { el.classList.remove('fp-rd-composer-host'); });
  document.querySelectorAll('.ReplyPlaceholder .fp-rd-reply-ph-text').forEach(function (span) {
    var orig = span.getAttribute('data-fp-rd-orig');
    if (orig !== null) span.textContent = orig;
    span.classList.remove('fp-rd-reply-ph-text');
    span.removeAttribute('data-fp-rd-orig');
  });
  if (stalzoneRedesignState.subClickHandler) {
    document.removeEventListener('click', stalzoneRedesignState.subClickHandler, true);
    stalzoneRedesignState.subClickHandler = null;
  }
  if (stalzoneRedesignState.outsideHandler) {
    document.removeEventListener('click', stalzoneRedesignState.outsideHandler);
    stalzoneRedesignState.outsideHandler = null;
  }
  if (stalzoneRedesignState.keyHandler) {
    document.removeEventListener('keydown', stalzoneRedesignState.keyHandler);
    stalzoneRedesignState.keyHandler = null;
  }
  window.clearTimeout(stalzoneRedesignState.searchTimer);
  if (stalzoneRedesignState.searchAbort) {
    try { stalzoneRedesignState.searchAbort.abort(); } catch (_e) {}
    stalzoneRedesignState.searchAbort = null;
  }
  stalzoneRedesignHero = null;
  stalzoneRedesignState.profileSig = '';
  stalzoneRedesignState.notifSig = '';
}

function syncStalzoneRedesignFrontend() {
  var active = Boolean(
    isForumPlusActive() &&
    settings && settings.ui && settings.ui.redesignStalzoneEnabled
  );
  var root = document.documentElement;
  if (!root) return;

  if (!active) {
    restoreStalzoneRedesignForumLogo();
    removeStalzoneRedesignNodes();
    root.style.removeProperty('--fp-rd-hero-image');
    root.style.removeProperty('--fp-rd-glyph-pattern');
    return;
  }

  if (window.chrome && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
    root.style.setProperty('--fp-rd-hero-image', 'url("' + chrome.runtime.getURL('icons/redesign-hero.jpg') + '")');
    root.style.setProperty('--fp-rd-glyph-pattern', 'url("' + chrome.runtime.getURL('icons/stalzone-faction-glyphs.svg') + '")');
  }
  syncStalzoneRedesignForumLogo();

  var indexPage = document.querySelector('.IndexPage');
  var discussionPage = document.querySelector('.DiscussionPage');
  var host = indexPage || discussionPage || document.querySelector('.App-content');
  if (!host) return;

  if (!stalzoneRedesignHero || !stalzoneRedesignHero.isConnected) {
    document.querySelectorAll('[data-fpp-plugin-node="stalzone-redesign-hero"]').forEach(function (old) { old.remove(); });
    stalzoneRedesignHero = createStalzoneRedesignHero();
  }
  if (host.firstElementChild !== stalzoneRedesignHero) {
    host.insertBefore(stalzoneRedesignHero, host.firstChild);
  }
  if (stalzoneRedesignHero.parentElement !== host) {
    host.insertBefore(stalzoneRedesignHero, host.firstChild);
  }

  if (!stalzoneRedesignState.outsideHandler) {
    stalzoneRedesignState.outsideHandler = function (event) {
      if (!stalzoneRedesignHero) return;
      if (!stalzoneRedesignHero.contains(event.target)) {
        stalzoneRedesignCloseDropdowns(null);
        stalzoneRedesignCloseSearch();
      }
    };
    stalzoneRedesignState.keyHandler = function (event) {
      if (event.key !== 'Escape') return;
      stalzoneRedesignCloseDropdowns(null);
      stalzoneRedesignCloseSearch();
    };
    document.addEventListener('click', stalzoneRedesignState.outsideHandler);
    document.addEventListener('keydown', stalzoneRedesignState.keyHandler);
  }

  if (!stalzoneRedesignState.subClickHandler) {
    stalzoneRedesignState.subClickHandler = stalzoneRedesignOnSubscriptionClick;
    document.addEventListener('click', stalzoneRedesignState.subClickHandler, true);
  }

  stalzoneRedesignRefreshNotifications(stalzoneRedesignHero);
  stalzoneRedesignRefreshProfile(stalzoneRedesignHero);

  if (indexPage) {
    var list = indexPage.querySelector('.DiscussionList');
    var feedUl = indexPage.querySelector('.DiscussionList-discussions') || list;
    if (feedUl) {
      var existingHead = indexPage.querySelector('.fp-rd-sechead');
      if (!existingHead) existingHead = createStalzoneRedesignSectionHead();
      if (feedUl.previousElementSibling !== existingHead) {
        feedUl.parentElement.insertBefore(existingHead, feedUl);
      }
    }
    var oldHead = indexPage.querySelector('.fp-rd-sechead');
    if (oldHead && feedUl && oldHead.parentElement !== feedUl.parentElement) {
      feedUl.parentElement.insertBefore(oldHead, feedUl);
    }
    var sectionHead = indexPage.querySelector('.fp-rd-sechead');
    var sectionActions = sectionHead ? sectionHead.querySelector('[data-fp-rd-sechead-actions]') : null;
    var listToolbar = indexPage.querySelector('.IndexPage-toolbar');
    if (sectionActions) {
      if (listToolbar && listToolbar.parentElement !== sectionActions) {
        sectionActions.appendChild(listToolbar);
      } else if (!listToolbar && !sectionActions.querySelector('[data-fp-rd-refresh]')) {
        sectionActions.innerHTML =
          '<button type="button" class="fp-rd-icon-btn" data-fp-rd-refresh title="Обновить обсуждения" aria-label="Обновить обсуждения">' + stalzoneRedesignIcon('refresh') + '</button>';
      }
    }
    stalzoneRedesignHideSidebarDuplicates(indexPage);
    stalzoneRedesignEnhanceFeed(indexPage);
    var pinTitle = indexPage.querySelector('.fp-pinned-carousel-title');
    if (pinTitle && !pinTitle.querySelector('.fp-rd-pin-glyph')) {
      var pinGlyph = document.createElement('span');
      pinGlyph.className = 'fp-rd-pin-glyph';
      pinGlyph.innerHTML = stalzoneRedesignIcon('pin');
      pinTitle.insertBefore(pinGlyph, pinTitle.firstChild);
    }
  }

  if (discussionPage) {
    discussionPage.classList.add('fp-rd-thread-page');
    var heroBlock = discussionPage.querySelector('.DiscussionHero');
    var heroContainer = heroBlock ? heroBlock.querySelector('.container') : null;
    var insertAnchor = heroContainer;
    var backRef = discussionPage.querySelector('.fp-rd-back');
    if (!backRef) {
      backRef = createStalzoneRedesignThreadBack();
      if (heroContainer) {
        heroContainer.insertBefore(backRef, heroContainer.firstChild);
      } else if (heroBlock) {
        heroBlock.insertBefore(backRef, heroBlock.firstChild);
      }
    }
    if (heroContainer) {
      var heroItems = heroContainer.querySelector('.DiscussionHero-items');
      var metaHost = heroItems || heroContainer;
      var metaEl = discussionPage.querySelector('.fp-rd-thread-meta');
      if (!metaEl) {
        metaEl = document.createElement(heroItems ? 'li' : 'div');
        metaEl.className = 'fp-rd-thread-meta';
      }
      if (metaEl.parentElement !== metaHost) {
        metaHost.appendChild(metaEl);
      }
      if (metaEl.tagName !== (heroItems ? 'LI' : 'DIV')) {
        var replacement = document.createElement(heroItems ? 'li' : 'div');
        replacement.className = 'fp-rd-thread-meta';
        metaEl.replaceWith(replacement);
        metaEl = replacement;
        if (metaEl.parentElement !== metaHost) metaHost.appendChild(metaEl);
      }
      var streamNode = discussionPage.querySelector('.DiscussionPage-stream');
      var countText = '';
      var scrubberCount = discussionPage.querySelector('.PostStreamScrubber .Scrubber-count');
      if (scrubberCount) {
        countText = String(scrubberCount.textContent || '').trim();
      }
      if (!countText && streamNode) {
        var numberedPosts = streamNode.querySelectorAll('.PostStream-item[data-type="comment"][data-number]');
        if (numberedPosts.length) countText = String(numberedPosts.length);
      }
      var authorName = '';
      var authorNode = streamNode
        ? streamNode.querySelector('.PostStream-item[data-number="1"] .PostUser-name .username, .PostStream-item[data-number="1"] .PostUser-name a')
        : null;
      if (!authorNode && streamNode) {
        authorNode = streamNode.querySelector('.PostStream-item:first-child .PostUser-name .username, .PostStream-item:first-child .PostUser-name a');
      }
      if (authorNode) {
        authorName = String(authorNode.textContent || '').replace(/^@+/, '').trim();
      }
      var parts = [];
      if (countText) parts.push(countText + ' сообщений');
      if (authorName) parts.push(authorName);
      var metaText = parts.join(' · ');
      if (metaEl.textContent !== metaText) metaEl.textContent = metaText;
      if (metaEl.parentElement !== metaHost) metaHost.appendChild(metaEl);
    }
    syncStalzoneRedesignScrubberControls(discussionPage);
    syncStalzoneRedesignThreadControls(discussionPage);
    var scrollTopBtn = document.querySelector('.fp-rd-scroll-top');
    if (!scrollTopBtn) {
      scrollTopBtn = createStalzoneRedesignScrollTop();
      document.body.appendChild(scrollTopBtn);
    }
  } else {
    var staleScrollTop = document.querySelector('.fp-rd-scroll-top');
    if (staleScrollTop) staleScrollTop.remove();
  }
  syncStalzoneRedesignComposerPlaceholder();
  syncStalzoneRedesignReplyPlaceholder();

  document.querySelectorAll('[data-fpp-plugin-node^="stalzone-redesign-"]').forEach(function (node) {
    if (!node.isConnected) node.remove();
  });
}

syncStalzoneRedesignFrontendHook = syncStalzoneRedesignFrontend;
