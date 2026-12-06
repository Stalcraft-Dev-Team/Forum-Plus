(function (global) {
  'use strict';

  var EXTENSION_VERSION = '1.0.0';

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

  var FREE_FONT_CATALOG = [
    // Без засечек
    {
      id: 'gf-rubik',
      name: 'Rubik',
      googleFamily: 'Rubik:wght@400;500;700',
      stack: '"Rubik", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Мягкий геометричный шрифт с отличной читаемостью кириллицы.'
    },
    {
      id: 'gf-montserrat',
      name: 'Montserrat',
      googleFamily: 'Montserrat:wght@400;500;600;700',
      stack: '"Montserrat", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Выразительный современный гротеск с широкими буквами.'
    },
    {
      id: 'gf-manrope',
      name: 'Manrope',
      googleFamily: 'Manrope:wght@400;500;600;700',
      stack: '"Manrope", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Чёткий UI-шрифт для длинных постов и комментариев.'
    },
    {
      id: 'gf-nunito',
      name: 'Nunito',
      googleFamily: 'Nunito:wght@400;600;700',
      stack: '"Nunito", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Округлый дружелюбный шрифт без резких углов.'
    },
    {
      id: 'gf-raleway',
      name: 'Raleway',
      googleFamily: 'Raleway:wght@400;500;600;700',
      stack: '"Raleway", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Лёгкий и элегантный шрифт для заголовков и текста.'
    },
    {
      id: 'gf-pt-sans',
      name: 'PT Sans',
      googleFamily: 'PT+Sans:wght@400;700',
      stack: '"PT Sans", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Сбалансированный классический кириллический шрифт.'
    },
    {
      id: 'gf-roboto',
      name: 'Roboto',
      googleFamily: 'Roboto:wght@400;500;700',
      stack: '"Roboto", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'Apache 2.0',
      desc: 'Универсальный нео-гротеск с ровным ритмом и чёткими цифрами.'
    },
    {
      id: 'gf-open-sans',
      name: 'Open Sans',
      googleFamily: 'Open+Sans:wght@400;600;700',
      stack: '"Open Sans", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Открытый гуманистический шрифт для комфортного чтения лент.'
    },
    {
      id: 'gf-noto-sans',
      name: 'Noto Sans',
      googleFamily: 'Noto+Sans:wght@400;500;700',
      stack: '"Noto Sans", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Чистый нейтральный шрифт с полной поддержкой спецсимволов.'
    },
    {
      id: 'gf-ubuntu',
      name: 'Ubuntu',
      googleFamily: 'Ubuntu:wght@400;500;700',
      stack: '"Ubuntu", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'Ubuntu Font',
      desc: 'Характерный округлый техно-гуманизм с узнаваемыми формами.'
    },
    {
      id: 'gf-exo-2',
      name: 'Exo 2',
      googleFamily: 'Exo+2:wght@400;500;600;700',
      stack: '"Exo 2", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Технологичный футуристичный гротеск — отлично подходит под игровые форумы.'
    },
    {
      id: 'gf-jost',
      name: 'Jost',
      googleFamily: 'Jost:wght@400;500;600;700',
      stack: '"Jost", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Геометрический шрифт в духе классической Futura.'
    },
    {
      id: 'gf-onest',
      name: 'Onest',
      googleFamily: 'Onest:wght@400;500;600;700',
      stack: '"Onest", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Современный шрифт, созданный специально для кириллического UI.'
    },
    {
      id: 'gf-golos-text',
      name: 'Golos Text',
      googleFamily: 'Golos+Text:wght@400;500;600;700',
      stack: '"Golos Text", -apple-system, BlinkMacSystemFont, sans-serif',
      category: 'Без засечек',
      license: 'SIL OFL',
      desc: 'Чёткий функциональный шрифт с высокой читаемостью в мелком кегле.'
    },

    // С засечками
    {
      id: 'gf-pt-serif',
      name: 'PT Serif',
      googleFamily: 'PT+Serif:wght@400;700',
      stack: '"PT Serif", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Книжный шрифт с засечками, удобный для лонгридов.'
    },
    {
      id: 'gf-playfair',
      name: 'Playfair Display',
      googleFamily: 'Playfair+Display:wght@400;600;700',
      stack: '"Playfair Display", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Контрастный журнальный шрифт с выразительными засечками.'
    },
    {
      id: 'gf-cormorant',
      name: 'Cormorant Garamond',
      googleFamily: 'Cormorant+Garamond:wght@400;600;700',
      stack: '"Cormorant Garamond", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Изящный литературный шрифт для атмосферного чтения.'
    },
    {
      id: 'gf-merriweather',
      name: 'Merriweather',
      googleFamily: 'Merriweather:wght@400;700',
      stack: '"Merriweather", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Крупный и спокойный экранный шрифт для длинных статей и гайдов.'
    },
    {
      id: 'gf-lora',
      name: 'Lora',
      googleFamily: 'Lora:wght@400;500;700',
      stack: '"Lora", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Тёплая современная антиква с каллиграфическими корнями.'
    },
    {
      id: 'gf-noto-serif',
      name: 'Noto Serif',
      googleFamily: 'Noto+Serif:wght@400;600;700',
      stack: '"Noto Serif", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Сбалансированный академический шрифт с чёткими засечками.'
    },
    {
      id: 'gf-vollkorn',
      name: 'Vollkorn',
      googleFamily: 'Vollkorn:wght@400;600;700',
      stack: '"Vollkorn", Georgia, serif',
      category: 'С засечками',
      license: 'SIL OFL',
      desc: 'Плотный насыщенный книжный шрифт с мощным контуром.'
    },

    // Моноширинный
    {
      id: 'gf-fira-code',
      name: 'Fira Code',
      googleFamily: 'Fira+Code:wght@400;500;600',
      stack: '"Fira Code", ui-monospace, monospace',
      category: 'Моноширинный',
      license: 'SIL OFL',
      desc: 'Моноширинный шрифт с лигатурами для кода и бинарных строк.'
    },
