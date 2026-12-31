import {
  V3_ASSET_GROUPS,
  type V3AssetFileEntry,
} from '@/constants/v3-asset-manifest';
import {
  isTownHallSkinKey,
  isWatchtowerSkinKey,
  type TownHallSkinKey,
  type WatchtowerSkinKey,
} from '@/game/building-skin-atlas';
import {
  HERO_OUTFIT_OPTIONS,
  isHeroOutfitKey,
  type HeroOutfitKey,
} from '@/game/hero-outfit-atlas';

export const COSMETICS_STORAGE_KEY = 'cosmetics.v1.equipped' as const;

export type CosmeticTier = 'classic' | 'founder' | 'heirloom';

export type CosmeticSlot =
  | 'townHallSkin'
  | 'watchtowerSkin'
  | 'heroOutfit'
  | 'nameplate';

export type V3HeroOutfitKey =
  | 'golden_sovereign_outfit'
  | 'frost_ranger_outfit'
  | 'hearth_keeper_outfit'
  | 'ice_delver_outfit'
  | 'alpine_councillor_outfit';

export type NameplateKey =
  | 'vip_gold_nameplate'
  | 'hearthlight_nameplate'
  | 'frostpine_nameplate'
  | 'aurora_nameplate'
  | 'old_guard_nameplate';

export type CosmeticId =
  | TownHallSkinKey
  | WatchtowerSkinKey
  | V3HeroOutfitKey
  | NameplateKey;

export interface EquippedCosmetics {
  readonly townHallSkin: TownHallSkinKey | null;
  readonly watchtowerSkin: WatchtowerSkinKey | null;
  readonly heroOutfit: HeroOutfitKey;
  readonly nameplate: NameplateKey | null;
}

export const DEFAULT_EQUIPPED_COSMETICS: EquippedCosmetics = {
  townHallSkin: null,
  watchtowerSkin: null,
  heroOutfit: 'explorer',
  nameplate: null,
};

export interface CosmeticKvStore {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
}

export interface BuildingSkinCatalogItem {
  readonly id: TownHallSkinKey | WatchtowerSkinKey;
  readonly slot: 'townHallSkin' | 'watchtowerSkin';
  readonly label: string;
  readonly shortLabel: string;
  readonly tier: 'founder' | 'heirloom';
  readonly previewUrl: string;
  readonly cardUrl: string;
}

export interface HeroOutfitCatalogItem {
  readonly id: HeroOutfitKey;
  readonly slot: 'heroOutfit';
  readonly label: string;
  readonly shortLabel: string;
  readonly tier: CosmeticTier;
  readonly previewUrl: string | null;
  readonly cardUrl: string | null;
}

export interface NameplateCatalogItem {
  readonly id: NameplateKey;
  readonly slot: 'nameplate';
  readonly label: string;
  readonly shortLabel: string;
  readonly tier: 'founder' | 'heirloom';
  readonly bannerUrl: string;
  readonly previewUrl: string;
  readonly textColor: string;
  readonly textShadowColor: string;
}

export const V3_HERO_OUTFIT_KEYS: readonly V3HeroOutfitKey[] = [
  'golden_sovereign_outfit',
  'frost_ranger_outfit',
  'hearth_keeper_outfit',
  'ice_delver_outfit',
  'alpine_councillor_outfit',
];

export const CLASSIC_HERO_OUTFIT_KEYS: readonly HeroOutfitKey[] = [
  'explorer',
  'crimson_dress',
  'emerald_forester',
  'royal_gown',
  'highland_coat',
];

export const NAMEPLATE_KEYS: readonly NameplateKey[] = [
  'vip_gold_nameplate',
  'hearthlight_nameplate',
  'frostpine_nameplate',
  'aurora_nameplate',
  'old_guard_nameplate',
];

function findManifestFileUrl(
  files: readonly V3AssetFileEntry[],
  suffix: string,
  fallbackUrl: string
): string {
  for (let i = 0; i < files.length; i += 1) {
    if (files[i].key.endsWith(suffix)) {
      return files[i].url;
    }
  }

  return fallbackUrl;
}

