// @ts-nocheck
// Имена событий моста между скриптом расширения и страницей.
// Часть общей области видимости моста страницы: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var REQ_EVENT = 'fpp-qr:request';
var RES_EVENT = 'fpp-qr:response';
var ROUTE_EVENT = 'fpp-qr:route-change';
