import { createHash, createHmac } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { request as httpsRequest } from 'node:https';
import { join, relative } from 'node:path';

interface R2Config {
  readonly accountId: string;
  readonly bucket: string;
  readonly endpoint: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly cloudflareApiToken: string;
}

interface LocalAssetFile {
  readonly key: string;
  readonly fullPath: string;
  readonly bytes: number;
  readonly contentType: string;
  readonly cacheControl: string;
}

interface AssetIndexRow {
  readonly batch: string;
  readonly assetId: string;
  readonly category: string;
  readonly status: string;
  readonly listedFiles: string;
}

interface RemoteObjectEntry {
  readonly key: string;
  readonly size: number;
}

interface CloudflareManagedDomainResult {
  readonly bucketName?: string;
  readonly domain?: string;
  readonly enabled?: boolean;
}

interface CloudflareApiError {
  readonly code?: number;
  readonly message?: string;
}

interface CloudflareManagedDomainResponse {
  readonly success?: boolean;
  readonly result?: CloudflareManagedDomainResult;
  readonly errors?: readonly CloudflareApiError[];
}

interface ResolvedGroup {
  readonly batch: string;
  readonly assetId: string;
  readonly category: string;
  readonly status: string;
  readonly primaryKey: string;
  readonly cardKey: string;
  readonly thumbnailKey: string;
  readonly iconKey: string;
  readonly files: readonly LocalAssetFile[];
}

const DEFAULT_ACCOUNT_ID = 'c2e51b98e35e600720cb0d1088fa8bf9';
const DEFAULT_BUCKET = 'anvil-asset';
const DEFAULT_ENDPOINT = 'https://c2e51b98e35e600720cb0d1088fa8bf9.r2.cloudflarestorage.com';
const EXPECTED_FILE_COUNT = 357;
const EXPECTED_GROUP_COUNT = 79;
const UPLOAD_CONCURRENCY = 3;
const VERIFY_CONCURRENCY = 6;
const UPLOAD_TIMEOUT_MS = 240_000;
const MAX_RETRIES = 6;

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

function loadConfig(): R2Config {
  const accountId = process.env.CF_ACCOUNT_ID?.trim() || DEFAULT_ACCOUNT_ID;
  const bucket = process.env.R2_BUCKET?.trim() || DEFAULT_BUCKET;
  const endpoint = (process.env.R2_ENDPOINT?.trim() || DEFAULT_ENDPOINT).replace(/\/+$/, '');

  return {
    accountId,
    bucket,
    endpoint,
    accessKeyId: requireEnv('R2_ACCESS_KEY_ID'),
    secretAccessKey: requireEnv('R2_SECRET_ACCESS_KEY'),
    cloudflareApiToken: requireEnv('CLOUDFLARE_API_TOKEN'),
  };
}

function getContentType(key: string): string {
  const lower = key.toLowerCase();

  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.md')) return 'text/markdown; charset=utf-8';
  if (lower.endsWith('.csv')) return 'text/csv; charset=utf-8';

  return 'application/octet-stream';
}

function getCacheControl(key: string): string {
  const lower = key.toLowerCase();

  if (lower.endsWith('.png') || lower.endsWith('.webp') || lower.endsWith('.svg')) {
    return 'public, max-age=31536000, immutable';
  }

  return 'public, max-age=300';
}

function walkInboxFiles(inboxDir: string): readonly LocalAssetFile[] {
  const collected: LocalAssetFile[] = [];

  function visit(currentDir: string): void {
    const entries = readdirSync(currentDir, { withFileTypes: true });

    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];

      if (!entry) continue;

      const fullPath = join(currentDir, entry.name);

      if (entry.isDirectory()) {
        visit(fullPath);
        continue;
      }

      if (!entry.isFile()) continue;

      const key = relative(inboxDir, fullPath).replaceAll('\\', '/');
      const bytes = statSync(fullPath).size;

      collected.push({
        key,
        fullPath,
        bytes,
        contentType: getContentType(key),
        cacheControl: getCacheControl(key),
      });
    }
  }

  visit(inboxDir);
  collected.sort((a, b) => a.key.localeCompare(b.key));
  return collected;
}

function parseCsvLine(line: string): readonly string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line.charAt(i);

    if (ch === '"') {
      if (inQuotes && line.charAt(i + 1) === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (ch === ',' && !inQuotes) {
      fields.push(current);
      current = '';
      continue;
    }

    current += ch;
  }

  fields.push(current);
  return fields;
}

