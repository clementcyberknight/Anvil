// Auto-generated & maintained world geometry for the 5,600-block 800s Alpine Valley.

export type DynamicPatchKind = "PATH" | "PLANTING";

export type TownBuildingSpriteKey =
  | "townHall"
  | "policeStation"
  | "hospital"
  | "outlawHideout"
  | "bank"
  | "blacksmith"
  | "minehead"
  | "tradePost"
  | "yetiLodge"
  | "cottage"
  | "bakery"
  | "windmill"
  | "sawmill"
  | "builderShop"
  | "yakBarn"
  | "cheeseCellar"
  | "fishingPier"
  | "smokehouse"
  | "greenhouse"
  | "livestockRanch"
  | "hotel"
  | "guardWatchtower"
  | "snowballCatapult"
  | "iceTrap"
  | "barracks"
  | "altarFrost"
  | "altarHearth"
  | "altarPine";

export interface ValleyZoneRect {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ValleyLakeZone extends ValleyZoneRect {
  readonly tileX: number;
  readonly tileY: number;
  readonly tileW: number;
  readonly tileH: number;
}

export type BuildingFacing = 0 | 1 | 2 | 3;

export interface ValleyBuildingPlacement {
  readonly id: string;
  readonly spriteKey: TownBuildingSpriteKey;
  readonly blockX: number;
  readonly blockY: number;
  readonly drawWidth: number;
  readonly facing?: BuildingFacing;
}

export interface StoredValleyBuilding {
  readonly id: string;
  readonly spriteKey: TownBuildingSpriteKey;
  readonly blockX: number;
  readonly blockY: number;
  readonly drawWidth: number;
  readonly facing: BuildingFacing;
  readonly constructionStartedAtMs?: number | null;
  readonly constructionCompletedAtMs?: number | null;
  readonly level?: number;
  readonly pendingUpgradeLevel?: number | null;
  readonly upgradeCompleteAtMs?: number | null;
}

export function getBuildingConstructionProgress(
  building: StoredValleyBuilding,
  nowMs: number,
): number {
  const completedAt = building.constructionCompletedAtMs;

  if (completedAt === undefined || completedAt === null || nowMs >= completedAt) {
    return 1;
  }

  const startedAt = building.constructionStartedAtMs ?? completedAt - 15_000;

  if (completedAt <= startedAt) {
    return 1;
  }

  return Math.max(0, Math.min(1, (nowMs - startedAt) / (completedAt - startedAt)));
}

export interface BuildingFootprint {
  readonly widthTiles: number;
  readonly heightTiles: number;
}

export interface BuildingTileBounds {
  readonly minTx: number;
  readonly maxTx: number;
  readonly minTy: number;
  readonly maxTy: number;
}

export interface TilePoint {
  readonly tileX: number;
  readonly tileY: number;
}

/**
 * Tiered building tile footprints on the 84x84px tile grid:
 * - 3x3 (9 tiles): Citizen Cottages & cozy shops (leaves walkable side alleys)
 * - 4x4 (16 tiles): Workshops, mills, piers & civic landmarks
 */
export const VALLEY_BUILDING_FOOTPRINTS = {
  townHall: { widthTiles: 4, heightTiles: 4 },
  policeStation: { widthTiles: 4, heightTiles: 4 },
  hospital: { widthTiles: 4, heightTiles: 4 },
  outlawHideout: { widthTiles: 3, heightTiles: 3 },
  bank: { widthTiles: 4, heightTiles: 4 },
  blacksmith: { widthTiles: 4, heightTiles: 4 },
  minehead: { widthTiles: 4, heightTiles: 4 },
  tradePost: { widthTiles: 4, heightTiles: 4 },
  yetiLodge: { widthTiles: 4, heightTiles: 4 },
  cottage: { widthTiles: 3, heightTiles: 3 },
  bakery: { widthTiles: 3, heightTiles: 3 },
  windmill: { widthTiles: 4, heightTiles: 4 },
  sawmill: { widthTiles: 4, heightTiles: 4 },
  builderShop: { widthTiles: 3, heightTiles: 3 },
  yakBarn: { widthTiles: 4, heightTiles: 4 },
  cheeseCellar: { widthTiles: 3, heightTiles: 3 },
  fishingPier: { widthTiles: 4, heightTiles: 4 },
  smokehouse: { widthTiles: 3, heightTiles: 3 },
  greenhouse: { widthTiles: 4, heightTiles: 4 },
  livestockRanch: { widthTiles: 4, heightTiles: 4 },
  hotel: { widthTiles: 4, heightTiles: 4 },
  guardWatchtower: { widthTiles: 2, heightTiles: 2 },
  snowballCatapult: { widthTiles: 2, heightTiles: 2 },
  iceTrap: { widthTiles: 2, heightTiles: 2 },
  barracks: { widthTiles: 4, heightTiles: 3 },
  altarFrost: { widthTiles: 3, heightTiles: 3 },
  altarHearth: { widthTiles: 3, heightTiles: 3 },
  altarPine: { widthTiles: 3, heightTiles: 3 },
} as const satisfies Record<TownBuildingSpriteKey, BuildingFootprint>;

export const VALLEY_BUILDING_LABELS = {
  townHall: 'Town Hall',
  policeStation: 'Town Police Station',
  hospital: 'Town Hospital',
  outlawHideout: 'Outlaw Hideout',
  bank: 'Town Bank & Treasury',
  blacksmith: 'Yeti Blacksmith',
  minehead: 'Echo Cave Minehead',
  tradePost: 'Market Trade Post',
  yetiLodge: 'Yeti Lodge',
  cottage: 'Citizen Cottage',
  bakery: 'Cozy Bakery',
  windmill: 'Windmill Cottage',
  sawmill: 'Cozy Sawmill',
  builderShop: 'Builder Workshop',
  yakBarn: 'Yak Barn',
  cheeseCellar: 'Alpine Cheese Cellar',
  fishingPier: 'Lakeside Fishing Pier',
  smokehouse: 'Medieval Smokehouse',
  greenhouse: 'Sun Glass Greenhouse',
  livestockRanch: 'Alpine Livestock Homestead',
  hotel: "Alpine Travelers' Inn",
  guardWatchtower: 'Garrison Watchtower',
  snowballCatapult: 'Snowball Catapult',
  iceTrap: 'Frost Ice Trap',
  barracks: 'Watch Barracks',
  altarFrost: 'Frost Rime Altar',
  altarHearth: 'Hearthfire Sun Altar',
  altarPine: 'Whispering Pine Altar',
} as const satisfies Record<TownBuildingSpriteKey, string>;

export const VALLEY_BUILDING_DRAW_WIDTHS = {
  townHall: 382,
  policeStation: 344,
  hospital: 336,
  outlawHideout: 312,
  bank: 356,
  blacksmith: 348,
  minehead: 348,
  tradePost: 344,
  yetiLodge: 340,
  cottage: 306,
  bakery: 330,
  windmill: 320,
  sawmill: 342,
  builderShop: 336,
  yakBarn: 350,
  cheeseCellar: 318,
  fishingPier: 352,
  smokehouse: 330,
  greenhouse: 348,
  livestockRanch: 356,
  hotel: 336,
  guardWatchtower: 210,
  snowballCatapult: 220,
  iceTrap: 168,
  barracks: 330,
  altarFrost: 248,
  altarHearth: 248,
  altarPine: 248,
} as const satisfies Record<TownBuildingSpriteKey, number>;

export function getDefaultBuildingDrawWidth(
  spriteKey: TownBuildingSpriteKey,
): number {
  return VALLEY_BUILDING_DRAW_WIDTHS[spriteKey];
}

export interface ValleyStreetSegment {
  readonly id: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly width: number;
}

export type ValleyPropSpriteKey = "stoneWell" | "streetLantern" | "signpost";

export interface ValleyPropPlacement {
  readonly id: string;
  readonly spriteKey: ValleyPropSpriteKey;
  readonly blockX: number;
  readonly blockY: number;
  readonly drawWidth: number;
  readonly glowRadius?: number;
}

export interface ValleyStreetProp {
  readonly id: string;
  readonly spriteKey: ValleyPropSpriteKey;
  readonly x: number;
  readonly y: number;
  readonly drawWidth: number;
  readonly glowRadius?: number;
}

export type BuildingPlanningCategory =
  | "DEFENSE"
  | "CIVIC_WORKSHOP"
  | "RESIDENTIAL"
  | "LAKEFRONT";

export function isBuildingDefenseSpriteKey(
  spriteKey: TownBuildingSpriteKey,
): boolean {
  return (
    spriteKey === "guardWatchtower" ||
    spriteKey === "snowballCatapult" ||
    spriteKey === "iceTrap" ||
    spriteKey === "barracks"
  );
}

export function getBuildingPlanningCategory(
  spriteKey: TownBuildingSpriteKey,
): BuildingPlanningCategory {
  if (isBuildingDefenseSpriteKey(spriteKey)) {
    return "DEFENSE";
  }

  if (spriteKey === "fishingPier" || spriteKey === "smokehouse") {
    return "LAKEFRONT";
  }

  if (
    spriteKey === "cottage" ||
    spriteKey === "yetiLodge" ||
    spriteKey === "hotel"
  ) {
    return "RESIDENTIAL";
  }

  return "CIVIC_WORKSHOP";
}

export interface ValleyPlantedTree {
  readonly id: string;
  readonly tileX: number;
  readonly tileY: number;
  readonly plantedAtMs: number;
  readonly matureAtMs: number;
}

/**
 * 200x Scale Strict 4x4 Grid-Per-Block Architecture:
 * - Every Land Block is strictly a 4x4 grid of 84x84px tiles (336x336px per block).
 * - Playable Town = 56 blocks wide x 100 blocks tall = 5,600 blocks (89,600 tiles).
 * - Framed by a 3-block (1008px) Pine Forest perimeter on all 4 sides.
 * - Viewport-culled renderer draws ONLY visible screen + 5 blocks buffer on all sides.
 */
export const BLOCK_GRID_SIZE = 4;
export const VALLEY_TILE_PX = 84;
export const VALLEY_BLOCK_PX = 336;
export const VALLEY_BLOCK_COLS = 56;
export const VALLEY_BLOCK_ROWS = 100;
export const VALLEY_TILE_COLS = 224;
export const VALLEY_TILE_ROWS = 400;
export const VALLEY_BORDER_BLOCKS = 3;
export const VALLEY_CULL_BUFFER_BLOCKS = 5;

export const VALLEY_BORDER_X = 1008;
export const VALLEY_BORDER_Y = 1008;
export const VALLEY_WORLD_WIDTH = 20832;
export const VALLEY_WORLD_HEIGHT = 35616;

// Starting focus centered right on the bustling 800s Town Square & Fishing Lake
export const VALLEY_SPAWN_FOCUS_X = VALLEY_BORDER_X + 27.5 * VALLEY_BLOCK_PX;
export const VALLEY_SPAWN_FOCUS_Y = VALLEY_BORDER_Y + 49.6 * VALLEY_BLOCK_PX;

export const VALLEY_TREE_GROW_MS = 12_000;
export const VALLEY_TREE_STAGE_THRESHOLDS: readonly number[] = [0.3, 0.65, 1];

export const VALLEY_PLAYABLE_BOUNDS: ValleyZoneRect = {
  id: "playable_valley",
  x: VALLEY_BORDER_X,
  y: VALLEY_BORDER_Y,
  width: VALLEY_BLOCK_COLS * VALLEY_BLOCK_PX,
  height: VALLEY_BLOCK_ROWS * VALLEY_BLOCK_PX,
};

export const VALLEY_LAKE_ZONE: ValleyLakeZone = {
  id: "fishing_lake",
  tileX: 108,
  tileY: 192,
  tileW: 8,
  tileH: 4,
  x: 10118,
  y: 17136,
  width: 596,
  height: 336,
};

/**
 * Full 800s Alpine Village Layout arranged naturally around the Fishing Lake & Town Plaza.
 * Sorted back-to-front by blockY so 2.5D roofs overlap cleanly.
 */
export const VALLEY_STARTER_BUILDINGS: readonly ValleyBuildingPlacement[] = [
  // Row 46: Civic Crown (Hospital, Minehead, Town Hall, Bank Treasury & Police Station)
  {
    id: "bld_hospital",
    spriteKey: "hospital",
    blockX: 25,
    blockY: 46,
    drawWidth: 336,
  },
  {
    id: "bld_minehead",
    spriteKey: "minehead",
    blockX: 26,
    blockY: 46,
    drawWidth: 348,
  },
  {
    id: "bld_town_hall",
    spriteKey: "townHall",
    blockX: 27,
    blockY: 46,
    drawWidth: 382,
  },
  { id: "bld_bank", spriteKey: "bank", blockX: 28, blockY: 46, drawWidth: 356 },
  {
    id: "bld_police_station",
    spriteKey: "policeStation",
    blockX: 29,
    blockY: 46,
    drawWidth: 344,
  },

  // Row 47: Shady Forest Edge Hideout & North-West Residential Edge
  {
    id: "bld_outlaw_hideout",
    spriteKey: "outlawHideout",
    blockX: 24,
    blockY: 47,
    drawWidth: 312,
  },
  {
    id: "bld_cottage_nw",
    spriteKey: "cottage",
    blockX: 25,
    blockY: 47,
    drawWidth: 306,
  },

  // Row 48: Timber & Lakefront Row (Sawmill on West, Fishing Pier anchored on East shore)
  {
    id: "bld_sawmill",
    spriteKey: "sawmill",
    blockX: 25,
    blockY: 48,
    drawWidth: 342,
  },
  {
    id: "bld_fishing_pier",
    spriteKey: "fishingPier",
    blockX: 29,
    blockY: 48,
    drawWidth: 352,
  },

  // Row 49: Main Street North (Builder, Windmill, Trade Post, Cozy Bakery, Smokehouse)
  {
    id: "bld_builder",
    spriteKey: "builderShop",
    blockX: 25,
    blockY: 49,
    drawWidth: 336,
  },
  {
    id: "bld_windmill",
    spriteKey: "windmill",
    blockX: 26,
    blockY: 49,
    drawWidth: 320,
  },
  {
    id: "bld_trade_post",
    spriteKey: "tradePost",
    blockX: 27,
    blockY: 49,
    drawWidth: 344,
  },
  {
    id: "bld_bakery",
    spriteKey: "bakery",
    blockX: 28,
    blockY: 49,
    drawWidth: 330,
  },
  {
    id: "bld_smokehouse",
    spriteKey: "smokehouse",
    blockX: 29,
    blockY: 49,
    drawWidth: 330,
  },

  // Row 50: Sun Glass Greenhouse (West) & East Village Cottage (Central Row 50 stays open as Main Village Street & Plaza)
  {
    id: "bld_greenhouse",
    spriteKey: "greenhouse",
    blockX: 24,
    blockY: 50,
    drawWidth: 348,
  },
  {
    id: "bld_cottage_east",
    spriteKey: "cottage",
    blockX: 30,
    blockY: 50,
    drawWidth: 306,
  },

  // Row 51: South Craft, Home & Ranch Row (Cottage, Blacksmith, Yeti Lodge, Cheese Cellar, Yak Barn)
  {
    id: "bld_cottage_sw",
    spriteKey: "cottage",
    blockX: 25,
    blockY: 51,
    drawWidth: 306,
  },
  {
    id: "bld_blacksmith",
    spriteKey: "blacksmith",
    blockX: 26,
    blockY: 51,
    drawWidth: 348,
  },
  {
    id: "bld_yeti_lodge",
    spriteKey: "yetiLodge",
    blockX: 27,
    blockY: 51,
    drawWidth: 340,
  },
  {
    id: "bld_cheese_cellar",
    spriteKey: "cheeseCellar",
    blockX: 28,
    blockY: 51,
    drawWidth: 318,
  },
  {
    id: "bld_yak_barn",
    spriteKey: "yakBarn",
    blockX: 29,
    blockY: 51,
    drawWidth: 350,
  },
  {
    id: "bld_livestock_ranch",
    spriteKey: "livestockRanch",
    blockX: 30,
    blockY: 51,
    drawWidth: 356,
  },
  // Sacred Religion Altars (open non-overlapping outskirts around town)
  {
    id: "bld_altar_frost",
    spriteKey: "altarFrost",
    blockX: 24,
    blockY: 46,
    drawWidth: 248,
  },
  {
    id: "bld_altar_hearth",
    spriteKey: "altarHearth",
    blockX: 30,
    blockY: 46,
    drawWidth: 248,
  },
  {
    id: "bld_altar_pine",
    spriteKey: "altarPine",
    blockX: 24,
    blockY: 51,
    drawWidth: 248,
  },
];

function blockCenterX(blockX: number): number {
  return VALLEY_BORDER_X + (blockX + 0.5) * VALLEY_BLOCK_PX;
}

function blockCenterY(blockY: number): number {
  return VALLEY_BORDER_Y + (blockY + 0.5) * VALLEY_BLOCK_PX;
}

/**
 * Connected 800s Village Street Network linking every shop, home, dock, and civic landmark.
 */
export const VALLEY_STREET_SEGMENTS: readonly ValleyStreetSegment[] = [
  // Main East-West Village Boulevard across Row 50
  {
    id: "street_main_ew",
    x1: blockCenterX(24.7),
    y1: blockCenterY(50),
    x2: blockCenterX(30.1),
    y2: blockCenterY(50),
    width: 112,
  },
  // North Civic Avenue (Town Hall & Bank down to Lakefront Promenade)
  {
    id: "street_civic_ns",
    x1: blockCenterX(27.5),
    y1: blockCenterY(46.8),
    x2: blockCenterX(27.5),
    y2: blockCenterY(47.6),
    width: 104,
  },
  // Lakefront Promenade running across Row 47 (above lake)
  {
    id: "street_lake_north",
    x1: blockCenterX(25.5),
    y1: blockCenterY(47.4),
    x2: blockCenterX(29.3),
    y2: blockCenterY(47.4),
    width: 84,
  },
  // West Artisan Lane (Sawmill -> Builder -> Windmill -> Blacksmith)
  {
    id: "street_west_lane",
    x1: blockCenterX(25.9),
    y1: blockCenterY(47.4),
    x2: blockCenterX(25.9),
    y2: blockCenterY(51.4),
    width: 86,
  },
  // East Harbor & Ranch Lane (Fishing Pier -> Smokehouse -> Yak Barn)
  {
    id: "street_east_lane",
    x1: blockCenterX(29.0),
    y1: blockCenterY(47.4),
    x2: blockCenterX(29.0),
    y2: blockCenterY(51.4),
    width: 86,
  },
  // South Village Farm Road extending south from Central Plaza into open farmland
  {
    id: "street_south_farm",
    x1: blockCenterX(27.5),
    y1: blockCenterY(50),
    x2: blockCenterX(27.5),
    y2: blockCenterY(53.2),
    width: 96,
  },
];

export const VALLEY_PLAZA_CENTER = {
  x: blockCenterX(27.5),
  y: blockCenterY(50),
  rx: 155,
  ry: 118,
} as const;

export const DEFAULT_VALLEY_PROPS: readonly ValleyPropPlacement[] = [
  // Town Plaza Centerpiece Well (movable prop)
  {
    id: "prop_plaza_well",
    spriteKey: "stoneWell",
    blockX: 27.5,
    blockY: 50.02,
    drawWidth: 164,
  },
  // 8 Glowing Street Lanterns framing the Plaza, Civic Row, & Craft Lanes
  {
    id: "lamp_plaza_nw",
    spriteKey: "streetLantern",
    blockX: 26.74,
    blockY: 49.78,
    drawWidth: 56,
    glowRadius: 54,
  },
  {
    id: "lamp_plaza_ne",
    spriteKey: "streetLantern",
    blockX: 28.26,
    blockY: 49.78,
    drawWidth: 56,
    glowRadius: 54,
  },
  {
    id: "lamp_plaza_sw",
    spriteKey: "streetLantern",
    blockX: 26.74,
    blockY: 50.34,
    drawWidth: 56,
    glowRadius: 54,
  },
  {
    id: "lamp_plaza_se",
    spriteKey: "streetLantern",
    blockX: 28.26,
    blockY: 50.34,
    drawWidth: 56,
    glowRadius: 54,
  },
  {
    id: "lamp_west_craft",
    spriteKey: "streetLantern",
    blockX: 25.68,
    blockY: 48.92,
    drawWidth: 54,
    glowRadius: 50,
  },
  {
    id: "lamp_east_harbor",
    spriteKey: "streetLantern",
    blockX: 29.24,
    blockY: 48.92,
    drawWidth: 54,
    glowRadius: 50,
  },
  {
    id: "lamp_civic_promenade",
    spriteKey: "streetLantern",
    blockX: 27.5,
    blockY: 47.24,
    drawWidth: 56,
    glowRadius: 54,
  },
  {
    id: "lamp_south_farm_gate",
    spriteKey: "streetLantern",
    blockX: 27.84,
    blockY: 52.2,
    drawWidth: 54,
    glowRadius: 50,
  },
  // 3 Wooden Crossroads Signposts with Barrels & Crates
  {
    id: "sign_plaza_south",
    spriteKey: "signpost",
    blockX: 27.08,
    blockY: 50.56,
    drawWidth: 88,
  },
  {
    id: "sign_west_junction",
    spriteKey: "signpost",
    blockX: 25.54,
    blockY: 50.32,
    drawWidth: 86,
  },
  {
    id: "sign_east_junction",
    spriteKey: "signpost",
    blockX: 29.42,
    blockY: 50.32,
    drawWidth: 86,
  },
];

/**
 * Hand-placed 800s street realism props derived from DEFAULT_VALLEY_PROPS.
 */
export const VALLEY_STREET_PROPS: readonly ValleyStreetProp[] =
  DEFAULT_VALLEY_PROPS.map((prop) => ({
    id: prop.id,
    spriteKey: prop.spriteKey,
    x: blockCenterX(prop.blockX),
    y: blockCenterY(prop.blockY),
    drawWidth: prop.drawWidth,
    glowRadius: prop.glowRadius,
  }));

interface StarterTreeSeed {
  readonly tileX: number;
  readonly tileY: number;
  readonly growthRatio: number;
}

// Scenic starter pine trees framing the 800s village (mix of Mature, Young & Growing Saplings)
const STARTER_VALLEY_TREES: readonly StarterTreeSeed[] = [
  // North Pine Ridge
  { tileX: 94, tileY: 183, growthRatio: 1 },
  { tileX: 105, tileY: 183, growthRatio: 1 },
  { tileX: 112, tileY: 181, growthRatio: 1 },
  { tileX: 117, tileY: 184, growthRatio: 0.72 },
  { tileX: 124, tileY: 186, growthRatio: 1 },
  { tileX: 101, tileY: 179, growthRatio: 1 },
  { tileX: 125, tileY: 183, growthRatio: 0.55 },
  // West Snow-Pine Grove
  { tileX: 97, tileY: 193, growthRatio: 0.85 },
  { tileX: 93, tileY: 190, growthRatio: 1 },
  { tileX: 92, tileY: 197, growthRatio: 1 },
  { tileX: 96, tileY: 201, growthRatio: 1 },
  { tileX: 91, tileY: 205, growthRatio: 1 },
  { tileX: 97, tileY: 209, growthRatio: 1 },
  { tileX: 94, tileY: 214, growthRatio: 0.6 },
  // East Snow-Pine Grove
  { tileX: 123, tileY: 195, growthRatio: 1 },
  { tileX: 128, tileY: 191, growthRatio: 1 },
  { tileX: 129, tileY: 198, growthRatio: 1 },
  { tileX: 125, tileY: 203, growthRatio: 0.45 },
  { tileX: 130, tileY: 206, growthRatio: 1 },
  { tileX: 123, tileY: 212, growthRatio: 0.7 },
  { tileX: 128, tileY: 214, growthRatio: 1 },
  // South Meadow & Timberline
  { tileX: 102, tileY: 211, growthRatio: 0.25 },
  { tileX: 107, tileY: 214, growthRatio: 0.2 },
  { tileX: 114, tileY: 214, growthRatio: 0.55 },
  { tileX: 119, tileY: 210, growthRatio: 1 },
  { tileX: 100, tileY: 218, growthRatio: 1 },
  { tileX: 110, tileY: 219, growthRatio: 1 },
  { tileX: 120, tileY: 218, growthRatio: 1 },
];

export function createStarterValleyTrees(nowMs: number): ValleyPlantedTree[] {
  const trees: ValleyPlantedTree[] = [];

  const starterBounds = VALLEY_STARTER_BUILDINGS.map((b) =>
    getBuildingTileBounds(b),
  );

  for (let i = 0; i < STARTER_VALLEY_TREES.length; i += 1) {
    const seed = STARTER_VALLEY_TREES[i];
    let overlapsBuilding = false;

    for (let j = 0; j < starterBounds.length; j += 1) {
      const box = starterBounds[j];

      if (
        seed.tileX >= box.minTx &&
        seed.tileX <= box.maxTx &&
        seed.tileY >= box.minTy &&
        seed.tileY <= box.maxTy
      ) {
        overlapsBuilding = true;
        break;
      }
    }

    if (overlapsBuilding) {
      continue;
    }

    const elapsed = Math.round(VALLEY_TREE_GROW_MS * seed.growthRatio);
    const plantedAtMs = nowMs - elapsed;

    trees.push({
      id: `vtree_${seed.tileX}_${seed.tileY}`,
      tileX: seed.tileX,
      tileY: seed.tileY,
      plantedAtMs,
      matureAtMs: plantedAtMs + VALLEY_TREE_GROW_MS,
    });
  }

  return trees;
}

export function getTreeGrowthProgress(
  tree: ValleyPlantedTree,
  nowMs: number,
): number {
  const span = tree.matureAtMs - tree.plantedAtMs;

  if (span <= 0) {
    return 1;
  }

  const ratio = (nowMs - tree.plantedAtMs) / span;

  if (ratio <= 0) {
    return 0;
  }

  if (ratio >= 1) {
    return 1;
  }

  return ratio;
}

export function computeNextValleyTreeWakeupMs(
  trees: readonly ValleyPlantedTree[],
  nowMs: number,
): number | null {
  let earliestMs: number | null = null;

  for (let i = 0; i < trees.length; i += 1) {
    const t = trees[i];

    if (nowMs >= t.matureAtMs) {
      continue;
    }

    const span = t.matureAtMs - t.plantedAtMs;

    for (let s = 0; s < VALLEY_TREE_STAGE_THRESHOLDS.length; s += 1) {
      const targetMs =
        t.plantedAtMs + Math.ceil(span * VALLEY_TREE_STAGE_THRESHOLDS[s]);

      if (targetMs > nowMs && (earliestMs === null || targetMs < earliestMs)) {
        earliestMs = targetMs;
      }
    }
  }

  return earliestMs;
}

export function isLakeTile(tx: number, ty: number): boolean {
  return (
    tx >= VALLEY_LAKE_ZONE.tileX &&
    tx < VALLEY_LAKE_ZONE.tileX + VALLEY_LAKE_ZONE.tileW &&
    ty >= VALLEY_LAKE_ZONE.tileY &&
    ty < VALLEY_LAKE_ZONE.tileY + VALLEY_LAKE_ZONE.tileH
  );
}

export function isBlockOverlappingLake(
  blockX: number,
  blockY: number,
): boolean {
  const blockMinX = VALLEY_BORDER_X + blockX * VALLEY_BLOCK_PX;
  const blockMaxX = blockMinX + VALLEY_BLOCK_PX;
  const blockMinY = VALLEY_BORDER_Y + blockY * VALLEY_BLOCK_PX;
  const blockMaxY = blockMinY + VALLEY_BLOCK_PX;

  const lakeMinX = VALLEY_LAKE_ZONE.x;
  const lakeMaxX = VALLEY_LAKE_ZONE.x + VALLEY_LAKE_ZONE.width;
  const lakeMinY = VALLEY_LAKE_ZONE.y;
  const lakeMaxY = VALLEY_LAKE_ZONE.y + VALLEY_LAKE_ZONE.height;

  return (
    blockMinX < lakeMaxX &&
    blockMaxX > lakeMinX &&
    blockMinY < lakeMaxY &&
    blockMaxY > lakeMinY
  );
}

const BUILDING_BOUNDS_CACHE = new WeakMap<
  Pick<ValleyBuildingPlacement, 'spriteKey' | 'blockX' | 'blockY'>,
  BuildingTileBounds
>();

export function getBuildingTileBounds(
  bld: Pick<ValleyBuildingPlacement, 'spriteKey' | 'blockX' | 'blockY'>
): BuildingTileBounds {
  const cached = BUILDING_BOUNDS_CACHE.get(bld);

  if (cached !== undefined) {
    return cached;
  }

  const fp = VALLEY_BUILDING_FOOTPRINTS[bld.spriteKey];
  const padX = Math.floor((BLOCK_GRID_SIZE - fp.widthTiles) / 2);
  const padY = BLOCK_GRID_SIZE - fp.heightTiles;
  const minTx = bld.blockX * BLOCK_GRID_SIZE + padX;
  const minTy = bld.blockY * BLOCK_GRID_SIZE + padY;

  const bounds: BuildingTileBounds = {
    minTx,
    maxTx: minTx + fp.widthTiles - 1,
    minTy,
    maxTy: minTy + fp.heightTiles - 1,
  };

  BUILDING_BOUNDS_CACHE.set(bld, bounds);

  return bounds;
}

export function getBuildingDoorTile(
  bld: Pick<ValleyBuildingPlacement, 'spriteKey' | 'blockX' | 'blockY'>
): TilePoint {
  const bounds = getBuildingTileBounds(bld);

  return {
    tileX: Math.floor((bounds.minTx + bounds.maxTx) / 2),
    tileY: Math.min(VALLEY_TILE_ROWS - 1, bounds.maxTy + 1),
  };
}

export function isTileInsideBuilding(
  tileX: number,
  tileY: number,
  buildings: readonly ValleyBuildingPlacement[] = VALLEY_STARTER_BUILDINGS,
  ignoreBuildingId?: string
): boolean {
  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];

