// @ts-nocheck
// Версия, тема и градиент по умолчанию, стеки шрифтов (`EXTENSION_VERSION`, `DEFAULT_CUSTOM_THEME`).
// Часть общей области видимости core-скрипта: имена из других файлов видны без import, порядок файлов задаёт bundles.json.

var EXTENSION_VERSION = '1.0.11';

var DEFAULT_CUSTOM_THEME = {
  bg: '#131722',
  surface: '#1b2232',
  text: '#e2e8f0',
  accent: '#40c6ff',
  header: '#171d2a',
  control: '#252e40',
  border: '#30394b',
  muted: '#94a3b8'
};

var DEFAULT_GRADIENT = {
  enabled: false,
  color: '#a64fc7',
  angle: 90,
  intensity: 100
};

var FONT_FAMILY_STACKS = {
  system: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
  arial: 'Arial, "Helvetica Neue", Helvetica, sans-serif',
  trebuchet: '"Trebuchet MS", "Segoe UI", sans-serif',
  tahoma: 'Tahoma, Geneva, sans-serif',
  verdana: 'Verdana, Geneva, Tahoma, sans-serif',
  inter: '"Inter", "Trebuchet MS", "Segoe UI", system-ui, sans-serif',
  georgia: 'Georgia, "Times New Roman", serif',
  times: '"Times New Roman", Times, Georgia, serif',
  palatino: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif',
  jetbrains: '"JetBrains Mono", Consolas, "Cascadia Code", ui-monospace, monospace',
  courier: '"Courier New", Courier, monospace',
  comic: '"Comic Sans MS", "Segoe Print", cursive, sans-serif',
  impact: 'Impact, "Arial Black", sans-serif'
};

var FONT_OPTIONS = [
  { id: 'system', label: 'Системный (по умолчанию)', category: 'UI' },
  { id: 'arial', label: 'Arial (классический)', category: 'Без засечек' },
  { id: 'trebuchet', label: 'Trebuchet MS (мягкий)', category: 'Без засечек' },
  { id: 'tahoma', label: 'Tahoma (чёткий UI)', category: 'Без засечек' },
  { id: 'verdana', label: 'Verdana (широкий)', category: 'Без засечек' },
  { id: 'inter', label: 'Inter / Sans (современный)', category: 'Без засечек' },
  { id: 'georgia', label: 'Georgia (книжный)', category: 'С засечками' },
  { id: 'times', label: 'Times New Roman (газетный)', category: 'С засечками' },
  { id: 'palatino', label: 'Palatino (литературный)', category: 'С засечками' },
  { id: 'jetbrains', label: 'JetBrains Mono / Consolas (моно)', category: 'Моноширинный' },
  { id: 'courier', label: 'Courier New (машинопись)', category: 'Моноширинный' },
  { id: 'comic', label: 'Comic Sans MS (свободный)', category: 'Рукописный' },
  { id: 'impact', label: 'Impact (жирный акцент)', category: 'Акцентный' }
];
