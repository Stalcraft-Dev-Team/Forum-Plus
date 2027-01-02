import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { buildBundles } from '../scripts/bundles.cjs';

const bundles = buildBundles(fileURLToPath(new URL('../', import.meta.url)));
const sandbox = { URL };
vm.runInNewContext(bundles.find(bundle => bundle.out === 'src/core.js').contents, sandbox);
const core = sandbox.EXBO_QR_CORE;
const stops = ['#000000', '#ffffff'];
const solid = text => core.applyAutoSolidColorToComposerText(text, stops[0]);
const gradient = text => core.applyAutoGradientToComposerText(text, stops);
const render = core.renderComposerMarkupPreview;

test('Цвет и градиент не показывают секрет до нажатия и сохраняют соседние спойлеры (#180)', () => {
  for (const format of [solid, gradient, text => core.buildComposerGradientBbcode(text, stops)]) {
    for (const spoiler of ['>!один секрет!<', '||два секрета||']) {
      assert.equal(format(spoiler), '[color=#000000]' + spoiler + '[/color]');
      const sample = 'А' + spoiler + spoiler + 'Б';
      const colored = format(sample);
      assert.equal(colored.split(spoiler).length, 3);
      assert.match(colored, /^\[color=#000000\]А\[\/color\]/);
      assert.ok(colored.endsWith('Б[/color]'));
      assert.equal(format(colored), colored);
      assert.equal((render(colored).match(/fp-prev-spoiler/g) || []).length, 2);
      const at = sample.indexOf('секрет');
      assert.equal(core.buildComposerGradientBbcode(sample, stops, undefined, at, at + 6), 'секрет');
    }
    for (const source of ['>! [ссылка](https://ex.bo/a?x=a||b||c) секрет!<', '||`а||б` текст||',
      '>!`а!<б` текст!<', '||текст с >!секретом!<||', '||строка\nпродолжение||', '||А|Б||',
      '||https://ex.bo/?x=a||b||c слово||', '||https://ex.bo/#a||b||c||']) {
      assert.equal(format(source), source);
      assert.match(render(format(source)), /^<details class="fp-prev-spoiler" open>.*<\/details>$/);
    }
    const multiline = format('до >!Секрет\nпродолжение!< после');
    assert.ok(multiline.includes('>!Секрет\nпродолжение!<'));
    assert.match(render(multiline), /<div>Секрет<br>продолжение<\/div><\/details>/);
    assert.doesNotMatch(render(format('||абзац\n\nдругой||')), /fp-prev-spoiler/);
    const block = format('>! первая\n>! вторая');
    assert.match(block, /^>! \[color=/);
    assert.match(block, /\n>! \[color=/);
    assert.equal((render(block).match(/fp-prev-spoiler/g) || []).length, 1);
    assert.equal(format('`>!код!< ||код||`'), '`>!код!< ||код||`');
  }
});

test('Окраска не превращает скобки и спойлеры в адреса Markdown-ссылок EXBO (#180, #220)', () => {
  for (const format of [solid, gradient, text => core.buildComposerGradientBbcode(text, stops)]) {
    for (const source of ['(тест)', 'слово(пример)', '((А))', 'этап (тест)', 'строка\n(пример)',
      'текст (>!Тайна!<)', 'текст (||Тайна||)', '||тест||(ещё)', '((||тайна||))', 'а(б)в(г)', '( )', '(']) {
      const colored = format(source);
      assert.doesNotMatch(colored, /\[(?:color=#[a-f\d]{6}|\/color)\]\(/i, colored);
      assert.equal(colored.replace(/\[\/?color(?:=#[a-f\d]{6})?\]/gi, ''), source);
      assert.equal(format(colored), colored);
      assert.equal(render(colored).replace(/<\/?span[^>]*>/g, ''), render(source));
    }
    const link = '[А](https://ex.bo/a_(b))';
    const sample = format('См. (' + link + ')');
    assert.ok(sample.includes(link));
    assert.equal((render(sample).match(/fp-prev-link/g) || []).length, 1);
  }
});

test('Окраска и предпросмотр согласуют пустые и экранированные маркеры с EXBO (#180)', () => {
  const wrap = body => '<details class="fp-prev-spoiler" open><summary>Спойлер</summary><div>' + body + '</div></details>';
  assert.equal(render('||||'), '||||');
  assert.equal(render('>!!<'), '&gt;!!&lt;');
  assert.equal(render('|||||'), wrap('|'));
  assert.equal(render('\\>!буквально!<'), '&gt;!буквально!&lt;');
  assert.equal(render('>!А\\!< и Б!<'), wrap('А!&lt; и Б'));
  assert.equal(render('||А\\||Б|| после'), wrap('А||Б|| после'));
  assert.equal(render('||А\\||Б|| и ||В||'), wrap('А||Б' + wrap(' и ') + 'В||'));
  assert.equal(render('||А\n>!Б!<||'), wrap('А<br>' + wrap('Б')));
  assert.equal(render('Текст >!А\n>!Б!< В'), 'Текст ' + wrap('А<br>&gt;!Б') + ' В');
  assert.equal(render('||А||||Б||'), wrap('А') + wrap('Б'));
  assert.equal(render('||А||Б||||В||'), wrap('А') + 'Б' + wrap('||В'));
  assert.equal(render('>!!< и >!текст!<'), wrap('!&lt; и &gt;!текст'));
  const sample = '\\||буквально|| и ||секрет||';
  assert.equal(render(sample), '||буквально|| и ' + wrap('секрет'));
  const ranges = core.collectComposerInlineSpoilers(sample);
  assert.equal(ranges.size, 1);
  assert.equal(ranges.get(sample.indexOf('||секрет')), sample.length);
  for (const format of [solid, gradient]) {
    assert.ok(format(sample).endsWith('||секрет||[/color]'));
    for (const source of ['||||секрет||', '||А\\||Б|| после', '>!!< и >!текст!<', '>!А\\!< и Б!<']) {
      assert.equal(format(source), source);
    }
  }
});

test('Студия предупреждает о спойлере в пути URL, но отличает его от отдельного спойлера (#180)', () => {
  for (const hidden of ['>!ответ!<', '||ответ||']) {
    const unsafe = render('См. https://forum.exbo.net/d/' + hidden);
    assert.match(unsafe, /fp-prev-warning/);
    assert.match(unsafe, /ответ/);
    assert.doesNotMatch(unsafe, /fp-prev-spoiler/);
    const spaced = render('https://forum.exbo.net/' + hidden.slice(0, 2) + ' ' + hidden.slice(2));
    assert.doesNotMatch(spaced, /fp-prev-warning/);
    assert.match(spaced, /fp-prev-spoiler/);
    for (const before of ['https://ex.bo', 'https://forum.exbo.net/d/ ', '(https://ex.bo/)', '<https://ex.bo/>']) {
      const safe = render(before + hidden);
      assert.doesNotMatch(safe, /fp-prev-warning/);
      assert.match(safe, /fp-prev-spoiler/);
    }
  }
});

test('Перед закрывающей меткой спойлера допустим знак > (#180)', () => {
  for (const word of ['<ТАЙНА>', 'ТАЙНА>', '<div>ТАЙНА</div>', '>', 'значение >>']) {
    const secret = '>!' + word + '!<';
    const raw = 'Ответ: ' + secret + ' и >!ещё!<';
    assert.equal(core.collectComposerInlineSpoilers(raw).get(7), 7 + secret.length);
    for (const format of [s => s, solid, gradient]) {
      const colored = format(raw);
      assert.ok(colored.includes(secret), colored);
      const html = render(colored);
      assert.equal((html.match(/fp-prev-spoiler/g) || []).length, 2, html);
      assert.ok(html.includes('<div>' + word.replaceAll('<', '&lt;').replaceAll('>', '&gt;') + '</div></details>'), html);
      assert.equal(format(colored), colored);
    }
  }
});

test('Абзац блочного спойлера EXBO и переход между блоками в предпросмотре (#180)', () => {
  const wrap = body => '<details class="fp-prev-spoiler" open><summary>Спойлер</summary><div>' + body + '</div></details>';
  assert.equal(render('>!Скрыто\nпродолжение\n\nВидно'), wrap('Скрыто<br>продолжение') + '<br><br>Видно');
  assert.equal(render('>!Скрыто\n>!\n>! ещё'), wrap('Скрыто<br><br>ещё'));
  assert.equal(render('>!А\n>!Б!< конец'), wrap('А<br>' + wrap('Б') + ' конец'));
  for (const boundary of ['#### Глава', '> Цитата', '- Список', '1. Пункт']) {
    assert.doesNotMatch(render('||начало\n' + boundary + '\nхвост||'), /fp-prev-spoiler/);
  }
});

test('Окраска не попадает на вторую строку строчного спойлера в цитате (#180)', () => {
  for (const [left, right] of [['||', '||'], ['>!', '!<']]) {
    for (const [prefix, next] of [['> Начало ', ''], ['> Начало ', '> '], ['>! Начало ', '>! '],
      ['> Цитата\n> Начало ', ''], ['>! > Начало ', '']]) {
      const secret = left + 'по шагам\n' + next + 'ещё' + right;
      const source = prefix + secret + ' конец';
      for (const format of [s => s, solid, gradient]) {
        const colored = format(source);
        assert.ok(colored.includes(secret), colored);
        assert.equal(format(colored), colored);
        const html = render(colored).replace(/<\/?span[^>]*>/g, '');
        assert.ok(html.includes('<div>по шагам<br>ещё</div></details>'), html);
      }
    }
  }
});

test('Окраска защищает код, который начинается в цитате и заканчивается на другой строке (#180, #220)', () => {
  for (const [open, close] of [['[code]', '[/code]'], ['[code=js]', '[/code]'], ['`', '`'], ['``', '``'],
    ['```js', '```'], ['~~~', '~~~']]) {
    for (const lead of ['> ', '> Цитата ', '>! > Пример ']) {
      const quoted = lead + open + '\nТекст ||скрыто||\n' + close;
      const raw = 'До\n\n' + quoted + '\n\nПосле';
      for (const format of [solid, gradient]) {
        const colored = format(raw);
        assert.ok(colored.includes(quoted), colored);
        assert.equal(format(colored), colored);
        assert.match(colored.slice(colored.lastIndexOf('\n') + 1), /\[color=/);
      }
      const from = raw.indexOf('Текст'), to = raw.indexOf('||\n') + 2;
      assert.equal(core.buildComposerSolidColorBbcode(raw, '#123456', from, to), raw.slice(from, to));
      assert.equal(core.buildComposerGradientBbcode(raw, ['#123456', '#789abc'], undefined, from, to), raw.slice(from, to));
    }
  }
});

test('Заголовок в цитате или списке завершает строку и не скрывает следующий абзац (#180, #220)', () => {
  for (const prefix of ['> ', '>! ', '- ', '1. ', '>! > ', '>! - ']) {
    for (const format of [s => s, solid, gradient]) {
      const html = render(format(prefix + '#### ||раз\nдва||')).replace(/<\/?span[^>]*>/g, '');
      assert.match(html, /fp-prev-h4">[|]{2}раз<\/div>/);
      assert.equal((html.match(/fp-prev-spoiler/g) || []).length, Number(prefix.startsWith('>!')), html);
    }
  }
});

test('Во вложенной цитате и блочном спойлере сохраняются заголовок и уровни разметки (#220)', () => {
  for (const [prefix, quotes, spoilers] of [['>! > ', 1, 1], ['>! >! ', 0, 2], ['> > ', 2, 0],
    ['> >! ', 1, 1], ['>! > > ', 2, 1], ['>! - ', 0, 1], ['> 1. ', 1, 0]]) {
    for (const format of [s => s, solid, gradient]) {
      const source = prefix + '#### Раздел ###';
      const colored = format(source);
      assert.equal(format(colored), colored);
      const html = render(colored).replace(/<\/?span[^>]*>/g, '');
      assert.ok(html.includes('fp-prev-h4">Раздел</div>'), html);
      assert.equal((html.match(/<blockquote/g) || []).length, quotes, html);
      assert.equal((html.match(/<details/g) || []).length, spoilers, html);
      assert.doesNotMatch(html, /&gt;|&#62;|###/);
    }
  }
  assert.match(render('>! > начало\n>! > конец\n\n>! обычный текст'), /начало<br>конец<\/blockquote><br>обычный текст/);
});

test('Пустые ячейки таблицы не образуют спойлер, заполненные ячейки справа остаются видны (#180, #221)', () => {
  const sample = '| А | Б |\n|---|---|\n| ||данные|| | >!скрыто!< |';
  for (const format of [text => text, solid, gradient]) {
    const formatted = format(sample);
    assert.doesNotMatch(formatted, /\[color=#[a-f\d]{6}\]\|\|/i);
    const html = render(formatted).replace(/<\/?span[^>]*>/g, '');
    assert.match(html, /<td>данные<\/td>/);
    assert.match(html, /<div>скрыто<\/div>/);
    assert.equal((html.match(/fp-prev-spoiler/g) || []).length, 1);
  }
});

test('Все уровни заголовков сохраняются после отступов, в списках, цитатах и спойлерах (#220)', () => {
  for (let level = 1; level <= 6; level++) {
    const hashes = '#'.repeat(level);
    for (const prefix of ['', ' ', '   ', '> ', '>!', '>! ', '- ', '1. ', '> Цитата\n', '- Список\n']) {
      const sample = prefix + hashes + '\tЗаголовок ###  ';
      for (const format of [text => text, solid, gradient]) {
        const html = render(format(sample)).replace(/<\/?span[^>]*>/g, '');
        assert.ok(html.includes('<div class="fp-prev-h fp-prev-h' + level + '">Заголовок</div>'), html);
      }
    }
  }
  assert.doesNotMatch(render('    #### Код\n\t#### Тоже код\n####### Обычный текст'), /fp-prev-h/);
  assert.match(render('#### Глава###'), />Глава<\/div>/);
  assert.match(render('#### С\\#'), />С#<\/div>/);
  assert.match(render('>!Начало\n#### Глава\n\nКонец'), /Глава<\/div><\/div><\/details><br><br>Конец$/);
});

test('Во вложенном списке отступ заголовка не превращает решётки в текст или код (#220)', () => {
  for (const format of [s => s, solid, gradient]) {
    for (let level = 1; level <= 6; level++) {
      const marker = '#'.repeat(level);
      for (const gap of ['\n', '\n\n']) {
        const sample = '- Первый\n  - Второй' + gap + '    ' + marker + ' Глава\n\nКонец';
        const output = format(sample);
        assert.ok(output.includes('\n    ' + marker + ' '), output);
        const html = render(output).replace(/<\/?span[^>]*>/g, '');
        assert.ok(html.includes('fp-prev-h' + level + '">Глава</div>'), html);
        assert.ok(html.endsWith('Конец'));
      }
    }
    for (const before of ['Текст\n\n', '- Пункт\n\n\n', '- Пункт\n\n    ', '- Пункт\n\nТекст\n\n']) {
      const code = format(before + '    #### Пример');
      assert.ok(code.endsWith('    #### Пример'));
      assert.doesNotMatch(render(code), /fp-prev-h4/);
    }
  }
});

test('Незаконченное второе зачёркивание не открывает блок кода (#223)', () => {
  const raw = '~~Hi~~~~B\nследующий абзац';
  assert.equal(core.classifyComposerCodeSelection(raw, raw.indexOf('следующий'), raw.length), '');
  assert.doesNotMatch(render(raw), /fp-prev-code/);
  for (const format of [solid, gradient]) assert.match(format(raw).split('\n')[1], /\[color=/);
});

test('Окраска сохраняет короткие разделители таблиц EXBO и выравнивание (#220)', () => {
  for (const line of ['| - | - |', '|:-|:-:|', '| --- | -: |', '| -- | --- |']) {
    const raw = '| A | B |\n' + line + '\n| X | Y |';
    for (const format of [solid, gradient, text => core.buildComposerSolidColorBbcode(text, stops[0], 0, text.length)]) {
      const colored = format(raw);
      assert.equal(colored.split('\n')[1], line);
      assert.match(colored, /\[color=/);
      assert.match(render(colored), /<table class="fp-prev-table">/);
      assert.equal(format(colored), colored);
    }
  }
});

test('Окраска и предпросмотр различают подчёркивание заголовка и разделитель EXBO (#220)', () => {
  for (const format of [s => s, solid, gradient]) {
    const preview = source => render(format(source)).replace(/<\/?span[^>]*>/g, '');
    for (const [prefix, mark, level] of [['', '====', 1], ['', '---', 2], ['', '--', 2],
      ['> ', '----', 2], ['>! ', '----', 2], ['>! ', '===', 2]]) {
      const source = prefix + 'Заголовок\n' + prefix + mark;
      assert.ok(format(source).endsWith('\n' + prefix + mark), source);
      assert.ok(preview(source).includes('fp-prev-h' + level + '">Заголовок</div>'), preview(source));
    }
    for (const marker of ['----', '***', '____', '- - -', '* * *', '_ _ _']) {
      const source = '>! #### Глава\n>! ' + marker;
      assert.ok(format(source).endsWith('\n>! ' + marker));
      assert.match(preview(source), /fp-prev-h4">Глава<\/div><hr class="fp-prev-hr"><\/div><\/details>/);
    }
    assert.match(preview('Пример\n\n---\n\nПодпись'), /Пример<br><br>—<br><br>Подпись/);
    assert.doesNotMatch(preview('- Пункт\n---'), /fp-prev-h/);
    assert.match(preview('- Пункт\n----'), /<li>Пункт<br>—-<\/li>/);
    assert.match(preview('>! - Пункт\n>! ---'), /<li>Пункт<br>—<\/li>/);
    assert.match(preview('>! 1. #### Раздел\n>! 2. Итог'), /<ol [^>]+><li><div [^>]*fp-prev-h4">Раздел<\/div><\/li><li>Итог<\/li><\/ol>/);
    assert.match(preview('> - [x] Да\n> - [ ] Нет'), /☑.*Да.*☐.*Нет/);
    assert.match(preview('1. Пункт\n\n***'), /<\/ol><br><hr class="fp-prev-hr">/);
    assert.doesNotMatch(preview('```\nТекст\n---\n```'), /fp-prev-h/);
    assert.doesNotMatch(preview('||Первая\n----\nвторая||'), /fp-prev-spoiler/);
  }
});

test('Предпросмотр сохраняет разметку и конец темы при переходе через 12 000 символов (#221)', () => {
  const head = '## Введение\n**Важно**\n';
  const tail = '\n[quote]Цитата[/quote]\n[ссылка](https://ex.bo)\n[b]Конец[/b]';
  for (const n of [11627, 11999, 12000, 12001, 12258, 20000, 50000, 100000]) {
    const body = 'Абзац для проверки текста.\n';
    const space = n - head.length - tail.length;
    const raw = head + body.repeat(Math.floor(space / body.length)) + 'а'.repeat(space % body.length) + tail;
    assert.equal(raw.length, n);
    for (const format of [s => s, solid, gradient]) {
      const html = render(format(raw));
      assert.match(html, /^<div class="fp-prev-h fp-prev-h2">/);
      assert.match(html, /<blockquote class="fp-prev-quote">Цитата<\/blockquote>/);
      assert.match(html, /<a class="fp-prev-link" href="https:\/\/ex.bo"/);
      assert.ok(html.endsWith('</strong>'));
      assert.ok(html.replace(/<[^>]+>/g, '').endsWith('ссылкаКонец'));
      assert.doesNotMatch(html, /Упрощённый|\[\/?color|&#FP/);
    }
  }
});

test('Блоки, эмодзи и экранирование не зависят от прежнего места обрезки (#221)', () => {
  for (const block of ['[quote]строка\n\n**текст**[/quote]', '~~~js\n<b>код</b>\n\n# пример\n~~~',
    '| Имя | Данные |\n| --- | --- |\n| 💡 | **текст** |', '||до [метка](https://ex.bo) после||',
    '[color=#00aa55]строка\n\nещё[/color]', '👩‍💻 <img onerror=alert()> & &#FPCODE0;']) {
    const start = 'д'.repeat(11999 - Math.floor(block.length / 2)) + '\n';
    const html = render(start + block + '\n\n**Хвост**');
    assert.equal(html, render(start) + render(block + '\n\n**Хвост**'));
    assert.doesNotMatch(html, /<img onerror/);
  }
  const incomplete = '[quote]'.repeat(4000) + 'ответ';
  for (const format of [solid, gradient]) assert.ok(format(incomplete).startsWith('[quote]'.repeat(4000) + '[color='));
  const nested = '[quote]Первый [quote=Автор]Второй[/quote] конец[/quote]';
  assert.equal(gradient(nested + 'Я'), nested + gradient('Я'));
  const code = '[quote]До [code][/quote][/code] после[/quote]';
  assert.equal(gradient(code + 'Я'), code + gradient('Я'));
});

test('Незакрытые теги и неполные строки большой таблицы сохраняют конец черновика (#221)', () => {
  for (const tag of ['[quote]', '[list]', '[spoiler]', '[b]']) {
    const raw = tag.repeat(4100) + 'последняя строка';
    assert.equal(render(raw), raw);
  }
  for (const tag of ['[b]', '[i]', '[u]', '[s]', '[sup]', '[sub]', '[size=18]', '[center]']) {
    const raw = tag.repeat(6000);
    // В начале уже есть закрытый тег, в конце ещё одна пара другого типа.
    const tail = tag === '[i]' ? ['[b]конец[/b]', '<strong>конец</strong>'] : ['[i]конец[/i]', '<em>конец</em>'];
    assert.equal(render('[B]старт[/B]' + raw + tail[0]), '<strong>старт</strong>' + raw + tail[1]);
  }
  const headers = 'Колонка|'.repeat(48);
  const table = '|' + headers + '\n|' + '---|'.repeat(48) + '\n' + '| строка |\n'.repeat(1500);
  const result = render(table + '\n**после**');
  assert.equal((result.match(/<td>строка<\/td>/g) || []).length, 1500);
  assert.equal((result.match(/<td colspan="47"><\/td>/g) || []).length, 1500);
  assert.ok(result.endsWith('<strong>после</strong>'));
});

test('Длинный хвост незакрытых тегов не забирает конец черновика и код (#221)', () => {
  const code = '[CoDe]кусок [code] и ||маркер||[/cOde]';
  const expected = '<pre class="fp-prev-code"><code>кусок [code] и ||маркер||</code></pre>';
  assert.equal(render(code), expected);
  for (const tag of ['[code]', '[img]', '[media]', '[video]', '[audio]', '[url]', '[url=https://ex.bo]']) {
    const raw = code + '\n' + tag.repeat(4500);
    for (const format of [solid, gradient]) {
      assert.equal(format(raw + ' конец'), raw + ' ' + format('конец'));
      const applied = format(raw + ' `код` хвост');
      assert.ok(applied.startsWith(raw + ' `код` '));
      assert.ok(applied.endsWith('[/color]'));
    }
    assert.equal(render(raw + ' **конец**'), expected + '<br>' + tag.repeat(4500) + ' <strong>конец</strong>');
  }
  for (const tag of ['[quote=', '[spoiler=']) {
    const raw = tag.repeat(5000);
    assert.equal(render(raw + '[b]конец[/b]'), raw + '<strong>конец</strong>');
  }
});

test('Отступ кода защищает заголовки, спойлеры и цветовые теги от разбора (#220)', () => {
  const raw = '    #### Пример\n\t||открыто||\n    **звёздочки** <x>';
  for (const format of [text => text, solid, gradient]) {
    assert.equal(format(raw), raw);
    const example = render(format('До\n\n' + raw + '\n\n#### После'));
    assert.match(example, /<pre class="fp-prev-code"><code>#### Пример\n\|\|открыто\|\|\n\*\*звёздочки\*\* &lt;x&gt;<\/code><\/pre>/);
    assert.equal((example.match(/fp-prev-h4/g) || []).length, 1);
    assert.doesNotMatch(example, /fp-prev-spoiler/);
    assert.equal(format('>! \tкод'), '>! \tкод');
    assert.match(render(format('>! \tкод')), /fp-prev-spoiler.*<code>код<\/code>/);
    assert.match(render(format('Обычная строка\n    продолжение')), /продолжение|color:/);
    assert.doesNotMatch(render(format('Обычная строка\n    продолжение')), /fp-prev-code/);
  }
});

test('Обратная косая черта в пути не экранирует цветовую разметку (#220)', () => {
  for (const format of [solid, gradient]) {
    for (const raw of ['#### C:\\dev\\test\\', 'путь C:\\doc\\ \\ папка', 'C:\\abc\\def', '>! Секрет\\', 'слеш\\\nконец']) {
      const formatted = format(raw);
      assert.doesNotMatch(formatted, /\\\[\/?color/i);
      assert.equal(formatted.replace(/\[\/?color(?:=#[a-f\d]{6})?\]/gi, ''), raw);
      assert.equal(format(formatted), formatted);
    }
    assert.ok(format('Три точки... и дальше').includes('...'));
  }
});

test('Окраска длинных отступов и пробелов не меняет текст и границы таблицы (#221)', () => {
  const gap = ' \t'.repeat(25000);
  for (const format of [solid, gradient]) {
    const raw = 'Строка\n' + gap + 'Начало' + gap + 'конец' + gap;
    const result = format(raw);
    assert.ok(result.includes('\n' + gap + '[color='));
    assert.ok(result.endsWith('[/color]' + gap));
    assert.equal(result.replace(/\[\/?color(?:=#[a-f\d]{6})?\]/gi, ''), raw);
    for (const row of ['| :-- | --: |', ' -- | -- ', ' -- |', '|--|:--:|--', '| -- |' + gap]) {
      assert.equal(format(row + '\nхвост'), row + '\n' + format('хвост'));
    }
  }
});

test('Подчёркивания внутри спойлера не закрывают внешнее выделение при окраске (#175)', () => {
  const strip = html => html.replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1');
  for (const [open, close] of [['||', '||'], ['>!', '!<'], ['[spoiler]', '[/spoiler]'], ['[spoiler=Секрет]', '[/spoiler]']]) {
    for (const mark of ['__', '___']) {
      const inner = open + mark + 'ключ' + mark + close;
      const text = mark + 'Подсказка ' + inner + ' и ' + inner + mark;
      const expected = render(text);
      assert.equal((expected.match(/<strong>/g) || []).length, 3, text);
      for (const format of [solid, gradient]) assert.equal(strip(render(format(text))), expected, text);
      const start = text.indexOf(mark + 'ключ');
      const end = start + mark.length * 2 + 'ключ'.length;
      const selection = core.buildComposerGradientBbcode(text, stops, undefined, start, end);
      assert.equal(strip(render(text.slice(0, start) + selection + text.slice(end))), expected, text);
    }
  }
});

test('Одиночное подчёркивание между пробелами не мешает выделению до и после окраски (#175)', () => {
  for (const [mark, tag] of [['_', 'em'], ['__', 'strong'], ['___', 'em']]) {
    for (const body of ['А _ Б', 'А _ `код` _ Б']) {
      const text = '||' + mark + body + mark + '||';
      const expected = render(text);
      assert.ok(expected.includes('<' + tag + '>'), text);
      for (const format of [solid, gradient]) {
        assert.equal(render(format(text)).replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1'), expected);
      }
    }
  }
  assert.equal(render('А _ Б _ В'), 'А _ Б _ В');
});

test('Звёздочки в имени не перехватывают курсив вокруг упоминания (#175)', () => {
  for (const prefix of ['@', '@&', '#', '#&']) {
    const mention = prefix + '"*(Игрок)*"#4';
    const preview = '<span class="fp-prev-mention">' + mention.replace('&', '&amp;').replaceAll('"', '&quot;') + '</span>';
    for (const format of [s => s, solid, gradient]) {
      assert.equal(render(format(mention)), preview);
      assert.equal(render(format('x^(*' + mention + '*)')), render(format('x')) + '<sup><em>' + preview + '</em></sup>');
    }
  }
});

test('Маркеры в коде, адресе и подсказке ссылки не закрывают спойлер внутри индекса (#175)', () => {
  for (const spoiler of ['||[карта](https://ex.bo/?x=a||b||c)||', '||[карта](<https://ex.bo/map)1> "День | Ночь") а)б||',
    '||`а||б` в)г||', '>!`а!<б` в)г!<', '[spoiler]`[/spoiler]` а)б[/spoiler]']) {
    for (const [marker, tag] of [['^', 'sup'], ['~', 'sub']]) {
      const body = 'до ' + spoiler + ' после';
      const index = marker + '(' + body + ')';
      const text = 'x' + index;
      assert.equal(render(text), 'x<' + tag + '>' + render(body) + '</' + tag + '>');
      for (const format of [solid, gradient]) {
        assert.equal(format(text), format('x') + index);
        const draft = text.slice(0, -1);
        assert.equal(format(draft), format(draft.replace(marker, '+')).replace('+', marker));
      }
      assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, 3, 5), 'до');
    }
  }
});

test('Курсив сразу после упоминания или имени файла сохраняется при окраске (#175)', () => {
  for (const raw of ['_@user_*Б*', '_@user_1_*Б*', '*файл_1*_Б_', '**документ_123**_Б_', '~~файл_1~~_Б_', '_А__*Б*_']) {
    for (const text of [raw, '||' + raw + '||', '[ссылка](https://ex.bo)' + raw]) {
      const strip = html => html.replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1');
      for (const format of [solid, gradient]) {
        assert.equal(strip(render(format(text))), strip(render(text)), text);
      }
    }
  }
});

test('Скобки в адресе между < и > не закрывают индекс в предпросмотре (#175)', () => {
  for (const url of ['<https://ex.bo/a)1>', '<https://ex.bo/a(b)>', '<https://ex.bo/a(1>']) {
    for (const [marker, tag] of [['^', 'sup'], ['~', 'sub']]) {
      const body = 'до ' + url + ' после';
      for (const format of [s => s, solid, gradient]) {
        assert.equal(render(format('x' + marker + '(' + body + ')')), render(format('x')) + '<' + tag + '>' + render(body) + '</' + tag + '>');
      }
    }
  }
});

test('Экранированные кавычки остаются частью имени, незакрытое упоминание не захватывает текст (#175)', () => {
  for (const prefix of ['@', '@&', '#', '#&']) {
    const unfinished = prefix + '"имя\\"#4';
    const mention = prefix + '"имя\\" ещё"#4';
    const expected = '<span class="fp-prev-mention">' + mention.replace('&', '&amp;').replaceAll('"', '&quot;') + '</span>';
    assert.equal(render(mention), expected);
    assert.doesNotMatch(render(unfinished), /fp-prev-mention/);
    for (const format of [solid, gradient]) {
      assert.equal(format(mention + ' Я'), mention + ' ' + format('Я'));
      assert.match(format(unfinished), /^\[color=/);
      assert.equal(render(format(mention)), expected);
    }
  }
  const draft = '@"' + '\\'.repeat(34);
  for (const format of [solid, gradient]) assert.equal(format(draft), format('@"') + '\\'.repeat(34));
});

test('Цвет перед @ или # не превращает часть адреса и текст без пробела в упоминание (#175)', () => {
  for (const raw of ['почта@domain.ru', '“*Да*”@Name', '"*Я*"@"A__B"#4', 'слово#user#4', '(@User)', 'ок @"A__B"#4', '*да*@Name']) {
    const expected = render(raw).includes('fp-prev-mention');
    for (const format of [solid, gradient]) {
      assert.equal(render(format(raw)).includes('fp-prev-mention'), expected, raw);
    }
  }
  assert.doesNotMatch(render('почта[color=red]@domain.ru[/color]'), /fp-prev-mention/);
  assert.match(render('[color=red]([/color][color=blue]@User[/color]'), /fp-prev-mention/);
  assert.equal(render('&#FPCOLOR0;@User'), '&amp;#FPCOLOR0;@User');
});

test('Окраска и предпросмотр не отделяют диакритику и клавишу от последнего символа упоминания (#175)', () => {
  for (const mention of ['@Алиса\u0301', '@user1️⃣', '@user#p1️⃣', '@Алиса', '@user#p123']) {
    const text = mention + ' Я';
    const preview = '<span class="fp-prev-mention">' + mention + '</span>';
    assert.equal(render(mention), preview);
    for (const format of [solid, gradient]) {
      assert.equal(format(text), mention + ' ' + format('Я'));
      assert.equal(render(format(text)), preview + ' ' + render(format('Я')));
    }
    assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, 1, text.length), mention.slice(1) + ' ' + gradient('Я'));
  }
});

test('Подчёркивания внутри слова не закрывают выделение на границе цветовых сегментов (#175)', () => {
  const colored = '[color=#abcdef]А[/color][color=#aaaaaa]_Б_[/color][color=#abcdef]В[/color]';
  assert.match(render(colored), /<em>Б<\/em>/);
  const draft = '_[color=#123456]_[/color][color=#abcdef]Я[/color]'.repeat(240);
  assert.equal(render(draft + '\n_да_').replace(/<span style="color:#[a-f0-9]{6}">|<\/span>/gi, ''),
    '__Я'.repeat(240) + '<br><em>да</em>');
  for (const raw of ['_file__id_', '_а_б_', '_aaa_b_ccccccccccccccccccc_', '__аргумент__номер__', 'имя_файла_с_датой', 'раз__два__три']) {
    const expected = render(raw);
    for (const format of [solid, gradient]) {
      assert.equal(render(format(raw)).replace(/<span style="color:#[a-f0-9]{6}">|<\/span>/gi, ''), expected, raw);
    }
  }
});

test('Непарный курсив перед именем файла не забирает жирное выделение при окраске (#175)', () => {
  const strip = html => html.replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1');
  for (const mark of ['__', '___']) {
    const name = mark + 'test_1' + mark;
    for (const wrap of [s => s, s => '||' + s + '||', s => '[' + s + '](https://ex.bo)']) {
      const text = wrap('_main.js и «' + name + '»');
      const expected = render(text);
      assert.ok(expected.includes(mark === '__' ? '<strong>test_1</strong>' : '<em><strong>test_1</strong></em>'), text);
      for (const format of [solid, gradient]) assert.equal(strip(render(format(text))), expected, text);
      const start = text.indexOf(name);
      const end = start + name.length;
      const selection = core.buildComposerGradientBbcode(text, stops, undefined, start, end);
      assert.equal(strip(render(text.slice(0, start) + selection + text.slice(end))), expected, text);
    }
  }
});

test('Автоцвет и градиент не разрывают соседние фрагменты курсива с разными маркерами (#175)', () => {
  for (const format of [s => s, solid, gradient]) {
    assert.equal(render(format('*А*_*Б*_')).replace(/<span style="color:#[a-f0-9]{6}">|<\/span>/gi, ''),
      '<em>А</em><em><em>Б</em></em>');
    for (const raw of ['*А*_Б_', '_А_*Б*']) {
      assert.equal(render(format(raw)).replace(/<span style="color:#[a-f0-9]{6}">|<\/span>/gi, ''),
        '<em>А</em><em>Б</em>', raw);
    }
  }
});

test('Курсив со звёздочками виден с обеих сторон кода и в прямых кавычках (#175)', () => {
  for (const format of [s => s, solid, gradient]) {
    for (const raw of ['*А*`код`*Б*', '"*цитата*"', "'*цитата*'"]) {
      const expected = render(format(raw.replaceAll('*', '_')));
      assert.match(expected, /<em>/);
      assert.equal(render(format(raw)), expected, raw);
    }
  }
});

test('Индекс с адресом в угловых скобках остаётся целым при окрашивании (#175)', () => {
  for (const index of ['^(<https://ex.bo>)', '~(до <https://ex.bo/map> после)']) {
    for (const format of [solid, gradient]) {
      assert.equal(format('x' + index), format('x') + index);
      assert.equal(render(format('x' + index)), render(format('x')) + render(index));
    }
    assert.equal(core.buildComposerGradientBbcode('x' + index, stops, undefined, 1, index.length), index.slice(0, -1));
  }
});

for (const label of ['[ссылка]', '![фото]']) {
  test('Автоцвет и градиент сохраняют непарные скобки в адресе ' + label + ' (#175)', () => {
    for (const target of ['<https://ex.bo/img(1.png>', '<https://ex.bo/img)1.png?a=1&b=2> "Карта (день)"']) {
      const link = label + '(' + target + ')';
      const text = 'Тест ' + link;
      assert.equal(solid(text), '[color=#000000]Тест[/color] ' + link);
      assert.equal(gradient(text), gradient('Тест') + ' ' + link);
      const start = text.indexOf('img');
      assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, start, text.length), text.slice(start));
    }
  });
}

test('Предпросмотр использует адрес без угловых скобок, сохраняя заголовок и проверку схемы (#175)', () => {
  const link = '[ссылка](<https://ex.bo/img(1.png>)';
  const image = '![фото](<https://ex.bo/img)1.png?a=1&b=2> "Карта (день)")';
  const expected = '<a class="fp-prev-link" href="https://ex.bo/img(1.png" target="_blank" rel="noopener noreferrer">ссылка</a>' +
    '<img class="fp-prev-img" src="https://ex.bo/img)1.png?a=1&amp;b=2" alt="фото" title="Карта (день)" referrerpolicy="no-referrer">';
  for (const color of [solid, gradient]) {
    assert.equal(render(color('Тест ' + link + image)), render(color('Тест')) + ' ' + expected);
  }
  assert.doesNotMatch(render('[x](<javascript:alert(1)>) ![y](<file:///img(1.png>)'), /<a\b|<img\b/);
});

test('Автоцвет и градиент оставляют курсив смайла внутри спойлера и правильно вкладывают цвет (#175)', () => {
  const open = '<details class="fp-prev-spoiler" open><summary>Спойлер</summary><div>';
  const close = '</div></details>';
  for (const [left, right] of [['||', '||'], ['>!', '!<'], ['[spoiler]', '[/spoiler]'], ['[SPOILER=Спойлер]', '[/SPOILER]']]) {
    for (const marker of ['_', '*']) {
      const wrap = text => left + marker + text + marker + right;
      for (const color of [solid, gradient]) {
        const spoiler = wrap(':Kappa:');
        assert.equal(color(spoiler), spoiler);
        assert.equal(render(color(spoiler)), open + '<em>:Kappa:</em>' + close);
        const mixed = wrap('Я :Kappa:');
        const block = left.startsWith('[');
        assert.equal(color(mixed), block ? wrap('[color=#000000]Я[/color] :Kappa:') : mixed);
        const letter = block ? '<span style="color:#000000">Я</span>' : 'Я';
        assert.equal(render(color(mixed)), open + '<em>' + letter + ' :Kappa:</em>' + close);
      }
    }
  }
  assert.equal(render('||*А|| ||Б*||'), open + '*А' + close + ' ' + open + 'Б*' + close);
  assert.equal(render('*до ||слово|| после*'), '<em>до ' + open + 'слово' + close + ' после</em>');
  assert.equal(render('*до [center]слово*[/center]'), '*до <div class="fp-prev-center">слово*</div>');
});

test('Курсив вокруг спойлера и в подписи ссылки не пересекает соседние элементы (#175)', () => {
  for (const [open, close] of [['||', '||'], ['>!', '!<'], ['[spoiler=Подпись]', '[/spoiler]']]) {
    for (const format of [s => s, solid, gradient]) {
      const body = open + 'Я :Kappa:' + close;
      assert.equal(render(format('_до ' + body + ' после_')), render(format('*до ' + body + ' после*')));
      for (const word of ['__текст__', 'H~(2)O', 'м^(2)', '**текст**']) {
        const spoiler = open + word + close;
        const inner = render(format(spoiler));
        assert.match(inner, /<strong>|<sub>|<sup>/);
        for (const mark of ['_', '*']) {
          assert.equal(render(format(mark + spoiler + mark)), '<em>' + inner + '</em>');
        }
      }
      for (const [left, right] of [['*__', '__*'], ['_**', '**_']]) {
        const mixed = open + left + 'Я' + right + close;
        const letter = open.startsWith('[') ? format('Я') : 'Я';
        assert.equal(format(mixed), open + left + letter + right + close);
        assert.ok(render(format(mixed)).includes('<em><strong>' + render(letter) + '</strong></em>'));
      }
      const link = open + '[*карта*](https://ex.bo/map "Зона ||1||")' + close;
      assert.match(render(format(link)), /<a [^>]+><em>карта<\/em><\/a>/);
      for (const [start, end] of [['_*', '*_'], ['*_', '_*']]) {
        const nested = open + start + ':Kappa:' + end + close;
        assert.equal(format(nested), nested);
        assert.match(render(nested), /<em><em>:Kappa:<\/em><\/em>/);
      }
    }
  }
  for (const mark of ['_', '*']) {
    const split = '[' + mark + 'А](https://ex.bo/a) [Б' + mark + '](https://ex.bo/b)';
    assert.doesNotMatch(render(split), /<em>/);
    assert.doesNotMatch(render('||' + mark + 'А|| ||Б' + mark + '||'), /<em>/);
  }
});

test('Выделение охватывает вложенный спойлер целиком, в том числе в многострочном блоке (#175)', () => {
  const wrap = body => '<details class="fp-prev-spoiler" open><summary>Спойлер</summary><div>' + body + '</div></details>';
  const bold = '<strong>А ' + wrap('Б') + ' В</strong>';
  assert.equal(render('[spoiler][b]А ||Б|| В[/b][/spoiler]'), wrap(bold));
  assert.equal(render('||**А >!Б!< В**||'), wrap(bold));
  assert.equal(render('[spoiler]Верх\n[b]А ||Б|| В[/b]\nНиз[/spoiler]'), wrap('Верх<br>' + bold + '<br>Низ'));
  for (const mark of ['_', '*']) {
    const body = mark + 'А ||Б|| В' + mark;
    assert.equal(render('[spoiler]' + body + '[/spoiler]'), wrap('<em>А ' + wrap('Б') + ' В</em>'));
    assert.equal(render('[spoiler]' + mark + 'А ||Б' + mark + '||[/spoiler]'), wrap(mark + 'А ' + wrap('Б' + mark)));
  }
  assert.equal(render('https://x||Я||_слово_'), 'https://x' + wrap('Я') + '<em>слово</em>');
  assert.equal(render('&#FPGROUP0; ||Б||'), '&amp;#FPGROUP0; ' + wrap('Б'));
  for (const draft of ['![||А](https://x) Б||', '||А ![Б||](https://x)']) {
    assert.match(render('до ' + draft + ' после'), /^до (?!undefined).* после$/);
  }
});

test('Жирное начертание и зачёркивание не пересекают края двух разных ссылок (#175)', () => {
  const pair = '[А](https://ex.bo/a) [Б](https://ex.bo/b)';
  const links = render(pair);
  const spoiler = render('||' + pair + '||');
  for (const [mark, tag] of [['**', 'strong'], ['__', 'strong'], ['~~', 'del']]) {
    const split = '[' + mark + 'А](https://ex.bo/a) [Б' + mark + '](https://ex.bo/b)';
    const format = value => '<' + tag + '>' + value + '</' + tag + '>';
    assert.equal(render('||' + split + '||'), spoiler.replace('>А<', '>' + mark + 'А<').replace('>Б<', '>Б' + mark + '<'));
    assert.equal(render(mark + pair + mark), format(links));
    assert.equal(render('[' + mark + 'А' + mark + '](https://ex.bo/a) [Б](https://ex.bo/b)'),
      links.replace('>А<', '>' + format('А') + '<'));
  }
});

test('Незакрытый маркер первой ссылки не забирает выделение второй подписи (#175)', () => {
  for (const [mark, tag] of [['**', 'strong'], ['__', 'strong'], ['~~', 'del'], ['_', 'em'], ['*', 'em']]) {
    const first = '[' + mark + 'А](https://ex.bo/a)';
    const second = '[' + mark + 'Б' + mark + '](<https://ex.bo/img(> "Б")';
    const label = render('[Б](<https://ex.bo/img(> "Б")').replace('>Б<', '><' + tag + '>Б</' + tag + '><');
    assert.equal(render(first + ' ' + second), render(first) + ' ' + label);
    assert.equal(render(mark + second + mark), '<' + tag + '>' + label + '</' + tag + '>');
    assert.equal(render('||' + second + '||'), render('||Б||').replace('>Б<', '>' + label + '<'));
  }
});

test('Курсив со звёздочками работает вплотную к спойлеру и внутри индекса (#175)', () => {
  for (const format of [s => s, solid, gradient]) {
    const adjacent = render(format('*Мир*||:Kappa:||*Мир*'));
    assert.equal(adjacent, render(format('_Мир_||:Kappa:||_Мир_')));
    assert.equal(adjacent.match(/<em>/g).length, 2);
    assert.equal(render(format('H~(*a*)O')), render(format('H~(_a_)O')));
  }
  assert.equal(render('~~(пример)~~'), '<del>(пример)</del>');
  assert.equal(render('~~H~(2)O~~'), '<del>H<sub>2</sub>O</del>');
});

test('Зачёркнутый нижний индекс не оставляет лишнюю тильду в предпросмотре (#175)', () => {
  for (const format of [s => s, solid, gradient]) {
    assert.equal(render(format('~~~(2)~~')), '<del><sub>2</sub></del>');
    assert.equal(render(format('~~^(2)~~')), '<del><sup>2</sup></del>');
    assert.equal(render(format('~~(2)~~')), '<del>' + render(format('(2)')) + '</del>');
    assert.equal(render(format('~~H~~~(2)')), '<del>' + render(format('H')) + '</del><sub>2</sub>');
  }
});

test('Два зачёркнутых индекса оставляют между собой обычный текст, а код защищён (#175)', () => {
  const raw = '~~~(2)~~ или ~~~(3)~~';
  const start = raw.indexOf('или');
  assert.equal(core.buildComposerGradientBbcode(raw, stops, undefined, start, start + 3), gradient('или'));
  for (const format of [s => s, solid, gradient]) {
    assert.equal(format(raw), '~~~(2)~~ ' + format('или') + ' ~~~(3)~~');
    assert.equal(render(format(raw)), '<del><sub>2</sub></del> ' + render(format('или')) + ' <del><sub>3</sub></del>');
    assert.equal(render(format('~~~(2)~~~')), '<pre class="fp-prev-code"><code>(2)</code></pre>');
    assert.equal(render(format('~~~(2)~~\n~~~js\n(2)~~\n~~~')),
      '<del><sub>2</sub></del><br><pre class="fp-prev-code"><code>(2)~~</code></pre>');
    assert.equal(render(format('`~~~(2)~~`')), '<code class="fp-prev-inline-code">~~~(2)~~</code>');
  }
});

test('Зачёркивание перед нижним индексом в двух формулах не открывает блок кода (#175)', () => {
  const raw = '~~H~~~(2)O и ~~CO~~~(2)';
  const strip = html => html.replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1');
  for (const format of [s => s, solid, gradient]) {
    assert.equal(strip(render(format(raw))), '<del>H</del><sub>2</sub>O и <del>CO</del><sub>2</sub>');
    assert.equal(strip(render(format('~~~(2)O~~ и ~~~(3)O~~'))), '<del><sub>2</sub>O</del> и <del><sub>3</sub>O</del>');
    assert.equal(strip(render(format('~~~(2)~~~~~(3)~~'))), '<del><sub>2</sub></del><del><sub>3</sub></del>');
    assert.equal(strip(render(format('~~H~(2)O~~~(3) и ~~CO~~~(2)'))),
      '<del>H<sub>2</sub>O</del><sub>3</sub> и <del>CO</del><sub>2</sub>');
    const link = '[2](https://ex.bo/~abc)';
    const index = '~~~(' + link + ')~~';
    const html = '<del><sub>' + render(link) + '</sub></del>';
    assert.equal(render(format(index + ' или ' + index)), html + ' ' + render(format('или')) + ' ' + html);
  }
  const start = raw.indexOf('O и');
  assert.equal(core.buildComposerGradientBbcode(raw, stops, undefined, start, start + 3), gradient('O и'));
});

test('Одиночная тильда внутри зачёркивания сохраняется в предпросмотре и после снятия оформления (#175)', () => {
  for (const [raw, plain, html] of [
    ['~~Цена ~500~~', 'Цена ~500', '<del>Цена ~500</del>'],
    ['~~12~34~~ и ~~5 ~ 6~~', '12~34 и 5 ~ 6', '<del>12~34</del> и <del>5 ~ 6</del>'],
    ['~~H~(2)O ~ 5~~', 'H2O ~ 5', '<del>H<sub>2</sub>O ~ 5</del>'],
    ['~~A~~~~B~~', 'AB', '<del>A</del><del>B</del>'],
    ['Цена ~500', 'Цена ~500', 'Цена ~500'],
  ]) {
    for (const format of [s => s, solid, gradient]) {
      const text = format(raw);
      assert.equal(render(text).replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1'), html);
      assert.equal(core.stripComposerFormatting(text), plain);
    }
  }
});

test('Снятие оформления сохраняет буквальный код и адрес, очищает подпись и окружающий текст (#175)', () => {
  const strip = core.stripComposerFormatting;
  for (const literal of [
    '[code]~~Цена ~500~~[/code]', '[CODE][color=red]**x**[/color] ~~~(1)~~[/CODE]',
    '\x60~~пример~~ ~(1)\x60', '\x60\x60\x60js\n**x**\n~~Цена ~500~~\n\x60\x60\x60', '~~~\n[b]~~Путь~~[/b]\n~~~',
    '[Ссылка](https://ex.bo/~~old~new~~)', '[Фото](<https://ex.bo/(~~id~~> "~~подсказка~~")',
    '![Карта](https://ex.bo/a_(b)/__файл__.png)', '[url]https://ex.bo/~~old~new~~[/url]',
    '[img]https://ex.bo/**x**.png[/img]', '<https://ex.bo/~~a~b~~>', 'https://ex.bo/~~a~b~~',
    '[upl-image-preview url=https://ex.bo/~~x~~]', '\uE0000\uE001'
  ]) {
    assert.equal(strip(literal), literal);
    assert.equal(strip('~~до~~ [b]' + literal + '[/b] **после**'), 'до ' + literal + ' после');
    const start = literal.indexOf('~~'), end = literal.lastIndexOf('~~') + 2;
    if (start >= 0 && end > start + 2) assert.equal(strip(literal, start, end), literal.slice(start, end));
  }
  assert.equal(strip('[~~Карта~~ [**метка**]](https://ex.bo/(~~x~~) "a)")'),
    '[Карта [метка]](https://ex.bo/(~~x~~) "a)")');
  assert.equal(strip('[url=https://ex.bo/~~x~~]~~цена ~500~~[/url]'), '[url=https://ex.bo/~~x~~]цена ~500[/url]');
  assert.equal(strip('~~[x](https://ex.bo/~~y~~)~~'), '[x](https://ex.bo/~~y~~)');
  assert.equal(strip('**https://ex.bo**'), 'https://ex.bo');
  assert.equal(strip('*https://ex.bo*'), 'https://ex.bo');
  assert.equal(strip('~(https://ex.bo/a)'), 'https://ex.bo/a');
  assert.equal(strip('[b](~~текст~~)[/b]'), '(текст)');
  assert.equal(strip('~~\x60~x~\x60 и :cat_JAM:~~'), '\x60~x~\x60 и :cat_JAM:');
});

test('Скобки в параметрах и IPv6 не обрывают адрес при окраске, снятии оформления и в предпросмотре (#192)', () => {
  for (const url of [
    'https://ex.bo/?tag[]=~~abc~~', 'https://ex.bo/?filter[name]=**A**&group[id][]=__B__',
    'http://[::1]:8080/~~foo~~', 'https://[2001:db8::1]/?фильтр[имя]=__ABC__',
    'https://ex.bo/path?list[0]=~~a~~&list[1]=b',
    'https://ex.bo/?post[filter][tags][]=~~id~~',
    'https://[::1]:8080/?m[][tags][0][name]=**A**&group[id][]=__B__'
  ]) {
    const safe = url.replaceAll('&', '&amp;');
    const link = '<a class="fp-prev-link" href="' + safe + '" target="_blank" rel="noopener noreferrer">';
    const image = '<img class="fp-prev-img" src="' + safe + '" alt="';
    for (const [source, html] of [
      [url, safe],
      ['[url]' + url + '[/url]', link + safe + '</a>'],
      ['[url=' + url + ']Подпись[/url]', link + 'Подпись</a>'],
      ['[img]' + url + '[/img]', image + 'Изображение" referrerpolicy="no-referrer">'],
      ['[upl-image-preview url="' + url + '" alt="Фото"]', image + 'Фото" referrerpolicy="no-referrer">'],
      ['[Подпись](' + url + ')', link + 'Подпись</a>'],
      ['![Фото](' + url + ')', image + 'Фото" referrerpolicy="no-referrer">']
    ]) {
      assert.equal(core.stripComposerFormatting(source), source);
      assert.equal(render(source), html, source);
      const start = source.indexOf(url) + 4, end = source.indexOf(url) + url.length;
      assert.equal(core.buildComposerGradientBbcode(source, stops, undefined, start, end), source.slice(start, end));
      for (const format of [solid, gradient]) {
        const colored = format('до ' + source + ' после');
        assert.ok(colored.includes(url), colored);
        assert.equal(core.stripComposerFormatting(colored), 'до ' + source + ' после');
      }
    }
    const adjacent = url + '[b]текст[/b]';
    assert.equal(core.stripComposerFormatting(adjacent), url + 'текст');
    assert.equal(solid(adjacent), url + '[b]' + solid('текст') + '[/b]');
  }
});

test('Глубину ключей в ссылке определяет знак равенства, за адресом остаётся BBCode (#192)', () => {
  for (const key of ['[a][b][c]', '[id]'.repeat(800), '[a:b]'.repeat(80) + '[x][y][]']) {
    const url = 'https://ex.bo/?item' + key + '=~~значение~~';
    const text = url + '[b]текст[/b]';
    assert.equal(render(text), url + '<strong>текст</strong>');
    assert.equal(core.stripComposerFormatting(text), url + 'текст');
    assert.equal(solid(text), url + '[b]' + solid('текст') + '[/b]');
    assert.equal(gradient(url), url);
  }
  const normal = 'https://[::1][b][i][u]текст[/u][/i][/b]';
  assert.equal(core.stripComposerFormatting(normal), 'https://[::1]текст');
  assert.equal(render(normal), 'https://[::1]<strong><em><u>текст</u></em></strong>');
});

test('Оформление фразы с адресом в конце снимается до знаков препинания (#175)', () => {
  for (const [open, close, tag] of [['**', '**', 'strong'], ['__', '__', 'strong'], ['~~', '~~', 'del'],
    ['*', '*', 'em'], ['~(', ')', 'sub'], ['^(', ')', 'sup']]) {
    const url = 'https://ex.bo/?tag[]=~~abc~~';
    const plain = 'текст ' + url;
    for (const suffix of ['.', '?!', '…']) {
      const marked = open + plain + close;
      const text = 'до ' + marked + suffix;
      assert.equal(core.stripComposerFormatting(text), 'до ' + plain + suffix, text);
      assert.equal(core.stripComposerFormatting(text, 3, 3 + marked.length), plain);
      assert.equal(render(text), 'до <' + tag + '>' + plain + '</' + tag + '>' + suffix);
    }
    const adjacent = open + 'текст' + close + ' ' + url;
    assert.equal(core.stripComposerFormatting(adjacent), plain);
  }
});

test('Оформление после закрывающего спойлера не входит в адрес ссылки (#206)', () => {
  const strip = core.stripComposerFormatting;
  for (const url of ['https://ex.bo', 'https://ex.bo/a(b)?tag[]=**A**&group[id][]=~~B~~']) {
    for (const mark of ['**', '__', '~~', '*']) {
      const first = mark + 'ссылка ' + url + mark;
      const second = mark + 'пример' + mark;
      const text = '||' + first + '||' + second;
      assert.equal(render(text), render('||' + first + '||') + render(second));
      for (const format of [s => s, solid, gradient]) {
        assert.equal(strip(format(text)), '||ссылка ' + url + '||пример', text);
        assert.equal(strip(format('||' + url + '||' + second)), '||' + url + '||пример', text);
      }
      assert.equal(strip(text, 2, 2 + first.length), 'ссылка ' + url);
      assert.equal(strip(text, text.length - second.length), 'пример');
      assert.equal(strip(text, text.indexOf(url), text.indexOf(url) + url.length), url);
    }
  }
  const query = 'https://ex.bo/?x=a||**b**||c&tag[]=~~abc~~';
  assert.equal(strip('||**' + query + '**||**пример**'), '||' + query + '||пример');
  assert.equal(strip('||**https://ex.bo**||(см. **пример**)'), '||https://ex.bo||(см. пример)');
  const many = 'файл_1 __https://ex.bo__ ||**https://ex.bo/?tag[]=~~abc~~**||**пример** ';
  assert.equal(strip(many.repeat(1200)), 'файл_1 https://ex.bo ||https://ex.bo/?tag[]=~~abc~~||пример '.repeat(1200));
});

test('Имя файла и знак умножения не перехватывают выделение ссылки (#175)', () => {
  assert.equal(core.stripComposerFormatting('**А**__https://ex.bo__[b]Б[/b]'), 'Аhttps://ex.boБ');
  for (const [prefix, mark] of [['файл_1 ', '__'], ['файл__1 ', '__'], ['_file.js ', '__'], ['2*2 ', '**'], ['@user_name ', '__']]) {
    for (const url of ['https://ex.bo', 'https://ex.bo/?tag[]=__abc__&group[id][]=**A**']) {
      const marked = mark + url + mark;
      const text = prefix + marked + '.';
      for (const format of [s => s, solid, gradient]) {
        const colored = format(text);
        assert.equal(render(colored), render(format(prefix)) + '<strong>' + render(url) + '</strong>.', text);
        assert.equal(core.stripComposerFormatting(colored), prefix + url + '.', text);
      }
      assert.equal(core.stripComposerFormatting(text, prefix.length, prefix.length + marked.length), url);
    }
  }
});

test('Снятие оформления отделяет от ссылки конец спойлера и кавычки до следующего выделения (#196)', () => {
  const strip = core.stripComposerFormatting;
  for (const [open, close] of [['||', '||'], ['"', '"'], ["'", "'"], ['>!', '!<'], ['«', '»']]) {
    for (const mark of ['**', '__', '~~', '*']) {
      for (const url of ['https://ex.bo', 'https://ex.bo/a(b)?tag[]=**A**&group[id][]=~~B~~']) {
        const body = 'ссылка ' + url;
        const first = mark + body + mark;
        const text = open + first + close + ' или ' + mark + 'пример' + mark;
        const expected = open + body + close + ' или пример';
        for (const format of [s => s, solid, gradient]) assert.equal(strip(format(text)), expected, text);
        assert.equal(strip(text, open.length, open.length + first.length), body, text);
        const start = text.indexOf(url);
        assert.equal(strip(text, start, start + url.length), url);
      }
    }
  }
  const query = 'https://ex.bo/?x=a||**b**||c&tag[]=~~abc~~';
  assert.equal(strip(query + ' **пример**'), query + ' пример');
  assert.equal(strip('[code]||[/code] ' + query), '[code]||[/code] ' + query);
  assert.equal(strip('||**ссылка ' + query + '**||'), '||ссылка ' + query + '||');
  assert.equal(strip('||**ссылка https://ex.bo**||' + query), '||ссылка https://ex.bo||' + query);
  assert.equal(strip('"**ссылка https://ex.bo**"текст **пример**'), '"ссылка https://ex.bo"текст пример');
  assert.equal(strip('|| **ссылка https://ex.bo**||текст **пример**'), '|| ссылка https://ex.bo||текст пример');
  assert.equal(strip('||«**адрес https://ex.bo**»|| или **пример**'), '||«адрес https://ex.bo»|| или пример');
});

test('Снятие оформления отделяет от адреса соседний спойлер и игнорирует маркеры внутри кода', () => {
  const strip = core.stripComposerFormatting;
  for (const mark of ['**', '__', '~~', '*']) {
    const body = 'ссылка https://ex.bo';
    const marked = mark + body + mark;
    const spoiler = '||' + mark + 'текст' + mark + '||';
    for (const format of [s => s, solid, gradient]) {
      assert.equal(strip(format(marked + spoiler)), body + '||текст||');
    }
    assert.equal(strip(marked + spoiler, 0, marked.length), body);
    for (const code of ['[code]' + mark + '[/code]', '`' + mark + '`']) {
      const prefix = code + ' ';
      const link = mark + 'https://ex.bo' + mark;
      assert.equal(strip(prefix + link, prefix.length), 'https://ex.bo');
      assert.equal(strip(prefix + link), prefix + 'https://ex.bo');
    }
  }
  for (const url of ['https://ex.bo/?x=a||**b**||c&tag[]=~~x~~', 'https://ex.bo/#a||**b**||c']) {
    assert.equal(strip('**' + url + '**'), url);
    assert.equal(solid(url), url);
    assert.equal(gradient(url), url);
  }
});

test('Код вплотную к адресу защищён целиком, в спойлере и при частичном выделении', () => {
  for (const code of ['`x **test**`', '```js\nx **test**\n```', '~~~\nx **test**\n~~~']) {
    for (const literal of [code, '||' + code + '||']) {
      const text = 'https://ex.bo' + literal;
      const start = text.indexOf('**test**'), end = start + 8;
      assert.equal(core.stripComposerFormatting(text), text);
      assert.equal(core.stripComposerFormatting(text, start, end), '**test**');
      assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, start, end), '**test**');
      assert.equal(render(text), 'https://ex.bo' + render(literal));
      for (const format of [solid, gradient]) {
        assert.equal(format(text), text);
        assert.equal(format(text + ' Я'), text + ' ' + format('Я'));
      }
    }
  }
});

test('Курсив и жирный текст перед обычным URL сохраняются при окраске и в предпросмотре', () => {
  for (const mark of ['_', '*', '__', '**', '___', '***']) {
    for (const url of ['https://ex.bo', 'HTTP://[::1]/?tag[]=~~abc~~']) {
      const source = mark + 'текст' + mark + url;
      const html = mark.length === 1 ? '<em>текст</em>' :
        mark.length === 2 ? '<strong>текст</strong>' : '<em><strong>текст</strong></em>';
      assert.equal(render(source), html + url);
      for (const format of [solid, gradient]) {
        const colored = format(source);
        assert.equal(colored, mark + format('текст') + mark + url);
        assert.equal(render(colored), html.replace('текст', render(format('текст'))) + url);
      }
    }
  }
});

test('Одна пара маркеров охватывает несколько ссылок и не затрагивает параметры (#175, #192)', () => {
  for (const [open, close, tag] of [['**', '**', 'strong'], ['__', '__', 'strong'], ['~~', '~~', 'del'],
    ['*', '*', 'em'], ['~(', ')', 'sub'], ['^(', ')', 'sup']]) {
    for (const url of ['https://ex.bo/?tag[]=__abc__', 'https://ex.bo/?tag[]=~~abc~~', 'https://ex.bo/a*(b)']) {
      const body = 'https://ex.bo/a и ' + url;
      const text = open + body + close + '.';
      for (const format of [s => s, solid, gradient]) {
        const output = format(text);
        assert.equal(core.stripComposerFormatting(output), body + '.');
        assert.equal(render(output).replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1'),
          '<' + tag + '>' + body + '</' + tag + '>.');
      }
    }
  }
  const many = 'https://ex.bo/?tag[]=~~abc~~ '.repeat(1200);
  assert.equal(core.stripComposerFormatting(many), many);
  assert.equal(gradient(many), many);
  const rows = '__первая строка\nhttps://ex.bo/?q=__вторая__';
  assert.equal(core.stripComposerFormatting(rows), rows);
});

test('Скобка в пути ссылки внутри спойлера не закрывает внешний индекс (#192)', () => {
  for (const [open, close] of [['[spoiler]', '[/spoiler]'], ['>!', '!<'], ['||', '||'], ['[b]', '[/b]']]) {
    for (const address of ['https://ex.bo/a(b)', 'https://ex.bo/a(b(c))', 'https://ex.bo/~(5)']) {
      for (const index of ['~', '^']) {
        const inner = open + address + close;
        const text = index + '(' + inner + ')';
        assert.equal(core.stripComposerFormatting(text), open === '[b]' ? address : inner, text);
        assert.equal(core.stripComposerFormatting(text, 2, 2 + inner.length), open === '[b]' ? address : inner);
        assert.ok(render(text).includes(address), text);
      }
    }
  }
});

test('Вложенные внешние пары охватывают адрес целиком и не забирают знаки из параметров (#175)', () => {
  for (const wrapper of ['~(^(X))', '^(~(X))', '****X****', '***X***', '**(X)**']) {
    const url = 'https://ex.bo/a(b)';
    assert.equal(render(wrapper.replace('X', url)), render(wrapper).replace('X', url));
    assert.equal(core.stripComposerFormatting(wrapper.replace('X', url)), core.stripComposerFormatting(wrapper).replace('X', url));
  }
  for (const [open, close, left, right] of [
    ['**~~', '~~**', '<strong><del>', '</del></strong>'],
    ['~~**', '**~~', '<del><strong>', '</strong></del>'],
    ['__*', '*__', '<strong><em>', '</em></strong>'],
    ['***', '***', '<em><strong>', '</strong></em>'],
    ['~(~~', '~~)', '<sub><del>', '</del></sub>'],
    ['**^(', ')**', '<strong><sup>', '</sup></strong>']
  ]) {
    for (const url of ['https://ex.bo', 'https://ex.bo/a(b)', 'https://ex.bo/?tag[]=~~x~~']) {
      const source = open + url + close + '.';
      assert.equal(render(source), left + url + right + '.', source);
      assert.equal(core.stripComposerFormatting(source), url + '.', source);
      assert.equal(render(solid(source)), render(source));
    }
  }
});

test('Тире и эмодзи после ссылки не соединяют её оформление со следующим выделением', () => {
  const strip = core.stripComposerFormatting;
  for (const suffix of ['—', '–', '🏆', '👍🏽', '🇷🇺', '👩‍💻❤️!', '1️⃣', '*️⃣']) {
    for (const format of [s => s, solid, gradient]) {
      const colored = format('*слово*' + suffix);
      assert.equal(render(colored).replace(/<span style="color:#[a-f0-9]{6}">|<\/span>/gi, ''), '<em>слово</em>' + suffix);
      assert.equal(strip(colored), 'слово' + suffix);
    }
    for (const url of ['https://ex.bo', 'https://ex.bo/**путь**/a(b)?tag[]=**А**']) {
      for (const [open, close] of [['**', '**'], ['__', '__'], ['~~', '~~'], ['*', '*'], ['**~~', '~~**'], ['^(', ')']]) {
        const marked = open + url + close;
        const text = marked + suffix + ' **пример**';
        const expected = render(open + 'X' + close).replace('X', url) + suffix + ' <strong>пример</strong>';
        assert.equal(strip(text), url + suffix + ' пример', text);
        assert.equal(render(text), expected, text);
        assert.equal(strip(text, 0, marked.length), url, text);
        assert.equal(strip(text, open.length, open.length + url.length), url, text);
        for (const format of [solid, gradient]) {
          assert.equal(strip(format(text)), url + suffix + ' пример', text);
          assert.equal(render(format(text)).replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1'), expected, text);
        }
      }
    }
    for (const mark of ['*', '**']) {
      const literal = 'https://ex.bo/' + mark + 'путь' + mark + '?q=' + mark + 'А' + mark + suffix;
      for (const [outer, tag] of [['*', 'em'], ['**', 'strong']]) {
        const text = outer + 'до ' + literal + ' после' + outer;
        assert.equal(strip(text), 'до ' + literal + ' после', text);
        assert.equal(render(text), '<' + tag + '>до ' + literal + ' после</' + tag + '>', text);
      }
    }
  }
});

test('Соседнее выделение без пробела за тире или эмодзи не входит в адрес', () => {
  for (const suffix of ['—', '🏆', '👍🏽', '🇷🇺', '👩‍💻❤️!', '1️⃣', '*️⃣']) {
    for (const url of ['https://ex.bo', 'https://ex.bo/**путь**/a(b)?tag[]=**А**']) {
      for (const [open, close] of [['**', '**'], ['__', '__'], ['~~', '~~'], ['*', '*'], ['**~~', '~~**'], ['^(', ')']]) {
        const marked = open + url + close;
        const text = marked + suffix + '**пример**';
        const expected = render(open + 'X' + close).replace('X', url) + suffix + '<strong>пример</strong>';
        assert.equal(core.stripComposerFormatting(text), url + suffix + 'пример', text);
        assert.equal(core.stripComposerFormatting(text, 0, marked.length), url, text);
        assert.equal(render(text), expected, text);
        for (const format of [solid, gradient]) {
          assert.equal(core.stripComposerFormatting(format(text)), url + suffix + 'пример', text);
          assert.equal(render(format(text)).replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1'), expected, text);
        }
      }
    }
  }
});

test('За выделенной ссылкой действительно окрашивается следующий текст, в том числе при выделении части слова', () => {
  for (const url of ['https://ex.bo', 'https://ex.bo/a(b)?tag[]=**А**', 'https://ex.bo/#якорь']) {
    for (const [open, close] of [['**', '**'], ['__', '__'], ['~~', '~~'], ['*', '*'], ['^(', ')']]) {
      for (const next of ['—**текст**', '🏆__текст__', '…||текст||']) {
        const marked = open + url + close;
        const text = marked + next;
        const start = text.indexOf('текст') + 1;
        for (const format of [solid, gradient]) {
          const colored = format(text);
          assert.ok(colored.startsWith(marked), colored);
          assert.match(colored.slice(marked.length), next.includes('||')
            ? /\[color=#[a-f0-9]{6}\]\|\|текст\|\|\[\/color\]/i : /\[color=#[a-f0-9]{6}\]т/i, colored);
          assert.equal(core.stripComposerFormatting(colored), url + core.stripComposerFormatting(next), text);
        }
        assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, start, start + 3),
          next.includes('||') ? 'екс' : gradient('екс'), text);
      }
    }
  }
  for (const url of ['https://ex.bo/?a=**б**—||в||', 'https://ex.bo/тест?x=а||**б**||в']) {
    for (const format of [solid, gradient]) assert.equal(format('**' + url + '**'), '**' + url + '**');
  }
});

test('Снятие оформления убирает курсив и жирный курсив, сохраняя подчёркивания внутри текста (#215)', () => {
  const strip = core.stripComposerFormatting;
  for (const mark of ['_', '__', '___']) {
    for (const body of ['пример', 'файл_1', 'файл__часть__2.png', 'Иван_Петров', ':cat_JAM:', '@user_name',
      'до @user_name', 'до https://ex.bo/file__name', 'до https://ex.bo/a(b)?tag[]=__x__']) {
      const source = mark + body + mark;
      const text = 'До «' + source + '» после';
      for (const format of [s => s, solid, gradient]) {
        assert.equal(strip(format(text)), 'До «' + body + '» после', format(text));
      }
      assert.equal(strip(text, 4, 4 + source.length), body, text);
      assert.equal(strip(text, 4 + mark.length, 4 + mark.length + body.length), body, text);
    }
    assert.equal(strip(mark + 'пример' + mark + '1️⃣'), 'пример1️⃣');
    assert.equal(strip(mark + 'первая\nвторая' + mark), mark + 'первая\nвторая' + mark);
  }
  assert.equal(strip('**_пример_** и _**текст**_'), 'пример и текст');
  assert.equal(strip('___до___—_после_'), 'до—после');
});

test('«Снять оформление» не меняет имя файла, часть слова и экранированные маркеры (#215)', () => {
  const strip = core.stripComposerFormatting;
  for (const mark of ['_', '__', '___']) {
    const body = mark + 'часть' + mark;
    for (const [left, right] of [['файл', '2.png'], ['файл', ''], ['', '2.png'], ['@', ''], ['\\', '']]) {
      const text = left + body + right;
      assert.equal(strip(text), text, text);
      assert.equal(strip(text, left.length, left.length + body.length), body, text);
    }
    const code = '`' + body + '`';
    const name = '@"a' + body + 'b"#p10';
    assert.equal(strip(code + ' ' + name), code + ' ' + name);
    for (const user of ['@name', '@_name', '@&группа']) {
      const literal = user + mark + '—слово' + mark;
      assert.equal(strip(literal), literal);
    }
  }
  const long = '_файл_1'.repeat(1700);
  assert.equal(strip(long), long);
});

test('Знаки внутри имени файла и параметра не присоединяют соседнее выделение к ссылке (#215)', () => {
  for (const [mark, part] of [
    ['_', 'имя_файла'], ['_', 'file_123'], ['_', 'file___123'], ['_', '?filter[addr]=foo_bar'],
    ['*', '2*2'], ['*', 'foo*bar'], ['**', 'foo**bar'], ['***', 'foo***bar']
  ]) {
    const url = 'https://ex.bo/' + part;
    for (const gap of ['—', '🏆']) {
      const field = mark + 'до ' + url + mark;
      const source = field + gap + '**ответ**';
      const expected = render(mark + 'до X' + mark).replace('X', url) + gap + '<strong>ответ</strong>';
      assert.equal(render(source), expected, source);
      assert.equal(core.stripComposerFormatting(source, 0, field.length), 'до ' + url, source);
      for (const formatted of [source, solid(source), gradient(source)]) {
        assert.equal(core.stripComposerFormatting(formatted), 'до ' + url + gap + 'ответ', formatted);
        assert.equal(render(formatted).replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1'), expected, formatted);
      }
      const start = source.indexOf('ответ');
      assert.equal(core.buildComposerGradientBbcode(source, stops, undefined, start, start + 5), gradient('ответ'));
    }
  }
});

test('Знаки параметра ссылки сохраняются, когда внешнее выделение заканчивается дальше в строке (#215)', () => {
  for (const mark of ['_', '__', '___', '*', '**', '***']) {
    for (const prefix of ['', 'x']) {
      const url = 'https://ex.bo/?q=' + prefix + mark + 'tag' + mark;
      const line = mark + 'до ' + url + ' после' + mark;
      const adjacent = mark + url + mark + '—**текст**';
      for (const format of [s => s, solid, gradient]) {
        assert.equal(core.stripComposerFormatting(format(line)), 'до ' + url + ' после', line);
        assert.equal(core.stripComposerFormatting(format(adjacent)), url + '—текст', adjacent);
      }
      assert.equal(render(line), render(mark + 'до X после' + mark).replace('X', url), line);
    }
  }
});

test('Двойное подчёркивание внутри имени файла или параметра не закрывает жирный текст вокруг ссылки', () => {
  for (const url of ['https://ex.bo/file__name', 'https://ex.bo/файл__2.png', 'https://ex.bo/?a=1__abc']) {
    for (const suffix of ['', '—**текст**']) {
      const source = '__' + url + '__' + suffix;
      assert.equal(render(source), '<strong>' + url + '</strong>' + (suffix ? render(suffix) : ''), source);
      for (const text of [source, solid(source), gradient(source)]) {
        assert.equal(core.stripComposerFormatting(text), url + core.stripComposerFormatting(suffix), text);
        assert.ok(text.includes(url), text);
      }
    }
    const phrase = '__до ' + url + ' после__';
    assert.equal(render(phrase), '<strong>до ' + url + ' после</strong>');
  }
});

test('Снятие оформления и предпросмотр защищают адрес каждой ссылки в строке без пробелов', () => {
  const first = 'https://ex.bo/?x=11';
  const second = 'https://ex.bo/?a=~~b~~';
  const last = 'https://ex.bo/?redirect=https://ex.bo/__x__';
  const source = '**' + first + '**—**' + second + '**🏆**' + last + '**';
  for (const text of [source, solid(source), gradient(source)]) {
    assert.equal(core.stripComposerFormatting(text), first + '—' + second + '🏆' + last, text);
    for (const url of [first, second, last]) {
      const start = text.indexOf(url);
      assert.equal(core.stripComposerFormatting(text, start, start + url.length), url, text);
      assert.ok(render(text).includes('<strong>' + url + '</strong>'), render(text));
    }
  }
});

test('Парные знаки перед параметром ссылки не заканчивают внешнее выделение', () => {
  for (const [left, path, right] of [
    ['**', '**foo**.**bar**', '**'], ['~~', '~~a~~:~~b~~', '~~'],
    ['**', 'a?tag[]=**А**.**Б**', '**'], ['^(', 'a(b)?_xyz_', ')'], ['~(', 'a(b).**x**', ')']
  ]) {
    const url = 'https://ex.bo/' + path;
    for (const after of ['', '🏆**ещё**', '—**дальше**']) {
      const source = left + url + right + after;
      const preview = render(left + 'X' + right).replace('X', url) + (after ? render(after) : '');
      for (const text of [source, solid(source), gradient(source)]) {
        assert.equal(core.stripComposerFormatting(text), url + core.stripComposerFormatting(after), text);
        assert.equal(render(text).replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1'), preview, text);
      }
    }
  }
});

test('Подпись ссылки не открывает одноимённый тег перед отдельным блоком BBCode', () => {
  for (const tag of ['b', 'i', 'center', 'quote', 'spoiler', 'url']) {
    const url = 'https://ex.bo/**путь**';
    const link = '[' + tag + '](' + url + ' "Подсказка")';
    const block = tag === 'url' ? '[url=https://ex.bo/б]Далее[/url]' : '[' + tag + ']Далее[/' + tag + ']';
    for (const after of [block, '`[/' + tag + ']`', block + ' ' + block]) {
      const text = link + ' ' + after;
      assert.equal(core.stripComposerFormatting(text), link + ' ' + core.stripComposerFormatting(after), text);
      assert.equal(render(text), render(link) + ' ' + render(after), text);
      for (const format of [solid, gradient]) {
        assert.ok(format(text).startsWith(link + ' '), text);
        assert.equal(core.stripComposerFormatting(format(text)), link + ' ' + core.stripComposerFormatting(after), text);
      }
    }
  }
});

test('Текст в скобках после парного BBCode остаётся доступен снятию оформления и градиенту', () => {
  const strip = core.stripComposerFormatting;
  for (const [tag, close] of [['url=https://ex.bo', 'url'], ['spoiler', 'spoiler'], ['quote', 'quote'],
    ['spoiler=Подсказка', 'spoiler'], ['quote="Автор"', 'quote'], ['b', 'b']]) {
    const marked = tag === 'url=https://ex.bo' ? '[b]карта[/b]' : '**карта**';
    const value = '[' + tag + '](' + marked + ')[/' + close + ']';
    const start = value.indexOf('(') + 1;
    const expected = tag === 'b' ? '(карта)' : value.replace(marked, 'карта');
    assert.equal(strip(value), expected, value);
    assert.equal(strip(value, start, start + marked.length), 'карта', value);
    const painted = core.buildComposerGradientBbcode(value, stops, undefined, 0, start + 2);
    assert.ok(painted.startsWith('[' + tag + ']'), painted);
  }
  for (const link of ['[quote](https://ex.bo/**путь**)', '[spoiler](относительный/**путь**)', '![url](https://ex.bo/~~a~~)']) {
    assert.equal(strip(link), link);
  }
});

test('Знаки препинания после ссылки не мешают снять её оформление и сохранить адрес (#175)', () => {
  for (const [open, close] of [['**', '**'], ['__', '__'], ['~~', '~~'], ['*', '*'], ['~(', ')'], ['^(', ')']]) {
    for (const url of ['https://ex.bo/~~abc~~', 'https://ex.bo/a_(b)?q=__abc__', 'https://ex.bo/**a**?v=1.2']) {
      for (const suffix of ['.', '?!', ', далее', ';']) {
        const marked = open + url + close;
        const text = 'до ' + marked + suffix;
        assert.equal(core.stripComposerFormatting(text), 'до ' + url + suffix, text);
        assert.equal(core.stripComposerFormatting(text, 3, 3 + marked.length), url, text);
        assert.equal(core.stripComposerFormatting(text, 3 + open.length, 3 + open.length + url.length), url);
      }
    }
  }
});

test('Выделение от обычного текста до середины адреса или кода не портит их (#175)', () => {
  for (const fragment of ['[ссылка](https://ex.bo/~~x~~/abc)', '[code]~~x~~[/code]', '\x60~~x~~\x60']) {
    const text = 'a **до** ' + fragment + ' ~~после~~ b';
    const start = text.indexOf('~~x~~'), end = start + 5;
    assert.equal(core.stripComposerFormatting(text, 2, end), 'до ' + text.slice(9, end));
    assert.equal(core.stripComposerFormatting(text, start, text.length - 2), text.slice(start, text.indexOf(' ~~после')) + ' после');
  }
});

test('Снятие оформления отличает скобки в зачёркивании от нижнего индекса (#175)', () => {
  for (const [raw, plain] of [
    ['~~(пример)~~', '(пример)'],
    ['~~(2)~~ и ~~~(3)~~', '(2) и 3'],
    ['~~H~~~(2)O и ~~CO~~~(2)', 'H2O и CO2'],
    ['~~~(2)~~~~~(3)~~', '23'],
    ['~~(слово)~~ м^(2)', '(слово) м2'],
  ]) {
    for (const format of [s => s, solid, gradient]) assert.equal(core.stripComposerFormatting(format(raw)), plain);
  }
});

test('Код после формулы и выражение в скобках между тройными тильдами защищены (#175)', () => {
  const formula = '~~H~~~(2)O';
  for (const format of [s => s, solid, gradient]) {
    assert.equal(render(format('~~~(x) + ~~y~~~')), '<pre class="fp-prev-code"><code>(x) + ~~y</code></pre>');
    for (const code of ['~~~(x) + y~~~', '~~~js\n(x) + y\n~~~']) {
      assert.equal(render(format(formula + ' и ' + code)),
        render(format(formula + ' и')) + ' <pre class="fp-prev-code"><code>(x) + y</code></pre>');
      assert.equal(render(format(formula + '\n' + code)),
        render(format(formula)) + '<br><pre class="fp-prev-code"><code>(x) + y</code></pre>');
      assert.equal(render(format('~~текст~~ и ' + code)),
        render(format('~~текст~~ и')) + ' <pre class="fp-prev-code"><code>(x) + y</code></pre>');
    }
  }
});

test('Окрашивание сохраняет три подчёркивания жирного курсива в спойлере (#175)', () => {
  for (const [left, right] of [['||', '||'], ['>!', '!<'], ['[spoiler]', '[/spoiler]'], ['', '']]) {
    const text = left + '___слово___' + right;
    const inline = left === '||' || left === '>!';
    for (const format of [solid, gradient]) {
      const word = inline ? 'слово' : format('слово');
      assert.equal(format(text), left + '___' + word + '___' + right);
      assert.equal(render(format(text)), render(text).replace('слово', render(word)));
    }
    const start = text.indexOf('___') + 1;
    assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, start, start + 8), '__' + (inline ? 'слово' : gradient('слово')) + '_');
  }
});

test('Градиент сохраняет границы курсива внутри жирного и зачёркнутого текста (#175)', () => {
  for (const [outer, tag] of [['**', 'strong'], ['__', 'strong'], ['~~', 'del']]) {
    for (const inner of outer === '**' ? ['_'] : outer === '__' ? ['*'] : ['_', '*']) {
      const source = outer + inner + 'текст' + inner + outer;
      for (const format of [s => s, solid, gradient]) {
        const marked = '<' + tag + '><em>' + render(format('текст')) + '</em></' + tag + '>';
        assert.equal(render(format(source)), marked);
        assert.equal(render(format('||' + source + '||')), render('||X||').replace('>X<', '><' + tag + '><em>текст</em></' + tag + '><'));
      }
    }
  }
});

test('Предпросмотр не переносит индекс и выделение через границу цвета или другого тега (#175)', () => {
  for (const [left, right] of [['~(', ')'], ['^(', ')'], ['_', '_'], ['**', '**'], ['~~', '~~']]) {
    const text = '[color=red]' + left + 'до[/color] [color=blue]после' + right + '[/color]';
    assert.equal(render(text), '<span style="color:red">' + left + 'до</span> <span style="color:blue">после' + right + '</span>');
  }
  assert.equal(render('~~*раз~~ два*'), '~~<em>раз~~ два</em>');
  assert.equal(render('**[color=red]текст[/color]**'), '<strong><span style="color:red">текст</span></strong>');
  assert.equal(render('x^([color=red]2[/color])'), 'x<sup><span style="color:red">2</span></sup>');
});

test('Курсив и индекс не соединяют два блока BBCode, при окраске маркеры остаются вне цвета (#175)', () => {
  for (const [open, close] of [['b', 'b'], ['s', 's'], ['u', 'u'], ['size=20', 'size'], ['sub', 'sub']]) {
    const wrap = text => '[' + open + ']' + text + '[/' + close + ']';
    const block = render(wrap('X'));
    for (const mark of ['*', '_']) {
      for (const format of [s => s, solid, gradient]) {
        assert.equal(render(format(wrap(mark + 'АБ' + mark))),
          block.replace('>X<', '><em>' + render(format('АБ')) + '</em><'));
      }
    }
    for (const [left, right] of [['_', '_'], ['^(', ')'], ['~(', ')'], ['*', '*']]) {
      const a = wrap(left + 'раз'), b = wrap('два' + right);
      assert.equal(render(a + ' ' + b), render(a) + ' ' + render(b));
    }
  }
});

test('Скобки в подписи ссылки не закрывают внешний индекс и не мешают индексу внутри ссылки (#175)', () => {
  for (const label of ['карта (день)', 'здесь)', '*H~(2)O*']) {
    for (const link of ['[' + label + '](<https://ex.bo/map)1>)', '[url=https://ex.bo]' + label + '[/url]']) {
      for (const format of [s => s, solid, gradient]) {
        const expected = render(format('H~(2)O')).replace('<sub>2</sub>', '<sub>' + render(link) + '</sub>');
        assert.equal(render(format('H~(' + link + ')O')), expected);
      }
    }
  }
  assert.match(render('[*H~(2)O*](https://ex.bo)'), /<em>H<sub>2<\/sub>O<\/em>/);
});

test('Окрашивание индекса не разрывает ссылку, вложение, упоминание или код на внутренней скобке (#175)', () => {
  for (const token of ['[url=https://x/ab)c]z[/url]', '[img]https://x/ab)c[/img]',
    '[upl-image-preview url=https://ex.bo/img)1.png alt=test]', '[code]a)b[/code]',
    '`a)b`', '~~~a)b~~~', '@"test)user"#p123', '[карта](<https://ex.bo/img)1>)', 'https://ex.bo/ab)c']) {
    for (const marker of ['~', '^']) {
      const body = marker + '(' + token + ')';
      const text = 'H' + body;
      for (const format of [solid, gradient]) assert.equal(format(text), format('H') + body);
      const start = text.indexOf(')') + 1;
      assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, start, text.length), text.slice(start));
    }
  }
});

test('Окраска различает скобки в адресе и закрывающую скобку индекса (#175)', () => {
  for (const [marker, tag] of [['^', 'sup'], ['~', 'sub']]) {
    for (const body of ['https://ex.bo/a(b) текст', '[b]https://ex.bo/file_(1)[/b]',
      'до https://ex.bo/a(b(c)) и https://ex.bo/a)b после', 'https://ex.bo/?tag[]=(1) текст',
      'до [code]a)b[/code] https://ex.bo/a(b)', 'https://ex.bo/a(b)', 'https://ex.bo/a)b']) {
      const index = marker + '(' + body + ')';
      assert.equal(render(index), '<' + tag + '>' + render(body) + '</' + tag + '>', index);
      const text = index + ' Я';
      for (const format of [solid, gradient]) {
        assert.equal(format(text), index + ' ' + format('Я'), text);
        assert.equal(render(format(text)), render(index) + ' ' + render(format('Я')), text);
      }
      const start = text.indexOf(')') + 1;
      assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, start, index.length), index.slice(start));
    }
  }
});

test('Скобки в имени не пересекают теги индекса и упоминания в предпросмотре (#175)', () => {
  for (const mention of ['@"test)user"#p123', '@"A(B)"#p123', '@"имя ^(2)"#p123']) {
    const expected = '<span class="fp-prev-mention">' + mention.replaceAll('"', '&quot;') + '</span>';
    assert.equal(render(mention), expected);
    for (const format of [s => s, solid, gradient]) {
      assert.equal(render(format('x^(' + mention + ')')), render(format('x')) + '<sup>' + expected + '</sup>');
      assert.equal(render(format('x~(' + mention + ')')), render(format('x')) + '<sub>' + expected + '</sub>');
    }
  }
  assert.equal(render('&#40; &#41;'), '&amp;#40; &amp;#41;');
});

test('Индекс с обычным URL и незавершённый индекс не отключают окраску соседних фраз (#175)', () => {
  for (const format of [solid, gradient]) {
    const text = format('x^(https://ex.bo/a)b) Я ||:Kappa:|| (дальше)');
    assert.ok(text.includes('^(https://ex.bo/a)b) [color='), text);
    for (const tail of [' и (ещё)', '\n(ещё)']) {
      const partial = 'x^(текст **слово**' + tail;
      assert.equal(format(partial), format(partial.replace('^', '+')).replace('+', '^'));
    }
  }
});

test('Скобка внутри ссылки или кода не оставляет текст незавершённого индекса без цвета (#175)', () => {
  for (const token of ['[карта](https://ex.bo)', '[код](<https://ex.bo/a)1>)', '`а)б`', '@"тест)"#p123', 'https://ex.bo/a(b)']) {
    for (const marker of ['^', '~']) {
      const text = 'x' + marker + '(до ' + token + ' после';
      for (const format of [solid, gradient]) {
        assert.equal(format(text), format(text.replace(marker, '+')).replace('+', marker));
      }
      const start = text.indexOf('до');
      assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, start, start + 2), gradient('до'));
      assert.equal(core.buildComposerGradientBbcode(text + ')', stops, undefined, start, start + 2), 'до');
    }
  }
  const text = 'x^(до [карта](https://ex.bo) после';
  const start = text.indexOf('карта');
  assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, start, start + 5), gradient('карта'));
  assert.equal(core.buildComposerGradientBbcode(text + ')', stops, undefined, start, start + 5), 'карта');
});

test('Автоцвет не отделяет курсив от границ спойлеров Markdown и BBCode (#175)', () => {
  for (const spoiler of ['||:Kappa:||', '>!:Kappa:!<', '[spoiler]:Kappa:[/spoiler]', '[spoiler=Мир]:Kappa:[/spoiler]']) {
    for (const mark of ['*', '_']) {
      for (const format of [solid, gradient]) {
        const colored = format(mark + 'Я' + mark + spoiler + mark + 'Ты' + mark);
        assert.ok(colored.includes(mark + spoiler + mark), colored);
        assert.equal(render(colored).match(/<em>/g)?.length, 2);
      }
    }
  }
});

test('Окраска сохраняет курсив вплотную к ссылке, картинке, BBCode и индексу (#175)', () => {
  for (const token of ['[А](<https://ex.bo/map)1>)', '![А](https://ex.bo/a.png)', '[url=https://ex.bo]А[/url]',
    '[img]https://ex.bo/a.png[/img]', '[b]А[/b]', '^(2)', '~(2)']) {
    for (const mark of ['*', '_']) {
      const source = mark + 'до' + mark + token + mark + 'после' + mark;
      assert.equal(render(source), '<em>до</em>' + render(token) + '<em>после</em>');
      for (const format of [solid, gradient]) {
        const colored = format(source);
        assert.equal(render(colored).replace(/<span style="color:#[a-f0-9]{6}">|<\/span>/g, ''), render(source), colored);
      }
    }
  }
  assert.equal(solid('(A+B)*C'), '([color=#000000]A+B)*C[/color]');
  assert.equal(solid('(a)_tag'), '([color=#000000]a)_tag[/color]');
});

test('Окраска сохраняет границы выделения у кода, упоминаний и соседних маркеров (#175)', () => {
  const cases = [
    '[А](https://ex.bo)_текст_`код`', '`код`_текст_[b]А[/b]', '(текст)_курсив_[b]Б[/b]',
    '[А](https://ex.bo)_*текст*_[Б](https://ex.bo)', '**Ж**_*текст*_', '**А****Б**',
    '_текст_@"A__B"#4', 'x__слово__', '__слово__x', 'x__*слово*__', '__*слово*__x',
    '__Ж___текст___Ж__', '__Ж___текст_[b]А[/b]', 'x__слово__x\n__другая строка__'
  ];
  for (const fragment of cases) {
    for (const raw of [fragment, 'До __раз__ ' + fragment + ' __два__ после.']) {
      for (const format of [solid, gradient]) {
        const strip = html => html.replace(/<span style="color:#[a-f0-9]{6}">|<\/span>/g, '');
        assert.equal(strip(render(format(raw))), strip(render(raw)), raw);
      }
    }
  }
});

test('Градиент считает символы вне BMP один раз, включая выделение за ссылкой (#175)', () => {
  const link = '[А](https://ex.bo)';
  const expected = '[color=#000000]🍊[/color]' + link + '[color=#ffffff]Я[/color]';
  assert.equal(gradient('🍊' + link + 'Я'), expected);
  const wrapped = 'до 🍊' + link + 'Я после';
  assert.equal(core.buildComposerGradientBbcode(wrapped, stops, undefined, 3, wrapped.indexOf(' после')), expected);
  assert.equal(gradient('А🍊'), '[color=#000000]А[/color][color=#ffffff]🍊[/color]');
});

test('Градиент сохраняет составные эмодзи и диакритику целиком, в том числе в подписи ссылки (#175)', () => {
  for (const symbol of ['👍🏽', '🇷🇺', '👨‍👩‍👧‍👦', '❤️', '1️⃣', '*️⃣', 'и\u0306']) {
    const text = 'Я ' + symbol;
    const expected = '[color=#000000]Я[/color] [color=#ffffff]' + symbol + '[/color]';
    assert.equal(gradient(text), expected);
    assert.equal(core.buildComposerGradientBbcode(text, stops), expected);
    const raw = '🍊 [' + text + '](https://ex.bo)';
    const start = raw.indexOf('Я');
    assert.equal(core.buildComposerGradientBbcode(raw, stops, undefined, start, start + text.length), expected);
  }
  assert.ok(gradient('Как дела? 👍🏽').endsWith(' [color=#ffffff]👍🏽[/color]'));
  assert.equal(gradient('🇷🇺\r\n👍🏽'), '[color=#000000]🇷🇺[/color]\r\n[color=#ffffff]👍🏽[/color]');
  assert.equal(gradient('***️⃣**'), '**[color=#000000]*️⃣[/color]**');
  assert.equal(render('***️⃣**'), '<strong>*️⃣</strong>');
});

test('Ручной градиент не вставляет цвет внутрь графемы на границе выделения UTF-16 (#175)', () => {
  const left = '👍🏽', right = '👨‍👩‍👧‍👦';
  const text = left + 'АБ' + right;
  for (let start = 1; start < left.length; start++) {
    for (let end = left.length + 3; end < text.length; end++) {
      const selected = core.buildComposerGradientBbcode(text, stops, undefined, start, end);
      assert.equal(text.slice(0, start) + selected + text.slice(end), left + gradient('АБ') + right);
    }
  }
  assert.equal(core.buildComposerGradientBbcode(right, stops, undefined, 1, 5), right.slice(1, 5));
});

test('Автоцвет и градиент сохраняют курсив у знаков препинания и внутри кавычек (#175)', () => {
  for (const raw of ['*Курсив*.', '(*Курсив*)', '__*класс*!__', '„_слово_“', '“*слово*”', '—_слово_…']) {
    const expected = render(raw);
    assert.match(expected, /<em>/);
    for (const format of [solid, gradient]) {
      assert.equal(render(format(raw)).replace(/<span style="color:#[a-f0-9]{6}">|<\/span>/g, ''), expected);
    }
  }
});

test('Окраска не создаёт курсив на стыке со словом или скобкой (#175)', () => {
  for (const raw of ['[а](https://ex.bo)*текст*(текст)', 'x***текст***', '***текст***x', '(пример)*__текст__*']) {
    const expected = render(raw);
    assert.doesNotMatch(expected, /<em>/);
    for (const format of [solid, gradient]) {
      assert.equal(render(format(raw)).replace(/<span style="color:#[a-f0-9]{6}">|<\/span>/gi, ''), expected);
    }
  }
});

test('Жирное выделение после упоминания или адреса сохраняется в кавычках и спойлере (#175)', () => {
  for (const mark of ['__', '___']) {
    for (const token of ['@user_1', 'https://ex.bo/map']) {
      const first = mark + token + mark;
      const second = mark + 'ответ' + mark;
      for (const raw of [first + ' и «' + second + '»', first + ', «' + second + '»', first + ' ||' + second + '||']) {
        const expected = render(raw);
        assert.equal(expected.match(/<strong>/g)?.length, 2);
        for (const format of [solid, gradient]) {
          const html = render(format(raw)).replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1');
          assert.equal(html, expected, raw);
        }
      }
    }
  }
});

test('Простое упоминание группы не забирает выделение у следующего спойлера (#175)', () => {
  for (const name of ['_vip_', '__группа__', '_мой_ник_', 'club-_vip_', 'vip-__mod__']) {
    const raw = '@&' + name;
    for (const format of [s => s, solid, gradient]) {
      assert.equal(render(format(raw)), '<span class="fp-prev-mention">@&amp;' + name + '</span>');
    }
  }
  for (const mark of ['_', '__', '___']) {
    const raw = mark + '@&guild_2' + mark + ' ||' + mark + 'ответ' + mark + '||';
    const expected = render(raw.replace('@&', '@')).replace('@guild_2', '@&amp;guild_2');
    assert.match(expected, /class="fp-prev-mention"/);
    for (const format of [s => s, solid, gradient]) {
      assert.equal(render(format(raw)).replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1'), expected);
    }
  }
});

test('Граница в 32 символа у ника не разрывает закрывающее выделение (#175)', () => {
  for (const [mark, after] of [['__', '-'], ['___', 'после']]) {
    const raw = mark + '@' + 'я'.repeat(29) + mark + after + ' ||' + mark + 'ответ' + mark + '||';
    for (const format of [solid, gradient]) {
      assert.equal(render(format(raw)).replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1'), render(raw));
    }
  }
  for (const prefix of ['@', '@&']) {
    for (const length of [29, 30, 31, 32]) {
      for (const mark of ['__', '___']) {
        for (const suffix of ['', '_', '__']) {
          const name = 'я'.repeat(length - suffix.length) + suffix;
          const raw = mark + prefix + name + mark + ' ||' + mark + 'ответ' + mark + '||';
          const expected = render(raw);
          if (!suffix) assert.equal(expected.match(/<strong>/g)?.length, 2, raw);
          assert.match(expected, /<strong>ответ<\/strong>/);
          for (const format of [solid, gradient]) {
            assert.equal(render(format(raw)).replace(/<span style="color:#[a-f0-9]{6}">([^<]*)<\/span>/gi, '$1'), expected, raw);
          }
        }
      }
    }
  }
});

test('Скобка перед завершающим подчёркиванием сохраняет курсив рядом с эмодзи (#175)', () => {
  for (const suffix of ['🙂', '👍🏽', '/ответ']) {
    const raw = '_текст (пример)_' + suffix;
    for (const format of [solid, gradient]) {
      const html = render(format(raw)).replace(/<span style="color:#[a-f0-9]{6}">|<\/span>/gi, '');
      assert.equal(html, '<em>текст (пример)</em>' + suffix);
    }
  }
});

test('Подчёркивания различают границы слова и эмодзи даже рядом с тегами цвета (#175)', () => {
  for (const raw of ['👍🏽_ответ_—', '»_текст_—', '🇷🇺_слово_!', '…_*текст*_Я', 'Я_*текст*_', '🤖*_слово_*«', '(да)*_текст_*«']) {
    const expected = render(raw);
    for (const format of [solid, gradient]) {
      assert.equal(render(format(raw)).replace(/<span style="color:#[a-f0-9]{6}">|<\/span>/gi, ''), expected, raw);
    }
  }
});

test('Индекс со спойлером сохраняет внешние и внутренние скобки за пределами цвета (#175)', () => {
  for (const marker of ['^', '~']) {
    for (const spoiler of ['>!Я!<', '>![Карта](<https://ex.bo/map)1>)!<', '>!а)б!<', '||а(б||', '[spoiler]а(б)[/spoiler]']) {
      const index = marker + '(до ' + spoiler + ' после)';
      for (const format of [solid, gradient]) {
        assert.equal(format('x' + index), format('x') + index);
        assert.equal(render(format('x' + index)), render(format('x')) + render(index));
        const draft = 'x' + index.slice(0, -1);
        assert.equal(format(draft), format(draft.replace(marker, '+')).replace('+', marker));
      }
      assert.equal(core.buildComposerGradientBbcode('x' + index, stops, undefined, 3, 5), 'до');
    }
  }
});

test('Градиент продолжает цветовой сегмент после ссылки и меняет оттенок на следующем шаге (#175)', () => {
  const link = '[карта](https://ex.bo)';
  const text = Array(12).fill('абвгд' + link + '12345').join('\n');
  const expected = Array.from({ length: 12 }, (_, i) => {
    const channel = Math.round(255 * i / 11).toString(16).padStart(2, '0');
    const tag = '[color=#' + channel.repeat(3) + ']';
    return tag + 'абвгд[/color]' + link + tag + '12345[/color]';
  }).join('\n');
  assert.equal(gradient(text), expected);
  assert.equal(core.buildComposerGradientBbcode(text, stops), expected);
});

test('Непарные подчёркивания перед индексами и спойлерами сохраняют все 12000 символов (#175)', () => {
  const text = '_x^(2)'.repeat(1000) + '||А||'.repeat(1200);
  assert.equal(text.length, 12000);
  assert.equal(render(text), '_x<sup>2</sup>'.repeat(1000) + render('||А||').repeat(1200));
  assert.equal(render('_а^(2)! H~(__2__)O _да_'), '_а<sup>2</sup>! H<sub><strong>2</strong></sub>O <em>да</em>');
});

test('Незакрытые маркеры не поглощают соседние спойлеры и следующую строку (#175)', () => {
  const piece = '_а||Я||';
  const preview = render('_да_ ' + piece.repeat(1700) + '\n__после__');
  assert.ok(preview.startsWith('<em>да</em> _а<details'));
  assert.equal(preview.match(/<details /g).length, 1700);
  assert.ok(preview.endsWith('<strong>после</strong>'));
  assert.doesNotMatch(preview, /&#FP/);
  assert.equal(render('&#FPSPOILER0;'), '&amp;#FPSPOILER0;');
  assert.equal(render('_а!__да__'), '_а!<strong>да</strong>');
  assert.equal(render('_а! _да_'), '_а! <em>да</em>');
});

test('Экранированные угловые скобки в адресе не обрывают ссылку и картинку (#175)', () => {
  for (const prefix of ['', '!']) {
    const link = prefix + '[А](<https://ex.bo/i\\>mg(\\<1.png> "Фото")';
    const text = 'Я ' + link;
    for (const color of [solid, gradient]) assert.equal(color(text), color('Я') + ' ' + link);
    const start = text.indexOf('mg');
    assert.equal(core.buildComposerGradientBbcode(text, stops, undefined, start, text.length), text.slice(start));
    const html = render(link);
    assert.ok(html.includes((prefix ? 'src' : 'href') + '="https://ex.bo/i&gt;mg(&lt;1.png"'), html);
    assert.match(html, /title="Фото"/);
  }
});

test('Разметка спойлера внутри адреса и подсказки не меняет атрибуты предпросмотра (#175)', () => {
  for (const [destination, path] of [['<https://ex.bo/img)1?x=a||b||c&y=2>', 'img)1?x=a||b||c&amp;y=2'],
    ['https://ex.bo/img(1)?x=a||b||c&y=2', 'img(1)?x=a||b||c&amp;y=2'], ['https://ex.bo/map.png', 'map.png']]) {
    const target = '(' + destination + ' "Карта ||день||")';
    const html = render('||[А]' + target + '![Б]' + target + '||');
    assert.equal(html, '<details class="fp-prev-spoiler" open><summary>Спойлер</summary><div>' +
      '<a class="fp-prev-link" href="https://ex.bo/' + path + '" title="Карта ||день||" target="_blank" rel="noopener noreferrer">А</a>' +
      '<img class="fp-prev-img" src="https://ex.bo/' + path + '" alt="Б" title="Карта ||день||" referrerpolicy="no-referrer">' +
      '</div></details>');
  }
  assert.equal(render('&#FPTARGET0;'), '&amp;#FPTARGET0;');
  const title = '[img]https://ex.bo/map.png[/img]';
  assert.ok(render('[А](<https://ex.bo/map(> "' + title + '")').includes('title="' + title + '"'));
  assert.equal(render('[x](<file:///img(1.png>)'), '[x](&lt;file:///img(1.png&gt;)');
  assert.doesNotMatch(render('[x](https://ex.bo/a[b](<file:///img(1.png>))'), /<a\b|FPTARGET/);
  const sample = '[x](<https://ex.bo/a> "T [code]") [code][x](<https://ex.bo/B>)[/code]';
  assert.ok(render(sample).endsWith('<pre class="fp-prev-code"><code>[x](&lt;https://ex.bo/B&gt;)</code></pre>'));
});

test('Вертикальные черты в адресе BBCode не делят спойлер и не обрывают индекс (#175)', () => {
  for (const separator of ['|', '||']) {
    const url = 'https://ex.bo/?x=a' + separator + 'b' + separator + 'c&y=2';
    const safe = url.replace('&', '&amp;');
    const link = '<a class="fp-prev-link" href="' + safe + '" target="_blank" rel="noopener noreferrer">';
    const image = '<img class="fp-prev-img" src="' + safe + '" alt="';
    for (const [source, expected] of [
      ['[url=' + url + ']*карта*[/url]', link + '<em>карта</em></a>'],
      ['[URL]' + url + '[/URL]', link + safe + '</a>'],
      ['[img]' + url + '[/img]', image + 'Изображение" referrerpolicy="no-referrer">'],
      ['[upl-image-preview url="' + url + '" alt="Карта"]', image + 'Карта" referrerpolicy="no-referrer">']
    ]) {
      const spoiler = '||' + source + ' а)б||';
      const html = render('||Я а)б||').replace('Я', expected);
      assert.equal(render(spoiler), html, source);
      assert.equal(render(source), expected, source);
      const index = '^(до ' + spoiler + ' после)';
      assert.equal(render(index), '<sup>до ' + html + ' после</sup>', source);
      for (const format of [solid, gradient]) assert.equal(format('x' + index), format('x') + index);
      assert.equal(core.buildComposerGradientBbcode('x' + index, stops, undefined, 3, 5), 'до');
    }
  }
  const label = '[url=https://ex.bo]||секрет||[/url]';
  assert.equal(render(label), render('[url=https://ex.bo]Я[/url]').replace('Я', render('||секрет||')));
  const image = '[img]https://ex.bo/?x=a||b||c[/img]';
  const table = '| Карта | Вид |\n|---|---|\n| Я | да |';
  assert.equal(render(table.replace('Я', image)), render(table).replace('Я', render(image)));
  assert.equal(render('||`' + image + '`||'), render('||`Я`||').replace('Я', image));
  assert.equal(render('&#124;'), '&amp;#124;');
});

test('Предпросмотр различает картинку в подписи и похожий на ссылку фрагмент адреса (#175)', () => {
  const url = 'https://ex.bo/a[b](https://ex.bo/map.png)?x=a||b||c';
  const image = '![Карта](https://ex.bo/zone.png "Зона ||день||")';
  assert.equal(render('[' + image + '](' + url + ')'),
    '<a class="fp-prev-link" href="' + url + '" target="_blank" rel="noopener noreferrer">' +
    '<img class="fp-prev-img" src="https://ex.bo/zone.png" alt="Карта" title="Зона ||день||" referrerpolicy="no-referrer"></a>');
});
