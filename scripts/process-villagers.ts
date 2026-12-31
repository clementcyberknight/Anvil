import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

interface VillagerSheetSpec {
  readonly role: string;
  readonly filename: string;
  readonly label: string;
}

const ROOT = process.cwd();
const VILLAGER_ASSET_DIR = path.join(ROOT, 'assets', 'villager-asset');
const OUTPUT_DIR = path.join(VILLAGER_ASSET_DIR, 'compiled');
const GENERATED_TS_PATH = path.join(ROOT, 'src', 'game', 'villager-atlas.ts');

// 23 columns (16 walk + 4 attack + 2 death + 1 special) x 26 roles at 78px = 1794 x 2028 (<= 2048px GPU cap)
const CELL_SIZE = 78;
const FRAMES_PER_DIR = 4;
const DIRECTIONS_COUNT = 4; // 0: front, 1: right, 2: back, 3: left (mirrored right)
const ATTACK_COL_START = 16;
const DEATH_COL_START = 20;
const DEATH_FRAMES_COUNT = 2;
const SPECIAL_COL = 22;
const TOTAL_COLS = 23;
const DRAW_INNER_MAX_W = 70;
const DRAW_INNER_MAX_H = 70;
const FEET_BASELINE_Y = 75;

const VILLAGER_SPECS: readonly VillagerSheetSpec[] = [
  {
    role: 'hero',
    filename: 'Chibi Yeti Explorer Walking Cycle.png',
    label: 'Player Yeti',
  },
  {
    role: 'mayor',
    filename: 'Chibi Yeti Mayor Walk Cycle.png',
    label: 'AI Mayor',
  },
  {
    role: 'citizen',
    filename: 'Chibi Yeti Walk Cycle Sprite Sheet.png',
    label: 'Town Citizen',
  },
  {
    role: 'builder',
    filename: 'Blue Yeti Carpenter Walk Cycle.png',
    label: 'Master Builder',
  },
  {
    role: 'baker',
    filename: 'Bakery Yeti Sprite Sheet.png',
    label: 'Cozy Baker',
  },
  {
    role: 'blacksmith',
    filename: 'Chibi Yeti Blacksmith Sprite Sheet.png',
    label: 'Blacksmith',
  },
  {
    role: 'lumberjack',
    filename: 'Lumberjack Yeti Character Sprite Sheet.png',
    label: 'Lumberjack',
  },
  {
    role: 'farmer',
    filename: 'Yeti Farmer Walking Sprite Sheet.png',
    label: 'Valley Farmer',
  },
  {
    role: 'rancher',
    filename: 'Yeti Farmer Sprite Sheet Poses.png',
    label: 'Yak Rancher',
  },
  {
    role: 'miller',
    filename: 'Chibi Yeti Farmer Walk Cycle.png',
    label: 'Windmill Miller',
  },
  {
    role: 'angler',
    filename: 'Fishing Yeti Walking Sprite Sheet.png',
    label: 'Lake Angler',
  },
  {
    role: 'banker',
    filename: 'Blue Yeti Scholar Walk Cycle.png',
    label: 'Town Banker',
  },
  {
    role: 'landlord',
    filename: 'Chibi Yeti Merchant Walking Sprite Sheet.png',
    label: 'Property Landlord',
  },
  {
    role: 'police',
    filename: 'Chibi Yeti Winter Guard Sprite Sheet.png',
    label: 'Town Guard',
  },
  {
    role: 'criminal',
    filename: 'Sneaky Yeti Rogue Walk Cycle.png',
    label: 'Sneaky Outlaw',
  },
  {
    role: 'priest',
    filename: 'Chibi Yeti Mystic Walk Cycle.png',
    label: 'Priest',
  },
  {
    role: 'unemployed',
    filename: 'Sleepy Yeti Wanderer Sprite Sheet.png',
    label: 'Drifter',
  },
  {
    role: 'miner',
    filename: 'Miner Yeti Walk Cycle.jfif',
    label: 'Cave Miner',
  },
  {
    role: 'shieldguard',
    filename: 'Shieldguard Yeti Walk Cycle.jfif',
    label: 'Shieldguard',
  },
  {
    role: 'archer',
    filename: 'Ice Archer Yeti Walk Cycle.jfif',
    label: 'Ice-Archer',
  },
  {
    role: 'ram',
    filename: 'Timber Ram Sapper Yeti Walk Cycle.jfif',
    label: 'Timber Ram Sapper',
  },
  {
    role: 'apothecary',
    filename: 'Field Apothecary Yeti Walk Cycle.jfif',
    label: 'Field Apothecary',
  },
  {
    role: 'doctor',
    filename: 'Gemini_Generated_Image_pbqe9apbqe9apbqe.jfif',
    label: 'Town Doctor',
  },
  {
    role: 'travellerWayfarer',
    filename: 'Traveller Wayfarer Yeti Walk Cycle.png',
    label: 'Alpine Wayfarer',
  },
  {
    role: 'travellerExplorer',
    filename: 'Traveller Explorer Yeti Walk Cycle.png',
    label: 'Summit Explorer',
  },
  {
    role: 'travellerTrader',
    filename: 'Traveller Trader Yeti Walk Cycle.png',
    label: 'Caravan Trader',
  },
];

