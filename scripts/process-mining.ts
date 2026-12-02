import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const MINING_DIR = path.join(ROOT, 'assets', 'mining-asset');
const OUT_DIR = path.join(MINING_DIR, 'compiled');
const GENERATED_TS = path.join(ROOT, 'src', 'game', 'mining-atlas.ts');

const DEPTHS_FILE = path.join(
  MINING_DIR,
  'Gemini_Generated_Image_18ig8c18ig8c18ig.jfif'
);
const YETIS_FILE = path.join(
  MINING_DIR,
  'Gemini_Generated_Image_b6j8w0b6j8w0b6j8.jfif'
);
const PROPS_FILE = path.join(
  MINING_DIR,
  'Gemini_Generated_Image_gbot10gbot10gbot.jfif'
);
const ICONS_FILE = path.join(
  MINING_DIR,
  'Gemini_Generated_Image_sfzbussfzbussfzb.jfif'
);

function floodFillWhiteToTransparent(
  rgba: Buffer,
  width: number,
  height: number,
  threshold = 236
): Buffer {
  const out = Buffer.from(rgba);
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const isBg = (idx: number): boolean => {
    const p = idx * 4;
    const r = out[p] ?? 0;
    const g = out[p + 1] ?? 0;
    const b = out[p + 2] ?? 0;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return r >= threshold && g >= threshold && b >= threshold && maxC - minC <= 24;
  };

  const enqueue = (x: number, y: number): void => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const idx = y * width + x;
    if (visited[idx] === 1) return;
    if (!isBg(idx)) return;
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
    const idx = queue[head]!;
    head += 1;
    out[idx * 4 + 3] = 0;

    const x = idx % width;
    const y = (idx - x) / width;
    enqueue(x + 1, y);
    enqueue(x - 1, y);
    enqueue(x, y + 1);
    enqueue(x, y - 1);
  }

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = y * width + x;
      const p = idx * 4;
      if (out[p + 3] === 0) continue;
      const r = out[p] ?? 0;
      const g = out[p + 1] ?? 0;
      const b = out[p + 2] ?? 0;
      if (r >= 225 && g >= 225 && b >= 225 && Math.max(r, g, b) - Math.min(r, g, b) <= 20) {
        const hasTransparentNeighbor =
          out[(idx - 1) * 4 + 3] === 0 ||
          out[(idx + 1) * 4 + 3] === 0 ||
          out[(idx - width) * 4 + 3] === 0 ||
          out[(idx + width) * 4 + 3] === 0;
        if (hasTransparentNeighbor) {
          out[p + 3] = 0;
        }
      }
    }
  }

  return out;
}