export const TOWN_HALL_SKIN_CATALOG: readonly BuildingSkinCatalogItem[] = [
  {
    id: 'golden_bear_town_hall',
    slot: 'townHallSkin',
    label: 'Golden Bear Town Hall',
    shortLabel: 'Golden Bear',
    tier: 'founder',
    previewUrl: V3_ASSET_GROUPS.golden_bear_town_hall.thumbnailUrl,
    cardUrl: V3_ASSET_GROUPS.golden_bear_town_hall.cardUrl,
  },
  {
    id: 'froststone_town_hall',
    slot: 'townHallSkin',
    label: 'Froststone Town Hall',
    shortLabel: 'Froststone',
    tier: 'heirloom',
    previewUrl: V3_ASSET_GROUPS.froststone_town_hall.thumbnailUrl,
    cardUrl: V3_ASSET_GROUPS.froststone_town_hall.cardUrl,
  },
  {
    id: 'great_pine_lodge',
    slot: 'townHallSkin',
    label: 'Great Pine Lodge',
    shortLabel: 'Great Pine',
    tier: 'heirloom',
    previewUrl: V3_ASSET_GROUPS.great_pine_lodge.thumbnailUrl,
    cardUrl: V3_ASSET_GROUPS.great_pine_lodge.cardUrl,
  },
];

export const WATCHTOWER_SKIN_CATALOG: readonly BuildingSkinCatalogItem[] = [
  {
    id: 'golden_watchtower',
    slot: 'watchtowerSkin',
    label: 'Golden Watchtower',
    shortLabel: 'Golden',
    tier: 'founder',
    previewUrl: V3_ASSET_GROUPS.golden_watchtower.thumbnailUrl,
    cardUrl: V3_ASSET_GROUPS.golden_watchtower.cardUrl,
  },
  {
    id: 'aurora_spire',
    slot: 'watchtowerSkin',
    label: 'Aurora Spire',
    shortLabel: 'Aurora',
    tier: 'heirloom',
    previewUrl: V3_ASSET_GROUPS.aurora_spire.thumbnailUrl,
    cardUrl: V3_ASSET_GROUPS.aurora_spire.cardUrl,
  },
  {
    id: 'pine_crown_watchtower',
    slot: 'watchtowerSkin',
    label: 'Pine Crown Watchtower',
    shortLabel: 'Pine Crown',
    tier: 'heirloom',
    previewUrl: V3_ASSET_GROUPS.pine_crown_watchtower.thumbnailUrl,
    cardUrl: V3_ASSET_GROUPS.pine_crown_watchtower.cardUrl,
  },
];

export const BUILDING_SKIN_CATALOG: readonly BuildingSkinCatalogItem[] = [
  ...TOWN_HALL_SKIN_CATALOG,
  ...WATCHTOWER_SKIN_CATALOG,
];

export const V3_HERO_OUTFIT_CATALOG: readonly HeroOutfitCatalogItem[] = [
  {
    id: 'golden_sovereign_outfit',
    slot: 'heroOutfit',
    label: 'Golden Sovereign',
    shortLabel: 'Sovereign',
    tier: 'founder',
    previewUrl: V3_ASSET_GROUPS.golden_sovereign_outfit.thumbnailUrl,
    cardUrl: V3_ASSET_GROUPS.golden_sovereign_outfit.cardUrl,
  },
  {
    id: 'frost_ranger_outfit',
    slot: 'heroOutfit',
    label: 'Frost Ranger',
    shortLabel: 'Ranger',
    tier: 'heirloom',
    previewUrl: V3_ASSET_GROUPS.frost_ranger_outfit.thumbnailUrl,
    cardUrl: V3_ASSET_GROUPS.frost_ranger_outfit.cardUrl,
  },
  {
    id: 'hearth_keeper_outfit',
    slot: 'heroOutfit',
    label: 'Hearth Keeper',
    shortLabel: 'Keeper',
    tier: 'heirloom',
    previewUrl: V3_ASSET_GROUPS.hearth_keeper_outfit.thumbnailUrl,
    cardUrl: V3_ASSET_GROUPS.hearth_keeper_outfit.cardUrl,
  },
  {
    id: 'ice_delver_outfit',
    slot: 'heroOutfit',
    label: 'Ice Delver',
    shortLabel: 'Delver',
    tier: 'heirloom',
    previewUrl: V3_ASSET_GROUPS.ice_delver_outfit.thumbnailUrl,
    cardUrl: V3_ASSET_GROUPS.ice_delver_outfit.cardUrl,
  },
  {
    id: 'alpine_councillor_outfit',
    slot: 'heroOutfit',
    label: 'Alpine Councillor',
    shortLabel: 'Councillor',
    tier: 'heirloom',
    previewUrl: V3_ASSET_GROUPS.alpine_councillor_outfit.thumbnailUrl,
    cardUrl: V3_ASSET_GROUPS.alpine_councillor_outfit.cardUrl,
  },
];

