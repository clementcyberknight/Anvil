import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

import { V3_ASSET_GROUPS } from '@/constants/v3-asset-manifest';
import {
  BUILDING_SKIN_ATLAS_HEIGHT,
  BUILDING_SKIN_ATLAS_WIDTH,
  BUILDING_SKIN_FRAMES,
  BUILDING_SKIN_KEYS,
  BUILDING_SKIN_SUMMER_ATLAS_HEIGHT,
  BUILDING_SKIN_SUMMER_ATLAS_WIDTH,
  BUILDING_SKIN_SUMMER_FRAMES,
  isBuildingSkinKey,
  isTownHallSkinKey,
  isWatchtowerSkinKey,
  TOWN_HALL_SKIN_KEYS,
  WATCHTOWER_SKIN_KEYS,
} from '@/game/building-skin-atlas';
import {
  BUILDING_SKIN_CATALOG,
  CLASSIC_HERO_OUTFIT_KEYS,
  COSMETICS_STORAGE_KEY,
  type CosmeticKvStore,
  DEFAULT_EQUIPPED_COSMETICS,
  getNameplateBannerUrl,
  getNameplateCatalogItem,
  isCosmeticOwned,
  isNameplateKey,
  isV3HeroOutfitKey,
  loadEquippedCosmetics,
  NAMEPLATE_CATALOG,
  NAMEPLATE_KEYS,
  NAMEPLATE_URLS,
  parseEquippedCosmetics,
  saveEquippedCosmetics,
  subscribeEquippedCosmetics,
  TOWN_HALL_SKIN_CATALOG,
  V3_HERO_OUTFIT_CATALOG,
  V3_HERO_OUTFIT_KEYS,
  WATCHTOWER_SKIN_CATALOG,
} from '@/game/cosmetic-skins';
import {
  HERO_OUTFIT_ATLAS_HEIGHT,
  HERO_OUTFIT_ATLAS_WIDTH,
  HERO_OUTFIT_CELL_SIZE,
  HERO_OUTFIT_OPTIONS,
  HERO_OUTFIT_ROW,
  isHeroOutfitKey,
} from '@/game/hero-outfit-atlas';

const REPO_ROOT = path.resolve(import.meta.dir, '../..');

function createMemoryStore(initial?: Record<string, string>): CosmeticKvStore {
  const map = new Map<string, string>(
    initial !== undefined ? Object.entries(initial) : []
  );

  return {
    getString(key: string): string | undefined {
      return map.get(key);
    },
    set(key: string, value: string): void {
      map.set(key, value);
    },
  };
}

