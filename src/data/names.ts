/**
 * Country names come from Intl.DisplayNames, so every locale works without
 * shipping name tables. Search keys combine the localized and the English
 * name, folded (case and diacritics); ISO2 and dial code are matched apart.
 */

const cache = new Map<string, Intl.DisplayNames | null>();

function displayNames(locale: string): Intl.DisplayNames | null {
    if (!cache.has(locale)) {
        let dn: Intl.DisplayNames | null = null;
        try {
            dn = new Intl.DisplayNames([locale, 'en'], { type: 'region', fallback: 'code' });
        } catch {
            // An invalid tag still gets English names rather than ISO codes.
            dn = locale === 'en' ? null : displayNames('en');
        }
        cache.set(locale, dn);
    }
    return cache.get(locale) ?? null;
}

// Regions Intl may not name, or names "Unknown Region" in older engines.
const FALLBACK: Record<string, string> = { ac: 'Ascension Island', ta: 'Tristan da Cunha', xk: 'Kosovo' };

export function countryName(iso2: string, locale: string, overrides?: Record<string, string>): string {
    const o = overrides?.[iso2] ?? overrides?.[iso2.toUpperCase()];
    if (o) return o;
    const name = displayNames(locale)?.of(iso2.toUpperCase());
    return name && name.toUpperCase() !== iso2.toUpperCase() && !/unknown/i.test(name) ? name : FALLBACK[iso2] ?? iso2.toUpperCase();
}

/** Lowercase, strip diacritics, unify Turkish dotless i and similar. */
export const fold = (s: string): string =>
    s
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/ı/g, 'i')
        .replace(/ß/g, 'ss')
        .toLowerCase();

/** Guess a country from the browser languages, e.g. "tr-TR" or "de" -> "de". */
export function guessCountryFromLocale(languages: readonly string[] = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : []): string | null {
    for (const lang of languages) {
        if (!lang) continue;
        try {
            const region = new Intl.Locale(lang).maximize().region;
            if (region && /^[A-Z]{2}$/.test(region)) return region.toLowerCase();
        } catch {
            /* invalid tag: try the next one */
        }
    }
    return null;
}
