import { COUNTRIES, detectCountry, getCountry, matchDialCode } from '../data/countries';
import type { CountryData } from '../data/countries';
import { countryName, fold, guessCountryFromLocale } from '../data/names';
import type { Analysis, Engine, NumberFormat, NumberType, ValidationError } from '../engine/types';
import { paintFlag } from '../flags';
import { resolveLocale } from '../i18n/registry';
import type { Locale } from '../i18n/types';
import { placeDropdown, resetDropdown, resolveDropdownParent, computeFlip } from '../render/position';
import type { SelectedCountry, Tel3Config, Tel3Events, Tel3Options, UtilsLoader } from '../types';
import { Emitter } from './emitter';

export const DEFAULTS: Tel3Config = {
    initialCountry: 'auto',
    onlyCountries: [],
    excludeCountries: [],
    preferredCountries: [],
    countryOrder: [],
    separateDialCode: false,
    allowDropdown: true,
    countrySearch: true,
    countrySelectorMode: 'auto',
    fullscreenQuery: '(max-width: 500px)',
    dropdownParent: 'auto',
    flags: 'svg',
    flagUrl: '',
    formatAsYouType: true,
    displayFormat: 'auto',
    strictMode: false,
    allowExtensions: true,
    allowPhonewords: false,
    internationalPrefix00: true,
    autoPlaceholder: 'polite',
    nativeValidation: false,
    validateOn: 'blur',
    containerClass: '',
    countryNameOverrides: {},
};

// ---------------------------------------------------------------------------
// Engine: one per page, shared by every instance.
// ---------------------------------------------------------------------------

let engine: Engine | null = null;
let enginePromise: Promise<Engine> | null = null;
const engineWaiters = new Set<() => void>();

/** Provide the engine directly (e.g. `setEngine(utils)` after a static import). */
export function setEngine(e: Engine): void {
    engine = e;
    enginePromise = Promise.resolve(e);
    engineWaiters.forEach((fn) => fn());
    engineWaiters.clear();
}

/** Load the engine once; later calls reuse the same promise. */
export function loadUtils(loader: UtilsLoader): Promise<Engine> {
    if (!enginePromise) {
        enginePromise = loader().then(
            async (m) => {
                // Unwrap up to two module layers: the script-tag alias default-exports a dynamic import.
                let e: unknown = m;
                for (let i = 0; i < 2 && e && typeof e === 'object' && 'default' in e; i++) e = await (e as { default: unknown }).default;
                setEngine(e as Engine);
                return e as Engine;
            },
            (err: unknown) => {
                enginePromise = null;
                throw err;
            },
        );
    }
    return enginePromise;
}

export const getEngine = (): Engine | null => engine;

let geoPromise: Promise<string | null> | null = null;
function lookupGeo(fn: NonNullable<Tel3Options['geoIpLookup']>): Promise<string | null> {
    geoPromise ??= new Promise<string | null>((resolve) => {
        try {
            const r = (fn as (s: (v: string) => void, f: () => void) => unknown)(
                (iso2) => resolve(iso2 || null),
                () => resolve(null),
            );
            if (r && typeof (r as Promise<unknown>).then === 'function') {
                (r as Promise<string | null | undefined>).then((v) => resolve(v || null), () => resolve(null));
            }
        } catch {
            resolve(null);
        }
    }).then((v) => {
        // A failed lookup is not cached, so a later instance can retry.
        if (!v) geoPromise = null;
        return v ? v.toLowerCase() : null;
    });
    return geoPromise;
}

// ---------------------------------------------------------------------------
// Small string helpers.
// ---------------------------------------------------------------------------

const KEYPAD: Record<string, string> = {};
'abc def ghi jkl mno pqrs tuv wxyz'.split(' ').forEach((g, i) => [...g].forEach((ch) => (KEYPAD[ch] = String(i + 2))));
const keypad = (s: string): string => s.replace(/[a-z]/gi, (ch) => KEYPAD[ch.toLowerCase()] ?? ch);
const digitsOf = (s: string): string => s.replace(/\D/g, '');
const EXT_RE = /(?:;ext=|\s*(?:ext\.?|extension|x|#)\s*)\d*$/i;
/** Arabic-Indic, Persian and fullwidth digits (and fullwidth "+") to ASCII, one char for one. */
const toAscii = (s: string): string =>
    s.replace(/[\u0660-\u0669\u06f0-\u06f9\uff10-\uff19\uff0b]/g, (ch) => {
        const c = ch.charCodeAt(0);
        return c === 0xff0b ? '+' : String(c - (c >= 0xff10 ? 0xff10 : c >= 0x6f0 ? 0x6f0 : 0x660));
    });
/** Drop undefined/null so they never overwrite a default. */
const defined = <T extends object>(o: T): Partial<T> => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)) as Partial<T>;
/** "pt_BR" -> "pt-BR"; anything Intl rejects -> "en". */
function safeLocale(tag: string): string {
    try {
        return Intl.getCanonicalLocales(tag.replace(/_/g, '-'))[0] ?? 'en';
    } catch {
        return 'en';
    }
}
let warnedTypes = false;

let uid = 0;

type Entry = { c: CountryData; name: string; key: string; el?: HTMLLIElement };

export class Tel3 {
    static defaults: Tel3Config = DEFAULTS;

    readonly input: HTMLInputElement;
    readonly wrapper: HTMLDivElement;
    /** Resolves once the engine (if requested) and the auto country have settled. */
    readonly ready: Promise<void>;

    private cfg: Tel3Config;
    private locale: Locale;
    private nameLocale: string;
    private emitter = new Emitter();
    private id = `tel3-${++uid}`;
    private country: CountryData | null = null;
    private initialIso: string | null = null;
    private entries: Entry[];
    private allowed: Set<string>;
    private button: HTMLButtonElement | null = null;
    private flagEl: HTMLSpanElement | null = null;
    private dialEl: HTMLSpanElement | null = null;
    private dropdown: HTMLDivElement | null = null;
    private search: HTMLInputElement | null = null;
    private list: HTMLUListElement | null = null;
    private live: HTMLDivElement | null = null;
    private active: HTMLLIElement | null = null;
    private shown: HTMLLIElement[] = [];
    private observer: IntersectionObserver | null = null;
    private portal: HTMLElement | null = null;
    private isOpen = false;
    private destroyed = false;
    private touched = false;
    private lastValue = '';
    private origPlaceholder: string | null;
    private hidden: { phone?: HTMLInputElement; country?: HTMLInputElement } = {};
    private cleanups: Array<() => void> = [];
    private openCleanups: Array<() => void> = [];
    private typeBuffer = '';
    private typeTimer = 0;
    private status: HTMLSpanElement | null = null;
    private emptyEl: HTMLDivElement | null = null;
    private added: string[] = [];