function parseAssetIndexCsv(csvPath: string): readonly AssetIndexRow[] {
  const raw = readFileSync(csvPath, 'utf-8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/);
  const rows: AssetIndexRow[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i]?.trim();

    if (!line) continue;

    const cols = parseCsvLine(line);
    const batch = cols[0]?.trim() ?? '';
    const assetId = cols[1]?.trim() ?? '';
    const category = cols[2]?.trim() ?? '';
    const status = cols[3]?.trim() ?? '';
    const listedFiles = cols[4]?.trim() ?? '';

    if (!batch || !assetId) {
      throw new Error(`Invalid ASSET_INDEX.csv row at line ${i + 1}: ${line}`);
    }

    rows.push({ batch, assetId, category, status, listedFiles });
  }

  return rows;
}

function matchesGroupFile(row: AssetIndexRow, key: string): boolean {
  const { batch, assetId } = row;

  if (batch === '01_founder') {
    if (assetId === 'collection_support') {
      return key.startsWith('01_founder/_collection/');
    }

    return key.startsWith(`01_founder/${assetId}/`);
  }

  if (batch === '02_heirlooms') {
    return key.startsWith(`02_heirlooms/${assetId}/`);
  }

  if (batch === '03_passes_badges') {
    if (
      assetId === 'royal_yeti_pass_30d' ||
      assetId === 'town_steward_7d' ||
      assetId === 'reward_voucher'
    ) {
      return key.startsWith(`03_passes_badges/passes/${assetId}/`);
    }

    return key.startsWith(`03_passes_badges/badges/${assetId}/`);
  }

  if (batch === '04_store') {
    return key.startsWith(`04_store/${assetId}/`);
  }

  if (batch === '05_website') {
    if (assetId === 'logo_suite') {
      return key.startsWith('05_website/logo/');
    }

    if (assetId === 'landing_hero') {
      return key.startsWith('05_website/hero/');
    }

    if (assetId.startsWith('banner_')) {
      const prefix = `05_website/banners/${assetId}`;
      return key.startsWith(`${prefix}_`) || key.startsWith(`${prefix}.`);
    }

    if (assetId.startsWith('og_')) {
      const prefix = `05_website/social/${assetId}`;
      return key.startsWith(`${prefix}_`) || key.startsWith(`${prefix}.`);
    }

    const prefix = `05_website/features/${assetId}`;
    return key.startsWith(`${prefix}_`) || key.startsWith(`${prefix}.`);
  }

  if (batch === '06_icons_tokens') {
    if (assetId.startsWith('token_')) {
      const prefix = `06_icons_tokens/tokens/${assetId}`;
      return key.startsWith(`${prefix}_`) || key.startsWith(`${prefix}.`);
    }

    if (assetId.startsWith('emblem_')) {
      const prefix = `06_icons_tokens/emblems/${assetId}`;
      return key.startsWith(`${prefix}_`) || key.startsWith(`${prefix}.`);
    }

    const prefix = `06_icons_tokens/ui_icons/${assetId}`;
    return key.startsWith(`${prefix}_`) || key.startsWith(`${prefix}.`);
  }

  throw new Error(`Unsupported batch "${batch}" for assetId "${assetId}"`);
}

function isRasterImage(file: LocalAssetFile): boolean {
  return file.contentType === 'image/png' || file.contentType === 'image/webp';
}

function pickBySuffixes(
  files: readonly LocalAssetFile[],
  suffixes: readonly string[],
): string | null {
  for (let s = 0; s < suffixes.length; s += 1) {
    const suffix = suffixes[s];

    if (!suffix) continue;

    for (let f = 0; f < files.length; f += 1) {
      const file = files[f];

      if (!file || !isRasterImage(file)) continue;

      if (file.key.endsWith(suffix)) {
        return file.key;
      }
    }
  }

  return null;
}

