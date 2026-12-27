// @ts-nocheck
// Типограф, очистка пробелов, смена регистра.
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function applyComposerTypography(rawText, selectionStart, selectionEnd) {
  return withProtectedComposerTokens(rawText, function (safeText) {
    return safeText
      .replace(/(^|[\s(\[>])"([^"\n]+)"/g, '$1«$2»')
      .replace(/(\s)--(\s)/g, '$1—$2')
      .replace(/\.\.\./g, '…')
      .replace(/[ \t]+([,.;:!?])/g, '$1');
  }, selectionStart, selectionEnd);
}

function cleanupComposerWhitespace(rawText) {
  var text = String(rawText || '');
  if (!text) return '';
  return withProtectedComposerTokens(text, function (safeText) {
    return safeText
      .split(/\r\n|\r|\n/)
      .map(function (line) {
        var trimmedEnd = line.replace(/[ \t]+$/g, '');
        if (/^\s*\|/.test(trimmedEnd) || /^\s{2,}/.test(trimmedEnd)) {
          return trimmedEnd;
        }
        return trimmedEnd.replace(/([^\s])[ \t]{2,}/g, '$1 ');
      })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  });
}

function cycleComposerTextCase(rawText, selectionStart, selectionEnd) {
  return withProtectedComposerTokens(rawText, transformComposerCase, selectionStart, selectionEnd);
}

function transformComposerCase(text) {
  var hasLetters = /[a-zA-Zа-яА-ЯёЁ]/.test(text);
  if (!hasLetters) return text;

  var upper = text.toLocaleUpperCase('ru-RU');
  var lower = text.toLocaleLowerCase('ru-RU');
  var titled = lower.replace(/(^|[\s(\[«"'-])([a-zа-яё])/g, function (_m, lead, ch) {
    return lead + ch.toLocaleUpperCase('ru-RU');
  });
  if (text === upper) return titled;
  if (text === titled) {
    return lower;
  }
  return upper;
}