    constructor(input: HTMLInputElement, options: Tel3Options = {}) {
        this.input = input;
        this.cfg = { ...Tel3.defaults, ...defined(options) } as Tel3Config;
        this.locale = resolveLocale(options.i18n);
        this.nameLocale = safeLocale(
            options.countryNameLocale ||
                (typeof document !== 'undefined' && document.documentElement.lang) ||
                (typeof navigator !== 'undefined' && navigator.language) ||
                'en',
        );
        this.origPlaceholder = input.getAttribute('placeholder');

        const only = new Set(this.cfg.onlyCountries.map((s) => s.toLowerCase()));
        const excl = new Set(this.cfg.excludeCountries.map((s) => s.toLowerCase()));
        const order = this.cfg.countryOrder.map((s) => s.toLowerCase());
        const collator = new Intl.Collator(this.nameLocale);
        this.entries = COUNTRIES.filter((c) => (!only.size || only.has(c.iso2)) && !excl.has(c.iso2))
            .map((c) => {
                const name = countryName(c.iso2, this.nameLocale, this.cfg.countryNameOverrides);
                const en = countryName(c.iso2, 'en');
                return { c, name, key: fold(`${name} ${en}`) };
            })
            .sort((a, b) => {
                const ia = order.indexOf(a.c.iso2);
                const ib = order.indexOf(b.c.iso2);
                if (ia !== ib) return ia === -1 ? 1 : ib === -1 ? -1 : ia - ib;
                return collator.compare(a.name, b.name);
            });
        this.allowed = new Set(this.entries.map((e) => e.c.iso2));

        this.wrapper = document.createElement('div');
        this.build();

        // Country: from an existing international value, else the initial option.
        let value = toAscii(input.value.trim());
        if (this.cfg.internationalPrefix00 && value.startsWith('00')) input.value = value = `+${value.slice(2)}`;
        const fromValue = value.startsWith('+') ? detectCountry(digitsOf(value), null, (i) => this.allowed.has(i)) : null;
        const init = this.cfg.initialCountry.toLowerCase();
        let geo: Promise<unknown> | null = null;
        if (fromValue) this.setCountryInternal(fromValue);
        else if (init && init !== 'auto') this.setCountryInternal(this.pick(init));
        else if (init === 'auto') {
            this.setCountryInternal(this.pick(guessCountryFromLocale()));
            if (this.cfg.geoIpLookup) {
                geo = lookupGeo(this.cfg.geoIpLookup).then((iso2) => {
                    const c = this.pick(iso2);
                    if (c && !this.destroyed && !this.touched && !this.input.value.trim().startsWith('+')) {
                        this.setCountry(c.iso2);
                        this.initialIso = c.iso2;
                    }
                });
            }
        }
        this.initialIso = this.country?.iso2 ?? null;
        if (fromValue && this.cfg.separateDialCode) input.value = value.slice(1 + fromValue.dialCode.length).trim();
        this.lastValue = input.value;

        let eng: Promise<unknown> | null = null;
        if (engine) this.onEngine();
        else {
            const waiter = (): void => this.onEngine();
            engineWaiters.add(waiter);
            this.cleanups.push(() => engineWaiters.delete(waiter));
            if (this.cfg.loadUtils) eng = loadUtils(this.cfg.loadUtils).catch(() => undefined);
        }
        this.ready = Promise.all([eng, geo]).then(() => {
            if (!this.destroyed) this.emit('ready', undefined);
        });
        (input as HTMLInputElement & { tel3?: Tel3 }).tel3 = this;
    }

    // -----------------------------------------------------------------------
    // Public API
    // -----------------------------------------------------------------------

    on<K extends keyof Tel3Events>(event: K, handler: (payload: Tel3Events[K]) => void): () => void {
        return this.emitter.on(event, handler as (p: unknown) => void);
    }

    off<K extends keyof Tel3Events>(event: K, handler?: (payload: Tel3Events[K]) => void): void {
        this.emitter.off(event, handler as ((p: unknown) => void) | undefined);
    }

    getCountry(): SelectedCountry | null {
        const c = this.country;
        return c ? { iso2: c.iso2, dialCode: c.dialCode, name: countryName(c.iso2, this.nameLocale, this.cfg.countryNameOverrides) } : null;
    }

    /**
     * Select a country by ISO2 ("" clears, unless the number is international).
     * Rewrites an international value's dial code. A number that belongs to
     * another country with the same dial code (a Canadian number with "us")
     * keeps its own country. Emits "countrychange" once, after the value is set.
     */
    setCountry(iso2: string): void {
        const c = this.pick(iso2);
        const prev = this.country;
        if (c === prev) return;
        const value = toAscii(this.input.value.trim());
        if (!this.cfg.separateDialCode && value.startsWith('+') && c) {
            const digits = digitsOf(value);
            const dial = prev && digits.startsWith(prev.dialCode) ? prev.dialCode : matchDialCode(digits) ?? digits;
            this.input.value = `+${c.dialCode}${digits.slice(dial.length)}`;
        }
        this.setCountryInternal(c);
        this.handleValue(false, prev);
        this.updatePlaceholder();
    }

    /** Set the number; an international number also selects its country. Like a native input, emits no "input". */
    setNumber(number: string): void {
        this.input.value = number;
        this.handleValue(false);
        this.blurFormat();
        this.lastValue = this.input.value;
    }

    /** The number in a format (default E.164), or "" when empty or unparseable. */
    getNumber(format: NumberFormat = 'E164'): string {
        const full = this.fullNumber();
        if (!full) return '';
        if (engine) {
            const a = this.analysis();
            const map: Record<NumberFormat, string | null> = { E164: a.e164, INTERNATIONAL: a.international, NATIONAL: a.national, RFC3966: a.rfc3966 };
            return map[format] ?? '';
        }
        return full.startsWith('+') ? `+${digitsOf(full)}` : '';
    }

    getExtension(): string {
        return engine ? this.analysis().extension ?? '' : '';
    }

    getNumberType(): NumberType | null {
        return engine && this.fullNumber() ? this.analysis().type : null;
    }