function resolveGroupVariants(
  row: AssetIndexRow,
  groupFiles: readonly LocalAssetFile[],
): ResolvedGroup {
  const rasterFiles: LocalAssetFile[] = [];

  for (let i = 0; i < groupFiles.length; i += 1) {
    const file = groupFiles[i];

    if (file && isRasterImage(file)) {
      rasterFiles.push(file);
    }
  }

  if (rasterFiles.length === 0) {
    throw new Error(`Asset group ${row.batch}/${row.assetId} has no raster image files`);
  }

  const fallbackKey = rasterFiles[0]?.key;

  if (!fallbackKey) {
    throw new Error(`Asset group ${row.batch}/${row.assetId} missing fallback raster key`);
  }

  const primaryKey =
    pickBySuffixes(rasterFiles, [
      '_1024x1280.png',
      '_card_1024.webp',
      '_512.webp',
      '_256.webp',
      '_card.png',
      'landing_hero_1920x1080.png',
      'anvil_logo_horizontal_2048.png',
      'collection_emblem.png',
    ]) ?? fallbackKey;

  const cardKey =
    pickBySuffixes(rasterFiles, [
      '_1024x1280.png',
      '_card_1024.webp',
      '_card.png',
      'collection_card_back.png',
      'landing_hero_1440x1800.png',
      'anvil_logo_stacked_2048.png',
      `/${row.assetId}.png`,
    ]) ?? primaryKey;

  const thumbnailKey =
    pickBySuffixes(rasterFiles, [
      '_1x1.png',
      '_card_512.webp',
      '_icon_512.png',
      '_128.webp',
      'anvil_favicon_512.png',
      'founder_emblem.png',
    ]) ?? primaryKey;

  const iconKey =
    pickBySuffixes(rasterFiles, [
      '_1x1.png',
      '_icon_512.png',
      '_128.webp',
      '_cutout.png',
      'anvil_logo_icon_2048.png',
      'collection_emblem.png',
    ]) ?? thumbnailKey;

  return {
    batch: row.batch,
    assetId: row.assetId,
    category: row.category,
    status: row.status,
    primaryKey,
    cardKey,
    thumbnailKey,
    iconKey,
    files: groupFiles,
  };
}

function sha256Hex(data: Uint8Array | string): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Uint8Array | string, data: string): Uint8Array {
  return new Uint8Array(createHmac('sha256', key).update(data).digest());
}

function encodeRfc3986(segment: string): string {
  return encodeURIComponent(segment).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeS3Path(bucket: string, key?: string): string {
  if (!key) {
    return `/${encodeRfc3986(bucket)}`;
  }

  const segments = key.split('/');
  const encoded: string[] = [encodeRfc3986(bucket)];

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];

    if (seg !== undefined) {
      encoded.push(encodeRfc3986(seg));
    }
  }

  return `/${encoded.join('/')}`;
}

function buildAmzDate(now: Date): { readonly amzDate: string; readonly dateStamp: string } {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

function signS3Request(params: {
  readonly config: R2Config;
  readonly method: 'GET' | 'PUT';
  readonly canonicalUri: string;
  readonly queryParams?: readonly (readonly [string, string])[];
  readonly payload: Uint8Array | string;
  readonly extraHeaders?: readonly (readonly [string, string])[];
}): { readonly url: string; readonly headers: Headers } {
  const endpointUrl = new URL(params.config.endpoint);
  const host = endpointUrl.host;
  const { amzDate, dateStamp } = buildAmzDate(new Date());
  const payloadHash = sha256Hex(params.payload);

  const sortedQuery: (readonly [string, string])[] = [];

  if (params.queryParams) {
    for (let i = 0; i < params.queryParams.length; i += 1) {
      const pair = params.queryParams[i];

      if (pair) sortedQuery.push(pair);
    }
  }

  sortedQuery.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  const queryParts: string[] = [];

  for (let i = 0; i < sortedQuery.length; i += 1) {
    const pair = sortedQuery[i];

    if (pair) {
      queryParts.push(`${encodeRfc3986(pair[0])}=${encodeRfc3986(pair[1])}`);
    }
  }

  const canonicalQuery = queryParts.join('&');
  const headerEntries: (readonly [string, string])[] = [
    ['host', host],
    ['x-amz-content-sha256', payloadHash],
    ['x-amz-date', amzDate],
  ];

  if (params.extraHeaders) {
    for (let i = 0; i < params.extraHeaders.length; i += 1) {
      const pair = params.extraHeaders[i];

      if (pair) {
        headerEntries.push([pair[0].toLowerCase(), pair[1].trim()]);
      }
    }
  }

  headerEntries.sort((a, b) => a[0].localeCompare(b[0]));

  let canonicalHeaders = '';
  const signedHeaderNames: string[] = [];

  for (let i = 0; i < headerEntries.length; i += 1) {
    const pair = headerEntries[i];

    if (!pair) continue;

    canonicalHeaders += `${pair[0]}:${pair[1]}\n`;
    signedHeaderNames.push(pair[0]);
  }

  const signedHeaders = signedHeaderNames.join(';');
  const canonicalRequest = [
    params.method,
    params.canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, 'auto');
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${params.config.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers = new Headers();
  headers.set('Authorization', authorization);
  headers.set('x-amz-date', amzDate);
  headers.set('x-amz-content-sha256', payloadHash);

  if (params.extraHeaders) {
    for (let i = 0; i < params.extraHeaders.length; i += 1) {
      const pair = params.extraHeaders[i];

      if (pair) headers.set(pair[0], pair[1]);
    }
  }

  const fullUrl = canonicalQuery
    ? `${params.config.endpoint}${params.canonicalUri}?${canonicalQuery}`
    : `${params.config.endpoint}${params.canonicalUri}`;

  return { url: fullUrl, headers };
}

function sendHttpsPut(
  urlString: string,
  headers: Headers,
  body: Uint8Array,
  timeoutMs: number,
): Promise<{ readonly status: number; readonly text: string }> {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(urlString);
    const headerObj: { [name: string]: string } = {};

    headers.forEach((value, key) => {
      headerObj[key] = value;
    });
    headerObj['content-length'] = String(body.byteLength);

    const req = httpsRequest(
      {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port ? Number.parseInt(parsedUrl.port, 10) : 443,
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        method: 'PUT',
        headers: headerObj,
        agent: false,
      },
      (res) => {
        const chunks: Uint8Array[] = [];

        res.on('data', (chunk: Uint8Array) => {
          chunks.push(chunk);
        });

        res.on('end', () => {
          const merged = Buffer.concat(chunks).toString('utf-8');
          resolve({ status: res.statusCode ?? 0, text: merged });
        });
      },
    );

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`HTTPS PUT timed out after ${timeoutMs}ms`));
    });

    req.on('error', (err) => {
      reject(err);
    });

    req.write(body);
    req.end();
  });
}

