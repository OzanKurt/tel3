import { beforeAll, describe, expect, it, vi } from 'vitest';
import { setEngine } from '../src';
import utils from '../src/utils';
import utilsMax from '../src/utils-max';
import intlTelInput, { mapOptions } from '../src/compat';
import '../src/element';
import { tel3 } from '../src/frameworks/svelte';
import { install } from '../src/frameworks/jquery';

beforeAll(() => setEngine(utils));

const fresh = (html = '<input type="tel">'): HTMLInputElement => {
    document.body.innerHTML = `<form>${html}</form>`;
    return document.querySelector('input')!;
};
const type = (input: HTMLInputElement, value: string): void => {
    input.focus();
    input.value = value;
    input.setSelectionRange(value.length, value.length);
    input.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('compat', () => {
    it('maps intl-tel-input options', () => {
        const o = mapOptions({ allowNumberExtensions: false, showFlags: false, placeholderNumberPolicy: 'off', initialCountryLookup: 'fn', nationalMode: false, hiddenInput: 'full', uiTranslations: { searchPlaceholder: 'Ara', multipleSearchResults: '${count} sonuç', de: 'Almanya' } });
        expect(o).toMatchObject({ allowExtensions: false, flags: 'none', autoPlaceholder: 'off', geoIpLookup: 'fn', displayFormat: 'international', hiddenInputs: { phone: 'full' }, i18n: { searchPlaceholder: 'Ara', results: '{count} sonuç' }, countryNameOverrides: { de: 'Almanya' } });
    });

    it('exposes the intl-tel-input API and events', () => {
        const input = fresh();
        const iti = intlTelInput(input, { initialCountry: 'gb', showFlags: false });
        expect(intlTelInput.getInstance(input)).toBe(iti);
        const changed = vi.fn();
        input.addEventListener('countrychange', changed);
        type(input, '+33612345678');
        expect(changed).toHaveBeenCalled();
        expect(iti.getSelectedCountryData().iso2).toBe('fr');
        expect(iti.isValidNumber()).toBe(true);
        expect(iti.getNumber(intlTelInput.utils.numberFormat.INTERNATIONAL)).toBe('+33 6 12 34 56 78');
        expect(iti.getNumber(intlTelInput.NUMBER_FORMAT.NATIONAL)).toBe('06 12 34 56 78');
        expect(iti.getValidationError()).toBe(intlTelInput.VALIDATION_ERROR.IS_POSSIBLE);
        type(input, '+336');
        expect(iti.getValidationError()).toBe(intlTelInput.VALIDATION_ERROR.TOO_SHORT);
        expect(intlTelInput.getCountryData().length).toBeGreaterThan(240);
        iti.destroy();
        expect(intlTelInput.getInstance(input)).toBeNull();
    });
});

describe('utils-max', () => {
    it('knows number types', () => {
        setEngine(utilsMax);
        const input = fresh();
        const iti = intlTelInput(input, { initialCountry: 'tr', showFlags: false });
        type(input, '05321234567');
        expect(iti.getNumberType()).toBe(intlTelInput.NUMBER_TYPE.MOBILE);
        expect(iti.tel3.getNumberType()).toBe('MOBILE');
        setEngine(utils);
    });
});

describe('<tel3-input>', () => {
    it('renders an input, posts it and exposes E.164 as value', async () => {
        document.body.innerHTML = '<form><tel3-input name="phone" initial-country="tr" flags="none" hidden-country="phone_country" utils="none" value="+905321234567"></tel3-input></form>';
        const el = document.querySelector('tel3-input')!;
        // The visible input has no name; the form posts E.164 under it.
        expect(el.input?.name).toBe('');
        expect(new FormData(document.querySelector('form')!).get('phone')).toBe('+905321234567');
        expect(el.value).toBe('+905321234567');
        const seen: string[] = [];
        el.addEventListener('input', () => seen.push(el.value));
        type(el.input!, '+4930123456');
        expect(seen.at(-1)).toBe('+4930123456');
        const data = new FormData(document.querySelector('form')!);
        expect(data.get('phone_country')).toBe('de');
        el.setAttribute('disabled', '');
        expect(el.input!.disabled).toBe(true);
    });

    it('survives a move in the DOM', async () => {
        document.body.innerHTML = '<div id="a"><tel3-input name="p" initial-country="tr" flags="none" utils="none"></tel3-input></div><div id="b"></div>';
        const el = document.querySelector('tel3-input')!;
        const t = el.tel3;
        document.getElementById('b')!.appendChild(el);
        await Promise.resolve();
        expect(el.tel3).toBe(t);
    });
});

describe('svelte action', () => {
    it('creates, reports and updates', () => {
        const input = fresh();
        const onChange = vi.fn();
        const action = tel3(input, { options: { initialCountry: 'tr', flags: 'none' }, onChange });
        type(input, '05321234567');
        expect(onChange).toHaveBeenLastCalledWith('+905321234567', true);
        action.update({ value: '+4930123456', onChange });
        expect(input.value).toContain('30');
        action.destroy();
        expect(document.querySelector('.tel3')).toBeNull();
    });
});

describe('jquery plugin', () => {
    it('installs $.fn.tel3 with method calls', async () => {
        const $ = (await import('jquery')).default;
        install($ as never);
        const input = fresh();
        const $el = $(input) as unknown as { tel3: (...a: unknown[]) => unknown };
        $el.tel3({ initialCountry: 'tr', flags: 'none' });
        type(input, '05321234567');
        expect($el.tel3('getNumber')).toBe('+905321234567');
        expect($el.tel3('setCountry', 'de')).toBe($el);
        expect(($el.tel3('instance') as { getCountry(): { iso2: string } }).getCountry().iso2).toBe('de');
    });
});

describe('typing details', () => {
    it('backspace over a formatting character removes the digit before it', async () => {
        const { createTel3 } = await import('../src');
        const input = fresh();
        createTel3(input, { initialCountry: 'tr', flags: 'none' });
        type(input, '05321234567');
        expect(input.value).toBe('0532 123 45 67');
        input.setSelectionRange(5, 5); // after "0532 "
        const ev = new InputEvent('beforeinput', { inputType: 'deleteContentBackward', cancelable: true });
        input.dispatchEvent(ev);
        expect(ev.defaultPrevented).toBe(true);
        expect(input.value.replace(/\D/g, '')).toBe('0531234567');
    });

    it('keeps the caret after the same digit when formatting inserts spaces', async () => {
        const { createTel3 } = await import('../src');
        const input = fresh();
        createTel3(input, { initialCountry: 'tr', flags: 'none' });
        type(input, '0532123456');
        input.value = '05321 23456';
        input.setSelectionRange(5, 5); // typed "1" after "0532"
        input.dispatchEvent(new Event('input'));
        expect(input.value.slice(0, input.selectionStart!).replace(/\D/g, '')).toBe('05321');
    });
});
