import { describe, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ANVIL_ROOT = resolve(import.meta.dir, '..');
const ANVIL_BACKEND_ROOT = resolve(ANVIL_ROOT, '..', 'anvil-backend');
const ART_INBOX_DIR = join(ANVIL_ROOT, 'v3-art-inbox');
const ASSET_INDEX_PATH = join(ART_INBOX_DIR, 'ASSET_INDEX.csv');
const MANIFEST_PATH = join(ANVIL_ROOT, 'src', 'constants', 'v3-asset-manifest.ts');
const SELF_REL_PATH = 'scripts/verify-v3-secrets-and-assets.test.ts';

interface SensitivePattern {
  readonly label: string;
  readonly matcher: RegExp;
}

const SENSITIVE_PATTERNS: readonly SensitivePattern[] = [
  {
    label: 'Cloudflare API token prefix',
    matcher: new RegExp(['cf', 'ut_'].join('')),
  },
  {
    label: 'R2 S3 Access Key ID',
    matcher: new RegExp(['5aec7d1fc402', 'adabe1f9d2f3', '8494f685'].join('')),
  },
  {
    label: 'R2 S3 Secret Access Key',
    matcher: new RegExp(['9a1ed606cf3f0861', '50430b9cd8ca95a7', '3918c9d5d14b8893', '16ee8703b3d41a03'].join('')),
  },
  {
    label: 'Sui private key (Bech32)',
    matcher: new RegExp(['suipriv', 'key1', '[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{20,}'].join(''), 'i'),
  },
];

const BINARY_EXTENSIONS = new Set<string>([
  '.png',
  '.webp',
  '.jpg',
  '.jpeg',
  '.gif',
  '.ico',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.mp3',
  '.wav',
  '.ogg',
  '.zip',
  '.gz',
  '.tgz',
  '.db',
  '.sqlite',
  '.pdf',
]);

function normalizeSlash(input: string): string {
  return input.replaceAll('\\', '/');
}

function runGitNullSeparated(repoRoot: string, args: readonly string[]): string[] {
  const outText = execFileSync('git', [...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });

  const items: string[] = [];

  for (const part of outText.split('\0')) {
    if (part.length > 0) {
      items.push(part);
    }
  }

  return items;
}

function listFilesRecursive(dirPath: string): string[] {
  if (!existsSync(dirPath)) {
    return [];
  }

  const results: string[] = [];
  const stack: string[] = [dirPath];

  while (stack.length > 0) {
    const current = stack.pop();

    if (current === undefined) {
      continue;
    }

    const entries = readdirSync(current, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = join(current, entry.name);

      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile()) {
        results.push(fullPath);
      }
    }
  }

  results.sort();
  return results;
}

function findSensitiveMatches(content: string): string[] {
  const hits: string[] = [];

  for (const pattern of SENSITIVE_PATTERNS) {
    if (pattern.matcher.test(content)) {
      hits.push(pattern.label);
    }
  }

  return hits;
}

function scanTextFileForSecrets(
  absPath: string,
  displayPath: string,
  findings: string[],
): void {
  const ext = extname(absPath).toLowerCase();

  if (BINARY_EXTENSIONS.has(ext)) {
    return;
  }

  if (!existsSync(absPath)) {
    return;
  }

  const stats = statSync(absPath);

  if (!stats.isFile()) {
    return;
  }

  const text = readFileSync(absPath, 'utf8');
  const hits = findSensitiveMatches(text);

  for (const label of hits) {
    findings.push(`${displayPath}: leaked ${label}`);
  }
}

function collectGitRepoCandidateFiles(repoRoot: string): string[] {
  const tracked = runGitNullSeparated(repoRoot, ['ls-files', '-z']);
  const statusEntries = runGitNullSeparated(repoRoot, ['status', '--porcelain=v1', '-z', '--untracked-files=all']);
  const seen = new Set<string>();
  const relPaths: string[] = [];

  for (const file of tracked) {
    const normalized = normalizeSlash(file);

    if (normalized.length > 0 && !seen.has(normalized)) {
      seen.add(normalized);
      relPaths.push(normalized);
    }
  }

  for (let i = 0; i < statusEntries.length; i += 1) {
    const entry = statusEntries[i];

    if (entry.length < 4) {
      continue;
    }

    const statusCode = entry.slice(0, 2);
    const rawPath = entry.slice(3);
    const normalized = normalizeSlash(rawPath);

    if (normalized.length > 0 && !seen.has(normalized)) {
      seen.add(normalized);
      relPaths.push(normalized);
    }

    // Rename/copy entries in `-z` format emit an extra NUL-separated source path next.
    if (statusCode.includes('R') || statusCode.includes('C')) {
      i += 1;
    }
  }

  return relPaths;
}