    /** null until the engine has loaded. */
    isValid(): boolean | null {
        if (!engine) return null;
        if (!this.fullNumber()) return false;
        const a = this.analysis();
        if (!a.valid) return false;
        // A valid number from a country outside onlyCountries/excludeCountries is not accepted.
        if (a.country && !this.allowed.has(a.country)) return false;
        const types = this.cfg.allowedNumberTypes;
        if (types?.length && !engine.precise && !warnedTypes) {
            warnedTypes = true;
            console.warn('tel3: allowedNumberTypes needs @ozankurt/tel3/utils-max; it is ignored with utils.');
        }
        if (types?.length && engine.precise) {
            const t = a.type;
            return !!t && (types.includes(t) || (t === 'FIXED_LINE_OR_MOBILE' && (types.includes('MOBILE') || types.includes('FIXED_LINE'))));
        }
        return true;
    }

    /** Length-only check; null until the engine has loaded. */
    isPossible(): boolean | null {
        return engine ? !!this.fullNumber() && this.analysis().possible : null;
    }

    getValidationError(): ValidationError | null {
        if (!engine || !this.fullNumber()) return null;
        if (this.isValid()) return null;
        const a = this.analysis();
        if (a.valid && a.country && !this.allowed.has(a.country)) return 'INVALID_COUNTRY';
        return a.error ?? 'INVALID';
    }

    /** Run validation now: updates aria-invalid and native validity, emits "validate". */
    validate(): { valid: boolean | null; error: ValidationError | null } {
        const empty = !this.input.value.trim();
        const valid = empty ? null : this.isValid();
        const error = empty ? null : this.getValidationError();
        if (valid === false) this.input.setAttribute('aria-invalid', 'true');
        else this.input.removeAttribute('aria-invalid');
        this.setValidity(error);
        this.emit('validate', { valid, error });
        return { valid, error };
    }

    private setValidity(error: ValidationError | null): void {
        if (this.cfg.nativeValidation) this.input.setCustomValidity(error ? this.locale.errors[error] : '');
    }

    open(): void {
        if (this.isOpen || !this.button || this.button.disabled || !this.cfg.allowDropdown) return;
        this.ensureDropdown();
        const dd = this.dropdown!;
        const full = this.cfg.countrySelectorMode === 'fullscreen' || (this.cfg.countrySelectorMode === 'auto' && typeof matchMedia === 'function' && matchMedia(this.cfg.fullscreenQuery).matches);
        dd.classList.toggle('tel3__dropdown--fullscreen', full);
        if (full) dd.setAttribute('aria-modal', 'true');
        else dd.removeAttribute('aria-modal');
        const parent = resolveDropdownParent(this.wrapper, this.cfg.dropdownParent);
        // Fullscreen still lives inside a modal ancestor: a body-level overlay loses focus to the modal's focus trap.
        this.portal = full ? (parent ?? resolveDropdownParent(this.wrapper, 'auto') ?? document.body) : parent;
        if (this.portal) this.portal.appendChild(dd);
        if (this.search) this.search.value = '';
        this.filter('');
        dd.hidden = false;
        this.isOpen = true;
        this.wrapper.classList.add('tel3--open');
        this.button.setAttribute('aria-expanded', 'true');
        this.button.setAttribute('aria-controls', dd.id);
        this.search?.setAttribute('aria-expanded', 'true');
        this.place(full);
        this.setActive(this.shown.find((li) => li.dataset.iso2 === this.country?.iso2) ?? this.shown[0] ?? null);
        (this.search ?? this.list)!.focus({ preventScroll: true });

        const onDown = (e: Event): void => {
            const t = e.target as Node;
            // Clicking the phone input closes the picker; only the button and the picker count as inside.
            if (!this.button?.contains(t) && !dd.contains(t)) this.close(false);
        };
        const reposition = (e?: Event): void => {
            // The list's own scrolling needs no layout work.
            if (e?.type === 'scroll' && e.target instanceof Node && dd.contains(e.target)) return;
            const nowFull = this.cfg.countrySelectorMode === 'auto' && typeof matchMedia === 'function' ? matchMedia(this.cfg.fullscreenQuery).matches : full;
            if (nowFull !== full) this.close(false);
            else this.place(full);
        };
        document.addEventListener('pointerdown', onDown, true);
        window.addEventListener('resize', reposition);
        window.addEventListener('scroll', reposition, true);
        let overflow: string | null = null;
        if (full) {
            // The page behind a fullscreen picker must not scroll.
            overflow = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
        }
        this.openCleanups.push(() => {
            document.removeEventListener('pointerdown', onDown, true);
            window.removeEventListener('resize', reposition);
            window.removeEventListener('scroll', reposition, true);
            if (overflow !== null) document.body.style.overflow = overflow;
        });
        this.emit('open', undefined);
    }

    close(focusButton = true): void {
        if (!this.isOpen) return;
        this.isOpen = false;
        const dd = this.dropdown!;
        dd.hidden = true;
        resetDropdown(dd);
        if (this.portal) this.wrapper.appendChild(dd);
        this.portal = null;
        this.wrapper.classList.remove('tel3--open', 'tel3--flip');
        this.button?.setAttribute('aria-expanded', 'false');
        this.button?.removeAttribute('aria-controls');
        this.search?.setAttribute('aria-expanded', 'false');
        this.openCleanups.splice(0).forEach((fn) => fn());
        if (focusButton) this.button?.focus();
        this.emit('close', undefined);
    }

    setDisabled(disabled: boolean): void {
        this.input.disabled = disabled;
        this.syncDisabled();
    }

    setReadonly(readonly: boolean): void {
        this.input.readOnly = readonly;
        this.syncDisabled();
    }

    /**
     * Change options that affect formatting, validation and the placeholder.
     * Structural options (separateDialCode, flags, country lists, allowDropdown,
     * countrySearch, theme) are read once: create a new instance to change them.
     */
    setOptions(options: Partial<Tel3Options>): void {
        Object.assign(this.cfg, defined(options));
        if (options.i18n) this.locale = resolveLocale(options.i18n);
        this.refresh();
    }

