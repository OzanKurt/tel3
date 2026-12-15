import { AsYouType, getExampleNumber, parsePhoneNumberFromString, validatePhoneNumberLength } from 'libphonenumber-js/core';
import type { CountryCode, Examples, MetadataJson } from 'libphonenumber-js/core';
import type { Analysis, Engine, NumberType } from './types';

const upper = (iso2: string | null): CountryCode | undefined => (iso2 ? (iso2.toUpperCase() as CountryCode) : undefined);

/** Build an {@link Engine} over a libphonenumber-js metadata set. */
export function createEngine(metadata: MetadataJson, examples: Examples, precise: boolean): Engine {
    return {
        precise,
        analyze(input, iso2): Analysis {
            const opts = { defaultCountry: upper(iso2), extract: false } as const;
            const n = parsePhoneNumberFromString(input, opts, metadata);
            const lengthError = validatePhoneNumberLength(input, opts, metadata) ?? null;
            const valid = !!n?.isValid();
            return {
                country: n?.country?.toLowerCase() ?? null,
                e164: n?.number ?? null,
                national: n?.formatNational() ?? null,
                international: n?.formatInternational() ?? null,
                rfc3966: n?.getURI() ?? null,
                extension: n?.ext ?? null,
                possible: !!n?.isPossible(),
                valid,
                error: valid ? null : n ? lengthError ?? 'INVALID' : lengthError ?? 'NOT_A_NUMBER',
                type: precise && n ? ((n.getType() as NumberType | undefined) ?? null) : null,
            };
        },
        asYouType(input, iso2) {
            const ayt = new AsYouType(upper(iso2), metadata);
            const text = ayt.input(input);
            return { text, country: ayt.getCountry()?.toLowerCase() ?? null, // getNationalNumber() exists at runtime but is missing from the typings.
            nationalNumber: (ayt as unknown as { getNationalNumber(): string }).getNationalNumber() };
        },
        example(iso2, format) {
            const n = getExampleNumber(iso2.toUpperCase() as CountryCode, examples, metadata);
            if (!n) return '';
            return format === 'NATIONAL' ? n.formatNational() : n.formatInternational();
        },
    };
}