function scanRepoForSecrets(repoRoot: string, repoLabel: string): string[] {
  const findings: string[] = [];
  const candidates = collectGitRepoCandidateFiles(repoRoot);

  for (const relPath of candidates) {
    if (repoLabel === 'anvil' && relPath === SELF_REL_PATH) {
      continue;
    }

    const ext = extname(relPath).toLowerCase();

    if (BINARY_EXTENSIONS.has(ext)) {
      continue;
    }

    const absPath = join(repoRoot, relPath);

    if (existsSync(absPath) && statSync(absPath).isDirectory()) {
      const nested = listFilesRecursive(absPath);

      for (const nestedAbs of nested) {
        const nestedRel = normalizeSlash(relative(repoRoot, nestedAbs));
        scanTextFileForSecrets(nestedAbs, `${repoLabel}/${nestedRel}`, findings);
      }

      continue;
    }

    scanTextFileForSecrets(absPath, `${repoLabel}/${relPath}`, findings);
  }

  return findings;
}

function scanExpoPublicConfig(repoRoot: string, repoLabel: string): string[] {
  const findings: string[] = [];
  const entries = readdirSync(repoRoot, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isFile()) {
      continue;
    }

    if (entry.name.startsWith('.env')) {
      const envPath = join(repoRoot, entry.name);
      const lines = readFileSync(envPath, 'utf8').split(/\r?\n/);

      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];

        if (!line.trimStart().startsWith('EXPO_PUBLIC_')) {
          continue;
        }

        const hits = findSensitiveMatches(line);

        for (const label of hits) {
          findings.push(`${repoLabel}/${entry.name}:${i + 1}: EXPO_PUBLIC_* leaked ${label}`);
        }
      }
    }
  }

  const staticConfigs = ['app.json', 'app.config.ts', 'app.config.js', 'eas.json'];

  for (const configFile of staticConfigs) {
    const absPath = join(repoRoot, configFile);

    if (existsSync(absPath)) {
      scanTextFileForSecrets(absPath, `${repoLabel}/${configFile}`, findings);
    }
  }

  return findings;
}

interface CsvAssetRow {
  readonly batch: string;
  readonly assetId: string;
  readonly category: string;
  readonly status: string;
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }

  fields.push(current);
  return fields;
}

function readAssetIndexRows(): CsvAssetRow[] {
  const raw = readFileSync(ASSET_INDEX_PATH, 'utf8');
  const lines = raw.split(/\r?\n/);
  const rows: CsvAssetRow[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i].trim();

    if (line.length === 0) {
      continue;
    }

    const cols = parseCsvLine(line);

    if (cols.length >= 4) {
      rows.push({
        batch: cols[0].trim(),
        assetId: cols[1].trim(),
        category: cols[2].trim(),
        status: cols[3].trim(),
      });
    }
  }

  return rows;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

interface ExtractedManifest {
  readonly baseUrl: string;
  readonly groupKeys: Set<string>;
  readonly groupPrimaryUrls: Map<string, string>;
  readonly fileUrlByKey: Map<string, string>;
  readonly allUrls: string[];
}

function collectManifestUrls(
  value: unknown,
  baseUrl: string,
  fileUrlByKey: Map<string, string>,
  allUrls: Set<string>,
): void {
  if (typeof value === 'string') {
    if (value.startsWith('https://')) {
      allUrls.add(value);

      if (value.startsWith(`${baseUrl}/`)) {
        const key = value.slice(baseUrl.length + 1);
        fileUrlByKey.set(key, value);
      }
    }

    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectManifestUrls(item, baseUrl, fileUrlByKey, allUrls);
    }

    return;
  }

  if (isPlainRecord(value)) {
    const maybeKey = value.key;
    const maybeUrl = value.url;

    if (typeof maybeKey === 'string' && typeof maybeUrl === 'string' && maybeUrl.startsWith('https://')) {
      fileUrlByKey.set(maybeKey, maybeUrl);
      allUrls.add(maybeUrl);
    }

    for (const entryValue of Object.values(value)) {
      collectManifestUrls(entryValue, baseUrl, fileUrlByKey, allUrls);
    }
  }
}

