import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';

const ROOT = process.cwd();
const BRAIN_DIR =
  'C:/Users/NCC/.gemini/antigravity/brain/06e155b2-1070-4514-82f7-85fb2f83a4b5';

const OUTPUT_ATLAS_PATH = path.join(
  ROOT,
  'assets',
  'villager-asset',
  'compiled',
  'army-tiers-atlas.webp'
);

const OUTPUT_TS_PATH = path.join(ROOT, 'src', 'game', 'army-tier-atlas.ts');
const PREVIEW_PATH = path.join(BRAIN_DIR, 'scratch', 'army_tiers_preview.png');

const CELL_SIZE = 192;
const PADDING = 4;
const TIERS = [3, 5, 7, 10] as const;

interface SheetSpec {
  readonly unitKey:
    | 'shieldguard'
    | 'axeman'
    | 'archer'
    | 'rogue'
    | 'ram'
    | 'mystic'
    | 'apothecary';
  readonly sourcePath: string;
}

const SHEETS: readonly SheetSpec[] = [
  {
    unitKey: 'shieldguard',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_shieldguard_evolution_sheet_1798791444934.jpg'
    ),
  },
  {
    unitKey: 'axeman',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_axeman_evolution_sheet_1798791445846.jpg'
    ),
  },
  {
    unitKey: 'archer',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_ice_archer_evolution_sheet_1798791445370.jpg'
    ),
  },
  {
    unitKey: 'rogue',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_raider_rogue_evolution_sheet_1798791447568.jpg'
    ),
  },
  {
    unitKey: 'ram',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_ram_sapper_evolution_sheet_1798791444590.jpg'
    ),
  },
  {
    unitKey: 'mystic',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_frost_mystic_evolution_sheet_1798791451983.jpg'
    ),
  },
  {
    unitKey: 'apothecary',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_field_apothecary_evolution_sheet_1798791449430.jpg'
    ),
  },
];

function isWhiteBgPixel(data: Buffer, offset: number): boolean {
  const r = data[offset];
  const g = data[offset + 1];
  const b = data[offset + 2];
  const a = data[offset + 3];

  if (a < 20) return true;

  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);

  return minC >= 230 && maxC - minC <= 26;
}

function stripWhiteBackground(
  data: Buffer,
  width: number,
  height: number
): void {
  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const enqueue = (x: number, y: number): void => {
    const idx = y * width + x;

    if (visited[idx] === 1) return;

    if (isWhiteBgPixel(data, idx * 4)) {
      visited[idx] = 1;
      queue[tail] = idx;
      tail += 1;
    }
  };

  for (let x = 0; x < width; x += 1) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }

  for (let y = 0; y < height; y += 1) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }

  // Also seed enclosed pure flat white pockets (e.g. inside bowstring loops)
  for (let y = 6; y < height - 6; y += 1) {
    for (let x = 6; x < width - 6; x += 1) {
      const p = (y * width + x) * 4;

      if (data[p] >= 250 && data[p + 1] >= 250 && data[p + 2] >= 250) {
        let allPure = true;

        for (let dy = -2; dy <= 2 && allPure; dy += 1) {
          for (let dx = -2; dx <= 2; dx += 1) {
            const np = ((y + dy) * width + (x + dx)) * 4;

            if (data[np] < 248 || data[np + 1] < 248 || data[np + 2] < 248) {
              allPure = false;
              break;
            }
          }
        }

        if (allPure) {
          enqueue(x, y);
        }
      }
    }
  }

  while (head < tail) {
    const idx = queue[head];
    head += 1;
    data[idx * 4 + 3] = 0;

    const x = idx % width;
    const y = (idx / width) | 0;

    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < width) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < height) enqueue(x, y + 1);
  }

  let currentMask = visited;

  for (let pass = 0; pass < 2; pass += 1) {
    const nextMask = new Uint8Array(currentMask);

    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const idx = y * width + x;

        if (currentMask[idx] === 1) continue;

        const touches =
          currentMask[idx - 1] === 1 ||
          currentMask[idx + 1] === 1 ||
          currentMask[idx - width] === 1 ||
          currentMask[idx + width] === 1;

        if (!touches) continue;

        const p = idx * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const a = data[p + 3];

        if (a === 0) {
          nextMask[idx] = 1;
          continue;
        }

        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (lum >= 216 && maxC - minC <= 32) {
          const factor = Math.max(0, Math.min(1, (244 - lum) / 40));
          const na = Math.round(a * factor);
          data[p + 3] = na;

          if (na < 32) {
            nextMask[idx] = 1;
          }
        }
      }
    }

    currentMask = nextMask;
  }
}