    if (b.id === ignoreBuildingId) {
      continue;
    }

    const bounds = getBuildingTileBounds(b);

    if (
      tileX >= bounds.minTx &&
      tileX <= bounds.maxTx &&
      tileY >= bounds.minTy &&
      tileY <= bounds.maxTy
    ) {
      return true;
    }
  }

  return false;
}

export function getWellPropTileBounds(
  prop: Pick<ValleyPropPlacement, "blockX" | "blockY">
): BuildingTileBounds {
  const centerTx = (prop.blockX + 0.5) * BLOCK_GRID_SIZE;
  const centerTy = (prop.blockY + 0.5) * BLOCK_GRID_SIZE;
  const minTx = Math.max(0, Math.min(VALLEY_TILE_COLS - 2, Math.floor(centerTx - 1)));
  const minTy = Math.max(0, Math.min(VALLEY_TILE_ROWS - 2, Math.floor(centerTy - 1)));

  return {
    minTx,
    maxTx: minTx + 1,
    minTy,
    maxTy: minTy + 1,
  };
}

export function isPlazaWellTile(
  tileX: number,
  tileY: number,
  props: readonly ValleyPropPlacement[] = DEFAULT_VALLEY_PROPS
): boolean {
  for (let i = 0; i < props.length; i += 1) {
    const prop = props[i];

    if (prop.spriteKey !== "stoneWell") {
      continue;
    }

    const bounds = getWellPropTileBounds(prop);

    if (
      tileX >= bounds.minTx &&
      tileX <= bounds.maxTx &&
      tileY >= bounds.minTy &&
      tileY <= bounds.maxTy
    ) {
      return true;
    }
  }

  return false;
}

