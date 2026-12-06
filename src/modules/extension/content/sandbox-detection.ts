// @ts-nocheck
// Определение локальной песочницы и её canvas (`detectSandboxEnv`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function getSandboxCanvasEl() {
  if (cachedSandboxCanvasEl && cachedSandboxCanvasEl.isConnected) {
    return cachedSandboxCanvasEl;
  }
  cachedSandboxCanvasEl = document.querySelector('.exbo-forum-canvas');
  return cachedSandboxCanvasEl;
}

function detectSandboxEnv() {
  if (isSandboxEnv === null) {
    isSandboxEnv = Boolean(getSandboxCanvasEl());
  }
  return isSandboxEnv;
}
