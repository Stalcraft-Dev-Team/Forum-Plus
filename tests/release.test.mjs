import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prepareRelease } from '../scripts/prepare-release.cjs';

const root = path.resolve(import.meta.dirname, '..');
const files = [
  'package.json', 'package-lock.json', 'src/modules/extension/core/defaults-and-font-stacks.ts',
  'src/pages/help.html', 'src/pages/whats-new.html', 'CHROMEWEBSTORE.md', 'FIREFOX-AMO.md'
];

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'forum-plus-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.copyFileSync(path.join(root, file), path.join(dir, file));
  }
  return dir;
}

test('release preparation preserves history and manual notes on repeat', t => {
  const dir = fixture(t);
  const old = prepareRelease(dir);
  const next = old.replace(/\d+$/, n => String(Number(n) + 1));
  const notes = path.join(dir, 'src/pages/whats-new.html');
  const read = () => fs.readFileSync(notes, 'utf8');
  const history = read().slice(read().indexOf('class="card-title">V' + old + '<'));
  const draft = read().includes('data-upcoming="' + next + '"');
  const lead = read().match(/<p class="lead">.*?<\/p>/)?.[0];
  prepareRelease(dir, next);
  assert.equal(prepareRelease(dir), next);
  if (draft) {
    assert.ok(!read().includes('data-upcoming="' + next + '"'));
    assert.equal(read().match(/<p class="lead">.*?<\/p>/)?.[0], lead);
    assert.equal(read().split('class="card is-release"').length, 2);
  }
  assert.ok(read().endsWith(history));
  assert.equal(read().split('class="card-title">V' + next + '<').length, 2);
  fs.writeFileSync(notes, read().replace(/<p class="lead">.*?<\/p>/, '<p class="lead">Описание новой версии.</p>'));
  const snapshot = files.map(file => fs.readFileSync(path.join(dir, file), 'utf8'));
  prepareRelease(dir, next);
  assert.deepEqual(files.map(file => fs.readFileSync(path.join(dir, file), 'utf8')), snapshot);
  assert.throws(() => prepareRelease(dir, old), /понизить/);
  const following = next.replace(/\d+$/, n => String(Number(n) + 1));
  prepareRelease(dir, following);
  assert.equal(prepareRelease(dir), following);
  assert.ok(read().includes('Список изменений готовится.'));
  assert.ok(read().includes('Описание новой версии.'));
});

test('release promotes a populated draft exactly once even after the previous draft shipped', t => {
  const dir = fixture(t);
  const current = prepareRelease(dir);
  const target = current.replace(/\d+$/, n => String(Number(n) + 1));
  const file = path.join(dir, 'src/pages/whats-new.html');
  const start = '    <section class="card is-release">';
  const draft = '    <section class="card" data-upcoming="' + target + '">';
  const html = fs.readFileSync(file, 'utf8');
  if (!html.includes(draft)) {
    const example = draft + '\n      <span class="card-title">V' + target +
      ' · В разработке</span>\n      <p class="lead">Текст черновика</p>\n    </section>\n';
    const eol = html.includes('\r\n') ? '\r\n' : '\n';
    fs.writeFileSync(file, html.replace(start, example.replaceAll('\n', eol) + start));
  }
  const before = fs.readFileSync(file, 'utf8');
  const content = before.slice(before.indexOf(draft), before.indexOf(start))
    .replace(draft, start).replace(' · В разработке<', '<');
  prepareRelease(dir, target);
  const result = fs.readFileSync(file, 'utf8');
  assert.ok(result.includes(content));
  assert.ok(!result.includes(draft));
  assert.equal(result.split(start).length, 2);
  prepareRelease(dir, target);
  assert.equal(fs.readFileSync(file, 'utf8'), result);
});

test('release preparation rejects invalid versions and inconsistent files before writing', t => {
  const dir = fixture(t);
  for (const bad of ['1.2', '1.2.03', '1.0.6-beta', '0.0.0', '65536.0.0']) {
    assert.throws(() => prepareRelease(dir, bad));
  }
  const doc = path.join(dir, 'FIREFOX-AMO.md');
  fs.writeFileSync(doc, fs.readFileSync(doc, 'utf8').replace(/-source\.zip v[\d.]+/, '-source.zip v0.0.0'));
  assert.throws(() => prepareRelease(dir), /FIREFOX-AMO/);
  assert.throws(() => prepareRelease(dir, '65535.0.0'), /FIREFOX-AMO/);
  for (const file of files.slice(0, -1)) {
    assert.deepEqual(fs.readFileSync(path.join(dir, file)), fs.readFileSync(path.join(root, file)));
  }
});