export function isBlockOccupiedByWellProp(
  blockX: number,
  blockY: number,
  props: readonly ValleyPropPlacement[] = DEFAULT_VALLEY_PROPS,
  ignorePropId?: string
): boolean {
  const blockMinTx = blockX * BLOCK_GRID_SIZE;
  const blockMaxTx = blockMinTx + BLOCK_GRID_SIZE - 1;
  const blockMinTy = blockY * BLOCK_GRID_SIZE;
  const blockMaxTy = blockMinTy + BLOCK_GRID_SIZE - 1;

  for (let i = 0; i < props.length; i += 1) {
    const prop = props[i];

    if (prop.spriteKey !== "stoneWell" || prop.id === ignorePropId) {
      continue;
    }

    const wBounds = getWellPropTileBounds(prop);

    if (
      wBounds.minTx <= blockMaxTx &&
      wBounds.maxTx >= blockMinTx &&
      wBounds.minTy <= blockMaxTy &&
      wBounds.maxTy >= blockMinTy
    ) {
      return true;
    }
  }

  return false;
}

export function canPlacePropAtBlock(
  blockX: number,
  blockY: number,
  buildings: readonly ValleyBuildingPlacement[],
  props: readonly ValleyPropPlacement[],
  movingPropId: string
): boolean {
  if (
    !Number.isFinite(blockX) ||
    !Number.isFinite(blockY) ||
    blockX < 0 ||
    blockX >= VALLEY_BLOCK_COLS ||
    blockY < 0 ||
    blockY >= VALLEY_BLOCK_ROWS
  ) {
    return false;
  }

  const floorBx = Math.floor(blockX);
  const floorBy = Math.floor(blockY);

  if (isBlockOverlappingLake(floorBx, floorBy)) {
    return false;
  }

  const wBounds = getWellPropTileBounds({ blockX, blockY });

  for (let ty = wBounds.minTy; ty <= wBounds.maxTy; ty += 1) {
    for (let tx = wBounds.minTx; tx <= wBounds.maxTx; tx += 1) {
      if (isLakeTile(tx, ty)) {
        return false;
      }
    }
  }

  for (let i = 0; i < buildings.length; i += 1) {
    const bBounds = getBuildingTileBounds(buildings[i]);

    if (
      wBounds.minTx <= bBounds.maxTx &&
      wBounds.maxTx >= bBounds.minTx &&
      wBounds.minTy <= bBounds.maxTy &&
      wBounds.maxTy >= bBounds.minTy
    ) {
      return false;
    }
  }

  for (let i = 0; i < props.length; i += 1) {
    const other = props[i];

    if (other.id === movingPropId || other.spriteKey !== "stoneWell") {
      continue;
    }

    const oBounds = getWellPropTileBounds(other);

    if (
      wBounds.minTx <= oBounds.maxTx &&
      wBounds.maxTx >= oBounds.minTx &&
      wBounds.minTy <= oBounds.maxTy &&
      wBounds.maxTy >= oBounds.minTy
    ) {
      return false;
    }
  }

  return true;
}

