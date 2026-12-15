/**
 * intl-tel-input compatibility layer. `intlTelInput(input, options)` takes the
 * intl-tel-input option names (v17 to v29), returns an object with its method
 * names and numeric enums, and fires its DOM events ("countrychange",
 * "open:countrydropdown", "close:countrydropdown"). It always uses tel3's own
 * engine: intl-tel-input's utils.js is not compatible and is never loaded.
 *
 *   import intlTelInput from '@ozankurt/tel3/compat';
 *   const iti = intlTelInput(input, { initialCountry: 'auto', separateDialCode: true });
 */
import { Tel3, loadUtils, getEngine } from './core/Tel3';
import { COUNTRIES } from './data/countries';
import { countryName } from './data/names';
import type { NumberFormat, NumberType, Tel3Options, ValidationError, Locale } from './types';

type AnyOptions = Record<string, unknown>;

export const numberFormat = { E164: 0, INTERNATIONAL: 1, NATIONAL: 2, RFC3966: 3 } as const;
export const numberType = {
    FIXED_LINE: 0,
    MOBILE: 1,
    FIXED_LINE_OR_MOBILE: 2,
    TOLL_FREE: 3,
    PREMIUM_RATE: 4,
    SHARED_COST: 5,
    VOIP: 6,
    PERSONAL_NUMBER: 7,
    PAGER: 8,
    UAN: 9,
    VOICEMAIL: 10,
    UNKNOWN: -1,
} as const;
export const validationError = { IS_POSSIBLE: 0, INVALID_COUNTRY_CODE: 1, TOO_SHORT: 2, TOO_LONG: 3, IS_POSSIBLE_LOCAL_ONLY: 4, INVALID_LENGTH: 5 } as const;

const FORMAT_BY_NUM = Object.fromEntries(Object.entries(numberFormat).map(([k, v]) => [v, k])) as Record<number, NumberFormat>;
const ERROR_TO_NUM: Record<ValidationError, number> = { INVALID_COUNTRY: 1, NOT_A_NUMBER: 1, TOO_SHORT: 2, TOO_LONG: 3, INVALID_LENGTH: 5, INVALID: 5 };

/** Translate intl-tel-input options into tel3 options. Exported for tests and gradual migration. */
export function mapOptions(o: AnyOptions): Tel3Options {
    const out: Tel3Options = {};
    const set = <K extends keyof Tel3Options>(k: K, v: unknown): void => {
        if (v !== undefined) out[k] = v as Tel3Options[K];
    };
    for (const k of ['initialCountry', 'onlyCountries', 'excludeCountries', 'countryOrder', 'preferredCountries', 'separateDialCode', 'allowDropdown', 'countrySearch', 'dropdownParent', 'formatAsYouType', 'strictMode', 'allowPhonewords', 'allowedNumberTypes', 'countryNameLocale', 'countryNameOverrides', 'containerClass'] as const) {
        set(k, o[k]);
    }
    set('allowExtensions', o.allowNumberExtensions);
    set('geoIpLookup', o.initialCountryLookup ?? o.geoIpLookup);
    set('autoPlaceholder', o.placeholderNumberPolicy ?? o.autoPlaceholder);
    if (o.showFlags === false) out.flags = 'none';
    const mode = o.countrySelectorMode;
    if (mode === 'fullscreen' || mode === 'dropdown') out.countrySelectorMode = mode;
    if (o.useFullscreenPopup !== undefined) out.countrySelectorMode = o.useFullscreenPopup ? 'fullscreen' : 'dropdown';
    const display = (o.numberDisplayFormat as string | undefined)?.toLowerCase();
    if (display === 'national' || display === 'international') out.displayFormat = display;
    if (o.nationalMode === false) out.displayFormat = 'international';
    if (typeof o.hiddenInputs === 'function') out.hiddenInputs = o.hiddenInputs as Tel3Options['hiddenInputs'];
    else if (typeof o.hiddenInput === 'function') out.hiddenInputs = o.hiddenInput as Tel3Options['hiddenInputs'];
    else if (typeof o.hiddenInput === 'string') out.hiddenInputs = { phone: o.hiddenInput };
    if (typeof o.customPlaceholder === 'function') {
        const fn = o.customPlaceholder as (ex: string, data: { iso2: string; dialCode: string; name: string }) => string;
        out.customPlaceholder = (ex, iso2) => fn(ex, countryData(iso2, out.countryNameLocale));
    }
    const t = (o.uiTranslations ?? o.i18n) as Record<string, string> | undefined;
    if (t) {
        const i18n: Partial<Locale> = {};
        if (t.searchPlaceholder) i18n.searchPlaceholder = t.searchPlaceholder;
        if (t.noCountrySelected) i18n.noCountrySelected = t.noCountrySelected;
        if (t.countryListAriaLabel) i18n.countryListLabel = t.countryListAriaLabel;
        if (t.zeroSearchResults) i18n.noResults = t.zeroSearchResults;
        if (t.oneSearchResult) i18n.oneResult = t.oneSearchResult;
        if (t.multipleSearchResults) i18n.results = t.multipleSearchResults.replace('${count}', '{count}');
        if (t.selectedCountryAriaLabel) i18n.selectedCountry = t.selectedCountryAriaLabel.replace('${countryName}', '{name}').replace('${dialCode}', '{dialCode}');
        out.i18n = i18n;
        // Older versions put country names in i18n too.
        const names = Object.fromEntries(Object.entries(t).filter(([k]) => /^[a-z]{2}$/.test(k)));
        if (Object.keys(names).length) out.countryNameOverrides = { ...names, ...out.countryNameOverrides };
    }
    out.loadUtils = () => import('./utils');
    return out;
}

