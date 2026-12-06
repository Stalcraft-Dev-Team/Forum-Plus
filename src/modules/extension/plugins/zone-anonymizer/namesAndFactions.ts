import type { ZaFaction } from './types';
export { generateUniqueCallsign, getStableCallsign, hashZoneIdentity } from './callsigns';
export { pickRandomGearAndQuote } from './gearQuotes';

export const ZONE_FACTIONS: ZaFaction[] = [
  { id: 'zavet', name: 'Завет', accent: '#9E5AE3', bgTop: '#1a1622', bgBottom: '#0e0c12' },
  { id: 'zarya', name: 'Заря', accent: '#46C954', bgTop: '#151c17', bgBottom: '#0c100d' },
  { id: 'merc', name: 'Наёмники', accent: '#34BDF9', bgTop: '#131920', bgBottom: '#0b0e13' },
  { id: 'rubezh', name: 'Рубеж', accent: '#DC3535', bgTop: '#1e1416', bgBottom: '#100b0c' },
  { id: 'bandit', name: 'Бандиты', accent: '#E2E2E2', bgTop: '#191a1d', bgBottom: '#0e0f11' },
  { id: 'stalker', name: 'Сталкеры', accent: '#E0A32A', bgTop: '#1c1913', bgBottom: '#100e0b' },
  { id: 'zivcas', name: 'ZIVCAS', accent: '#4CC2C4', bgTop: '#131b1d', bgBottom: '#0b1011' },
];



const ZARYA_WOLF_PATH =
  'M29.8,12.6 L31.0,12.6 L34.1,14.5 L36.6,17.0 L38.4,20.1 L39.7,19.1 L40.3,20.7 L41.5,21.3 L42.2,23.8 L46.8,29.4 L47.4,35.3 L48.7,38.4 L47.1,38.0 L47.1,40.5 L45.3,41.5 L44.3,45.5 L42.5,48.0 L42.5,46.1 L41.9,45.8 L38.8,48.6 L39.4,46.4 L38.8,46.1 L32.2,50.1 L28.5,51.1 L29.8,48.0 L25.4,48.6 L27.3,46.4 L27.0,45.8 L22.0,46.4 L18.9,45.5 L21.4,44.9 L26.0,42.1 L29.4,37.7 L29.4,34.9 L27.9,33.7 L26.3,33.7 L19.5,35.9 L15.2,33.4 L13.3,30.3 L20.5,26.6 L20.5,24.4 L30.7,20.1 L28.8,20.1 L28.5,18.5 L27.0,16.7 L27.3,16.0 L30.4,17.3 L30.7,19.1 L30.7,14.2Z ' +
  'M32.6,16.0 L32.2,19.8 L36.6,20.7 L36.3,19.4Z ' +
  'M30.4,23.8 L25.7,25.0 L25.4,25.6 L26.0,26.6 L28.5,26.9 L28.5,25.6Z ' +
  'M40.0,26.9 L40.3,29.7 L38.4,30.3 L39.4,31.8 L37.5,31.8 L37.2,32.5 L42.2,33.4 L40.3,31.2 L40.3,30.6 L41.9,29.7Z';

const MERC_EAGLE_PATH =
  'M23.1,14.2 L30.8,14.8 L34.8,17.2 L44.3,20.6 L43.4,22.8 L48.6,24.3 L51.1,26.8 L50.8,31.7 L48.6,36.0 L47.7,32.3 L45.5,31.4 L38.8,29.8 L36.0,29.8 L34.2,31.4 L33.5,32.9 L33.5,37.5 L34.2,39.4 L36.0,42.2 L39.7,44.9 L39.7,45.5 L37.2,45.5 L32.0,43.4 L32.6,46.2 L35.1,48.9 L34.8,49.5 L32.0,48.9 L31.4,48.9 L31.4,49.5 L29.8,49.5 L26.8,48.6 L22.2,45.8 L19.1,42.5 L19.1,44.3 L18.5,44.3 L15.4,37.8 L15.1,32.9 L14.5,33.8 L14.5,35.7 L13.8,35.7 L13.2,34.5 L12.9,28.3 L13.5,25.5 L16.0,20.9 L17.5,19.7 L16.0,19.7 L16.0,19.1 L19.1,16.6 L23.7,15.1 L22.5,14.8Z ' +
  'M33.2,21.8 L31.7,22.5 L34.8,22.8 L38.8,24.6 L37.5,22.2Z ' +
  'M40.0,23.1 L39.7,23.7 L40.6,24.0 L40.9,23.1Z ' +
  'M42.2,23.4 L41.2,24.9 L38.8,24.9 L39.7,25.8 L42.8,25.2 L43.1,24.6Z';