async function loadV3Manifest(): Promise<ExtractedManifest> {
  const modValue: unknown = await import(pathToFileURL(MANIFEST_PATH).href);

  if (!isPlainRecord(modValue)) {
    throw new Error('v3-asset-manifest module did not export an object');
  }

  const baseUrlRaw = modValue.V3_ASSET_BASE_URL;

  if (typeof baseUrlRaw !== 'string' || !baseUrlRaw.startsWith('https://')) {
    throw new Error('V3_ASSET_BASE_URL must be an https:// string');
  }

  const baseUrl = baseUrlRaw.endsWith('/') ? baseUrlRaw.slice(0, -1) : baseUrlRaw;
  const groupsRaw = modValue.V3_ASSET_GROUPS;

  if (!isPlainRecord(groupsRaw)) {
    throw new Error('V3_ASSET_GROUPS must be an object record');
  }

  const groupKeys = new Set<string>();
  const groupPrimaryUrls = new Map<string, string>();
  const fileUrlByKey = new Map<string, string>();
  const allUrls = new Set<string>();

  for (const [groupKey, groupEntry] of Object.entries(groupsRaw)) {
    groupKeys.add(groupKey);

    if (isPlainRecord(groupEntry)) {
      let candidate =
        typeof groupEntry.primaryUrl === 'string'
          ? groupEntry.primaryUrl
          : typeof groupEntry.cardUrl === 'string'
            ? groupEntry.cardUrl
            : typeof groupEntry.thumbnailUrl === 'string'
              ? groupEntry.thumbnailUrl
              : typeof groupEntry.iconUrl === 'string'
                ? groupEntry.iconUrl
                : null;

      if (candidate === null && Array.isArray(groupEntry.files) && groupEntry.files.length > 0) {
        const firstFile = groupEntry.files[0];

        if (isPlainRecord(firstFile) && typeof firstFile.url === 'string') {
          candidate = firstFile.url;
        }
      }

      if (candidate !== null && candidate.startsWith('https://')) {
        groupPrimaryUrls.set(groupKey, candidate);
      }
    }
  }

  for (const exportedValue of Object.values(modValue)) {
    collectManifestUrls(exportedValue, baseUrl, fileUrlByKey, allUrls);
  }

  return {
    baseUrl,
    groupKeys,
    groupPrimaryUrls,
    fileUrlByKey,
    allUrls: Array.from(allUrls),
  };
}

function expectedContentTypeForKey(key: string): string | null {
  const ext = extname(key).toLowerCase();

  if (ext === '.png') {
    return 'image/png';
  }

  if (ext === '.webp') {
    return 'image/webp';
  }

  if (ext === '.svg') {
    return 'image/svg+xml';
  }

  if (ext === '.csv') {
    return 'text/csv';
  }

  if (ext === '.md') {
    return 'text/markdown';
  }

  return null;
}

async function runWithConcurrency<T>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let cursor = 0;

  async function next(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      await worker(items[index]);
    }
  }

  const runners: Promise<void>[] = [];
  const workerCount = Math.min(limit, items.length);

  for (let i = 0; i < workerCount; i += 1) {
    runners.push(next());
  }

  await Promise.all(runners);
}