export function isTileBlockedForLandEdit(
  tileX: number,
  tileY: number,
  buildings: readonly ValleyBuildingPlacement[] = VALLEY_STARTER_BUILDINGS,
  props: readonly ValleyPropPlacement[] = DEFAULT_VALLEY_PROPS
): boolean {
  if (
    tileX < 0 ||
    tileX >= VALLEY_TILE_COLS ||
    tileY < 0 ||
    tileY >= VALLEY_TILE_ROWS
  ) {
    return true;
  }

  if (isLakeTile(tileX, tileY) || isPlazaWellTile(tileX, tileY, props)) {
    return true;
  }

  return isTileInsideBuilding(tileX, tileY, buildings);
}

export function isBlockOccupiedByBuilding(
  blockX: number,
  blockY: number,
  buildings: readonly ValleyBuildingPlacement[] = VALLEY_STARTER_BUILDINGS,
  ignoreBuildingId?: string
): boolean {
  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];

    if (
      b.id !== ignoreBuildingId &&
      b.blockX === blockX &&
      b.blockY === blockY
    ) {
      return true;
    }
  }

  return false;
}

export function isBlockBlockedForSoil(
  blockX: number,
  blockY: number,
  buildings: readonly ValleyBuildingPlacement[] = VALLEY_STARTER_BUILDINGS,
  props: readonly ValleyPropPlacement[] = DEFAULT_VALLEY_PROPS
): boolean {
  return (
    isBlockOverlappingLake(blockX, blockY) ||
    isBlockOccupiedByBuilding(blockX, blockY, buildings) ||
    isBlockOccupiedByWellProp(blockX, blockY, props)
  );
}

