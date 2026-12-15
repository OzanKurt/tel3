import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createTel3, setEngine, detectCountry } from '../src';
import type { Tel3, Tel3Options } from '../src';
import utils from '../src/utils';

beforeAll(() => setEngine(utils));

function mount(opts: Tel3Options = {}, attrs = ''): { input: HTMLInputElement; t: Tel3 } {
    document.body.innerHTML = `<form><input type="tel" name="phone" ${attrs}></form>`;
    const input = document.querySelector('input')!;
    const t = createTel3(input, { flags: 'emoji', initialCountry: 'tr', ...opts });
    return { input, t };
}

function type(input: HTMLInputElement, value: string): void {
    input.focus();
    input.value = value;
    input.setSelectionRange(value.length, value.length);
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('country detection without engine', () => {
    it('picks countries from dial code and leading digits', () => {
        expect(detectCountry('90', null)?.iso2).toBe('tr');
        expect(detectCountry('1204', null)?.iso2).toBe('ca');
        expect(detectCountry('1555', null)?.iso2).toBe('us');
        expect(detectCountry('447624', null)?.iso2).toBe('im');
        expect(detectCountry('77', null)?.iso2).toBe('kz');
        expect(detectCountry('1', 'ca')?.iso2).toBe('ca');
        expect(detectCountry('999', null)).toBeNull();
    });
});

describe('Tel3', () => {
    it('wraps the input and labels the country button', () => {
        const { input, t } = mount();
        expect(input.parentElement?.classList.contains('tel3')).toBe(true);
        expect(t.getCountry()?.iso2).toBe('tr');
        const btn = document.querySelector('.tel3__selected')!;
        expect(btn.getAttribute('aria-label')).toMatch(/\+90/);
        expect(input.getAttribute('autocomplete')).toBe('tel');
        expect(input.getAttribute('placeholder')).toBe('0501 234 56 78');
    });

    it('formats national input as you type and validates it', () => {
        const { input, t } = mount();
        type(input, '05321234567');
        expect(input.value).toBe('0532 123 45 67');
        expect(t.getNumber()).toBe('+905321234567');
        expect(t.isValid()).toBe(true);
        expect(t.getNumber('INTERNATIONAL')).toBe('+90 532 123 45 67');
    });

    it('switches country from an international number', () => {
        const { input, t } = mount();
        const changed = vi.fn();
        t.on('countrychange', changed);
        type(input, '+447400123456');
        expect(t.getCountry()?.iso2).toBe('gb');
        expect(input.value).toBe('+44 7400 123456');
        expect(changed).toHaveBeenCalledTimes(1);
        type(input, '+1 204 234 5678');
        expect(t.getCountry()?.iso2).toBe('ca');
    });

    it('treats a leading 00 as +', () => {
        const { input, t } = mount();
        type(input, '0049301234567');
        expect(t.getCountry()?.iso2).toBe('de');
        expect(input.value.startsWith('+49')).toBe(true);
    });

    it('rewrites the dial code when the country changes', () => {
        const { input, t } = mount();
        type(input, '+90 532 123 45 67');
        t.setCountry('de');
        expect(input.value.startsWith('+49')).toBe(true);
    });

    it('separate dial code keeps the dial code out of the input', () => {
        const { input, t } = mount({ separateDialCode: true });
        expect(document.querySelector('.tel3__dial')?.textContent).toBe('+90');
        type(input, '5321234567');
        expect(input.value).toBe('532 123 45 67');
        expect(t.getNumber()).toBe('+905321234567');
        type(input, '05321234567');
        expect(input.value).toBe('532 123 45 67');
        type(input, '+4930123456');
        expect(t.getCountry()?.iso2).toBe('de');
        expect(input.value.startsWith('+')).toBe(false);
    });

    it('strict mode drops junk and refuses too-long numbers', () => {
        const { input } = mount({ strictMode: true, formatAsYouType: false });
        type(input, 'a5b3c2');
        expect(input.value).toBe('532');
        // A paste is cut to the longest number the engine does not call too long.
        type(input, '53212345679999');
        const cut = input.value;
        expect(cut.length).toBeLessThan(14);
        // One more keystroke is refused.
        type(input, `${cut}9`);
        expect(input.value).toBe(cut);
    });

    it('keeps hidden inputs in sync', () => {
        const { input } = mount({ hiddenInputs: (name) => ({ phone: `${name}_full`, country: `${name}_country` }) });
        type(input, '05321234567');
        const form = new FormData(document.querySelector('form')!);
        expect(form.get('phone_full')).toBe('+905321234567');
        expect(form.get('phone_country')).toBe('tr');
    });

    it('validates on blur with aria-invalid and native validity', () => {
        const { input, t } = mount({ nativeValidation: true });
        type(input, '0532');
        input.dispatchEvent(new Event('blur'));
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(t.getValidationError()).toBe('TOO_SHORT');
        expect(input.validationMessage).toBe('Number is too short');
        type(input, '05321234567');
        expect(input.hasAttribute('aria-invalid')).toBe(false);
        expect(input.validity.valid).toBe(true);
    });

    it('opens with the keyboard, searches and selects', () => {
        const { input, t } = mount();
        const btn = document.querySelector<HTMLButtonElement>('.tel3__selected')!;
        btn.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        expect(btn.getAttribute('aria-expanded')).toBe('true');
        const search = document.querySelector<HTMLInputElement>('.tel3__search')!;
        expect(document.activeElement).toBe(search);
        search.value = 'germ';
        search.dispatchEvent(new Event('input'));
        const active = document.getElementById(search.getAttribute('aria-activedescendant')!)!;
        expect(active.dataset.iso2).toBe('de');
        search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        expect(t.getCountry()?.iso2).toBe('de');
        expect(btn.getAttribute('aria-expanded')).toBe('false');
        expect(document.activeElement).toBe(input);
    });

    it('finds countries by dial code and by English name in another locale', () => {
        mount({ countryNameLocale: 'tr' });
        document.querySelector<HTMLButtonElement>('.tel3__selected')!.click();
        const search = document.querySelector<HTMLInputElement>('.tel3__search')!;
        search.value = '+49';
        search.dispatchEvent(new Event('input'));
        expect(document.querySelector('.tel3__option--active')?.getAttribute('data-iso2')).toBe('de');
        search.value = 'germany';
        search.dispatchEvent(new Event('input'));
        expect(document.querySelector('.tel3__option--active')?.getAttribute('data-iso2')).toBe('de');
        search.value = 'almanya';
        search.dispatchEvent(new Event('input'));
        expect(document.querySelector('.tel3__option--active')?.getAttribute('data-iso2')).toBe('de');
    });

    it('limits and pins countries', () => {
        mount({ onlyCountries: ['tr', 'de', 'gb'], preferredCountries: ['gb'] });
        document.querySelector<HTMLButtonElement>('.tel3__selected')!.click();
        const isos = [...document.querySelectorAll('.tel3__option')].map((li) => li.getAttribute('data-iso2'));
        expect(isos[0]).toBe('gb');
        expect(new Set(isos)).toEqual(new Set(['gb', 'de', 'tr']));
        expect(document.querySelector('.tel3__divider')).not.toBeNull();
    });

    it('closes on Escape and on outside click', () => {
        mount();
        const btn = document.querySelector<HTMLButtonElement>('.tel3__selected')!;
        btn.click();
        document.querySelector('.tel3__search')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(btn.getAttribute('aria-expanded')).toBe('false');
        btn.click();
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        expect(btn.getAttribute('aria-expanded')).toBe('false');
    });

    it('follows the disabled attribute', async () => {
        const { input } = mount();
        input.disabled = true;
        await new Promise((r) => setTimeout(r));
        expect(document.querySelector<HTMLButtonElement>('.tel3__selected')!.disabled).toBe(true);
    });

    it('fires DOM events on the input', () => {
        const { input } = mount();
        const seen: string[] = [];
        input.addEventListener('tel3:countrychange', (e) => seen.push((e as CustomEvent).detail.country.iso2));
        type(input, '+33612345678');
        expect(seen).toEqual(['fr']);
    });

    it('setNumber reformats and selects the country', () => {
        const { input, t } = mount({ displayFormat: 'international' });
        t.setNumber('+33612345678');
        expect(t.getCountry()?.iso2).toBe('fr');
        expect(input.value).toBe('+33 6 12 34 56 78');
    });

    it('destroy restores the original input', () => {
        const { input, t } = mount({}, 'placeholder="Phone"');
        t.destroy();
        expect(document.querySelector('.tel3')).toBeNull();
        expect(input.parentElement?.tagName).toBe('FORM');
        expect(input.getAttribute('placeholder')).toBe('Phone');
        expect((input as HTMLInputElement & { tel3?: unknown }).tel3).toBeUndefined();
    });

    it('auto country uses the browser locale, then geoIpLookup', async () => {
        vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE']);
        const { t } = mount({ initialCountry: 'auto', geoIpLookup: async () => 'NL' });
        expect(t.getCountry()?.iso2).toBe('de');
        await t.ready;
        expect(t.getCountry()?.iso2).toBe('nl');
    });
});

function typeChars(input: HTMLInputElement, text: string): void {
    for (const ch of text) type(input, input.value + ch);
}

describe('review regressions', () => {
    it('keeps a Russian "8" that belongs to the number, drops it when it is a trunk prefix', () => {
        const { input, t } = mount({ initialCountry: 'ru', separateDialCode: true });
        typeChars(input, '8121234567');
        expect(t.getNumber()).toBe('+78121234567');
        type(input, '');
        typeChars(input, '89123456789');
        expect(t.getNumber()).toBe('+79123456789');
    });

    it('drops the Turkish trunk 0 in separate mode, also before the engine loads', () => {
        const { input, t } = mount({ separateDialCode: true });
        typeChars(input, '05321234567');
        expect(t.getNumber()).toBe('+905321234567');
        expect(input.value.startsWith('0')).toBe(false);
    });

    it('lets an international number be typed in separate mode', () => {
        const { input, t } = mount({ separateDialCode: true });
        typeChars(input, '+4930123456');
        expect(t.getCountry()?.iso2).toBe('de');
        expect(t.getNumber()).toBe('+4930123456');
    });

    it('keeps extensions apart from the number', () => {
        const { input, t } = mount({ initialCountry: 'us' });
        type(input, '+1 213 373 4253 ext. 12');
        expect(t.getNumber()).toBe('+12133734253');
        expect(t.getExtension()).toBe('12');
        type(input, '(213) 373-4253 x12');
        expect(t.getExtension()).toBe('12');
        expect(t.isValid()).toBe(true);
        input.dispatchEvent(new Event('blur'));
        expect(input.value.match(/ext/g)?.length ?? 0).toBeLessThanOrEqual(1);
    });

    it('accepts Arabic-Indic and fullwidth digits', () => {
        const { input, t } = mount();
        type(input, '٠٥٣٢١٢٣٤٥٦٧');
        expect(t.getNumber()).toBe('+905321234567');
        type(input, '０５３２１２３４５６７');
        expect(t.getNumber()).toBe('+905321234567');
    });

    it('survives undefined options and invalid locale tags', () => {
        expect(() => mount({ onlyCountries: undefined, initialCountry: undefined, countryNameLocale: 'pt_BR' })).not.toThrow();
        const { t } = mount({ countryNameLocale: 'not a locale!!' });
        expect(t.getCountry()?.name).toBe('Türkiye');
    });

    it('emits countrychange once, after the value, and no input for programmatic changes', () => {
        const { input, t } = mount({ initialCountry: 'us' });
        const events: string[] = [];
        t.on('input', () => events.push('input'));
        t.on('countrychange', () => events.push(`cc:${input.value}`));
        t.setNumber('+33612345678');
        t.setOptions({});
        expect(events).toEqual(['cc:+33 6 12 34 56 78']);
    });

    it('never swaps an excluded country for a neighbour, and rejects numbers from outside the list', () => {
        const { input, t } = mount({ initialCountry: 'ca', excludeCountries: ['us'] });
        type(input, '+1 212 555 1234');
        expect(t.getCountry()).toBeNull();
        const only = mount({ onlyCountries: ['tr', 'de'] });
        type(only.input, '+447400123456');
        expect(only.t.isValid()).toBe(false);
        expect(only.t.getValidationError()).toBe('INVALID_COUNTRY');
    });

    it('switches between NANP countries for national input', () => {
        const { input, t } = mount({ initialCountry: 'us' });
        type(input, '2042345678');
        expect(t.getCountry()?.iso2).toBe('ca');
    });

    it('does not mark the field invalid while typing with nativeValidation', () => {
        const { input } = mount({ nativeValidation: true });
        type(input, '0532');
        expect(input.getAttribute('aria-invalid')).toBeNull();
        expect(input.validity.customError).toBe(true);
    });

    it('destroy hands back E.164 in separate mode and never re-inserts a removed input', () => {
        const a = mount({ separateDialCode: true });
        type(a.input, '5321234567');
        a.t.destroy();
        expect(a.input.value).toBe('+905321234567');
        const b = mount();
        const box = b.input.closest('.tel3')!;
        b.input.remove();
        b.t.destroy();
        expect(document.body.contains(b.input)).toBe(false);
        expect(document.body.contains(box)).toBe(false);
    });

    it('converts 00 in an initial value and uses it for the country', () => {
        const { t } = mount({}, 'value="004930123456"');
        expect(t.getCountry()?.iso2).toBe('de');
    });
});

describe('modals', () => {
    it('keeps the fullscreen picker inside a modal ancestor', () => {
        document.body.innerHTML = '<div class="modal"><input type="tel"></div>';
        const input = document.querySelector('input')!;
        const t = createTel3(input, { flags: 'none', initialCountry: 'tr', countrySelectorMode: 'fullscreen' });
        t.open();
        expect(document.querySelector('.tel3__dropdown')!.parentElement!.classList.contains('modal')).toBe(true);
        t.close();
        t.destroy();
    });
});
