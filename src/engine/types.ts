export type NumberType =
    | 'FIXED_LINE'
    | 'MOBILE'
    | 'FIXED_LINE_OR_MOBILE'
    | 'TOLL_FREE'
    | 'PREMIUM_RATE'
    | 'SHARED_COST'
    | 'VOIP'
    | 'PERSONAL_NUMBER'
    | 'PAGER'
    | 'UAN'
    | 'VOICEMAIL';

export type ValidationError = 'INVALID_COUNTRY' | 'NOT_A_NUMBER' | 'TOO_SHORT' | 'TOO_LONG' | 'INVALID_LENGTH' | 'INVALID';

export type NumberFormat = 'E164' | 'INTERNATIONAL' | 'NATIONAL' | 'RFC3966';

export interface Analysis {
    /** Lowercase ISO2 the number belongs to, when determinable. */
    country: string | null;
    /** E.164 form, when the input parses. */
    e164: string | null;
    national: string | null;
    international: string | null;
    rfc3966: string | null;
    extension: string | null;
    possible: boolean;
    valid: boolean;
    error: ValidationError | null;
    /** Number type; null without max metadata or when unknown. */
    type: NumberType | null;
}

/** What core needs from a phone engine. `@ozankurt/tel3/utils` provides one. */
export interface Engine {
    /** True when built on max metadata (precise validation, number types). */
    readonly precise: boolean;
    analyze(input: string, iso2: string | null): Analysis;
    /** As-you-type formatting; `country` is the country the formatter settled on, `nationalNumber` the digits without trunk prefix. */
    asYouType(input: string, iso2: string | null): { text: string; country: string | null; nationalNumber: string };
    /** Example number for a placeholder, or "" when none is known. */
    example(iso2: string, format: 'NATIONAL' | 'INTERNATIONAL'): string;
}