async function extractCleanCellToPng(
  srcPath: string,
  left: number,
  top: number,
  width: number,
  height: number,
  insetPx: number,
  targetSize: number,
  alignBottomBaseline: boolean
): Promise<Buffer> {
  const safeLeft = Math.max(0, Math.round(left + insetPx));
  const safeTop = Math.max(0, Math.round(top + insetPx));
  const safeW = Math.max(8, Math.round(width - insetPx * 2));
  const safeH = Math.max(8, Math.round(height - insetPx * 2));

  const { data, info } = await sharp(srcPath)
    .extract({ left: safeLeft, top: safeTop, width: safeW, height: safeH })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const transparent = floodFillWhiteToTransparent(data, info.width, info.height);

  let minX = info.width;
  let minY = info.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      if ((transparent[(y * info.width + x) * 4 + 3] ?? 0) > 10) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return sharp({
      create: {
        width: targetSize,
        height: targetSize,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const maxInner = targetSize - 10;
  const scale = Math.min(maxInner / cropW, maxInner / cropH);
  const resizedW = Math.max(1, Math.round(cropW * scale));
  const resizedH = Math.max(1, Math.round(cropH * scale));

  const croppedResized = await sharp(transparent, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .extract({ left: minX, top: minY, width: cropW, height: cropH })
    .resize(resizedW, resizedH, { fit: 'fill' })
    .png()
    .toBuffer();

  const padLeft = Math.floor((targetSize - resizedW) / 2);
  const padTop = alignBottomBaseline
    ? Math.max(0, targetSize - 4 - resizedH)
    : Math.floor((targetSize - resizedH) / 2);

  return sharp({
    create: {
      width: targetSize,
      height: targetSize,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: croppedResized, left: padLeft, top: padTop }])
    .png()
    .toBuffer();
}

async function compileDepthBackdrops(): Promise<void> {
  const meta = await sharp(DEPTHS_FILE).metadata();
  const w = meta.width ?? 1408;
  const h = meta.height ?? 768;
  const halfW = Math.floor(w / 2);
  const halfH = Math.floor(h / 2);

  const panels: readonly { readonly depth: number; readonly col: number; readonly row: number }[] = [
    { depth: 1, col: 0, row: 0 },
    { depth: 2, col: 1, row: 0 },
    { depth: 3, col: 0, row: 1 },
    { depth: 4, col: 1, row: 1 },
  ];

  for (let i = 0; i < panels.length; i += 1) {
    const p = panels[i]!;
    const left = p.col * halfW;
    const top = p.row * halfH;
    const width = p.col === 1 ? w - left : halfW;
    const height = p.row === 1 ? h - top : halfH;
    const cellBuf = await sharp(DEPTHS_FILE)
      .extract({ left, top, width, height })
      .png()
      .toBuffer();
    const rawCell = await sharp(cellBuf)
      .trim({ background: '#FFFFFF', threshold: 28 })
      .resize(640, 360, { fit: 'cover' })
      .webp({ quality: 82 })
      .toFile(path.join(OUT_DIR, `cave-depth-${p.depth}.webp`));
    console.log(`Compiled cave-depth-${p.depth}.webp (${rawCell.size} bytes)`);
  }
}

async function compileYetiMiningAtlas(): Promise<void> {
  const meta = await sharp(YETIS_FILE).metadata();
  const w = meta.width ?? 1408;
  const h = meta.height ?? 768;
  const cellW = w / 4;
  const cellH = h / 2;
  const target = 128;

  const composites: { input: Buffer; left: number; top: number }[] = [];
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const buf = await extractCleanCellToPng(
        YETIS_FILE,
        col * cellW,
        row * cellH,
        cellW,
        cellH,
        14,
        target,
        true
      );
      composites.push({ input: buf, left: col * target, top: row * target });
    }
  }

  const info = await sharp({
    create: {
      width: target * 4,
      height: target * 2,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .webp({ quality: 86, alphaQuality: 92 })
    .toFile(path.join(OUT_DIR, 'mining-yetis-atlas.webp'));
  console.log(`Compiled mining-yetis-atlas.webp (${info.size} bytes)`);
}

async function compilePropsAndIconsAtlas(): Promise<void> {
  const target = 128;
  const propsMeta = await sharp(PROPS_FILE).metadata();
  const pw = propsMeta.width ?? 1408;
  const ph = propsMeta.height ?? 768;
  const pCellW = pw / 4;
  const pCellH = ph / 2;

  const iconsMeta = await sharp(ICONS_FILE).metadata();
  const iw = iconsMeta.width ?? 1024;
  const ih = iconsMeta.height ?? 1024;
  const iCellW = iw / 2;
  const iCellH = ih / 2;

  const composites: { input: Buffer; left: number; top: number }[] = [];

  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const buf = await extractCleanCellToPng(
        PROPS_FILE,
        col * pCellW,
        row * pCellH,
        pCellW,
        pCellH,
        10,
        target,
        false
      );
      composites.push({ input: buf, left: col * target, top: row * target });
    }
  }

  const iconCoords: readonly (readonly [number, number])[] = [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ];
  for (let i = 0; i < iconCoords.length; i += 1) {
    const [ic, ir] = iconCoords[i]!;
    const buf = await extractCleanCellToPng(
      ICONS_FILE,
      ic * iCellW,
      ir * iCellH,
      iCellW,
      iCellH,
      10,
      target,
      false
    );
    composites.push({ input: buf, left: i * target, top: 2 * target });
  }

  const info = await sharp({
    create: {
      width: target * 4,
      height: target * 3,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .webp({ quality: 86, alphaQuality: 92 })
    .toFile(path.join(OUT_DIR, 'mining-props-atlas.webp'));
  console.log(`Compiled mining-props-atlas.webp (${info.size} bytes)`);
}

function writeAtlasManifestTs(): void {
  const content = `// Auto-generated by scripts/process-mining.ts — do not edit manually.

export interface MiningAtlasFrame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const MINING_YETI_ATLAS_WIDTH = 512;
export const MINING_YETI_ATLAS_HEIGHT = 256;
export const MINING_YETI_CELL_SIZE = 128;
export const MINING_YETI_FRAMES_PER_ROW = 4;

export const MINING_PROPS_ATLAS_WIDTH = 512;
export const MINING_PROPS_ATLAS_HEIGHT = 384;
export const MINING_PROPS_CELL_SIZE = 128;

export type MiningPropKey =
  | 'minecartEmpty'
  | 'minecartFull'
  | 'lanternCrate'
  | 'repairKit'
  | 'impactSpark'
  | 'rockDust'
  | 'oreShimmer'
  | 'caveTorch'
  | 'crackedPickaxe'
  | 'minerHelmet'
  | 'expeditionHourglass'
  | 'lootCrate';

export const MINING_PROPS_FRAMES: Readonly<
  Record<MiningPropKey, MiningAtlasFrame>
> = {
  minecartEmpty: { x: 0, y: 0, width: 128, height: 128 },
  minecartFull: { x: 128, y: 0, width: 128, height: 128 },
  lanternCrate: { x: 256, y: 0, width: 128, height: 128 },
  repairKit: { x: 384, y: 0, width: 128, height: 128 },
  impactSpark: { x: 0, y: 128, width: 128, height: 128 },
  rockDust: { x: 128, y: 128, width: 128, height: 128 },
  oreShimmer: { x: 256, y: 128, width: 128, height: 128 },
  caveTorch: { x: 384, y: 128, width: 128, height: 128 },
  crackedPickaxe: { x: 0, y: 256, width: 128, height: 128 },
  minerHelmet: { x: 128, y: 256, width: 128, height: 128 },
  expeditionHourglass: { x: 256, y: 256, width: 128, height: 128 },
  lootCrate: { x: 384, y: 256, width: 128, height: 128 },
};
`;
  writeFileSync(GENERATED_TS, content, 'utf8');
  console.log(`Generated ${GENERATED_TS}`);
}

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });
  await compileDepthBackdrops();
  await compileYetiMiningAtlas();
  await compilePropsAndIconsAtlas();
  writeAtlasManifestTs();
}

void main();