    destroy(): void {
        if (this.destroyed) return;
        this.close(false);
        // A separate dial code lives outside the input: hand back the full number.
        const full = this.cfg.separateDialCode ? this.getNumber() : '';
        this.destroyed = true;
        clearTimeout(this.typeTimer);
        this.cleanups.splice(0).forEach((fn) => fn());
        this.observer?.disconnect();
        this.dropdown?.remove();
        this.hidden.phone?.remove();
        this.hidden.country?.remove();
        const input = this.input;
        input.classList.remove('tel3__input');
        input.style.paddingLeft = '';
        input.style.paddingRight = '';
        input.removeAttribute('aria-invalid');
        for (const a of this.added) input.removeAttribute(a);
        if (full) input.value = full;
        if (this.origPlaceholder === null) input.removeAttribute('placeholder');
        else input.setAttribute('placeholder', this.origPlaceholder);
        if (this.cfg.nativeValidation) input.setCustomValidity('');
        // A framework may already have removed the input; never put it back.
        if (this.wrapper.contains(input)) this.wrapper.replaceWith(input);
        else this.wrapper.remove();
        delete (input as HTMLInputElement & { tel3?: Tel3 }).tel3;
        this.emit('destroy', undefined);
        this.emitter.clear();
    }

    // -----------------------------------------------------------------------
    // DOM
    // -----------------------------------------------------------------------

    private build(): void {
        const { input, wrapper, cfg } = this;
        wrapper.className = ['tel3', cfg.separateDialCode && 'tel3--separate', cfg.theme && `tel3--theme-${cfg.theme}`, cfg.containerClass]
            .filter(Boolean)
            .join(' ');
        input.parentNode?.insertBefore(wrapper, input);
        input.classList.add('tel3__input');
        for (const [a, v] of [['autocomplete', 'tel'], ['inputmode', 'tel']] as const) {
            if (input.getAttribute(a)) continue;
            input.setAttribute(a, v);
            this.added.push(a);
        }

        const showFlags = cfg.flags !== 'none';
        if (cfg.allowDropdown || showFlags || cfg.separateDialCode) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tel3__selected';
            if (cfg.allowDropdown) {
                btn.setAttribute('aria-haspopup', 'dialog');
                btn.setAttribute('aria-expanded', 'false');
            }
            this.flagEl = document.createElement('span');
            this.flagEl.className = 'tel3__flag';
            btn.appendChild(this.flagEl);
            if (cfg.separateDialCode) {
                this.dialEl = document.createElement('span');
                this.dialEl.className = 'tel3__dial';
                btn.appendChild(this.dialEl);
            }
            if (cfg.allowDropdown) {
                const arrow = document.createElement('span');
                arrow.className = 'tel3__arrow';
                arrow.setAttribute('aria-hidden', 'true');
                // An SVG chevron (not a border triangle) so forced-colors mode draws it.
                arrow.innerHTML = '<svg viewBox="0 0 10 6" focusable="false"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
                btn.appendChild(arrow);
            } else {
                btn.tabIndex = -1;
                btn.classList.add('tel3__selected--static');
            }
            this.button = btn;
            wrapper.appendChild(btn);
            this.listen(btn, 'click', () => (this.isOpen ? this.close() : this.open()));
            this.listen(btn, 'keydown', (e) => this.onButtonKey(e as KeyboardEvent));
        }
        wrapper.appendChild(input);
        // Announces country changes made by typing or picking, which move no focus.
        this.status = document.createElement('span');
        this.status.className = 'tel3__sr';
        this.status.setAttribute('role', 'status');
        wrapper.appendChild(this.status);

        const hi = cfg.hiddenInputs && (typeof cfg.hiddenInputs === 'function' ? cfg.hiddenInputs(input.name) : cfg.hiddenInputs);
        for (const k of ['phone', 'country'] as const) {
            const name = hi?.[k];
            if (!name) continue;
            const h = document.createElement('input');
            h.type = 'hidden';
            h.name = name;
            // Follow the input into a form it names with form="...".
            const formAttr = input.getAttribute('form');
            if (formAttr) h.setAttribute('form', formAttr);
            wrapper.appendChild(h);
            this.hidden[k] = h;
        }

