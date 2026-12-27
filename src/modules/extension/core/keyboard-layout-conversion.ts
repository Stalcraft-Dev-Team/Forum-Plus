// @ts-nocheck
// Смена раскладки En ⇄ Ru (`convertKeyboardLayout`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var EN_TO_RU_LAYOUT_MAP = {
  '`': 'ё', '~': 'Ё',
  'q': 'й', 'w': 'ц', 'e': 'у', 'r': 'к', 't': 'е', 'y': 'н', 'u': 'г', 'i': 'ш', 'o': 'щ', 'p': 'з', '[': 'х', ']': 'ъ',
  'Q': 'Й', 'W': 'Ц', 'E': 'У', 'R': 'К', 'T': 'Е', 'Y': 'Н', 'U': 'Г', 'I': 'Ш', 'O': 'Щ', 'P': 'З', '{': 'Х', '}': 'Ъ',
  'a': 'ф', 's': 'ы', 'd': 'в', 'f': 'а', 'g': 'п', 'h': 'р', 'j': 'о', 'k': 'л', 'l': 'д', ';': 'ж', "'": 'э',
  'A': 'Ф', 'S': 'Ы', 'D': 'В', 'F': 'А', 'G': 'П', 'H': 'Р', 'J': 'О', 'K': 'Л', 'L': 'Д', ':': 'Ж', '"': 'Э',
  'z': 'я', 'x': 'ч', 'c': 'с', 'v': 'м', 'b': 'и', 'n': 'т', 'm': 'ь', ',': 'б', '.': 'ю', '/': '.',
  'Z': 'Я', 'X': 'Ч', 'C': 'С', 'V': 'М', 'B': 'И', 'N': 'Т', 'M': 'Ь', '<': 'Б', '>': 'Ю', '?': ','
};

var RU_TO_EN_LAYOUT_MAP = {
  'ё': '`', 'Ё': '~',
  'й': 'q', 'ц': 'w', 'у': 'e', 'к': 'r', 'е': 't', 'н': 'y', 'г': 'u', 'ш': 'i', 'щ': 'o', 'з': 'p', 'х': '[', 'ъ': ']',
  'Й': 'Q', 'Ц': 'W', 'У': 'E', 'К': 'R', 'Е': 'T', 'Н': 'Y', 'Г': 'U', 'Ш': 'I', 'Щ': 'O', 'З': 'P', 'Х': '{', 'Ъ': '}',
  'ф': 'a', 'ы': 's', 'в': 'd', 'а': 'f', 'п': 'g', 'р': 'h', 'о': 'j', 'л': 'k', 'д': 'l', 'ж': ';', 'э': "'",
  'Ф': 'A', 'Ы': 'S', 'В': 'D', 'А': 'F', 'П': 'G', 'Р': 'H', 'О': 'J', 'Л': 'K', 'Д': 'L', 'Ж': ':', 'Э': '"',
  'я': 'z', 'ч': 'x', 'с': 'c', 'м': 'v', 'и': 'b', 'т': 'n', 'ь': 'm', 'б': ',', 'ю': '.',
  'Я': 'Z', 'Ч': 'X', 'С': 'C', 'М': 'V', 'И': 'B', 'Т': 'N', 'Ь': 'M', 'Б': '<', 'Ю': '>'
};

function convertKeyboardLayout(rawText, direction, selectionStart, selectionEnd) {
  var text = String(rawText == null ? '' : rawText);
  if (!text) return '';
  var start = selectionStart == null ? 0 : selectionStart;
  var end = selectionEnd == null ? text.length : selectionEnd;
  // Ищем коды в полном тексте, даже если выделение заходит только на часть ID.
  var parts = [];
  var cursor = start;
  for (var match of text.matchAll(composerEmotePattern)) {
    if (match.index >= end) break;
    var codeEnd = Math.min(end, match.index + match[0].length);
    if (codeEnd <= cursor) continue;
    var codeStart = Math.max(cursor, match.index);
    parts.push(text.slice(cursor, codeStart), text.slice(codeStart, codeEnd));
    cursor = codeEnd;
  }
  parts.push(text.slice(cursor, end));
  var dir = direction === 'en-to-ru' || direction === 'ru-to-en' ? direction : 'auto';
  if (dir === 'auto') {
    var plain = parts.filter(function (_, index) { return index % 2 === 0; }).join('');
    var latCount = (plain.match(/[A-Za-z]/g) || []).length;
    var cyrCount = (plain.match(/[А-Яа-яЁё]/g) || []).length;
    dir = latCount >= cyrCount ? 'en-to-ru' : 'ru-to-en';
  }
  var map = dir === 'en-to-ru' ? EN_TO_RU_LAYOUT_MAP : RU_TO_EN_LAYOUT_MAP;
  for (var i = 0; i < parts.length; i += 2) {
    parts[i] = parts[i].replace(/./g, function (ch) { return map[ch] || ch; });
  }
  return parts.join('');
}