async function uploadSingleFile(config: R2Config, file: LocalAssetFile): Promise<void> {
  const bytes = new Uint8Array(readFileSync(file.fullPath));
  const canonicalUri = encodeS3Path(config.bucket, file.key);

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    const signed = signS3Request({
      config,
      method: 'PUT',
      canonicalUri,
      payload: bytes,
      extraHeaders: [
        ['Content-Type', file.contentType],
        ['Cache-Control', file.cacheControl],
      ],
    });

    try {
      const response = await sendHttpsPut(
        signed.url,
        signed.headers,
        bytes,
        UPLOAD_TIMEOUT_MS,
      );

      if (response.status >= 200 && response.status < 300) {
        return;
      }

      console.warn(
        `Retry ${attempt}/${MAX_RETRIES} for ${file.key}: HTTP ${response.status} ${response.text.slice(0, 160)}`,
      );

      if (attempt === MAX_RETRIES) {
        throw new Error(
          `Failed to upload ${file.key} (${response.status}): ${response.text.slice(0, 300)}`,
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`Retry ${attempt}/${MAX_RETRIES} for ${file.key}: ${message}`);

      if (attempt === MAX_RETRIES) {
        throw err instanceof Error ? err : new Error(message);
      }
    }

    await Bun.sleep(attempt * 2_000);
  }
}

async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  let cursor = 0;

  async function runWorker(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      const item = items[index];

      if (item !== undefined) {
        await worker(item, index);
      }
    }
  }

  const workers: Promise<void>[] = [];
  const workerCount = Math.min(concurrency, items.length);

  for (let i = 0; i < workerCount; i += 1) {
    workers.push(runWorker());
  }

  await Promise.all(workers);
}

function decodeXmlEntities(value: string): string {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'");
}

function extractXmlTag(xml: string, tag: string): string | null {
  const openTag = `<${tag}>`;
  const closeTag = `</${tag}>`;
  const start = xml.indexOf(openTag);

  if (start === -1) return null;

  const end = xml.indexOf(closeTag, start + openTag.length);

  if (end === -1) return null;

  return decodeXmlEntities(xml.slice(start + openTag.length, end));
}

