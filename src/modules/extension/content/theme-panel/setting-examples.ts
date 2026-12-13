// @ts-nocheck
// Локальные скриншоты и GIF для демонстрации настроек без изменения их значений.
// Часть общей области видимости content-скрипта, порядок загрузки задаёт bundles.json.

var settingExamples = {
  'compact-feed': {
    comparison: [
      ['Обычная лента', 'В списке темы разделены широкими отступами.'],
      ['Компактная лента', 'В той же области помещается больше тем.']
    ]
  },
  'card-opacity': {
    comparison: [
      ['100% · Непрозрачные', 'Карточки полностью закрывают фон.'],
      ['60% · Полупрозрачные', 'Цвет фона виден сквозь карточки.']
    ]
  },
  'background-gradient': {
    comparison: [
      ['Однотонный фон', 'Позади ленты виден один цвет.'],
      ['Фон с градиентом', 'Цвет фона плавно переходит от тёмного к синему.']
    ]
  },
  'card-radius': {
    comparison: [
      ['0 px', 'У карточек прямые углы.'],
      ['24 px', 'У тех же карточек заметно скруглены углы.']
    ]
  },
  'post-font-size': {
    comparison: [
      ['12 px', 'Текст поста мелкий и занимает меньше места.'],
      ['18 px', 'Тот же текст крупнее и занимает больше строк.']
    ]
  },
  'post-line-height': {
    comparison: [
      ['120%', 'Строки текста расположены плотнее.'],
      ['200%', 'Между строками больше воздуха при том же размере шрифта.']
    ]
  },
  'dim-read-topics': {
    comparison: [
      ['Приглушение выключено', 'Открытые и свежие темы одинаковой яркости.'],
      ['Приглушение включено', 'Уже открытая тема «Маршрут к старой вышке» стала темнее.']
    ]
  },
  'hide-pinned-topics': {
    comparison: [
      ['Закрепления видны', 'Над обычными темами показана карусель закреплений.'],
      ['Закрепления скрыты', 'Лента начинается с обычных тем.']
    ]
  },
  'feed-stop-words': {
    comparison: [
      ['До фильтра', 'В списке есть тема «Обмен аптечками».'],
      ['Стоп-слово «обмен»', 'Тема про обмен скрылась, остальные темы остались в ленте.']
    ]
  },
  'exact-post-time': {
    comparison: [
      ['Время форума', 'Рядом с автором отображается обычная подпись форума.'],
      ['Точная дата и время', 'Рядом с автором видны дата и время в формате ДД.ММ.ГГГГ ЧЧ:ММ.']
    ]
  },
  'highlight-keywords': {
    comparison: [
      ['Подсветка выключена', 'Слово «маршрут» выглядит как остальной текст.'],
      ['Ключевое слово «маршрут»', 'Совпадение выделено прямо в тексте поста.']
    ]
  },
  'collapse-long-post': {
    alt: 'Кнопка «Показать полностью» разворачивает длинный пост и открывает его продолжение.'
  },
  'thread-preview': {
    alt: 'Кнопка «Превью» открывает первое сообщение темы поверх списка обсуждений.'
  },
  'collapse-quote': {
    alt: 'Кнопка «Развернуть цитату» показывает скрытую часть длинной цитаты.'
  },
  'snooze-topic': {
    alt: 'После выбора «Скрыть тред на неделю» в меню закреплённая тема исчезает из карусели.'
  }
};

function createSettingExample(id) {
  var example = settingExamples[id];
  var asset = 'setting-examples/' + id;
  var details = document.createElement('details');
  details.className = 'fp-setting-example';
  details.dataset.example = id;
  var summary = document.createElement('summary');
  summary.textContent = 'Посмотреть пример';
  details.appendChild(summary);
  // Карточка модуля открывает его настройки по клику в свободной области.
  details.addEventListener('click', function (event) { event.stopPropagation(); });

  var content = document.createElement('div');
  content.className = example.comparison ? 'fp-example-comparison' : 'fp-example-animation';

  function makeImage(alt) {
    var image = document.createElement('img');
    image.alt = alt;
    image.decoding = 'async';
    return image;
  }

  if (example.comparison) {
    example.comparison.forEach(function (frame, index) {
      var figure = document.createElement('figure');
      var caption = document.createElement('figcaption');
      caption.textContent = frame[0];
      var image = makeImage(frame[1]);
      figure.append(image, caption);
      content.appendChild(figure);
      details.addEventListener('toggle', function () {
        if (details.open && !image.hasAttribute('src')) image.src = getExtensionAssetUrl(asset + '-' + index + '.png');
      });
    });
  } else {
    var image = makeImage(example.alt);
    var play = document.createElement('button');
    play.type = 'button';
    play.textContent = 'Воспроизвести GIF';
    var showingAnimation = false;
    function showFrame(animate) {
      showingAnimation = animate;
      image.src = getExtensionAssetUrl(asset + (animate ? '.gif' : '.png'));
      play.textContent = animate ? 'Вернуть стоп-кадр' : 'Воспроизвести GIF';
    }
    play.addEventListener('click', function () { showFrame(!showingAnimation); });
    details.addEventListener('toggle', function () {
      if ((details.open && !image.hasAttribute('src')) || (!details.open && showingAnimation)) showFrame(false);
    });
    content.append(image, play);
  }
  details.appendChild(content);
  return details;
}

panel.querySelectorAll('[data-setting-example]').forEach(function (slot) {
  slot.replaceWith(createSettingExample(slot.dataset.settingExample));
});
