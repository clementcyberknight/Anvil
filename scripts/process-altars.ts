import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

interface AltarSpec {
  readonly name: string;
  readonly src: string;
  readonly out: string;
  readonly clearInteriorWhiteAboveY?: number;
  readonly maxWidth: number;
}

const ROOT = process.cwd();
const ALTARS_DIR = path.join(ROOT, 'assets', 'altars');
const COMPILED_DIR = path.join(ALTARS_DIR, 'compiled');

const ALTAR_SPECS: readonly AltarSpec[] = [
  {
    name: 'altar-frost',
    src: path.join(ALTARS_DIR, 'altar-frost.jpg'),
    out: path.join(COMPILED_DIR, 'altar-frost.webp'),
    maxWidth: 360,
  },
  {
    name: 'altar-frost-summer',
    src: path.join(ALTARS_DIR, 'altar-frost-summer.jpg'),
    out: path.join(COMPILED_DIR, 'altar-frost-summer.webp'),
    maxWidth: 360,
  },
  {
    name: 'altar-hearth',
    src: path.join(ALTARS_DIR, 'altar-hearth.jpg'),
    out: path.join(COMPILED_DIR, 'altar-hearth.webp'),
    maxWidth: 360,
    clearInteriorWhiteAboveY: 0.52,
  },
  {
    name: 'altar-hearth-summer',
    src: path.join(ALTARS_DIR, 'altar-hearth-summer.jpg'),
    out: path.join(COMPILED_DIR, 'altar-hearth-summer.webp'),
    maxWidth: 360,
    clearInteriorWhiteAboveY: 0.52,
  },
  {
    name: 'altar-pine',
    src: path.join(ALTARS_DIR, 'altar-pine.jpg'),
    out: path.join(COMPILED_DIR, 'altar-pine.webp'),
    maxWidth: 360,
  },
  {
    name: 'altar-pine-summer',
    src: path.join(ALTARS_DIR, 'altar-pine-summer.jpg'),
    out: path.join(COMPILED_DIR, 'altar-pine-summer.webp'),
    maxWidth: 360,
  },
];

function isExteriorWhiteOrTransparent(data: Buffer, offset: number): boolean {
  const a = data[offset + 3];

  if (a < 20) {
    return true;
  }

  const r = data[offset];
  const g = data[offset + 1];
  const b = data[offset + 2];

  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const chroma = maxC - minC;

  return minC >= 228 && chroma <= 24;
}

function stripWhiteBackground(
  data: Buffer,
  width: number,
  height: number,
  clearInteriorWhiteAboveY?: number
): void {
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

  if (clearInteriorWhiteAboveY !== undefined) {
    const maxY = Math.floor(height * clearInteriorWhiteAboveY);

    for (let y = 1; y < maxY; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const idx = y * width + x;

        if (visited[idx] === 1) {
          continue;
        }

        const p = idx * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);

        // Pure studio-white enclosed holes (stricter than blue-tinted winter snow)
        if (minC >= 242 && maxC - minC <= 6) {
          visited[idx] = 1;
          queue[tail] = idx;
          tail += 1;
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

    if (x > 0) enqueueIfBg(x - 1, y);
    if (x + 1 < width) enqueueIfBg(x + 1, y);
    if (y > 0) enqueueIfBg(x, y - 1);
    if (y + 1 < height) enqueueIfBg(x, y + 1);
  }

  // Smoothly de-halo 2px anti-aliased whitish fringe adjacent to removed background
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

        if (lum >= 208 && chroma <= 36) {
          const factor = Math.max(0, Math.min(1, (242 - lum) / 46));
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

async function main(): Promise<void> {
  if (!existsSync(COMPILED_DIR)) {
    mkdirSync(COMPILED_DIR, { recursive: true });
  }

  for (const spec of ALTAR_SPECS) {
    const raw = await sharp(spec.src)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const buf = Buffer.from(raw.data);

    stripWhiteBackground(
      buf,
      raw.info.width,
      raw.info.height,
      spec.clearInteriorWhiteAboveY
    );

    // Find tight opaque bounding box
    let minX = raw.info.width;
    let minY = raw.info.height;
    let maxX = 0;
    let maxY = 0;

    for (let y = 0; y < raw.info.height; y += 1) {
      for (let x = 0; x < raw.info.width; x += 1) {
        if (buf[(y * raw.info.width + x) * 4 + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    const pad = 4;
    const left = Math.max(0, minX - pad);
    const top = Math.max(0, minY - pad);
    const cropW = Math.min(raw.info.width - left, maxX - minX + 1 + pad * 2);
    const cropH = Math.min(raw.info.height - top, maxY - minY + 1 + pad * 2);

    const outInfo = await sharp(buf, {
      raw: {
        width: raw.info.width,
        height: raw.info.height,
        channels: 4,
      },
    })
      .extract({ left, top, width: cropW, height: cropH })
      .resize({ width: spec.maxWidth, withoutEnlargement: true })
      .webp({ quality: 88, alphaQuality: 100 })
      .toFile(spec.out);

    console.log(
      `${spec.name}.webp: ${outInfo.width}x${outInfo.height} (${outInfo.size} bytes)`
    );
  }
}

void main();
