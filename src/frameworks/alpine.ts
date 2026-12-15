/**
 * Alpine.js plugin: an `x-tel3` directive and a `tel3` data component.
 *
 * `x-tel3` enhances an input; its value is the options bag:
 *   <input type="tel" name="phone" x-tel3="{ initialCountry: 'tr' }">
 *
 * The `tel3` component exposes reactive `number`, `valid` and `country`, and
 * works with `x-modelable` for two-way binding to a parent:
 *   <div x-data="tel3({ initialCountry: 'tr' })" x-modelable="number" x-model="form.phone">
 *     <input type="tel" x-ref="input">
 *     <small x-show="valid === false">Invalid number</small>
 *   </div>
 *
 * Alpine is a peer dependency, typed locally and never bundled.
 */
import { Tel3 } from '../core/Tel3';
import type { SelectedCountry, Tel3Options } from '../types';

interface AlpineUtils {
    evaluate: (expression: string) => unknown;
    cleanup: (fn: () => void) => void;
}
interface AlpineLike {
    directive(name: string, cb: (el: Element, d: { expression: string }, u: AlpineUtils) => void): void;
    data(name: string, factory: (options?: Tel3Options) => Record<string, unknown>): void;
}

interface Tel3Data {
    number: string;
    valid: boolean | null;
    country: SelectedCountry | null;
    instance(): Tel3 | null;
    $el: HTMLElement;
    $refs: Record<string, HTMLElement>;
    $watch: (prop: string, fn: (v: unknown) => void) => void;
}

export const tel3Plugin = (Alpine: AlpineLike): void => {
    Alpine.directive('tel3', (el, { expression }, { evaluate, cleanup }) => {
        if (!(el instanceof HTMLInputElement)) return;
        const options = expression.trim() ? ((evaluate(expression) as Tel3Options | undefined) ?? {}) : {};
        const t = new Tel3(el, options);
        cleanup(() => t.destroy());
    });

    Alpine.data('tel3', (options: Tel3Options = {}) => {
        // The instance lives in this closure, off Alpine's reactive proxy.
        let t: Tel3 | null = null;
        let last: string | undefined;
        return {
            number: '',
            valid: null as boolean | null,
            country: null as SelectedCountry | null,
            instance: (): Tel3 | null => t,
            init(this: Tel3Data) {
                const input = (this.$refs.input as HTMLInputElement | undefined) ?? this.$el.querySelector<HTMLInputElement>('input[type="tel"], input:not([type])');
                if (!input) return;
                const inst = new Tel3(input, options);
                t = inst;
                if (this.number) inst.setNumber(this.number);
                last = this.number;
                this.country = inst.getCountry();
                inst.on('input', ({ number, valid }) => {
                    last = number ?? '';
                    this.number = last;
                    this.valid = valid;
                });
                inst.on('countrychange', ({ country }) => (this.country = country));
                inst.on('validate', ({ valid }) => (this.valid = valid));
                this.$watch('number', (v) => {
                    // Our own writes come back through the watcher; only outside changes reach setNumber.
                    if (typeof v !== 'string' || v === last) return;
                    last = v;
                    inst.setNumber(v);
                });
            },
            destroy() {
                t?.destroy();
                t = null;
            },
        };
    });
};

export default tel3Plugin;