export const ALL_HERO_OUTFIT_CATALOG: readonly HeroOutfitCatalogItem[] = (() => {
  const result: HeroOutfitCatalogItem[] = [];

  for (let i = 0; i < HERO_OUTFIT_OPTIONS.length; i += 1) {
    const opt = HERO_OUTFIT_OPTIONS[i];
    let v3Match: HeroOutfitCatalogItem | null = null;

    for (let j = 0; j < V3_HERO_OUTFIT_CATALOG.length; j += 1) {
      if (V3_HERO_OUTFIT_CATALOG[j].id === opt.id) {
        v3Match = V3_HERO_OUTFIT_CATALOG[j];
        break;
      }
    }

    if (v3Match !== null) {
      result.push(v3Match);
    } else {
      result.push({
        id: opt.id,
        slot: 'heroOutfit',
        label: opt.label,
        shortLabel: opt.shortLabel,
        tier: 'classic',
        previewUrl: null,
        cardUrl: null,
      });
    }
  }

  return result;
})();

export const NAMEPLATE_CATALOG: readonly NameplateCatalogItem[] = [
  {
    id: 'vip_gold_nameplate',
    slot: 'nameplate',
    label: 'VIP Gold Nameplate',
    shortLabel: 'VIP Gold',
    tier: 'founder',
    bannerUrl: findManifestFileUrl(
      V3_ASSET_GROUPS.vip_gold_nameplate.files,
      '/vip_gold_nameplate.png',
      V3_ASSET_GROUPS.vip_gold_nameplate.thumbnailUrl
    ),
    previewUrl: V3_ASSET_GROUPS.vip_gold_nameplate.thumbnailUrl,
    textColor: '#FFF9EC',
    textShadowColor: 'rgba(28, 16, 4, 0.92)',
  },
  {
    id: 'hearthlight_nameplate',
    slot: 'nameplate',
    label: 'Hearthlight Nameplate',
    shortLabel: 'Hearthlight',
    tier: 'heirloom',
    bannerUrl: findManifestFileUrl(
      V3_ASSET_GROUPS.hearthlight_nameplate.files,
      '/hearthlight_nameplate.png',
      V3_ASSET_GROUPS.hearthlight_nameplate.thumbnailUrl
    ),
    previewUrl: V3_ASSET_GROUPS.hearthlight_nameplate.thumbnailUrl,
    textColor: '#FFF9EC',
    textShadowColor: 'rgba(42, 18, 6, 0.92)',
  },
  {
    id: 'frostpine_nameplate',
    slot: 'nameplate',
    label: 'Frostpine Nameplate',
    shortLabel: 'Frostpine',
    tier: 'heirloom',
    bannerUrl: findManifestFileUrl(
      V3_ASSET_GROUPS.frostpine_nameplate.files,
      '/frostpine_nameplate.png',
      V3_ASSET_GROUPS.frostpine_nameplate.thumbnailUrl
    ),
    previewUrl: V3_ASSET_GROUPS.frostpine_nameplate.thumbnailUrl,
    textColor: '#F5FBFF',
    textShadowColor: 'rgba(8, 28, 24, 0.92)',
  },
  {
    id: 'aurora_nameplate',
    slot: 'nameplate',
    label: 'Aurora Nameplate',
    shortLabel: 'Aurora',
    tier: 'heirloom',
    bannerUrl: findManifestFileUrl(
      V3_ASSET_GROUPS.aurora_nameplate.files,
      '/aurora_nameplate.png',
      V3_ASSET_GROUPS.aurora_nameplate.thumbnailUrl
    ),
    previewUrl: V3_ASSET_GROUPS.aurora_nameplate.thumbnailUrl,
    textColor: '#F5FAFF',
    textShadowColor: 'rgba(12, 20, 44, 0.92)',
  },
  {
    id: 'old_guard_nameplate',
    slot: 'nameplate',
    label: 'Old Guard Nameplate',
    shortLabel: 'Old Guard',
    tier: 'heirloom',
    bannerUrl: findManifestFileUrl(
      V3_ASSET_GROUPS.old_guard_nameplate.files,
      '/old_guard_nameplate.png',
      V3_ASSET_GROUPS.old_guard_nameplate.thumbnailUrl
    ),
    previewUrl: V3_ASSET_GROUPS.old_guard_nameplate.thumbnailUrl,
    textColor: '#FFF8EB',
    textShadowColor: 'rgba(20, 14, 10, 0.92)',
  },
];