function isExteriorWhiteOrTransparent(
  data: Buffer,
  pixelOffset: number
): boolean {
  const r = data[pixelOffset];
  const g = data[pixelOffset + 1];
  const b = data[pixelOffset + 2];
  const a = data[pixelOffset + 3];

  if (a < 20) {
    return true;
  }

  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const chroma = maxC - minC;

  return minC >= 232 && chroma <= 22;
}

function stripCellWhiteBackground(
  data: Buffer,
  width: number,
  height: number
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

  // Soft 2px fringe de-halo on exterior border pixels without touching white fur inside outlines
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

interface CompositeCell {
  readonly input: Buffer;
  readonly left: number;
  readonly top: number;
}

const INK = '#2A1D16';

function buildAttackOverlaySvg(role: string, dir: 0 | 1 | 2): string {
  // Dir: 0 = Front (South), 1 = Right (East), 2 = Back (North). Dir 3 (Left) mirrors Dir 1.
  const isSide = dir === 1;
  const isBack = dir === 2;

  if (role === 'shieldguard') {
    const shieldX = isSide ? 54 : 48;
    const shieldY = isBack ? 32 : 40;
    const arcPath = isSide
      ? 'M42,18 C72,22 82,46 68,68 C72,48 64,28 42,18 Z'
      : isBack
        ? 'M16,28 C34,10 66,12 76,30 C58,18 32,18 16,28 Z'
        : 'M14,56 C28,78 62,78 76,54 C58,70 30,70 14,56 Z';

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_SIZE}" height="${CELL_SIZE}" viewBox="0 0 88 88">
      <path d="${arcPath}" fill="#8AE8FF" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="${shieldX},${shieldY} ${shieldX + 20},${shieldY + 5} ${shieldX + 18},${shieldY + 22} ${shieldX + 8},${shieldY + 29} ${shieldX - 2},${shieldY + 20}"
        fill="#3A7EC2" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="${shieldX + 6},${shieldY + 8} ${shieldX + 14},${shieldY + 8} ${shieldX + 12},${shieldY + 18} ${shieldX + 8},${shieldY + 18}"
        fill="#F7C244"/>
    </svg>`;
  }

  if (role === 'lumberjack') {
    const axeSweep = isSide
      ? `<path d="M36,12 C74,16 84,48 66,72 C72,48 62,26 36,12 Z" fill="#BCEFFF" stroke="${INK}" stroke-width="2"/>
         <g transform="translate(52, 26) rotate(32)">
           <rect x="0" y="0" width="6" height="32" rx="2" fill="#8B542D" stroke="${INK}" stroke-width="2"/>
           <path d="M4,0 L20,-6 C24,4 22,14 14,18 L4,10 Z" fill="#C4CDD9" stroke="${INK}" stroke-width="2.2"/>
         </g>`
      : `<path d="M12,48 C24,78 66,78 78,44 C60,68 28,68 12,48 Z" fill="#BCEFFF" stroke="${INK}" stroke-width="2"/>
         <g transform="translate(56, 22) rotate(48)">
           <rect x="0" y="0" width="5" height="28" rx="2" fill="#8B542D" stroke="${INK}" stroke-width="2"/>
           <path d="M3,0 L18,-5 C21,4 19,12 12,16 L3,9 Z" fill="#C4CDD9" stroke="${INK}" stroke-width="2"/>
         </g>`;

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_SIZE}" height="${CELL_SIZE}" viewBox="0 0 88 88">${axeSweep}</svg>`;
  }

  if (role === 'archer') {
    const bow = isSide
      ? `<path d="M56,22 C74,34 74,56 56,68" fill="none" stroke="#8B542D" stroke-width="4.5" stroke-linecap="round"/>
         <path d="M56,22 C74,34 74,56 56,68" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
         <line x1="56" y1="22" x2="56" y2="68" stroke="#D9F4FF" stroke-width="1.8"/>
         <line x1="48" y1="45" x2="82" y2="45" stroke="#8B542D" stroke-width="3"/>
         <polygon points="72,39 85,45 72,51 75,45" fill="#7CE6FF" stroke="${INK}" stroke-width="1.8"/>`
      : `<path d="M26,56 C44,72 64,66 72,48" fill="none" stroke="#8B542D" stroke-width="4.5" stroke-linecap="round"/>
         <line x1="26" y1="56" x2="72" y2="48" stroke="#D9F4FF" stroke-width="1.6"/>
         <polygon points="48,66 60,78 44,76" fill="#7CE6FF" stroke="${INK}" stroke-width="1.8"/>`;

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_SIZE}" height="${CELL_SIZE}" viewBox="0 0 88 88">${bow}</svg>`;
  }

  if (role === 'criminal') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_SIZE}" height="${CELL_SIZE}" viewBox="0 0 88 88">
      <path d="${isSide ? 'M46,24 L80,52' : 'M20,38 L68,68'}" stroke="#8EE8FF" stroke-width="4.5" stroke-linecap="round"/>
      <path d="${isSide ? 'M46,58 L80,30' : 'M68,38 L20,68'}" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round"/>
      <polygon points="${isSide ? '68,26 83,22 76,36' : '58,60 72,72 54,68'}" fill="#C8D4E3" stroke="${INK}" stroke-width="2"/>
    </svg>`;
  }

  if (role === 'ram') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_SIZE}" height="${CELL_SIZE}" viewBox="0 0 88 88">
      <g transform="translate(${isSide ? '42, 42' : '24, 50'}) rotate(${isSide ? '0' : '12'})">
        <rect x="0" y="0" width="38" height="14" rx="4" fill="#8B542D" stroke="${INK}" stroke-width="2.2"/>
        <rect x="28" y="-1" width="12" height="16" rx="3" fill="#7E8796" stroke="${INK}" stroke-width="2.2"/>
      </g>
      <path d="${isSide ? 'M76,30 C84,42 84,56 76,66' : 'M22,70 C38,78 54,78 68,70'}" fill="none" stroke="#FFE066" stroke-width="3.2" stroke-linecap="round"/>
    </svg>`;
  }

  if (role === 'priest') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_SIZE}" height="${CELL_SIZE}" viewBox="0 0 88 88">
      <line x1="${isSide ? 64 : 66}" y1="22" x2="${isSide ? 60 : 64}" y2="70" stroke="#6E4427" stroke-width="4" stroke-linecap="round"/>
      <circle cx="${isSide ? 64 : 66}" cy="20" r="9" fill="#5CE1FF" stroke="${INK}" stroke-width="2"/>
      <circle cx="${isSide ? 64 : 66}" cy="20" r="4" fill="#FFFFFF"/>
      <path d="M50,14 L53,20 L59,22 L53,24 L50,30 L47,24 L41,22 L47,20 Z" fill="#FFE875"/>
    </svg>`;
  }

  if (role === 'apothecary' || role === 'doctor') {
    const color = role === 'apothecary' ? '#52E897' : '#78F0B4';

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_SIZE}" height="${CELL_SIZE}" viewBox="0 0 88 88">
      <circle cx="${isSide ? 68 : 64}" cy="34" r="10" fill="${color}" stroke="${INK}" stroke-width="2.2"/>
      <rect x="${isSide ? 65 : 61}" y="20" width="6" height="6" fill="#B87B49" stroke="${INK}" stroke-width="1.6"/>
      <path d="M52,32 L54,37 L59,39 L54,41 L52,46 L50,41 L45,39 L50,37 Z" fill="#FFE875"/>
      <path d="M36,44 Q52,26 68,34" fill="none" stroke="${color}" stroke-width="2.8" stroke-dasharray="4 4"/>
    </svg>`;
  }

  if (role === 'police') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_SIZE}" height="${CELL_SIZE}" viewBox="0 0 88 88">
      <path d="${isSide ? 'M46,16 C74,24 80,50 64,68 C70,48 64,28 46,16 Z' : 'M16,52 C32,76 62,76 74,50 C58,68 30,68 16,52 Z'}"
        fill="#FFD44D" stroke="${INK}" stroke-width="2"/>
      <line x1="${isSide ? 56 : 58}" y1="22" x2="${isSide ? 76 : 70}" y2="56" stroke="#5A351C" stroke-width="4" stroke-linecap="round"/>
    </svg>`;
  }

  if (role === 'builder' || role === 'blacksmith' || role === 'miner') {
    const headColor = role === 'blacksmith' ? '#FF9A36' : '#C4CDD9';

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_SIZE}" height="${CELL_SIZE}" viewBox="0 0 88 88">
      <path d="${isSide ? 'M44,18 C72,22 80,48 64,68 C70,48 64,28 44,18 Z' : 'M16,52 C30,76 62,76 74,50 C58,68 30,68 16,52 Z'}"
        fill="#FFE066" stroke="${INK}" stroke-width="2"/>
      <g transform="translate(${isSide ? 56 : 52}, 22) rotate(36)">
        <rect x="0" y="0" width="5" height="26" rx="2" fill="#8B542D" stroke="${INK}" stroke-width="1.8"/>
        <rect x="-6" y="-5" width="18" height="10" rx="2" fill="${headColor}" stroke="${INK}" stroke-width="2"/>
      </g>
    </svg>`;
  }

  // Default cozy frost-crescent lunge for hero, mayor, and utility roles
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_SIZE}" height="${CELL_SIZE}" viewBox="0 0 88 88">
    <path d="${isSide ? 'M46,18 C74,24 82,50 64,68 C70,48 62,28 46,18 Z' : 'M16,52 C32,76 62,76 74,50 C58,68 30,68 16,52 Z'}"
      fill="#7EE7FF" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="${isSide ? 'M52,24 C70,32 74,50 64,62' : 'M24,56 C38,70 56,70 68,54'}"
      fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`;
}

function buildStaggerStarsSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_SIZE}" height="${CELL_SIZE}" viewBox="0 0 88 88">
    <path d="M26,12 L28,17 L33,19 L28,21 L26,26 L24,21 L19,19 L24,17 Z" fill="#FFE066" stroke="${INK}" stroke-width="1.4"/>
    <path d="M58,10 L60,15 L65,17 L60,19 L58,24 L56,19 L51,17 L56,15 Z" fill="#88E8FF" stroke="${INK}" stroke-width="1.4"/>
    <ellipse cx="44" cy="18" rx="18" ry="6" fill="none" stroke="#BDEFFF" stroke-width="1.8" stroke-dasharray="4 4"/>
  </svg>`;
}

function buildCollapseSnowCushionSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_SIZE}" height="${CELL_SIZE}" viewBox="0 0 88 88">
    <ellipse cx="44" cy="77" rx="34" ry="8" fill="#D5EAFC" stroke="#7AAAD6" stroke-width="1.8" opacity="0.85"/>
    <circle cx="24" cy="73" r="4" fill="#FFFFFF" opacity="0.9"/>
    <circle cx="64" cy="74" r="5" fill="#FFFFFF" opacity="0.9"/>
    <path d="M36,42 C42,36 50,38 50,44 C50,49 44,50 40,47" fill="none" stroke="#9EEBFF" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

function buildSpecialAuraSvg(role: string): string {
  const isHealer = role === 'apothecary' || role === 'doctor';
  const isArcane = role === 'priest' || role === 'archer' || role === 'hero' || role === 'mayor';
  const ringColor = isHealer ? '#49E691' : isArcane ? '#5ED9FF' : '#FFBF3F';
  const starColor = isHealer ? '#FFF5A8' : isArcane ? '#E6FBFF' : '#FFF2A6';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL_SIZE}" height="${CELL_SIZE}" viewBox="0 0 88 88">
    <ellipse cx="44" cy="77" rx="35" ry="9" fill="${ringColor}" opacity="0.36" stroke="${ringColor}" stroke-width="2.2"/>
    <circle cx="44" cy="46" r="31" fill="none" stroke="${ringColor}" stroke-width="2" stroke-dasharray="6 5" opacity="0.72"/>
    <path d="M44,2 L46.5,8 L53,10.5 L46.5,13 L44,19 L41.5,13 L35,10.5 L41.5,8 Z" fill="${starColor}" stroke="${INK}" stroke-width="1.4"/>
    <path d="M13,22 L15,27 L20,29 L15,31 L13,36 L11,31 L6,29 L11,27 Z" fill="${ringColor}" stroke="${INK}" stroke-width="1.2"/>
    <path d="M75,22 L77,27 L82,29 L77,31 L75,36 L73,31 L68,29 L73,27 Z" fill="${ringColor}" stroke="${INK}" stroke-width="1.2"/>
  </svg>`;
}

async function renderAttackCell(
  baseCellBuffer: Buffer,
  role: string,
  dir: 0 | 1 | 2
): Promise<Buffer> {
  const shiftX = dir === 1 ? 5 : 0;
  const shiftY = dir === 0 ? 3 : dir === 2 ? -2 : 1;
  const tilt = dir === 1 ? 7 : dir === 0 ? -4 : 4;

  const tilted = await sharp(baseCellBuffer)
    .rotate(tilt, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .resize({
      width: Math.min(CELL_SIZE, DRAW_INNER_MAX_W),
      height: Math.min(CELL_SIZE, DRAW_INNER_MAX_H),
      fit: 'inside',
      kernel: sharp.kernel.lanczos3,
    })
    .png()
    .toBuffer({ resolveWithObject: true });

  const left = Math.max(
    0,
    Math.min(CELL_SIZE - tilted.info.width, Math.round((CELL_SIZE - tilted.info.width) * 0.5) + shiftX)
  );
  const top = Math.max(
    1,
    Math.min(CELL_SIZE - tilted.info.height, FEET_BASELINE_Y - tilted.info.height + shiftY)
  );

  const overlaySvg = Buffer.from(buildAttackOverlaySvg(role, dir));

  return sharp({
    create: {
      width: CELL_SIZE,
      height: CELL_SIZE,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: tilted.data, left, top },
      { input: overlaySvg, left: 0, top: 0 },
    ])
    .png()
    .toBuffer();
}

async function renderDeathStaggerCell(baseCellBuffer: Buffer): Promise<Buffer> {
  const rotated = await sharp(baseCellBuffer)
    .rotate(-24, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .modulate({ saturation: 0.85, brightness: 0.96 })
    .resize({
      width: Math.min(CELL_SIZE, Math.round(CELL_SIZE * 0.94)),
      height: Math.min(CELL_SIZE, Math.round(CELL_SIZE * 0.92)),
      fit: 'inside',
      kernel: sharp.kernel.lanczos3,
    })
    .png()
    .toBuffer({ resolveWithObject: true });

  const left = Math.max(0, Math.round((CELL_SIZE - rotated.info.width) * 0.5) - 1);
  const top = Math.max(4, FEET_BASELINE_Y - rotated.info.height + 2);

  return sharp({
    create: {
      width: CELL_SIZE,
      height: CELL_SIZE,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: rotated.data, left, top },
      { input: Buffer.from(buildStaggerStarsSvg()), left: 0, top: 0 },
    ])
    .png()
    .toBuffer();
}

async function renderDeathCollapseCell(baseCellBuffer: Buffer): Promise<Buffer> {
  const collapsed = await sharp(baseCellBuffer)
    .rotate(-84, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .modulate({ saturation: 0.72, brightness: 0.92 })
    .resize({
      width: Math.min(CELL_SIZE, Math.round(CELL_SIZE * 0.92)),
      height: Math.min(CELL_SIZE, Math.round(CELL_SIZE * 0.74)),
      fit: 'inside',
      kernel: sharp.kernel.lanczos3,
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Subtle fade so fallen units blend softly as KO'd snow mounds
  const faded = Buffer.from(collapsed.data);

  for (let i = 3; i < faded.length; i += 4) {
    faded[i] = Math.round(faded[i] * 0.86);
  }

  const collapsedPng = await sharp(faded, {
    raw: {
      width: collapsed.info.width,
      height: collapsed.info.height,
      channels: 4,
    },
  })
    .png()
    .toBuffer();

  const left = Math.max(0, Math.round((CELL_SIZE - collapsed.info.width) * 0.5));
  const top = Math.max(12, FEET_BASELINE_Y - collapsed.info.height - 2);

  return sharp({
    create: {
      width: CELL_SIZE,
      height: CELL_SIZE,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: Buffer.from(buildCollapseSnowCushionSvg()), left: 0, top: 0 },
      { input: collapsedPng, left, top },
    ])
    .png()
    .toBuffer();
}

async function renderSpecialCell(
  baseCellBuffer: Buffer,
  role: string
): Promise<Buffer> {
  const lifted = await sharp(baseCellBuffer)
    .modulate({ brightness: 1.06, saturation: 1.08 })
    .resize({
      width: Math.min(CELL_SIZE, Math.round(CELL_SIZE * 0.92)),
      height: Math.min(CELL_SIZE, Math.round(CELL_SIZE * 0.92)),
      fit: 'inside',
      kernel: sharp.kernel.lanczos3,
    })
    .png()
    .toBuffer({ resolveWithObject: true });

  const left = Math.max(0, Math.round((CELL_SIZE - lifted.info.width) * 0.5));
  const top = Math.max(2, FEET_BASELINE_Y - lifted.info.height - 4);

  return sharp({
    create: {
      width: CELL_SIZE,
      height: CELL_SIZE,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: Buffer.from(buildSpecialAuraSvg(role)), left: 0, top: 0 },
      { input: lifted.data, left, top },
    ])
    .png()
    .toBuffer();
}

async function normalizeCellToSprite(
  cellRgba: Buffer,
  cellW: number,
  cellH: number,
  flipHorizontal: boolean
): Promise<Buffer> {
  const bounds = findAlphaBounds(cellRgba, cellW, cellH);

  let pipeline = sharp(cellRgba, {
    raw: { width: cellW, height: cellH, channels: 4 },
  }).extract({
    left: bounds.left,
    top: bounds.top,
    width: bounds.cropWidth,
    height: bounds.cropHeight,
  });

  if (flipHorizontal) {
    pipeline = pipeline.flop();
  }

  const resized = await pipeline
    .resize({
      width: DRAW_INNER_MAX_W,
      height: DRAW_INNER_MAX_H,
      fit: 'inside',
      kernel: sharp.kernel.lanczos3,
    })
    .png()
    .toBuffer({ resolveWithObject: true });

  const destLeft = Math.round((CELL_SIZE - resized.info.width) * 0.5);
  const destTop = Math.max(2, FEET_BASELINE_Y - resized.info.height);

  return sharp({
    create: {
      width: CELL_SIZE,
      height: CELL_SIZE,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: resized.data, left: destLeft, top: destTop }])
    .png()
    .toBuffer();
}

async function processVillagerSheet(
  spec: VillagerSheetSpec,
  rowIndex: number
): Promise<CompositeCell[]> {
  const inputPath = path.join(VILLAGER_ASSET_DIR, spec.filename);

  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const cellW = Math.floor(info.width / 4);
  const cellH = Math.floor(info.height / 3);
  const composites: CompositeCell[] = [];
  const dirSampleFrames: Buffer[] = [];

  for (let srcRow = 0; srcRow < 3; srcRow += 1) {
    for (let col = 0; col < 4; col += 1) {
      const startX = col * cellW;
      const startY = srcRow * cellH;
      const cellBuf = Buffer.alloc(cellW * cellH * 4);

      for (let y = 0; y < cellH; y += 1) {
        const srcOff = ((startY + y) * info.width + startX) * 4;
        const dstOff = y * cellW * 4;

        data.copy(cellBuf, dstOff, srcOff, srcOff + cellW * 4);
      }

      stripCellWhiteBackground(cellBuf, cellW, cellH);

      const frameBuffer = await normalizeCellToSprite(
        cellBuf,
        cellW,
        cellH,
        false
      );

      if (col === 1) {
        dirSampleFrames[srcRow] = frameBuffer;
      }

      composites.push({
        input: frameBuffer,
        left: (srcRow * FRAMES_PER_DIR + col) * CELL_SIZE,
        top: rowIndex * CELL_SIZE,
      });

      // Row 1 is Right-facing; mirror horizontally into Direction 3 (Left-facing) for 1-draw-call <Atlas>
      if (srcRow === 1) {
        const mirroredBuffer = await normalizeCellToSprite(
          cellBuf,
          cellW,
          cellH,
          true
        );

        composites.push({
          input: mirroredBuffer,
          left: (3 * FRAMES_PER_DIR + col) * CELL_SIZE,
          top: rowIndex * CELL_SIZE,
        });
      }
    }
  }

  // Cols 16..19: Attack animation frames (0: Front, 1: Right, 2: Back, 3: Left mirrored from Right)
  const frontAttack = await renderAttackCell(dirSampleFrames[0], spec.role, 0);
  const rightAttack = await renderAttackCell(dirSampleFrames[1], spec.role, 1);
  const backAttack = await renderAttackCell(dirSampleFrames[2], spec.role, 2);
  const leftAttack = await sharp(rightAttack).flop().png().toBuffer();

  composites.push(
    {
      input: frontAttack,
      left: (ATTACK_COL_START + 0) * CELL_SIZE,
      top: rowIndex * CELL_SIZE,
    },
    {
      input: rightAttack,
      left: (ATTACK_COL_START + 1) * CELL_SIZE,
      top: rowIndex * CELL_SIZE,
    },
    {
      input: backAttack,
      left: (ATTACK_COL_START + 2) * CELL_SIZE,
      top: rowIndex * CELL_SIZE,
    },
    {
      input: leftAttack,
      left: (ATTACK_COL_START + 3) * CELL_SIZE,
      top: rowIndex * CELL_SIZE,
    }
  );

  // Cols 20..21: Death / collapse frames (20: stagger kneel/tilt, 21: fallen snow-dusted collapse)
  const staggerFrame = await renderDeathStaggerCell(dirSampleFrames[0]);
  const collapseFrame = await renderDeathCollapseCell(dirSampleFrames[1]);

  composites.push(
    {
      input: staggerFrame,
      left: DEATH_COL_START * CELL_SIZE,
      top: rowIndex * CELL_SIZE,
    },
    {
      input: collapseFrame,
      left: (DEATH_COL_START + 1) * CELL_SIZE,
      top: rowIndex * CELL_SIZE,
    }
  );

  // Col 22: Special / Heal / Cast pulse frame
  const specialFrame = await renderSpecialCell(dirSampleFrames[0], spec.role);

  composites.push({
    input: specialFrame,
    left: SPECIAL_COL * CELL_SIZE,
    top: rowIndex * CELL_SIZE,
  });

  return composites;
}

async function main(): Promise<void> {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  console.log(
    `1/3 Slicing & building combat/death/special frames for ${VILLAGER_SPECS.length} villager sheets (${VILLAGER_SPECS.length * TOTAL_COLS} cells)...`
  );

  const allCellGroups = await Promise.all(
    VILLAGER_SPECS.map((spec, idx) => processVillagerSheet(spec, idx))
  );

  const composites: CompositeCell[] = [];

  for (let i = 0; i < allCellGroups.length; i += 1) {
    const group = allCellGroups[i];

    for (let j = 0; j < group.length; j += 1) {
      composites.push(group[j]);
    }
  }

  const atlasWidth = TOTAL_COLS * CELL_SIZE;
  const atlasHeight = VILLAGER_SPECS.length * CELL_SIZE;
  const atlasPath = path.join(OUTPUT_DIR, 'villagers-atlas.webp');

  if (atlasWidth > 2048 || atlasHeight > 2048) {
    throw new Error(
      `villagers-atlas.webp exceeds 2048px GPU limit: ${atlasWidth}x${atlasHeight}`
    );
  }

  console.log(
    `2/3 Packing villagers-atlas.webp (${atlasWidth}x${atlasHeight})...`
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
    .webp({ quality: 74, alphaQuality: 92, effort: 6 })
    .toFile(atlasPath);

  console.log(
    `    villagers-atlas.webp: ${atlasWidth}x${atlasHeight} (${(result.size / 1024).toFixed(1)} KB)`
  );

  console.log('3/3 Writing typed manifest src/game/villager-atlas.ts...');

  const roleUnion = VILLAGER_SPECS.map((s) => `  | '${s.role}'`).join('\n');

  const roleIndexEntries = VILLAGER_SPECS.map(
    (s, idx) => `  ${s.role}: ${idx},`
  ).join('\n');

  const roleLabelEntries = VILLAGER_SPECS.map(
    (s) => `  ${s.role}: '${s.label}',`
  ).join('\n');

  const tsContent = `// Auto-generated by scripts/process-villagers.ts — do not edit manually.