export function canPlaceBuildingOnBlock(
  blockX: number,
  blockY: number,
  buildings: readonly ValleyBuildingPlacement[],
  movingBuildingId: string,
  props: readonly ValleyPropPlacement[] = DEFAULT_VALLEY_PROPS
): boolean {
  if (
    blockX < 0 ||
    blockX >= VALLEY_BLOCK_COLS ||
    blockY < 0 ||
    blockY >= VALLEY_BLOCK_ROWS
  ) {
    return false;
  }

  if (isBlockOverlappingLake(blockX, blockY)) {
    return false;
  }

  const moving = buildings.find((b) => b.id === movingBuildingId);

  const candidateBounds = getBuildingTileBounds({
    spriteKey: moving?.spriteKey ?? "cottage",
    blockX,
    blockY,
  });

  // Check collision against active stoneWell props
  for (let i = 0; i < props.length; i += 1) {
    const prop = props[i];

    if (prop.spriteKey !== "stoneWell") {
      continue;
    }

    const wBounds = getWellPropTileBounds(prop);

    if (
      candidateBounds.minTx <= wBounds.maxTx &&
      candidateBounds.maxTx >= wBounds.minTx &&
      candidateBounds.minTy <= wBounds.maxTy &&
      candidateBounds.maxTy >= wBounds.minTy
    ) {
      return false;
    }
  }

  if (moving === undefined) {
    return !isBlockOccupiedByBuilding(blockX, blockY, buildings, movingBuildingId);
  }

  for (let i = 0; i < buildings.length; i += 1) {
    const other = buildings[i];

    if (other.id === movingBuildingId) {
      continue;
    }

    const otherBounds = getBuildingTileBounds(other);

    const overlaps =
      candidateBounds.minTx <= otherBounds.maxTx &&
      candidateBounds.maxTx >= otherBounds.minTx &&
      candidateBounds.minTy <= otherBounds.maxTy &&
      candidateBounds.maxTy >= otherBounds.minTy;

    if (overlaps) {
      return false;
    }
  }

  return true;
}

