// @ts-nocheck
// Общие стеклянные подложки и движущийся блик боковой навигации.

var liquidNavMenus = new Map();
var liquidNavDesktop = window.matchMedia?.('(min-width: 768px)');
var liquidNavMenuSelector = '.sideNav .Dropdown-menu, .IndexPage-nav .Dropdown-menu';
var liquidNavActionSelector = ':scope > li > a[href], :scope > li > button:not([disabled])';

function mountLiquidNavigation(menu) {
  var chrome = document.createElement('li');
  chrome.className = 'fp-liquid-nav-chrome';
  chrome.setAttribute('aria-hidden', 'true');
  var drop = document.createElement('span');
  drop.className = 'fp-liquid-nav-drop';
  chrome.appendChild(drop);
  menu.appendChild(chrome);
  menu.setAttribute('data-fp-liquid-nav', '');
  var events = new AbortController();
  var options = { signal: events.signal };
  var actions = new Set();
  var hovered = null;
  var frame = 0;
  var blocks = [];

  function setDrop(link) {
    if (!link || !actions.has(link)) {
      drop.classList.remove('is-visible');
      return;
    }
    var menuRect = menu.getBoundingClientRect();
    var rect = link.getBoundingClientRect();
    if (!rect.height) {
      drop.classList.remove('is-visible');
      return;
    }
    drop.style.transform = 'translateY(' + (rect.top - menuRect.top - menu.clientTop + 2) + 'px) scaleY(' + ((rect.height - 4) / 40) + ')';
    drop.classList.add('is-visible');
  }

  function activeAction() {
    return Array.from(actions).find(function (link) {
      return link.matches('.active, [aria-current]:not([aria-current="false"])') || link.parentElement.classList.contains('active');
    });
  }

  function syncBlocks() {
    frame = 0;
    if (chrome.parentElement !== menu) menu.appendChild(chrome);
    var menuRect = menu.getBoundingClientRect();
    var groups = [];
    var group = null;
    var previousWasTag = false;
    var nextActions = new Set();
    for (var row of Array.from(menu.children)) {
      if (row === chrome || !row.getClientRects().length) continue;
      var link = row.querySelector(':scope > a[href], :scope > button:not([disabled])');
      if (!link || row.matches('.Dropdown-separator, .Dropdown-header')) {
        group = null;
        continue;
      }
      var rect = link.getBoundingClientRect();
      if (!rect.height) continue;
      var isTag = link.tagName === 'A' && /^\/t\//.test(link.pathname);
      if (!group || (isTag && !previousWasTag) || rect.top - group.bottom > 12) {
        group = { top: rect.top, bottom: rect.bottom };
        groups.push(group);
      }
      group.bottom = rect.bottom;
      previousWasTag = isTag;
      nextActions.add(link);
    }
    actions = nextActions;
    groups.forEach(function (bounds, index) {
      var block = blocks[index];
      if (!block) {
        block = document.createElement('span');
        block.className = 'fp-liquid-nav-block';
        chrome.insertBefore(block, drop);
        blocks.push(block);
      }
      block.style.top = bounds.top - menuRect.top - menu.clientTop + 'px';
      block.style.height = bounds.bottom - bounds.top + 'px';
    });
    while (blocks.length > groups.length) blocks.pop().remove();
    setDrop(actions.has(hovered) ? hovered : activeAction());
  }

  function scheduleBlocks() {
    if (!frame) frame = window.requestAnimationFrame(syncBlocks);
  }

  menu.addEventListener('pointerover', function (event) {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    var link = event.target.closest('a, button');
    if (!actions.has(link) || link === hovered) return;
    hovered = link;
    drop.classList.toggle('is-moving', drop.classList.contains('is-visible'));
    setDrop(link);
  }, options);
  menu.addEventListener('pointerleave', function () {
    if (!hovered) return;
    hovered = null;
    setDrop(activeAction());
  }, options);

  var resize = new ResizeObserver(scheduleBlocks);
  resize.observe(menu);
  var mutations = new MutationObserver(scheduleBlocks);
  mutations.observe(menu, { childList: true });
  syncBlocks();
  return {
    refresh: scheduleBlocks,
    remove: function () {
      events.abort();
      resize.disconnect();
      mutations.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      chrome.remove();
      menu.removeAttribute('data-fp-liquid-nav');
    }
  };
}

var liquidHeaderGroupSelector = '.App-header :is(.ButtonGroup, .Dropdown), .fp-liquid-split';
function syncLiquidHeaderGroups(changedGroups) {
  var root = document.documentElement;
  // Условие группы проверяем только в шапке. Глобальный :has() заставлял
  // Chromium пересчитывать стили кнопок постов на каждом шаге скроллера.
  var glass = root.classList.contains('fp-ambient-liquid-glass') && !root.classList.contains('fp-ambient-liquid-glass-light');
  var changed = false;
  var groups = changedGroups || document.querySelectorAll(glass ? liquidHeaderGroupSelector : '.fp-liquid-split');
  groups.forEach(function (group) {
    var paired = Boolean(glass && group.closest('.App-header') &&
      group.matches('.ButtonGroup, .Dropdown') && group.querySelector(':scope > .Button:not(.Dropdown-toggle) ~ .Button.Dropdown-toggle'));
    if (group.classList.contains('fp-liquid-split') === paired) return;
    group.classList.toggle('fp-liquid-split', paired);
    changed = true;
  });
  if (changed && liquidRefractionState) scheduleLiquidSurfaceScan(liquidRefractionState);
}

function syncLiquidNavigation() {
  var root = document.documentElement;
  syncLiquidHeaderGroups();
  var active = liquidNavDesktop?.matches && root.classList.contains('fp-ambient-liquid-glass') &&
    !root.classList.contains('fp-ambient-liquid-glass-light');
  var menus = new Set(active ? Array.from(document.querySelectorAll(liquidNavMenuSelector)).filter(function (menu) {
    return !menu.parentElement.closest('.Dropdown-menu') && menu.querySelectorAll(liquidNavActionSelector).length > 1;
  }) : []);
  liquidNavMenus.forEach(function (entry, menu) {
    if (menus.has(menu)) return;
    entry.remove();
    liquidNavMenus.delete(menu);
  });
  menus.forEach(function (menu) {
    if (!liquidNavMenus.has(menu)) liquidNavMenus.set(menu, mountLiquidNavigation(menu));
    else liquidNavMenus.get(menu).refresh();
  });
}

liquidNavDesktop?.addEventListener('change', syncLiquidNavigation);
