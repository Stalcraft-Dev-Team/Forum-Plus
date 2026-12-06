    var pendingModuleToggles = Object.create(null);

    function renderModulesTab() {
      var listEl = panel.querySelector('[data-modules-list]');
      var countEl = panel.querySelector('[data-modules-count]');
      var tabCountEl = panel.querySelector('[data-modules-tab-count]');
      if (!listEl) return;

      var api = window.__FPP_PLUGIN_SYSTEM__;
      if (!api || typeof api.getSnapshots !== 'function') {
        listEl.innerHTML = '';
        var empty = document.createElement('div');
        empty.style.cssText = 'font-size:11.5px;color:var(--fp-ext-muted);padding:8px 2px;';
        empty.textContent = 'Система модулей инициализируется...';
        listEl.appendChild(empty);
        return;
      }

      var items = api.getSnapshots();
      var openId = typeof api.getOpenPanelPluginId === 'function' ? api.getOpenPanelPluginId() : '';
      var activeCount = items.filter(function (m) { return m.status !== 'soon' && m.enabled; }).length;
      if (countEl) {
        countEl.textContent = activeCount + ' / ' + items.length + ' вкл.';
      }
      if (tabCountEl) {
        tabCountEl.textContent = String(activeCount);
      }

      listEl.innerHTML = '';
      items.forEach(function (mod) {
        var isSoon = mod.status === 'soon';
        var isPending = Boolean(pendingModuleToggles[mod.id]);
        var canOpen = !isSoon && mod.enabled && mod.hasPanel;
        var isOpen = Boolean(openId && openId === mod.id);

        var card = document.createElement('div');
        card.className = 'fp-mod-card' +
          (isSoon ? ' is-soon' : '') +
          (canOpen ? ' is-clickable' : '') +
          (isOpen ? ' is-open' : '');
        card.setAttribute('data-module-id', mod.id);

        var head = document.createElement('div');
        head.className = 'fp-mod-head';

        var titleWrap = document.createElement('div');
        var title = document.createElement('div');
        title.className = 'fp-mod-title';
        title.textContent = mod.name;
        var meta = document.createElement('div');
        meta.className = 'fp-mod-meta';
        meta.textContent = 'v' + mod.version + ' · ' + mod.author;
        titleWrap.append(title, meta);

        var badge = document.createElement('span');
        badge.className = 'fp-mod-badge ' + (
          isSoon ? 'is-soon' : mod.hasError ? 'is-err' : mod.enabled ? 'is-on' : 'is-off'
        );
        badge.textContent = isSoon
          ? 'Скоро / Пустой слот'
          : mod.hasError
            ? 'Ошибка'
            : mod.enabled
              ? 'Активен'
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
            openBtn.textContent = isOpen ? 'Скрыть панель' : 'Открыть панель →';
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
          sw.addEventListener('change', function () {
            if (pendingModuleToggles[mod.id]) {
              sw.checked = Boolean(mod.enabled);
              sw.disabled = true;
              return;
            }
            var nextOn = sw.checked;
            pendingModuleToggles[mod.id] = true;
            sw.disabled = true;
            if (openBtn) openBtn.disabled = true;
            api.setModuleEnabled(mod.id, nextOn).then(function (res) {
              if (res && res.ok === false) {
                setStatus('Ошибка запуска модуля «' + mod.name + '»');
              } else if (res && res.needsReload) {
                setStatus('Обновите страницу для применения');
              } else {
                setStatus('Модуль «' + mod.name + '» ' + (nextOn ? 'включён' : 'выключен'));
              }
            }).catch(function () {
              setStatus('Не удалось переключить модуль «' + mod.name + '»');
            }).then(function () {
              delete pendingModuleToggles[mod.id];
              renderModulesTab();
              sw.disabled = false;
            });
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
        listEl.appendChild(card);
      });
    }

    syncModulesUiHook = renderModulesTab;
    renderModulesTab();
