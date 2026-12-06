import { describe, expect, test } from 'bun:test';

import { generateSuggestedYetiName } from '@/game/npc-names';
import {
  isLegacyOrWalletUsername,
  sanitizePlayerUsername,
} from '@/lib/sync/player-username';

describe('Client Player Username Sanitization & Yeti Name Generator', () => {
  test('1. Rejects Founder placeholders and 0x wallet addresses', () => {
    const forbidden = [
      '',
      ' ',
      'X',
      'Founder',
      'founder',
      'Founder Yeti',
      'Player Founder',
      'Founder 0xc65e…0586',
      'Founder 0xc65e...0586',
      'Yeti 0xc65e…0586',
      '0xc65e1234567890abcdef',
      'guest_founder',
    ];

    for (let i = 0; i < forbidden.length; i += 1) {
      const sample = forbidden[i];

      expect(isLegacyOrWalletUsername(sample)).toBe(true);

      const sanitized = sanitizePlayerUsername(sample, 'Yeti');

      expect(sanitized).toBe('Yeti');
      expect(sanitized.toLowerCase()).not.toContain('founder');
      expect(sanitized.toLowerCase()).not.toContain('0x');
    }
  });

  test('2. Preserves real player names cleanly and caps length', () => {
    expect(isLegacyOrWalletUsername('Bram')).toBe(false);
    expect(sanitizePlayerUsername('  Bram  ')).toBe('Bram');
    expect(sanitizePlayerUsername('Tova   Frost')).toBe('Tova Frost');
    expect(sanitizePlayerUsername('A Very Long Alpine Yeti Character Name').length).toBeLessThanOrEqual(28);
  });

  test('3. Generated Yeti name suggestions never contain Founder or wallet addresses', () => {
    for (let i = 0; i < 50; i += 1) {
      const suggested = generateSuggestedYetiName(`seed_${i}`);

      expect(suggested.length).toBeGreaterThanOrEqual(2);
      expect(isLegacyOrWalletUsername(suggested)).toBe(false);
      expect(suggested.toLowerCase()).not.toContain('founder');
      expect(suggested.toLowerCase()).not.toContain('0x');
    }
  });
});