async function listAllBucketObjects(config: R2Config): Promise<readonly RemoteObjectEntry[]> {
  const canonicalUri = encodeS3Path(config.bucket);
  const objects: RemoteObjectEntry[] = [];
  let continuationToken: string | null = null;

  while (true) {
    const queryParams: (readonly [string, string])[] = [
      ['list-type', '2'],
      ['max-keys', '1000'],
    ];

    if (continuationToken) {
      queryParams.push(['continuation-token', continuationToken]);
    }

    const signed = signS3Request({
      config,
      method: 'GET',
      canonicalUri,
      queryParams,
      payload: '',
    });

    const response = await fetch(signed.url, {
      method: 'GET',
      headers: signed.headers,
      signal: AbortSignal.timeout(20_000),
    });

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error(`ListObjectsV2 failed (${response.status}): ${errBody.slice(0, 300)}`);
    }

    const xml = await response.text();
    const contentsPattern = /<Contents>([\s\S]*?)<\/Contents>/g;
    let match = contentsPattern.exec(xml);

    while (match !== null) {
      const block = match[1] ?? '';
      const key = extractXmlTag(block, 'Key');
      const sizeStr = extractXmlTag(block, 'Size');

      if (key !== null && sizeStr !== null) {
        objects.push({
          key,
          size: Number.parseInt(sizeStr, 10),
        });
      }

      match = contentsPattern.exec(xml);
    }

    const isTruncated = extractXmlTag(xml, 'IsTruncated') === 'true';

    if (!isTruncated) break;

    const nextToken = extractXmlTag(xml, 'NextContinuationToken');

    if (!nextToken) break;

    continuationToken = nextToken;
  }

  return objects;
}

function parseCloudflareManagedDomain(rawText: string): CloudflareManagedDomainResponse {
  // SAFETY: Cloudflare R2 managed-domain API JSON structure is validated immediately below.
  const parsed = JSON.parse(rawText) as CloudflareManagedDomainResponse | null;

  if (parsed === null) {
    throw new Error('Empty JSON from Cloudflare R2 managed domain API');
  }

  return parsed;
}

async function ensurePublicR2DevDomain(config: R2Config): Promise<string> {
  const overrideBaseUrl = process.env.R2_PUBLIC_BASE_URL?.trim();

  if (overrideBaseUrl) {
    return overrideBaseUrl.replace(/\/+$/, '');
  }

  const apiUrl =
    `https://api.cloudflare.com/client/v4/accounts/${config.accountId}` +
    `/r2/buckets/${config.bucket}/domains/managed`;

  const getRes = await fetch(apiUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${config.cloudflareApiToken}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(15_000),
  });

  const getText = await getRes.text();
  const getJson = parseCloudflareManagedDomain(getText);

  if (getRes.ok && getJson.success && getJson.result?.enabled && getJson.result.domain) {
    return `https://${getJson.result.domain}`;
  }

  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${config.cloudflareApiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ enabled: true }),
    signal: AbortSignal.timeout(15_000),
  });

  const putText = await putRes.text();
  const putJson = parseCloudflareManagedDomain(putText);

  if (!putRes.ok || !putJson.success || !putJson.result?.enabled || !putJson.result.domain) {
    throw new Error(
      `Failed to enable r2.dev managed domain (${putRes.status}): ${putText.slice(0, 400)}. ` +
        `Note: An R2 S3-only token cannot call /domains/managed; provide a Cloudflare API token with "Workers R2 Storage:Edit" permission or set R2_PUBLIC_BASE_URL after enabling r2.dev in the Cloudflare dashboard.`,
    );
  }

  return `https://${putJson.result.domain}`;
}

function escapeTsString(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
}

