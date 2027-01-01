import {
    Atlas,
    BlendMode,
    BlurStyle,
    Canvas,
    type DataSourceParam,
    Fill,
    FilterMode,
    Group,
    ImageShader,
    loadData,
    MipmapMode,
    Oval,
    PaintStyle,
    Picture,
    Rect,
    Skia,
    type SkImage,
    type SkPicture,
    StrokeCap,
    StrokeJoin,
    TileMode,
    useImage,
    useRectBuffer,
    useRSXformBuffer,
} from "@shopify/react-native-skia";
import {
    memo,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import type { TravellerPresence } from "@/lib/sync/travellers-sync";
import {
    cancelAnimation,
    Easing,
    useDerivedValue,
    useFrameCallback,
    useReducedMotion,
    useSharedValue,
    withDecay,
    withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import {
    resolveCropSpriteKey,
    VALLEY_WORLD_NODES,
    type ValleyPlantedCrop,
} from "@/game/economy-engine";
import { RESOURCE_ATLAS_FRAMES } from "@/game/resource-atlas";
import { SURVIVAL_ATLAS_FRAMES } from "@/game/survival-atlas";
import type { WorldTombstonePayload } from "@/lib/sync/survival-sync";
import {
    type AtlasSpriteFrame,
    TOWN_ATLAS_FRAMES,
    TOWN_SUMMER_ATLAS_FRAMES,
    type TownSpriteKey,
} from "@/game/town-atlas";
import {
    BUILDING_SKIN_FRAMES,
    BUILDING_SKIN_SUMMER_FRAMES,
    getBuildingSkinAtlasAsset,
    getBuildingSkinSummerAtlasAsset,
    isTownHallSkinKey,
    isWatchtowerSkinKey,
} from "@/game/building-skin-atlas";
import {
    loadEquippedCosmetics,
    subscribeEquippedCosmetics,
    type EquippedCosmetics,
} from "@/game/cosmetic-skins";
import { ensureCosmeticStorageRegistered } from "@/lib/cosmetic-storage";
import type { StoredValleyTile } from "@/game/town-db";
import {
    advanceVillagerRoute,
    buildValleyNavGrid,
    createInitialVillagerRoutes,
    isCombatantVillagerRole,
    MAX_TOWN_VILLAGERS,
    packVillagerRoutesToFlatBuffer,
    rerouteBlockedVillagers,
    routeVillagerAlongServerPolyline,
    routeVillagerToNodeWithAStar,
    type ServerPolylineWaypoint,
    type StreetNodeId,
    type TownVillagerProfile,
    type ValleyNavGrid,
    VILLAGER_BUFFER_STRIDE,
    type VillagerRouteSegment,
} from "@/game/town-villagers";
import {
    HERO_OUTFIT_ROW,
    type HeroOutfitKey,
} from "@/game/hero-outfit-atlas";
import type { Season } from "@/game/types";
import {
    BLOCK_GRID_SIZE,
    DEFAULT_VALLEY_PROPS,
    getBuildingConstructionProgress,
    getBuildingDoorTile,
    getBuildingTileBounds,
    getTreeGrowthProgress,
    getWellPropTileBounds,
    isTileBlockedForLandEdit,
    type StoredValleyBuilding,
    VALLEY_BLOCK_COLS,
    VALLEY_BLOCK_PX,
    VALLEY_BLOCK_ROWS,
    VALLEY_BORDER_BLOCKS,
    VALLEY_BORDER_X,
    VALLEY_BORDER_Y,
    VALLEY_CULL_BUFFER_BLOCKS,
    VALLEY_LAKE_ZONE,
    VALLEY_PLAYABLE_BOUNDS,
    VALLEY_PLAZA_CENTER,
    VALLEY_SPAWN_FOCUS_X,
    VALLEY_SPAWN_FOCUS_Y,
    VALLEY_STREET_SEGMENTS,
    VALLEY_TILE_COLS,
    VALLEY_TILE_PX,
    VALLEY_TILE_ROWS,
    VALLEY_WORLD_HEIGHT,
    VALLEY_WORLD_WIDTH,
    type ValleyPlantedTree,
    type ValleyPropPlacement,
} from "@/game/valley-zones";
import {
    VILLAGER_CELL_SIZE,
    VILLAGER_FEET_ANCHOR_X,
    VILLAGER_FEET_ANCHOR_Y,
    VILLAGER_FRAMES_PER_DIR,
    VILLAGER_ROLE_ROW,
} from "@/game/villager-atlas";

const ZOOM_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const INITIAL_SCALE = 0.54;
const MAX_ZOOM_OUT_HORIZONTAL_BLOCKS = 10;
const MAX_ZOOM = 1.9;
const HYSTERESIS_MARGIN_BLOCKS = 2;

// Adjusted for 88px cell size in 23-role villagers-atlas.webp (~84px world height)
const NPC_SPRITE_SCALE = 1.07;
const FOCUS_ZOOM_MIN_SCALE = 0.96;

const MAX_TOWN_TRAVELLERS = 32;
const MAX_TRAVELLER_WAYPOINTS = 24;
const TRAVELLER_HEADER_FLOATS = 6;

const TRAVELLER_BUFFER_STRIDE =
  TRAVELLER_HEADER_FLOATS + MAX_TRAVELLER_WAYPOINTS * 2;

function toTravellerWorldX(coord: number): number {
  if (coord < 64) {
    return VALLEY_BORDER_X + (coord + 0.5) * VALLEY_BLOCK_PX;
  }

  return VALLEY_BORDER_X + (coord + 0.5) * VALLEY_TILE_PX;
}

function toTravellerWorldY(coord: number): number {
  if (coord < 64) {
    return VALLEY_BORDER_Y + (coord + 0.5) * VALLEY_BLOCK_PX;
  }

  return VALLEY_BORDER_Y + (coord + 0.5) * VALLEY_TILE_PX;
}

function packTravellersToFlatBuffer(
  travellers: readonly TravellerPresence[],
  mountEpochMs: number,
): number[] {
  const count = Math.min(MAX_TOWN_TRAVELLERS, travellers.length);

  const out: number[] = Array.from(
    { length: count * TRAVELLER_BUFFER_STRIDE },
    (): number => 0,
  );

  for (let i = 0; i < count; i += 1) {
    const tr = travellers[i];
    const base = i * TRAVELLER_BUFFER_STRIDE;

    const roleRow =
      tr.archetype === "TRADER"
        ? VILLAGER_ROLE_ROW.travellerTrader
        : tr.archetype === "EXPLORER"
          ? VILLAGER_ROLE_ROW.travellerExplorer
          : VILLAGER_ROLE_ROW.travellerWayfarer;

    const departClockMs =
      tr.departAtMs !== undefined && Number.isFinite(tr.departAtMs)
        ? tr.departAtMs - mountEpochMs
        : 0;

    const arriveClockMs =
      tr.arriveAtMs !== undefined && Number.isFinite(tr.arriveAtMs)
        ? tr.arriveAtMs - mountEpochMs
        : departClockMs;

    const route = tr.route;
    let wpCount = 0;

    if (route !== undefined && route.length > 0) {
      if (route.length <= MAX_TRAVELLER_WAYPOINTS) {
        wpCount = route.length;

        for (let k = 0; k < wpCount; k += 1) {
          out[base + TRAVELLER_HEADER_FLOATS + k * 2] = toTravellerWorldX(
            route[k].x,
          );
          out[base + TRAVELLER_HEADER_FLOATS + k * 2 + 1] = toTravellerWorldY(
            route[k].y,
          );
        }
      } else {
        wpCount = MAX_TRAVELLER_WAYPOINTS;
        const lastSrcIdx = route.length - 1;

        for (let k = 0; k < wpCount; k += 1) {
          const srcIdx = Math.round((k / (wpCount - 1)) * lastSrcIdx);
          const pt = route[srcIdx];

          out[base + TRAVELLER_HEADER_FLOATS + k * 2] = toTravellerWorldX(pt.x);
          out[base + TRAVELLER_HEADER_FLOATS + k * 2 + 1] = toTravellerWorldY(
            pt.y,
          );
        }
      }
    } else {
      wpCount = 1;
      out[base + TRAVELLER_HEADER_FLOATS] = toTravellerWorldX(tr.tileX);
      out[base + TRAVELLER_HEADER_FLOATS + 1] = toTravellerWorldY(tr.tileY);
    }

    let idHash = 0;

    for (let c = 0; c < tr.id.length; c += 1) {
      idHash = (idHash * 31 + tr.id.charCodeAt(c)) | 0;
    }

    out[base] = roleRow;
    out[base + 1] = departClockMs;
    out[base + 2] = arriveClockMs;
    out[base + 3] = wpCount;
    out[base + 4] = Math.abs(idHash % 97) * 0.17;
    out[base + 5] = 1;
  }

  return out;
}

const MIN_TOTAL_BX = -VALLEY_BORDER_BLOCKS;
const MAX_TOTAL_BX = VALLEY_BLOCK_COLS + VALLEY_BORDER_BLOCKS - 1;
const MIN_TOTAL_BY = -VALLEY_BORDER_BLOCKS;
const MAX_TOTAL_BY = VALLEY_BLOCK_ROWS + VALLEY_BORDER_BLOCKS - 1;

const LAKE_MIN_X = VALLEY_LAKE_ZONE.x;
const LAKE_MAX_X = VALLEY_LAKE_ZONE.x + VALLEY_LAKE_ZONE.width;
const LAKE_MIN_Y = VALLEY_LAKE_ZONE.y;
const LAKE_MAX_Y = VALLEY_LAKE_ZONE.y + VALLEY_LAKE_ZONE.height;

// Bounding box of the central village street network for fast viewport culling
const STREET_MIN_X = VALLEY_BORDER_X + 24 * VALLEY_BLOCK_PX;
const STREET_MAX_X = VALLEY_BORDER_X + 31 * VALLEY_BLOCK_PX;
const STREET_MIN_Y = VALLEY_BORDER_Y + 46 * VALLEY_BLOCK_PX;
const STREET_MAX_Y = VALLEY_BORDER_Y + 54 * VALLEY_BLOCK_PX;

interface VisibleBlockWindow {
  readonly minBx: number;
  readonly maxBx: number;
  readonly minBy: number;
  readonly maxBy: number;
}

interface DepthSortedProp {
  readonly sortY: number;
  readonly spriteKey: TownSpriteKey;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly drawWidth: number;
  readonly shadowRx: number;
  readonly shadowRy: number;
  readonly shadowOffsetY: number;
  readonly glowRadius: number;
  readonly flipX: boolean;
  readonly standaloneImage?: SkImage | null;
  readonly skinFrame?: AtlasSpriteFrame;
  readonly constructionProgress?: number;
  readonly level?: number;
}

export interface NodeCooldownEntry {
  readonly id: string;
  readonly readyAtMs: number;
}

export interface RemoteVisitorPresence {
  readonly accountId: string;
  readonly displayName: string;
  readonly tileX: number;
  readonly tileY: number;
}

const WORLD_NODE_HIT_BOXES: readonly {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radiusSq: number;
  readonly summerOnly: boolean;
}[] = VALLEY_WORLD_NODES.map((node) => {
  const hitR = node.drawSize * 0.56;

  return {
    id: node.id,
    x: node.x,
    y: node.y,
    radiusSq: hitR * hitR,
    summerOnly: node.kind === "ORCHARD",
  };
});

interface TownMapCanvasProps {
  readonly season: Season;
  readonly nowMs: number;
  readonly paused?: boolean;
  readonly buildings: readonly StoredValleyBuilding[];
  readonly villagers: readonly TownVillagerProfile[];
  readonly editingBuilding: StoredValleyBuilding | null;
  readonly editingProp?: ValleyPropPlacement | null;
  readonly isEditPlacementValid: boolean;
  readonly valleyTiles: readonly StoredValleyTile[];
  readonly valleyProps?: readonly ValleyPropPlacement[];
  readonly plantedTrees: readonly ValleyPlantedTree[];
  readonly plantedCrops: readonly ValleyPlantedCrop[];
  readonly nodeCooldowns: readonly NodeCooldownEntry[];
  readonly focusedVillagerIndex: number | null;
  readonly nightDarkness?: number;
  readonly weddingActive?: boolean;
  readonly raidLockdownActive?: boolean;
  readonly tombstones?: readonly WorldTombstonePayload[];
  readonly remoteVisitors?: readonly RemoteVisitorPresence[];
  readonly travellers?: readonly TravellerPresence[];
  readonly heroRoleRow?: number;
  readonly heroOutfit?: HeroOutfitKey;
  readonly equippedCosmetics?: EquippedCosmetics;
  readonly heroWorkplaceTarget?: {
    readonly worldX: number;
    readonly worldY: number;
    readonly seq: number;
  } | null;
  readonly liveIntentBridgeRef?: {
    current:
      | ((
          villagerIndex: number,
          targetNodeId: StreetNodeId,
          isIndoors: boolean,
          durationMs: number,
          serverRoute?: readonly ServerPolylineWaypoint[],
          navVersion?: number,
        ) => void)
      | null;
  };
  readonly onSelectVillager: (
    villagerIndex: number | null,
    targetNodeId?: string,
  ) => void;
  readonly onMoveEditingBuilding: (blockX: number, blockY: number) => void;
  readonly onMoveEditingProp?: (blockX: number, blockY: number) => void;
  readonly onHarvestWorldNode: (nodeId: string) => void;
  readonly onOpenTownHall: () => void;
  readonly onTileTap: (
    blockX: number,
    blockY: number,
    tileX: number,
    tileY: number,
  ) => void;
  readonly onBlockLongPress: (blockX: number, blockY: number) => void;
}

function computeCullWindow(
  camXVal: number,
  camYVal: number,
  scaleVal: number,
  viewW: number,
  viewH: number,
): VisibleBlockWindow {
  "worklet";
  const viewLeft = -camXVal / scaleVal;
  const viewTop = -camYVal / scaleVal;
  const viewRight = (viewW - camXVal) / scaleVal;
  const viewBottom = (viewH - camYVal) / scaleVal;

  const invBlock = 1 / VALLEY_BLOCK_PX;
  const visMinBx = Math.floor((viewLeft - VALLEY_BORDER_X) * invBlock);
  const visMaxBx = Math.floor((viewRight - VALLEY_BORDER_X) * invBlock);
  const visMinBy = Math.floor((viewTop - VALLEY_BORDER_Y) * invBlock);
  const visMaxBy = Math.floor((viewBottom - VALLEY_BORDER_Y) * invBlock);

  return {
    minBx: Math.max(MIN_TOTAL_BX, visMinBx - VALLEY_CULL_BUFFER_BLOCKS),
    maxBx: Math.min(MAX_TOTAL_BX, visMaxBx + VALLEY_CULL_BUFFER_BLOCKS),
    minBy: Math.max(MIN_TOTAL_BY, visMinBy - VALLEY_CULL_BUFFER_BLOCKS),
    maxBy: Math.min(MAX_TOTAL_BY, visMaxBy + VALLEY_CULL_BUFFER_BLOCKS),
  };
}

function resolveTreeVisualScale(progress: number): number {
  if (progress < 0.3) {
    return 0.42;
  }

  if (progress < 0.65) {
    return 0.68;
  }

  if (progress < 1) {
    return 0.88;
  }

  return 1.06;
}

function resolveTreeSpriteKey(season: Season, progress: number): TownSpriteKey {
  if (season === "SUMMER") {
    return "summerPine";
  }

  if (progress < 0.65) {
    return "pineSapling";
  }

  return "pineTree";
}

/**
 * Viewport-culled native C++ SkPicture recorder for the 5,600-block 800s Alpine Town.
 * Renders ONLY the visible viewport + 5 blocks buffer on all 4 sides:
 * 1. Seamless infinite Snow/Grass repeat shader + feathered Pine Forest border.
 * 2. Connected 800s Village Street Network (Winter frosted trail / Summer dirt road).
 * 3. Uncut organic Fishing Lake.
 * 4. Fused organic Loamy Soil cleared 4x4 blocks.
 * 5. Unified 2.5D depth-sorted Buildings (all 16) + Living Growing Pine Trees.
 */
function recordVisibleWorldPicture(
  cullWindow: VisibleBlockWindow,
  season: Season,
  nowMs: number,
  meadowImage: SkImage | null,
  forestImage: SkImage | null,
  streetImage: SkImage | null,
  lakeImage: SkImage | null,
  soilImage: SkImage | null,
  townAtlasImage: SkImage | null,
  resourcesAtlasImage: SkImage | null,
  survivalAtlasImage: SkImage | null,
  buildings: readonly StoredValleyBuilding[],
  editingBuilding: StoredValleyBuilding | null,
  editingProp: ValleyPropPlacement | null,
  isEditPlacementValid: boolean,
  valleyTiles: readonly StoredValleyTile[],
  valleyProps: readonly ValleyPropPlacement[],
  plantedTrees: readonly ValleyPlantedTree[],
  plantedCrops: readonly ValleyPlantedCrop[],
  nodeCooldowns: readonly NodeCooldownEntry[],
  tombstones: readonly WorldTombstonePayload[],
  nightDarkness: number,
  weddingActive: boolean,
  altarFrostImage: SkImage | null = null,
  altarHearthImage: SkImage | null = null,
  altarPineImage: SkImage | null = null,
  buildingSkinsAtlasImage: SkImage | null = null,
  equippedCosmetics: EquippedCosmetics | null = null,
): SkPicture | null {
  if (meadowImage === null) {
    return null;
  }

  const winX = VALLEY_BORDER_X + cullWindow.minBx * VALLEY_BLOCK_PX;
  const winY = VALLEY_BORDER_Y + cullWindow.minBy * VALLEY_BLOCK_PX;
  const winW = (cullWindow.maxBx - cullWindow.minBx + 1) * VALLEY_BLOCK_PX;
  const winH = (cullWindow.maxBy - cullWindow.minBy + 1) * VALLEY_BLOCK_PX;
  const winRect = Skia.XYWHRect(winX, winY, winW, winH);

  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording(winRect);

  const meadowShader = meadowImage.makeShaderOptions(
    TileMode.Repeat,
    TileMode.Repeat,
    FilterMode.Linear,
    MipmapMode.Linear,
  );

  const meadowPaint = Skia.Paint();

  meadowPaint.setAntiAlias(true);
  meadowPaint.setShader(meadowShader);

  const touchesForestEdge =
    cullWindow.minBx < 0 ||
    cullWindow.maxBx >= VALLEY_BLOCK_COLS ||
    cullWindow.minBy < 0 ||
    cullWindow.maxBy >= VALLEY_BLOCK_ROWS;

  if (touchesForestEdge && forestImage !== null) {
    const forestShader = forestImage.makeShaderOptions(
      TileMode.Repeat,
      TileMode.Repeat,
      FilterMode.Linear,
      MipmapMode.Linear,
    );

    const forestPaint = Skia.Paint();

    forestPaint.setAntiAlias(true);
    forestPaint.setShader(forestShader);

    canvas.drawRect(winRect, forestPaint);

    const clearingMaskPaint = Skia.Paint();

    clearingMaskPaint.setAntiAlias(true);
    clearingMaskPaint.setColor(Skia.Color("#FFFFFF"));
    clearingMaskPaint.setMaskFilter(
      Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 26, true),
    );

    const maskedMeadowPaint = Skia.Paint();

    maskedMeadowPaint.setAntiAlias(true);
    maskedMeadowPaint.setBlendMode(BlendMode.SrcIn);
    maskedMeadowPaint.setShader(meadowShader);

    canvas.saveLayer(undefined, winRect);
    canvas.drawRRect(
      Skia.RRectXY(
        Skia.XYWHRect(
          VALLEY_PLAYABLE_BOUNDS.x - 16,
          VALLEY_PLAYABLE_BOUNDS.y - 16,
          VALLEY_PLAYABLE_BOUNDS.width + 32,
          VALLEY_PLAYABLE_BOUNDS.height + 32,
        ),
        140,
        140,
      ),
      clearingMaskPaint,
    );
    canvas.drawRect(winRect, maskedMeadowPaint);
    canvas.restore();
  } else {
    canvas.drawRect(winRect, meadowPaint);
  }

  // Pass 2: Connected 800s Village Streets (culled outside central town district)
  const streetsVisible =
    streetImage !== null &&
    winX < STREET_MAX_X &&
    winX + winW > STREET_MIN_X &&
    winY < STREET_MAX_Y &&
    winY + winH > STREET_MIN_Y;

  if (streetsVisible) {
    const streetLayerBounds = Skia.XYWHRect(
      Math.max(winX, STREET_MIN_X - 60),
      Math.max(winY, STREET_MIN_Y - 60),
      Math.min(winX + winW, STREET_MAX_X + 60) -
        Math.max(winX, STREET_MIN_X - 60),
      Math.min(winY + winH, STREET_MAX_Y + 60) -
        Math.max(winY, STREET_MIN_Y - 60),
    );

    const rimPaint = Skia.Paint();

    rimPaint.setAntiAlias(true);
    rimPaint.setStyle(PaintStyle.Stroke);
    rimPaint.setStrokeCap(StrokeCap.Round);
    rimPaint.setStrokeJoin(StrokeJoin.Round);
    rimPaint.setColor(
      Skia.Color(
        season === "WINTER"
          ? "rgba(136, 166, 206, 0.36)"
          : "rgba(138, 108, 56, 0.38)",
      ),
    );
    rimPaint.setMaskFilter(
      Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 10, true),
    );

    for (let i = 0; i < VALLEY_STREET_SEGMENTS.length; i += 1) {
      const seg = VALLEY_STREET_SEGMENTS[i];

      rimPaint.setStrokeWidth(seg.width + 18);
      canvas.drawLine(seg.x1, seg.y1, seg.x2, seg.y2, rimPaint);
    }

    const streetMaskStroke = Skia.Paint();

    streetMaskStroke.setAntiAlias(true);
    streetMaskStroke.setStyle(PaintStyle.Stroke);
    streetMaskStroke.setStrokeCap(StrokeCap.Round);
    streetMaskStroke.setStrokeJoin(StrokeJoin.Round);
    streetMaskStroke.setColor(Skia.Color("#FFFFFF"));
    streetMaskStroke.setMaskFilter(
      Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 8, true),
    );

    const streetMaskFill = Skia.Paint();

    streetMaskFill.setAntiAlias(true);
    streetMaskFill.setColor(Skia.Color("#FFFFFF"));
    streetMaskFill.setMaskFilter(
      Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 10, true),
    );

    canvas.saveLayer(undefined, streetLayerBounds);

    for (let i = 0; i < VALLEY_STREET_SEGMENTS.length; i += 1) {
      const seg = VALLEY_STREET_SEGMENTS[i];

      streetMaskStroke.setStrokeWidth(seg.width);
      canvas.drawLine(seg.x1, seg.y1, seg.x2, seg.y2, streetMaskStroke);
    }

    canvas.drawOval(
      Skia.XYWHRect(
        VALLEY_PLAZA_CENTER.x - VALLEY_PLAZA_CENTER.rx,
        VALLEY_PLAZA_CENTER.y - VALLEY_PLAZA_CENTER.ry,
        VALLEY_PLAZA_CENTER.rx * 2,
        VALLEY_PLAZA_CENTER.ry * 2,
      ),
      streetMaskFill,
    );

    const streetShader = streetImage.makeShaderOptions(
      TileMode.Repeat,
      TileMode.Repeat,
      FilterMode.Linear,
      MipmapMode.Linear,
    );

    const streetFillPaint = Skia.Paint();

    streetFillPaint.setAntiAlias(true);
    streetFillPaint.setBlendMode(BlendMode.SrcIn);
    streetFillPaint.setShader(streetShader);

    canvas.drawRect(streetLayerBounds, streetFillPaint);
    canvas.restore();
  }

  // Pass 2.5: Plaza Town Well Wedding Ceremony Circle (drawn when a town wedding is active)
  if (
    weddingActive &&
    winX < VALLEY_PLAZA_CENTER.x + 160 &&
    winX + winW > VALLEY_PLAZA_CENTER.x - 160 &&
    winY < VALLEY_PLAZA_CENTER.y + 120 &&
    winY + winH > VALLEY_PLAZA_CENTER.y - 120
  ) {
    const auraPaint = Skia.Paint();

    auraPaint.setAntiAlias(true);
    auraPaint.setColor(Skia.Color("rgba(251, 191, 36, 0.30)"));
    auraPaint.setMaskFilter(
      Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 16, true),
    );

    canvas.drawOval(
      Skia.XYWHRect(
        VALLEY_PLAZA_CENTER.x - 122,
        VALLEY_PLAZA_CENTER.y - 80,
        244,
        160,
      ),
      auraPaint,
    );

    const outerRingPaint = Skia.Paint();

    outerRingPaint.setAntiAlias(true);
    outerRingPaint.setStyle(PaintStyle.Stroke);
    outerRingPaint.setStrokeWidth(4.5);
    outerRingPaint.setColor(Skia.Color("#F59E0B"));

    canvas.drawOval(
      Skia.XYWHRect(
        VALLEY_PLAZA_CENTER.x - 110,
        VALLEY_PLAZA_CENTER.y - 72,
        220,
        144,
      ),
      outerRingPaint,
    );

    const innerRingPaint = Skia.Paint();

    innerRingPaint.setAntiAlias(true);
    innerRingPaint.setStyle(PaintStyle.Stroke);
    innerRingPaint.setStrokeWidth(3);
    innerRingPaint.setColor(Skia.Color("#FFFBEB"));

    canvas.drawOval(
      Skia.XYWHRect(
        VALLEY_PLAZA_CENTER.x - 76,
        VALLEY_PLAZA_CENTER.y - 48,
        152,
        96,
      ),
      innerRingPaint,
    );

    const petalFillPaint = Skia.Paint();

    petalFillPaint.setAntiAlias(true);
    petalFillPaint.setColor(Skia.Color("#FDE68A"));

    const petalRimPaint = Skia.Paint();

    petalRimPaint.setAntiAlias(true);
    petalRimPaint.setStyle(PaintStyle.Stroke);
    petalRimPaint.setStrokeWidth(2);
    petalRimPaint.setColor(Skia.Color("#D97706"));

    for (let p = 0; p < 8; p += 1) {
      const angle = (p * Math.PI) / 4;
      const px = VALLEY_PLAZA_CENTER.x + Math.cos(angle) * 110;
      const py = VALLEY_PLAZA_CENTER.y + Math.sin(angle) * 72;

      canvas.drawCircle(px, py, 6, petalFillPaint);
      canvas.drawCircle(px, py, 6, petalRimPaint);
    }
  }

  // Pass 3: Uncut Fishing Lake (drawn ONLY when cullWindow intersects the lake)
  const lakeVisible =
    lakeImage !== null &&
    winX < LAKE_MAX_X &&
    winX + winW > LAKE_MIN_X &&
    winY < LAKE_MAX_Y &&
    winY + winH > LAKE_MIN_Y;

  if (lakeVisible) {
    const lakePaint = Skia.Paint();

    lakePaint.setAntiAlias(true);

    canvas.drawImageRect(
      lakeImage,
      Skia.XYWHRect(0, 0, lakeImage.width(), lakeImage.height()),
      Skia.XYWHRect(
        VALLEY_LAKE_ZONE.x,
        VALLEY_LAKE_ZONE.y,
        VALLEY_LAKE_ZONE.width,
        VALLEY_LAKE_ZONE.height,
      ),
      lakePaint,
    );
  }

  // Pass 4: Viewport-culled 1x1 Shovel Permanent Paths & Hoe Farm Soil Tiles
  if (valleyTiles.length > 0) {
    const minTileX = cullWindow.minBx * BLOCK_GRID_SIZE;
    const maxTileX = (cullWindow.maxBx + 1) * BLOCK_GRID_SIZE - 1;
    const minTileY = cullWindow.minBy * BLOCK_GRID_SIZE;
    const maxTileY = (cullWindow.maxBy + 1) * BLOCK_GRID_SIZE - 1;

    const pathKeys = new Set<number>();
    const soilKeys = new Set<number>();
    const visiblePaths: StoredValleyTile[] = [];
    const visibleSoil: StoredValleyTile[] = [];

    for (let i = 0; i < valleyTiles.length; i += 1) {
      const tile = valleyTiles[i];

      if (isTileBlockedForLandEdit(tile.tileX, tile.tileY, buildings, valleyProps)) {
        continue;
      }

      const key = tile.tileY * VALLEY_TILE_COLS + tile.tileX;

      if (tile.kind === "PATH") {
        pathKeys.add(key);

        if (
          tile.tileX >= minTileX &&
          tile.tileX <= maxTileX &&
          tile.tileY >= minTileY &&
          tile.tileY <= maxTileY
        ) {
          visiblePaths.push(tile);
        }
      } else {
        if (tile.refreezeAtMs !== null && tile.refreezeAtMs <= nowMs) {
          continue;
        }

        soilKeys.add(key);

        if (
          tile.tileX >= minTileX &&
          tile.tileX <= maxTileX &&
          tile.tileY >= minTileY &&
          tile.tileY <= maxTileY
        ) {
          visibleSoil.push(tile);
        }
      }
    }

    // 4A. Player Shovel Permanent Paths (frosted cobblestone in Winter, dirt lane in Summer)
    if (streetImage !== null && visiblePaths.length > 0) {
      let minPx = winX + winW;
      let minPy = winY + winH;
      let maxPx = winX;
      let maxPy = winY;

      for (let i = 0; i < visiblePaths.length; i += 1) {
        const px = VALLEY_BORDER_X + visiblePaths[i].tileX * VALLEY_TILE_PX;
        const py = VALLEY_BORDER_Y + visiblePaths[i].tileY * VALLEY_TILE_PX;

        minPx = Math.min(minPx, px);
        minPy = Math.min(minPy, py);
        maxPx = Math.max(maxPx, px + VALLEY_TILE_PX);
        maxPy = Math.max(maxPy, py + VALLEY_TILE_PX);
      }

      const pathBounds = Skia.XYWHRect(
        Math.max(winX, minPx - 16),
        Math.max(winY, minPy - 16),
        Math.max(
          1,
          Math.min(winX + winW, maxPx + 16) - Math.max(winX, minPx - 16),
        ),
        Math.max(
          1,
          Math.min(winY + winH, maxPy + 16) - Math.max(winY, minPy - 16),
        ),
      );

      const pathMask = Skia.Paint();

      pathMask.setAntiAlias(true);
      pathMask.setColor(Skia.Color("#FFFFFF"));
      pathMask.setMaskFilter(
        Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 4, true),
      );

      const pathRim = Skia.Paint();

      pathRim.setAntiAlias(true);
      pathRim.setColor(
        Skia.Color(
          season === "WINTER"
            ? "rgba(136, 166, 206, 0.42)"
            : "rgba(138, 108, 56, 0.40)",
        ),
      );

      for (let i = 0; i < visiblePaths.length; i += 1) {
        const p = visiblePaths[i];
        const x = VALLEY_BORDER_X + p.tileX * VALLEY_TILE_PX;
        const y = VALLEY_BORDER_Y + p.tileY * VALLEY_TILE_PX;

        canvas.drawRRect(
          Skia.RRectXY(
            Skia.XYWHRect(x + 2, y + 2, VALLEY_TILE_PX - 4, VALLEY_TILE_PX - 4),
            16,
            16,
          ),
          pathRim,
        );
      }

      canvas.saveLayer(undefined, pathBounds);

      for (let i = 0; i < visiblePaths.length; i += 1) {
        const p = visiblePaths[i];
        const x = VALLEY_BORDER_X + p.tileX * VALLEY_TILE_PX;
        const y = VALLEY_BORDER_Y + p.tileY * VALLEY_TILE_PX;
        const hasN = pathKeys.has((p.tileY - 1) * VALLEY_TILE_COLS + p.tileX);
        const hasS = pathKeys.has((p.tileY + 1) * VALLEY_TILE_COLS + p.tileX);
        const hasW = pathKeys.has(p.tileY * VALLEY_TILE_COLS + (p.tileX - 1));
        const hasE = pathKeys.has(p.tileY * VALLEY_TILE_COLS + (p.tileX + 1));

        const inT = hasN ? -2 : 6;
        const inB = hasS ? -2 : 6;
        const inL = hasW ? -2 : 6;
        const inR = hasE ? -2 : 6;

        canvas.drawRRect(
          Skia.RRectXY(
            Skia.XYWHRect(
              x + inL,
              y + inT,
              VALLEY_TILE_PX - inL - inR,
              VALLEY_TILE_PX - inT - inB,
            ),
            14,
            14,
          ),
          pathMask,
        );
      }

      const pathShader = streetImage.makeShaderOptions(
        TileMode.Repeat,
        TileMode.Repeat,
        FilterMode.Linear,
        MipmapMode.Linear,
      );

      const pathFill = Skia.Paint();

      pathFill.setAntiAlias(true);
      pathFill.setBlendMode(BlendMode.SrcIn);
      pathFill.setShader(pathShader);

      canvas.drawRect(pathBounds, pathFill);
      canvas.restore();
    }

    // 4B. Player Hoe 1x1 Farm Soil Tiles (refreezes back to snow in Dead Winter)
    if (soilImage !== null && visibleSoil.length > 0) {
      let minSx = winX + winW;
      let minSy = winY + winH;
      let maxSx = winX;
      let maxSy = winY;

      for (let i = 0; i < visibleSoil.length; i += 1) {
        const sx = VALLEY_BORDER_X + visibleSoil[i].tileX * VALLEY_TILE_PX;
        const sy = VALLEY_BORDER_Y + visibleSoil[i].tileY * VALLEY_TILE_PX;

        minSx = Math.min(minSx, sx);
        minSy = Math.min(minSy, sy);
        maxSx = Math.max(maxSx, sx + VALLEY_TILE_PX);
        maxSy = Math.max(maxSy, sy + VALLEY_TILE_PX);
      }

      const soilBounds = Skia.XYWHRect(
        Math.max(winX, minSx - 16),
        Math.max(winY, minSy - 16),
        Math.max(
          1,
          Math.min(winX + winW, maxSx + 16) - Math.max(winX, minSx - 16),
        ),
        Math.max(
          1,
          Math.min(winY + winH, maxSy + 16) - Math.max(winY, minSy - 16),
        ),
      );

      const soilMask = Skia.Paint();

      soilMask.setAntiAlias(true);
      soilMask.setColor(Skia.Color("#FFFFFF"));
      soilMask.setMaskFilter(
        Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 4, true),
      );

      canvas.saveLayer(undefined, soilBounds);

      for (let i = 0; i < visibleSoil.length; i += 1) {
        const s = visibleSoil[i];
        const x = VALLEY_BORDER_X + s.tileX * VALLEY_TILE_PX;
        const y = VALLEY_BORDER_Y + s.tileY * VALLEY_TILE_PX;
        const hasN = soilKeys.has((s.tileY - 1) * VALLEY_TILE_COLS + s.tileX);
        const hasS = soilKeys.has((s.tileY + 1) * VALLEY_TILE_COLS + s.tileX);
        const hasW = soilKeys.has(s.tileY * VALLEY_TILE_COLS + (s.tileX - 1));
        const hasE = soilKeys.has(s.tileY * VALLEY_TILE_COLS + (s.tileX + 1));

        const inT = hasN ? -2 : 7;
        const inB = hasS ? -2 : 7;
        const inL = hasW ? -2 : 7;
        const inR = hasE ? -2 : 7;

        canvas.drawRRect(
          Skia.RRectXY(
            Skia.XYWHRect(
              x + inL,
              y + inT,
              VALLEY_TILE_PX - inL - inR,
              VALLEY_TILE_PX - inT - inB,
            ),
            14,
            14,
          ),
          soilMask,
        );
      }

      const soilShader = soilImage.makeShaderOptions(
        TileMode.Repeat,
        TileMode.Repeat,
        FilterMode.Linear,
        MipmapMode.Linear,
      );

      const soilFill = Skia.Paint();

      soilFill.setAntiAlias(true);
      soilFill.setBlendMode(BlendMode.SrcIn);
      soilFill.setShader(soilShader);

      canvas.drawRect(soilBounds, soilFill);
      canvas.restore();

      // Subtle icy frost crust warning on Winter soil tiles nearing refreeze
      const frostWarnPaint = Skia.Paint();

      frostWarnPaint.setAntiAlias(true);
      frostWarnPaint.setStyle(PaintStyle.Stroke);
      frostWarnPaint.setStrokeWidth(4);
      frostWarnPaint.setColor(Skia.Color("rgba(224, 242, 254, 0.78)"));

      for (let i = 0; i < visibleSoil.length; i += 1) {
        const s = visibleSoil[i];

        if (s.refreezeAtMs !== null && s.refreezeAtMs - nowMs <= 25_000) {
          const x = VALLEY_BORDER_X + s.tileX * VALLEY_TILE_PX;
          const y = VALLEY_BORDER_Y + s.tileY * VALLEY_TILE_PX;

          canvas.drawRRect(
            Skia.RRectXY(
              Skia.XYWHRect(
                x + 8,
                y + 8,
                VALLEY_TILE_PX - 16,
                VALLEY_TILE_PX - 16,
              ),
              12,
              12,
            ),
            frostWarnPaint,
          );
        }
      }
    }
  }

  // Pass 4.5: Tiered Building Footprint Pad + Front Doorway Marker while Moving/Rotating
  if (editingBuilding !== null) {
    const bounds = getBuildingTileBounds(editingBuilding);
    const door = getBuildingDoorTile(editingBuilding);
    const padX = VALLEY_BORDER_X + bounds.minTx * VALLEY_TILE_PX;
    const padY = VALLEY_BORDER_Y + bounds.minTy * VALLEY_TILE_PX;
    const padW = (bounds.maxTx - bounds.minTx + 1) * VALLEY_TILE_PX;
    const padH = (bounds.maxTy - bounds.minTy + 1) * VALLEY_TILE_PX;

    const padFillPaint = Skia.Paint();

    padFillPaint.setAntiAlias(true);
    padFillPaint.setColor(
      Skia.Color(
        isEditPlacementValid
          ? "rgba(64, 167, 252, 0.24)"
          : "rgba(239, 68, 68, 0.30)",
      ),
    );

    const padStrokePaint = Skia.Paint();

    padStrokePaint.setAntiAlias(true);
    padStrokePaint.setStyle(PaintStyle.Stroke);
    padStrokePaint.setStrokeWidth(7);
    padStrokePaint.setColor(
      Skia.Color(isEditPlacementValid ? "#40A7FC" : "#EF4444"),
    );

    const padRRect = Skia.RRectXY(
      Skia.XYWHRect(padX + 6, padY + 6, padW - 12, padH - 12),
      20,
      20,
    );

    canvas.drawRRect(padRRect, padFillPaint);
    canvas.drawRRect(padRRect, padStrokePaint);

    // Warm golden doorway mat preview directly south of building entrance
    const doorPaint = Skia.Paint();

    doorPaint.setAntiAlias(true);
    doorPaint.setColor(Skia.Color("rgba(245, 158, 11, 0.55)"));
    canvas.drawRRect(
      Skia.RRectXY(
        Skia.XYWHRect(
          VALLEY_BORDER_X + door.tileX * VALLEY_TILE_PX + 12,
          VALLEY_BORDER_Y + door.tileY * VALLEY_TILE_PX + 12,
          VALLEY_TILE_PX - 24,
          VALLEY_TILE_PX - 24,
        ),
        12,
        12,
      ),
      doorPaint,
    );
  }

  // Pass 4.5b: Movable Well / Prop Footprint Highlight while Relocating
  if (editingProp !== null) {
    const pBounds = getWellPropTileBounds(editingProp);
    const padX = VALLEY_BORDER_X + pBounds.minTx * VALLEY_TILE_PX;
    const padY = VALLEY_BORDER_Y + pBounds.minTy * VALLEY_TILE_PX;
    const padW = (pBounds.maxTx - pBounds.minTx + 1) * VALLEY_TILE_PX;
    const padH = (pBounds.maxTy - pBounds.minTy + 1) * VALLEY_TILE_PX;

    const propFillPaint = Skia.Paint();

    propFillPaint.setAntiAlias(true);
    propFillPaint.setColor(
      Skia.Color(
        isEditPlacementValid
          ? "rgba(64, 167, 252, 0.28)"
          : "rgba(239, 68, 68, 0.34)",
      ),
    );

    const propStrokePaint = Skia.Paint();

    propStrokePaint.setAntiAlias(true);
    propStrokePaint.setStyle(PaintStyle.Stroke);
    propStrokePaint.setStrokeWidth(6);
    propStrokePaint.setColor(
      Skia.Color(isEditPlacementValid ? "#40A7FC" : "#EF4444"),
    );

    const propRRect = Skia.RRectXY(
      Skia.XYWHRect(padX + 4, padY + 4, padW - 8, padH - 8),
      18,
      18,
    );

    canvas.drawRRect(propRRect, propFillPaint);
    canvas.drawRRect(propRRect, propStrokePaint);
  }

  // Pass 4.6: Planted Crops & Interactive World Resource Nodes (resources-atlas.webp)
  if (resourcesAtlasImage !== null) {
    const resPaint = Skia.Paint();

    resPaint.setAntiAlias(true);

    const dimmedPaint = Skia.Paint();

    dimmedPaint.setAntiAlias(true);
    dimmedPaint.setAlphaf(0.35);

    const nodeShadowPaint = Skia.Paint();

    nodeShadowPaint.setAntiAlias(true);
    nodeShadowPaint.setColor(
      Skia.Color(
        season === "WINTER"
          ? "rgba(116, 152, 206, 0.26)"
          : "rgba(34, 72, 38, 0.22)",
      ),
    );

    const minCropTx = cullWindow.minBx * BLOCK_GRID_SIZE;
    const maxCropTx = (cullWindow.maxBx + 1) * BLOCK_GRID_SIZE - 1;
    const minCropTy = cullWindow.minBy * BLOCK_GRID_SIZE;
    const maxCropTy = (cullWindow.maxBy + 1) * BLOCK_GRID_SIZE - 1;

    for (let i = 0; i < plantedCrops.length; i += 1) {
      const crop = plantedCrops[i];

      if (
        crop.tileX < minCropTx ||
        crop.tileX > maxCropTx ||
        crop.tileY < minCropTy ||
        crop.tileY > maxCropTy
      ) {
        continue;
      }

      const spriteKey = resolveCropSpriteKey(crop, season, nowMs);
      const frame = RESOURCE_ATLAS_FRAMES[spriteKey];
      const drawSize = 78;
      const cx = VALLEY_BORDER_X + (crop.tileX + 0.5) * VALLEY_TILE_PX;
      const cy = VALLEY_BORDER_Y + (crop.tileY + 0.52) * VALLEY_TILE_PX;

      canvas.drawImageRect(
        resourcesAtlasImage,
        Skia.XYWHRect(frame.x, frame.y, frame.width, frame.height),
        Skia.XYWHRect(
          cx - drawSize * 0.5,
          cy - drawSize * 0.58,
          drawSize,
          drawSize,
        ),
        resPaint,
      );
    }

    const cooldownMap = new Map<string, number>();

    for (let i = 0; i < nodeCooldowns.length; i += 1) {
      cooldownMap.set(nodeCooldowns[i].id, nodeCooldowns[i].readyAtMs);
    }

    for (let i = 0; i < VALLEY_WORLD_NODES.length; i += 1) {
      const node = VALLEY_WORLD_NODES[i];

      if (season === "WINTER" && node.kind === "ORCHARD") {
        continue;
      }

      if (
        node.x < winX - 140 ||
        node.x > winX + winW + 140 ||
        node.y < winY - 140 ||
        node.y > winY + winH + 140
      ) {
        continue;
      }

      const resolvedKey =
        season === "SUMMER" && node.spriteKey === "nodeBerryBush"
          ? "nodeBerryBushSummer"
          : node.spriteKey;

      const frame = RESOURCE_ATLAS_FRAMES[resolvedKey];
      const readyAt = cooldownMap.get(node.id) ?? 0;
      const isCoolingDown = readyAt > nowMs;
      const halfSize = node.drawSize * 0.5;

      if (node.kind !== "FISH_HOLE") {
        canvas.drawOval(
          Skia.XYWHRect(
            node.x - halfSize * 0.72,
            node.y + halfSize * 0.36,
            node.drawSize * 0.72,
            node.drawSize * 0.24,
          ),
          nodeShadowPaint,
        );
      }

      canvas.drawImageRect(
        resourcesAtlasImage,
        Skia.XYWHRect(frame.x, frame.y, frame.width, frame.height),
        Skia.XYWHRect(
          node.x - halfSize,
          node.y - halfSize * 1.08,
          node.drawSize,
          node.drawSize,
        ),
        isCoolingDown ? dimmedPaint : resPaint,
      );
    }
  }

  // Pass 5: Unified Viewport-Culled 2.5D Depth-Sorted Buildings + Growing Pine Trees
  if (townAtlasImage !== null) {
    const props: DepthSortedProp[] = [];

    for (let i = 0; i < buildings.length; i += 1) {
      const rawBld = buildings[i];

      const isEdited =
        editingBuilding !== null && rawBld.id === editingBuilding.id;

      const bld = isEdited ? editingBuilding : rawBld;

      if (
        bld.blockX < cullWindow.minBx ||
        bld.blockX > cullWindow.maxBx ||
        bld.blockY < cullWindow.minBy ||
        bld.blockY > cullWindow.maxBy
      ) {
        continue;
      }

      const anchorX = VALLEY_BORDER_X + (bld.blockX + 0.5) * VALLEY_BLOCK_PX;

      const baseAnchorY =
        VALLEY_BORDER_Y + (bld.blockY + 0.88) * VALLEY_BLOCK_PX;

      const anchorY = isEdited ? baseAnchorY - 12 : baseAnchorY;
      const flipX = bld.facing === 1 || bld.facing === 3;
      const constructionProgress = getBuildingConstructionProgress(bld, nowMs);

      const isAltarKey =
        bld.spriteKey === "altarFrost" ||
        bld.spriteKey === "altarHearth" ||
        bld.spriteKey === "altarPine";

      const altarImage =
        bld.spriteKey === "altarFrost"
          ? altarFrostImage
          : bld.spriteKey === "altarHearth"
            ? altarHearthImage
            : bld.spriteKey === "altarPine"
              ? altarPineImage
              : null;

      const resolvedSpriteKey: TownSpriteKey =
        isAltarKey
          ? "townHall"
          : constructionProgress >= 1
            ? bld.spriteKey
            : constructionProgress >= 0.66
              ? "constructionScaffold"
              : constructionProgress >= 0.33
                ? "constructionFrame"
                : "constructionFoundation";

      const activeSkinFrames =
        season === "SUMMER"
          ? BUILDING_SKIN_SUMMER_FRAMES
          : BUILDING_SKIN_FRAMES;

      const equippedSkinFrame: AtlasSpriteFrame | undefined =
        !isAltarKey &&
        constructionProgress >= 1 &&
        buildingSkinsAtlasImage !== null &&
        equippedCosmetics !== null
          ? resolvedSpriteKey === "townHall" &&
            equippedCosmetics.townHallSkin !== null &&
            isTownHallSkinKey(equippedCosmetics.townHallSkin)
            ? activeSkinFrames[equippedCosmetics.townHallSkin]
            : resolvedSpriteKey === "guardWatchtower" &&
                equippedCosmetics.watchtowerSkin !== null &&
                isWatchtowerSkinKey(equippedCosmetics.watchtowerSkin)
              ? activeSkinFrames[equippedCosmetics.watchtowerSkin]
              : undefined
          : undefined;

      props.push({
        sortY: baseAnchorY + (isEdited ? 2 : 0),
        spriteKey: resolvedSpriteKey,
        anchorX,
        anchorY,
        drawWidth: bld.drawWidth,
        shadowRx: bld.drawWidth * 0.43,
        shadowRy: bld.drawWidth * 0.15,
        shadowOffsetY: isEdited ? 20 : 8,
        glowRadius:
          isAltarKey || (bld.spriteKey === "hospital" && nightDarkness > 0.15)
            ? isAltarKey
              ? 64
              : Math.round(92 * Math.min(1, nightDarkness * 1.7))
            : 0,
        flipX,
        standaloneImage: isAltarKey ? altarImage : null,
        skinFrame: equippedSkinFrame,
        constructionProgress:
          !isAltarKey && constructionProgress < 1
            ? constructionProgress
            : undefined,
        level: bld.level,
      });
    }

    // Viewport-culled 800s Street Realism Props (Dynamic Wells, Glowing Lanterns, Signposts)
    for (let i = 0; i < valleyProps.length; i += 1) {
      const rawProp = valleyProps[i];

      const isEditedProp =
        editingProp !== null && rawProp.id === editingProp.id;

      const sp = isEditedProp ? editingProp : rawProp;

      const spX = VALLEY_BORDER_X + (sp.blockX + 0.5) * VALLEY_BLOCK_PX;
      const spY = VALLEY_BORDER_Y + (sp.blockY + 0.5) * VALLEY_BLOCK_PX;

      if (
        spX < winX - 180 ||
        spX > winX + winW + 180 ||
        spY < winY - 180 ||
        spY > winY + winH + 180
      ) {
        continue;
      }

      props.push({
        sortY: spY + (isEditedProp ? 2 : 0),
        spriteKey: sp.spriteKey,
        anchorX: spX,
        anchorY: isEditedProp ? spY - 10 : spY,
        drawWidth: sp.drawWidth,
        shadowRx: sp.drawWidth * 0.4,
        shadowRy: sp.drawWidth * 0.15,
        shadowOffsetY: isEditedProp ? 15 : 5,
        glowRadius:
          nightDarkness > 0.15
            ? Math.round((sp.glowRadius ?? 0) * (1 + nightDarkness))
            : (sp.glowRadius ?? 0),
        flipX: false,
      });
    }

    const minVisTx = cullWindow.minBx * BLOCK_GRID_SIZE;
    const maxVisTx = (cullWindow.maxBx + 1) * BLOCK_GRID_SIZE - 1;
    const minVisTy = cullWindow.minBy * BLOCK_GRID_SIZE;
    const maxVisTy = (cullWindow.maxBy + 1) * BLOCK_GRID_SIZE - 1;

    for (let i = 0; i < plantedTrees.length; i += 1) {
      const tree = plantedTrees[i];

      if (
        tree.tileX < minVisTx ||
        tree.tileX > maxVisTx ||
        tree.tileY < minVisTy ||
        tree.tileY > maxVisTy
      ) {
        continue;
      }

      const progress = getTreeGrowthProgress(tree, nowMs);
      const treeScale = resolveTreeVisualScale(progress);
      const drawWidth = Math.round(145 * treeScale);
      const anchorX = VALLEY_BORDER_X + (tree.tileX + 0.5) * VALLEY_TILE_PX;
      const anchorY = VALLEY_BORDER_Y + (tree.tileY + 0.82) * VALLEY_TILE_PX;

      props.push({
        sortY: anchorY,
        spriteKey: resolveTreeSpriteKey(season, progress),
        anchorX,
        anchorY,
        drawWidth,
        shadowRx: drawWidth * 0.34,
        shadowRy: drawWidth * 0.13,
        shadowOffsetY: 4,
        glowRadius: 0,
        flipX: false,
      });
    }

    if (props.length > 0) {
      props.sort((a, b) => a.sortY - b.sortY);

      const shadowPaint = Skia.Paint();

      shadowPaint.setAntiAlias(true);
      shadowPaint.setColor(
        Skia.Color(
          season === "WINTER"
            ? "rgba(116, 152, 206, 0.30)"
            : "rgba(34, 72, 38, 0.24)",
        ),
      );

      const lanternGlowPaint = Skia.Paint();

      lanternGlowPaint.setAntiAlias(true);
      lanternGlowPaint.setColor(
        Skia.Color(
          season === "WINTER"
            ? "rgba(255, 214, 102, 0.28)"
            : "rgba(255, 224, 130, 0.18)",
        ),
      );
      lanternGlowPaint.setMaskFilter(
        Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 18, true),
      );

      const spritePaint = Skia.Paint();

      spritePaint.setAntiAlias(true);

      const tierPillBgPaint = Skia.Paint();

      tierPillBgPaint.setAntiAlias(true);
      tierPillBgPaint.setColor(Skia.Color("#F59E0B"));

      const tierMaxBgPaint = Skia.Paint();

      tierMaxBgPaint.setAntiAlias(true);
      tierMaxBgPaint.setColor(Skia.Color("#D97706"));

      const tierPillBorderPaint = Skia.Paint();

      tierPillBorderPaint.setAntiAlias(true);
      tierPillBorderPaint.setStyle(PaintStyle.Stroke);
      tierPillBorderPaint.setStrokeWidth(2);
      tierPillBorderPaint.setColor(Skia.Color("#78350F"));

      const tierPipPaint = Skia.Paint();

      tierPipPaint.setAntiAlias(true);
      tierPipPaint.setColor(Skia.Color("#FEF3C7"));

      const activeAtlasFrames =
        season === "SUMMER" ? TOWN_SUMMER_ATLAS_FRAMES : TOWN_ATLAS_FRAMES;

      for (let i = 0; i < props.length; i += 1) {
        const item = props[i];

        if (item.standaloneImage !== undefined && item.standaloneImage !== null) {
          const imgW = item.standaloneImage.width();
          const imgH = item.standaloneImage.height();
          const drawH = imgW > 0 ? item.drawWidth * (imgH / imgW) : item.drawWidth;
          const dstX = item.anchorX - item.drawWidth * 0.5;
          const dstY = item.anchorY - drawH * 0.88;

          if (item.glowRadius > 0) {
            canvas.drawOval(
              Skia.XYWHRect(
                item.anchorX - item.glowRadius,
                item.anchorY - item.glowRadius * 0.52,
                item.glowRadius * 2,
                item.glowRadius * 1.04,
              ),
              lanternGlowPaint,
            );
          }

          canvas.drawOval(
            Skia.XYWHRect(
              item.anchorX - item.shadowRx,
              item.anchorY - item.shadowRy + item.shadowOffsetY,
              item.shadowRx * 2,
              item.shadowRy * 2,
            ),
            shadowPaint,
          );

          canvas.drawImageRect(
            item.standaloneImage,
            Skia.XYWHRect(0, 0, imgW, imgH),
            Skia.XYWHRect(dstX, dstY, item.drawWidth, drawH),
            spritePaint,
          );
          continue;
        }

        const drawFromSkinAtlas =
          item.skinFrame !== undefined && buildingSkinsAtlasImage !== null;

        const frame = drawFromSkinAtlas
          ? item.skinFrame
          : activeAtlasFrames[item.spriteKey];

        const drawSourceImage = drawFromSkinAtlas
          ? buildingSkinsAtlasImage
          : townAtlasImage;

        const scale = item.drawWidth / frame.width;
        const drawHeight = frame.height * scale;
        const dstX = item.anchorX - item.drawWidth * frame.anchorX;
        const dstY = item.anchorY - drawHeight * frame.anchorY;

        if (item.glowRadius > 0) {
          canvas.drawOval(
            Skia.XYWHRect(
              item.anchorX - item.glowRadius,
              item.anchorY - item.glowRadius * 0.52,
              item.glowRadius * 2,
              item.glowRadius * 1.04,
            ),
            lanternGlowPaint,
          );
        }

        canvas.drawOval(
          Skia.XYWHRect(
            item.anchorX - item.shadowRx,
            item.anchorY - item.shadowRy + item.shadowOffsetY,
            item.shadowRx * 2,
            item.shadowRy * 2,
          ),
          shadowPaint,
        );

        const srcRect = Skia.XYWHRect(
          frame.x,
          frame.y,
          frame.width,
          frame.height,
        );

        const dstRect = Skia.XYWHRect(dstX, dstY, item.drawWidth, drawHeight);

        if (item.flipX) {
          canvas.save();
          canvas.translate(item.anchorX, 0);
          canvas.scale(-1, 1);
          canvas.translate(-item.anchorX, 0);
          canvas.drawImageRect(drawSourceImage, srcRect, dstRect, spritePaint);
          canvas.restore();
        } else {
          canvas.drawImageRect(drawSourceImage, srcRect, dstRect, spritePaint);
        }

        if (
          item.constructionProgress !== undefined &&
          item.constructionProgress < 1
        ) {
          const barW = Math.min(128, Math.max(76, item.drawWidth * 0.38));
          const barH = 10;
          const barX = item.anchorX - barW / 2;
          const barY = dstY - 16;

          const bgPaint = Skia.Paint();

          bgPaint.setAntiAlias(true);
          bgPaint.setColor(Skia.Color("rgba(24, 18, 12, 0.78)"));
          canvas.drawRRect(
            Skia.RRectXY(Skia.XYWHRect(barX, barY, barW, barH), 5, 5),
            bgPaint,
          );

          const fillPaint = Skia.Paint();

          fillPaint.setAntiAlias(true);
          fillPaint.setColor(Skia.Color("#F5B841"));
          const fillW = Math.max(6, (barW - 4) * item.constructionProgress);
          canvas.drawRRect(
            Skia.RRectXY(Skia.XYWHRect(barX + 2, barY + 2, fillW, barH - 4), 3, 3),
            fillPaint,
          );
        } else if (item.level !== undefined && item.level >= 2) {
          const clampedLvl = Math.min(5, Math.floor(item.level));
          const pillW = 14 + clampedLvl * 8;
          const pillH = 14;
          const pillX = item.anchorX - pillW / 2;
          const pillY = dstY - 18;

          const pillRRect = Skia.RRectXY(
            Skia.XYWHRect(pillX, pillY, pillW, pillH),
            7,
            7,
          );

          canvas.drawRRect(
            pillRRect,
            clampedLvl >= 5 ? tierMaxBgPaint : tierPillBgPaint,
          );
          canvas.drawRRect(pillRRect, tierPillBorderPaint);

          const startPipX = item.anchorX - ((clampedLvl - 1) * 7) / 2;
          const pipCy = pillY + pillH / 2;

          for (let p = 0; p < clampedLvl; p += 1) {
            const pipCx = startPipX + p * 7;

            canvas.drawCircle(pipCx, pipCy, 2.3, tierPipPaint);
          }
        }
      }
    }
  }

  // Pass 6: Map Tombstones for fallen citizens & abandoned towns (zero per-frame cost)
  if (survivalAtlasImage !== null && tombstones.length > 0) {
    const tombPaint = Skia.Paint();
    const tombFrame = SURVIVAL_ATLAS_FRAMES.tombstone;

    const tombSrc = Skia.XYWHRect(
      tombFrame.x,
      tombFrame.y,
      tombFrame.width,
      tombFrame.height,
    );

    tombPaint.setAntiAlias(true);

    for (let i = 0; i < tombstones.length; i += 1) {
      const tomb = tombstones[i];
      const mapTx = 108 + (tomb.tileX - 32);
      const mapTy = 198 + (tomb.tileY - 32);
      const txPx = VALLEY_BORDER_X + mapTx * VALLEY_TILE_PX + (i % 3) * 14;
      const tyPx = VALLEY_BORDER_Y + mapTy * VALLEY_TILE_PX;

      if (
        txPx < winX - 120 ||
        txPx > winX + winW + 120 ||
        tyPx < winY - 120 ||
        tyPx > winY + winH + 120
      ) {
        continue;
      }

      canvas.drawImageRect(
        survivalAtlasImage,
        tombSrc,
        Skia.XYWHRect(txPx - 28, tyPx - 46, 56, 56),
        tombPaint,
      );
    }
  }

  return recorder.finishRecordingAsPicture();
}

