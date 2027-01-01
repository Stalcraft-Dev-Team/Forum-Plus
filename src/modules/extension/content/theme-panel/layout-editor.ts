// @ts-nocheck
// Конструктор раскладки вкладок, кнопок и секций панели (`openLayoutEditorModal`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var LE_GROUPS = {
  buttons: [
    { title: 'Основные вкладки и оформление', sub: 'Порядок и видимость', orderKey: 'primaryTabsOrder', hiddenKey: 'primaryTabsHidden', items: ['colors', 'presets', 'look', 'features'], dict: 'primaryTabs', isTabGroup: true },
    { title: 'Служебные вкладки', orderKey: null, hiddenKey: 'primaryTabsHidden', items: ['settings'], dict: 'primaryTabs', isTabGroup: true },
    { title: 'Личные разделы', sub: 'Закладки, история, заметки и статистика', orderKey: 'quickTabsOrder', hiddenKey: 'quickTabsHidden', dict: 'quickTabs', isTabGroup: true },
    { title: 'Быстрые действия в «Оформлении»', orderKey: 'fastButtonsOrder', hiddenKey: 'fastButtonsHidden', items: ['forumTheme', 'bgToggle', 'extractBg'], dict: 'fastButtons' },
    { title: 'Быстрые действия в «Удобствах форума»', orderKey: 'fastButtonsOrder', hiddenKey: 'fastButtonsHidden', items: ['hidePinnedEnabled', 'exactPostTimeEnabled', 'highlightKeywordsEnabled', 'openFeed'], dict: 'fastButtons' },
    { title: 'Кнопки в шапке обсуждения', sub: 'Чипсы под заголовком открытой темы', orderKey: 'heroButtonsOrder', hiddenKey: 'heroButtonsHidden', dict: 'heroButtons' },
    { title: 'Кнопки в заголовке сообщения', sub: 'Действия справа у каждого поста', orderKey: 'postButtonsOrder', hiddenKey: 'postButtonsHidden', dict: 'postButtons' },
    { title: 'Нижняя часть панели', sub: 'Дополнительные кнопки подвала', orderKey: null, hiddenKey: 'panelExtraHidden', items: ['randomTheme'], dict: 'panelExtraButtons' }
  ],
  features: [
    { title: 'Секции во вкладке «Удобства форума»', sub: 'Порядок и видимость блоков', orderKey: 'featureSectionsOrder', hiddenKey: 'featureSectionsHidden', items: ['postsSection', 'authorsSection'], dict: 'featureSections' },
    { title: 'Секции во вкладке «Настройки»', sub: 'Порядок и видимость блоков', orderKey: 'featureSectionsOrder', hiddenKey: 'featureSectionsHidden', items: ['panelSection', 'syncSection'], dict: 'featureSections' }
  ].concat(Array.from(panel.querySelectorAll('[data-post-feature-group]'), function (group) {
    return {
      title: group.dataset.panelSection || group.querySelector('.qr-section-title').textContent,
      orderKey: 'postFeaturesOrder',
      hiddenKey: 'postFeaturesHidden',
      items: Array.from(group.querySelectorAll('[data-feature-item]:not([data-feature-item="feedStopWords"])'), function (item) { return item.dataset.featureItem; }),
      dict: 'postFeatures'
    };
  }), [
    { title: 'Лента тем — стоп-слова', orderKey: null, hiddenKey: 'authorFeaturesHidden', items: ['feedStopWords'], dict: 'authorFeatures' },
    { title: 'Авторы и фильтры', orderKey: 'authorFeaturesOrder', hiddenKey: 'authorFeaturesHidden', dict: 'authorFeatures',
      items: Array.from(panel.querySelectorAll('[data-feature-list="authors"] [data-feature-item]'), function (item) { return item.dataset.featureItem; }) }
  ])
};

