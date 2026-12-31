import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

interface HeroOutfitSpec {
  readonly id: string;
  readonly filename?: string;
  readonly inputPath?: string;
  readonly hasTransparentBg?: boolean;
  readonly label: string;
  readonly shortLabel: string;
}

const ROOT = process.cwd();
const VILLAGER_ASSET_DIR = path.join(ROOT, 'assets', 'villager-asset');
const V3_INBOX_DIR = path.join(ROOT, 'v3-art-inbox');
const OUTPUT_DIR = path.join(VILLAGER_ASSET_DIR, 'compiled');
const GENERATED_TS_PATH = path.join(ROOT, 'src', 'game', 'hero-outfit-atlas.ts');

const CELL_SIZE = 88;
const FRAMES_PER_DIR = 4;
const DIRECTIONS_COUNT = 4; // 0: front, 1: right, 2: back, 3: left (mirrored right)
const COLS_PER_OUTFIT = DIRECTIONS_COUNT * FRAMES_PER_DIR;
const DRAW_INNER_MAX_W = 80;
const DRAW_INNER_MAX_H = 80;
const FEET_BASELINE_Y = 85;

const HERO_OUTFIT_SPECS: readonly HeroOutfitSpec[] = [
  {
    id: 'explorer',
    filename: 'Chibi Yeti Explorer Walking Cycle.png',
    label: 'Frost Explorer',
    shortLabel: 'Explorer',
  },
  {
    id: 'crimson_dress',
    filename: path.join('hero-outfits', 'hero-crimson-dress.jpg'),
    label: 'Crimson Alpine Dress',
    shortLabel: 'Crimson',
  },
  {
    id: 'emerald_forester',
    filename: path.join('hero-outfits', 'hero-emerald-forester.jpg'),
    label: 'Emerald Forester',
    shortLabel: 'Forester',
  },
  {
    id: 'royal_gown',
    filename: path.join('hero-outfits', 'hero-royal-gown.jpg'),
    label: 'Royal Velvet Gown',
    shortLabel: 'Royal',
  },
  {
    id: 'highland_coat',
    filename: path.join('hero-outfits', 'hero-highland-coat.jpg'),
    label: 'Highland Shearling',
    shortLabel: 'Highland',
  },
  {
    id: 'golden_sovereign_outfit',
    inputPath: path.join(
      V3_INBOX_DIR,
      '01_founder',
      'golden_sovereign_outfit',
      'golden_sovereign_outfit_sheet.png'
    ),
    hasTransparentBg: true,
    label: 'Golden Sovereign',
    shortLabel: 'Sovereign',
  },
  {
    id: 'frost_ranger_outfit',
    inputPath: path.join(
      V3_INBOX_DIR,
      '02_heirlooms',
      'frost_ranger_outfit',
      'frost_ranger_outfit_sheet.png'
    ),
    hasTransparentBg: true,
    label: 'Frost Ranger',
    shortLabel: 'Ranger',
  },
  {
    id: 'hearth_keeper_outfit',
    inputPath: path.join(
      V3_INBOX_DIR,
      '02_heirlooms',
      'hearth_keeper_outfit',
      'hearth_keeper_outfit_sheet.png'
    ),
    hasTransparentBg: true,
    label: 'Hearth Keeper',
    shortLabel: 'Keeper',
  },
  {
    id: 'ice_delver_outfit',
    inputPath: path.join(
      V3_INBOX_DIR,
      '02_heirlooms',
      'ice_delver_outfit',
      'ice_delver_outfit_sheet.png'
    ),
    hasTransparentBg: true,
    label: 'Ice Delver',
    shortLabel: 'Delver',
  },
  {
    id: 'alpine_councillor_outfit',
    inputPath: path.join(
      V3_INBOX_DIR,
      '02_heirlooms',
      'alpine_councillor_outfit',
      'alpine_councillor_outfit_sheet.png'
    ),
    hasTransparentBg: true,
    label: 'Alpine Councillor',
    shortLabel: 'Councillor',
  },
];

interface CompositeCell {
  readonly input: Buffer;
  readonly left: number;
  readonly top: number;
}

function isExteriorWhiteOrTransparent(data: Buffer, offset: number): boolean {
  const r = data[offset];
  const g = data[offset + 1];
  const b = data[offset + 2];
  const a = data[offset + 3];

  if (a < 24) {
    return true;
  }

  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const chroma = maxC - minC;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;

  return lum >= 234 && chroma <= 26;
}