/**
 * Finds 4 clean horizontal bounding segments [x0, x1] using column alpha density
 * so no weapon or cloak is ever sliced off at fixed 25% boundaries.
 */
function findFourHorizontalBands(
  data: Buffer,
  width: number,
  height: number
): readonly (readonly [number, number])[] {
  const colCounts = new Int32Array(width);

  for (let x = 0; x < width; x += 1) {
    let count = 0;

    for (let y = 0; y < height; y += 1) {
      if (data[(y * width + x) * 4 + 3] > 32) {
        count += 1;
      }
    }

    colCounts[x] = count;
  }

  // Locate the 3 cleanest valleys near 25%, 50%, 75% of width
  const cuts: number[] = [0];

  for (let splitIdx = 1; splitIdx <= 3; splitIdx += 1) {
    const center = Math.round((width * splitIdx) / 4);
    const searchRadius = Math.round(width * 0.08);
    const minX = Math.max(1, center - searchRadius);
    const maxX = Math.min(width - 2, center + searchRadius);

    let bestX = center;
    let bestVal = Number.POSITIVE_INFINITY;

    for (let x = minX; x <= maxX; x += 1) {
      const val = colCounts[x];

      if (val < bestVal) {
        bestVal = val;
        bestX = x;
      }
    }

    cuts.push(bestX);
  }

  cuts.push(width);

  return [
    [cuts[0], cuts[1]],
    [cuts[1], cuts[2]],
    [cuts[2], cuts[3]],
    [cuts[3], cuts[4]],
  ];
}

