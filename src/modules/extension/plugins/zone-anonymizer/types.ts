export type ZaItemRarity = 'RANK_MASTER' | 'RANK_LEGEND';

export type ZaItemCategory = 'armor' | 'weapon' | 'skin';

export type ZaItemSubcategory =
  | 'armor_combat'
  | 'armor_combined'
  | 'armor_scientist'
  | 'weapon_sniper'
  | 'weapon_heavy'
  | 'weapon_mg'
  | 'weapon_shotgun'
  | 'weapon_smg'
  | 'weapon_pistol'
  | 'weapon_melee'
  | 'weapon_rifle'
  | 'skin_arm'
  | 'skin_wpn'
  | 'skin_melee';

export interface ZaGearItem {
  id: string;
  name: string;
  rarity: ZaItemRarity;
  category: ZaItemCategory;
  subcategory: ZaItemSubcategory;
  iconPath: string;
}

export interface ZaFaction {
  id: string;
  name: string;
  accent: string;
  bgTop: string;
  bgBottom: string;
}

export interface ZaPersona {
  origName?: string;
  origKey: string;
  fakeName: string;
  faction: ZaFaction;
  avatarDataUrl: string;
  gear?: ZaGearItem;
  quote?: string;
}

export interface ZaSettings {
  enabled: boolean;
  replaceNames: boolean;
  replaceAvatars: boolean;
  showGearSignature: boolean;
  includeSkins: boolean;
}

export const DEFAULT_ZA_SETTINGS: ZaSettings = {
  enabled: true,
  replaceNames: true,
  replaceAvatars: true,
  showGearSignature: true,
  includeSkins: true,
};

export const KEY_ZA_SETTINGS = 'settings';
// Один сид на аккаунт пользователя: позывной и фракция одинаковы в ленте, теме и упоминаниях.
export const KEY_ZA_SEED = 'seed';
// Ключ прежних версий (сид на каждую тему). Удаляется при запуске модуля.
export const KEY_ZA_LEGACY_THREAD_SEEDS = 'threadSeeds';
export const KEY_ZA_CATALOG_CACHE = 'catalog_cache_v1';

export function normalizeZaSeed(raw: unknown): number {
  const value = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value) >>> 0;
}

export function normalizeZaSettings(raw: unknown): ZaSettings {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enabled: src.enabled !== false,
    replaceNames: src.replaceNames !== false,
    replaceAvatars: src.replaceAvatars !== false,
    showGearSignature: src.showGearSignature !== false,
    includeSkins: src.includeSkins !== false,
  };
}
