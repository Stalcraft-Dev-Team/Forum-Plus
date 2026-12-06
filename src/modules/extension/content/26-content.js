    var fontPreviewPopup = document.createElement('aside');
    fontPreviewPopup.id = 'forumplus-font-preview-popup';
    fontPreviewPopup.hidden = true;
    fontPreviewPopup.setAttribute('role', 'region');
    fontPreviewPopup.setAttribute('aria-label', 'Теперь текст выглядит так');
    fontPreviewPopup.innerHTML = [
      '<div class="fp-fpp-head">',
      '  <div class="fp-fpp-title-wrap">',
      '    <span class="fp-fpp-dot" aria-hidden="true"></span>',
      '    <span class="fp-fpp-head-title">Теперь текст выглядит так</span>',
      '  </div>',
      '  <div class="fp-fpp-head-right">',
      '    <span class="fp-fpp-badge" data-fpp-badge>Предпросмотр</span>',
      '    <button type="button" class="fp-fpp-close" data-fpp-close aria-label="Закрыть окно предпросмотра">✕</button>',
      '  </div>',
      '</div>',
      '<div class="fp-fpp-meta">',
      '  <span data-fpp-font-name>Системный (по умолчанию)</span>',
      '  <span data-fpp-metrics>15 px · интервал 1.50</span>',
      '</div>',
      '<div class="fp-fpp-card" data-fpp-sample>',
      '  <div class="fp-fpp-author">',
      '    <span class="fp-fpp-avatar" aria-hidden="true">AM</span>',
      '    <span class="fp-fpp-author-name">arti_mnstr</span>',
      '    <span class="fp-fpp-op">Автор темы</span>',
      '    <span class="fp-fpp-time">UTF-8 · 0/1</span>',
      '  </div>',
      '  <div class="fp-fpp-heading">Теперь текст выглядит так</div>',
      '  <p class="fp-fpp-body">В чащах юга жил бы цитрус? Да, но фальшивый экземпляр! Проверка читаемости текста форума: Аа Бб Вв Гг Ёё Яя — Aa Bb Zz · 0123456789 (!?.,—)</p>',
      '  <div class="fp-fpp-binary"><span class="fp-fpp-binary-lbl">Поздравление с Новым годом (UTF-8 · 0/1)</span>11010000 10100001 00100000 11010000 10011101 11010000 10111110 11010000 10110010 11010001 10001011 11010000 10111100 00100000 00110010 00110000 00110010 00110111 00100000 11010000 10110011 11010000 10111110 11010000 10110100 11010000 10111110 11010000 10111100 00100001 00100000 11010000 10010110 11010000 10110101 11010000 10111011 11010000 10110000 11010001 10001110 00100000 11010000 10110111 11010000 10110100 11010000 10111110 11010001 10000000 11010000 10111110 11010000 10110010 11010001 10001100 11010001 10001111 00101100 00100000 11010001 10000011 11010000 10110100 11010000 10110000 11010001 10000111 11010000 10111000 00100000 11010000 10111000 00100000 11010001 10001111 11010001 10000000 11010000 10111010 11010000 10111000 11010001 10000101 00100000 11010000 10111111 11010000 10111110 11010000 10110001 11010000 10110101 11010000 10110100 00100001</div>',
      '  <div class="fp-fpp-foot">',
      '    <span class="fp-fpp-mention">@artimns</span>',
      '    <span class="fp-fpp-link">С Новым 2027 годом! →</span>',
      '  </div>',
      '</div>',
      '<div class="fp-fpp-hint" data-fpp-hint>Наведите курсор на шрифт или нажмите на него, чтобы применить.</div>'
    ].join('\n');

    var fontCatalogModal = document.createElement('div');
    fontCatalogModal.id = 'forumplus-font-catalog-modal';
    fontCatalogModal.hidden = true;
    fontCatalogModal.setAttribute('role', 'dialog');
    fontCatalogModal.setAttribute('aria-modal', 'true');
    fontCatalogModal.setAttribute('aria-label', 'Каталог бесплатных шрифтов');
    fontCatalogModal.innerHTML = [
      '<div class="fp-fc-dialog">',
      '  <div class="fp-fc-head">',
      '    <div>',
      '      <h3 class="fp-fc-title">Каталог бесплатных шрифтов</h3>',
      '      <div class="fp-fc-sub"><span data-fc-total>36 бесплатных шрифтов</span> · загружаются по требованию при предпросмотре или установке</div>',
      '    </div>',
      '    <button type="button" class="fp-fc-close" data-fc-close aria-label="Закрыть каталог шрифтов">✕</button>',
      '  </div>',
      '  <div class="fp-fc-toolbar">',
      '    <input type="text" class="fp-fc-search" placeholder="Поиск по названию или стилю..." data-fc-search aria-label="Поиск шрифта">',
      '    <div class="fp-fc-cats" data-fc-cats></div>',
      '  </div>',
      '  <div class="fp-fc-grid" data-fc-grid></div>',
      '</div>'
    ].join('\n');

    var bookmarksFeedModal = document.createElement('div');
    bookmarksFeedModal.id = 'forumplus-bookmarks-feed-modal';
    bookmarksFeedModal.hidden = true;
    bookmarksFeedModal.setAttribute('role', 'dialog');
    bookmarksFeedModal.setAttribute('aria-modal', 'true');
    bookmarksFeedModal.setAttribute('aria-label', 'Лента закладок сообщений');
    bookmarksFeedModal.innerHTML = [
      '<div class="fp-fc-dialog">',
      '  <div class="fp-fc-head">',
      '    <div>',
      '      <h3 class="fp-fc-title">Лента закладок сообщений</h3>',
      '      <div class="fp-fc-sub" data-bf-sub>Сохранённые сообщения с прямой ссылкой на оригинал /d/тема/N</div>',
      '    </div>',
      '    <button type="button" class="fp-fc-close" data-bf-close aria-label="Закрыть ленту закладок">✕</button>',
      '  </div>',
      '  <div class="fp-fc-toolbar">',
      '    <input type="text" class="fp-fc-search" placeholder="Поиск по тексту, теме, @автору или номеру поста..." data-bf-search aria-label="Поиск по ленте закладок">',
      '    <div class="fp-fc-cats" data-bf-filters>',
      '      <button type="button" class="fp-fc-cat-btn" data-bf-filter="all" aria-pressed="true">Все сообщения</button>',
      '      <button type="button" class="fp-fc-cat-btn" data-bf-filter="op" aria-pressed="false">Начало тем (#1)</button>',
      '      <button type="button" class="fp-fc-cat-btn" data-bf-filter="replies" aria-pressed="false">Ответы (#2+)</button>',
      '    </div>',
      '  </div>',
      '  <div class="fp-bf-list" data-bf-list></div>',
      '</div>'
    ].join('\n');

    var hoverCard = document.createElement('div');
    hoverCard.id = 'forumplus-hover-card';
    hoverCard.hidden = true;
    hoverCard.setAttribute('role', 'tooltip');

    var notePopover = document.createElement('div');
    notePopover.id = 'forumplus-note-popover';
    notePopover.hidden = true;
    notePopover.setAttribute('role', 'dialog');
    notePopover.setAttribute('aria-label', 'Заметка об авторе');
    notePopover.innerHTML = [
      '<div class="fp-np-head"><span data-np-title>Заметка об авторе</span><button type="button" data-np-cancel aria-label="Закрыть">✕</button></div>',
      '<input type="text" maxlength="80" placeholder="Личная заметка (видна только вам)" data-np-input aria-label="Текст личной заметки">',
      '<div class="fp-np-actions">',
      '  <button type="button" data-np-delete>Удалить</button>',
      '  <button type="button" class="fp-np-save" data-np-save>Сохранить</button>',
      '</div>'
    ].join('\n');

    var galleryModal = document.createElement('div');
    galleryModal.id = 'forumplus-gallery-modal';
    galleryModal.hidden = true;
    galleryModal.setAttribute('role', 'dialog');
    galleryModal.setAttribute('aria-modal', 'true');
    galleryModal.setAttribute('aria-label', 'Галерея изображений темы');
    galleryModal.innerHTML = [
      '<div class="fp-fc-dialog">',
      '  <div class="fp-fc-head">',
      '    <div>',
      '      <h3 class="fp-fc-title">Галерея вложений темы</h3>',
      '      <div class="fp-fc-sub" data-gal-sub>Изображения текущей страницы обсуждения</div>',
      '    </div>',
      '    <button type="button" class="fp-fc-close" data-gal-close aria-label="Закрыть галерею">✕</button>',
      '  </div>',
      '  <div class="fp-gal-grid" data-gal-grid></div>',
      '  <div class="fp-gal-stage" data-gal-stage hidden>',
      '    <div class="fp-gal-stage-bar">',
      '      <div style="display:flex;gap:6px;flex-wrap:wrap;">',
      '        <button type="button" data-gal-back>← К сетке</button>',
      '        <button type="button" data-gal-prev>← Пред.</button>',
      '        <button type="button" data-gal-next>След. →</button>',
      '      </div>',
      '      <span data-gal-stage-meta style="font-size:11.5px;color:var(--fp-ext-muted);"></span>',
      '      <div style="display:flex;gap:6px;flex-wrap:wrap;">',
      '        <button type="button" class="fp-gal-primary" data-gal-jump>К посту</button>',
      '        <a data-gal-orig target="_blank" rel="noopener noreferrer">Открыть ↗</a>',
      '      </div>',
      '    </div>',
      '    <div class="fp-gal-stage-view"><img data-gal-stage-img alt=""></div>',
      '  </div>',
      '</div>'
    ].join('\n');

    var layoutEditorModal = document.createElement('div');
    layoutEditorModal.id = 'forumplus-layout-editor-modal';
    layoutEditorModal.hidden = true;
    layoutEditorModal.setAttribute('role', 'dialog');
    layoutEditorModal.setAttribute('aria-modal', 'true');
    layoutEditorModal.setAttribute('aria-label', 'Настройка кнопок и функций Forum+');
    layoutEditorModal.innerHTML = [
      '<div class="fp-le-dialog">',
      '  <div class="fp-le-head">',
      '    <div>',
      '      <h3 class="fp-le-title">Настройка кнопок и функций</h3>',
      '      <div class="fp-le-sub">Скрывайте лишние элементы или меняйте порядок перетаскиванием за ⋮⋮ и кнопками ↑↓</div>',
      '    </div>',
      '    <div class="fp-le-head-actions">',
      '      <button type="button" class="fp-le-reset" data-le-reset>↺ Сбросить расположение</button>',
      '      <button type="button" class="fp-le-close" data-le-close aria-label="Закрыть редактор">✕</button>',
      '    </div>',
      '  </div>',
      '  <div class="fp-le-toolbar">',
      '    <div class="fp-le-tabs" role="tablist">',
      '      <button type="button" role="tab" class="fp-le-tab-btn" data-le-tab="buttons" aria-selected="true">Кнопки и вкладки</button>',
      '      <button type="button" role="tab" class="fp-le-tab-btn" data-le-tab="features" aria-selected="false">Функции</button>',
      '    </div>',
      '    <span class="fp-le-hint">Кнопка «⚙ Настройка» в шапке всегда остаётся видимой</span>',
      '  </div>',
      '  <div class="fp-le-note" data-le-note hidden></div>',
      '  <div class="fp-le-body" data-le-body></div>',
      '</div>'
    ].join('\n');

    var profileEditorModal = document.createElement('div');
    profileEditorModal.id = 'forumplus-profile-editor-modal';
    profileEditorModal.hidden = true;
    profileEditorModal.setAttribute('role', 'dialog');
    profileEditorModal.setAttribute('aria-modal', 'true');
    profileEditorModal.setAttribute('aria-label', 'Редактор профиля Forum+');
    profileEditorModal.innerHTML = [