function showLayoutEditorNote(msg) {
  if (!leNoteEl) return;
  clearTimeout(leNoteTimer);
  if (!msg) {
    leNoteEl.hidden = true;
    leNoteEl.textContent = '';
    return;
  }
  leNoteEl.textContent = msg;
  leNoteEl.hidden = false;
  leNoteTimer = window.setTimeout(function () {
    if (leNoteEl) {
      leNoteEl.hidden = true;
    }
  }, 3200);
}

function updatePanelLayoutSetting(patch, statusText, options) {
  var curLayout = typeof core.normalizePanelLayout === 'function'
    ? core.normalizePanelLayout(settings.ui && settings.ui.panelLayout)
    : {};
  var nextLayout = typeof core.normalizePanelLayout === 'function'
    ? core.normalizePanelLayout(Object.assign({}, curLayout, patch))
    : Object.assign({}, curLayout, patch);
  var nextUi = Object.assign({}, settings.ui, { panelLayout: nextLayout });
  settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
  // Переключатель или перемещённая строка уже отражают локальное действие.
  layoutEditorKey = JSON.stringify(nextLayout);
  syncUiControls();
  applyPostEnhancements(true);
  saveStorage(null, options);
  if (statusText) {
    setStatus(statusText);
  }
}

function countVisibleTabs(layout) {
  var hp = new Set(layout.primaryTabsHidden || []);
  var hq = new Set(layout.quickTabsHidden || []);
  var pVis = (layout.primaryTabsOrder || []).filter(function (id) { return !hp.has(id); }).length;
  var qVis = (layout.quickTabsOrder || []).filter(function (id) { return !hq.has(id); }).length;
  return pVis + qVis;
}

var layoutEditorKey = null;
function syncOpenLayoutEditor(layoutKey) {
  if (layoutEditorModal.hidden || !leBodyEl || layoutEditorKey === layoutKey) return;
  var scroll = leBodyEl.scrollTop;
  var focus = document.activeElement;
  var rowId = leBodyEl.contains(focus) && focus.closest('[data-le-id]')?.dataset.leId;
  renderLayoutEditorModal();
  leBodyEl.scrollTop = scroll;
  if (rowId) {
    var control = focus.dataset.leMove ? '[data-le-move="' + focus.dataset.leMove + '"]' : 'input';
    leBodyEl.querySelector('[data-le-id="' + rowId + '"] ' + control)?.focus({ preventScroll: true });
  }
}