function renderManifestSource(
  baseUrl: string,
  groups: readonly ResolvedGroup[],
  supportFiles: readonly LocalAssetFile[],
): string {
  const lines: string[] = [
    '// Generated by scripts/upload-r2-assets.ts. Do not edit by hand.',
    '',
    `export const V3_ASSET_BASE_URL = '${escapeTsString(baseUrl)}' as const;`,
    '',
    'export const V3_ASSET_IDS = [',
  ];

  for (let i = 0; i < groups.length; i += 1) {
    const group = groups[i];

    if (group) {
      lines.push(`  '${escapeTsString(group.assetId)}',`);
    }
  }

  lines.push(
    '] as const;',
    '',
    'export type V3AssetId = (typeof V3_ASSET_IDS)[number];',
    '',
    "export type V3AssetVariant = 'primary' | 'card' | 'thumbnail' | 'icon';",
    '',
    'export interface V3AssetFileEntry {',
    '  readonly key: string;',
    '  readonly url: string;',
    '  readonly contentType: string;',
    '  readonly bytes: number;',
    '}',
    '',
    'export interface V3AssetGroupEntry {',
    '  readonly batch: string;',
    '  readonly assetId: V3AssetId;',
    '  readonly category: string;',
    '  readonly status: string;',
    '  readonly primaryUrl: string;',
    '  readonly cardUrl: string;',
    '  readonly thumbnailUrl: string;',
    '  readonly iconUrl: string;',
    '  readonly files: readonly V3AssetFileEntry[];',
    '}',
    '',
    'export const V3_ASSET_GROUPS = {',
  );

  for (let i = 0; i < groups.length; i += 1) {
    const group = groups[i];

    if (!group) continue;

    lines.push(
      `  '${escapeTsString(group.assetId)}': {`,
      `    batch: '${escapeTsString(group.batch)}',`,
      `    assetId: '${escapeTsString(group.assetId)}',`,
      `    category: '${escapeTsString(group.category)}',`,
      `    status: '${escapeTsString(group.status)}',`,
      `    primaryUrl: '${escapeTsString(`${baseUrl}/${group.primaryKey}`)}',`,
      `    cardUrl: '${escapeTsString(`${baseUrl}/${group.cardKey}`)}',`,
      `    thumbnailUrl: '${escapeTsString(`${baseUrl}/${group.thumbnailKey}`)}',`,
      `    iconUrl: '${escapeTsString(`${baseUrl}/${group.iconKey}`)}',`,
      '    files: [',
    );

    for (let f = 0; f < group.files.length; f += 1) {
      const file = group.files[f];

      if (!file) continue;

      lines.push(
        '      {',
        `        key: '${escapeTsString(file.key)}',`,
        `        url: '${escapeTsString(`${baseUrl}/${file.key}`)}',`,
        `        contentType: '${escapeTsString(file.contentType)}',`,
        `        bytes: ${file.bytes},`,
        '      },',
      );
    }

    lines.push('    ],', '  },');
  }

  lines.push(
    '} as const satisfies { readonly [K in V3AssetId]: V3AssetGroupEntry };',
    '',
    'export const V3_SUPPORT_FILES = [',
  );

  for (let i = 0; i < supportFiles.length; i += 1) {
    const file = supportFiles[i];

    if (!file) continue;

    lines.push(
      '  {',
      `    key: '${escapeTsString(file.key)}',`,
      `    url: '${escapeTsString(`${baseUrl}/${file.key}`)}',`,
      `    contentType: '${escapeTsString(file.contentType)}',`,
      `    bytes: ${file.bytes},`,
      '  },',
    );
  }

  lines.push(
    '] as const satisfies readonly V3AssetFileEntry[];',
    '',
    'export const STORE_SKU_TO_ASSET_ID = {',
    "  hearth_stew_pack: 'emergency_hearth_stew_pack',",
    "  instant_rush_pickaxe: 'instant_rush_pickaxe_reforge',",
    "  peace_shield_24h: 'sovereign_peace_shield_24h',",
    "  royal_yeti_pass_30d: 'royal_yeti_pass_30d_store',",
    "  war_marshal_crate: 'war_marshal_ration_crate',",
    "  plaza_campaign_feast: 'plaza_campaign_feast',",
    "  town_steward_7d: 'town_steward_7d_store',",
    "  founders_golden_citadel: 'founders_golden_citadel',",
    "} as const;",
    '',
    'export type StoreSkuArtId = keyof typeof STORE_SKU_TO_ASSET_ID;',
    '',
    'export function getV3AssetUrl(',
    '  assetId: V3AssetId,',
    "  variant: V3AssetVariant = 'primary',",
    '): string {',
    '  const entry = V3_ASSET_GROUPS[assetId];',
    '',
    "  if (variant === 'card') return entry.cardUrl;",
    '',
    "  if (variant === 'thumbnail') return entry.thumbnailUrl;",
    '',
    "  if (variant === 'icon') return entry.iconUrl;",
    '',
    '  return entry.primaryUrl;',
    '}',
    '',
    'export function getStoreSkuArtUrl(',
    '  skuId: StoreSkuArtId | V3AssetId,',
    "  variant: V3AssetVariant = 'primary',",
    '): string {',
    '  if (skuId in STORE_SKU_TO_ASSET_ID) {',
    '    // SAFETY: Checked membership on STORE_SKU_TO_ASSET_ID keys right above.',
    '    const mappedAssetId = STORE_SKU_TO_ASSET_ID[skuId as StoreSkuArtId];',
    '',
    '    return getV3AssetUrl(mappedAssetId, variant);',
    '  }',
    '',
    '  // SAFETY: Narrowed fallback when caller passes a direct V3AssetId.',
    '  return getV3AssetUrl(skuId as V3AssetId, variant);',
    '}',
    '',
  );

  return lines.join('\n');
}