const WINTER_MEADOW_ASSET = require("@/assets/land-asset/compiled/winter-snow-tile.webp");
const SUMMER_MEADOW_ASSET = require("@/assets/land-asset/compiled/summer-grass-tile.webp");
const WINTER_FOREST_ASSET = require("@/assets/land-asset/compiled/winter-forest-tile.webp");
const SUMMER_FOREST_ASSET = require("@/assets/land-asset/compiled/summer-forest-tile.webp");
const WINTER_STREET_ASSET = require("@/assets/land-asset/compiled/winter-street-tile.webp");
const SUMMER_STREET_ASSET = require("@/assets/land-asset/compiled/summer-street-tile.webp");
const WINTER_LAKE_ASSET = require("@/assets/land-asset/compiled/winter-lake.webp");
const SUMMER_LAKE_ASSET = require("@/assets/land-asset/compiled/summer-lake.webp");
const SOIL_ASSET = require("@/assets/land-asset/compiled/loamy-soil.webp");
const ALTAR_FROST_ASSET = require("@/assets/altars/compiled/altar-frost.webp");
const ALTAR_HEARTH_ASSET = require("@/assets/altars/compiled/altar-hearth.webp");
const ALTAR_PINE_ASSET = require("@/assets/altars/compiled/altar-pine.webp");
const ALTAR_FROST_SUMMER_ASSET = require("@/assets/altars/compiled/altar-frost-summer.webp");
const ALTAR_HEARTH_SUMMER_ASSET = require("@/assets/altars/compiled/altar-hearth-summer.webp");
const ALTAR_PINE_SUMMER_ASSET = require("@/assets/altars/compiled/altar-pine-summer.webp");
const WINTER_TOWN_ATLAS_ASSET = require("@/assets/game_asset/compiled/town-atlas.webp");
const SUMMER_TOWN_ATLAS_ASSET = require("@/assets/game_asset/compiled/town-atlas-summer.webp");
const WINTER_BUILDING_SKINS_ATLAS_ASSET = getBuildingSkinAtlasAsset();
const SUMMER_BUILDING_SKINS_ATLAS_ASSET = getBuildingSkinSummerAtlasAsset();