const BANDIT_SKULL_PATH =
  'M28.5,12.3 L35.5,12.3 L41.8,14.5 L45.5,19.2 L46.8,22.1 L47.4,25.9 L47.4,30.0 L45.5,34.0 L45.9,35.9 L48.1,38.1 L47.4,41.0 L44.9,43.8 L43.0,42.5 L40.8,42.5 L39.9,43.2 L38.6,45.1 L39.6,49.2 L32.3,51.7 L30.4,51.0 L30.4,47.9 L29.5,48.5 L29.5,50.7 L25.4,50.1 L24.4,49.2 L25.4,46.3 L24.4,43.5 L22.9,42.5 L21.0,42.5 L19.1,43.8 L15.9,40.0 L15.9,38.1 L18.1,35.6 L18.1,33.1 L16.6,30.3 L16.9,24.6 L18.8,23.7 L20.7,23.7 L22.9,24.6 L22.2,23.3 L18.8,20.5 L19.4,17.7 L22.2,14.5Z ' +
  'M21.9,31.8 L21.0,32.5 L20.0,35.0 L20.4,37.2 L21.9,39.1 L25.1,39.4 L29.8,36.6 L30.1,35.6Z ' +
  'M41.4,31.8 L39.2,33.4 L33.9,35.6 L33.9,36.2 L38.0,39.1 L42.1,39.1 L43.6,36.9 L43.6,34.0 L43.0,32.5Z ' +
  'M31.7,37.8 L30.7,38.8 L29.8,43.2 L30.7,43.8 L33.3,43.8 L34.2,43.2 L33.9,40.7 L32.6,37.8Z';

const RUBEZH_LEAVES_PATH =
  'M50.8,25.2 L51.4,25.8 L51.1,28.3 L50.2,29.3 L48.6,29.6 L48.6,27.1Z ' +
  'M12.9,25.5 L14.2,25.5 L15.1,26.4 L15.8,29.6 L13.2,28.7 L12.6,27.1Z ' +
  'M12.2,30.9 L14.5,31.2 L15.8,32.5 L16.1,34.4 L13.5,34.1 L12.6,33.1Z ' +
  'M50.5,30.9 L51.8,30.9 L51.4,33.1 L50.2,34.4 L47.9,34.4 L48.6,32.2Z ' +
  'M13.5,36.3 L15.8,36.3 L17.0,36.9 L18.0,38.8 L15.1,39.2 L13.5,37.6Z ' +
  'M48.2,36.3 L50.5,36.3 L50.8,36.9 L50.2,38.2 L48.9,39.2 L46.0,38.8 L46.7,37.3Z ' +
  'M17.3,40.8 L19.6,41.1 L21.2,42.4 L19.9,43.3 L17.7,43.3 L16.1,42.0 L16.1,41.4Z ' +
  'M45.4,40.8 L47.6,41.1 L47.9,42.0 L46.3,43.3 L43.5,43.0 L43.2,41.7Z ' +
  'M21.5,44.3 L24.0,44.3 L25.0,44.6 L25.0,45.2 L24.4,46.2 L21.8,46.8 L19.9,45.9Z ' +
  'M39.6,44.3 L42.5,44.3 L44.1,45.9 L42.5,46.8 L40.9,46.8 L39.3,45.9 L39.0,44.6Z ' +
  'M28.2,45.9 L29.5,46.2 L29.5,47.5 L28.5,48.4 L25.0,48.4 L26.3,46.5Z ' +
  'M34.5,46.2 L37.7,46.5 L39.0,47.8 L39.0,48.7 L35.5,48.4Z';