async function verifyPublicUrls(
  baseUrl: string,
  groups: readonly ResolvedGroup[],
  allFiles: readonly LocalAssetFile[],
): Promise<{ readonly getVerified: number; readonly headVerified: number }> {
  const uniqueUrls = new Set<string>();

  for (let i = 0; i < groups.length; i += 1) {
    const group = groups[i];

    if (!group) continue;

    uniqueUrls.add(`${baseUrl}/${group.primaryKey}`);
    uniqueUrls.add(`${baseUrl}/${group.cardKey}`);
    uniqueUrls.add(`${baseUrl}/${group.thumbnailKey}`);
    uniqueUrls.add(`${baseUrl}/${group.iconKey}`);
  }

  const urlsToVerify = Array.from(uniqueUrls);
  let getVerified = 0;

  await runWithConcurrency(urlsToVerify, VERIFY_CONCURRENCY, async (url) => {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const res = await fetch(url, {
          method: 'GET',
          signal: AbortSignal.timeout(15_000),
        });

        const body = await res.arrayBuffer();
        const contentType = res.headers.get('content-type') ?? '';

        if (res.ok && contentType.startsWith('image/') && body.byteLength > 0) {
          getVerified += 1;
          return;
        }

        if (attempt === MAX_RETRIES) {
          throw new Error(
            `Public HTTP GET check failed for ${url}: status=${res.status}, content-type=${contentType}, bytes=${body.byteLength}`,
          );
        }
      } catch (err) {
        if (attempt === MAX_RETRIES) {
          throw err instanceof Error ? err : new Error(String(err));
        }
      }

      await Bun.sleep(attempt * 500);
    }
  });

  let headVerified = 0;

  await runWithConcurrency(allFiles, VERIFY_CONCURRENCY, async (file) => {
    const url = `${baseUrl}/${file.key}`;
    const expectedTypePrefix = file.contentType.split(';')[0] ?? file.contentType;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const res = await fetch(url, {
          method: 'HEAD',
          signal: AbortSignal.timeout(15_000),
        });

        const contentType = (res.headers.get('content-type') ?? '').toLowerCase();

        if (res.ok && contentType.includes(expectedTypePrefix)) {
          headVerified += 1;
          return;
        }

        if (attempt === MAX_RETRIES) {
          throw new Error(
            `Public HTTP HEAD check failed for ${url}: status=${res.status}, content-type=${contentType}, expected=${expectedTypePrefix}`,
          );
        }
      } catch (err) {
        if (attempt === MAX_RETRIES) {
          throw err instanceof Error ? err : new Error(String(err));
        }
      }

      await Bun.sleep(attempt * 500);
    }
  });

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const csvRes = await fetch(`${baseUrl}/ASSET_INDEX.csv`, {
        method: 'GET',
        signal: AbortSignal.timeout(15_000),
      });
      const csvBody = await csvRes.text();

      if (csvRes.ok && csvBody.length > 0) {
        return { getVerified, headVerified };
      }

      if (attempt === MAX_RETRIES) {
        throw new Error(`Public CSV check failed for ${baseUrl}/ASSET_INDEX.csv: ${csvRes.status}`);
      }
    } catch (err) {
      if (attempt === MAX_RETRIES) {
        throw err instanceof Error ? err : new Error(String(err));
      }
    }

    await Bun.sleep(attempt * 500);
  }

  return { getVerified, headVerified };
}

