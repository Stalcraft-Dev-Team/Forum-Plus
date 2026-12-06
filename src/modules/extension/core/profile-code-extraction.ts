// @ts-nocheck
// Поиск кода `FPP1`/`FPP2` в тексте и HTML биографии (`extractProfileCodeFromBio`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

function extractProfileCodeFromBio(bioText, linkHrefs) {
  var hrefList = Array.isArray(linkHrefs) ? linkHrefs : [];
  var brokenToken = '';
  var fpp2HrefRe = /(?:[?#&]fpp=(FPP2:[dbr]:[A-Za-z0-9_-]{3,24})|\b(FPP2:[dbr]:[A-Za-z0-9_-]{3,24})\b)/i;
  for (var i = 0; i < hrefList.length; i++) {
    var href = typeof hrefList[i] === 'string' ? hrefList[i] : '';
    if (!href) continue;
    var m2Href = href.match(fpp2HrefRe);
    if (m2Href && (m2Href[1] || m2Href[2])) {
      var rTokHref = parseShortProfileToken(m2Href[1] || m2Href[2]);
      if (rTokHref) {
        return {
          found: false,
          needsRemote: true,
          source: 'href',
          rawMatch: href,
          remoteToken: rTokHref
        };
      }
    }
    if (/[?#&]fpp=(?:FPP1:)?[A-Za-z0-9_-]{4,}|\bFPP1:[A-Za-z0-9_-]{4,}/i.test(href)) {
      var decodedHref = decodeProfileCode(href);
      if (decodedHref.ok) {
        return {
          found: true,
          source: 'href',
          rawMatch: href,
          profile: decodedHref.profile,
          code: decodedHref.code,
          link: decodedHref.link
        };
      }
      if (!brokenToken) brokenToken = href;
    } else if (/\bFPP2:/i.test(href) && !brokenToken) {
      brokenToken = href;
    }
  }
  var text = typeof bioText === 'string' ? bioText.replace(/[\u200B-\u200D\uFEFF]/g, '') : '';
  if (text) {
    var fpp2TextRe = /https?:\/\/[^\s<>"')]*[?#&]fpp=FPP2:[dbr]:[A-Za-z0-9_-]{3,24}|\bFPP2:[dbr]:[A-Za-z0-9_-]{3,24}\b/i;
    var m2Text = text.match(fpp2TextRe);
    if (m2Text && m2Text[0]) {
      var rTokText = parseShortProfileToken(m2Text[0]);
      if (rTokText) {
        return {
          found: false,
          needsRemote: true,
          source: 'text',
          rawMatch: m2Text[0],
          remoteToken: rTokText
        };
      }
    }
    var tokenMatch = text.match(/\bFPP1:[A-Za-z0-9_-]{4,}\b|https?:\/\/[^\s<>"')]*[?#&]fpp=(?:FPP1:)?[A-Za-z0-9_-]{4,}/i);
    if (tokenMatch && tokenMatch[0]) {
      var decodedText = decodeProfileCode(tokenMatch[0]);
      if (decodedText.ok) {
        return {
          found: true,
          source: 'text',
          rawMatch: tokenMatch[0],
          profile: decodedText.profile,
          code: decodedText.code,
          link: decodedText.link
        };
      }
      if (!brokenToken) brokenToken = tokenMatch[0];
    } else {
      var broken2 = text.match(/\bFPP2:[^\s<>"')]*/i);
      if (broken2 && broken2[0] && !brokenToken) {
        brokenToken = broken2[0];
      }
    }
  }
  return brokenToken ? { found: false, brokenToken: brokenToken } : { found: false };
}