async function main(): Promise<void> {
  const cols = TIERS.length;
  const rows = SHEETS.length;
  const stride = CELL_SIZE + PADDING * 2;
  const atlasWidth = cols * stride;
  const atlasHeight = rows * stride;

  const composites: OverlayOptions[] = [];
  const frameEntries: Record<
    string,
    Record<number, { x: number; y: number; width: number; height: number }>
  > = {};

  for (let r = 0; r < SHEETS.length; r += 1) {
    const spec = SHEETS[r];
    const { data, info } = await sharp(spec.sourcePath)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    stripWhiteBackground(data, info.width, info.height);
    const bands = findFourHorizontalBands(data, info.width, info.height);

    const cleanSheet = await sharp(data, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .png()
      .toBuffer();

    frameEntries[spec.unitKey] = {};

    for (let c = 0; c < TIERS.length; c += 1) {
      const tier = TIERS[c];
      const [x0, x1] = bands[c];

      // Compute exact non-transparent bounding box inside [x0, x1) directly
      let minX = x1;
      let maxX = x0;
      let minY = info.height;
      let maxY = 0;

      for (let y = 0; y < info.height; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          if (data[(y * info.width + x) * 4 + 3] > 20) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      const cropLeft = minX <= maxX ? Math.max(0, minX - 2) : x0;
      const cropTop = minY <= maxY ? Math.max(0, minY - 2) : 0;
      const cropRight =
        minX <= maxX ? Math.min(info.width, maxX + 3) : Math.min(info.width, x1);
      const cropBottom =
        minY <= maxY ? Math.min(info.height, maxY + 3) : info.height;

      const cellPng = await sharp(cleanSheet)
        .extract({
          left: cropLeft,
          top: cropTop,
          width: Math.max(1, cropRight - cropLeft),
          height: Math.max(1, cropBottom - cropTop),
        })
        .resize(CELL_SIZE, CELL_SIZE, {
          fit: 'contain',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();

      const dstX = c * stride + PADDING;
      const dstY = r * stride + PADDING;

      composites.push({ input: cellPng, left: dstX, top: dstY });
      frameEntries[spec.unitKey][tier] = {
        x: dstX,
        y: dstY,
        width: CELL_SIZE,
        height: CELL_SIZE,
      };
    }
  }

  mkdirSync(path.dirname(OUTPUT_ATLAS_PATH), { recursive: true });
  mkdirSync(path.dirname(PREVIEW_PATH), { recursive: true });

  const atlasWebp = await sharp({
    create: {
      width: atlasWidth,
      height: atlasHeight,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer();

  writeFileSync(OUTPUT_ATLAS_PATH, atlasWebp);

  // Render dark-surface preview contact sheet for visual QA
  await sharp({
    create: {
      width: atlasWidth,
      height: atlasHeight,
      channels: 4,
      background: { r: 28, g: 20, b: 14, alpha: 255 },
    },
  })
    .composite([{ input: atlasWebp, left: 0, top: 0 }])
    .png()
    .toFile(PREVIEW_PATH);

  const tsContent = `// Auto-generated by scripts/process-army-tiers.ts — do not edit manually.
import type { RaidUnitKey } from '@/game/town-governance';

export const ARMY_TIER_ATLAS_WIDTH = ${atlasWidth};
export const ARMY_TIER_ATLAS_HEIGHT = ${atlasHeight};

export type ArmyEvolvedTier = 3 | 5 | 7 | 10;
export type ArmyVisualTier = 1 | ArmyEvolvedTier;

export interface ArmyTierFrame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const ARMY_EVOLUTION_MILESTONES: readonly ArmyEvolvedTier[] = [
  3,
  5,
  7,
  10,
];

export function resolveArmyUnitVisualTier(level: number): ArmyVisualTier {
  const safeLv = Number.isFinite(level) ? Math.floor(level) : 1;

  if (safeLv >= 10) {
    return 10;
  }

  if (safeLv >= 7) {
    return 7;
  }

  if (safeLv >= 5) {
    return 5;
  }

  if (safeLv >= 3) {
    return 3;
  }

  return 1;
}

export function getArmyTierVisualLabel(tier: ArmyVisualTier): string {
  switch (tier) {
    case 10:
      return 'Mythic Sovereign';
    case 7:
      return 'Gilded Warlord';
    case 5:
      return 'Frost Champion';
    case 3:
      return 'Iron Veteran';
    default:
      return 'Recruit';
  }
}

export function getNextArmyEvolutionMilestone(
  level: number
): ArmyEvolvedTier | null {
  const safeLv = Number.isFinite(level) ? Math.floor(level) : 1;

  for (let i = 0; i < ARMY_EVOLUTION_MILESTONES.length; i += 1) {
    const milestone = ARMY_EVOLUTION_MILESTONES[i];

    if (safeLv < milestone) {
      return milestone;
    }
  }

  return null;
}

export const ARMY_TIER_FRAMES = ${JSON.stringify(frameEntries, null, 2)} as const satisfies Record<
  RaidUnitKey,
  Record<ArmyEvolvedTier, ArmyTierFrame>
>;

export function getArmyTierAtlasAsset(): number {
  return require('@/assets/villager-asset/compiled/army-tiers-atlas.webp');
}
`;

  writeFileSync(OUTPUT_TS_PATH, tsContent, 'utf8');
  console.log(
    `Compiled army-tiers-atlas.webp (${atlasWidth}x${atlasHeight}, ${atlasWebp.byteLength} bytes) & ${OUTPUT_TS_PATH}`
  );
}

void main();