        this.listen(input, 'beforeinput', (e) => this.onBeforeInput(e as InputEvent));
        this.listen(input, 'input', () => this.handleValue(true));
        this.listen(input, 'blur', () => {
            this.blurFormat();
            if (this.cfg.validateOn !== 'off') this.validate();
        });
        const form = input.form;
        if (form) {
            this.listen(form, 'reset', () =>
                setTimeout(() => {
                    this.touched = false;
                    const prev = this.country;
                    this.setCountryInternal(this.pick(this.initialIso));
                    this.input.removeAttribute('aria-invalid');
                    this.setValidity(null);
                    this.handleValue(false, prev);
                    this.updatePlaceholder();
                }),
            );
        }
        if (typeof MutationObserver !== 'undefined') {
            const mo = new MutationObserver(() => this.syncDisabled());
            mo.observe(input, { attributes: true, attributeFilter: ['disabled', 'readonly'] });
            this.cleanups.push(() => mo.disconnect());
        }
        if (typeof ResizeObserver !== 'undefined' && this.button) {
            // A field set up while hidden (a modal still fading in) measures 0px; re-measure once it shows.
            const ro = new ResizeObserver(() => this.updatePadding());
            ro.observe(this.button);
            this.cleanups.push(() => ro.disconnect());
        }
        this.syncDisabled();
    }

    private ensureDropdown(): void {
        if (this.dropdown) return;
        const dd = document.createElement('div');
        // The theme class rides along so a portaled dropdown keeps the theme tokens.
        dd.className = `tel3__dropdown${this.cfg.theme ? ` tel3--theme-${this.cfg.theme}` : ''}`;
        dd.id = `${this.id}-dropdown`;
        dd.hidden = true;
        dd.setAttribute('role', 'dialog');
        dd.setAttribute('aria-label', this.locale.countryListLabel);

        const head = document.createElement('div');
        head.className = 'tel3__head';
        if (this.cfg.countrySearch) {
            const s = document.createElement('input');
            s.type = 'search';
            s.className = 'tel3__search';
            s.placeholder = this.locale.searchPlaceholder;
            s.autocomplete = 'off';
            s.spellcheck = false;
            s.setAttribute('role', 'combobox');
            s.setAttribute('aria-label', this.locale.searchLabel);
            s.setAttribute('aria-autocomplete', 'list');
            s.setAttribute('aria-controls', `${this.id}-list`);
            s.setAttribute('aria-expanded', 'false');
            this.search = s;
            head.appendChild(s);
            this.listen(s, 'input', () => this.filter(s.value));
            this.listen(s, 'keydown', (e) => this.onListKey(e as KeyboardEvent));
        }
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'tel3__close';
        closeBtn.setAttribute('aria-label', this.locale.closeLabel);
        closeBtn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
        this.listen(closeBtn, 'click', () => this.close());
        head.appendChild(closeBtn);
        dd.appendChild(head);

        const list = document.createElement('ul');
        list.className = 'tel3__list';
        list.id = `${this.id}-list`;
        list.tabIndex = -1;
        list.setAttribute('role', 'listbox');
        list.setAttribute('aria-label', this.locale.countryListLabel);
        this.list = list;
        dd.appendChild(list);
        if (!this.search) this.listen(list, 'keydown', (e) => this.onListKey(e as KeyboardEvent));
        this.listen(list, 'click', (e) => {
            const li = (e.target as Element).closest<HTMLLIElement>('li[data-iso2]');
            if (li) this.choose(li);
        });
        this.listen(list, 'pointermove', (e) => {
            const li = (e.target as Element).closest<HTMLLIElement>('li[data-iso2]');
            if (li && li !== this.active) this.setActive(li, false);
        });

        const empty = document.createElement('div');
        empty.className = 'tel3__empty';
        empty.textContent = this.locale.noResults;
        empty.hidden = true;
        this.emptyEl = empty;
        dd.appendChild(empty);

        const live = document.createElement('div');
        live.className = 'tel3__sr';
        live.setAttribute('role', 'status');
        live.setAttribute('aria-live', 'polite');
        this.live = live;
        dd.appendChild(live);

        if (typeof IntersectionObserver !== 'undefined') {
            this.observer = new IntersectionObserver(
                (records) => {
                    for (const r of records) {
                        if (!r.isIntersecting) continue;
                        const span = r.target as HTMLElement;
                        this.observer!.unobserve(span);
                        paintFlag(span, span.dataset.lazy ?? null, this.cfg.flags, this.cfg.flagUrl);
                    }
                },
                { root: list, rootMargin: '120px 0px' },
            );
        }
        this.dropdown = dd;
        this.wrapper.appendChild(dd);
        this.listen(dd, 'keydown', (ev) => {
            const e = ev as KeyboardEvent;
            if (e.key === 'Escape') {
                e.preventDefault();
                // Keep a surrounding modal from closing too.
                e.stopPropagation();
                this.close();
            } else if (e.key === 'Tab') {
                e.preventDefault();
                if (dd.classList.contains('tel3__dropdown--fullscreen')) {
                    // Fullscreen is modal: Tab cycles between the search box and the close button.
                    const items = [this.search, closeBtn].filter((x): x is HTMLInputElement | HTMLButtonElement => !!x);
                    const i = items.indexOf(document.activeElement as HTMLInputElement);
                    items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus();
                } else {
                    this.close(false);
                    (e.shiftKey ? this.button : this.input)?.focus();
                }
            }
        });
    }

    private item(entry: Entry, preferred: boolean): HTMLLIElement {
        const li = document.createElement('li');
        const { c } = entry;
        li.id = `${this.id}-${preferred ? 'p-' : ''}${c.iso2}`;
        li.className = 'tel3__option';
        li.dataset.iso2 = c.iso2;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        const flag = document.createElement('span');
        flag.className = 'tel3__flag';
        const name = document.createElement('span');
        name.className = 'tel3__name';
        name.textContent = entry.name;
        const dial = document.createElement('span');
        dial.className = 'tel3__option-dial';
        dial.textContent = `+${c.dialCode}`;
        li.append(flag, name, dial);
        if (this.cfg.flags !== 'none') {
            if (this.observer) {
                flag.dataset.lazy = c.iso2;
                this.observer.observe(flag);
            } else paintFlag(flag, c.iso2, this.cfg.flags, this.cfg.flagUrl);
        }
        return li;
    }

    private preferredEls: HTMLLIElement[] | null = null;
    private separator: HTMLLIElement | null = null;

    private filter(query: string): void {
        const list = this.list!;
        let q = fold(query.trim());
        if (q === '+') q = '';
        const qDigits = digitsOf(query);
        let rows: Entry[];
        if (!q) rows = this.entries;
        else {
            const scored: Array<[number, Entry]> = [];
            for (const e of this.entries) {
                let s = -1;
                if (e.c.iso2 === q) s = 0;
                else if (qDigits && qDigits === q.replace(/^\+/, '') && e.c.dialCode.startsWith(qDigits)) s = e.c.dialCode === qDigits ? 1 : 4;
                else if (e.key.startsWith(q)) s = 2;
                else if (e.key.includes(` ${q}`)) s = 3;
                else if (e.key.includes(q)) s = 5;
                if (s >= 0) scored.push([s, e]);
            }
            rows = scored.sort((a, b) => a[0] - b[0]).map(([, e]) => e);
        }
        const els = rows.map((e) => (e.el ??= this.item(e, false)));
        let all = els;
        if (!q && this.cfg.preferredCountries.length) {
            this.preferredEls ??= this.cfg.preferredCountries
                .map((iso) => this.entries.find((e) => e.c.iso2 === iso.toLowerCase()))
                .filter((e): e is Entry => !!e)
                .map((e) => this.item(e, true));
            if (!this.separator) {
                this.separator = document.createElement('li');
                this.separator.className = 'tel3__divider';
                // A listbox may only hold options; the divider is decoration.
                this.separator.setAttribute('role', 'none');
                this.separator.setAttribute('aria-hidden', 'true');
            }
            all = this.preferredEls.length ? [...this.preferredEls, this.separator, ...els] : els;
        }
        list.replaceChildren(...all);
        this.shown = all.filter((li) => li.dataset.iso2);
        // A preferred country is listed twice; only its first row is the selected option.
        let selected = false;
        for (const li of this.shown) {
            const is = !selected && li.dataset.iso2 === this.country?.iso2;
            if (is) selected = true;
            li.setAttribute('aria-selected', String(is));
        }
        if (this.emptyEl) this.emptyEl.hidden = this.shown.length > 0;
        if (q) this.setActive(this.shown[0] ?? null);
        if (this.live) {
            const n = q ? this.shown.length : 0;
            const { results } = this.locale;
            this.live.textContent = !q
                ? ''
                : n === 0
                  ? this.locale.noResults
                  : typeof results === 'function'
                    ? results(n)
                    : n === 1
                      ? this.locale.oneResult
                      : results.replace('{count}', String(n));
        }
    }

    private setActive(li: HTMLLIElement | null, scroll = true): void {
        this.active?.classList.remove('tel3__option--active');
        this.active = li;
        const owner = this.search ?? this.list!;
        if (!li) {
            owner.removeAttribute('aria-activedescendant');
            return;
        }
        li.classList.add('tel3__option--active');
        owner.setAttribute('aria-activedescendant', li.id);
        if (scroll) {
            // Scroll the list only: scrollIntoView would also scroll the page and clipped ancestors.
            const l = this.list!;
            const top = li.offsetTop;
            const bottom = top + li.offsetHeight;
            if (top < l.scrollTop) l.scrollTop = top;
            else if (bottom > l.scrollTop + l.clientHeight) l.scrollTop = bottom - l.clientHeight;
        }
    }

    private choose(li: HTMLLIElement): void {
        const iso = li.dataset.iso2!;
        this.touched = true;
        this.close();
        this.setCountry(iso);
        this.input.focus();
    }

    private place(full: boolean): void {
        const dd = this.dropdown!;
        if (full) return;
        if (this.portal) return placeDropdown(this.wrapper, dd, 4, 1060);
        const r = this.wrapper.getBoundingClientRect();
        dd.style.maxHeight = '';
        const flip = computeFlip(r, dd.offsetHeight, window.innerHeight);
        this.wrapper.classList.toggle('tel3--flip', flip);
        dd.style.maxHeight = `${Math.max(160, Math.min(320, (flip ? r.top : window.innerHeight - r.bottom) - 12))}px`;
        // Keep it on screen horizontally (a narrow field near the right edge).
        dd.style.left = '';
        const over = dd.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
        if (over > 0) dd.style.left = `${-over}px`;
    }

    // -----------------------------------------------------------------------
    // Keyboard
    // -----------------------------------------------------------------------

    private onButtonKey(e: KeyboardEvent): void {
        if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
            e.preventDefault();
            this.open();
            return;
        }
        if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            this.open();
            if (this.search) {
                this.search.value = e.key;
                this.filter(e.key);
            } else this.typeahead(e.key);
        }
    }

    private onListKey(e: KeyboardEvent): void {
        const i = this.active ? this.shown.indexOf(this.active) : -1;
        const go = (n: number): void => {
            e.preventDefault();
            const len = this.shown.length;
            if (len) this.setActive(this.shown[Math.max(0, Math.min(len - 1, n))]!);
        };
        switch (e.key) {
            case 'ArrowDown':
                return go(i + 1);
            case 'ArrowUp':
                return go(i - 1);
            case 'PageDown':
                return go(i + 10);
            case 'PageUp':
                return go(i - 10);
            case 'Home':
                if (!this.search || !this.search.value) go(0);
                return;
            case 'End':
                if (!this.search || !this.search.value) go(this.shown.length - 1);
                return;
            case 'Enter':
                e.preventDefault();
                if (this.active) this.choose(this.active);
                return;
            case ' ':
                if (this.search) return;
                e.preventDefault();
                if (this.active) this.choose(this.active);
                return;
            default:
                if (!this.search && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) this.typeahead(e.key);
        }
    }

    private typeahead(ch: string): void {
        clearTimeout(this.typeTimer);
        this.typeBuffer += fold(ch);
        this.typeTimer = window.setTimeout(() => (this.typeBuffer = ''), 700);
        const hit = this.shown.find((li) => fold(li.textContent ?? '').startsWith(this.typeBuffer));
        if (hit) this.setActive(hit);
    }

    // -----------------------------------------------------------------------
    // Typing, formatting, detection
    // -----------------------------------------------------------------------

    private significant(ch: string): boolean {
        return /[\d+]/.test(ch) || (this.cfg.allowPhonewords && /[a-z]/i.test(ch));
    }

    private countSig(s: string): number {
        let n = 0;
        for (const ch of s) if (this.significant(ch)) n++;
        return n;
    }

    private caretAfter(s: string, n: number): number {
        if (n <= 0) return 0;
        let seen = 0;
        for (let i = 0; i < s.length; i++) if (this.significant(s[i]!) && ++seen === n) return i + 1;
        return s.length;
    }

    /** Backspace (or Delete) over a formatting character deletes the digit before (or after) it instead. */
    private onBeforeInput(e: InputEvent): void {
        const el = this.input;
        const pos = el.selectionStart;
        if (e.isComposing || !e.cancelable || pos === null || pos !== el.selectionEnd) return;
        const v = el.value;
        let next: string;
        let at: number;
        if (e.inputType === 'deleteContentBackward') {
            if (pos === 0 || this.significant(v[pos - 1]!)) return;
            let j = pos - 1;
            while (j > 0 && !this.significant(v[j - 1]!)) j--;
            if (j === 0) return;
            next = v.slice(0, j - 1) + v.slice(pos);
            at = j - 1;
        } else if (e.inputType === 'deleteContentForward') {
            if (pos >= v.length || this.significant(v[pos]!)) return;
            let j = pos;
            while (j < v.length && !this.significant(v[j]!)) j++;
            if (j >= v.length) return;
            next = v.slice(0, pos) + v.slice(j + 1);
            at = pos;
        } else return;
        e.preventDefault();
        el.value = next;
        el.setSelectionRange(at, at);
        // A native input event, so listeners (and this instance) see the change like any other edit.
        const view = el.ownerDocument.defaultView;
        if (view) el.dispatchEvent(new view.Event('input', { bubbles: true }));
    }

    /**
     * Normalize, detect and format the input's value. `before` is the country
     * to compare against for the single "countrychange" this emits; "input" is
     * emitted for user edits only, like the native event.
     */
    private handleValue(fromUser: boolean, before: CountryData | null = this.country): void {
        const el = this.input;
        const { cfg } = this;
        const rawLen = el.value.length;
        let value = toAscii(el.value);
        let caret = el.selectionStart ?? value.length;
        if (fromUser) this.touched = true;

        if (cfg.internationalPrefix00 && /^\s*00/.test(value)) {
            const cut = value.indexOf('00');
            value = `${value.slice(0, cut)}+${value.slice(cut + 2)}`;
            caret = Math.max(0, caret - 1);
        }
        if (cfg.strictMode) {
            const sigBefore = this.countSig(value.slice(0, caret));
            // Strict mode keeps an extension typed as "x12" or "#12".
            const ext = cfg.allowExtensions ? /\s*(?:ext\.?|x|#)\s*\d*$/i.exec(value) : null;
            let out = '';
            for (const ch of ext ? value.slice(0, ext.index) : value) {
                if (/\d/.test(ch) || (cfg.allowPhonewords && /[a-z]/i.test(ch)) || (ch === '+' && !out)) out += ch;
            }
            if (this.tooLong(out)) {
                if (rawLen - this.lastValue.length > 1) {
                    // A paste is cut to the longest number that still fits.
                    while (out && this.tooLong(out)) out = out.slice(0, -1);
                } else {
                    // A keystroke that makes the number too long is refused, caret kept.
                    const back = Math.max(0, (el.selectionStart ?? rawLen) - (rawLen - this.lastValue.length));
                    el.value = this.lastValue;
                    if (fromUser && this.focused()) el.setSelectionRange(back, back);
                    return;
                }
            }
            value = out + (ext && out ? ext[0] : '');
            caret = this.caretAfter(value, sigBefore);
        }

        // Separate dial code: a pasted international number moves into the button.
        if (cfg.separateDialCode && value.trim().startsWith('+')) {
            const c = detectCountry(digitsOf(value), this.country?.iso2 ?? null, (i) => this.allowed.has(i));
            if (c) {
                const sigBefore = this.countSig(value.slice(0, caret));
                const t = value.trim();
                let k = 1;
                for (let seen = 0; k < t.length && seen < c.dialCode.length; k++) if (/\d/.test(t[k]!)) seen++;
                value = t.slice(k).trimStart();
                caret = this.caretAfter(value, sigBefore - 1 - c.dialCode.length);
                this.setCountryInternal(c);
            }
        } else if (!cfg.separateDialCode && value.trim().startsWith('+')) {
            const head = value.replace(EXT_RE, '');
            const digits = digitsOf(cfg.allowPhonewords ? keypad(head) : head);
            // The engine's answer is final when it has one, so an excluded country is never swapped for a neighbour.
            const iso = engine ? engine.asYouType(`+${digits}`, null).country : null;
            const c = iso ? (this.allowed.has(iso) ? getCountry(iso) ?? null : null) : detectCountry(digits, this.country?.iso2 ?? null, (i) => this.allowed.has(i));
            if (c) this.setCountryInternal(c);
            else if (digits.length >= 3) this.setCountryInternal(null);
        }

        // Letters, "#" or ";" mean an extension or a phoneword in progress: leave the text as typed.
        if (engine && cfg.formatAsYouType && !/[a-z#;]/i.test(value)) {
            [value, caret] = this.formatTyping(value, caret);
        }
        el.value = value;
        if (fromUser && this.focused()) el.setSelectionRange(caret, caret);
        this.lastValue = value;

        // A national number from another country on the same dial code (US <-> CA) moves the flag.
        if (engine && this.country && value.trim() && !value.trim().startsWith('+')) {
            const a = this.analysis();
            const other = a.valid && a.country && a.country !== this.country.iso2 && this.allowed.has(a.country) ? getCountry(a.country) : null;
            if (other && other.dialCode === this.country.dialCode) this.setCountryInternal(other);
        }

        this.syncHidden();
        if (cfg.validateOn === 'input' || el.getAttribute('aria-invalid') === 'true') this.validate();
        else this.setValidity(value.trim() ? this.getValidationError() : null);
        if (this.country !== before) {
            if (this.status && this.touched) this.status.textContent = this.buttonLabel();
            this.emit('countrychange', { country: this.getCountry() });
        }
        if (fromUser) this.emit('input', { number: this.getNumber() || null, valid: this.isValid() });
    }

    private focused(): boolean {
        const root = this.input.getRootNode() as Document | ShadowRoot;
        return 'activeElement' in root && root.activeElement === this.input;
    }

    private formatTyping(value: string, caret: number): [string, number] {
        const sigBefore = this.countSig(value.slice(0, caret));
        const c = this.country;
        if (!value.trim()) return ['', 0];
        if (this.cfg.separateDialCode) {
            // No country yet, or an international number still being typed: leave it alone.
            if (!c || value.trim().startsWith('+')) return [value, caret];
            const national = digitsOf(value);
            // A typed trunk prefix ("0" in "0532…") is dropped since the dial code is shown apart.
            let nsn = engine!.asYouType(national, c.iso2).nationalNumber || national;
            if (nsn !== national && !c.nationalPrefix.startsWith('0') && national.length <= c.maxLength) {
                // Here the trunk digit is also a leading digit (Russia's "8"): keep it unless only the shorter number is valid.
                if (!engine!.analyze(`+${c.dialCode}${nsn}`, c.iso2).valid || engine!.analyze(`+${c.dialCode}${national}`, c.iso2).valid) nsn = national;
            }
            const dropped = national.length - nsn.length;
            const text = engine!.asYouType(`+${c.dialCode}${nsn}`, c.iso2).text.replace(new RegExp(`^\\+${c.dialCode}\\s?`), '');
            return [text, this.caretAfter(text, sigBefore - dropped)];
        }
        const raw = value.trim().startsWith('+') ? `+${digitsOf(value)}` : digitsOf(value);
        const text = engine!.asYouType(raw, c?.iso2 ?? null).text;
        return [text, this.caretAfter(text, sigBefore)];
    }

    private tooLong(value: string): boolean {
        const digits = digitsOf(this.cfg.allowPhonewords ? keypad(value) : value);
        if (!digits) return false;
        if (engine) {
            const full = value.startsWith('+') ? `+${digits}` : this.cfg.separateDialCode && this.country ? `+${this.country.dialCode}${this.stripTrunk(digits)}` : digits;
            return this.analysisOf(full).error === 'TOO_LONG';
        }
        const c = this.country;
        if (value.startsWith('+')) return digits.length > 15;
        if (!c) return digits.length > 15;
        return digits.length > c.maxLength + c.nationalPrefix.length;
    }

    private blurFormat(): void {
        if (!engine || !this.input.value.trim()) return;
        const a = this.analysis();
        if (!a.e164) return;
        const mode = this.cfg.displayFormat;
        let text: string | null = null;
        if (this.cfg.separateDialCode) {
            if (mode !== 'auto' && a.international && this.country) text = a.international.replace(new RegExp(`^\\+${this.country.dialCode}\\s?`), '');
        } else if (mode === 'national') text = a.national;
        else if (mode === 'international') text = a.international;
        if (text && text !== this.input.value) {
            this.input.value = text;
            this.lastValue = text;
        }
    }

    // -----------------------------------------------------------------------
    // State helpers
    // -----------------------------------------------------------------------

    private fullNumber(): string {
        const v = toAscii(this.input.value.trim());
        if (!v) return '';
        const ext = EXT_RE.exec(v);
        let head = ext ? v.slice(0, ext.index) : v;
        const tail = ext && this.cfg.allowExtensions ? ext[0] : '';
        if (this.cfg.allowPhonewords) head = keypad(head);
        if (this.cfg.separateDialCode && this.country && !head.startsWith('+')) head = `+${this.country.dialCode} ${this.stripTrunk(digitsOf(head))}`;
        return head + tail;
    }

    /** National digits without a typed trunk prefix, for when the dial code is shown apart. */
    private stripTrunk(national: string): string {
        const c = this.country;
        const p = c?.nationalPrefix;
        if (!c || !p || !national.startsWith(p)) return national;
        // "0" is never a leading digit; others (Russia's "8") only go when the number is too long with them.
        return p.startsWith('0') || national.length > c.maxLength ? national.slice(p.length) : national;
    }

    private memo: { key: string; a: Analysis } | null = null;

    private analysisOf(full: string): Analysis {
        const key = `${full}|${this.country?.iso2 ?? ''}`;
        if (this.memo?.key !== key) this.memo = { key, a: engine!.analyze(full, this.country?.iso2 ?? null) };
        return this.memo.a;
    }

    private analysis(): Analysis {
        return this.analysisOf(this.fullNumber());
    }

    private pick(iso2: string | null | undefined): CountryData | null {
        const c = getCountry(iso2);
        return c && this.allowed.has(c.iso2) ? c : null;
    }

    private setCountryInternal(c: CountryData | null): void {
        if (c === this.country) return;
        this.country = c;
        if (this.flagEl) paintFlag(this.flagEl, c?.iso2 ?? null, this.cfg.flags, this.cfg.flagUrl);
        if (this.dialEl) this.dialEl.textContent = c ? `+${c.dialCode}` : '';
        this.wrapper.dataset.country = c?.iso2 ?? '';
        if (this.button) {
            this.button.setAttribute('aria-label', this.buttonLabel());
            this.button.classList.toggle('tel3__selected--empty', !c);
        }
        this.updatePlaceholder();
        this.syncHidden();
        this.updatePadding();
    }

    private buttonLabel(): string {
        const c = this.country;
        return c
            ? this.locale.selectedCountry.replace('{name}', countryName(c.iso2, this.nameLocale, this.cfg.countryNameOverrides)).replace('{dialCode}', c.dialCode)
            : this.locale.noCountrySelected;
    }

    private refresh(): void {
        this.handleValue(false);
        this.updatePlaceholder();
    }

    private onEngine(): void {
        if (this.destroyed) return;
        this.memo = null;
        if (this.input.value.trim()) {
            this.handleValue(false);
            if (!this.focused()) this.blurFormat();
        }
        this.updatePlaceholder();
    }

    private updatePlaceholder(): void {
        const mode = this.cfg.autoPlaceholder;
        if (mode === 'off' || (mode === 'polite' && this.origPlaceholder) || !engine) return;
        const c = this.country;
        let ex = '';
        if (c) {
            if (this.cfg.separateDialCode) ex = engine.example(c.iso2, 'INTERNATIONAL').replace(new RegExp(`^\\+${c.dialCode}\\s?`), '');
            else ex = engine.example(c.iso2, this.cfg.displayFormat === 'international' ? 'INTERNATIONAL' : 'NATIONAL');
            if (this.cfg.customPlaceholder) ex = this.cfg.customPlaceholder(ex, c.iso2);
        }
        if (ex) this.input.setAttribute('placeholder', ex);
        else if (this.origPlaceholder) this.input.setAttribute('placeholder', this.origPlaceholder);
        else this.input.removeAttribute('placeholder');
    }

    private updatePadding(): void {
        if (!this.button || typeof requestAnimationFrame === 'undefined') return;
        requestAnimationFrame(() => {
            const b = this.button;
            const w = b?.offsetWidth;
            if (!b || !w || this.destroyed) return;
            // Browsers force type=tel to LTR, so the input's logical start is not the button's side in RTL.
            const rtl = getComputedStyle(this.wrapper).direction === 'rtl';
            const s = this.input.style;
            s.paddingLeft = rtl ? '' : `${w + 6}px`;
            s.paddingRight = rtl ? `${w + 6}px` : '';
            // Match the input's box, not the wrapper's, when the input has margins.
            b.style.top = `${this.input.offsetTop + 1}px`;
            b.style.bottom = 'auto';
            b.style.height = `${Math.max(0, this.input.offsetHeight - 2)}px`;
        });
    }

    private syncHidden(): void {
        if (this.hidden.phone) this.hidden.phone.value = this.getNumber();
        if (this.hidden.country) this.hidden.country.value = this.country?.iso2 ?? '';
    }

    private syncDisabled(): void {
        // Hidden inputs of a disabled field are not submitted, like the field itself.
        for (const h of Object.values(this.hidden)) h.disabled = this.input.disabled;
        if (!this.button) return;
        const locked = this.input.disabled || this.input.readOnly;
        this.button.disabled = this.cfg.allowDropdown && locked;
        this.wrapper.classList.toggle('tel3--disabled', this.input.disabled);
        if (locked) this.close(false);
    }

    private listen(el: EventTarget, type: string, fn: (e: Event) => void): void {
        el.addEventListener(type, fn);
        this.cleanups.push(() => el.removeEventListener(type, fn));
    }

    private emit<K extends keyof Tel3Events>(event: K, payload: Tel3Events[K]): void {
        this.emitter.emit(event, payload);
        // Use the input's own window (iframes); none means the document is gone.
        const view = this.input.ownerDocument.defaultView;
        if (view) this.input.dispatchEvent(new view.CustomEvent(`tel3:${event}`, { bubbles: true, detail: payload }));
    }
}

/** Enhance an input (or the first match of a selector). Returns the existing instance if already enhanced. */
export function createTel3(target: HTMLInputElement | string, options?: Tel3Options): Tel3 {
    const input = typeof target === 'string' ? document.querySelector<HTMLInputElement>(target) : target;
    if (!input) throw new Error(`tel3: no input found for ${String(target)}`);
    return (input as HTMLInputElement & { tel3?: Tel3 }).tel3 ?? new Tel3(input, options);
}

export default createTel3;
