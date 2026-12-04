import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const SURVIVAL_DIR = path.join(ROOT, 'assets', 'survival-asset');
const OUTPUT_DIR = path.join(SURVIVAL_DIR, 'compiled');
const GENERATED_TS_PATH = path.join(ROOT, 'src', 'game', 'survival-atlas.ts');

const ICONS_FILE = path.join(
  SURVIVAL_DIR,
  'Gemini_Generated_Image_38ylr038ylr038yl.jfif'
);

const DAY_NIGHT_FILE = path.join(SURVIVAL_DIR, 'day-night-icons.jpg');

const BASE_ICON_KEYS = [
  'heartFull',
  'heartHalf',
  'heartEmpty',
  'hungerDrumstick',
  'tombstone',
  'medkitCross',
  'starvingAlert',
  'reviveHeart',
] as const;

const DAY_NIGHT_KEYS = ['daySun', 'nightMoon'] as const;

const ICON_KEYS = [...BASE_ICON_KEYS, ...DAY_NIGHT_KEYS] as const;

const CELL_SIZE = 128;
const ICON_COLS = 4;
const ICON_ROWS = 2;
const TOTAL_ATLAS_ROWS = 3;

function floodFillRemoveWhite(
  data: Uint8Array,
  width: number,
  height: number,
  extraSeeds?: readonly (readonly [number, number])[]
): void {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const isBg = (idx: number): boolean => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);

    return minC >= 232 && maxC - minC <= 26;
  };

  const enqueue = (x: number, y: number): void => {
    if (x < 0 || x >= width || y < 0 || y >= height) {
      return;
    }

    const idx = y * width + x;

    if (visited[idx] === 1 || !isBg(idx)) {
      return;
    }

    visited[idx] = 1;
    queue[tail] = idx;
    tail += 1;
  };

  for (let x = 0; x < width; x += 1) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }

  for (let y = 0; y < height; y += 1) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }

  if (extraSeeds) {
    for (let i = 0; i < extraSeeds.length; i += 1) {
      const seed = extraSeeds[i];

      enqueue(Math.round(seed[0] * width), Math.round(seed[1] * height));
    }
  }

  while (head < tail) {
    const idx = queue[head];

    head += 1;
    data[idx * 4 + 3] = 0;

    const x = idx % width;
    const y = (idx / width) | 0;

    enqueue(x - 1, y);
    enqueue(x + 1, y);
    enqueue(x, y - 1);
    enqueue(x, y + 1);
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
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (lum >= 210 && maxC - minC <= 34) {
          const factor = Math.max(0, Math.min(1, (244 - lum) / 44));
          const newAlpha = Math.round(data[p + 3] * factor);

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

async function compileSurvivalIcons(): Promise<void> {
  const meta = await sharp(ICONS_FILE).metadata();
  const fullW = meta.width ?? 1408;
  const fullH = meta.height ?? 768;
  const cellW = Math.floor(fullW / ICON_COLS);
  const cellH = Math.floor(fullH / ICON_ROWS);

  const composites: { input: Buffer; left: number; top: number }[] = [];

  for (let row = 0; row < ICON_ROWS; row += 1) {
    for (let col = 0; col < ICON_COLS; col += 1) {
      const iconIndex = row * ICON_COLS + col;
      const key = ICON_KEYS[iconIndex];
      const left = col * cellW;
      const top = row * cellH;
      const width = col === ICON_COLS - 1 ? fullW - left : cellW;
      const height = row === ICON_ROWS - 1 ? fullH - top : cellH;

      const cellRaw = await sharp(ICONS_FILE)
        .extract({ left, top, width, height })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      const pixels = new Uint8Array(cellRaw.data);
      const extraSeeds: readonly (readonly [number, number])[] | undefined =
        key === 'heartEmpty' ? [[0.5, 0.5]] : undefined;

      floodFillRemoveWhite(
        pixels,
        cellRaw.info.width,
        cellRaw.info.height,
        extraSeeds
      );

      const trimmedPng = await sharp(pixels, {
        raw: {
          width: cellRaw.info.width,
          height: cellRaw.info.height,
          channels: 4,
        },
      })
        .trim()
        .resize(CELL_SIZE - 12, CELL_SIZE - 12, {
          fit: 'contain',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .extend({
          top: 6,
          bottom: 6,
          left: 6,
          right: 6,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();

      composites.push({
        input: trimmedPng,
        left: col * CELL_SIZE,
        top: row * CELL_SIZE,
      });
    }
  }

  // Slice 2x1 custom hand-painted Day Sun & Night Moon icons onto row 2
  const dnMeta = await sharp(DAY_NIGHT_FILE).metadata();
  const dnW = dnMeta.width ?? 1408;
  const dnH = dnMeta.height ?? 768;
  const dnCellW = Math.floor(dnW / 2);

  for (let col = 0; col < DAY_NIGHT_KEYS.length; col += 1) {
    const left = col * dnCellW;
    const width = col === DAY_NIGHT_KEYS.length - 1 ? dnW - left : dnCellW;

    const cellRaw = await sharp(DAY_NIGHT_FILE)
      .extract({ left, top: 0, width, height: dnH })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const pixels = new Uint8Array(cellRaw.data);

    floodFillRemoveWhite(pixels, cellRaw.info.width, cellRaw.info.height);

    const trimmedPng = await sharp(pixels, {
      raw: {
        width: cellRaw.info.width,
        height: cellRaw.info.height,
        channels: 4,
      },
    })
      .trim()
      .resize(CELL_SIZE - 12, CELL_SIZE - 12, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .extend({
        top: 6,
        bottom: 6,
        left: 6,
        right: 6,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toBuffer();

    composites.push({
      input: trimmedPng,
      left: col * CELL_SIZE,
      top: ICON_ROWS * CELL_SIZE,
    });
  }

  const atlasW = ICON_COLS * CELL_SIZE;
  const atlasH = TOTAL_ATLAS_ROWS * CELL_SIZE;

  await sharp({
    create: {
      width: atlasW,
      height: atlasH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .webp({ quality: 88, alphaQuality: 100 })
    .toFile(path.join(OUTPUT_DIR, 'survival-atlas.webp'));

  const frameLines: string[] = [];

  for (let i = 0; i < ICON_KEYS.length; i += 1) {
    const key = ICON_KEYS[i];
    const col = i % ICON_COLS;
    const row = Math.floor(i / ICON_COLS);

    frameLines.push(
      `  ${key}: { x: ${col * CELL_SIZE}, y: ${row * CELL_SIZE}, width: ${CELL_SIZE}, height: ${CELL_SIZE} },`
    );
  }

  const tsContent = `// Auto-generated by scripts/process-survival.ts — do not edit manually.

export interface SurvivalAtlasFrame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const SURVIVAL_ATLAS_WIDTH = ${atlasW};
export const SURVIVAL_ATLAS_HEIGHT = ${atlasH};
export const SURVIVAL_CELL_SIZE = ${CELL_SIZE};

export type SurvivalIconKey =
${ICON_KEYS.map((k) => `  | '${k}'`).join('\n')};

export const SURVIVAL_ATLAS_FRAMES: Readonly<
  Record<SurvivalIconKey, SurvivalAtlasFrame>
> = {
${frameLines.join('\n')}
};
`;

  writeFileSync(GENERATED_TS_PATH, tsContent, 'utf8');
  console.log(
    `Compiled survival-atlas.webp (${atlasW}x${atlasH}) & src/game/survival-atlas.ts`
  );
}

async function main(): Promise<void> {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  await compileSurvivalIcons();
}

void main();
