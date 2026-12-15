// @ts-nocheck
// Дедупликация запросов IP-информации на странице «Безопасность» (`installIpInfoStoreGuard`).
// Часть общей области видимости моста страницы: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var ipInfoStoreGuardState = { installed: false, timer: 0 };

// Форумный модуль fof/geoip в viewItems() заново зовёт store.find('ip_info', ip), пока у компонента
// нет модели. На странице со списком сеансов это даёт лавину одинаковых запросов и 429.
function buildIpInfoFallbackModel(store, rawId) {
  var ip = rawId;
  try {
    ip = decodeURIComponent(rawId);
  } catch (_err) {
    ip = rawId;
  }
  return store.createRecord('ip_info', {
    ip: ip,
    countryCode: null,
    zipCode: null,
    latitude: null,
    longitude: null,
    isp: null,
    organization: null,
    as: null,
    mobile: false,
    threatLevel: null,
    threatTypes: null,
    error: null,
    dataProvider: null,
    createdAt: null,
    updatedAt: null,
  });
}

function patchIpInfoStoreFind(app) {
  var store = app && app.store;
  if (!store || typeof store.find !== 'function') return false;
  if (store.__fpIpInfoGuard) return true;
  store.__fpIpInfoGuard = true;

  var originalFind = store.find.bind(store);
  var pending = new Map();
  store.find = function (type, id, options) {
    if (type !== 'ip_info' || id == null) return originalFind(type, id, options);
    var key = String(id);
    var request = pending.get(key);
    if (!request) {
      request = originalFind(type, id, options).catch(function (err) {
        try {
          return buildIpInfoFallbackModel(store, key);
        } catch (_fallbackErr) {
          throw err;
        }
      });
      pending.set(key, request);
    }
    return request;
  };
  return true;
}

function installIpInfoStoreGuard() {
  if (ipInfoStoreGuardState.installed) return;
  if (patchIpInfoStoreFind(window.app)) {
    ipInfoStoreGuardState.installed = true;
    return;
  }
  if (typeof window.setInterval !== 'function') return;
  var tries = 0;
  ipInfoStoreGuardState.timer = window.setInterval(function () {
    tries++;
    if (patchIpInfoStoreFind(window.app)) {
      ipInfoStoreGuardState.installed = true;
      window.clearInterval(ipInfoStoreGuardState.timer);
      ipInfoStoreGuardState.timer = 0;
    } else if (tries >= 1200) {
      window.clearInterval(ipInfoStoreGuardState.timer);
      ipInfoStoreGuardState.timer = 0;
    }
  }, 10);
}

installIpInfoStoreGuard();
