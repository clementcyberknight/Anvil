import { describe, expect, it } from 'bun:test';

import {
  ensureHermesIntlPluralRules,
  type HermesPluralRulesTarget,
} from '@/lib/hermes-polyfills';

describe('hermes-polyfills: Intl.PluralRules', () => {
  it('installs Intl.PluralRules when missing (Hermes Android) and matches native en-US ordinal/cardinal rules', () => {
    const fakeIntl: HermesPluralRulesTarget = {};

    expect(fakeIntl.PluralRules).toBeUndefined();

    const installed = ensureHermesIntlPluralRules(fakeIntl);

    expect(installed).toBe(true);
    expect(fakeIntl.PluralRules).toBeDefined();

    const PolyfillCtor = fakeIntl.PluralRules;

    if (!PolyfillCtor) {
      throw new Error('Expected PluralRules polyfill constructor to be installed');
    }

    const polyOrdinal = new PolyfillCtor('en-US', { type: 'ordinal' });
    const nativeOrdinal = new Intl.PluralRules('en-US', { type: 'ordinal' });

    for (let n = 0; n <= 130; n += 1) {
      expect(polyOrdinal.select(n)).toBe(nativeOrdinal.select(n));
    }

    expect(polyOrdinal.select(-1)).toBe('one');
    expect(polyOrdinal.select(-2)).toBe('two');
    expect(polyOrdinal.select(-3)).toBe('few');
    expect(polyOrdinal.select(-11)).toBe('other');
    expect(polyOrdinal.select(Number.NaN)).toBe('other');

    const polyCardinal = new PolyfillCtor('en-US', { type: 'cardinal' });
    const nativeCardinal = new Intl.PluralRules('en-US', { type: 'cardinal' });

    for (let n = 0; n <= 30; n += 1) {
      expect(polyCardinal.select(n)).toBe(nativeCardinal.select(n));
    }

    expect(polyOrdinal.resolvedOptions().type).toBe('ordinal');
    expect(polyOrdinal.resolvedOptions().locale).toBe('en-US');
    expect(polyCardinal.resolvedOptions().type).toBe('cardinal');
  });

  it('does not overwrite an existing native Intl.PluralRules implementation', () => {
    const target: HermesPluralRulesTarget = {
      PluralRules: Intl.PluralRules,
    };

    const installed = ensureHermesIntlPluralRules(target);

    expect(installed).toBe(false);
    expect(target.PluralRules).toBe(Intl.PluralRules);
  });
});