/**
 * Race-safe replacement for Skia's `useImage` on dynamic seasonal sources.
 * Skia's built-in `useImage` shares a single `mounted.current` ref across source
 * changes, allowing a larger previous-season texture (e.g. 44KB Summer grass)
 * to finish decoding after a smaller current-season texture (17KB Winter snow)
 * and overwrite it.
 */
function useLatestSkiaImage(source: DataSourceParam): SkImage | null {
  const [loaded, setLoaded] = useState<{
    readonly source: DataSourceParam;
    readonly image: SkImage | null;
  }>({ source, image: null });

  useEffect(() => {
    let cancelled = false;

    void loadData(source, (data) => Skia.Image.MakeImageFromEncoded(data)).then(
      (decoded) => {
        if (!cancelled) {
          setLoaded({ source, image: decoded });
        }
      },
    );

    return () => {
      cancelled = true;
    };
  }, [source]);

  return loaded.source === source ? loaded.image : null;
}

const VILLAGERS_ATLAS_ASSET = require("@/assets/villager-asset/compiled/villagers-atlas.webp");
const HERO_OUTFITS_ATLAS_ASSET = require("@/assets/villager-asset/compiled/hero-outfits-atlas.webp");
const RESOURCES_ATLAS_ASSET = require("@/assets/resource-asset/compiled/resources-atlas.webp");
const SURVIVAL_ATLAS_ASSET = require("@/assets/survival-asset/compiled/survival-atlas.webp");

