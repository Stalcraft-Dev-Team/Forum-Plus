// @ts-nocheck
// DOM окон и поповеров: шрифты, закладки, заметки, галерея, раскладка, редактор профиля.
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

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
  '<div class="fp-pe-dialog">',
  '  <div class="fp-pe-head">',
  '    <div>',
  '      <h3 class="fp-pe-title">Редактор профиля Forum+</h3>',
  '      <div class="fp-pe-sub">Настройте оформление через ссылки и вставьте готовый код или ссылку в описание профиля</div>',
  '    </div>',
  '    <div class="fp-pe-head-actions">',
  '      <button type="button" class="fp-pe-btn" data-pe-reset>↺ Сбросить</button>',
  '      <button type="button" class="fp-pe-close" data-pe-close aria-label="Закрыть редактор профиля">✕</button>',
  '    </div>',
  '  </div>',
  '  <div class="fp-pe-body">',
  '    <div class="fp-pe-col">',
  '      <div class="fp-pe-card">',
  '        <div class="fp-pe-sec-title"><span>Готовые шаблоны</span></div>',
  '        <div class="fp-pe-presets" data-pe-presets>',
  '          <button type="button" class="fp-pe-preset" data-pe-preset="cyber">Кибер-неон</button>',
  '          <button type="button" class="fp-pe-preset" data-pe-preset="zone">Сталкер / Зона</button>',
  '          <button type="button" class="fp-pe-preset" data-pe-preset="sunset">Закат</button>',
  '          <button type="button" class="fp-pe-preset" data-pe-preset="ice">Ледяной</button>',
  '        </div>',
  '      </div>',
  '      <div class="fp-pe-card">',
  '        <div class="fp-pe-sec-title"><span>Оформление через ссылки (https://...)</span></div>',
  '        <div class="fp-pe-field">',
  '          <label><span>Баннер / обложка профиля (URL картинки или GIF)</span></label>',
  '          <input type="url" class="fp-pe-input" data-pe-field="bannerUrl" placeholder="https://example.com/banner.png">',
  '        </div>',
  '        <div class="fp-pe-row-3">',
  '          <div class="fp-pe-field">',
  '            <label><span>Баннер (Y)</span><span class="fp-pe-pos-presets"><button type="button" class="fp-pe-pos-btn" data-pe-pos-preset="top">В</button><button type="button" class="fp-pe-pos-btn" data-pe-pos-preset="center">Ц</button><button type="button" class="fp-pe-pos-btn" data-pe-pos-preset="bottom">Н</button></span></label>',
  '            <div class="fp-pe-range-row">',
  '              <input type="range" min="0" max="100" step="1" data-pe-field="bannerPosY">',
  '              <span class="fp-pe-range-val" data-pe-val="bannerPosY">50%</span>',
  '            </div>',
  '          </div>',
  '          <div class="fp-pe-field">',
  '            <label><span>Баннер (X)</span></label>',
  '            <div class="fp-pe-range-row">',
  '              <input type="range" min="0" max="100" step="1" data-pe-field="bannerPosX">',
  '              <span class="fp-pe-range-val" data-pe-val="bannerPosX">50%</span>',
  '            </div>',
  '          </div>',
  '          <div class="fp-pe-field">',
  '            <label><span>Масштаб баннера</span></label>',
  '            <div class="fp-pe-range-row">',
  '              <input type="range" min="100" max="300" step="5" data-pe-field="bannerZoom">',
  '              <span class="fp-pe-range-val" data-pe-val="bannerZoom">100%</span>',
  '            </div>',
  '          </div>',
  '        </div>',
  '        <div class="fp-pe-field">',
  '          <label><span>Свой аватар (URL картинки или GIF)</span></label>',
  '          <input type="url" class="fp-pe-input" data-pe-field="avatarUrl" placeholder="https://example.com/avatar.gif">',
  '        </div>',
  '        <div class="fp-pe-av-crop-wrap" data-pe-av-crop-wrap hidden>',
  '          <div class="fp-pe-av-crop-row">',
  '            <div class="fp-pe-av-crop-side">',
  '              <div class="fp-pe-av-crop-box" data-pe-av-crop title="Тяните мышью для сдвига, колесо — масштаб"></div>',
  '              <button type="button" class="fp-pe-pos-btn" data-pe-av-reset>↺ Сброс</button>',
  '            </div>',
  '            <div class="fp-pe-av-sliders">',
  '              <div class="fp-pe-field">',
  '                <label><span>Аватар по горизонтали (X)</span></label>',
  '                <div class="fp-pe-range-row"><input type="range" min="0" max="100" step="1" data-pe-field="avatarPosX"><span class="fp-pe-range-val" data-pe-val="avatarPosX">50%</span></div>',
  '              </div>',
  '              <div class="fp-pe-field">',
  '                <label><span>Аватар по вертикали (Y)</span></label>',
  '                <div class="fp-pe-range-row"><input type="range" min="0" max="100" step="1" data-pe-field="avatarPosY"><span class="fp-pe-range-val" data-pe-val="avatarPosY">50%</span></div>',
  '              </div>',
  '              <div class="fp-pe-field">',
  '                <label><span>Масштаб / обрезка аватара</span></label>',
  '                <div class="fp-pe-range-row"><input type="range" min="100" max="300" step="5" data-pe-field="avatarZoom"><span class="fp-pe-range-val" data-pe-val="avatarZoom">110%</span></div>',
  '              </div>',
  '            </div>',
  '          </div>',
  '          <div class="fp-pe-frame-picker" data-pe-av-frame-wrap>',
  '            <div class="fp-pe-crop-head"><span>Стоп-кадр GIF при наведении на пост</span><span class="fp-pe-frame-badge" data-pe-av-frame-badge>Авто (при наведении)</span></div>',
  '            <div class="fp-pe-frame-ctrl">',
  '              <button type="button" class="fp-pe-pos-btn is-active" data-pe-av-frame-auto>Авто</button>',
  '              <button type="button" class="fp-pe-pos-btn" data-pe-av-frame-prev title="Предыдущий кадр">◀</button>',
  '              <input type="range" min="0" max="0" step="1" value="0" data-pe-av-frame-range aria-label="Выбор стоп-кадра GIF">',
  '              <button type="button" class="fp-pe-pos-btn" data-pe-av-frame-next title="Следующий кадр">▶</button>',
  '            </div>',
  '            <div class="fp-pe-hint" data-pe-av-frame-hint>Если кадр не выбран, при наведении остановится текущий кадр гифки.</div>',
  '          </div>',
  '        </div>',
  '        <div class="fp-pe-row-3">',
  '          <div class="fp-pe-field">',
  '            <label><span>Непрозрачность</span></label>',
  '            <div class="fp-pe-range-row">',
  '              <input type="range" min="35" max="100" step="1" data-pe-field="cardOpacity">',
  '              <span class="fp-pe-range-val" data-pe-val="cardOpacity">88%</span>',
  '            </div>',
  '          </div>',
  '          <div class="fp-pe-field">',
  '            <label><span>Размытие фона</span></label>',
  '            <div class="fp-pe-range-row">',
  '              <input type="range" min="0" max="24" step="1" data-pe-field="cardBlur">',
  '              <span class="fp-pe-range-val" data-pe-val="cardBlur">10px</span>',
  '            </div>',
  '          </div>',
  '          <div class="fp-pe-field">',
  '            <label><span>Скругление</span></label>',
  '            <div class="fp-pe-range-row">',
  '              <input type="range" min="4" max="28" step="1" data-pe-field="radius">',
  '              <span class="fp-pe-range-val" data-pe-val="radius">16px</span>',
  '            </div>',
  '          </div>',
  '        </div>',
  '      </div>',
  '      <div class="fp-pe-card">',
  '        <div class="fp-pe-sec-title"><span>Статус, палитра и рамка</span></div>',
  '        <div class="fp-pe-row-2">',
  '          <div class="fp-pe-field">',
  '            <label><span>Статус / подпись (до 64 симв.)</span></label>',
  '            <input type="text" maxlength="64" class="fp-pe-input" data-pe-field="status" placeholder="Например: Искатель артефактов">',
  '          </div>',
  '          <div class="fp-pe-field">',
  '            <label><span>Стиль обводки аватара</span></label>',
  '            <select class="fp-pe-input" data-pe-field="frameStyle">',
  '              <option value="none">Без обводки</option>',
  '              <option value="glow">Неоновое свечение</option>',
  '              <option value="gradient">Градиентная</option>',
  '              <option value="dashed">Пунктирная</option>',
  '            </select>',
  '          </div>',
  '        </div>',
  '        <div class="fp-pe-row-3">',
  '          <div class="fp-pe-field">',
  '            <label><span>Акцент</span></label>',
  '            <div class="fp-pe-color-row">',
  '              <input type="color" data-pe-color="accentColor">',
  '              <input type="text" maxlength="7" class="fp-pe-input" data-pe-field="accentColor">',
  '            </div>',
  '          </div>',
  '          <div class="fp-pe-field">',
  '            <label><span>Карточка</span></label>',
  '            <div class="fp-pe-color-row">',
  '              <input type="color" data-pe-color="surfaceColor">',
  '              <input type="text" maxlength="7" class="fp-pe-input" data-pe-field="surfaceColor">',
  '            </div>',
  '          </div>',
  '          <div class="fp-pe-field">',
  '            <label><span>Текст</span></label>',
  '            <div class="fp-pe-color-row">',
  '              <input type="color" data-pe-color="textColor">',
  '              <input type="text" maxlength="7" class="fp-pe-input" data-pe-field="textColor">',
  '            </div>',
  '          </div>',
  '        </div>',
  '      </div>',
  '      <div class="fp-pe-card">',
  '        <div class="fp-pe-sec-title">',
  '          <span>Кнопки и ссылки в профиле (до 4)</span>',
  '          <span class="fp-pe-add-btns"><button type="button" class="fp-pe-btn" data-pe-add-link="url">+ Ссылка</button><button type="button" class="fp-pe-btn" data-pe-add-link="text">+ Текст</button></span>',
  '        </div>',
  '        <div class="fp-pe-links-list" data-pe-links-list></div>',
  '        <div class="fp-pe-hint">Проверьте кнопки в предпросмотре. Затем скопируйте ссылку оформления, вставьте её в «Описание профиля» на форуме и сохраните профиль.</div>',
  '        <button type="button" class="fp-pe-btn" data-pe-go-to-publish aria-controls="fp-profile-publish">К публикации оформления</button>',
  '      </div>',
  '      <div class="fp-pe-card">',
  '        <div class="fp-pe-sec-title"><span>Загрузить готовый код или ссылку</span></div>',
  '        <div class="fp-pe-import-row">',
  '          <input type="text" class="fp-pe-input" data-pe-import-input placeholder="Вставьте FPP1:/FPP2: или https://forum.exbo.net/?fpp=...">',
  '          <button type="button" class="fp-pe-btn" data-pe-import-btn>Загрузить</button>',
  '        </div>',
  '      </div>',
  '    </div>',
  '    <div class="fp-pe-col">',
  '      <div class="fp-pe-card">',
  '        <div class="fp-pe-sec-title"><span>Предпросмотр профиля</span></div>',
  '        <div class="fp-pe-preview-card" data-pe-preview></div>',
  '        <div class="fp-pe-crop-wrap" data-pe-crop-wrap hidden>',
  '          <div class="fp-pe-crop-head"><span>Точный кадр широкого баннера (тяните мышью)</span><span data-pe-crop-coords>50% × 50%</span></div>',
  '          <div class="fp-pe-crop-strip" data-pe-banner-crop></div>',
  '        </div>',
  '      </div>',
  '      <div class="fp-pe-card fp-pe-code-box" id="fp-profile-publish">',
  '        <div class="fp-pe-sec-title"><span>Публикация оформления профиля</span><span class="fp-pe-len-badge" data-pe-len>0 / 65 симв.</span></div>',
  '        <div class="fp-pe-field">',
  '          <label><span>Уникальная ссылка</span></label>',
  '          <div class="fp-pe-copy-row">',
  '            <input type="text" readonly class="fp-pe-input" data-pe-out-link aria-label="Уникальная ссылка профиля">',
  '            <button type="button" class="fp-pe-btn is-primary" data-pe-copy="link">Копировать ссылку</button>',
  '          </div>',
  '        </div>',
  '        <div class="fp-pe-field">',
  '          <label><span>Уникальный код</span></label>',
  '          <div class="fp-pe-copy-row">',
  '            <input type="text" readonly class="fp-pe-input" data-pe-out-code aria-label="Уникальный код профиля">',
  '            <button type="button" class="fp-pe-btn" data-pe-copy="code">Копировать код</button>',
  '          </div>',
  '        </div>',
  '        <div class="fp-pe-hint">Скопируйте ссылку или код и вставьте в «Описание профиля» на форуме — Forum+ автоматически применит ваш дизайн для всех пользователей расширения. Если код длиннее 65 символов, при нажатии «Копировать» он публикуется на dpaste.org (запасной вариант — bpa.st) и заменяется коротким. Опубликованный код может прочитать любой, у кого есть ссылка.</div>',
  '        <div class="fp-pe-status" data-pe-status role="status"></div>',
  '      </div>',
  '    </div>',
  '  </div>',
  '</div>'
].join('\n');
