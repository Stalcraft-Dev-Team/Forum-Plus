const fs = require('node:fs');
const path = require('node:path');

function parseVersion(value) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){2}$/.test(value)) {
    throw new Error('Укажите версию X.Y.Z без ведущих нулей.');
  }
  const parts = value.split('.').map(Number);
  if (!parts.some(Boolean) || parts.some(n => n > 65535)) {
    throw new Error('Компоненты версии должны быть от 0 до 65535, версия 0.0.0 недопустима.');
  }
  return parts;
}

// Сначала проверяем все файлы. Без следующей версии работаем только на чтение.
function prepareRelease(root, next) {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const current = JSON.parse(read('package.json')).version;
  const before = parseVersion(current);
  const target = next ?? current;
  const after = parseVersion(target);
  const changed = after.findIndex((n, i) => n !== before[i]);
  if (changed >= 0 && after[changed] < before[changed]) throw new Error('Нельзя понизить версию.');
  const updates = new Map();

  function edit(file, transform) {
    const source = read(file);
    const result = transform(source.replace(/\r\n/g, '\n'));
    if (changed >= 0) updates.set(file, source.includes('\r\n') ? result.replace(/\n/g, '\r\n') : result);
  }

  function field(text, pattern, label) {
    const match = pattern.exec(text);
    if (!match || match[1] !== current) throw new Error(label + ': ожидалась версия ' + current);
    return text.replace(pattern, value => value.replace(current, target));
  }

  for (const file of ['package.json', 'package-lock.json']) {
    edit(file, text => {
      const json = JSON.parse(text);
      if (json.version !== current) throw new Error(file + ': версия не совпадает с package.json');
      json.version = target;
      if (file === 'package-lock.json') {
        if (json.packages[''].version !== current) throw new Error(file + ': неверная версия корневого пакета');
        json.packages[''].version = target;
      }
      return JSON.stringify(json, null, 2) + '\n';
    });
  }
  edit('src/modules/extension/core/defaults-and-font-stacks.ts', text =>
    field(text, /var EXTENSION_VERSION = '([^']+)'/, 'EXTENSION_VERSION'));
  edit('src/pages/help.html', text => {
    text = field(text, /<title>Forum\+ v([\d.]+) /, 'help.html title');
    text = field(text, /class="ver-pill">v([\d.]+)</, 'help.html ver-pill');
    return field(text, /Forum\+ v([\d.]+) · Справочник/, 'help.html footer');
  });
  edit('src/pages/whats-new.html', text => {
    text = field(text, /<title>Forum\+ v([\d.]+) /, 'whats-new.html title');
    text = field(text, /<h1>Forum\+ · V([\d.]+)</, 'whats-new.html h1');
    field(text, /class="card-title">V([\d.]+)</, 'Первая карточка патчноута');
    if (changed < 0) return text;
    const start = '    <section class="card is-release">';
    if (!text.includes(start) || text.includes('class="card-title">V' + target + '<')) {
      throw new Error('Проверьте карточки в whats-new.html.');
    }
    // При выпуске сохраняем подготовленную карточку целиком, включая ручные правки.
    const draft = '    <section class="card" data-upcoming="' + target + '">';
    if (text.includes(draft)) {
      const title = 'class="card-title">V' + target + ' · В разработке<';
      if (!text.includes(title) || text.indexOf(draft) > text.indexOf(start)) {
        throw new Error('Проверьте черновик патчноута V' + target + '.');
      }
      return text.replace(start, '    <section class="card">')
        .replace(draft, start).replace(title, 'class="card-title">V' + target + '<');
    }
    const card = [
      start,
      '      <div class="card-head">',
      '        <span class="card-title">V' + target + '</span>',
      '      </div>',
      '      <p class="lead">Список изменений готовится.</p>',
      '    </section>',
      '',
      '    <section class="card">'
    ].join('\n');
    return text.replace(start, card);
  });
  for (const [file, browser] of [['CHROMEWEBSTORE.md', 'chrome'], ['FIREFOX-AMO.md', 'firefox']]) {
    edit(file, text => {
      text = field(text, /Рабочая версия ([\d.]+)\./, file);
      const archive = new RegExp('forum-plus-v([\\d.]+)-' + browser + '\\.zip', 'g');
      const matches = [...text.matchAll(archive)];
      if (!matches.length || matches.some(m => m[1] !== current)) throw new Error(file + ': проверьте имена ZIP');
      text = text.replace(archive, 'forum-plus-v' + target + '-' + browser + '.zip');
      if (browser === 'firefox') {
        text = field(text, /forum-plus-v([\d.]+)-source\.zip/, file);
        return field(text, /-source\.zip v([\d.]+)/, file);
      }
      field(text, /^\| ([\d.]+) \|/m, 'Таблица версий Chrome');
      if (changed < 0) return text;
      return text.replace(/^\| [\d.]+ \|/m, '| ' + target + ' | — | Список изменений готовится. | В разработке |\n$&');
    });
  }
  for (const [file, text] of updates) fs.writeFileSync(path.join(root, file), text);
  return target;
}

module.exports = { prepareRelease };
if (require.main === module) {
  try {
    if (process.argv.length !== 3) throw new Error('Использование: npm run release:prepare -- X.Y.Z');
    const root = path.resolve(__dirname, '..');
    if (process.argv[2] !== '--check') prepareRelease(root, process.argv[2]);
    console.log('Версии согласованы: ' + prepareRelease(root));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