export const NAMEPLATE_BY_ID = {
  vip_gold_nameplate: NAMEPLATE_CATALOG[0],
  hearthlight_nameplate: NAMEPLATE_CATALOG[1],
  frostpine_nameplate: NAMEPLATE_CATALOG[2],
  aurora_nameplate: NAMEPLATE_CATALOG[3],
  old_guard_nameplate: NAMEPLATE_CATALOG[4],
} as const satisfies Record<NameplateKey, NameplateCatalogItem>;

export const NAMEPLATE_URLS = {
  vip_gold_nameplate: NAMEPLATE_BY_ID.vip_gold_nameplate.bannerUrl,
  hearthlight_nameplate: NAMEPLATE_BY_ID.hearthlight_nameplate.bannerUrl,
  frostpine_nameplate: NAMEPLATE_BY_ID.frostpine_nameplate.bannerUrl,
  aurora_nameplate: NAMEPLATE_BY_ID.aurora_nameplate.bannerUrl,
  old_guard_nameplate: NAMEPLATE_BY_ID.old_guard_nameplate.bannerUrl,
} as const satisfies Record<NameplateKey, string>;

export function isV3HeroOutfitKey(value: string): value is V3HeroOutfitKey {
  for (let i = 0; i < V3_HERO_OUTFIT_KEYS.length; i += 1) {
    if (V3_HERO_OUTFIT_KEYS[i] === value) {
      return true;
    }
  }

  return false;
}

export function isNameplateKey(value: string): value is NameplateKey {
  for (let i = 0; i < NAMEPLATE_KEYS.length; i += 1) {
    if (NAMEPLATE_KEYS[i] === value) {
      return true;
    }
  }

  return false;
}

export function isClassicHeroOutfitKey(value: string): value is HeroOutfitKey {
  for (let i = 0; i < CLASSIC_HERO_OUTFIT_KEYS.length; i += 1) {
    if (CLASSIC_HERO_OUTFIT_KEYS[i] === value) {
      return true;
    }
  }

  return false;
}

export function isCosmeticOwned(
  itemId: string,
  ownedCosmeticIds?: ReadonlySet<string> | readonly string[]
): boolean {
  if (isClassicHeroOutfitKey(itemId)) {
    return true;
  }

  if (ownedCosmeticIds === undefined) {
    return false;
  }

  if (Array.isArray(ownedCosmeticIds)) {
    for (let i = 0; i < ownedCosmeticIds.length; i += 1) {
      if (ownedCosmeticIds[i] === itemId) {
        return true;
      }
    }

    return false;
  }

  // SAFETY: ReadonlySet<string> is the only remaining branch of the union after Array.isArray.
  return (ownedCosmeticIds as ReadonlySet<string>).has(itemId);
}