function getSceneClockMs(): number {
  return Date.now();
}

function computeSceneGrowthSignature(
  plantedTrees: readonly ValleyPlantedTree[],
  plantedCrops: readonly ValleyPlantedCrop[],
  nodeCooldowns: readonly NodeCooldownEntry[],
  valleyTiles: readonly StoredValleyTile[],
  buildings: readonly StoredValleyBuilding[],
  season: Season,
  nowMs: number,
): string {
  let treeMask = 0;

  for (let i = 0; i < plantedTrees.length; i += 1) {
    const t = plantedTrees[i];

    const p =
      t.matureAtMs <= t.plantedAtMs
        ? 1
        : Math.max(
            0,
            Math.min(
              1,
              (nowMs - t.plantedAtMs) / (t.matureAtMs - t.plantedAtMs),
            ),
          );

    const stage = p >= 1 ? 3 : p >= 0.65 ? 2 : p >= 0.3 ? 1 : 0;

    treeMask = (treeMask * 5 + stage) | 0;
  }

  let cropMask = 0;

  for (let i = 0; i < plantedCrops.length; i += 1) {
    const c = plantedCrops[i];

    const p =
      c.matureAtMs <= c.plantedAtMs
        ? 1
        : Math.max(
            0,
            Math.min(
              1,
              (nowMs - c.plantedAtMs) / (c.matureAtMs - c.plantedAtMs),
            ),
          );

    const stage = p >= 1 ? 3 : p >= 0.55 ? 2 : p >= 0.18 ? 1 : 0;

    cropMask = (cropMask * 5 + stage) | 0;
  }

  let frostMask = 0;

  if (season === "WINTER") {
    for (let i = 0; i < valleyTiles.length; i += 1) {
      const tile = valleyTiles[i];

      if (tile.kind === "FARM_SOIL" && tile.refreezeAtMs !== null) {
        const remaining = tile.refreezeAtMs - nowMs;
        const frostState = remaining <= 0 ? 2 : remaining <= 25_000 ? 1 : 0;

        frostMask = (frostMask * 3 + frostState) | 0;
      }
    }
  }

  let cooldownHash = 0;
  let activeCooldowns = 0;

  for (let i = 0; i < nodeCooldowns.length; i += 1) {
    const entry = nodeCooldowns[i];

    if (entry.readyAtMs > nowMs) {
      activeCooldowns += 1;
      cooldownHash =
        (cooldownHash * 31 + entry.id.charCodeAt(entry.id.length - 1)) | 0;
    }
  }

  let buildMask = 0;

  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];
    const p = getBuildingConstructionProgress(b, nowMs);
    const stage = p >= 1 ? 3 : p >= 0.66 ? 2 : p >= 0.33 ? 1 : 0;

    const lvl =
      b.level !== undefined && b.level >= 2
        ? Math.min(5, Math.floor(b.level))
        : 1;

    buildMask = (buildMask * 31 + stage * 6 + lvl) | 0;
  }

  return `${plantedTrees.length}:${treeMask}|${plantedCrops.length}:${cropMask}|${frostMask}|${activeCooldowns}:${cooldownHash}|${buildings.length}:${buildMask}`;
}

