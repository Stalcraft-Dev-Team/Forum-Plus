// @ts-nocheck
// Шаблоны сообщений редактора: нормализация, добавление, изменение и удаление (`normalizeComposerTemplates`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var COMPOSER_TEMPLATES_LIMIT = 30;
var COMPOSER_TEMPLATE_NAME_MAX = 60;
var COMPOSER_TEMPLATE_BODY_MAX = 4000;

function nextComposerTemplateId(list) {
  var taken = Object.create(null);
  for (var i = 0; i < list.length; i++) {
    if (list[i] && list[i].id) taken[list[i].id] = true;
  }
  var n = list.length + 1;
  while (taken['t' + n]) n++;
  return 't' + n;
}

function normalizeComposerTemplates(raw) {
  if (!Array.isArray(raw)) return [];
  var out = [];
  var seenIds = Object.create(null);
  for (var i = 0; i < raw.length && out.length < COMPOSER_TEMPLATES_LIMIT; i++) {
    var item = raw[i];
    if (!item || typeof item !== 'object') continue;
    var body = typeof item.body === 'string' ? item.body.replace(/\r\n?/g, '\n') : '';
    if (!body.trim()) continue;
    body = body.slice(0, COMPOSER_TEMPLATE_BODY_MAX);
    var name = typeof item.name === 'string' ? item.name.replace(/\s+/g, ' ').trim() : '';
    if (!name) name = 'Шаблон ' + (out.length + 1);
    name = name.slice(0, COMPOSER_TEMPLATE_NAME_MAX);
    var id = typeof item.id === 'string' ? item.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) : '';
    if (!id || seenIds[id]) {
      var n = out.length + 1;
      while (seenIds['t' + n]) n++;
      id = 't' + n;
    }
    seenIds[id] = true;
    out.push({ id: id, name: name, body: body });
  }
  return out;
}

function findComposerTemplate(list, id) {
  if (!Array.isArray(list) || !id) return null;
  for (var i = 0; i < list.length; i++) {
    if (list[i] && list[i].id === id) return list[i];
  }
  return null;
}

// Возвращает новый список: существующий шаблон обновляется по id, новый добавляется в конец.
// Когда все слоты заняты, список возвращается без изменений — вызывающий код сверяет длину.
function upsertComposerTemplate(rawList, input) {
  var list = normalizeComposerTemplates(rawList).slice();
  var source = input && typeof input === 'object' ? input : {};
  var body = typeof source.body === 'string' ? source.body.replace(/\r\n?/g, '\n') : '';
  if (!body.trim()) return list;
  var name = typeof source.name === 'string' ? source.name.replace(/\s+/g, ' ').trim() : '';
  var id = typeof source.id === 'string' ? source.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) : '';
  var index = -1;
  for (var i = 0; i < list.length; i++) {
    if (id && list[i].id === id) {
      index = i;
      break;
    }
  }
  if (index >= 0) {
    list[index] = { id: list[index].id, name: name || list[index].name, body: body };
    return normalizeComposerTemplates(list);
  }
  if (list.length >= COMPOSER_TEMPLATES_LIMIT) return list;
  list.push({ id: id || nextComposerTemplateId(list), name: name, body: body });
  return normalizeComposerTemplates(list);
}

function removeComposerTemplate(rawList, id) {
  var list = normalizeComposerTemplates(rawList);
  if (!id) return list;
  return list.filter(function (item) { return item.id !== id; });
}

function filterComposerTemplates(rawList, query) {
  var list = normalizeComposerTemplates(rawList);
  var needle = typeof query === 'string' ? query.trim().toLowerCase() : '';
  if (!needle) return list;
  return list.filter(function (item) {
    return item.name.toLowerCase().indexOf(needle) !== -1 || item.body.toLowerCase().indexOf(needle) !== -1;
  });
}