function renderLayoutEditorModal() {
  if (!leBodyEl) return;
  var layout = typeof core.normalizePanelLayout === 'function'
    ? core.normalizePanelLayout(settings.ui && settings.ui.panelLayout)
    : {};

  layoutEditorKey = JSON.stringify(layout);
  layoutEditorModal.querySelectorAll('[data-le-tab]').forEach(function (tabBtn) {
    tabBtn.setAttribute('aria-selected', String(tabBtn.dataset.leTab === leActiveSection));
  });

  leBodyEl.innerHTML = '';
  var groups = LE_GROUPS[leActiveSection] || [];

  groups.forEach(function (grp) {
    var card = document.createElement('div');
    card.className = 'fp-le-group';

    var head = document.createElement('div');
    head.className = 'fp-le-group-head';
    var titleSpan = document.createElement('span');
    titleSpan.textContent = grp.title;
    var subSpan = document.createElement('span');
    subSpan.className = 'fp-le-group-sub';
    subSpan.textContent = grp.sub || '';
    head.append(titleSpan, subSpan);
    card.appendChild(head);

    var listEl = document.createElement('div');
    listEl.className = 'fp-le-list';
    var ids = grp.orderKey
      ? (layout[grp.orderKey] || []).filter(function (id) { return !grp.items || grp.items.includes(id); })
      : (grp.items || []).slice();
    var hiddenSet = new Set(layout[grp.hiddenKey] || []);
    var canReorder = Boolean(grp.orderKey && ids.length > 1);

    var syncOrderFromDom = function () {
      if (!grp.orderKey) return;
      var newOrder = [];
      listEl.querySelectorAll('.fp-le-row').forEach(function (r) {
        if (r.dataset.leId) newOrder.push(r.dataset.leId);
      });
      var patch = {};
      var orderGroup;
      if (grp.items) {
        var current = core.normalizePanelLayout(settings.ui && settings.ui.panelLayout)[grp.orderKey];
        patch[grp.orderKey] = applyLayoutGroupOrder(current, grp.items, newOrder);
        orderGroup = { key: grp.orderKey, items: grp.items, order: newOrder };
      } else {
        patch[grp.orderKey] = newOrder;
      }
      updatePanelLayoutSetting(patch, 'Порядок элементов обновлён', { layoutOrderGroup: orderGroup });
    };

    var refreshNudges = function () {
      var rowNodes = listEl.querySelectorAll('.fp-le-row');
      rowNodes.forEach(function (r, idx) {
        var upBtn = r.querySelector('[data-le-move="-1"]');
        var downBtn = r.querySelector('[data-le-move="1"]');
        if (upBtn) upBtn.disabled = idx === 0;
        if (downBtn) downBtn.disabled = idx === rowNodes.length - 1;
      });
    };

    ids.forEach(function (itemId, itemIdx) {
      var row = document.createElement('div');
      var isHidden = hiddenSet.has(itemId);
      row.className = 'fp-le-row' + (isHidden ? ' is-hidden-item' : '');
      row.dataset.leId = itemId;

      if (canReorder) {
        var handle = document.createElement('span');
        handle.className = 'fp-le-handle';
        handle.title = 'Потяните вверх или вниз, чтобы поменять местами';
        handle.setAttribute('aria-hidden', 'true');
        handle.textContent = '⋮⋮';
        handle.addEventListener('pointerdown', function (e) {
          if (e.button !== 0) return;
          e.preventDefault();
          row.classList.add('is-dragging');
          if (typeof handle.setPointerCapture === 'function') {
            try { handle.setPointerCapture(e.pointerId); } catch (_err) {}
          }
          var onMove = function (ev) {
            var siblings = Array.prototype.slice.call(listEl.children);
            for (var s = 0; s < siblings.length; s++) {
              var sib = siblings[s];
              if (sib === row) continue;
              var rect = sib.getBoundingClientRect();
              var mid = rect.top + rect.height / 2;
              if (ev.clientY < mid && row.compareDocumentPosition(sib) === 2) {
                listEl.insertBefore(row, sib);
                break;
              }
              if (ev.clientY > mid && row.compareDocumentPosition(sib) === 4) {
                listEl.insertBefore(row, sib.nextSibling);
                break;
              }
            }
          };
          var onUp = function (ev) {
            if (typeof handle.releasePointerCapture === 'function') {
              try { handle.releasePointerCapture(ev.pointerId); } catch (_err) {}
            }
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            document.removeEventListener('pointercancel', onUp);
            row.classList.remove('is-dragging');
            // За время жеста соседняя вкладка могла заменить раскладку.
            if (!leBodyEl.contains(row)) return;
            refreshNudges();
            syncOrderFromDom();
          };
          document.addEventListener('pointermove', onMove);
          document.addEventListener('pointerup', onUp);
          document.addEventListener('pointercancel', onUp);
        });
        row.appendChild(handle);
      }

      var labelWrap = document.createElement('div');
      labelWrap.className = 'fp-le-label-wrap';
      var labelEl = document.createElement('span');
      labelEl.className = 'fp-le-label';
      labelEl.textContent = (LE_LABELS[grp.dict] && LE_LABELS[grp.dict][itemId]) || itemId;
      var badgeEl = document.createElement('span');
      badgeEl.className = 'fp-le-badge';
      badgeEl.textContent = isHidden ? 'Скрыто' : 'Отображается';
      labelWrap.append(labelEl, badgeEl);
      row.appendChild(labelWrap);

      if (canReorder) {
        var nudges = document.createElement('div');
        nudges.className = 'fp-le-nudges';
        var upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'fp-le-nudge';
        upBtn.dataset.leMove = '-1';
        upBtn.title = 'Переместить выше';
        upBtn.textContent = '↑';
        upBtn.disabled = itemIdx === 0;
        upBtn.addEventListener('click', function () {
          var prev = row.previousElementSibling;
          if (prev) {
            listEl.insertBefore(row, prev);
            refreshNudges();
            syncOrderFromDom();
          }
        });

        var downBtn = document.createElement('button');
        downBtn.type = 'button';
        downBtn.className = 'fp-le-nudge';
        downBtn.dataset.leMove = '1';
        downBtn.title = 'Переместить ниже';
        downBtn.textContent = '↓';
        downBtn.disabled = itemIdx === ids.length - 1;
        downBtn.addEventListener('click', function () {
          var next = row.nextElementSibling;
          if (next) {
            listEl.insertBefore(next, row);
            refreshNudges();
            syncOrderFromDom();
          }
        });
        nudges.append(upBtn, downBtn);
        row.appendChild(nudges);
      }

      var visSwitch = document.createElement('input');
      visSwitch.type = 'checkbox';
      visSwitch.className = 'fp-switch';
      visSwitch.checked = !isHidden;
      visSwitch.setAttribute('aria-label', 'Показывать «' + labelEl.textContent + '»');
      visSwitch.addEventListener('change', function () {
        var latest = typeof core.normalizePanelLayout === 'function'
          ? core.normalizePanelLayout(settings.ui && settings.ui.panelLayout)
          : layout;
        var curHidden = (latest[grp.hiddenKey] || []).slice();
        if (visSwitch.checked) {
          curHidden = curHidden.filter(function (x) { return x !== itemId; });
        } else {
          if (grp.isTabGroup && countVisibleTabs(latest) <= 1) {
            visSwitch.checked = true;
            showLayoutEditorNote('Должна оставаться хотя бы одна видимая вкладка панели.');
            return;
          }
          if (curHidden.indexOf(itemId) === -1) {
            curHidden.push(itemId);
          }
        }
        var patch = {};
        patch[grp.hiddenKey] = curHidden;
        updatePanelLayoutSetting(patch, visSwitch.checked ? 'Элемент показан' : 'Элемент скрыт');
        row.classList.toggle('is-hidden-item', !visSwitch.checked);
        badgeEl.textContent = visSwitch.checked ? 'Отображается' : 'Скрыто';
        showLayoutEditorNote('');
      });
      row.appendChild(visSwitch);

      listEl.appendChild(row);
    });

    card.appendChild(listEl);
    leBodyEl.appendChild(card);
  });
}

