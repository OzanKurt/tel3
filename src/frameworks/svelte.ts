/**
 * Svelte action (Svelte 3, 4 and 5). Plain function, so no Svelte compiler is
 * needed to build or use it.
 *
 * @example
 * ```svelte
 * <script>
 *   import { tel3 } from '@ozankurt/tel3/svelte';
 *   let phone = $state('');
 * </script>
 * <input type="tel" name="phone" use:tel3={{ options: { initialCountry: 'tr' }, value: phone, onChange: (n) => (phone = n) }} />
 * ```
 */
import { Tel3 } from '../core/Tel3';
import type { SelectedCountry, Tel3Options, ValidationError } from '../types';

export interface Tel3ActionParams {
    options?: Tel3Options;
    /** Controlled number; changes from outside call setNumber(). */
    value?: string;
    onChange?: (number: string, valid: boolean | null) => void;
    onCountryChange?: (country: SelectedCountry | null) => void;
    onValidate?: (result: { valid: boolean | null; error: ValidationError | null }) => void;
    /** Receives the instance once created. */
    onReady?: (instance: Tel3) => void;
}

export function tel3(node: HTMLInputElement, params: Tel3ActionParams = {}): { update(p: Tel3ActionParams): void; destroy(): void } {
    let current = params;
    const t = new Tel3(node, params.options);
    if (params.value) t.setNumber(params.value);
    let last = t.getNumber();
    t.on('input', ({ number, valid }) => {
        last = number ?? '';
        current.onChange?.(last, valid);
    });
    t.on('countrychange', ({ country }) => current.onCountryChange?.(country));
    t.on('validate', (r) => current.onValidate?.(r));
    current.onReady?.(t);
    return {
        update(p) {
            current = p;
            if (p.value !== undefined && p.value !== last) {
                last = p.value;
                t.setNumber(p.value);
            }
        },
        destroy() {
            t.destroy();
        },
    };
}

export default tel3;