function removeBorderBackground(data: Buffer, width: number, height: number): void {
  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const enqueueIfBg = (x: number, y: number): void => {
    const idx = y * width + x;

    if (visited[idx] === 1) {
      return;
    }

    if (isExteriorWhiteOrTransparent(data, idx * 4)) {
      visited[idx] = 1;
      queue[tail] = idx;
      tail += 1;
    }
  };

  for (let x = 0; x < width; x += 1) {
    enqueueIfBg(x, 0);
    enqueueIfBg(x, height - 1);
  }

  for (let y = 0; y < height; y += 1) {
    enqueueIfBg(0, y);
    enqueueIfBg(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head];

    head += 1;
    data[idx * 4 + 3] = 0;

    const x = idx % width;
    const y = (idx / width) | 0;

    if (x > 0) enqueueIfBg(x - 1, y);
    if (x + 1 < width) enqueueIfBg(x + 1, y);
    if (y > 0) enqueueIfBg(x, y - 1);
    if (y + 1 < height) enqueueIfBg(x, y + 1);
  }

  let currentMask = visited;

  for (let pass = 0; pass < 2; pass += 1) {
    const nextMask = new Uint8Array(currentMask);

    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const idx = y * width + x;

        if (currentMask[idx] === 1) {
          continue;
        }

        const touchesBg =
          currentMask[idx - 1] === 1 ||
          currentMask[idx + 1] === 1 ||
          currentMask[idx - width] === 1 ||
          currentMask[idx + width] === 1;

        if (!touchesBg) {
          continue;
        }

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
        const chroma = maxC - minC;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (lum >= 216 && chroma <= 30) {
          const factor = Math.max(0, Math.min(1, (244 - lum) / 40));
          const newAlpha = Math.round(a * factor);

          data[p + 3] = newAlpha;

          if (newAlpha < 24) {
            data[p + 3] = 0;
            nextMask[idx] = 1;
          }
        }
      }
    }

    currentMask = nextMask;
  }
}

function findAlphaBounds(
  data: Buffer,
  width: number,
  height: number
): { left: number; top: number; cropWidth: number; cropHeight: number } {
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = data[(y * width + x) * 4 + 3];

      if (alpha > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { left: 0, top: 0, cropWidth: width, cropHeight: height };
  }

  const pad = 2;
  const left = Math.max(0, minX - pad);
  const top = Math.max(0, minY - pad);
  const right = Math.min(width - 1, maxX + pad);
  const bottom = Math.min(height - 1, maxY + pad);

  return {
    left,
    top,
    cropWidth: right - left + 1,
    cropHeight: bottom - top + 1,
  };
}