function countryData(iso2: string, locale?: string): { iso2: string; dialCode: string; name: string } {
    const c = COUNTRIES.find((x) => x.iso2 === iso2);
    return { iso2, dialCode: c?.dialCode ?? '', name: countryName(iso2, locale ?? 'en') };
}

const instances = new Map<HTMLInputElement, Iti>();

export class Iti {
    readonly tel3: Tel3;
    /** Resolves when utils and the auto country have loaded (intl-tel-input's `promise`). */
    readonly promise: Promise<void>;

    constructor(input: HTMLInputElement, options: AnyOptions = {}) {
        this.tel3 = new Tel3(input, mapOptions(options));
        const fire = (name: string): void => void input.dispatchEvent(new CustomEvent(name, { bubbles: true }));
        this.tel3.on('countrychange', () => fire('countrychange'));
        this.tel3.on('open', () => fire('open:countrydropdown'));
        this.tel3.on('close', () => fire('close:countrydropdown'));
        this.promise = this.tel3.ready.then(() => {
            const cb = getEngine() ? options.handleUtilsLoaded : options.handleUtilsFailure;
            if (typeof cb === 'function') (cb as () => void)();
        });
        instances.set(input, this);
    }

    destroy(): void {
        instances.delete(this.tel3.input);
        this.tel3.destroy();
    }
    getNumber(format?: number): string {
        return this.tel3.getNumber(format === undefined ? 'E164' : FORMAT_BY_NUM[format] ?? 'E164');
    }
    getExtension(): string {
        return this.tel3.getExtension();
    }
    getNumberType(): number {
        const t: NumberType | null = this.tel3.getNumberType();
        return t ? numberType[t] : numberType.UNKNOWN;
    }
    getSelectedCountry(): { iso2: string; dialCode: string; name: string } | null {
        return this.tel3.getCountry();
    }
    getSelectedCountryData(): { iso2?: string; dialCode?: string; name?: string } {
        return this.tel3.getCountry() ?? {};
    }
    getValidationError(): number {
        const e = this.tel3.getValidationError();
        return e ? ERROR_TO_NUM[e] : validationError.IS_POSSIBLE;
    }
    isValidNumber(): boolean | null {
        return this.tel3.isValid();
    }
    isValidNumberPrecise(): boolean | null {
        return this.tel3.isValid();
    }
    isPossibleNumber(): boolean | null {
        return this.tel3.isPossible();
    }
    setCountry(iso2: string): void {
        this.tel3.setCountry(iso2);
    }
    setSelectedCountry(iso2: string): void {
        this.tel3.setCountry(iso2);
    }
    setNumber(number: string): void {
        this.tel3.setNumber(number);
    }
    /** Placeholders are mobile examples only in tel3; kept as a no-op for compatibility. */
    setPlaceholderNumberType(_type: string): void {}
    setDisabled(disabled: boolean): void {
        this.tel3.setDisabled(disabled);
    }
    setReadonly(readonly: boolean): void {
        this.tel3.setReadonly(readonly);
    }
    openCountrySelector(): void {
        this.tel3.open();
    }
    closeCountrySelector(): void {
        this.tel3.close();
    }
    openDropdown(): void {
        this.tel3.open();
    }
    closeDropdown(): void {
        this.tel3.close();
    }
}

export interface IntlTelInputStatic {
    (input: HTMLInputElement, options?: AnyOptions): Iti;
    getInstance(input: HTMLInputElement): Iti | null;
    getCountryData(): Array<{ iso2: string; dialCode: string; name: string }>;
    loadUtils(loader?: string | (() => Promise<unknown>)): Promise<unknown>;
    instances: Map<HTMLInputElement, Iti>;
    utils: { numberFormat: typeof numberFormat; numberType: typeof numberType; validationError: typeof validationError };
}

const intlTelInput = ((input: HTMLInputElement, options?: AnyOptions) => instances.get(input) ?? new Iti(input, options)) as IntlTelInputStatic;
intlTelInput.getInstance = (input) => instances.get(input) ?? null;
intlTelInput.getCountryData = () => COUNTRIES.map((c) => countryData(c.iso2));
intlTelInput.loadUtils = () => loadUtils(() => import('./utils'));
intlTelInput.instances = instances;
intlTelInput.utils = { numberFormat, numberType, validationError };

export { intlTelInput };
export default intlTelInput;
