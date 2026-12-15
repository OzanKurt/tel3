import { RAW_COUNTRIES } from './countries.generated';

export interface CountryData {
    /** Lowercase ISO 3166-1 alpha-2 code, e.g. "tr". */
    iso2: string;
    /** Calling code without "+", e.g. "90". */
    dialCode: string;
    /** 0 for the main country of a shared calling code, higher for the rest. */
    priority: number;
    /** National trunk prefix, e.g. "0" for Turkey, "1" for NANP. */
    nationalPrefix: string;
    /** Longest possible national significant number. */
    maxLength: number;
    /** Leading-digits pattern that claims a shared calling code for this country. */
    leadingDigits: RegExp | null;
}

export const COUNTRIES: readonly CountryData[] = RAW_COUNTRIES.split(';').map((row) => {
    const [iso2, dialCode, priority, nationalPrefix, maxLength, lead] = row.split(',') as [string, string, string, string, string, string];
    return {
        iso2,
        dialCode,
        priority: +priority,
        nationalPrefix,
        maxLength: +maxLength,
        leadingDigits: lead ? new RegExp(`^(?:${lead})`) : null,
    };
});

const byIso = new Map(COUNTRIES.map((c) => [c.iso2, c]));
const byDial = new Map<string, CountryData[]>();
for (const c of COUNTRIES) {
    const list = byDial.get(c.dialCode) ?? [];
    list.push(c);
    byDial.set(c.dialCode, list);
}
for (const list of byDial.values()) list.sort((a, b) => a.priority - b.priority);

export const getCountry = (iso2: string | null | undefined): CountryData | undefined =>
    iso2 ? byIso.get(iso2.toLowerCase()) : undefined;

export const countriesForDialCode = (dialCode: string): CountryData[] => byDial.get(dialCode) ?? [];

/** Longest calling code (1-3 digits) that prefixes `digits`, or null. */
export function matchDialCode(digits: string): string | null {
    for (let len = Math.min(3, digits.length); len > 0; len--) {
        const code = digits.slice(0, len);
        if (byDial.has(code)) return code;
    }
    return null;
}

/**
 * Pick the country for an international number (digits after "+"), without the
 * engine. Keeps `current` when it still fits, so typing +1 with Canada selected
 * does not jump to the US. Returns null when no calling code matches yet.
 */
export function detectCountry(digits: string, current: string | null, allowed?: (iso2: string) => boolean): CountryData | null {
    const dial = matchDialCode(digits);
    if (!dial) return null;
    const national = digits.slice(dial.length);
    const list = countriesForDialCode(dial).filter((c) => !allowed || allowed(c.iso2));
    if (!list.length) return null;
    const byLead = list.find((c) => c.leadingDigits && national.length > 0 && c.leadingDigits.test(national));
    if (byLead) return byLead;
    const cur = list.find((c) => c.iso2 === current);
    // Current country keeps the number while its leading digits are still unknown or match.
    if (cur && (!cur.leadingDigits || national.length < 3)) return cur;
    return list.find((c) => !c.leadingDigits) ?? list[0] ?? null;
}
