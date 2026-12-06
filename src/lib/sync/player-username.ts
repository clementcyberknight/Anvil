const WALLET_ADDRESS_PATTERN = /0x[0-9a-f]{4,}/i;

/**
 * Returns true when a display name is blank, a legacy "Founder" placeholder,
 * or contains a raw/truncated wallet address (e.g. `0xc65e…0586`).
 */
export function isLegacyOrWalletUsername(
  raw: string | null | undefined
): boolean {
  if (raw === null || raw === undefined) {
    return true;
  }

  const trimmed = raw.trim();

  if (trimmed.length < 2) {
    return true;
  }

  const lower = trimmed.toLowerCase();

  if (
    lower === 'founder' ||
    lower === 'founder yeti' ||
    lower === 'player founder' ||
    lower.startsWith('founder ') ||
    lower.startsWith('guest_founder')
  ) {
    return true;
  }

  if (WALLET_ADDRESS_PATTERN.test(trimmed)) {
    return true;
  }

  return false;
}

/**
 * Normalizes a player username and guarantees neither `"Founder"` placeholders
 * nor `0x...` wallet addresses ever appear in place of a username.
 */
export function sanitizePlayerUsername(
  raw: string | null | undefined,
  fallback = 'Yeti'
): string {
  if (isLegacyOrWalletUsername(raw)) {
    return fallback;
  }

  const clean = (raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 28);

  return clean.length >= 2 ? clean : fallback;
}