export function getNameplateCatalogItem(
  key: NameplateKey | null | undefined
): NameplateCatalogItem | null {
  if (key === null || key === undefined) {
    return null;
  }

  return NAMEPLATE_BY_ID[key];
}

export function getNameplateBannerUrl(
  key: NameplateKey | null | undefined
): string | null {
  if (key === null || key === undefined) {
    return null;
  }

  return NAMEPLATE_URLS[key];
}

let defaultStore: CosmeticKvStore | null = null;
const changeListeners = new Set<(next: EquippedCosmetics) => void>();

export function registerCosmeticStore(store: CosmeticKvStore): void {
  defaultStore = store;
}

export function subscribeEquippedCosmetics(
  listener: (next: EquippedCosmetics) => void
): () => void {
  changeListeners.add(listener);

  return () => {
    changeListeners.delete(listener);
  };
}

interface StoredEquippedCosmeticsPayload {
  readonly townHallSkin?: string | null;
  readonly watchtowerSkin?: string | null;
  readonly heroOutfit?: string;
  readonly nameplate?: string | null;
}

export function parseEquippedCosmetics(
  raw: string | undefined
): EquippedCosmetics {
  if (raw === undefined || raw.length === 0) {
    return DEFAULT_EQUIPPED_COSMETICS;
  }

  try {
    // SAFETY: COSMETICS_STORAGE_KEY is exclusively serialized by serializeEquippedCosmetics; every field is strictly validated below.
    const parsed = JSON.parse(raw) as StoredEquippedCosmeticsPayload | null;

    if (parsed === null) {
      return DEFAULT_EQUIPPED_COSMETICS;
    }

    const townHallSkin =
      parsed.townHallSkin !== undefined &&
      parsed.townHallSkin !== null &&
      isTownHallSkinKey(parsed.townHallSkin)
        ? parsed.townHallSkin
        : null;

    const watchtowerSkin =
      parsed.watchtowerSkin !== undefined &&
      parsed.watchtowerSkin !== null &&
      isWatchtowerSkinKey(parsed.watchtowerSkin)
        ? parsed.watchtowerSkin
        : null;

    const heroOutfit =
      parsed.heroOutfit !== undefined && isHeroOutfitKey(parsed.heroOutfit)
        ? parsed.heroOutfit
        : 'explorer';

    const nameplate =
      parsed.nameplate !== undefined &&
      parsed.nameplate !== null &&
      isNameplateKey(parsed.nameplate)
        ? parsed.nameplate
        : null;

    return {
      townHallSkin,
      watchtowerSkin,
      heroOutfit,
      nameplate,
    };
  } catch {
    return DEFAULT_EQUIPPED_COSMETICS;
  }
}

export function serializeEquippedCosmetics(next: EquippedCosmetics): string {
  return JSON.stringify({
    townHallSkin: next.townHallSkin,
    watchtowerSkin: next.watchtowerSkin,
    heroOutfit: next.heroOutfit,
    nameplate: next.nameplate,
  });
}

export function loadEquippedCosmetics(
  store: CosmeticKvStore | null = defaultStore
): EquippedCosmetics {
  if (store === null) {
    return DEFAULT_EQUIPPED_COSMETICS;
  }

  return parseEquippedCosmetics(store.getString(COSMETICS_STORAGE_KEY));
}

export function saveEquippedCosmetics(
  next: EquippedCosmetics,
  store: CosmeticKvStore | null = defaultStore
): EquippedCosmetics {
  const normalized = parseEquippedCosmetics(serializeEquippedCosmetics(next));

  if (store !== null) {
    store.set(COSMETICS_STORAGE_KEY, serializeEquippedCosmetics(normalized));
  }

  for (const listener of changeListeners) {
    listener(normalized);
  }

  return normalized;
}
