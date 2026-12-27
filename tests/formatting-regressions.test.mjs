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
  for (const color of [solid, gradient]) {
    const spoiler = '||_:Kappa:_||';
    assert.equal(color(spoiler), spoiler);
    assert.equal(render(color(spoiler)), open + '<em>:Kappa:</em>' + close);
    const mixed = '||_Я :Kappa:_||';
    assert.equal(color(mixed), '||_[color=#000000]Я[/color] :Kappa:_||');
    assert.equal(render(color(mixed)), open + '<em><span style="color:#000000">Я</span> :Kappa:</em>' + close);
  }
});
