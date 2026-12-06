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
      '      <div class="fp-pe-card fp-pe-code-box">',
      '        <div class="fp-pe-sec-title"><span>Уникальный код / ссылка для описания</span><span class="fp-pe-len-badge" data-pe-len>0 / 65 симв.</span></div>',
      '        <div class="fp-pe-field">',
      '          <label><span>Уникальная ссылка</span></label>',
      '          <div class="fp-pe-copy-row">',
      '            <input type="text" readonly class="fp-pe-input" data-pe-out-link aria-label="Уникальная ссылка профиля">',
      '            <button type="button" class="fp-pe-btn is-primary" data-pe-copy="link">Копировать</button>',
      '          </div>',
      '        </div>',
      '        <div class="fp-pe-field">',
      '          <label><span>Уникальный код</span></label>',
      '          <div class="fp-pe-copy-row">',
      '            <input type="text" readonly class="fp-pe-input" data-pe-out-code aria-label="Уникальный код профиля">',
      '            <button type="button" class="fp-pe-btn" data-pe-copy="code">Копировать</button>',
      '          </div>',
      '        </div>',
      '        <div class="fp-pe-hint">Скопируйте ссылку или код и вставьте в «Описание профиля» на форуме — Forum+ автоматически применит ваш дизайн для всех пользователей расширения. Если код длиннее 65 символов, при нажатии «Копировать» он публикуется на dpaste.org (запасной вариант — bpa.st) и заменяется коротким. Опубликованный код может прочитать любой, у кого есть ссылка.</div>',
      '        <div class="fp-pe-status" data-pe-status></div>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');

    document.documentElement.append(launch, panel, fontPreviewPopup, fontCatalogModal, bookmarksFeedModal, galleryModal, layoutEditorModal, profileEditorModal, hoverCard, notePopover);

    var fields = panel.querySelector('[data-fields]');
    var labels = {
      bg: 'Фон страницы',
      surface: 'Карточки',
      header: 'Шапка форума',
      control: 'Кнопки и поля',
      text: 'Основной текст',
      muted: 'Второстепенный текст',
      border: 'Границы',
      accent: 'Акцент'
    };

    var undoStack = [];
    var saveTimer = null;
    var primaryTabOrder = ['colors', 'presets', 'look', 'features', 'settings'];
    var tabOrder = ['modules', 'colors', 'presets', 'look', 'features', 'settings', 'profiles', 'bookmarks', 'history', 'notes', 'stats'];
    var activeTab = 'modules';

    var builtins = [
      {
        name: 'Полуночный индиго',
        theme: { bg: '#131722', surface: '#1b2232', text: '#e2e8f0', accent: '#818cf8', header: '#10131d', control: '#252d40', border: '#30394b', muted: '#94a3b8' },
        gradient: { enabled: true, color: '#30234f', angle: 135, intensity: 72 }
      },
      {
        name: 'Изумруд',
        theme: { bg: '#101b19', surface: '#192a25', text: '#e1f3eb', accent: '#34d399', header: '#0c1513', control: '#22382f', border: '#2b493e', muted: '#91b5a7' },
        gradient: { enabled: true, color: '#1b4439', angle: 120, intensity: 68 }
      },
      {
        name: 'Графит и янтарь',
        theme: { bg: '#191919', surface: '#252525', text: '#f0ece4', accent: '#f59e0b', header: '#141414', control: '#303030', border: '#45413a', muted: '#aaa49a' },
        gradient: { enabled: true, color: '#49331c', angle: 135, intensity: 62 }
      },
      {
        name: 'Ледяной',
        theme: { bg: '#101b2a', surface: '#1c2b3d', text: '#e6f4ff', accent: '#38bdf8', header: '#0b1420', control: '#263b50', border: '#344d64', muted: '#91aabd' },
        gradient: { enabled: true, color: '#183e57', angle: 145, intensity: 70 }
      },
      {
        name: 'Сливовый неон',
        theme: { bg: '#21121d', surface: '#2b1727', text: '#c2c2c2', accent: '#af74a0', header: '#351d30', control: '#22111e', border: '#76416c', muted: '#806f6f' },
        gradient: { enabled: false, color: '#a64fc7', angle: 90, intensity: 100 }
      },
      {
        name: 'Светлый день',
        theme: { bg: '#eef2f7', surface: '#ffffff', text: '#171c26', accent: '#2563eb', header: '#f8fafc', control: '#e2e8f0', border: '#cbd5e1', muted: '#64748b' },
        gradient: { enabled: true, color: '#dbeafe', angle: 150, intensity: 55 }
      }
    ];

    function clone(v) {
      return JSON.parse(JSON.stringify(v));
    }

    function getTheme() {
      return core.normalizeCustomTheme(settings.customTheme);
    }

    function setStatus(msg) {
      var node = panel.querySelector('[data-status]');
      if (node) {
        node.textContent = msg;
      }
    }

    function saveStorage() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        var payload = {
          [SETTINGS_KEY]: settings,
          [GRADIENT_KEY]: gradient,
          [PRESET_KEY]: presets.slice(0, 5)
        };
        safeStorageSet(payload, 'local');
        if (settings.ui.cloudSyncEnabled) {
          var syncSettings = clone(settings);
          if (syncSettings.ui && typeof syncSettings.ui.bgImageUrl === 'string' && syncSettings.ui.bgImageUrl.indexOf('data:') === 0 && syncSettings.ui.bgImageUrl.length > 4096) {
            syncSettings.ui.bgImageUrl = '';
            syncSettings.ui.bgImageEnabled = false;
          }
          safeStorageSet({
            [SETTINGS_KEY]: syncSettings,
            [GRADIENT_KEY]: gradient,
            [PRESET_KEY]: presets.slice(0, 5)
          }, 'sync');
        }
      }, 120);
    }

    function syncContrastIndicator() {
      var pill = panel.querySelector('[data-contrast-pill]');
      var sub = panel.querySelector('[data-contrast-sub]');
      if (!pill || !sub) {
        return;
      }
