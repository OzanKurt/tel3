import { COUNTRIES, detectCountry, getCountry } from '../data/countries';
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
            (m) => {
                const e = 'default' in m ? m.default : m;
                setEngine(e);
                return e;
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
    }).then((v) => (v ? v.toLowerCase() : null));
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

    constructor(input: HTMLInputElement, options: Tel3Options = {}) {
        this.input = input;
        this.cfg = { ...Tel3.defaults, ...options } as Tel3Config;
        this.locale = resolveLocale(options.i18n);
        this.nameLocale =
            options.countryNameLocale ||
            (typeof document !== 'undefined' && document.documentElement.lang) ||
            (typeof navigator !== 'undefined' && navigator.language) ||
            'en';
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
        const value = input.value.trim();
        const fromValue = value.startsWith('+') ? detectCountry(digitsOf(value), null, (i) => this.allowed.has(i)) : null;
        const init = this.cfg.initialCountry.toLowerCase();
        let geo: Promise<unknown> | null = null;
        if (fromValue) this.setCountryInternal(fromValue, false);
        else if (init && init !== 'auto') this.setCountryInternal(this.pick(init), false);
        else if (init === 'auto') {
            this.setCountryInternal(this.pick(guessCountryFromLocale()), false);
            if (this.cfg.geoIpLookup) {
                geo = lookupGeo(this.cfg.geoIpLookup).then((iso2) => {
                    const c = this.pick(iso2);
                    if (c && !this.destroyed && !this.touched && !this.input.value.trim().startsWith('+')) this.setCountry(c.iso2);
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

    /** Select a country by ISO2 ("" clears). Rewrites an international value's dial code. */
    setCountry(iso2: string): void {
        const c = this.pick(iso2);
        const prev = this.country;
        if (c === prev) return;
        const value = this.input.value.trim();
        if (!this.cfg.separateDialCode && value.startsWith('+') && prev && c) {
            const digits = digitsOf(value);
            const rest = digits.startsWith(prev.dialCode) ? digits.slice(prev.dialCode.length) : digits;
            this.input.value = `+${c.dialCode}${rest}`;
        }
        this.setCountryInternal(c, true);
        this.refresh();
    }

    /** Set the number; an international number also selects its country. */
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
        const types = this.cfg.allowedNumberTypes;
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
        return this.analysis().error ?? 'INVALID';
    }

    /** Run validation now: updates aria-invalid and native validity, emits "validate". */
    validate(): { valid: boolean | null; error: ValidationError | null } {
        const empty = !this.input.value.trim();
        const valid = empty ? null : this.isValid();
        const error = empty ? null : this.getValidationError();
        if (valid === false) this.input.setAttribute('aria-invalid', 'true');
        else this.input.removeAttribute('aria-invalid');
        if (this.cfg.nativeValidation) this.input.setCustomValidity(error ? this.locale.errors[error] : '');
        this.emit('validate', { valid, error });
        return { valid, error };
    }

    open(): void {
        if (this.isOpen || !this.button || this.button.disabled || !this.cfg.allowDropdown) return;
        this.ensureDropdown();
        const dd = this.dropdown!;
        const full = this.cfg.countrySelectorMode === 'fullscreen' || (this.cfg.countrySelectorMode === 'auto' && typeof matchMedia === 'function' && matchMedia(this.cfg.fullscreenQuery).matches);
        dd.classList.toggle('tel3__dropdown--fullscreen', full);
        this.portal = full ? document.body : resolveDropdownParent(this.wrapper, this.cfg.dropdownParent);
        if (this.portal) this.portal.appendChild(dd);
        if (this.search) this.search.value = '';
        this.filter('');
        dd.hidden = false;
        this.isOpen = true;
        this.wrapper.classList.add('tel3--open');
        this.button.setAttribute('aria-expanded', 'true');
        this.search?.setAttribute('aria-expanded', 'true');
        this.place(full);
        this.setActive(this.shown.find((li) => li.dataset.iso2 === this.country?.iso2) ?? this.shown[0] ?? null);
        (this.search ?? this.list)!.focus({ preventScroll: true });

        const onDown = (e: Event): void => {
            const t = e.target as Node;
            if (!this.wrapper.contains(t) && !dd.contains(t)) this.close(false);
        };
        const reposition = (): void => this.place(full);
        document.addEventListener('pointerdown', onDown, true);
        window.addEventListener('resize', reposition);
        window.addEventListener('scroll', reposition, true);
        this.openCleanups.push(() => {
            document.removeEventListener('pointerdown', onDown, true);
            window.removeEventListener('resize', reposition);
            window.removeEventListener('scroll', reposition, true);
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

    /** Re-read options that affect formatting and placeholder. */
    setOptions(options: Partial<Tel3Options>): void {
        Object.assign(this.cfg, options);
        if (options.i18n) this.locale = resolveLocale(options.i18n);
        this.refresh();
    }

    destroy(): void {
        if (this.destroyed) return;
        this.close(false);
        this.destroyed = true;
        this.cleanups.splice(0).forEach((fn) => fn());
        this.observer?.disconnect();
        this.dropdown?.remove();
        this.hidden.phone?.remove();
        this.hidden.country?.remove();
        const input = this.input;
        input.classList.remove('tel3__input');
        input.style.paddingInlineStart = '';
        input.removeAttribute('aria-invalid');
        if (this.origPlaceholder === null) input.removeAttribute('placeholder');
        else input.setAttribute('placeholder', this.origPlaceholder);
        if (this.cfg.nativeValidation) input.setCustomValidity('');
        this.wrapper.replaceWith(input);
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
        if (!input.getAttribute('autocomplete')) input.setAttribute('autocomplete', 'tel');
        if (!input.getAttribute('inputmode')) input.setAttribute('inputmode', 'tel');

        const showFlags = cfg.flags !== 'none';
        if (cfg.allowDropdown || showFlags || cfg.separateDialCode) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tel3__selected';
            btn.setAttribute('aria-haspopup', 'listbox');
            btn.setAttribute('aria-expanded', 'false');
            btn.setAttribute('aria-controls', `${this.id}-dropdown`);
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

        const hi = cfg.hiddenInputs && (typeof cfg.hiddenInputs === 'function' ? cfg.hiddenInputs(input.name) : cfg.hiddenInputs);
        for (const k of ['phone', 'country'] as const) {
            const name = hi?.[k];
            if (!name) continue;
            const h = document.createElement('input');
            h.type = 'hidden';
            h.name = name;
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
                    this.setCountryInternal(this.pick(this.initialIso), true);
                    this.input.removeAttribute('aria-invalid');
                    if (this.cfg.nativeValidation) this.input.setCustomValidity('');
                    this.refresh();
                }),
            );
        }
        if (typeof MutationObserver !== 'undefined') {
            const mo = new MutationObserver(() => this.syncDisabled());
            mo.observe(input, { attributes: true, attributeFilter: ['disabled', 'readonly'] });
            this.cleanups.push(() => mo.disconnect());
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
        this.listen(dd, 'keydown', (e) => {
            if ((e as KeyboardEvent).key === 'Escape') {
                e.preventDefault();
                this.close();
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
        const q = fold(query.trim());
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
                this.separator.setAttribute('role', 'separator');
            }
            all = this.preferredEls.length ? [...this.preferredEls, this.separator, ...els] : els;
        }
        list.replaceChildren(...all);
        this.shown = all.filter((li) => li.dataset.iso2);
        for (const li of this.shown) li.setAttribute('aria-selected', String(li.dataset.iso2 === this.country?.iso2));
        if (!this.shown.length) {
            const empty = document.createElement('li');
            empty.className = 'tel3__empty';
            empty.textContent = this.locale.noResults;
            list.appendChild(empty);
        }
        if (q) this.setActive(this.shown[0] ?? null);
        if (this.live) {
            const n = q ? this.shown.length : 0;
            this.live.textContent = !q ? '' : n === 0 ? this.locale.noResults : n === 1 ? this.locale.oneResult : this.locale.results.replace('{count}', String(n));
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
        if (scroll) li.scrollIntoView?.({ block: 'nearest' });
    }

    private choose(li: HTMLLIElement): void {
        const iso = li.dataset.iso2!;
        this.close();
        this.setCountry(iso);
        this.input.focus();
    }

    private place(full: boolean): void {
        const dd = this.dropdown!;
        if (full) return;
        if (this.portal) placeDropdown(this.wrapper, dd, this.portal, 4, 1060);
        else this.wrapper.classList.toggle('tel3--flip', computeFlip(this.wrapper.getBoundingClientRect(), dd.offsetHeight, window.innerHeight));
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
            case 'Tab':
                this.close(false);
                return;
            default:
                if (!this.search && e.key.length === 1) this.typeahead(e.key);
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

    /** Backspace over a formatting character deletes the digit before it instead. */
    private onBeforeInput(e: InputEvent): void {
        const el = this.input;
        const pos = el.selectionStart;
        if (e.inputType !== 'deleteContentBackward' || pos === null || pos !== el.selectionEnd || pos === 0) return;
        const v = el.value;
        if (this.significant(v[pos - 1]!)) return;
        let j = pos - 1;
        while (j > 0 && !this.significant(v[j - 1]!)) j--;
        if (j === 0) return;
        e.preventDefault();
        el.value = v.slice(0, j - 1) + v.slice(pos);
        el.setSelectionRange(j - 1, j - 1);
        this.handleValue(true);
    }

    private handleValue(fromUser: boolean): void {
        const el = this.input;
        const { cfg } = this;
        let value = el.value;
        let caret = el.selectionStart ?? value.length;
        if (fromUser) this.touched = true;

        if (cfg.internationalPrefix00 && /^\s*00/.test(value)) {
            const cut = value.indexOf('00');
            value = `${value.slice(0, cut)}+${value.slice(cut + 2)}`;
            caret = Math.max(0, caret - 1);
        }
        if (cfg.strictMode) {
            const sigBefore = this.countSig(value.slice(0, caret));
            let out = '';
            for (const ch of value) {
                if (/\d/.test(ch) || (cfg.allowPhonewords && /[a-z]/i.test(ch)) || (ch === '+' && !out)) out += ch;
            }
            if (this.tooLong(out)) {
                el.value = this.lastValue;
                return;
            }
            value = out;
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
                this.setCountryInternal(c, true);
            }
        } else if (!cfg.separateDialCode && value.trim().startsWith('+')) {
            const digits = digitsOf(keypad(value));
            let c: CountryData | null | undefined = null;
            if (engine) {
                const iso = engine.asYouType(`+${digits}`, null).country;
                c = iso && this.allowed.has(iso) ? getCountry(iso) : null;
            }
            c ??= detectCountry(digits, this.country?.iso2 ?? null, (i) => this.allowed.has(i));
            if (c) this.setCountryInternal(c, true);
            else if (digits.length >= 3) this.setCountryInternal(null, true);
        }

        if (engine && cfg.formatAsYouType && !EXT_RE.test(value) && !(cfg.allowPhonewords && /[a-z]/i.test(value))) {
            [value, caret] = this.formatTyping(value, caret);
        }
        el.value = value;
        if (fromUser && typeof document !== 'undefined' && document.activeElement === el) el.setSelectionRange(caret, caret);
        this.lastValue = value;
        this.syncHidden();
        if (cfg.validateOn === 'input' || el.getAttribute('aria-invalid') === 'true') this.validate();
        else if (cfg.nativeValidation) this.validate();
        this.emit('input', { number: this.getNumber() || null, valid: this.isValid() });
    }

    private formatTyping(value: string, caret: number): [string, number] {
        const sigBefore = this.countSig(value.slice(0, caret));
        const c = this.country;
        if (!value.trim()) return ['', 0];
        if (this.cfg.separateDialCode) {
            if (!c) return [value, caret];
            const national = digitsOf(value);
            // A typed trunk prefix ("0" in "0532…") is dropped since the dial code is shown apart.
            const nsn = engine!.asYouType(national, c.iso2).nationalNumber || national;
            const dropped = national.length - nsn.length;
            const text = engine!.asYouType(`+${c.dialCode}${nsn}`, c.iso2).text.replace(new RegExp(`^\\+${c.dialCode}\\s?`), '');
            return [text, this.caretAfter(text, sigBefore - dropped)];
        }
        const raw = value.trim().startsWith('+') ? `+${digitsOf(value)}` : digitsOf(value);
        const text = engine!.asYouType(raw, c?.iso2 ?? null).text;
        return [text, this.caretAfter(text, sigBefore)];
    }

    private tooLong(value: string): boolean {
        const digits = digitsOf(keypad(value));
        if (!digits) return false;
        if (engine) return this.analysisOf(this.cfg.separateDialCode && this.country ? `+${this.country.dialCode}${digits}` : value.startsWith('+') ? `+${digits}` : digits).error === 'TOO_LONG';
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
        if (text && a.extension) text += ` ext. ${a.extension}`;
        if (text && text !== this.input.value) {
            this.input.value = text;
            this.lastValue = text;
        }
    }

    // -----------------------------------------------------------------------
    // State helpers
    // -----------------------------------------------------------------------

    private fullNumber(): string {
        const v = keypad(this.input.value.trim());
        if (!v) return '';
        if (this.cfg.separateDialCode && this.country && !v.startsWith('+')) return `+${this.country.dialCode} ${v}`;
        return v;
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

    private setCountryInternal(c: CountryData | null, notify: boolean): void {
        if (c === this.country) return;
        this.country = c;
        if (this.flagEl) paintFlag(this.flagEl, c?.iso2 ?? null, this.cfg.flags, this.cfg.flagUrl);
        if (this.dialEl) this.dialEl.textContent = c ? `+${c.dialCode}` : '';
        this.wrapper.dataset.country = c?.iso2 ?? '';
        if (this.button) {
            const label = c
                ? this.locale.selectedCountry.replace('{name}', countryName(c.iso2, this.nameLocale, this.cfg.countryNameOverrides)).replace('{dialCode}', c.dialCode)
                : this.locale.noCountrySelected;
            this.button.setAttribute('aria-label', label);
            this.button.title = label;
            this.button.classList.toggle('tel3__selected--empty', !c);
        }
        this.updatePlaceholder();
        this.syncHidden();
        this.updatePadding();
        if (notify) this.emit('countrychange', { country: this.getCountry() });
    }

    private refresh(): void {
        this.handleValue(false);
        this.updatePlaceholder();
    }

    private onEngine(): void {
        if (this.destroyed) return;
        this.memo = null;
        if (this.input.value.trim()) this.handleValue(false);
        this.updatePlaceholder();
    }

    private updatePlaceholder(): void {
        const mode = this.cfg.autoPlaceholder;
        if (mode === 'off' || (mode === 'polite' && this.origPlaceholder !== null) || !engine) return;
        const c = this.country;
        let ex = '';
        if (c) {
            if (this.cfg.separateDialCode) ex = engine.example(c.iso2, 'INTERNATIONAL').replace(new RegExp(`^\\+${c.dialCode}\\s?`), '');
            else ex = engine.example(c.iso2, this.cfg.displayFormat === 'international' ? 'INTERNATIONAL' : 'NATIONAL');
            if (this.cfg.customPlaceholder) ex = this.cfg.customPlaceholder(ex, c.iso2);
        }
        if (ex) this.input.setAttribute('placeholder', ex);
        else if (this.origPlaceholder === null) this.input.removeAttribute('placeholder');
    }

    private updatePadding(): void {
        if (!this.button || typeof requestAnimationFrame === 'undefined') return;
        requestAnimationFrame(() => {
            const w = this.button?.offsetWidth;
            if (w && !this.destroyed) this.input.style.paddingInlineStart = `${w + 6}px`;
        });
    }

    private syncHidden(): void {
        if (this.hidden.phone) this.hidden.phone.value = this.getNumber();
        if (this.hidden.country) this.hidden.country.value = this.country?.iso2 ?? '';
    }

    private syncDisabled(): void {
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
