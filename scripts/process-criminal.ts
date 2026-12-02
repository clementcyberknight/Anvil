import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const CRIMINAL_DIR = path.join(ROOT, 'assets', 'criminal-asset');
const OUTPUT_DIR = path.join(CRIMINAL_DIR, 'compiled');
const GENERATED_TS_PATH = path.join(ROOT, 'src', 'game', 'crime-atlas.ts');

const INTERIORS_FILE = path.join(
  CRIMINAL_DIR,
  'Gemini_Generated_Image_50vyu350vyu350vy.jfif'
);
const ICONS_FILE = path.join(
  CRIMINAL_DIR,
  'Gemini_Generated_Image_eww18zeww18zeww1.jfif'
);

const ICON_KEYS = [
  'banditMask',
  'pickpocketBag',
  'crowbarLoot',
  'bankVault',
  'wantedPoster',
  'handcuffs',
  'jailBars',
  'policeSiren',
  'brokenCrown',
  'gavelScandal',
  'lootSackGold',
  'smokeBomb',
] as const;

const CELL_SIZE = 128;
const ICON_COLS = 4;
const ICON_ROWS = 3;

function floodFillRemoveWhite(
  data: Uint8Array,
  width: number,
  height: number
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

    return maxC >= 232 && maxC - minC <= 26;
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

  while (head < tail) {
    const idx = queue[head];

    head += 1;
    data[idx * 4 + 3] = 0;

    const x = idx % width;
    const y = Math.floor(idx / width);

    enqueue(x - 1, y);
    enqueue(x + 1, y);
    enqueue(x, y - 1);
    enqueue(x, y + 1);
  }

  // Soft 1px fringe de-halo
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = y * width + x;
      const o = idx * 4;

      if (data[o + 3] === 0) {
        continue;
      }

      const touchesTransparent =
        data[(idx - 1) * 4 + 3] === 0 ||
        data[(idx + 1) * 4 + 3] === 0 ||
        data[(idx - width) * 4 + 3] === 0 ||
        data[(idx + width) * 4 + 3] === 0;

      if (touchesTransparent) {
        const lum = (data[o] + data[o + 1] + data[o + 2]) / 3;

        if (lum >= 220) {
          data[o + 3] = 0;
        }
      }
    }
  }
}

async function compileInteriors(): Promise<void> {
  const meta = await sharp(INTERIORS_FILE).metadata();
  const fullW = meta.width ?? 2048;
  const fullH = meta.height ?? 512;
  const halfW = Math.floor(fullW / 2);
  const gapTrim = Math.max(8, Math.round(fullW * 0.01));

  const vaultRaw = await sharp(INTERIORS_FILE)
    .extract({
      left: 0,
      top: 0,
      width: halfW - gapTrim,
      height: fullH,
    })
    .png()
    .toBuffer();

  await sharp(vaultRaw)
    .resize(640, 360, { fit: 'cover' })
    .webp({ quality: 84 })
    .toFile(path.join(OUTPUT_DIR, 'bank-vault-interior.webp'));

  const jailRaw = await sharp(INTERIORS_FILE)
    .extract({
      left: halfW + gapTrim,
      top: 0,
      width: fullW - (halfW + gapTrim),
      height: fullH,
    })
    .png()
    .toBuffer();

  await sharp(jailRaw)
    .resize(640, 360, { fit: 'cover' })
    .webp({ quality: 84 })
    .toFile(path.join(OUTPUT_DIR, 'jail-cell-interior.webp'));

  console.log('Compiled bank-vault-interior.webp & jail-cell-interior.webp (640x360)');
}

async function compileCrimeIcons(): Promise<void> {
  const meta = await sharp(ICONS_FILE).metadata();
  const fullW = meta.width ?? 1408;
  const fullH = meta.height ?? 1056;
  const cellW = Math.floor(fullW / ICON_COLS);
  const cellH = Math.floor(fullH / ICON_ROWS);

  const composites: { input: Buffer; left: number; top: number }[] = [];

  for (let row = 0; row < ICON_ROWS; row += 1) {
    for (let col = 0; col < ICON_COLS; col += 1) {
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
        top: row * CELL_SIZE,
      });
    }
  }

  const atlasW = ICON_COLS * CELL_SIZE;
  const atlasH = ICON_ROWS * CELL_SIZE;

  await sharp({
    create: {
      width: atlasW,
      height: atlasH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .webp({ quality: 88 })
    .toFile(path.join(OUTPUT_DIR, 'crime-icons-atlas.webp'));

  const frameLines: string[] = [];

  for (let i = 0; i < ICON_KEYS.length; i += 1) {
    const key = ICON_KEYS[i];
    const col = i % ICON_COLS;
    const row = Math.floor(i / ICON_COLS);

    frameLines.push(
      `  ${key}: { x: ${col * CELL_SIZE}, y: ${row * CELL_SIZE}, width: ${CELL_SIZE}, height: ${CELL_SIZE} },`
    );
  }

  const tsContent = `// Auto-generated by scripts/process-criminal.ts — do not edit manually.

export interface CrimeAtlasFrame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const CRIME_ICONS_ATLAS_WIDTH = ${atlasW};
export const CRIME_ICONS_ATLAS_HEIGHT = ${atlasH};
export const CRIME_ICONS_CELL_SIZE = ${CELL_SIZE};

export type CrimeIconKey =
${ICON_KEYS.map((k) => `  | '${k}'`).join('\n')};

export const CRIME_ICONS_FRAMES: Readonly<
  Record<CrimeIconKey, CrimeAtlasFrame>
> = {
${frameLines.join('\n')}
};
`;

  writeFileSync(GENERATED_TS_PATH, tsContent, 'utf8');
  console.log(`Compiled crime-icons-atlas.webp (${atlasW}x${atlasH}) & src/game/crime-atlas.ts`);
}

async function main(): Promise<void> {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  await compileInteriors();
  await compileCrimeIcons();
}

void main();
