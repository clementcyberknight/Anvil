import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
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
  'army-actions-atlas.webp'
);

const OUTPUT_TS_PATH = path.join(ROOT, 'src', 'game', 'army-action-atlas.ts');

const PREVIEW_PATH = path.join(
  BRAIN_DIR,
  'scratch',
  'army_actions_preview.png'
);

const CELL_SIZE = 192;
const PADDING = 4;
const TIERS = [3, 5, 7, 10] as const;

type UnitKey =
  | 'shieldguard'
  | 'axeman'
  | 'archer'
  | 'rogue'
  | 'ram'
  | 'mystic'
  | 'apothecary';

const UNIT_ROW_ORDER: readonly UnitKey[] = [
  'shieldguard',
  'axeman',
  'archer',
  'rogue',
  'ram',
  'mystic',
  'apothecary',
];

interface ActionSheetSpec {
  readonly unitKey: UnitKey;
  readonly action: 'attack' | 'move';
  readonly sourcePath: string;
}

const ACTION_SHEETS: readonly ActionSheetSpec[] = [
  // Attack Move sheets (all 7 soldier categories x Lv 3, 5, 7, 10)
  {
    unitKey: 'shieldguard',
    action: 'attack',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_shieldguard_attack_sheet_1798795340451.jpg'
    ),
  },
  {
    unitKey: 'axeman',
    action: 'attack',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_battle_axeman_attack_evolution_sheet_v2_1798797510265.jpg'
    ),
  },
  {
    unitKey: 'archer',
    action: 'attack',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_ice_archer_attack_sheet_1798797552764.jpg'
    ),
  },
  {
    unitKey: 'rogue',
    action: 'attack',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_raider_rogue_attack_sheet_1798797548561.jpg'
    ),
  },
  {
    unitKey: 'ram',
    action: 'attack',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_timber_ram_sapper_attack_sheet_1798795347750.jpg'
    ),
  },
  {
    unitKey: 'mystic',
    action: 'attack',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_frost_mystic_attack_sheet_1798797589551.jpg'
    ),
  },
  {
    unitKey: 'apothecary',
    action: 'attack',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_field_apothecary_heal_cast_spritesheet_1798797594125.jpg'
    ),
  },
  // Moving / Charging Stride sheets (all 7 soldier categories x Lv 3, 5, 7, 10)
  {
    unitKey: 'shieldguard',
    action: 'move',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_shieldguard_marching_sheet_1798797657499.jpg'
    ),
  },
  {
    unitKey: 'axeman',
    action: 'move',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_battle_axeman_charging_spritesheet_v2_1798797698909.jpg'
    ),
  },
  {
    unitKey: 'archer',
    action: 'move',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_ice_archer_running_evolution_sheet_1798797713709.jpg'
    ),
  },
  {
    unitKey: 'rogue',
    action: 'move',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_raider_rogue_sprint_sheet_v2_1798797735458.jpg'
    ),
  },
  {
    unitKey: 'ram',
    action: 'move',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_timber_ram_sapper_attack_sheet_1798795347750.jpg'
    ),
  },
  {
    unitKey: 'mystic',
    action: 'move',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_frost_mystic_move_sheet_1798797782863.jpg'
    ),
  },
  {
    unitKey: 'apothecary',
    action: 'move',
    sourcePath: path.join(
      BRAIN_DIR,
      'yeti_field_apothecary_hurrying_sheet_1798797779782.jpg'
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

  // Also seed enclosed pure flat white pockets (e.g. inside bowstring/arm loops)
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

function stripTinyEdgeSlivers(
  data: Buffer,
  width: number,
  height: number,
  x0: number,
  x1: number
): void {
  const bandW = x1 - x0;

  if (bandW <= 4) return;

  const visited = new Uint8Array(bandW * height);
  const queue = new Int32Array(bandW * height);
  let totalOpaque = 0;

  for (let y = 0; y < height; y += 1) {
    for (let bx = 0; bx < bandW; bx += 1) {
      if (data[(y * width + (x0 + bx)) * 4 + 3] > 20) {
        totalOpaque += 1;
      }
    }
  }

  const maxSliverArea = Math.max(24, Math.floor(totalOpaque * 0.03));

  for (let y = 0; y < height; y += 1) {
    for (let bx = 0; bx < bandW; bx += 1) {
      const bIdx = y * bandW + bx;

      if (visited[bIdx] === 1) continue;

      if (data[(y * width + (x0 + bx)) * 4 + 3] <= 20) continue;

      let head = 0;
      let tail = 0;
      let touchesCutEdge = false;

      visited[bIdx] = 1;
      queue[tail] = bIdx;
      tail += 1;

      while (head < tail) {
        const cur = queue[head];
        head += 1;
        const cx = cur % bandW;
        const cy = (cur / bandW) | 0;

        if (cx <= 2 || cx >= bandW - 3) {
          touchesCutEdge = true;
        }

        const push = (nx: number, ny: number): void => {
          if (nx < 0 || nx >= bandW || ny < 0 || ny >= height) return;

          const nIdx = ny * bandW + nx;

          if (visited[nIdx] === 1) return;

          if (data[(ny * width + (x0 + nx)) * 4 + 3] > 20) {
            visited[nIdx] = 1;
            queue[tail] = nIdx;
            tail += 1;
          }
        };

        push(cx - 1, cy);
        push(cx + 1, cy);
        push(cx, cy - 1);
        push(cx, cy + 1);
      }

      if (touchesCutEdge && tail <= maxSliverArea) {
        for (let i = 0; i < tail; i += 1) {
          const cur = queue[i];
          const cx = cur % bandW;
          const cy = (cur / bandW) | 0;
          data[(cy * width + (x0 + cx)) * 4 + 3] = 0;
        }
      }
    }
  }
}

async function main(): Promise<void> {
  const presentSheets = ACTION_SHEETS.filter((s) => existsSync(s.sourcePath));
  const stride = CELL_SIZE + PADDING * 2;
  // 8 columns (cols 0..3 = Attack, cols 4..7 = Move) x 7 rows (1600x1400, strictly <= 2048x2048 GPU limit)
  const atlasWidth = TIERS.length * 2 * stride;
  const atlasHeight = UNIT_ROW_ORDER.length * stride;

  const composites: OverlayOptions[] = [];

  const attackFrames: Partial<
    Record<
      UnitKey,
      Record<number, { x: number; y: number; width: number; height: number }>
    >
  > = {};

  const moveFrames: Partial<
    Record<
      UnitKey,
      Record<number, { x: number; y: number; width: number; height: number }>
    >
  > = {};

  for (let s = 0; s < presentSheets.length; s += 1) {
    const spec = presentSheets[s];
    const rowIdx = UNIT_ROW_ORDER.indexOf(spec.unitKey);

    if (rowIdx < 0) continue;

    const colOffset = spec.action === 'attack' ? 0 : TIERS.length;

    const { data, info } = await sharp(spec.sourcePath)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    stripWhiteBackground(data, info.width, info.height);
    const bands = findFourHorizontalBands(data, info.width, info.height);

    for (let c = 0; c < bands.length; c += 1) {
      stripTinyEdgeSlivers(data, info.width, info.height, bands[c][0], bands[c][1]);
    }

    const cleanSheet = await sharp(data, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .png()
      .toBuffer();

    const targetMap = spec.action === 'attack' ? attackFrames : moveFrames;
    const rowRecord: Record<
      number,
      { x: number; y: number; width: number; height: number }
    > = {};

    for (let c = 0; c < TIERS.length; c += 1) {
      const tier = TIERS[c];
      const [x0, x1] = bands[c];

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
        minX <= maxX
          ? Math.min(info.width, maxX + 3)
          : Math.min(info.width, x1);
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

      const dstX = (colOffset + c) * stride + PADDING;
      const dstY = rowIdx * stride + PADDING;

      composites.push({ input: cellPng, left: dstX, top: dstY });
      rowRecord[tier] = {
        x: dstX,
        y: dstY,
        width: CELL_SIZE,
        height: CELL_SIZE,
      };
    }

    targetMap[spec.unitKey] = rowRecord;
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

  const tsContent = `// Auto-generated by scripts/process-army-actions.ts — do not edit manually.
import type { ArmyEvolvedTier, ArmyTierFrame } from '@/game/army-tier-atlas';
import type { RaidUnitKey } from '@/game/town-governance';

export const ARMY_ACTION_ATLAS_WIDTH = ${atlasWidth};
export const ARMY_ACTION_ATLAS_HEIGHT = ${atlasHeight};

export const ARMY_ATTACK_FRAMES: Partial<
  Record<RaidUnitKey, Record<ArmyEvolvedTier, ArmyTierFrame>>
> = ${JSON.stringify(attackFrames, null, 2)};

export const ARMY_MOVE_FRAMES: Partial<
  Record<RaidUnitKey, Record<ArmyEvolvedTier, ArmyTierFrame>>
> = ${JSON.stringify(moveFrames, null, 2)};

export function getArmyActionAtlasAsset(): number {
  return require('@/assets/villager-asset/compiled/army-actions-atlas.webp');
}
`;

  writeFileSync(OUTPUT_TS_PATH, tsContent, 'utf8');
  console.log(
    `Compiled army-actions-atlas.webp (${atlasWidth}x${atlasHeight}, ${atlasWebp.byteLength} bytes, ${presentSheets.length} sheets / ${presentSheets.length * 4} frames) & ${OUTPUT_TS_PATH}`
  );
}

void main();
