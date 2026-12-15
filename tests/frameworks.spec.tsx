import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { createApp, h, nextTick, ref } from 'vue';
import Alpine from 'alpinejs';
import { setEngine } from '../src';
import utils from '../src/utils';
import Tel3Input from '../src/frameworks/react';
import { Tel3Input as VueTel3Input } from '../src/frameworks/vue';
import tel3Plugin from '../src/frameworks/alpine';

beforeAll(() => setEngine(utils));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const type = (input: HTMLInputElement, value: string): void => {
    input.focus();
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('React', () => {
    it('mounts in StrictMode, reports changes, follows value and unmounts cleanly', async () => {
        document.body.innerHTML = '<div id="root"></div>';
        const root = createRoot(document.getElementById('root')!);
        const onChange = vi.fn();
        const render = (value: string): void =>
            root.render(createElement(StrictMode, null, createElement(Tel3Input, { value, onChange, name: 'phone', placeholder: 'Phone', options: { initialCountry: 'tr', flags: 'none' } })));
        await act(async () => render(''));
        const inputs = document.querySelectorAll('input[name="phone"]');
        expect(inputs.length).toBe(1);
        const input = inputs[0] as HTMLInputElement;
        expect(input.placeholder).toBe('Phone');
        await act(async () => type(input, '05321234567'));
        expect(onChange).toHaveBeenLastCalledWith('+905321234567', expect.objectContaining({ valid: true }));
        await act(async () => render('+4930123456'));
        expect(input.value).toContain('30');
        await act(async () => root.unmount());
        expect(document.querySelector('.tel3')).toBeNull();
    });
});

describe('React ref and echo', () => {
    it('exposes the instance through ref, keeps tel3__input and never echoes a programmatic value', async () => {
        document.body.innerHTML = '<div id="root"></div>';
        const root = createRoot(document.getElementById('root')!);
        const onChange = vi.fn();
        const r = { current: null as unknown };
        await act(async () =>
            root.render(createElement(Tel3Input, { ref: r as never, value: '0532 123 45 67', onChange, inputClassName: 'form-control', options: { initialCountry: 'tr', flags: 'none' } })),
        );
        expect((r.current as { getNumber(): string }).getNumber()).toBe('+905321234567');
        const input = document.querySelector('input')!;
        expect(input.className).toBe('tel3__input form-control');
        expect(onChange).not.toHaveBeenCalled();
        await act(async () => root.unmount());
        expect(r.current).toBeNull();
    });
});

describe('Vue', () => {
    it('supports v-model', async () => {
        document.body.innerHTML = '<div id="app"></div>';
        const phone = ref('+905321234567');
        const app = createApp({ render: () => h(VueTel3Input, { modelValue: phone.value, 'onUpdate:modelValue': (v: string) => (phone.value = v), name: 'phone', options: { flags: 'none' } }) });
        app.mount('#app');
        await nextTick();
        const input = document.querySelector<HTMLInputElement>('input[name="phone"]')!;
        expect(input.value).toBe('+90 532 123 45 67');
        type(input, '+4930123456');
        expect(phone.value).toBe('+4930123456');
        phone.value = '+33612345678';
        await nextTick();
        expect(input.value).toContain('6 12');
        app.unmount();
        expect(document.querySelector('.tel3')).toBeNull();
    });
});

describe('Alpine', () => {
    it('provides x-tel3 and a modelable tel3 component', async () => {
        document.body.innerHTML = `
            <input id="plain" type="tel" x-data x-tel3="{ initialCountry: 'de', flags: 'none' }">
            <div x-data="{ form: { phone: '' } }">
                <div x-data="tel3({ initialCountry: 'tr', flags: 'none' })" x-modelable="number" x-model="form.phone">
                    <input id="bound" type="tel" x-ref="input">
                </div>
                <span id="out" x-text="form.phone"></span>
            </div>`;
        Alpine.plugin(tel3Plugin);
        Alpine.start();
        await nextTick();
        expect(document.querySelector('#plain')!.parentElement!.classList.contains('tel3')).toBe(true);
        const bound = document.querySelector<HTMLInputElement>('#bound')!;
        type(bound, '05321234567');
        await new Promise((r) => setTimeout(r, 0));
        expect(document.querySelector('#out')!.textContent).toBe('+905321234567');
        // Let Alpine clean up while the test window is still alive.
        document.body.innerHTML = '';
        await new Promise((r) => setTimeout(r, 0));
        expect(document.querySelector('.tel3')).toBeNull();
    });
});