describe('V3 Secret Hygiene & R2 Asset Verification', () => {
  test('1. Zero sensitive tokens or private keys in tracked or untracked git files (anvil & anvil-backend)', () => {
    const findings = scanRepoForSecrets(ANVIL_ROOT, 'anvil');

    if (existsSync(ANVIL_BACKEND_ROOT) && existsSync(join(ANVIL_BACKEND_ROOT, '.git'))) {
      const backendFindings = scanRepoForSecrets(ANVIL_BACKEND_ROOT, 'anvil-backend');

      for (const item of backendFindings) {
        findings.push(item);
      }
    }

    expect(findings).toEqual([]);
  }, 30_000);

  test('2. Zero sensitive tokens or private keys in contracts/deployments/', () => {
    const deploymentsDir = join(ANVIL_ROOT, 'contracts', 'deployments');
    const files = listFilesRecursive(deploymentsDir);
    const findings: string[] = [];

    for (const filePath of files) {
      const rel = normalizeSlash(relative(ANVIL_ROOT, filePath));
      scanTextFileForSecrets(filePath, `anvil/${rel}`, findings);
    }

    expect(findings).toEqual([]);
  });

  test('3. Zero sensitive tokens or private keys in EXPO_PUBLIC_* env vars or Expo config', () => {
    const findings: string[] = [];

    for (const [key, value] of Object.entries(process.env)) {
      if (!key.startsWith('EXPO_PUBLIC_') || typeof value !== 'string') {
        continue;
      }

      const hits = findSensitiveMatches(value);

      for (const label of hits) {
        findings.push(`process.env.${key}: leaked ${label}`);
      }
    }

    for (const item of scanExpoPublicConfig(ANVIL_ROOT, 'anvil')) {
      findings.push(item);
    }

    if (existsSync(ANVIL_BACKEND_ROOT)) {
      for (const item of scanExpoPublicConfig(ANVIL_BACKEND_ROOT, 'anvil-backend')) {
        findings.push(item);
      }
    }

    expect(findings).toEqual([]);
  });

  test('4. Local v3-art-inbox inventory matches 79 asset groups and 357 files', () => {
    const rows = readAssetIndexRows();
    const diskFiles = listFilesRecursive(ART_INBOX_DIR);

    expect(rows.length).toBe(79);
    expect(diskFiles.length).toBe(357);
  });

  const hasManifest = existsSync(MANIFEST_PATH);

  test.skipIf(!hasManifest)(
    '5. Generated v3-asset-manifest covers all 79 asset groups and 357 files with public r2.dev URLs',
    async () => {
      const manifest = await loadV3Manifest();
      const rows = readAssetIndexRows();
      const diskFiles = listFilesRecursive(ART_INBOX_DIR);

      expect(manifest.baseUrl.startsWith('https://')).toBe(true);
      expect(manifest.baseUrl.includes('r2.cloudflarestorage.com')).toBe(false);
      expect(findSensitiveMatches(manifest.baseUrl)).toEqual([]);

      const missingGroups: string[] = [];

      for (const row of rows) {
        const hasAssetKey = manifest.groupKeys.has(row.assetId);
        const hasCompositeKey = manifest.groupKeys.has(`${row.batch}/${row.assetId}`);

        if (!hasAssetKey && !hasCompositeKey) {
          missingGroups.push(`${row.batch}/${row.assetId}`);
        }
      }

      expect(missingGroups).toEqual([]);

      const missingFiles: string[] = [];

      for (const absFile of diskFiles) {
        const relKey = normalizeSlash(relative(ART_INBOX_DIR, absFile));

        if (!manifest.fileUrlByKey.has(relKey)) {
          missingFiles.push(relKey);
        }
      }

      expect(missingFiles).toEqual([]);
    },
  );

  test.skipIf(!hasManifest)(
    '6. Live HTTP GET checks return 200 OK with expected Content-Type for R2 public URLs',
    async () => {
      const manifest = await loadV3Manifest();
      const rows = readAssetIndexRows();
      const diskFiles = listFilesRecursive(ART_INBOX_DIR);

      // Live HTTP GET across every asset group's primary URL (79 groups).
      const groupEntries = rows.map((row) => {
        const url =
          manifest.groupPrimaryUrls.get(row.assetId)
          ?? manifest.groupPrimaryUrls.get(`${row.batch}/${row.assetId}`);

        return { row, url };
      });

      const missingPrimaryUrls: string[] = [];

      for (const entry of groupEntries) {
        if (entry.url === undefined) {
          missingPrimaryUrls.push(`${entry.row.batch}/${entry.row.assetId}`);
        }
      }

      expect(missingPrimaryUrls).toEqual([]);

      const getFailures: string[] = [];

      await runWithConcurrency(groupEntries, 16, async (entry) => {
        if (entry.url === undefined) {
          return;
        }

        const res = await fetch(entry.url, {
          method: 'GET',
          signal: AbortSignal.timeout(15_000),
        });

        try {
          if (res.status !== 200) {
            getFailures.push(`${entry.url}: status ${res.status}`);
            return;
          }

          const contentType = res.headers.get('content-type') ?? '';
          const expectedPrefix = expectedContentTypeForKey(entry.url);

          if (expectedPrefix !== null && !contentType.toLowerCase().includes(expectedPrefix)) {
            getFailures.push(`${entry.url}: unexpected content-type ${contentType}`);
          }
        } finally {
          await res.body?.cancel();
        }
      });

      expect(getFailures).toEqual([]);

      // Live HTTP HEAD across all 357 manifest file URLs to verify every uploaded object is publicly reachable.
      const headTargets: { readonly key: string; readonly url: string }[] = [];

      for (const absFile of diskFiles) {
        const relKey = normalizeSlash(relative(ART_INBOX_DIR, absFile));
        const url = manifest.fileUrlByKey.get(relKey);

        if (url !== undefined) {
          headTargets.push({ key: relKey, url });
        }
      }

      expect(headTargets.length).toBe(357);

      const headFailures: string[] = [];

      await runWithConcurrency(headTargets, 24, async (target) => {
        const res = await fetch(target.url, {
          method: 'HEAD',
          signal: AbortSignal.timeout(15_000),
        });

        if (res.status !== 200) {
          headFailures.push(`${target.key} (${target.url}): HEAD status ${res.status}`);
          return;
        }

        const contentType = res.headers.get('content-type') ?? '';
        const expectedPrefix = expectedContentTypeForKey(target.key);

        if (expectedPrefix !== null && !contentType.toLowerCase().includes(expectedPrefix)) {
          headFailures.push(`${target.key}: unexpected content-type ${contentType}`);
        }
      });

      expect(headFailures).toEqual([]);
    },
    120_000,
  );
});
