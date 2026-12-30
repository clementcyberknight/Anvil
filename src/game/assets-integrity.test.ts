import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';

import {
  ICON_ATLAS_FRAMES,
  ICON_ATLAS_HEIGHT,
  ICON_ATLAS_WIDTH,
} from '@/game/icon-atlas';
import {
  TOWN_ATLAS_FRAMES,
  TOWN_ATLAS_HEIGHT,
  TOWN_ATLAS_WIDTH,
  TOWN_SUMMER_ATLAS_FRAMES,
  TOWN_SUMMER_ATLAS_HEIGHT,
  TOWN_SUMMER_ATLAS_WIDTH,
} from '@/game/town-atlas';

const REPO_ROOT = path.resolve(import.meta.dir, '../..');

function walkTsFiles(dir: string): string[] {
  const out: string[] = [];

  if (!fs.existsSync(dir)) {
    return out;
  }

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      out.push(...walkTsFiles(full));
    } else if (full.endsWith('.ts') || full.endsWith('.tsx')) {
      out.push(full);
    }
  }

  return out;
}

const OCCUPATION_MODALS: readonly string[] = [
  'timber-swing-modal.tsx',
  'craft-timing-modal.tsx',
  'builder-framing-modal.tsx',
  'doctor-triage-modal.tsx',
  'bank-underwriting-modal.tsx',
  'guard-patrol-modal.tsx',
  'fishing-minigame-modal.tsx',
  'windmill-grinder-modal.tsx',
  'greenhouse-farm-modal.tsx',
  'livestock-ranch-modal.tsx',
  'outlaw-heist-panel.tsx',
  'work-counter-modal.tsx',
];

const EMOJI_RE = /[\p{Extended_Pictographic}♥]/u;

describe('Compiled Asset Integrity & Station Artwork Coverage', () => {
  test('1. Every static require(@/assets/...) inside game code exists on disk and is non-empty', () => {
    const dirs = [
      path.join(REPO_ROOT, 'src/components/town'),
      path.join(REPO_ROOT, 'src/constants'),
      path.join(REPO_ROOT, 'src/game'),
      path.join(REPO_ROOT, 'src/lib'),
    ];

    const missing: string[] = [];
    let checked = 0;

    for (const dir of dirs) {
      for (const file of walkTsFiles(dir)) {
        const src = fs.readFileSync(file, 'utf8');

        for (const match of src.matchAll(
          /require\((['"])([^'"]*assets[^'"]*)\1\)/g
        )) {
          checked += 1;
          const raw = match[2];

          const resolved = raw.startsWith('@/')
            ? path.join(REPO_ROOT, raw.slice(2))
            : path.resolve(path.dirname(file), raw);

          if (!fs.existsSync(resolved) || fs.statSync(resolved).size === 0) {
            missing.push(`${path.relative(REPO_ROOT, file)} -> ${raw}`);
          }
        }
      }
    }

    expect(checked).toBeGreaterThan(50);
    expect(missing).toEqual([]);
  });

  test('2. Town Atlas has 100% Winter/Summer parity and all frames fit inside sheet bounds', () => {
    const winterEntries = Object.entries(TOWN_ATLAS_FRAMES);
    const summerEntries = Object.entries(TOWN_SUMMER_ATLAS_FRAMES);

    const winterKeys = winterEntries.map(([k]) => k).sort();
    const summerKeys = summerEntries.map(([k]) => k).sort();

    expect(winterKeys.length).toBeGreaterThanOrEqual(38);
    expect(summerKeys).toEqual(winterKeys);

    for (const [, f] of winterEntries) {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.x + f.width).toBeLessThanOrEqual(TOWN_ATLAS_WIDTH);
      expect(f.y + f.height).toBeLessThanOrEqual(TOWN_ATLAS_HEIGHT);
    }

    for (const [, f] of summerEntries) {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.x + f.width).toBeLessThanOrEqual(TOWN_SUMMER_ATLAS_WIDTH);
      expect(f.y + f.height).toBeLessThanOrEqual(TOWN_SUMMER_ATLAS_HEIGHT);
    }
  });

  test('3. Every Icon Atlas frame fits inside sheet bounds', () => {
    const entries = Object.entries(ICON_ATLAS_FRAMES);

    expect(entries.length).toBeGreaterThanOrEqual(100);

    for (const [, f] of entries) {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.x + f.width).toBeLessThanOrEqual(ICON_ATLAS_WIDTH);
      expect(f.y + f.height).toBeLessThanOrEqual(ICON_ATLAS_HEIGHT);
    }
  });

  test('4. All 12 occupation & homestead modals render real compiled .webp station artwork and zero UI emojis', () => {
    for (const modalName of OCCUPATION_MODALS) {
      const fullPath = path.join(REPO_ROOT, 'src/components/town', modalName);

      expect(fs.existsSync(fullPath)).toBe(true);

      const src = fs.readFileSync(fullPath, 'utf8');
      const webpRefs = [...src.matchAll(/@\/assets\/[^'"]+\.webp/g)];

      expect(webpRefs.length).toBeGreaterThanOrEqual(1);
      expect(EMOJI_RE.test(src)).toBe(false);
    }
  });

  test('5. All 6 altar sprites use compiled transparent WebP (no opaque .jpg backgrounds)', async () => {
    const sharpModule = await import('sharp');
    const sharpFn = sharpModule.default;

    const mapSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'src/components/town/town-map-canvas.tsx'),
      'utf8'
    );

    const modalSrc = fs.readFileSync(
      path.join(REPO_ROOT, 'src/components/town/altar-offering-modal.tsx'),
      'utf8'
    );

    expect(mapSrc).not.toMatch(/assets\/altars\/[^'"]+\.jpg/);
    expect(modalSrc).not.toMatch(/assets\/altars\/[^'"]+\.jpg/);

    const altarFiles = [
      'altar-frost.webp',
      'altar-frost-summer.webp',
      'altar-hearth.webp',
      'altar-hearth-summer.webp',
      'altar-pine.webp',
      'altar-pine-summer.webp',
    ];

    for (const file of altarFiles) {
      const fullPath = path.join(REPO_ROOT, 'assets/altars/compiled', file);

      expect(fs.existsSync(fullPath)).toBe(true);

      const meta = await sharpFn(fullPath).metadata();

      expect(meta.format).toBe('webp');
      expect(meta.hasAlpha).toBe(true);

      const raw = await sharpFn(fullPath)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      // Top-left corner pixel must be fully transparent (alpha === 0), never opaque white
      expect(raw.data[3]).toBe(0);
    }
  });
});