async function main(): Promise<void> {
  const config = loadConfig();
  const repoRoot = process.cwd();
  const inboxDir = join(repoRoot, 'v3-art-inbox');
  const csvPath = join(inboxDir, 'ASSET_INDEX.csv');

  const localFiles = walkInboxFiles(inboxDir);

  if (localFiles.length !== EXPECTED_FILE_COUNT) {
    throw new Error(
      `Expected ${EXPECTED_FILE_COUNT} files in v3-art-inbox, found ${localFiles.length}`,
    );
  }

  const indexRows = parseAssetIndexCsv(csvPath);

  if (indexRows.length !== EXPECTED_GROUP_COUNT) {
    throw new Error(
      `Expected ${EXPECTED_GROUP_COUNT} groups in ASSET_INDEX.csv, found ${indexRows.length}`,
    );
  }

  const resolvedGroups: ResolvedGroup[] = [];
  const seenAssetIds = new Set<string>();
  const groupedKeys = new Set<string>();

  for (let i = 0; i < indexRows.length; i += 1) {
    const row = indexRows[i];

    if (!row) continue;

    if (seenAssetIds.has(row.assetId)) {
      throw new Error(`Duplicate asset_id in ASSET_INDEX.csv: ${row.assetId}`);
    }

    seenAssetIds.add(row.assetId);
    const matchingFiles: LocalAssetFile[] = [];

    for (let f = 0; f < localFiles.length; f += 1) {
      const file = localFiles[f];

      if (file && matchesGroupFile(row, file.key)) {
        matchingFiles.push(file);
        groupedKeys.add(file.key);
      }
    }

    resolvedGroups.push(resolveGroupVariants(row, matchingFiles));
  }

  const supportFiles: LocalAssetFile[] = [];

  for (let i = 0; i < localFiles.length; i += 1) {
    const file = localFiles[i];

    if (file && !groupedKeys.has(file.key)) {
      supportFiles.push(file);
    }
  }

  if (groupedKeys.size + supportFiles.length !== localFiles.length) {
    throw new Error(
      `Manifest coverage mismatch: grouped=${groupedKeys.size}, support=${supportFiles.length}, total=${localFiles.length}`,
    );
  }

  console.log(
    `Verified local inventory: ${localFiles.length} files (${groupedKeys.size} in ${resolvedGroups.length} asset groups + ${supportFiles.length} support files).`,
  );

  const forceUpload = process.argv.includes('--force');
  const existingObjects = forceUpload ? [] : await listAllBucketObjects(config);
  const existingByKey = new Map<string, number>();

  for (let i = 0; i < existingObjects.length; i += 1) {
    const obj = existingObjects[i];

    if (obj) {
      existingByKey.set(obj.key, obj.size);
    }
  }

  const pendingFiles: LocalAssetFile[] = [];

  for (let i = 0; i < localFiles.length; i += 1) {
    const file = localFiles[i];

    if (!file) continue;

    if (existingByKey.get(file.key) === file.bytes) {
      continue;
    }

    pendingFiles.push(file);
  }

  console.log(
    `Already in R2 with matching bytes: ${localFiles.length - pendingFiles.length}/${localFiles.length}. Uploading ${pendingFiles.length} remaining files...`,
  );

  let uploadedCount = 0;

  await runWithConcurrency(pendingFiles, UPLOAD_CONCURRENCY, async (file) => {
    await uploadSingleFile(config, file);
    uploadedCount += 1;

    if (uploadedCount % 20 === 0 || uploadedCount === pendingFiles.length) {
      console.log(`Uploaded ${uploadedCount}/${pendingFiles.length} pending files to R2 bucket ${config.bucket}`);
    }
  });

  const remoteObjects = await listAllBucketObjects(config);
  const remoteByKey = new Map<string, number>();

  for (let i = 0; i < remoteObjects.length; i += 1) {
    const obj = remoteObjects[i];

    if (obj) {
      remoteByKey.set(obj.key, obj.size);
    }
  }

  let matchedCount = 0;

  for (let i = 0; i < localFiles.length; i += 1) {
    const file = localFiles[i];

    if (!file) continue;

    const remoteSize = remoteByKey.get(file.key);

    if (remoteSize === undefined) {
      throw new Error(`Missing remote R2 object after upload: ${file.key}`);
    }

    if (remoteSize !== file.bytes) {
      throw new Error(
        `Byte size mismatch for ${file.key}: local=${file.bytes}, remote=${remoteSize}`,
      );
    }

    matchedCount += 1;
  }

  console.log(
    `ListObjectsV2 verification passed: ${matchedCount}/${localFiles.length} keys matched with exact byte sizes.`,
  );

  const publicBaseUrl = await ensurePublicR2DevDomain(config);
  console.log(`Public r2.dev base URL enabled: ${publicBaseUrl}`);

  const manifestSource = renderManifestSource(publicBaseUrl, resolvedGroups, supportFiles);
  const mobileManifestPath = join(repoRoot, 'src', 'constants', 'v3-asset-manifest.ts');
  const backendManifestPath = join(
    repoRoot,
    '..',
    'anvil-backend',
    'src',
    'onchain',
    'v3-asset-manifest.ts',
  );

  mkdirSync(join(repoRoot, 'src', 'constants'), { recursive: true });
  mkdirSync(join(repoRoot, '..', 'anvil-backend', 'src', 'onchain'), { recursive: true });

  writeFileSync(mobileManifestPath, manifestSource, 'utf-8');
  writeFileSync(backendManifestPath, manifestSource, 'utf-8');
  console.log('Generated mobile and backend TypeScript asset manifests.');

  const verification = await verifyPublicUrls(publicBaseUrl, resolvedGroups, localFiles);
  console.log(
    `Public HTTP verification passed: GET 200 on ${verification.getVerified} unique group variant URLs across ${resolvedGroups.length} asset groups; HEAD 200 on ${verification.headVerified}/${localFiles.length} total files.`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