function openLayoutEditorModal() {
  applyExtensionThemeAttrs();
  showLayoutEditorNote('');
  renderLayoutEditorModal();
  layoutEditorModal.hidden = false;
}
function closeLayoutEditorModal() {
  layoutEditorModal.hidden = true;
  showLayoutEditorNote('');
}

panel.querySelectorAll('[data-open-layout-editor]').forEach(function (btn) {
  btn.addEventListener('click', openLayoutEditorModal);
});
if (leCloseBtn) {
  leCloseBtn.addEventListener('click', closeLayoutEditorModal);
}
if (leResetBtn) {
  leResetBtn.addEventListener('click', function () {
    var defaultLayout = typeof core.normalizePanelLayout === 'function'
      ? core.normalizePanelLayout(null)
      : clone(core.DEFAULT_UI_CONFIG.panelLayout);
    updatePanelLayoutSetting(defaultLayout, 'Расположение кнопок и функций сброшено', { resetLayout: true });
    renderLayoutEditorModal();
    showLayoutEditorNote('Стандартный порядок и видимость восстановлены.');
  });
}
layoutEditorModal.querySelectorAll('[data-le-tab]').forEach(function (tabBtn) {
  tabBtn.addEventListener('click', function () {
    leActiveSection = tabBtn.dataset.leTab || 'buttons';
    renderLayoutEditorModal();
  });
});
layoutEditorModal.addEventListener('click', function (e) {
  if (e.target === layoutEditorModal) {
    closeLayoutEditorModal();
  }
});
