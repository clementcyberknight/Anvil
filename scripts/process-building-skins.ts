import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

type BuildingSkinSlot = 'townHall' | 'watchtower';

interface BuildingSkinSpec {
  readonly key: string;
  readonly slot: BuildingSkinSlot;
  readonly winterPath: string;
  readonly summerPath: string;
  readonly maxWidth: number;
  readonly anchorX: number;
  readonly anchorY: number;
}

interface ProcessedSkin {
  readonly key: string;
  readonly slot: BuildingSkinSlot;
  readonly width: number;
  readonly height: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly buffer: Buffer;
}

interface PackedSkin {
  readonly key: string;
  readonly slot: BuildingSkinSlot;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly buffer: Buffer;
}

const ROOT = process.cwd();
const V3_INBOX_DIR = path.join(ROOT, 'v3-art-inbox');
const OUTPUT_DIR = path.join(ROOT, 'assets', 'game_asset', 'compiled');
const GENERATED_TS_PATH = path.join(
  ROOT,
  'src',
  'game',
  'building-skin-atlas.ts'
);

const MAX_ATLAS_DIM = 2048;
const ATLAS_PADDING = 8;

const BUILDING_SKIN_SPECS: readonly BuildingSkinSpec[] = [
  {
    key: 'golden_bear_town_hall',
    slot: 'townHall',
    winterPath: path.join(
      V3_INBOX_DIR,
      '01_founder',
      'golden_bear_town_hall',
      'golden_bear_town_hall_sprite_winter.png'
    ),
    summerPath: path.join(
      V3_INBOX_DIR,
      '01_founder',
      'golden_bear_town_hall',
      'golden_bear_town_hall_sprite_summer.png'
    ),
    maxWidth: 310,
    anchorX: 0.5,
    anchorY: 0.84,
  },
  {
    key: 'froststone_town_hall',
    slot: 'townHall',
    winterPath: path.join(
      V3_INBOX_DIR,
      '02_heirlooms',
      'froststone_town_hall',
      'froststone_town_hall_sprite_winter.png'
    ),
    summerPath: path.join(
      V3_INBOX_DIR,
      '02_heirlooms',
      'froststone_town_hall',
      'froststone_town_hall_sprite_summer.png'
    ),
    maxWidth: 310,
    anchorX: 0.5,
    anchorY: 0.84,
  },
  {
    key: 'great_pine_lodge',
    slot: 'townHall',
    winterPath: path.join(
      V3_INBOX_DIR,
      '02_heirlooms',
      'great_pine_lodge',
      'great_pine_lodge_sprite_winter.png'
    ),
    summerPath: path.join(
      V3_INBOX_DIR,
      '02_heirlooms',
      'great_pine_lodge',
      'great_pine_lodge_sprite_summer.png'
    ),
    maxWidth: 310,
    anchorX: 0.5,
    anchorY: 0.84,
  },
  {
    key: 'golden_watchtower',
    slot: 'watchtower',
    winterPath: path.join(
      V3_INBOX_DIR,
      '01_founder',
      'golden_watchtower',
      'golden_watchtower_sprite_winter.png'
    ),
    summerPath: path.join(
      V3_INBOX_DIR,
      '01_founder',
      'golden_watchtower',
      'golden_watchtower_sprite_summer.png'
    ),
    maxWidth: 215,
    anchorX: 0.5,
    anchorY: 0.88,
  },
  {
    key: 'aurora_spire',
    slot: 'watchtower',
    winterPath: path.join(
      V3_INBOX_DIR,
      '02_heirlooms',
      'aurora_spire',
      'aurora_spire_sprite_winter.png'
    ),
    summerPath: path.join(
      V3_INBOX_DIR,
      '02_heirlooms',
      'aurora_spire',
      'aurora_spire_sprite_summer.png'
    ),
    maxWidth: 215,
    anchorX: 0.5,
    anchorY: 0.88,
  },
  {
    key: 'pine_crown_watchtower',
    slot: 'watchtower',
    winterPath: path.join(
      V3_INBOX_DIR,
      '02_heirlooms',
      'pine_crown_watchtower',
      'pine_crown_watchtower_sprite_winter.png'
    ),
    summerPath: path.join(
      V3_INBOX_DIR,
      '02_heirlooms',
      'pine_crown_watchtower',
      'pine_crown_watchtower_sprite_summer.png'
    ),
    maxWidth: 215,
    anchorX: 0.5,
    anchorY: 0.88,
  },
];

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

      if (alpha > 16) {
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

async function processSkinFromPath(
  spec: BuildingSkinSpec,
  inputPath: string
): Promise<ProcessedSkin> {
  if (!existsSync(inputPath)) {
    throw new Error(`Missing source file for "${spec.key}": ${inputPath}`);
  }

  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const bounds = findAlphaBounds(data, info.width, info.height);

  const resized = await sharp(data, {
    raw: {
      width: info.width,
      height: info.height,
      channels: 4,
    },
  })
    .extract({
      left: bounds.left,
      top: bounds.top,
      width: bounds.cropWidth,
      height: bounds.cropHeight,
    })
    .resize({
      width: spec.maxWidth,
      withoutEnlargement: true,
      kernel: sharp.kernel.lanczos3,
    })
    .png()
    .toBuffer({ resolveWithObject: true });

  return {
    key: spec.key,
    slot: spec.slot,
    width: resized.info.width,
    height: resized.info.height,
    anchorX: spec.anchorX,
    anchorY: spec.anchorY,
    buffer: resized.data,
  };
}

function packSkinsOnShelves(
  sprites: readonly ProcessedSkin[],
  atlasWidth: number,
  padding: number
): { packed: PackedSkin[]; atlasHeight: number } {
  const sorted = [...sprites].sort((a, b) => b.height - a.height);
  const packed: PackedSkin[] = [];

  let cursorX = padding;
  let cursorY = padding;
  let shelfHeight = 0;

  for (const sprite of sorted) {
    if (cursorX + sprite.width + padding > atlasWidth) {
      cursorX = padding;
      cursorY += shelfHeight + padding;
      shelfHeight = 0;
    }

    packed.push({
      key: sprite.key,
      slot: sprite.slot,
      x: cursorX,
      y: cursorY,
      width: sprite.width,
      height: sprite.height,
      anchorX: sprite.anchorX,
      anchorY: sprite.anchorY,
      buffer: sprite.buffer,
    });

    cursorX += sprite.width + padding;

    if (sprite.height > shelfHeight) {
      shelfHeight = sprite.height;
    }
  }

  const rawHeight = cursorY + shelfHeight + padding;
  const atlasHeight = Math.ceil(rawHeight / 16) * 16;

  return { packed, atlasHeight };
}

async function compileAtlas(
  sprites: readonly ProcessedSkin[],
  atlasWidth: number,
  outFileName: string
): Promise<{ packed: PackedSkin[]; atlasHeight: number }> {
  const { packed, atlasHeight } = packSkinsOnShelves(
    sprites,
    atlasWidth,
    ATLAS_PADDING
  );

  const atlasPath = path.join(OUTPUT_DIR, outFileName);

  if (atlasWidth > MAX_ATLAS_DIM || atlasHeight > MAX_ATLAS_DIM) {
    throw new Error(
      `${outFileName} exceeds ${MAX_ATLAS_DIM}px GPU limit: ${atlasWidth}x${atlasHeight}`
    );
  }

  const result = await sharp({
    create: {
      width: atlasWidth,
      height: atlasHeight,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(
      packed.map((s) => ({
        input: s.buffer,
        left: s.x,
        top: s.y,
      }))
    )
    .webp({ quality: 82, alphaQuality: 96, effort: 6 })
    .toFile(atlasPath);

  console.log(
    `    ${outFileName}: ${atlasWidth}x${atlasHeight} (${(result.size / 1024).toFixed(1)} KB)`
  );

  return { packed, atlasHeight };
}

function formatFrameMap(packed: readonly PackedSkin[]): string {
  const sortedByKey = [...packed].sort((a, b) => a.key.localeCompare(b.key));

  return sortedByKey
    .map(
      (s) =>
        `  ${s.key}: {\n    x: ${s.x},\n    y: ${s.y},\n    width: ${s.width},\n    height: ${s.height},\n    anchorX: ${s.anchorX},\n    anchorY: ${s.anchorY},\n  },`
    )
    .join('\n');
}

async function main(): Promise<void> {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  console.log(
    `1/3 Processing ${BUILDING_SKIN_SPECS.length} Winter building skins...`
  );

  const winterProcessed = await Promise.all(
    BUILDING_SKIN_SPECS.map((spec) =>
      processSkinFromPath(spec, spec.winterPath)
    )
  );

  console.log(
    `2/3 Processing ${BUILDING_SKIN_SPECS.length} Summer building skins...`
  );

  const summerProcessed = await Promise.all(
    BUILDING_SKIN_SPECS.map((spec) =>
      processSkinFromPath(spec, spec.summerPath)
    )
  );

  const atlasWidth = 1024;

  const [winterAtlas, summerAtlas] = await Promise.all([
    compileAtlas(winterProcessed, atlasWidth, 'building-skins-atlas.webp'),
    compileAtlas(
      summerProcessed,
      atlasWidth,
      'building-skins-atlas-summer.webp'
    ),
  ]);

  console.log(
    '3/3 Generating typed manifest src/game/building-skin-atlas.ts...'
  );

  const townHallKeys = BUILDING_SKIN_SPECS.filter((s) => s.slot === 'townHall')
    .map((s) => s.key)
    .sort((a, b) => a.localeCompare(b));

  const watchtowerKeys = BUILDING_SKIN_SPECS.filter(
    (s) => s.slot === 'watchtower'
  )
    .map((s) => s.key)
    .sort((a, b) => a.localeCompare(b));

  const allKeys = [...townHallKeys, ...watchtowerKeys].sort((a, b) =>
    a.localeCompare(b)
  );

  const tsContent = `// Auto-generated by scripts/process-building-skins.ts — do not edit manually.
import type { AtlasSpriteFrame } from '@/game/town-atlas';

export const BUILDING_SKIN_ATLAS_WIDTH = ${atlasWidth};
export const BUILDING_SKIN_ATLAS_HEIGHT = ${winterAtlas.atlasHeight};
export const BUILDING_SKIN_SUMMER_ATLAS_WIDTH = ${atlasWidth};
export const BUILDING_SKIN_SUMMER_ATLAS_HEIGHT = ${summerAtlas.atlasHeight};

export type TownHallSkinKey =
${townHallKeys.map((k) => `  | '${k}'`).join('\n')};

export type WatchtowerSkinKey =
${watchtowerKeys.map((k) => `  | '${k}'`).join('\n')};

export type BuildingSkinKey = TownHallSkinKey | WatchtowerSkinKey;

export const TOWN_HALL_SKIN_KEYS: readonly TownHallSkinKey[] = [
${townHallKeys.map((k) => `  '${k}',`).join('\n')}
];

export const WATCHTOWER_SKIN_KEYS: readonly WatchtowerSkinKey[] = [
${watchtowerKeys.map((k) => `  '${k}',`).join('\n')}
];

export const BUILDING_SKIN_KEYS: readonly BuildingSkinKey[] = [
${allKeys.map((k) => `  '${k}',`).join('\n')}
];

export const BUILDING_SKIN_FRAMES = {
${formatFrameMap(winterAtlas.packed)}
} as const satisfies Record<BuildingSkinKey, AtlasSpriteFrame>;

export const BUILDING_SKIN_SUMMER_FRAMES = {
${formatFrameMap(summerAtlas.packed)}
} as const satisfies Record<BuildingSkinKey, AtlasSpriteFrame>;

export function isTownHallSkinKey(value: string): value is TownHallSkinKey {
  for (let i = 0; i < TOWN_HALL_SKIN_KEYS.length; i += 1) {
    if (TOWN_HALL_SKIN_KEYS[i] === value) {
      return true;
    }
  }

  return false;
}

export function isWatchtowerSkinKey(value: string): value is WatchtowerSkinKey {
  for (let i = 0; i < WATCHTOWER_SKIN_KEYS.length; i += 1) {
    if (WATCHTOWER_SKIN_KEYS[i] === value) {
      return true;
    }
  }

  return false;
}

export function isBuildingSkinKey(value: string): value is BuildingSkinKey {
  return isTownHallSkinKey(value) || isWatchtowerSkinKey(value);
}

/**
 * Static Metro require refs kept inside lazy getters so Bun test imports do
 * not attempt to parse binary WebP files at module evaluation time.
 */
export function getBuildingSkinAtlasAsset(): number {
  return require('@/assets/game_asset/compiled/building-skins-atlas.webp');
}

export function getBuildingSkinSummerAtlasAsset(): number {
  return require('@/assets/game_asset/compiled/building-skins-atlas-summer.webp');
}
`;

  writeFileSync(GENERATED_TS_PATH, tsContent, 'utf8');
  console.log('Done!');
}

void main();
