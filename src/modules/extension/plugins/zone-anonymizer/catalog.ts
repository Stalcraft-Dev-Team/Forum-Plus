import type { PluginStorageApi } from '../types';
import {
  KEY_ZA_CATALOG_CACHE,
  type ZaGearItem,
  type ZaItemCategory,
  type ZaItemRarity,
  type ZaItemSubcategory,
} from './types';

export const STALZONE_LISTING_URL =
  'https://raw.githubusercontent.com/EXBO-Studio/stalzone-database/main/ru/listing.json';
export const STALZONE_ICON_BASE =
  'https://raw.githubusercontent.com/EXBO-Studio/stalzone-database/main/ru';

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface RawListingEntry {
  data?: string;
  icon?: string;
  color?: string;
  name?: {
    key?: string;
    lines?: { ru?: string; en?: string };
  };
}

interface StoredCatalogPayload {
  fetchedAt: number;
  items: ZaGearItem[];
}

export function getGearIconUrl(iconPath: string): string {
  const clean = String(iconPath || '').trim();
  if (!clean.startsWith('/icons/') || /[<>'"\s]/.test(clean)) return '';
  return STALZONE_ICON_BASE + clean;
}

function classifyListingEntry(entry: RawListingEntry): {
  category: ZaItemCategory;
  subcategory: ZaItemSubcategory;
} | null {
  const dataPath = String(entry.data || '');
  const key = String(entry.name?.key || '');

  if (dataPath.startsWith('/items/armor/combat/')) {
    return { category: 'armor', subcategory: 'armor_combat' };
  }
  if (dataPath.startsWith('/items/armor/combined/')) {
    return { category: 'armor', subcategory: 'armor_combined' };
  }
  if (dataPath.startsWith('/items/armor/scientist/')) {
    return { category: 'armor', subcategory: 'armor_scientist' };
  }
  if (dataPath.startsWith('/items/weapon/sniper_rifle/')) {
    return { category: 'weapon', subcategory: 'weapon_sniper' };
  }
  if (dataPath.startsWith('/items/weapon/heavy/')) {
    return { category: 'weapon', subcategory: 'weapon_heavy' };
  }
  if (dataPath.startsWith('/items/weapon/machine_gun/')) {
    return { category: 'weapon', subcategory: 'weapon_mg' };
  }
  if (dataPath.startsWith('/items/weapon/shotgun_rifle/')) {
    return { category: 'weapon', subcategory: 'weapon_shotgun' };
  }
  if (dataPath.startsWith('/items/weapon/submachine_gun/')) {
    return { category: 'weapon', subcategory: 'weapon_smg' };
  }
  if (dataPath.startsWith('/items/weapon/pistol/')) {
    return { category: 'weapon', subcategory: 'weapon_pistol' };
  }
  if (dataPath.startsWith('/items/weapon/melee/')) {
    return { category: 'weapon', subcategory: 'weapon_melee' };
  }
  if (dataPath.startsWith('/items/weapon/assault_rifle/')) {
    return { category: 'weapon', subcategory: 'weapon_rifle' };
  }
  if (dataPath.startsWith('/items/other/') && /^item\.(style|motif|camo)\./.test(key)) {
    if (key.includes('.melee.')) return { category: 'skin', subcategory: 'skin_melee' };
    if (key.includes('.wpn.')) return { category: 'skin', subcategory: 'skin_wpn' };
    if (key.includes('.arm.') || key.includes('.unique_arm.')) {
      return { category: 'skin', subcategory: 'skin_arm' };
    }
  }
  return null;
}

function parseRawListing(list: unknown): ZaGearItem[] {
  if (!Array.isArray(list)) return [];
  const out: ZaGearItem[] = [];
  const seen = new Set<string>();

  for (const raw of list as RawListingEntry[]) {
    if (!raw || (raw.color !== 'RANK_MASTER' && raw.color !== 'RANK_LEGEND')) continue;
    const classified = classifyListingEntry(raw);
    if (!classified) continue;

    const ruName = String(raw.name?.lines?.ru || raw.name?.lines?.en || '').replace(/\u00a0/g, ' ').trim();
    const iconPath = String(raw.icon || '').trim();
    if (!ruName || !iconPath.startsWith('/icons/')) continue;

    const id = String(raw.data || iconPath);
    if (seen.has(id)) continue;
    seen.add(id);

    out.push({
      id,
      name: ruName,
      rarity: raw.color as ZaItemRarity,
      category: classified.category,
      subcategory: classified.subcategory,
      iconPath,
    });
  }
  return out;
}

export const FALLBACK_GEAR_ITEMS: ZaGearItem[] = [
  { id: 'arm_alb', name: 'Бронескелет «Альбатрос-Штурмовик»', rarity: 'RANK_LEGEND', category: 'armor', subcategory: 'armor_combined', iconPath: '/icons/armor/combined/wj4no.png' },
  { id: 'arm_ziv_c', name: 'Экзоброня ZIVCAS M2-C', rarity: 'RANK_LEGEND', category: 'armor', subcategory: 'armor_combined', iconPath: '/icons/armor/combined/m03w7.png' },
  { id: 'arm_cent', name: 'Бронекостюм «Центурион»', rarity: 'RANK_MASTER', category: 'armor', subcategory: 'armor_combat', iconPath: '/icons/armor/combat/4ql1r.png' },
  { id: 'arm_hect', name: 'Экзоброня «Гектор»', rarity: 'RANK_MASTER', category: 'armor', subcategory: 'armor_combat', iconPath: '/icons/armor/combat/5l1q0.png' },
  { id: 'arm_tank', name: 'SBA TANK', rarity: 'RANK_MASTER', category: 'armor', subcategory: 'armor_combat', iconPath: '/icons/armor/combat/y3q1o.png' },
  { id: 'arm_kz4', name: 'Бронекостюм «КЗ-4»', rarity: 'RANK_MASTER', category: 'armor', subcategory: 'armor_combat', iconPath: '/icons/armor/combat/qj1lk.png' },
  { id: 'arm_ronin', name: 'Бронекостюм «Ронин»', rarity: 'RANK_MASTER', category: 'armor', subcategory: 'armor_combat', iconPath: '/icons/armor/combat/6wgwy.png' },
  { id: 'arm_skat10', name: 'Бронекостюм «Скиф-5»', rarity: 'RANK_MASTER', category: 'armor', subcategory: 'armor_combined', iconPath: '/icons/armor/combined/m06k2.png' },
  { id: 'arm_rigel', name: 'Экзоброня «Ригель»', rarity: 'RANK_MASTER', category: 'armor', subcategory: 'armor_combined', iconPath: '/icons/armor/combined/kn3yv.png' },
  { id: 'arm_atlas', name: 'КИМ-Х «АТЛАС»', rarity: 'RANK_MASTER', category: 'armor', subcategory: 'armor_scientist', iconPath: '/icons/armor/scientist/n4r21.png' },
  { id: 'arm_antares', name: 'Экзоброня «Антарес»', rarity: 'RANK_MASTER', category: 'armor', subcategory: 'armor_scientist', iconPath: '/icons/armor/scientist/ly3w1.png' },
  { id: 'wpn_cr380', name: 'CR-380', rarity: 'RANK_LEGEND', category: 'weapon', subcategory: 'weapon_sniper', iconPath: '/icons/weapon/sniper_rifle/4qn7r.png' },
  { id: 'wpn_gauss', name: 'Винтовка Гаусса', rarity: 'RANK_LEGEND', category: 'weapon', subcategory: 'weapon_sniper', iconPath: '/icons/weapon/sniper_rifle/knmdv.png' },
  { id: 'wpn_cr72', name: 'CR-72', rarity: 'RANK_LEGEND', category: 'weapon', subcategory: 'weapon_pistol', iconPath: '/icons/weapon/pistol/3gnl1.png' },
  { id: 'wpn_sledge', name: 'Кувалда', rarity: 'RANK_LEGEND', category: 'weapon', subcategory: 'weapon_melee', iconPath: '/icons/weapon/melee/y3jp0.png' },
  { id: 'wpn_a545', name: 'А-545', rarity: 'RANK_MASTER', category: 'weapon', subcategory: 'weapon_rifle', iconPath: '/icons/weapon/assault_rifle/wjo4p.png' },
  { id: 'wpn_fn2k', name: 'FN F2000 Tactical', rarity: 'RANK_MASTER', category: 'weapon', subcategory: 'weapon_rifle', iconPath: '/icons/weapon/assault_rifle/knl30.png' },
  { id: 'wpn_ash12', name: 'АШ-12', rarity: 'RANK_MASTER', category: 'weapon', subcategory: 'weapon_rifle', iconPath: '/icons/weapon/assault_rifle/lyl3j.png' },
  { id: 'wpn_amb17', name: 'АМБ-17', rarity: 'RANK_MASTER', category: 'weapon', subcategory: 'weapon_rifle', iconPath: '/icons/weapon/assault_rifle/7lry3.png' },
  { id: 'wpn_ak15', name: 'АК-15', rarity: 'RANK_MASTER', category: 'weapon', subcategory: 'weapon_rifle', iconPath: '/icons/weapon/assault_rifle/6wr5j.png' },
  { id: 'wpn_vssm', name: 'ВСС-М «Винторез»', rarity: 'RANK_MASTER', category: 'weapon', subcategory: 'weapon_sniper', iconPath: '/icons/weapon/sniper_rifle/zz2ky.png' },
  { id: 'wpn_vyhlop', name: 'ВССК «Выхлоп»', rarity: 'RANK_MASTER', category: 'weapon', subcategory: 'weapon_sniper', iconPath: '/icons/weapon/sniper_rifle/qj23j.png' },
  { id: 'wpn_pkp', name: 'ПКП «Печенег»', rarity: 'RANK_MASTER', category: 'weapon', subcategory: 'weapon_mg', iconPath: '/icons/weapon/machine_gun/zz2g9.png' },
  { id: 'wpn_six12', name: 'SIX12 первопроходцев Севера', rarity: 'RANK_MASTER', category: 'weapon', subcategory: 'weapon_shotgun', iconPath: '/icons/weapon/shotgun_rifle/okmym.png' },
  { id: 'wpn_ppk20', name: 'ППК-20', rarity: 'RANK_MASTER', category: 'weapon', subcategory: 'weapon_smg', iconPath: '/icons/weapon/submachine_gun/dmq75.png' },
  { id: 'skn_nord', name: '«Хранитель» группы «Норд»', rarity: 'RANK_LEGEND', category: 'skin', subcategory: 'skin_arm', iconPath: '/icons/other/y30lw.png' },
  { id: 'skn_exp', name: 'ZIVCAS 3.0 «Expanse»', rarity: 'RANK_LEGEND', category: 'skin', subcategory: 'skin_arm', iconPath: '/icons/other/skins/96krw.png' },
  { id: 'skn_koresh', name: '«Кореш»', rarity: 'RANK_LEGEND', category: 'skin', subcategory: 'skin_arm', iconPath: '/icons/other/kn573.png' },
  { id: 'skn_flare', name: '«Вспышка»', rarity: 'RANK_MASTER', category: 'skin', subcategory: 'skin_wpn', iconPath: '/icons/other/qyvk.png' },
  { id: 'skn_buran', name: '«Укротитель Бурана»', rarity: 'RANK_MASTER', category: 'skin', subcategory: 'skin_arm', iconPath: '/icons/other/g49qg.png' },
  { id: 'skn_vyuga', name: '«Хозяин вьюги»', rarity: 'RANK_MASTER', category: 'skin', subcategory: 'skin_arm', iconPath: '/icons/other/1r1zq.png' },
];

let activeCatalog: ZaGearItem[] = FALLBACK_GEAR_ITEMS;
let activeSourceLabel = 'встроенный резерв (' + FALLBACK_GEAR_ITEMS.length + ')';

export function getActiveCatalog(): ZaGearItem[] {
  return activeCatalog;
}

export function getCatalogStatusText(): string {
  return activeSourceLabel;
}

export async function loadGearCatalog(
  storage: PluginStorageApi,
  forceRefresh = false,
): Promise<{ items: ZaGearItem[]; fromRemote: boolean }> {
  if (!forceRefresh) {
    const stored = await storage.get([KEY_ZA_CATALOG_CACHE]);
    const cached = stored[KEY_ZA_CATALOG_CACHE] as StoredCatalogPayload | undefined;
    if (
      cached &&
      Array.isArray(cached.items) &&
      cached.items.length >= 30 &&
      typeof cached.fetchedAt === 'number' &&
      Date.now() - cached.fetchedAt < CACHE_TTL_MS
    ) {
      activeCatalog = cached.items;
      activeSourceLabel = 'stalzone.wiki DB · ' + cached.items.length + ' предм.';
      return { items: activeCatalog, fromRemote: false };
    }
  }

  try {
    const resp = await fetch(STALZONE_LISTING_URL, { cache: forceRefresh ? 'no-store' : 'default' });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const json = await resp.json();
    const parsed = parseRawListing(json);
    if (parsed.length >= 30) {
      activeCatalog = parsed;
      activeSourceLabel = 'stalzone.wiki DB · ' + parsed.length + ' предм.';
      const payload: StoredCatalogPayload = { fetchedAt: Date.now(), items: parsed };
      await storage.set({ [KEY_ZA_CATALOG_CACHE]: payload });
      return { items: activeCatalog, fromRemote: true };
    }
  } catch {
    // fallback already active
  }
  return { items: activeCatalog, fromRemote: false };
}