export const STARTER_RESIDENTIAL_BUILDINGS = 4;
export const RESIDENTS_PER_RESIDENTIAL_BUILDING = 4;
export const RESIDENTIAL_COTTAGE_COST_FC = 50;

export function isResidentialBuilding(spriteKey: TownBuildingSpriteKey): boolean {
  return spriteKey === 'cottage' || spriteKey === 'yetiLodge';
}

export function countResidentialBuildings(
  buildings: readonly ValleyBuildingPlacement[]
): number {
  let count = 0;

  for (let i = 0; i < buildings.length; i += 1) {
    if (isResidentialBuilding(buildings[i].spriteKey)) {
      count += 1;
    }
  }

  return count;
}

export function computeTownPopulationCap(
  buildings: readonly ValleyBuildingPlacement[],
  basePopulation: number
): number {
  const residentialCount = countResidentialBuildings(buildings);

  const extraResidential = Math.max(
    0,
    residentialCount - STARTER_RESIDENTIAL_BUILDINGS
  );

  return basePopulation + extraResidential * RESIDENTS_PER_RESIDENTIAL_BUILDING;
}

/**
 * Ordered village expansion plots flanking the central town streets (x=23..31, y=45..55).
 * Avoids all starter buildings, Fishing Lake, Central Plaza, main road spines, and world resource nodes.
 */
