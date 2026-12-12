// @ts-nocheck
// Локальные файлы шрифтов в хранилище расширения и загрузка через FontFace.
// Часть общей области видимости content-скрипта. Порядок файлов задаёт bundles.json.

var localFontMaxBytes = 2 * 1024 * 1024;
var localFonts = new Map();
var localFontListChangedHook = null;
var localFontChangesDuringInit = new Set();

function updateLocalFont(id, value, loadedFace) {
  var previous = localFonts.get(id);
  if (value && previous && previous.bytes === value.bytes && previous.name === value.name && !loadedFace) return false;
  if (previous && previous.face) document.fonts.delete(previous.face);
  localFonts.delete(id);
  if (value && typeof value.name === 'string' && typeof value.bytes === 'string' &&
      value.bytes.length <= Math.ceil(localFontMaxBytes / 3) * 4) {
    localFonts.set(id, { name: value.name, bytes: value.bytes, face: loadedFace || null, pending: null });
    if (loadedFace) document.fonts.add(loadedFace);
  }
  return Boolean(previous || localFonts.has(id));
}

function ensureLocalFontLoaded(id) {
  var entry = localFonts.get(id);
  if (!entry || entry.face || entry.pending || entry.failed) return;
  entry.pending = Promise.resolve().then(function () {
    var bytes = Uint8Array.from(atob(entry.bytes), function (character) { return character.charCodeAt(0); });
    return new FontFace(id, bytes).load();
  }).then(function (face) {
    if (localFonts.get(id) !== entry) return;
    entry.face = face;
    document.fonts.add(face);
  }).catch(function () {
    if (localFonts.get(id) === entry) {
      entry.failed = true;
      if (localFontListChangedHook) localFontListChangedHook();
    }
  });
}

async function loadStoredLocalFonts() {
  var storage = getExtensionStorage('local');
  var keys = null;
  if (storage && typeof storage.getKeys === 'function') {
    try {
      keys = (await storage.getKeys()).filter(core.isLocalFontId);
    } catch (_error) {
      // Older browsers can list local font entries together with other settings.
    }
  }
  var values = (await safeStorageGet(keys, 'local')) || {};
  Object.entries(values).forEach(function (pair) {
    if (core.isLocalFontId(pair[0]) && !localFontChangesDuringInit.has(pair[0])) {
      updateLocalFont(pair[0], pair[1]);
    }
  });
  localFontChangesDuringInit = null;
  if (isForumPlusActive()) ensureLocalFontLoaded(settings.ui.postFontFamily);
  if (localFontListChangedHook) localFontListChangedHook();
}

function syncLocalFontStorageChanges(changes) {
  var updated = false;
  Object.entries(changes).forEach(function (pair) {
    var id = pair[0];
    if (!core.isLocalFontId(id)) return;
    if (localFontChangesDuringInit) localFontChangesDuringInit.add(id);
    if (updateLocalFont(id, pair[1].newValue)) updated = true;
  });
  if (updated && isForumPlusActive()) ensureLocalFontLoaded(settings.ui.postFontFamily);
  if (updated && localFontListChangedHook) localFontListChangedHook();
}

async function importLocalFont(file) {
  if (!/\.(woff2?|otf|ttf)$/i.test(file.name)) throw new Error('Выберите файл WOFF2, WOFF, OTF или TTF.');
  if (!file.size || file.size > localFontMaxBytes) throw new Error('Размер файла шрифта должен быть от 1 байта до 2 МБ.');
  var bytes = await file.arrayBuffer();
  var digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  var id = 'fp-local-font-' + Array.from(digest.slice(0, 16), function (byte) {
    return byte.toString(16).padStart(2, '0');
  }).join('');
  var face;
  try {
    face = await new FontFace(id, bytes).load();
  } catch (_error) {
    throw new Error('Браузер не смог открыть этот шрифт. Проверьте формат и целостность файла.');
  }
  var installed = localFonts.get(id);
  if (installed) {
    if (!installed.face) updateLocalFont(id, installed, face);
    return id;
  }

  var binary = new Uint8Array(bytes);
  var parts = [];
  for (var start = 0; start < binary.length; start += 8192) {
    parts.push(String.fromCharCode.apply(null, binary.subarray(start, start + 8192)));
  }
  var entry = { name: file.name.slice(0, 160), bytes: btoa(parts.join('')) };
  var storage = getExtensionStorage('local');
  try {
    await storage.set({ [id]: entry });
  } catch (_error) {
    throw new Error('Шрифт не сохранён. Проверьте доступ к хранилищу расширения и наличие свободного места.');
  }
  updateLocalFont(id, entry, face);
  return id;
}

async function removeLocalFont(id) {
  if (!localFonts.has(id)) return;
  var storage = getExtensionStorage('local');
  try {
    await storage.remove(id);
  } catch (_error) {
    throw new Error('Не удалось удалить шрифт из хранилища расширения.');
  }
  updateLocalFont(id, null);
}
