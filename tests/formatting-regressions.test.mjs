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
        assert.equal(color(mixed), wrap('[color=#000000]Я[/color] :Kappa:'));
        assert.equal(render(color(mixed)), open + '<em><span style="color:#000000">Я</span> :Kappa:</em>' + close);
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
        assert.equal(format(mixed), open + left + format('Я') + right + close);
        assert.ok(render(format(mixed)).includes('<em><strong>' + render(format('Я')) + '</strong></em>'));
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

test('Предпросмотр различает картинку в подписи и похожий на ссылку фрагмент адреса (#175)', () => {
  const url = 'https://ex.bo/a[b](https://ex.bo/map.png)?x=a||b||c';
  const image = '![Карта](https://ex.bo/zone.png "Зона ||день||")';
  assert.equal(render('[' + image + '](' + url + ')'),
    '<a class="fp-prev-link" href="' + url + '" target="_blank" rel="noopener noreferrer">' +
    '<img class="fp-prev-img" src="https://ex.bo/zone.png" alt="Карта" title="Зона ||день||" referrerpolicy="no-referrer"></a>');
});