export const VILLAGE_EXPANSION_PLOTS: readonly {
  readonly bx: number;
  readonly by: number;
}[] = [
  { bx: 26, by: 52 },
  { bx: 25, by: 52 },
  { bx: 24, by: 50 },
  { bx: 30, by: 49 },
  { bx: 30, by: 52 },
  { bx: 26, by: 53 },
  { bx: 25, by: 53 },
  { bx: 29, by: 53 },
  { bx: 31, by: 50 },
  { bx: 24, by: 46 },
  { bx: 30, by: 46 },
  { bx: 26, by: 54 },
  { bx: 28, by: 54 },
  { bx: 25, by: 54 },
  { bx: 29, by: 54 },
  { bx: 26, by: 45 },
  { bx: 28, by: 45 },
  { bx: 25, by: 45 },
  { bx: 29, by: 45 },
  { bx: 24, by: 52 },
  { bx: 24, by: 53 },
  { bx: 30, by: 53 },
  { bx: 31, by: 49 },
  { bx: 31, by: 51 },
  { bx: 31, by: 52 },
  { bx: 23, by: 50 },
  { bx: 23, by: 49 },
  { bx: 23, by: 51 },
  { bx: 23, by: 52 },
  { bx: 26, by: 55 },
  { bx: 28, by: 55 },
  { bx: 25, by: 55 },
  { bx: 29, by: 55 },
];

/**
 * Finds the nearest valid open block around the central village for a new residential Cottage or NPC building.
 */