function getFactionEmblemSvg(factionId: string, accent: string): string {
  switch (factionId) {
    case 'zavet':
      return (
        `<path d="M17.2,19.9 A19,19 0 0 1 27.4,13.6 M13.7,27.1 A19,19 0 0 0 13.7,36.9 M27.4,50.4 A19,19 0 0 1 17.2,44.1 M46.8,44.1 A19,19 0 0 1 36.6,50.4 M50.3,36.9 A19,19 0 0 0 50.3,27.1" fill="none" stroke="${accent}" stroke-width="3.2" stroke-linecap="butt"/>` +
        `<line x1="32" y1="13" x2="32" y2="51" stroke="${accent}" stroke-width="3.4"/>` +
        `<path d="M32,14.5 H36.2 A4.8,4.8 0 0 1 36.2,24.1 H32" fill="none" stroke="${accent}" stroke-width="3.2" stroke-linejoin="round"/>` +
        `<line x1="15.5" y1="24" x2="48.5" y2="40" stroke="${accent}" stroke-width="3.3"/>` +
        `<line x1="15.5" y1="40" x2="48.5" y2="24" stroke="${accent}" stroke-width="3.3"/>`
      );
    case 'zarya':
      return `<path d="${ZARYA_WOLF_PATH}" fill="${accent}" fill-rule="evenodd" stroke="#0b0e12" stroke-width="1.3" stroke-linejoin="round"/>`;
    case 'merc':
      return `<path d="${MERC_EAGLE_PATH}" fill="${accent}" fill-rule="evenodd" stroke="#0b0e12" stroke-width="1.3" stroke-linejoin="round"/>`;
    case 'rubezh':
      return (
        `<path d="M32,14.5 L47,20 V29.6 C47,37.8 40.4,43.3 32,46.6 C23.6,43.3 17,37.8 17,29.6 V20 Z" fill="${accent}" stroke="#0b0e12" stroke-width="1.3" stroke-linejoin="round"/>` +
        `<circle cx="32" cy="30.5" r="8.2" fill="none" stroke="#111317" stroke-width="2.5"/>` +
        `<path d="M32,19.4 V24.8 M32,36.2 V41.6 M20.9,30.5 H26.3 M37.7,30.5 H43.1" stroke="#111317" stroke-width="2.6" stroke-linecap="butt"/>` +
        `<circle cx="32" cy="30.5" r="1.9" fill="#111317"/>` +
        `<path d="${RUBEZH_LEAVES_PATH}" fill="${accent}" stroke="#0b0e12" stroke-width="0.9" stroke-linejoin="round"/>`
      );
    case 'bandit':
      return `<path d="${BANDIT_SKULL_PATH}" fill="${accent}" fill-rule="evenodd" stroke="#0b0e12" stroke-width="1.3" stroke-linejoin="round"/>`;
    case 'stalker':
      return (
        `<circle cx="32" cy="32" r="16.2" fill="none" stroke="${accent}" stroke-width="2.3"/>` +
        `<path d="M26.2,32 A5.8,5.8 0 0 1 29.1,27 L22.5,15.5 A19,19 0 0 0 13,32 Z M34.9,27 A5.8,5.8 0 0 1 37.8,32 H51 A19,19 0 0 0 41.5,15.5 Z M34.9,37 A5.8,5.8 0 0 1 29.1,37 L22.5,48.5 A19,19 0 0 0 41.5,48.5 Z" fill="${accent}" stroke="#101216" stroke-width="1.6" stroke-linejoin="round"/>` +
        `<circle cx="32" cy="32" r="5.6" fill="#111317"/>` +
        `<circle cx="32" cy="32" r="3.6" fill="${accent}"/>`
      );
    default:
      return (
        `<rect x="13" y="18" width="38" height="28" fill="none" stroke="${accent}" stroke-width="3.1"/>` +
        `<line x1="32" y1="18" x2="32" y2="46" stroke="${accent}" stroke-width="3.1"/>` +
        `<polyline points="14.5,45.5 32,19 49.5,45.5" fill="none" stroke="${accent}" stroke-width="3.1" stroke-linejoin="miter"/>`
      );
  }
}

export function buildFactionAvatarDataUrl(faction: ZaFaction): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<defs><radialGradient id="g" cx="50%" cy="42%" r="65%">` +
    `<stop offset="0%" stop-color="${faction.bgTop}"/><stop offset="100%" stop-color="${faction.bgBottom}"/>` +
    `</radialGradient></defs>` +
    `<circle cx="32" cy="32" r="32" fill="url(#g)"/>` +
    `<circle cx="32" cy="32" r="30.5" fill="none" stroke="${faction.accent}" stroke-opacity="0.28" stroke-width="1.5"/>` +
    getFactionEmblemSvg(faction.id, faction.accent) +
    `</svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}