export const VILLAGER_ATLAS_WIDTH = ${atlasWidth};
export const VILLAGER_ATLAS_HEIGHT = ${atlasHeight};
export const VILLAGER_CELL_SIZE = ${CELL_SIZE};
export const VILLAGER_FRAMES_PER_DIR = ${FRAMES_PER_DIR};
export const VILLAGER_DIRECTIONS_COUNT = ${DIRECTIONS_COUNT};
export const VILLAGER_ATTACK_COL_START = ${ATTACK_COL_START};
export const VILLAGER_DEATH_COL_START = ${DEATH_COL_START};
export const VILLAGER_DEATH_FRAMES_COUNT = ${DEATH_FRAMES_COUNT};
export const VILLAGER_SPECIAL_COL = ${SPECIAL_COL};
export const VILLAGER_TOTAL_COLS = ${TOTAL_COLS};
export const VILLAGER_FEET_ANCHOR_X = 0.5;
export const VILLAGER_FEET_ANCHOR_Y = ${(FEET_BASELINE_Y / CELL_SIZE).toFixed(4)};

/**
 * Direction row offsets inside each role's 16-frame walk strip (cols 0..15)
 * and 4-direction attack strip (cols 16..19):
 * 0 = Front (South), 1 = Right (East), 2 = Back (North), 3 = Left (West, pre-mirrored)
 */
export const VILLAGER_DIR_FRONT = 0;
export const VILLAGER_DIR_RIGHT = 1;
export const VILLAGER_DIR_BACK = 2;
export const VILLAGER_DIR_LEFT = 3;

export type VillagerRoleKey =
${roleUnion};

export const VILLAGER_ROLE_ROW = {
${roleIndexEntries}
} as const satisfies Record<VillagerRoleKey, number>;

export const VILLAGER_ROLE_LABEL = {
${roleLabelEntries}
} as const satisfies Record<VillagerRoleKey, string>;
`;

  writeFileSync(GENERATED_TS_PATH, tsContent, 'utf8');
  console.log('Done!');
}

void main();
