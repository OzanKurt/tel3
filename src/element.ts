/**
 * `<tel3-input>` custom element: tel3 for any HTML (Blade, Livewire, htmx,
 * Rails, Django, plain pages). Importing this module registers the element.
 *
 *   <tel3-input name="phone" initial-country="tr" separate-dial-code></tel3-input>
 *
 * A real `<input type="tel">` is rendered inside (light DOM), so forms post it
 * natively. The element's `value` is the E.164 number, which is what
 * `wire:model` and other `el.value` readers see; it fires bubbling `input`
 * and `change` events. Attributes are the kebab-case options; anything else
 * goes in the `options` attribute as JSON.
 */
import { Tel3 } from './core/Tel3';
import type { Tel3Options } from './types';

const BOOL = ['separate-dial-code', 'strict-mode', 'allow-phonewords', 'native-validation'] as const;
const LIST = ['only-countries', 'exclude-countries', 'preferred-countries', 'country-order'] as const;
const TEXT = ['initial-country', 'flags', 'flag-url', 'display-format', 'auto-placeholder', 'country-selector-mode', 'validate-on', 'theme', 'country-name-locale', 'container-class'] as const;
const PASSTHROUGH = ['name', 'id', 'placeholder', 'required', 'autofocus', 'aria-label', 'aria-describedby', 'form'] as const;
const camel = (s: string): string => s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

export class Tel3Element extends HTMLElement {
    static observedAttributes = ['disabled', 'readonly', 'country', 'value'];

    tel3: Tel3 | null = null;
    private field: HTMLInputElement | null = null;
    private pending = '';

    get value(): string {
        return this.tel3?.getNumber() ?? this.pending;
    }
    set value(v: string) {
        if (this.tel3) this.tel3.setNumber(v ?? '');
        else this.pending = v ?? '';
    }
    get input(): HTMLInputElement | null {
        return this.field;
    }

    connectedCallback(): void {
        if (this.tel3) return;
        const input = this.field ?? document.createElement('input');
        input.type = 'tel';
        for (const a of PASSTHROUGH) {
            const v = this.getAttribute(a);
            if (v !== null) input.setAttribute(a, v);
        }
        if (this.hasAttribute('input-class')) input.className = this.getAttribute('input-class')!;
        input.disabled = this.hasAttribute('disabled');
        input.readOnly = this.hasAttribute('readonly');
        // The id moves to the inner input so <label for> keeps working.
        if (this.id) this.removeAttribute('id');
        this.field = input;
        this.appendChild(input);
        this.tel3 = new Tel3(input, this.readOptions());
        const start = this.pending || this.getAttribute('value');
        if (start) this.tel3.setNumber(start);
        const relay = (type: string): void => void this.dispatchEvent(new Event(type, { bubbles: true }));
        this.tel3.on('input', () => relay('input'));
        this.tel3.on('countrychange', () => relay('change'));
        input.addEventListener('change', (e) => {
            e.stopPropagation();
            relay('change');
        });
        input.addEventListener('input', (e) => e.stopPropagation());
    }

    disconnectedCallback(): void {
        // Defer: a move within the DOM (morphing, sorting) reconnects right away.
        queueMicrotask(() => {
            if (this.isConnected || !this.tel3) return;
            this.pending = this.tel3.getNumber();
            this.tel3.destroy();
            this.tel3 = null;
        });
    }

    attributeChangedCallback(name: string, _old: string | null, v: string | null): void {
        if (!this.tel3) return;
        if (name === 'disabled') this.tel3.setDisabled(v !== null);
        else if (name === 'readonly') this.tel3.setReadonly(v !== null);
        else if (name === 'country' && v) this.tel3.setCountry(v);
        else if (name === 'value' && v !== this.tel3.getNumber()) this.tel3.setNumber(v ?? '');
    }

    private readOptions(): Tel3Options {
        const o: Record<string, unknown> = {};
        for (const a of BOOL) if (this.hasAttribute(a)) o[camel(a)] = this.getAttribute(a) !== 'false';
        for (const a of LIST) {
            const v = this.getAttribute(a);
            if (v) o[camel(a)] = v.split(/[\s,]+/).filter(Boolean);
        }
        for (const a of TEXT) {
            const v = this.getAttribute(a);
            if (v !== null) o[camel(a)] = v;
        }
        if (this.getAttribute('country') && !o.initialCountry) o.initialCountry = this.getAttribute('country');
        if (this.hasAttribute('no-dropdown')) o.allowDropdown = false;
        if (this.hasAttribute('no-search')) o.countrySearch = false;
        const hp = this.getAttribute('hidden-phone');
        const hc = this.getAttribute('hidden-country');
        if (hp || hc) o.hiddenInputs = { phone: hp ?? undefined, country: hc ?? undefined };
        const utils = this.getAttribute('utils') ?? 'min';
        if (utils === 'min') o.loadUtils = () => import('./utils');
        else if (utils === 'max') o.loadUtils = () => import('./utils-max');
        const json = this.getAttribute('options');
        if (json) Object.assign(o, JSON.parse(json));
        return o as Tel3Options;
    }
}

if (typeof customElements !== 'undefined' && !customElements.get('tel3-input')) customElements.define('tel3-input', Tel3Element);

declare global {
    interface HTMLElementTagNameMap {
        'tel3-input': Tel3Element;
    }
}

export default Tel3Element;