describe('Mobile Cosmetic Atlases & Skins', () => {
  test('1. Building skin atlases stay strictly <= 2048x2048 and match compiled WebPs', async () => {
    expect(BUILDING_SKIN_ATLAS_WIDTH).toBeLessThanOrEqual(2048);
    expect(BUILDING_SKIN_ATLAS_HEIGHT).toBeLessThanOrEqual(2048);
    expect(BUILDING_SKIN_SUMMER_ATLAS_WIDTH).toBeLessThanOrEqual(2048);
    expect(BUILDING_SKIN_SUMMER_ATLAS_HEIGHT).toBeLessThanOrEqual(2048);

    const winterPath = path.join(
      REPO_ROOT,
      'assets/game_asset/compiled/building-skins-atlas.webp'
    );

    const summerPath = path.join(
      REPO_ROOT,
      'assets/game_asset/compiled/building-skins-atlas-summer.webp'
    );

    expect(fs.existsSync(winterPath)).toBe(true);
    expect(fs.existsSync(summerPath)).toBe(true);

    const winterMeta = await sharp(winterPath).metadata();
    const summerMeta = await sharp(summerPath).metadata();

    expect(winterMeta.width).toBe(BUILDING_SKIN_ATLAS_WIDTH);
    expect(winterMeta.height).toBe(BUILDING_SKIN_ATLAS_HEIGHT);
    expect(summerMeta.width).toBe(BUILDING_SKIN_SUMMER_ATLAS_WIDTH);
    expect(summerMeta.height).toBe(BUILDING_SKIN_SUMMER_ATLAS_HEIGHT);
  });

  test('2. All 6 building skins have Winter/Summer parity, bounds, and exact anchors', () => {
    expect(TOWN_HALL_SKIN_KEYS).toEqual([
      'froststone_town_hall',
      'golden_bear_town_hall',
      'great_pine_lodge',
    ]);

    expect(WATCHTOWER_SKIN_KEYS).toEqual([
      'aurora_spire',
      'golden_watchtower',
      'pine_crown_watchtower',
    ]);

    expect(BUILDING_SKIN_KEYS.length).toBe(6);
    expect(BUILDING_SKIN_CATALOG.length).toBe(6);
    expect(TOWN_HALL_SKIN_CATALOG.length).toBe(3);
    expect(WATCHTOWER_SKIN_CATALOG.length).toBe(3);

    for (const key of TOWN_HALL_SKIN_KEYS) {
      expect(isTownHallSkinKey(key)).toBe(true);
      expect(isWatchtowerSkinKey(key)).toBe(false);
      expect(isBuildingSkinKey(key)).toBe(true);

      const wf = BUILDING_SKIN_FRAMES[key];
      const sf = BUILDING_SKIN_SUMMER_FRAMES[key];

      expect(wf.anchorX).toBe(0.5);
      expect(wf.anchorY).toBe(0.84);
      expect(wf.width).toBeLessThanOrEqual(310);
      expect(sf.anchorX).toBe(0.5);
      expect(sf.anchorY).toBe(0.84);
      expect(sf.width).toBeLessThanOrEqual(310);
    }

    for (const key of WATCHTOWER_SKIN_KEYS) {
      expect(isWatchtowerSkinKey(key)).toBe(true);
      expect(isTownHallSkinKey(key)).toBe(false);
      expect(isBuildingSkinKey(key)).toBe(true);

      const wf = BUILDING_SKIN_FRAMES[key];
      const sf = BUILDING_SKIN_SUMMER_FRAMES[key];

      expect(wf.anchorX).toBe(0.5);
      expect(wf.anchorY).toBe(0.88);
      expect(wf.width).toBeLessThanOrEqual(215);
      expect(sf.anchorX).toBe(0.5);
      expect(sf.anchorY).toBe(0.88);
      expect(sf.width).toBeLessThanOrEqual(215);
    }

    for (const [, f] of Object.entries(BUILDING_SKIN_FRAMES)) {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.x + f.width).toBeLessThanOrEqual(BUILDING_SKIN_ATLAS_WIDTH);
      expect(f.y + f.height).toBeLessThanOrEqual(BUILDING_SKIN_ATLAS_HEIGHT);
    }

    for (const [, f] of Object.entries(BUILDING_SKIN_SUMMER_FRAMES)) {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.x + f.width).toBeLessThanOrEqual(
        BUILDING_SKIN_SUMMER_ATLAS_WIDTH
      );
      expect(f.y + f.height).toBeLessThanOrEqual(
        BUILDING_SKIN_SUMMER_ATLAS_HEIGHT
      );
    }

    expect(isTownHallSkinKey('nonexistent')).toBe(false);
    expect(isWatchtowerSkinKey('golden_bear_town_hall')).toBe(false);
  });

  test('3. Hero outfit atlas exports all 10 outfits inside <= 2048x2048', async () => {
    expect(HERO_OUTFIT_ATLAS_WIDTH).toBe(1408);
    expect(HERO_OUTFIT_ATLAS_HEIGHT).toBe(880);
    expect(HERO_OUTFIT_ATLAS_WIDTH).toBeLessThanOrEqual(2048);
    expect(HERO_OUTFIT_ATLAS_HEIGHT).toBeLessThanOrEqual(2048);
    expect(HERO_OUTFIT_CELL_SIZE).toBe(88);
    expect(HERO_OUTFIT_OPTIONS.length).toBe(10);
    expect(V3_HERO_OUTFIT_KEYS.length).toBe(5);
    expect(V3_HERO_OUTFIT_CATALOG.length).toBe(5);
    expect(CLASSIC_HERO_OUTFIT_KEYS.length).toBe(5);

    const atlasPath = path.join(
      REPO_ROOT,
      'assets/villager-asset/compiled/hero-outfits-atlas.webp'
    );

    const meta = await sharp(atlasPath).metadata();

    expect(meta.width).toBe(HERO_OUTFIT_ATLAS_WIDTH);
    expect(meta.height).toBe(HERO_OUTFIT_ATLAS_HEIGHT);

    const expectedV3 = [
      'golden_sovereign_outfit',
      'frost_ranger_outfit',
      'hearth_keeper_outfit',
      'ice_delver_outfit',
      'alpine_councillor_outfit',
    ] as const;

    for (let i = 0; i < expectedV3.length; i += 1) {
      const key = expectedV3[i];

      expect(isHeroOutfitKey(key)).toBe(true);
      expect(isV3HeroOutfitKey(key)).toBe(true);
      expect<number>(HERO_OUTFIT_ROW[key]).toBe(5 + i);
      expect((HERO_OUTFIT_ROW[key] + 1) * HERO_OUTFIT_CELL_SIZE).toBeLessThanOrEqual(
        HERO_OUTFIT_ATLAS_HEIGHT
      );
    }

    expect(isV3HeroOutfitKey('explorer')).toBe(false);
    expect(isHeroOutfitKey('unknown_outfit')).toBe(false);
  });

  test('4. All 5 nameplates resolve to R2 URLs from v3-asset-manifest', () => {
    expect(NAMEPLATE_KEYS.length).toBe(5);
    expect(NAMEPLATE_CATALOG.length).toBe(5);

    for (const key of NAMEPLATE_KEYS) {
      expect(isNameplateKey(key)).toBe(true);

      const url = NAMEPLATE_URLS[key];
      const item = getNameplateCatalogItem(key);

      expect(url.startsWith('https://anvil-cdn.clement.win/')).toBe(true);
      expect(url.endsWith(`/${key}.png`)).toBe(true);
      expect(getNameplateBannerUrl(key)).toBe(url);
      expect(item?.previewUrl).toBe(V3_ASSET_GROUPS[key].thumbnailUrl);
    }

    expect(getNameplateCatalogItem(null)).toBeNull();
    expect(getNameplateBannerUrl(undefined)).toBeNull();
    expect(isNameplateKey('fake_plate')).toBe(false);
  });

  test('5. Ownership checks, persistence round-trip, and fallback behavior', () => {
    expect(isCosmeticOwned('explorer')).toBe(true);
    expect(isCosmeticOwned('crimson_dress')).toBe(true);
    expect(isCosmeticOwned('golden_bear_town_hall')).toBe(false);
    expect(
      isCosmeticOwned('golden_bear_town_hall', ['golden_bear_town_hall'])
    ).toBe(true);
    expect(
      isCosmeticOwned(
        'aurora_spire',
        new Set<string>(['aurora_spire', 'vip_gold_nameplate'])
      )
    ).toBe(true);

    // Null store & malformed JSON fall back safely to defaults
    expect(loadEquippedCosmetics(null)).toEqual(DEFAULT_EQUIPPED_COSMETICS);
    expect(parseEquippedCosmetics(undefined)).toEqual(
      DEFAULT_EQUIPPED_COSMETICS
    );
    expect(parseEquippedCosmetics('{bad-json')).toEqual(
      DEFAULT_EQUIPPED_COSMETICS
    );
    expect(
      parseEquippedCosmetics(
        JSON.stringify({
          townHallSkin: 'invalid_skin',
          watchtowerSkin: 'golden_bear_town_hall',
          heroOutfit: 'nonexistent',
          nameplate: 'fake',
        })
      )
    ).toEqual(DEFAULT_EQUIPPED_COSMETICS);

    const store = createMemoryStore();
    const events: string[] = [];

    const unsubscribe = subscribeEquippedCosmetics((next) => {
      events.push(next.heroOutfit);
    });

    const saved = saveEquippedCosmetics(
      {
        townHallSkin: 'golden_bear_town_hall',
        watchtowerSkin: 'aurora_spire',
        heroOutfit: 'golden_sovereign_outfit',
        nameplate: 'vip_gold_nameplate',
      },
      store
    );

    unsubscribe();

    expect(saved.townHallSkin).toBe('golden_bear_town_hall');
    expect(store.getString(COSMETICS_STORAGE_KEY)).toBeDefined();
    expect(loadEquippedCosmetics(store)).toEqual(saved);
    expect(events).toEqual(['golden_sovereign_outfit']);
  });
});
