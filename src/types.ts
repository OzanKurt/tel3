import type { Engine, NumberFormat, NumberType, ValidationError } from './engine/types';
import type { FlagMode } from './flags';
import type { Locale } from './i18n/types';
import type { DropdownParent } from './render/position';

export type { Engine, NumberFormat, NumberType, ValidationError, FlagMode, Locale, DropdownParent };

export type UtilsLoader = () => Promise<Engine | { default: Engine }>;
export type GeoIpLookup = (() => Promise<string | null | undefined>) | ((success: (iso2: string) => void, failure: () => void) => void);

export interface Tel3Options {
    /** ISO2 to start with, `"auto"` (locale guess, then geoIpLookup), or "" for none. Default "auto". */
    initialCountry?: string;
    /** Resolve the visitor's country (e.g. from an IP API). Called once per page. */
    geoIpLookup?: GeoIpLookup;
    /** Only show these countries. */
    onlyCountries?: string[];
    /** Hide these countries. */
    excludeCountries?: string[];
    /** Pinned at the top of the list, above a divider. */
    preferredCountries?: string[];
    /** Sort these first in the main list, in this order. */
    countryOrder?: string[];
    /** Show the dial code beside the flag instead of inside the input. */
    separateDialCode?: boolean;
    /** Let the user change country. Default true. */
    allowDropdown?: boolean;
    /** Show the search box in the dropdown. Default true. */
    countrySearch?: boolean;
    /** `"auto"` uses a fullscreen picker on narrow screens. Default "auto". */
    countrySelectorMode?: 'auto' | 'dropdown' | 'fullscreen';
    /** Media query for "auto" fullscreen. Default "(max-width: 500px)". */
    fullscreenQuery?: string;
    /** Where the dropdown lives. "auto" portals into a modal ancestor. Default "auto". */
    dropdownParent?: DropdownParent;
    /** Flag rendering. Default "svg". */
    flags?: FlagMode;
    /** Image URL template for `flags: "url"`, e.g. "/vendor/tel3/flags/{iso2}.svg" (files ship in dist/flags); `{iso2}` / `{ISO2}` are replaced. */
    flagUrl?: string;
    /** Format while typing (needs the engine). Default true. */
    formatAsYouType?: boolean;
    /** Reformat on blur: keep the user's style, or force national / international. Default "auto". */
    displayFormat?: 'auto' | 'national' | 'international';
    /** Ignore characters that cannot be part of a number and cap the length. Default false. */
    strictMode?: boolean;
    /** Accept extensions ("ext. 123") in strict mode and validation. Default true. */
    allowExtensions?: boolean;
    /** Accept letters (1-800-FLOWERS) in strict mode; they map to keypad digits. Default false. */
    allowPhonewords?: boolean;
    /** Treat a leading "00" as "+". Default true. */
    internationalPrefix00?: boolean;
    /** Placeholder from an example number. "polite" keeps an existing placeholder. Default "polite". */
    autoPlaceholder?: 'polite' | 'aggressive' | 'off';
    /** Change the example placeholder. */
    customPlaceholder?: (example: string, iso2: string) => string;
    /** Valid only when the number type is one of these (needs utils-max). */
    allowedNumberTypes?: NumberType[] | null;
    /** Write validation errors to the input's validity so forms refuse invalid numbers. Default false. */
    nativeValidation?: boolean;
    /** When to toggle aria-invalid: on blur, on every input, or never. Default "blur". */
    validateOn?: 'blur' | 'input' | 'off';
    /** Hidden inputs kept in sync for plain form posts. */
    hiddenInputs?: { phone?: string; country?: string } | ((inputName: string) => { phone?: string; country?: string });
    /** Lazily load the engine, e.g. `() => import('@ozankurt/tel3/utils')`. */
    loadUtils?: UtilsLoader;
    /** Locale for country names (Intl.DisplayNames). Default: document lang, then browser. */
    countryNameLocale?: string;
    /** Rename countries, e.g. `{ tr: "Türkiye" }`. */
    countryNameOverrides?: Record<string, string>;
    /** UI strings; merged over the global locale. */
    i18n?: Partial<Locale>;
    /** Extra class on the wrapper. */
    containerClass?: string;
    /** Theme class suffix: `tel3--theme-{name}`. */
    theme?: string;
}

export type Tel3Config = Required<Omit<Tel3Options, 'geoIpLookup' | 'loadUtils' | 'customPlaceholder' | 'hiddenInputs' | 'i18n' | 'countryNameLocale' | 'theme' | 'allowedNumberTypes'>> &
    Pick<Tel3Options, 'geoIpLookup' | 'loadUtils' | 'customPlaceholder' | 'hiddenInputs' | 'i18n' | 'countryNameLocale' | 'theme' | 'allowedNumberTypes'>;

export interface SelectedCountry {
    iso2: string;
    dialCode: string;
    name: string;
}

export interface Tel3Events {
    countrychange: { country: SelectedCountry | null };
    input: { number: string | null; valid: boolean | null };
    validate: { valid: boolean | null; error: ValidationError | null };
    open: undefined;
    close: undefined;
    ready: undefined;
    destroy: undefined;
}