function TownMapCanvasImpl({
  season,
  nowMs,
  paused = false,
  buildings,
  villagers,
  editingBuilding,
  editingProp = null,
  isEditPlacementValid,
  valleyTiles,
  valleyProps = DEFAULT_VALLEY_PROPS,
  plantedTrees,
  plantedCrops,
  nodeCooldowns,
  focusedVillagerIndex,
  nightDarkness = 0,
  weddingActive = false,
  raidLockdownActive = false,
  tombstones = [],
  remoteVisitors = [],
  travellers = [],
  heroRoleRow = VILLAGER_ROLE_ROW.hero,
  heroOutfit,
  equippedCosmetics,
  heroWorkplaceTarget = null,
  liveIntentBridgeRef,
  onSelectVillager,
  onMoveEditingBuilding,
  onMoveEditingProp,
  onHarvestWorldNode,
  onOpenTownHall,
  onTileTap,
  onBlockLongPress,
}: TownMapCanvasProps) {
  const { width, height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const [initialEpochMs] = useState<number>(() => Date.now());
  const mountEpochShared = useSharedValue<number>(initialEpochMs);
  const clock = useSharedValue<number>(0);

  const frameLoop = useFrameCallback(() => {
    "worklet";
    clock.set(Date.now() - mountEpochShared.get());
  }, !paused);

  useEffect(() => {
    frameLoop.setActive(!paused);
  }, [paused, frameLoop]);

  // Load only the active season's atlases & tiles via race-safe hook so stale decodes never mix Summer grass with Winter buildings
  const activeMeadow = useLatestSkiaImage(
    season === "WINTER" ? WINTER_MEADOW_ASSET : SUMMER_MEADOW_ASSET,
  );

  const activeForest = useLatestSkiaImage(
    season === "WINTER" ? WINTER_FOREST_ASSET : SUMMER_FOREST_ASSET,
  );

  const activeStreet = useLatestSkiaImage(
    season === "WINTER" ? WINTER_STREET_ASSET : SUMMER_STREET_ASSET,
  );

  const activeLake = useLatestSkiaImage(
    season === "WINTER" ? WINTER_LAKE_ASSET : SUMMER_LAKE_ASSET,
  );

  const soilImage = useImage(SOIL_ASSET);

  const altarFrostImage = useLatestSkiaImage(
    season === "SUMMER" ? ALTAR_FROST_SUMMER_ASSET : ALTAR_FROST_ASSET,
  );

  const altarHearthImage = useLatestSkiaImage(
    season === "SUMMER" ? ALTAR_HEARTH_SUMMER_ASSET : ALTAR_HEARTH_ASSET,
  );

  const altarPineImage = useLatestSkiaImage(
    season === "SUMMER" ? ALTAR_PINE_SUMMER_ASSET : ALTAR_PINE_ASSET,
  );

  const [persistedCosmetics, setPersistedCosmetics] =
    useState<EquippedCosmetics>(() => {
      ensureCosmeticStorageRegistered();

      return loadEquippedCosmetics();
    });

  useEffect(() => {
    ensureCosmeticStorageRegistered();

    return subscribeEquippedCosmetics((next) => {
      setPersistedCosmetics(next);
    });
  }, []);

  const activeCosmetics = equippedCosmetics ?? persistedCosmetics;
  const effectiveHeroOutfit = heroOutfit ?? activeCosmetics.heroOutfit;

  const activeTownAtlas = useLatestSkiaImage(
    season === "SUMMER" ? SUMMER_TOWN_ATLAS_ASSET : WINTER_TOWN_ATLAS_ASSET,
  );

  const activeBuildingSkinsAtlas = useLatestSkiaImage(
    season === "SUMMER"
      ? SUMMER_BUILDING_SKINS_ATLAS_ASSET
      : WINTER_BUILDING_SKINS_ATLAS_ASSET,
  );

  const villagersAtlasImage = useImage(VILLAGERS_ATLAS_ASSET);
  const heroOutfitsAtlasImage = useImage(HERO_OUTFITS_ATLAS_ASSET);
  const resourcesAtlasImage = useImage(RESOURCES_ATLAS_ASSET);
  const survivalAtlasImage = useImage(SURVIVAL_ATLAS_ASSET);

  // Controllable Founder Yeti Hero (UI-thread Reanimated position, 0 React re-renders per frame)
  const heroX = useSharedValue(VALLEY_SPAWN_FOCUS_X);
  const heroY = useSharedValue(VALLEY_SPAWN_FOCUS_Y);
  const heroDir = useSharedValue(0);

  // Always render the player's chosen Wardrobe outfit independently of occupation
  const useCustomOutfitAtlas = heroOutfitsAtlasImage !== null;

  const effectiveHeroRow = useCustomOutfitAtlas
    ? HERO_OUTFIT_ROW[effectiveHeroOutfit]
    : heroRoleRow;

  const heroRoleRowShared = useSharedValue<number>(effectiveHeroRow);

  useEffect(() => {
    heroRoleRowShared.set(effectiveHeroRow);
  }, [effectiveHeroRow, heroRoleRowShared]);

  const heroRingRect = useDerivedValue(() => {
    return Skia.XYWHRect(heroX.get() - 22, heroY.get() - 10, 44, 20);
  });

  const heroSprites = useRectBuffer(1, (rect) => {
    "worklet";
    const col = heroDir.get() * VILLAGER_FRAMES_PER_DIR;

    rect.setXYWH(
      col * VILLAGER_CELL_SIZE,
      heroRoleRowShared.get() * VILLAGER_CELL_SIZE,
      VILLAGER_CELL_SIZE,
      VILLAGER_CELL_SIZE,
    );
  });

  const heroTransforms = useRSXformBuffer(1, (val) => {
    "worklet";
    const s = NPC_SPRITE_SCALE * 1.06;

    val.set(
      s,
      0,
      heroX.get() - VILLAGER_FEET_ANCHOR_X * s,
      heroY.get() - VILLAGER_FEET_ANCHOR_Y * s,
    );
  });

  const visitorsPicture = useMemo<SkPicture | null>(() => {
    if (villagersAtlasImage === null || remoteVisitors.length === 0) {
      return null;
    }

    const recorder = Skia.PictureRecorder();

    const canvas = recorder.beginRecording(
      Skia.XYWHRect(0, 0, VALLEY_WORLD_WIDTH, VALLEY_WORLD_HEIGHT),
    );

    const ringPaint = Skia.Paint();

    ringPaint.setAntiAlias(true);
    ringPaint.setStyle(PaintStyle.Stroke);
    ringPaint.setStrokeWidth(3);
    ringPaint.setColor(Skia.Color("#40A7FC"));

    const spritePaint = Skia.Paint();

    spritePaint.setAntiAlias(true);

    const srcRect = Skia.XYWHRect(
      0,
      VILLAGER_ROLE_ROW.hero * VILLAGER_CELL_SIZE,
      VILLAGER_CELL_SIZE,
      VILLAGER_CELL_SIZE,
    );

    const drawSize = VILLAGER_CELL_SIZE * NPC_SPRITE_SCALE;

    for (let i = 0; i < remoteVisitors.length; i += 1) {
      const v = remoteVisitors[i];
      const wx = VALLEY_BORDER_X + (v.tileX + 0.5) * VALLEY_TILE_PX;
      const wy = VALLEY_BORDER_Y + (v.tileY + 0.5) * VALLEY_TILE_PX;

      canvas.drawOval(Skia.XYWHRect(wx - 20, wy - 9, 40, 18), ringPaint);
      canvas.drawImageRect(
        villagersAtlasImage,
        srcRect,
        Skia.XYWHRect(
          wx - VILLAGER_FEET_ANCHOR_X * NPC_SPRITE_SCALE,
          wy - VILLAGER_FEET_ANCHOR_Y * NPC_SPRITE_SCALE,
          drawSize,
          drawSize,
        ),
        spritePaint,
      );
    }

    return recorder.finishRecordingAsPicture();
  }, [villagersAtlasImage, remoteVisitors]);

  const navGrid = useMemo(
    () => buildValleyNavGrid(buildings, valleyTiles, plantedCrops, valleyProps),
    [buildings, valleyTiles, plantedCrops, valleyProps],
  );

  const navGridRef = useRef<ValleyNavGrid>(navGrid);
  const buildingsRef = useRef<readonly StoredValleyBuilding[]>(buildings);
  const villagersRef = useRef<readonly TownVillagerProfile[]>(villagers);

  const initialRoutes = useMemo(
    () =>
      createInitialVillagerRoutes(
        buildings,
        navGrid,
        villagers,
        nightDarkness >= 0.42,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const routesRef = useRef<VillagerRouteSegment[]>(initialRoutes);
  const routeStepCounterRef = useRef<number>(1);
  const mountEpochMsRef = useRef<number>(initialEpochMs);

  const villagerRouteBuffer = useSharedValue<number[]>(
    packVillagerRoutesToFlatBuffer(initialRoutes, villagers),
  );

  const travellerRouteBuffer = useSharedValue<number[]>(
    packTravellersToFlatBuffer(travellers, initialEpochMs),
  );

  useEffect(() => {
    travellerRouteBuffer.set(
      packTravellersToFlatBuffer(travellers, mountEpochMsRef.current),
    );
  }, [travellers, travellerRouteBuffer]);

  const focusedIdxShared = useSharedValue<number>(focusedVillagerIndex ?? -1);

  const isEditingBuildingShared = useSharedValue<boolean>(
    editingBuilding !== null,
  );

  const isEditingPropShared = useSharedValue<boolean>(editingProp !== null);

  const raidLockdownActiveShared = useSharedValue<number>(
    raidLockdownActive ? 1 : 0,
  );

  const townHallBlockXShared = useSharedValue<number>(27);
  const townHallBlockYShared = useSharedValue<number>(46);
  const isWinterShared = useSharedValue<number>(season === "WINTER" ? 1 : 0);

  useEffect(() => {
    isWinterShared.set(season === "WINTER" ? 1 : 0);
  }, [season, isWinterShared]);

  useEffect(() => {
    focusedIdxShared.set(focusedVillagerIndex ?? -1);
  }, [focusedVillagerIndex, focusedIdxShared]);

  useEffect(() => {
    isEditingBuildingShared.set(editingBuilding !== null);
  }, [editingBuilding, isEditingBuildingShared]);

  useEffect(() => {
    isEditingPropShared.set(editingProp !== null);
  }, [editingProp, isEditingPropShared]);

  useEffect(() => {
    raidLockdownActiveShared.set(raidLockdownActive ? 1 : 0);
  }, [raidLockdownActive, raidLockdownActiveShared]);

  useEffect(() => {
    const hall = buildings.find(
      (b) => b.spriteKey === "townHall" || b.id === "bld_town_hall",
    );

    if (hall !== undefined) {
      townHallBlockXShared.set(hall.blockX);
      townHallBlockYShared.set(hall.blockY);
    } else {
      townHallBlockXShared.set(-1);
      townHallBlockYShared.set(-1);
    }
  }, [buildings, townHallBlockXShared, townHallBlockYShared]);

  // Sync dynamic villagers (residential growth + single-Mayor role changes) into live routes & Skia buffer
  useEffect(() => {
    villagersRef.current = villagers;

    let changed = false;
    const current = routesRef.current;

    if (villagers.length > current.length) {
      const freshAll = createInitialVillagerRoutes(
        buildingsRef.current,
        navGridRef.current,
        villagers,
      );

      for (let i = current.length; i < freshAll.length; i += 1) {
        current.push(freshAll[i]);
      }

      changed = true;
    } else if (villagers.length < current.length) {
      current.length = villagers.length;
      changed = true;
    }

    const limit = Math.min(current.length, villagers.length);
    const prevBuf = villagerRouteBuffer.get();

    for (let i = 0; i < limit; i += 1) {
      const base = i * VILLAGER_BUFFER_STRIDE;
      const expectedCombatant = isCombatantVillagerRole(villagers[i].role) ? 1 : 0;

      if (
        current[i].roleRow !== villagers[i].roleRow ||
        (base + 11 < prevBuf.length && prevBuf[base + 11] !== expectedCombatant)
      ) {
        current[i] = { ...current[i], roleRow: villagers[i].roleRow };
        changed = true;
      }
    }

    if (changed) {
      villagerRouteBuffer.set(
        packVillagerRoutesToFlatBuffer(current, villagers),
      );
    }
  }, [villagers, villagerRouteBuffer]);

  // Sync live walkability grid & immediately re-route any villager blocked by a moved building
  useEffect(() => {
    navGridRef.current = navGrid;
    buildingsRef.current = buildings;

    if (mountEpochMsRef.current === 0) {
      return;
    }

    const nowClockMs = Date.now() - mountEpochMsRef.current;

    routeStepCounterRef.current += 1;
    routesRef.current = rerouteBlockedVillagers(
      routesRef.current,
      buildings,
      navGrid,
      nowClockMs,
      routeStepCounterRef.current,
      villagersRef.current,
    );
    villagerRouteBuffer.set(
      packVillagerRoutesToFlatBuffer(routesRef.current, villagersRef.current),
    );
  }, [buildings, navGrid, villagerRouteBuffer]);

  // Zero-rerender imperative bridge: WebSocket `NPC_INTENT` updates Skia RSXform SharedValue directly!
  useEffect(() => {
    if (liveIntentBridgeRef === undefined) {
      return;
    }

    liveIntentBridgeRef.current = (
      villagerIndex: number,
      targetNodeId: StreetNodeId,
      isIndoors: boolean,
      _durationMs: number,
      serverRoute?: readonly ServerPolylineWaypoint[],
      _navVersion?: number,
    ): void => {
      if (villagerIndex < 0 || villagerIndex >= routesRef.current.length) {
        return;
      }

      if (mountEpochMsRef.current === 0) {
        mountEpochMsRef.current = Date.now();
      }

      const nowClockMs = Date.now() - mountEpochMsRef.current;
      const prev = routesRef.current[villagerIndex];

      // Use server-computed polyline directly when available (zero client A* cost); fallback to local A* offline
      const updatedSeg =
        serverRoute !== undefined && serverRoute.length > 0
          ? routeVillagerAlongServerPolyline(
              prev,
              serverRoute,
              targetNodeId,
              isIndoors,
              navGridRef.current,
              nowClockMs,
              villagersRef.current,
            )
          : routeVillagerToNodeWithAStar(
              prev,
              targetNodeId,
              isIndoors,
              navGridRef.current,
              nowClockMs,
              villagersRef.current,
            );

      routesRef.current[villagerIndex] = updatedSeg;

      const profile = villagersRef.current[updatedSeg.villagerIndex];
      const isHeroVal = profile !== undefined && profile.isHero ? 1 : 0;
      const isIndoorsVal = updatedSeg.isIndoors ? 1 : 0;

      const isCombatantVal =
        profile !== undefined && isCombatantVillagerRole(profile.role) ? 1 : 0;

      const base = villagerIndex * VILLAGER_BUFFER_STRIDE;

      // Mutate only the 12 floats for this villager in place (zero full-array copy!)
      villagerRouteBuffer.modify((buf) => {
        "worklet";

        if (base + 11 < buf.length) {
          buf[base] = updatedSeg.roleRow;
          buf[base + 1] = updatedSeg.fromX;
          buf[base + 2] = updatedSeg.fromY;
          buf[base + 3] = updatedSeg.toX;
          buf[base + 4] = updatedSeg.toY;
          buf[base + 5] = updatedSeg.departClockMs;
          buf[base + 6] = updatedSeg.arriveClockMs;
          buf[base + 7] = updatedSeg.facingDir;
          buf[base + 8] = updatedSeg.phaseSeed;
          buf[base + 9] = isHeroVal;
          buf[base + 10] = isIndoorsVal;
          buf[base + 11] = isCombatantVal;
        }

        return buf;
      });
    };

    return () => {
      liveIntentBridgeRef.current = null;
    };
  }, [liveIntentBridgeRef, villagerRouteBuffer]);

  const isNightActive = nightDarkness >= 0.42;
  const isNightRef = useRef(isNightActive);

  useEffect(() => {
    const wasNight = isNightRef.current;

    isNightRef.current = isNightActive;

    // When night falls (or dawn breaks), wake waiting walkers so civilians promptly head indoors (or emerge at dawn)
    if (wasNight !== isNightActive && mountEpochMsRef.current > 0) {
      const nowClockMs = Date.now() - mountEpochMsRef.current;
      const cur = routesRef.current;

      for (let i = 0; i < cur.length; i += 1) {
        const seg = cur[i];

        if (seg.tileQueue.length === 0 && seg.pauseUntilClockMs > nowClockMs + 1200) {
          cur[i] = {
            ...seg,
            pauseUntilClockMs: nowClockMs + 150 + (i % 6) * 180,
          };
        }
      }
    }
  }, [isNightActive]);

  // Exact-wakeup JS scheduler: wakes ONLY when a villager finishes a walk leg, and pauses completely when a modal is open
  useEffect(() => {
    if (paused) {
      return;
    }

    if (mountEpochMsRef.current === 0) {
      mountEpochMsRef.current = Date.now();
    }

    let timerId: ReturnType<typeof setTimeout> | null = null;
    let isCancelled = false;

    const tickRoutes = (): void => {
      if (isCancelled) {
        return;
      }

      const nowClockMs = Date.now() - mountEpochMsRef.current;
      const current = routesRef.current;
      let changed = false;
      let nextWakeupClockMs = Number.POSITIVE_INFINITY;

      for (let i = 0; i < current.length; i += 1) {
        let seg = current[i];

        if (nowClockMs >= seg.pauseUntilClockMs) {
          routeStepCounterRef.current += 1;
          seg = advanceVillagerRoute(
            seg,
            nowClockMs,
            routeStepCounterRef.current,
            buildingsRef.current,
            navGridRef.current,
            villagersRef.current,
            isNightRef.current,
          );
          current[i] = seg;
          changed = true;
        }

        if (seg.pauseUntilClockMs < nextWakeupClockMs) {
          nextWakeupClockMs = seg.pauseUntilClockMs;
        }
      }

      if (changed) {
        villagerRouteBuffer.set(
          packVillagerRoutesToFlatBuffer(current, villagersRef.current),
        );
      }

      const delayMs = Number.isFinite(nextWakeupClockMs)
        ? Math.max(45, Math.min(2000, nextWakeupClockMs - nowClockMs + 20))
        : 1000;

      timerId = setTimeout(tickRoutes, delayMs);
    };

    tickRoutes();

    return () => {
      isCancelled = true;

      if (timerId !== null) {
        clearTimeout(timerId);
      }
    };
  }, [paused, villagerRouteBuffer]);

  const villagerSprites = useRectBuffer(MAX_TOWN_VILLAGERS, (rect, index) => {
    "worklet";
    const buf = villagerRouteBuffer.get();
    const base = index * VILLAGER_BUFFER_STRIDE;

    if (base + 11 >= buf.length) {
      rect.setXYWH(0, 0, 0, 0);

      return;
    }

    if (raidLockdownActiveShared.get() === 1 && buf[base + 11] !== 1) {
      rect.setXYWH(0, 0, 0, 0);

      return;
    }

    const roleRow = buf[base];
    const fromX = buf[base + 1];
    const fromY = buf[base + 2];
    const toX = buf[base + 3];
    const toY = buf[base + 4];
    const departMs = buf[base + 5];
    const arriveMs = buf[base + 6];
    const facingDir = buf[base + 7];
    const phaseSeed = buf[base + 8];

    const nowClock = clock.get();
    const duration = arriveMs - departMs;

    const isMoving =
      duration > 1 && nowClock >= departMs && nowClock < arriveMs;

    let frameIdx = 0;

    if (isMoving) {
      const t = (nowClock - departMs) / duration;
      const dx = toX - fromX;
      const dy = toY - fromY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const stepPhase = (t * dist) / 22 + phaseSeed;

      frameIdx = Math.floor(stepPhase) % VILLAGER_FRAMES_PER_DIR;
    }

    const sx =
      (facingDir * VILLAGER_FRAMES_PER_DIR + frameIdx) * VILLAGER_CELL_SIZE;

    const sy = roleRow * VILLAGER_CELL_SIZE;

    rect.setXYWH(sx, sy, VILLAGER_CELL_SIZE, VILLAGER_CELL_SIZE);
  });

  const villagerTransforms = useRSXformBuffer(
    MAX_TOWN_VILLAGERS,
    (val, index) => {
      "worklet";
      const buf = villagerRouteBuffer.get();
      const base = index * VILLAGER_BUFFER_STRIDE;

      if (base + 11 >= buf.length) {
        val.set(0, 0, -9999, -9999);

        return;
      }

      if (raidLockdownActiveShared.get() === 1 && buf[base + 11] !== 1) {
        val.set(0, 0, -9999, -9999);

        return;
      }

      const isIndoors = buf[base + 10];
      const fromX = buf[base + 1];
      const fromY = buf[base + 2];
      const toX = buf[base + 3];
      const toY = buf[base + 4];
      const departMs = buf[base + 5];
      const arriveMs = buf[base + 6];
      const phaseSeed = buf[base + 8];

      const nowClock = clock.get();

      // Only hide once the villager has actually walked to and reached the building door!
      if (isIndoors === 1 && nowClock >= arriveMs) {
        val.set(0, 0, -9999, -9999);

        return;
      }

      const duration = arriveMs - departMs;

      const isMoving =
        duration > 1 && nowClock >= departMs && nowClock < arriveMs;

      const t =
        duration > 1
          ? Math.max(0, Math.min(1, (nowClock - departMs) / duration))
          : 1;

      const wx = fromX + (toX - fromX) * t;
      const wy = fromY + (toY - fromY) * t;

      let bobY = 0;

      if (isMoving) {
        const dx = toX - fromX;
      const dy = toY - fromY;
      const dist = Math.sqrt(dx * dx + dy * dy);
        const stepPhase = (t * dist) / 22 + phaseSeed;

        bobY = -Math.abs(Math.sin(stepPhase * Math.PI)) * 2.8;
      }

      const spriteScale = NPC_SPRITE_SCALE;
      const tx = wx - VILLAGER_CELL_SIZE * VILLAGER_FEET_ANCHOR_X * spriteScale;

      const ty =
        wy + bobY - VILLAGER_CELL_SIZE * VILLAGER_FEET_ANCHOR_Y * spriteScale;

      val.set(spriteScale, 0, tx, ty);
    },
  );

  const travellerSprites = useRectBuffer(MAX_TOWN_TRAVELLERS, (rect, index) => {
    "worklet";

    if (raidLockdownActiveShared.get() === 1) {
      rect.setXYWH(0, 0, 0, 0);

      return;
    }

    const buf = travellerRouteBuffer.get();
    const base = index * TRAVELLER_BUFFER_STRIDE;

    if (base + TRAVELLER_HEADER_FLOATS + 1 >= buf.length || buf[base + 5] !== 1) {
      rect.setXYWH(0, 0, 0, 0);

      return;
    }

    const roleRow = buf[base];
    const departMs = buf[base + 1];
    const arriveMs = buf[base + 2];
    const wpCount = buf[base + 3];
    const phaseSeed = buf[base + 4];
    const nowClock = clock.get();
    const duration = arriveMs - departMs;

    let facingDir = 0;
    let frameIdx = 0;

    if (wpCount >= 2 && duration > 1 && nowClock >= departMs && nowClock < arriveMs) {
      const t = (nowClock - departMs) / duration;
      const segFloat = t * (wpCount - 1);
      const segIdx = Math.min(wpCount - 2, Math.floor(segFloat));
      const x0 = buf[base + TRAVELLER_HEADER_FLOATS + segIdx * 2];
      const y0 = buf[base + TRAVELLER_HEADER_FLOATS + segIdx * 2 + 1];
      const x1 = buf[base + TRAVELLER_HEADER_FLOATS + (segIdx + 1) * 2];
      const y1 = buf[base + TRAVELLER_HEADER_FLOATS + (segIdx + 1) * 2 + 1];
      const dx = x1 - x0;
      const dy = y1 - y0;

      if (Math.abs(dx) > Math.abs(dy)) {
        facingDir = dx >= 0 ? 2 : 1;
      } else if (Math.abs(dy) > 0.01) {
        facingDir = dy >= 0 ? 0 : 3;
      }

      const stepPhase = t * (wpCount - 1) * 2.4 + phaseSeed;

      frameIdx = Math.floor(stepPhase) % VILLAGER_FRAMES_PER_DIR;
    }

    const sx =
      (facingDir * VILLAGER_FRAMES_PER_DIR + frameIdx) * VILLAGER_CELL_SIZE;

    const sy = roleRow * VILLAGER_CELL_SIZE;

    rect.setXYWH(sx, sy, VILLAGER_CELL_SIZE, VILLAGER_CELL_SIZE);
  });

  const travellerTransforms = useRSXformBuffer(
    MAX_TOWN_TRAVELLERS,
    (val, index) => {
      "worklet";

      if (raidLockdownActiveShared.get() === 1) {
        val.set(0, 0, -9999, -9999);

        return;
      }

      const buf = travellerRouteBuffer.get();
      const base = index * TRAVELLER_BUFFER_STRIDE;

      if (
        base + TRAVELLER_HEADER_FLOATS + 1 >= buf.length ||
        buf[base + 5] !== 1
      ) {
        val.set(0, 0, -9999, -9999);

        return;
      }

      const departMs = buf[base + 1];
      const arriveMs = buf[base + 2];
      const wpCount = buf[base + 3];
      const phaseSeed = buf[base + 4];
      const nowClock = clock.get();
      const duration = arriveMs - departMs;

      let wx = buf[base + TRAVELLER_HEADER_FLOATS];
      let wy = buf[base + TRAVELLER_HEADER_FLOATS + 1];
      let bobY = 0;

      if (wpCount >= 2) {
        const t =
          duration > 1
            ? Math.max(0, Math.min(1, (nowClock - departMs) / duration))
            : 1;

        const segFloat = t * (wpCount - 1);
        const segIdx = Math.min(wpCount - 2, Math.floor(segFloat));
        const segT = segFloat - segIdx;
        const x0 = buf[base + TRAVELLER_HEADER_FLOATS + segIdx * 2];
        const y0 = buf[base + TRAVELLER_HEADER_FLOATS + segIdx * 2 + 1];
        const x1 = buf[base + TRAVELLER_HEADER_FLOATS + (segIdx + 1) * 2];
        const y1 = buf[base + TRAVELLER_HEADER_FLOATS + (segIdx + 1) * 2 + 1];

        wx = x0 + (x1 - x0) * segT;
        wy = y0 + (y1 - y0) * segT;

        if (duration > 1 && nowClock >= departMs && nowClock < arriveMs) {
          const stepPhase = t * (wpCount - 1) * 2.4 + phaseSeed;

          bobY = -Math.abs(Math.sin(stepPhase * Math.PI)) * 2.6;
        }
      }

      const spriteScale = NPC_SPRITE_SCALE;
      const tx = wx - VILLAGER_CELL_SIZE * VILLAGER_FEET_ANCHOR_X * spriteScale;

      const ty =
        wy + bobY - VILLAGER_CELL_SIZE * VILLAGER_FEET_ANCHOR_Y * spriteScale;

      val.set(spriteScale, 0, tx, ty);
    },
  );

  const focusedRingRect = useDerivedValue(() => {
    const idx = focusedIdxShared.get();
    const buf = villagerRouteBuffer.get();
    const activeCount = Math.floor(buf.length / VILLAGER_BUFFER_STRIDE);

    if (idx < 0 || idx >= activeCount) {
      return Skia.XYWHRect(-9999, -9999, 0, 0);
    }

    const base = idx * VILLAGER_BUFFER_STRIDE;
    const arriveMs = buf[base + 6];
    const nowClock = clock.get();

    if (
      (raidLockdownActiveShared.get() === 1 && buf[base + 11] !== 1) ||
      (buf[base + 10] === 1 && nowClock >= arriveMs)
    ) {
      return Skia.XYWHRect(-9999, -9999, 0, 0);
    }

    const fromX = buf[base + 1];
    const fromY = buf[base + 2];
    const toX = buf[base + 3];
    const toY = buf[base + 4];
    const departMs = buf[base + 5];
    const duration = arriveMs - departMs;

    const t =
      duration > 1
        ? Math.max(0, Math.min(1, (nowClock - departMs) / duration))
        : 1;

    const wx = fromX + (toX - fromX) * t;
    const wy = fromY + (toY - fromY) * t;

    return Skia.XYWHRect(wx - 32, wy - 14, 64, 26);
  });

  const minScale = Math.max(
    width / VALLEY_WORLD_WIDTH,
    height / VALLEY_WORLD_HEIGHT,
    width / (MAX_ZOOM_OUT_HORIZONTAL_BLOCKS * VALLEY_BLOCK_PX),
  );

  const initialScale = Math.max(minScale, INITIAL_SCALE);

  const clampX = useCallback(
    (rawX: number, scale: number): number => {
      "worklet";
      const minX = width - VALLEY_WORLD_WIDTH * scale;

      return Math.max(minX, Math.min(0, rawX));
    },
    [width],
  );

  const clampY = useCallback(
    (rawY: number, scale: number): number => {
      "worklet";
      const minY = height - VALLEY_WORLD_HEIGHT * scale;

      return Math.max(minY, Math.min(0, rawY));
    },
    [height],
  );

  const initialX = clampX(
    width * 0.5 - VALLEY_SPAWN_FOCUS_X * initialScale,
    initialScale,
  );

  const initialY = clampY(
    height * 0.5 - VALLEY_SPAWN_FOCUS_Y * initialScale,
    initialScale,
  );

  const initialWindow = useMemo(
    () => computeCullWindow(initialX, initialY, initialScale, width, height),
    [initialX, initialY, initialScale, width, height],
  );

  const [cullWindow, setCullWindow] =
    useState<VisibleBlockWindow>(initialWindow);

  const camX = useSharedValue(initialX);
  const camY = useSharedValue(initialY);
  const camScale = useSharedValue(initialScale);
  const isPinchingShared = useSharedValue(0);
  const prevPinchScale = useSharedValue(1);
  const prevFocalX = useSharedValue(0);
  const prevFocalY = useSharedValue(0);
  const gestureCooldownUntilClock = useSharedValue(0);

  const recMinBx = useSharedValue(initialWindow.minBx);
  const recMaxBx = useSharedValue(initialWindow.maxBx);

  useEffect(() => {
    if (heroWorkplaceTarget === null) {
      return;
    }

    const targetWx = heroWorkplaceTarget.worldX;
    const targetWy = heroWorkplaceTarget.worldY;
    const dx = targetWx - heroX.get();
    const dy = targetWy - heroY.get();

    if (Math.abs(dx) > Math.abs(dy)) {
      heroDir.set(dx >= 0 ? 1 : 2);
    } else {
      heroDir.set(dy >= 0 ? 0 : 3);
    }

    const sc = camScale.get();
    const nextCamX = clampX(width * 0.5 - targetWx * sc, sc);
    const nextCamY = clampY(height * 0.5 - targetWy * sc, sc);

    if (reducedMotion) {
      heroX.set(targetWx);
      heroY.set(targetWy);
      camX.set(nextCamX);
      camY.set(nextCamY);
    } else {
      const dist = Math.hypot(dx, dy);
      const walkMs = Math.max(320, Math.min(2000, Math.round(dist * 2.8)));

      heroX.set(withTiming(targetWx, { duration: walkMs }));
      heroY.set(withTiming(targetWy, { duration: walkMs }));
      camX.set(withTiming(nextCamX, { duration: 480 }));
      camY.set(withTiming(nextCamY, { duration: 480 }));
    }
  }, [
    heroWorkplaceTarget,
    camScale,
    camX,
    camY,
    clampX,
    clampY,
    height,
    heroDir,
    heroX,
    heroY,
    reducedMotion,
    width,
  ]);
  const recMinBy = useSharedValue(initialWindow.minBy);
  const recMaxBy = useSharedValue(initialWindow.maxBy);

  const nightLightsActive = nightDarkness > 0.15;
  const pictureNightLevel = nightLightsActive ? 0.58 : 0;

  const sceneGrowthSig = `${computeSceneGrowthSignature(
    plantedTrees,
    plantedCrops,
    nodeCooldowns,
    valleyTiles,
    buildings,
    season,
    nowMs,
  )}|t:${tombstones.length}|nl:${nightLightsActive ? 1 : 0}|w:${weddingActive ? 1 : 0}`;

  const effectiveSceneNowMs = useMemo(() => {
    void sceneGrowthSig;

    return getSceneClockMs();
  }, [sceneGrowthSig]);

  const worldPicture = useMemo(
    () =>
      recordVisibleWorldPicture(
        cullWindow,
        season,
        effectiveSceneNowMs,
        activeMeadow,
        activeForest,
        activeStreet,
        activeLake,
        soilImage,
        activeTownAtlas,
        resourcesAtlasImage,
        survivalAtlasImage,
        buildings,
        editingBuilding,
        editingProp,
        isEditPlacementValid,
        valleyTiles,
        valleyProps,
        plantedTrees,
        plantedCrops,
        nodeCooldowns,
        tombstones,
        pictureNightLevel,
        weddingActive,
        altarFrostImage,
        altarHearthImage,
        altarPineImage,
        activeBuildingSkinsAtlas,
        activeCosmetics,
      ),
    [
      cullWindow,
      season,
      effectiveSceneNowMs,
      activeMeadow,
      activeForest,
      activeStreet,
      activeLake,
      soilImage,
      activeTownAtlas,
      resourcesAtlasImage,
      survivalAtlasImage,
      buildings,
      editingBuilding,
      editingProp,
      isEditPlacementValid,
      valleyTiles,
      valleyProps,
      plantedTrees,
      plantedCrops,
      nodeCooldowns,
      tombstones,
      pictureNightLevel,
      weddingActive,
      altarFrostImage,
      altarHearthImage,
      altarPineImage,
      activeBuildingSkinsAtlas,
      activeCosmetics,
    ],
  );

  const cameraTransform = useDerivedValue(() => {
    const cx = camX.get();
    const cy = camY.get();
    const sc = camScale.get();

    const viewLeft = -cx / sc;
    const viewTop = -cy / sc;
    const viewRight = (width - cx) / sc;
    const viewBottom = (height - cy) / sc;

    const invBlock = 1 / VALLEY_BLOCK_PX;
    const visMinBx = Math.floor((viewLeft - VALLEY_BORDER_X) * invBlock);
    const visMaxBx = Math.floor((viewRight - VALLEY_BORDER_X) * invBlock);
    const visMinBy = Math.floor((viewTop - VALLEY_BORDER_Y) * invBlock);
    const visMaxBy = Math.floor((viewBottom - VALLEY_BORDER_Y) * invBlock);

    const curMinBx = recMinBx.get();
    const curMaxBx = recMaxBx.get();
    const curMinBy = recMinBy.get();
    const curMaxBy = recMaxBy.get();

    const needUpdate =
      (visMinBx - HYSTERESIS_MARGIN_BLOCKS < curMinBx &&
        curMinBx > MIN_TOTAL_BX) ||
      (visMaxBx + HYSTERESIS_MARGIN_BLOCKS > curMaxBx &&
        curMaxBx < MAX_TOTAL_BX) ||
      (visMinBy - HYSTERESIS_MARGIN_BLOCKS < curMinBy &&
        curMinBy > MIN_TOTAL_BY) ||
      (visMaxBy + HYSTERESIS_MARGIN_BLOCKS > curMaxBy &&
        curMaxBy < MAX_TOTAL_BY);

    // Defer JS cull-window re-renders while actively pinching so React never interrupts 2-finger zoom
    if (needUpdate && isPinchingShared.get() === 0) {
      const nextWin = computeCullWindow(cx, cy, sc, width, height);

      recMinBx.set(nextWin.minBx);
      recMaxBx.set(nextWin.maxBx);
      recMinBy.set(nextWin.minBy);
      recMaxBy.set(nextWin.maxBy);
      scheduleOnRN(setCullWindow, nextWin);
    }

    return [{ translateX: cx }, { translateY: cy }, { scale: sc }];
  });

  const composedGesture = useMemo(() => {
    const panGesture = Gesture.Pan()
      .minDistance(6)
      .maxPointers(1)
      .onStart(() => {
        if (isPinchingShared.get() === 1) {
          return;
        }

        cancelAnimation(camX);
        cancelAnimation(camY);
      })
      .onChange((event) => {
        if (isPinchingShared.get() === 1 || event.numberOfPointers > 1) {
          return;
        }

        const scale = camScale.get();

        camX.set(clampX(camX.get() + event.changeX, scale));
        camY.set(clampY(camY.get() + event.changeY, scale));
      })
      .onEnd((event) => {
        if (isPinchingShared.get() === 1) {
          return;
        }

        if (
          Math.abs(event.translationX) > 10 ||
          Math.abs(event.translationY) > 10
        ) {
          gestureCooldownUntilClock.set(clock.get() + 110);
        }

        if (reducedMotion) {
          return;
        }

        const scale = camScale.get();
        const minX = Math.min(0, width - VALLEY_WORLD_WIDTH * scale);
        const minY = Math.min(0, height - VALLEY_WORLD_HEIGHT * scale);
        const vx = Math.max(-2400, Math.min(2400, event.velocityX));
        const vy = Math.max(-2400, Math.min(2400, event.velocityY));

        if (Math.hypot(vx, vy) < 50) {
          return;
        }

        camX.set(
          withDecay({
            velocity: vx,
            deceleration: 0.993,
            clamp: [minX, 0],
          }),
        );

        camY.set(
          withDecay({
            velocity: vy,
            deceleration: 0.993,
            clamp: [minY, 0],
          }),
        );
      });

    const pinchGesture = Gesture.Pinch()
      .onStart((event) => {
        isPinchingShared.set(1);
        cancelAnimation(camX);
        cancelAnimation(camY);
        cancelAnimation(camScale);
        prevPinchScale.set(event.scale > 0 ? event.scale : 1);
        prevFocalX.set(event.focalX);
        prevFocalY.set(event.focalY);
      })
      .onUpdate((event) => {
        if (event.numberOfPointers < 2) {
          return;
        }

        const curScale = camScale.get();
        const lastPinchScale = prevPinchScale.get();

        const rawRatio =
          lastPinchScale > 0 && event.scale > 0
            ? event.scale / lastPinchScale
            : 1;

        const safeRatio = Math.max(0.84, Math.min(1.18, rawRatio));

        prevPinchScale.set(event.scale > 0 ? event.scale : lastPinchScale);

        const nextScale = Math.max(
          minScale,
          Math.min(MAX_ZOOM, curScale * safeRatio),
        );

        // Lock the world coordinate under the previous 2-finger midpoint directly onto the new midpoint
        const worldFocalX = (prevFocalX.get() - camX.get()) / curScale;
        const worldFocalY = (prevFocalY.get() - camY.get()) / curScale;

        prevFocalX.set(event.focalX);
        prevFocalY.set(event.focalY);

        camScale.set(nextScale);
        camX.set(clampX(event.focalX - worldFocalX * nextScale, nextScale));
        camY.set(clampY(event.focalY - worldFocalY * nextScale, nextScale));
      })
      .onFinalize(() => {
        isPinchingShared.set(0);
        gestureCooldownUntilClock.set(clock.get() + 180);

        const cx = camX.get();
        const cy = camY.get();
        const sc = camScale.get();
        const nextWin = computeCullWindow(cx, cy, sc, width, height);

        recMinBx.set(nextWin.minBx);
        recMaxBx.set(nextWin.maxBx);
        recMinBy.set(nextWin.minBy);
        recMaxBy.set(nextWin.maxBy);
        scheduleOnRN(setCullWindow, nextWin);
      });

    const doubleTapGesture = Gesture.Tap()
      .numberOfTaps(2)
      .maxDistance(14)
      .onEnd((event) => {
        if (
          isPinchingShared.get() === 1 ||
          clock.get() < gestureCooldownUntilClock.get()
        ) {
          return;
        }

        const currentScale = camScale.get();

      const nextScale =
        currentScale <= minScale + 0.02 ? initialScale : minScale;

      const worldFocalX = (event.x - camX.get()) / currentScale;
      const worldFocalY = (event.y - camY.get()) / currentScale;

      const targetX = clampX(event.x - worldFocalX * nextScale, nextScale);
      const targetY = clampY(event.y - worldFocalY * nextScale, nextScale);

      if (reducedMotion) {
        camScale.set(nextScale);
        camX.set(targetX);
        camY.set(targetY);

        return;
      }

      const timingConfig = { duration: 240, easing: ZOOM_EASE };

      camScale.set(withTiming(nextScale, timingConfig));
      camX.set(withTiming(targetX, timingConfig));
      camY.set(withTiming(targetY, timingConfig));
    });

  const singleTapGesture = Gesture.Tap()
    .numberOfTaps(1)
    .maxDistance(9)
    .maxDuration(260)
    .onEnd((event) => {
      if (
        isPinchingShared.get() === 1 ||
        clock.get() < gestureCooldownUntilClock.get()
      ) {
        return;
      }

      const scale = camScale.get();
      const worldX = (event.x - camX.get()) / scale;
      const worldY = (event.y - camY.get()) / scale;

      // 0. While moving/rotating a building, tapping any playable 4x4 block repositions the draft
      if (isEditingBuildingShared.get()) {
        const nextBlockX = Math.floor(
          (worldX - VALLEY_BORDER_X) / VALLEY_BLOCK_PX,
        );

        const nextBlockY = Math.floor(
          (worldY - VALLEY_BORDER_Y) / VALLEY_BLOCK_PX,
        );

        if (
          nextBlockX >= 0 &&
          nextBlockX < VALLEY_BLOCK_COLS &&
          nextBlockY >= 0 &&
          nextBlockY < VALLEY_BLOCK_ROWS
        ) {
          scheduleOnRN(onMoveEditingBuilding, nextBlockX, nextBlockY);
        }

        return;
      }

      // 0b. While moving a prop (e.g. stoneWell), tapping any playable 4x4 block repositions the draft
      if (isEditingPropShared.get() && onMoveEditingProp !== undefined) {
        const nextBlockX = Math.floor(
          (worldX - VALLEY_BORDER_X) / VALLEY_BLOCK_PX,
        );

        const nextBlockY = Math.floor(
          (worldY - VALLEY_BORDER_Y) / VALLEY_BLOCK_PX,
        );

        if (
          nextBlockX >= 0 &&
          nextBlockX < VALLEY_BLOCK_COLS &&
          nextBlockY >= 0 &&
          nextBlockY < VALLEY_BLOCK_ROWS
        ) {
          scheduleOnRN(onMoveEditingProp, nextBlockX, nextBlockY);
        }

        return;
      }

      // 1. Check if the player tapped directly on a visible walking villager's body (tight sprite bounds, zero phantom hits)
      const buf = villagerRouteBuffer.get();
      const nowClock = clock.get();
      const hitHalfW = Math.min(26, 18 + 5 / scale);
      let bestIdx = -1;
      let bestDistSq = Number.POSITIVE_INFINITY;
      let bestWx = 0;
      let bestWy = 0;

      const activeCount = Math.floor(buf.length / VILLAGER_BUFFER_STRIDE);

      for (let i = 0; i < activeCount; i += 1) {
        const base = i * VILLAGER_BUFFER_STRIDE;
        const arriveMs = buf[base + 6];

        if (
          (raidLockdownActiveShared.get() === 1 && buf[base + 11] !== 1) ||
          (buf[base + 10] === 1 && nowClock >= arriveMs)
        ) {
          continue;
        }

        const fromX = buf[base + 1];
        const fromY = buf[base + 2];
        const toX = buf[base + 3];
        const toY = buf[base + 4];
        const departMs = buf[base + 5];
        const duration = arriveMs - departMs;

        const t =
          duration > 1
            ? Math.max(0, Math.min(1, (nowClock - departMs) / duration))
            : 1;

        const wx = fromX + (toX - fromX) * t;
        const wy = fromY + (toY - fromY) * t;

        // Exact drawn Yeti body spans [wx - hitHalfW, wx + hitHalfW] horizontally and [wy - 60, wy + 4] vertically
        if (
          Math.abs(worldX - wx) > hitHalfW ||
          worldY < wy - 60 ||
          worldY > wy + 4
        ) {
          continue;
        }

        const dx = worldX - wx;
        const dy = worldY - (wy - 30);
        const distSq = dx * dx + dy * dy;

        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestIdx = i;
          bestWx = wx;
          bestWy = wy;
        }
      }

      if (bestIdx >= 0) {
        focusedIdxShared.set(bestIdx);

        const nextScale = Math.min(
          MAX_ZOOM,
          Math.max(scale, FOCUS_ZOOM_MIN_SCALE),
        );

        const targetX = clampX(width * 0.5 - bestWx * nextScale, nextScale);
        const targetY = clampY(height * 0.42 - bestWy * nextScale, nextScale);

        if (reducedMotion) {
          camScale.set(nextScale);
          camX.set(targetX);
          camY.set(targetY);
        } else {
          const timingConfig = { duration: 280, easing: ZOOM_EASE };

          camScale.set(withTiming(nextScale, timingConfig));
          camX.set(withTiming(targetX, timingConfig));
          camY.set(withTiming(targetY, timingConfig));
        }

        scheduleOnRN(onSelectVillager, bestIdx);

        return;
      }

      if (focusedIdxShared.get() >= 0) {
        focusedIdxShared.set(-1);
        scheduleOnRN(onSelectVillager, null);

        return;
      }

      // 2. Check if the player tapped any harvestable world resource node (Fish, Deadfall, Forage, Ore)
      for (let i = 0; i < WORLD_NODE_HIT_BOXES.length; i += 1) {
        const box = WORLD_NODE_HIT_BOXES[i];

        if (box.summerOnly && isWinterShared.get() === 1) {
          continue;
        }

        const dx = worldX - box.x;
        const dy = worldY - (box.y - 8);

        if (dx * dx + dy * dy <= box.radiusSq) {
          scheduleOnRN(onHarvestWorldNode, box.id);

          return;
        }
      }

      const blockX = Math.floor((worldX - VALLEY_BORDER_X) / VALLEY_BLOCK_PX);
      const blockY = Math.floor((worldY - VALLEY_BORDER_Y) / VALLEY_BLOCK_PX);

      // 3. Check if the player tapped the Town Hall to open Mayor Policy / Election / War Room
      if (
        blockX === townHallBlockXShared.get() &&
        blockY === townHallBlockYShared.get()
      ) {
        scheduleOnRN(onOpenTownHall);

        return;
      }

      const tileX = Math.floor((worldX - VALLEY_BORDER_X) / VALLEY_TILE_PX);
      const tileY = Math.floor((worldY - VALLEY_BORDER_Y) / VALLEY_TILE_PX);

      if (
        blockX >= 0 &&
        blockX < VALLEY_BLOCK_COLS &&
        blockY >= 0 &&
        blockY < VALLEY_BLOCK_ROWS &&
        tileX >= 0 &&
        tileX < VALLEY_TILE_COLS &&
        tileY >= 0 &&
        tileY < VALLEY_TILE_ROWS
      ) {
        const targetWx = VALLEY_BORDER_X + (tileX + 0.5) * VALLEY_TILE_PX;
        const targetWy = VALLEY_BORDER_Y + (tileY + 0.5) * VALLEY_TILE_PX;
        const dx = targetWx - heroX.get();
        const dy = targetWy - heroY.get();

        if (Math.abs(dx) > Math.abs(dy)) {
          heroDir.set(dx >= 0 ? 2 : 1);
        } else {
          heroDir.set(dy >= 0 ? 0 : 3);
        }

        const dist = Math.hypot(dx, dy);
        const walkMs = Math.max(220, Math.min(1800, Math.round(dist * 3.2)));

        if (reducedMotion) {
          heroX.set(targetWx);
          heroY.set(targetWy);
        } else {
          heroX.set(withTiming(targetWx, { duration: walkMs }));
          heroY.set(withTiming(targetWy, { duration: walkMs }));
        }

        scheduleOnRN(onTileTap, blockX, blockY, tileX, tileY);
      }
    });

  const longPressGesture = Gesture.LongPress()
    .minDuration(440)
    .maxDistance(10)
    .onStart((event) => {
      if (
        isPinchingShared.get() === 1 ||
        clock.get() < gestureCooldownUntilClock.get()
      ) {
        return;
      }

      const scale = camScale.get();
      const worldX = (event.x - camX.get()) / scale;
      const worldY = (event.y - camY.get()) / scale;

      const blockX = Math.floor((worldX - VALLEY_BORDER_X) / VALLEY_BLOCK_PX);
      const blockY = Math.floor((worldY - VALLEY_BORDER_Y) / VALLEY_BLOCK_PX);

      if (
        blockX >= 0 &&
        blockX < VALLEY_BLOCK_COLS &&
        blockY >= 0 &&
        blockY < VALLEY_BLOCK_ROWS
      ) {
        scheduleOnRN(onBlockLongPress, blockX, blockY);
      }
    });

    const tapGestures = Gesture.Exclusive(
      longPressGesture,
      doubleTapGesture,
      singleTapGesture,
    );

    return Gesture.Simultaneous(panGesture, pinchGesture, tapGestures);
  }, [
    camScale,
    camX,
    camY,
    clampX,
    clampY,
    clock,
    focusedIdxShared,
    height,
    heroDir,
    heroX,
    heroY,
    initialScale,
    isEditingBuildingShared,
    isEditingPropShared,
    isWinterShared,
    minScale,
    onBlockLongPress,
    onHarvestWorldNode,
    onMoveEditingBuilding,
    onMoveEditingProp,
    onOpenTownHall,
    onSelectVillager,
    onTileTap,
    gestureCooldownUntilClock,
    isPinchingShared,
    prevFocalX,
    prevFocalY,
    prevPinchScale,
    raidLockdownActiveShared,
    recMaxBx,
    recMaxBy,
    recMinBx,
    recMinBy,
    reducedMotion,
    townHallBlockXShared,
    townHallBlockYShared,
    villagerRouteBuffer,
    width,
  ]);

  return (
    <View
      style={[
        styles.wrapper,
        season === "WINTER" ? styles.winterBg : styles.summerBg,
      ]}
    >
      <GestureDetector gesture={composedGesture}>
        <Canvas opaque style={styles.canvas}>
          <Fill color={season === "WINTER" ? "#DCE8F7" : "#76A63E"} />
          <Group transform={cameraTransform}>
            {activeMeadow !== null && (
              <Rect
                x={0}
                y={0}
                width={VALLEY_WORLD_WIDTH}
                height={VALLEY_WORLD_HEIGHT}
              >
                <ImageShader
                  image={activeMeadow}
                  tx="repeat"
                  ty="repeat"
                  rect={{
                    x: 0,
                    y: 0,
                    width: activeMeadow.width(),
                    height: activeMeadow.height(),
                  }}
                />
              </Rect>
            )}
            {worldPicture !== null && <Picture picture={worldPicture} />}
            <Oval
              rect={focusedRingRect}
              color="rgba(255, 255, 255, 0.92)"
              style="stroke"
              strokeWidth={3}
            />
            <Oval
              rect={heroRingRect}
              color="rgba(245, 158, 11, 0.92)"
              style="stroke"
              strokeWidth={3}
            />
            {visitorsPicture !== null && <Picture picture={visitorsPicture} />}
            {villagersAtlasImage !== null && (
              <Atlas
                image={villagersAtlasImage}
                sprites={travellerSprites}
                transforms={travellerTransforms}
              />
            )}
            {villagersAtlasImage !== null && (
              <Atlas
                image={villagersAtlasImage}
                sprites={villagerSprites}
                transforms={villagerTransforms}
              />
            )}
            {villagersAtlasImage !== null && (
              <Atlas
                image={
                  useCustomOutfitAtlas
                    ? heroOutfitsAtlasImage
                    : villagersAtlasImage
                }
                sprites={heroSprites}
                transforms={heroTransforms}
              />
            )}
          </Group>
          {nightDarkness > 0.02 && (
            <Fill
              color={`rgba(11, 18, 42, ${Math.min(0.62, nightDarkness).toFixed(3)})`}
            />
          )}
        </Canvas>
      </GestureDetector>
    </View>
  );
}

export const TownMapCanvas = memo(TownMapCanvasImpl);

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  winterBg: {
    backgroundColor: "#EBF4FF",
  },
  summerBg: {
    backgroundColor: "#76A63E",
  },
  canvas: {
    flex: 1,
  },
});
