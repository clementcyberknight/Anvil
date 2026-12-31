/**
 * Hermes Android runtime polyfills.
 *
 * Hermes on Android does not ship `Intl.PluralRules`, while `@mysten/sui/client`
 * (`dist/client/utils.mjs`) executes `new Intl.PluralRules('en-US', { type: 'ordinal' })`
 * at module evaluation time. Without this polyfill, loading any route that imports
 * `@mysten/sui/graphql` crashes on startup with:
 *   `TypeError: undefined cannot be used as a constructor.`
 *
 * Must be imported at the very top of `src/app/_layout.tsx` (and before any
 * `@mysten/sui/graphql` or `@mysten/sui/client` import).
 */

export interface HermesPluralRulesTarget {
  PluralRules?: typeof Intl.PluralRules;
}

function resolveFirstLocale(locales?: Intl.LocalesArgument): string {
  if (!locales) {
    return 'en-US';
  }

  if (Array.isArray(locales)) {
    const first = locales[0];

    return first ? String(first) : 'en-US';
  }

  const normalized = String(locales).trim();

  return normalized.length > 0 ? normalized : 'en-US';
}

class HermesEnglishPluralRules implements Intl.PluralRules {
  private readonly locale: string;
  private readonly type: Intl.PluralRuleType;

  constructor(
    locales?: Intl.LocalesArgument,
    options?: Intl.PluralRulesOptions
  ) {
    this.locale = resolveFirstLocale(locales);
    this.type = options?.type === 'ordinal' ? 'ordinal' : 'cardinal';
  }

  select(value: number): Intl.LDMLPluralRule {
    if (!Number.isFinite(value)) {
      return 'other';
    }

    const abs = Math.abs(value);

    if (this.type === 'ordinal') {
      const mod100 = Math.trunc(abs) % 100;

      if (mod100 >= 11 && mod100 <= 13) {
        return 'other';
      }

      const mod10 = Math.trunc(abs) % 10;

      if (mod10 === 1) {
        return 'one';
      }

      if (mod10 === 2) {
        return 'two';
      }

      if (mod10 === 3) {
        return 'few';
      }

      return 'other';
    }

    return abs === 1 ? 'one' : 'other';
  }

  selectRange(_start: number, end: number): Intl.LDMLPluralRule {
    return this.select(end);
  }

  resolvedOptions(): Intl.ResolvedPluralRulesOptions {
    return {
      locale: this.locale,
      type: this.type,
      minimumIntegerDigits: 1,
      minimumFractionDigits: 0,
      maximumFractionDigits: 3,
      pluralCategories:
        this.type === 'ordinal'
          ? ['one', 'two', 'few', 'other']
          : ['one', 'other'],
    };
  }

  static supportedLocalesOf(locales?: Intl.LocalesArgument): string[] {
    if (!locales) {
      return [];
    }

    if (Array.isArray(locales)) {
      const out: string[] = [];

      for (const entry of locales) {
        if (entry) {
          out.push(String(entry));
        }
      }

      return out;
    }

    return [String(locales)];
  }
}

export function ensureHermesIntlPluralRules(
  intlObject: HermesPluralRulesTarget | undefined = globalThis.Intl
): boolean {
  if (!intlObject || Boolean(intlObject.PluralRules)) {
    return false;
  }

  Object.defineProperty(intlObject, 'PluralRules', {
    value: HermesEnglishPluralRules,
    writable: true,
    enumerable: false,
    configurable: true,
  });

  return true;
}

ensureHermesIntlPluralRules();