async function processOutfitSheet(
  spec: HeroOutfitSpec,
  rowIndex: number
): Promise<CompositeCell[]> {
  const inputPath =
    spec.inputPath !== undefined
      ? spec.inputPath
      : path.join(VILLAGER_ASSET_DIR, spec.filename ?? '');

  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const sheetW = info.width;
  const sheetH = info.height;

  if (!spec.hasTransparentBg) {
    removeBorderBackground(data, sheetW, sheetH);
  }

  const cellW = Math.floor(sheetW / FRAMES_PER_DIR);
  const cellH = Math.floor(sheetH / 3);
  const composites: CompositeCell[] = [];

  for (let dirRow = 0; dirRow < 3; dirRow += 1) {
    for (let frameIdx = 0; frameIdx < FRAMES_PER_DIR; frameIdx += 1) {
      const extractLeft = frameIdx * cellW;
      const extractTop = dirRow * cellH;
      const extractW =
        frameIdx === FRAMES_PER_DIR - 1 ? sheetW - extractLeft : cellW;
      const extractH = dirRow === 2 ? sheetH - extractTop : cellH;

      const cellRaw = await sharp(data, {
        raw: { width: sheetW, height: sheetH, channels: 4 },
      })
        .extract({
          left: extractLeft,
          top: extractTop,
          width: extractW,
          height: extractH,
        })
        .raw()
        .toBuffer();

      const bounds = findAlphaBounds(cellRaw, extractW, extractH);

      const cropped = await sharp(cellRaw, {
        raw: { width: extractW, height: extractH, channels: 4 },
      })
        .extract({
          left: bounds.left,
          top: bounds.top,
          width: bounds.cropWidth,
          height: bounds.cropHeight,
        })
        .resize(DRAW_INNER_MAX_W, DRAW_INNER_MAX_H, {
          fit: 'inside',
          withoutEnlargement: false,
          kernel: 'lanczos3',
        })
        .png()
        .toBuffer({ resolveWithObject: true });

      const destW = cropped.info.width;
      const destH = cropped.info.height;
      const padLeft = Math.round((CELL_SIZE - destW) / 2);
      const padTop = Math.max(0, Math.min(CELL_SIZE - destH, FEET_BASELINE_Y - destH));

      const cellPng = await sharp({
        create: {
          width: CELL_SIZE,
          height: CELL_SIZE,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      })
        .composite([{ input: cropped.data, left: padLeft, top: padTop }])
        .png()
        .toBuffer();

      const colIndex = dirRow * FRAMES_PER_DIR + frameIdx;

      composites.push({
        input: cellPng,
        left: colIndex * CELL_SIZE,
        top: rowIndex * CELL_SIZE,
      });

      // Mirror right-facing (dirRow === 1) to create left-facing (dir === 3)
      if (dirRow === 1) {
        const mirrored = await sharp(cellPng).flop().png().toBuffer();

        composites.push({
          input: mirrored,
          left: (3 * FRAMES_PER_DIR + frameIdx) * CELL_SIZE,
          top: rowIndex * CELL_SIZE,
        });
      }
    }
  }

  return composites;
}

async function main(): Promise<void> {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  console.log(
    `1/3 Slicing & de-backgrounding ${HERO_OUTFIT_SPECS.length} hero outfit sheets (${HERO_OUTFIT_SPECS.length * 16} frames)...`
  );

  const allGroups = await Promise.all(
    HERO_OUTFIT_SPECS.map((spec, idx) => processOutfitSheet(spec, idx))
  );

  const composites: CompositeCell[] = [];

  for (let i = 0; i < allGroups.length; i += 1) {
    const group = allGroups[i];

    for (let j = 0; j < group.length; j += 1) {
      composites.push(group[j]);
    }
  }

  const atlasWidth = COLS_PER_OUTFIT * CELL_SIZE;
  const atlasHeight = HERO_OUTFIT_SPECS.length * CELL_SIZE;
  const atlasPath = path.join(OUTPUT_DIR, 'hero-outfits-atlas.webp');

  if (atlasWidth > 2048 || atlasHeight > 2048) {
    throw new Error(
      `hero-outfits-atlas.webp exceeds 2048px GPU limit: ${atlasWidth}x${atlasHeight}`
    );
  }

  console.log(
    `2/3 Packing hero-outfits-atlas.webp (${atlasWidth}x${atlasHeight})...`
  );

  const result = await sharp({
    create: {
      width: atlasWidth,
      height: atlasHeight,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .webp({ quality: 88, alphaQuality: 100, effort: 6 })
    .toFile(atlasPath);

  console.log(
    `    hero-outfits-atlas.webp: ${atlasWidth}x${atlasHeight} (${(result.size / 1024).toFixed(1)} KB)`
  );

  console.log('3/3 Writing typed manifest src/game/hero-outfit-atlas.ts...');

  const outfitUnion = HERO_OUTFIT_SPECS.map((s) => `  | '${s.id}'`).join('\n');

  const outfitRowEntries = HERO_OUTFIT_SPECS.map(
    (s, idx) => `  ${s.id}: ${idx},`
  ).join('\n');

  const outfitListEntries = HERO_OUTFIT_SPECS.map(
    (s) =>
      `  {\n    id: '${s.id}',\n    label: '${s.label}',\n    shortLabel: '${s.shortLabel}',\n  },`
  ).join('\n');

  const tsContent = `// Auto-generated by scripts/process-hero-outfits.ts — do not edit manually.

export const HERO_OUTFIT_ATLAS_WIDTH = ${atlasWidth};
export const HERO_OUTFIT_ATLAS_HEIGHT = ${atlasHeight};
export const HERO_OUTFIT_CELL_SIZE = ${CELL_SIZE};

export type HeroOutfitKey =
${outfitUnion};

export const HERO_OUTFIT_ROW = {
${outfitRowEntries}
} as const satisfies Record<HeroOutfitKey, number>;

export interface HeroOutfitOption {
  readonly id: HeroOutfitKey;
  readonly label: string;
  readonly shortLabel: string;
}

export const HERO_OUTFIT_OPTIONS: readonly HeroOutfitOption[] = [
${outfitListEntries}
];

export function isHeroOutfitKey(value: string): value is HeroOutfitKey {
  return value in HERO_OUTFIT_ROW;
}
`;

  writeFileSync(GENERATED_TS_PATH, tsContent, 'utf8');
  console.log('Done!');
}

void main();