export function findOpenResidentialBlock(
  buildings: readonly ValleyBuildingPlacement[]
): { readonly blockX: number; readonly blockY: number } | null {
  const probeId = '__new_cottage_probe__';

  for (let i = 0; i < VILLAGE_EXPANSION_PLOTS.length; i += 1) {
    const c = VILLAGE_EXPANSION_PLOTS[i];

    if (canPlaceBuildingOnBlock(c.bx, c.by, buildings, probeId)) {
      return { blockX: c.bx, blockY: c.by };
    }
  }

  for (let by = 56; by <= 64; by += 1) {
    const cols = [25, 26, 28, 29, 24, 30] as const;

    for (let i = 0; i < cols.length; i += 1) {
      const bx = cols[i];

      if (canPlaceBuildingOnBlock(bx, by, buildings, probeId)) {
        return { blockX: bx, blockY: by };
      }
    }
  }

  return null;
}

export function isFarFromVillageCenter(blockX: number, blockY: number): boolean {
  return (
    blockX < 2 ||
    blockX >= VALLEY_BLOCK_COLS - 2 ||
    blockY < 2 ||
    blockY >= VALLEY_BLOCK_ROWS - 2
  );
}

function buildStarterStreetTileKeys(): ReadonlySet<number> {
  const keys = new Set<number>();

  const addSpan = (
    minTx: number,
    maxTx: number,
    minTy: number,
    maxTy: number,
  ): void => {
    for (let ty = minTy; ty <= maxTy; ty += 1) {
      for (let tx = minTx; tx <= maxTx; tx += 1) {
        if (tx >= 0 && tx < VALLEY_TILE_COLS && ty >= 0 && ty < VALLEY_TILE_ROWS) {
          keys.add(ty * VALLEY_TILE_COLS + tx);
        }
      }
    }
  };

  // Main E-W Boulevard (Row 50)
  addSpan(101, 122, 201, 202);
  // South Village Farm Road (x=27.5)
  addSpan(111, 112, 202, 214);
  // West Artisan Lane (x=25.9)
  addSpan(105, 105, 191, 207);
  // East Harbor & Ranch Lane (x=29.0)
  addSpan(117, 118, 191, 207);
  // Lakefront Promenade (Row 47.4)
  addSpan(104, 119, 191, 191);
  // North Civic Avenue (x=27.5)
  addSpan(111, 112, 189, 191);

  return keys;
}

const STARTER_STREET_TILE_KEYS: ReadonlySet<number> = buildStarterStreetTileKeys();

/**
 * Computes a clean orthogonal cobblestone walkway (`TilePoint[]`) from a building's
 * front doorway to the nearest village street spine or existing `PATH` tile.
 */
export function computeConnectingPathTiles(
  building: Pick<ValleyBuildingPlacement, 'id' | 'spriteKey' | 'blockX' | 'blockY'>,
  allBuildings: readonly ValleyBuildingPlacement[],
  existingPathTiles: readonly TilePoint[],
  props: readonly ValleyPropPlacement[] = DEFAULT_VALLEY_PROPS,
): TilePoint[] {
  const door = getBuildingDoorTile(building);
  const startKey = door.tileY * VALLEY_TILE_COLS + door.tileX;

  const targetKeys = new Set<number>(STARTER_STREET_TILE_KEYS);
  const existingUserPathKeys = new Set<number>();

  for (let i = 0; i < existingPathTiles.length; i += 1) {
    const p = existingPathTiles[i];
    const k = p.tileY * VALLEY_TILE_COLS + p.tileX;

    targetKeys.add(k);
    existingUserPathKeys.add(k);
  }

  if (targetKeys.has(startKey)) {
    return existingUserPathKeys.has(startKey) ? [] : [door];
  }

  const maxRadius = 32;
  const minX = Math.max(0, door.tileX - maxRadius);
  const maxX = Math.min(VALLEY_TILE_COLS - 1, door.tileX + maxRadius);
  const minY = Math.max(0, door.tileY - maxRadius);
  const maxY = Math.min(VALLEY_TILE_ROWS - 1, door.tileY + maxRadius);

  const visited = new Set<number>([startKey]);
  const parentByKey = new Map<number, number>();
  const queueX: number[] = [door.tileX];
  const queueY: number[] = [door.tileY];

  const dirs = [
    [0, 1],
    [0, -1],
    [-1, 0],
    [1, 0],
  ] as const;

  let head = 0;
  let reachedKey = -1;

  while (head < queueX.length) {
    const cx = queueX[head];
    const cy = queueY[head];

    head += 1;

    const curKey = cy * VALLEY_TILE_COLS + cx;

    if (targetKeys.has(curKey)) {
      reachedKey = curKey;
      break;
    }

    for (let d = 0; d < dirs.length; d += 1) {
      const nx = cx + dirs[d][0];
      const ny = cy + dirs[d][1];

      if (nx < minX || nx > maxX || ny < minY || ny > maxY) {
        continue;
      }

      const nKey = ny * VALLEY_TILE_COLS + nx;

      if (visited.has(nKey)) {
        continue;
      }

      if (isTileBlockedForLandEdit(nx, ny, allBuildings, props)) {
        continue;
      }

      visited.add(nKey);
      parentByKey.set(nKey, curKey);
      queueX.push(nx);
      queueY.push(ny);
    }
  }

  if (reachedKey < 0) {
    return isTileBlockedForLandEdit(door.tileX, door.tileY, allBuildings, props)
      ? []
      : [door];
  }

  const result: TilePoint[] = [];
  let traceKey: number | undefined = reachedKey;

  while (traceKey !== undefined) {
    if (!existingUserPathKeys.has(traceKey)) {
      const ty = Math.floor(traceKey / VALLEY_TILE_COLS);
      const tx = traceKey % VALLEY_TILE_COLS;

      if (!isTileBlockedForLandEdit(tx, ty, allBuildings, props)) {
        result.push({ tileX: tx, tileY: ty });
      }
    }

    traceKey = parentByKey.get(traceKey);
  }

  return result;
}
