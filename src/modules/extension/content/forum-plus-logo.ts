// @ts-nocheck
// SVG-логотип Forum+ (`buildFPlusLogoSvg`).
// Часть общей области видимости content-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function buildFPlusLogoSvg(size) {
  var px = size || 24;
  return (
    '<svg width="' + px + '" height="' + px + '" viewBox="0 0 28 28" fill="none" aria-hidden="true">' +
    '<defs>' +
    '<linearGradient id="fpPlusGrad" x1="14" y1="7" x2="25" y2="18" gradientUnits="userSpaceOnUse">' +
    '<stop offset="0%" stop-color="#38BDF8"/>' +
    '<stop offset="55%" stop-color="#818CF8"/>' +
    '<stop offset="100%" stop-color="#C084FC"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<rect x="4" y="5" width="4" height="18" rx="1.4" fill="#F8FAFC"/>' +
    '<rect x="4" y="5" width="11.5" height="3.8" rx="1.4" fill="#F8FAFC"/>' +
    '<rect x="4" y="12.4" width="8.8" height="3.6" rx="1.3" fill="#F8FAFC"/>' +
    '<rect x="19.1" y="7.5" width="3.2" height="10.2" rx="1.2" fill="url(#fpPlusGrad)"/>' +
    '<rect x="15.6" y="11" width="10.2" height="3.2" rx="1.2" fill="url(#fpPlusGrad)"/>' +
    '</svg>'
  );
}
