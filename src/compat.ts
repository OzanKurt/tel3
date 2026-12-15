/**
 * intl-tel-input compatibility layer. `intlTelInput(input, options)` takes the
 * intl-tel-input option names (v17 to v29), returns an object with its method
 * names, and fires its DOM events ("countrychange", "open:countryselector" /
 * "close:countryselector" and the older "...:countrydropdown"). It always uses
 * tel3's own engine: intl-tel-input's utils.js is not compatible and is never
 * loaded.
 *
 * Return values follow v29: `getNumberType()` and `getValidationError()` give
 * strings such as "MOBILE" or "TOO_SHORT" (compare with `intlTelInput.NUMBER_TYPE`
 * etc.). Code written for v17 to v24 compared numbers from `intlTelInputUtils`;
 * those numeric tables stay available as `intlTelInput.utils`, and
 * `getNumber()` accepts both the numeric and the string format.
 *
 *   import intlTelInput from '@ozankurt/tel3/compat';
 *   const iti = intlTelInput(input, { initialCountry: 'auto', separateDialCode: true });
 */
import { Tel3, loadUtils } from './core/Tel3';
import { COUNTRIES } from './data/countries';
import { countryName } from './data/names';
import type { NumberFormat, NumberType, Tel3Options, Locale } from './types';

type AnyOptions = Record<string, unknown>;

/** Numeric tables of intl-tel-input v17 to v24 (`intlTelInputUtils`). */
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

const keyed = <T extends string>(keys: readonly T[]): Readonly<{ [K in T]: K }> => Object.freeze(Object.fromEntries(keys.map((k) => [k, k]))) as { [K in T]: K };
/** v29 string constants. */
export const NUMBER_FORMAT = keyed(['E164', 'INTERNATIONAL', 'NATIONAL', 'RFC3966'] as const);
export const NUMBER_TYPE = keyed(Object.keys(numberType) as Array<keyof typeof numberType>);
export const VALIDATION_ERROR = keyed(Object.keys(validationError) as Array<keyof typeof validationError>);
export const PLACEHOLDER_POLICY = keyed(['AGGRESSIVE', 'POLITE', 'OFF'] as const);
export const COUNTRY_SELECTOR_MODE = keyed(['OFF', 'DROPDOWN', 'FULLSCREEN', 'AUTO'] as const);

export type ItiValidationError = keyof typeof validationError;

const FORMAT_BY_NUM = Object.fromEntries(Object.entries(numberFormat).map(([k, v]) => [v, k])) as Record<number, NumberFormat>;

