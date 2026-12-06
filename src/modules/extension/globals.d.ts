// Только для IDE, в сборку не попадает.
// Эти имена создаёт сам сборщик (обёртки в bundles.json), поэтому в исходниках их объявления нет.

// content: функция монтирования панели; её тело лежит в content/theme-panel/*.ts.
declare function mountThemeEditor(): void;

// core: параметр обёртки `(function (global) { … })(globalThis)`.
declare const global: typeof globalThis & { EXBO_QR_CORE?: unknown };
