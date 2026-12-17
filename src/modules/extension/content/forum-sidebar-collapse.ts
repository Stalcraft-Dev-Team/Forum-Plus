// @ts-nocheck
// Сворачиваемое меню разделов форума в ленте тем (`syncForumSidebarCollapse`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function ensureForumSidebarToggleItem(navList) {
  var item = navList.querySelector(':scope > li.fp-sidenav-toggle-item');
  if (item) return item;

  item = document.createElement('li');
  item.className = 'fp-sidenav-toggle-item';

  var button = document.createElement('button');
  button.type = 'button';
  button.className = 'fp-sidenav-toggle';

  var chevron = document.createElement('span');
  chevron.className = 'fp-sidenav-toggle-chevron';
  chevron.setAttribute('aria-hidden', 'true');

  var label = document.createElement('span');
  label.className = 'fp-sidenav-toggle-label';

  var bang = document.createElement('span');
  bang.className = 'fp-inline-new-bang fp-sidenav-toggle-bang';
  bang.setAttribute('data-new-badge', 'f-sidebar-collapse');
  bang.textContent = '!';

  button.append(chevron, label, bang);
  button.addEventListener('click', function (event) {
    event.preventDefault();
    event.stopPropagation();
    var nextUi = Object.assign({}, settings.ui, { sidebarCollapsed: !settings.ui.sidebarCollapsed });
    settings = core.normalizeSettings(Object.assign({}, settings, { ui: nextUi }));
    if (typeof markFeatureSeenHook === 'function') markFeatureSeenHook('f-sidebar-collapse');
    syncUiClassesAndVars();
    syncForumSidebarCollapse();
    safeStorageSet({ [SETTINGS_KEY]: settings }, 'local');
  });

  item.appendChild(button);
  navList.appendChild(item);
  return item;
}

function syncForumSidebarCollapse() {
  var enabled = Boolean(isForumPlusActive() && settings.ui.sidebarCollapseEnabled);
  var navList = enabled ? document.querySelector('.IndexPage-nav.sideNav > ul') : null;
  if (!navList) {
    document.querySelectorAll('.fp-sidenav-toggle-item').forEach(function (el) { el.remove(); });
    return;
  }

  var item = ensureForumSidebarToggleItem(navList);
  var button = item.querySelector('.fp-sidenav-toggle');
  if (!button) return;
  var collapsed = Boolean(settings.ui.sidebarCollapsed);
  var chevron = button.querySelector('.fp-sidenav-toggle-chevron');
  var label = button.querySelector('.fp-sidenav-toggle-label');
  if (chevron) chevron.textContent = collapsed ? '›' : '‹';
  if (label) label.textContent = collapsed ? 'Разделы' : 'Свернуть разделы';
  button.title = collapsed ? 'Показать меню разделов' : 'Свернуть меню разделов';
  button.setAttribute('aria-label', button.title);
  button.setAttribute('aria-expanded', String(!collapsed));
  item.classList.toggle('is-collapsed', collapsed);
  if (!collapsed) {
    button.querySelectorAll('.fp-sidenav-toggle-bang').forEach(function (bang) {
      bang.hidden = Boolean(seenFeaturesSet.has('f-sidebar-collapse'));
    });
  }
}