/** Translate intl-tel-input options into tel3 options. Exported for tests and gradual migration. */
export function mapOptions(o: AnyOptions): Tel3Options {
    const out: Tel3Options = {};
    const set = <K extends keyof Tel3Options>(k: K, v: unknown): void => {
        // null is intl-tel-input's "not set" (v29 defaults onlyCountries etc. to null).
        if (v !== undefined && v !== null) out[k] = v as Tel3Options[K];
    };
    for (const k of ['initialCountry', 'onlyCountries', 'excludeCountries', 'countryOrder', 'preferredCountries', 'separateDialCode', 'allowDropdown', 'countrySearch', 'dropdownParent', 'formatAsYouType', 'strictMode', 'allowPhonewords', 'allowedNumberTypes', 'countryNameLocale', 'countryNameOverrides', 'containerClass'] as const) {
        set(k, o[k]);
    }
    // Older names.
    set('separateDialCode', o.showSelectedDialCode);
    set('dropdownParent', o.dropdownContainer);
    set('containerClass', o.customContainer);
    set('allowedNumberTypes', o.validationNumberTypes);
    if (o.localizedCountries) out.countryNameOverrides = { ...(o.localizedCountries as Record<string, string>), ...out.countryNameOverrides };

    set('allowExtensions', o.allowNumberExtensions);
    set('geoIpLookup', o.initialCountryLookup ?? o.geoIpLookup);
    // v29: an empty initialCountry with a lookup means "look it up".
    if (!out.initialCountry && out.geoIpLookup) out.initialCountry = 'auto';
    const policy = (o.placeholderNumberPolicy ?? o.autoPlaceholder) as string | undefined;
    if (policy) set('autoPlaceholder', policy.toLowerCase());
    if (o.showFlags === false) out.flags = 'none';
    const mode = (o.countrySelectorMode as string | undefined)?.toLowerCase();
    if (mode === 'off') out.allowDropdown = false;
    else if (mode === 'fullscreen' || mode === 'dropdown' || mode === 'auto') out.countrySelectorMode = mode;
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
    const t = (o.uiTranslations ?? o.i18n) as Record<string, unknown> | undefined;
    if (t) {
        const str = (k: string): string | undefined => (typeof t[k] === 'string' ? (t[k] as string) : undefined);
        const i18n: Partial<Locale> = {};
        const put = <K extends keyof Locale>(k: K, v: Locale[K] | undefined): void => {
            if (v !== undefined) i18n[k] = v;
        };
        put('searchPlaceholder', str('searchPlaceholder'));
        put('noCountrySelected', str('noCountrySelected'));
        put('countryListLabel', str('countryListAriaLabel'));
        put('noResults', str('searchEmptyState') ?? str('zeroSearchResults'));
        put('oneResult', str('oneSearchResult'));
        put('closeLabel', str('closeCountrySelectorAriaLabel'));
        if (typeof t.searchSummaryAria === 'function') i18n.results = t.searchSummaryAria as (n: number) => string;
        else if (str('multipleSearchResults')) i18n.results = str('multipleSearchResults')!.replace('${count}', '{count}');
        const label = str('selectedCountryAriaLabel');
        if (label) i18n.selectedCountry = label.replace('${countryName}', '{name}').replace('${dialCode}', '{dialCode}');
        out.i18n = i18n;
        // v29 keeps names in countryNames; older versions put them in i18n directly.
        const names: Record<string, string> = { ...Object.fromEntries(Object.entries(t).filter(([k, v]) => /^[a-z]{2}$/.test(k) && typeof v === 'string')) as Record<string, string>, ...((t.countryNames as Record<string, string>) ?? {}) };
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
        this.tel3 = new Tel3(input, mapOptions({ ...intlTelInput.defaults, ...options }));
        const fire = (...names: string[]): void => {
            const view = input.ownerDocument.defaultView;
            if (view) for (const n of names) input.dispatchEvent(new view.CustomEvent(n, { bubbles: true }));
        };
        this.tel3.on('countrychange', () => fire('countrychange'));
        this.tel3.on('open', () => fire('open:countryselector', 'open:countrydropdown'));
        this.tel3.on('close', () => fire('close:countryselector', 'close:countrydropdown'));
        this.tel3.on('destroy', () => instances.delete(input));
        this.promise = this.tel3.ready;
        instances.set(input, this);
    }

    destroy(): void {
        this.tel3.destroy();
    }
    isActive(): boolean {
        return this.tel3.wrapper.classList.contains('tel3--open');
    }
    /** Accepts v29 strings ("NATIONAL") and the older numbers (2). */
    getNumber(format?: number | NumberFormat): string {
        const f = typeof format === 'number' ? FORMAT_BY_NUM[format] : format;
        return this.tel3.getNumber(f ?? 'E164');
    }
    getExtension(): string {
        return this.tel3.getExtension();
    }
    getNumberType(): NumberType | null {
        return this.tel3.getNumberType();
    }
    getSelectedCountry(): { iso2: string; dialCode: string; name: string } | null {
        return this.tel3.getCountry();
    }
    getSelectedCountryData(): { iso2?: string; dialCode?: string; name?: string } {
        return this.tel3.getCountry() ?? {};
    }
    /** v29 semantics: "IS_POSSIBLE" for a number of possible length (valid or not), null while empty or before utils load. */
    getValidationError(): ItiValidationError | null {
        if (!this.tel3.input.value.trim() || this.tel3.isPossible() === null) return null;
        if (this.tel3.isPossible()) return 'IS_POSSIBLE';
        const e = this.tel3.getValidationError();
        return e === 'TOO_SHORT' || e === 'TOO_LONG' || e === 'INVALID_LENGTH' ? e : 'INVALID_COUNTRY_CODE';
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

type CountryInfo = { iso2: string; dialCode: string; name: string };

export interface IntlTelInputStatic {
    (input: HTMLInputElement, options?: AnyOptions): Iti;
    /** Options merged under every new instance's own options. */
    defaults: AnyOptions;
    getInstance(input: HTMLInputElement): Iti | null;
    getCountryData(): CountryInfo[];
    getAllCountries(): CountryInfo[];
    /** Loads tel3's engine; the argument is ignored (intl-tel-input's utils.js is not compatible). */
    loadUtils(loader?: unknown): Promise<unknown>;
    attachUtils(loader?: unknown): Promise<boolean>;
    instances: Map<HTMLInputElement, Iti>;
    utils: { numberFormat: typeof numberFormat; numberType: typeof numberType; validationError: typeof validationError };
    NUMBER_FORMAT: typeof NUMBER_FORMAT;
    NUMBER_TYPE: typeof NUMBER_TYPE;
    VALIDATION_ERROR: typeof VALIDATION_ERROR;
    PLACEHOLDER_POLICY: typeof PLACEHOLDER_POLICY;
    COUNTRY_SELECTOR_MODE: typeof COUNTRY_SELECTOR_MODE;
}

const intlTelInput = ((input: HTMLInputElement, options?: AnyOptions) => instances.get(input) ?? new Iti(input, options)) as IntlTelInputStatic;
intlTelInput.defaults = {};
intlTelInput.getInstance = (input) => instances.get(input) ?? null;
intlTelInput.getCountryData = () => COUNTRIES.map((c) => countryData(c.iso2));
intlTelInput.getAllCountries = intlTelInput.getCountryData;
intlTelInput.loadUtils = () => loadUtils(() => import('./utils'));
intlTelInput.attachUtils = () => intlTelInput.loadUtils().then(() => true);
intlTelInput.instances = instances;
intlTelInput.utils = { numberFormat, numberType, validationError };
Object.assign(intlTelInput, { NUMBER_FORMAT, NUMBER_TYPE, VALIDATION_ERROR, PLACEHOLDER_POLICY, COUNTRY_SELECTOR_MODE });

export { intlTelInput };
export default intlTelInput;
