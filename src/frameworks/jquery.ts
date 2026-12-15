/**
 * jQuery plugin. Installs itself on `window.jQuery` when present; otherwise
 * call `install($)`.
 *
 *   $('input[type=tel]').tel3({ initialCountry: 'tr' });
 *   $('#phone').tel3('getNumber');          // methods: first element's result
 *   $('#phone').tel3('setCountry', 'de');   // chainable when the method returns nothing
 *   $('#phone').tel3('instance');
 */
import { Tel3 } from '../core/Tel3';
import type { Tel3Options } from '../types';

interface JQueryLike {
    fn: Record<string, unknown>;
}
interface JQueryCollection extends ArrayLike<HTMLElement> {
    each(fn: (this: HTMLElement, i: number, el: HTMLElement) => void): JQueryCollection;
}

const get = (el: HTMLElement): Tel3 | undefined => (el as HTMLElement & { tel3?: Tel3 }).tel3;

export function install($: JQueryLike): void {
    $.fn.tel3 = function (this: JQueryCollection, arg?: Tel3Options | string, ...args: unknown[]): unknown {
        if (typeof arg === 'string') {
            const first = this[0] && get(this[0]);
            if (arg === 'instance') return first;
            let result: unknown;
            this.each(function () {
                const t = get(this);
                const fn = t && (t as unknown as Record<string, unknown>)[arg];
                if (typeof fn !== 'function') throw new Error(`tel3: no method "${arg}"`);
                const r = (fn as (...a: unknown[]) => unknown).apply(t, args);
                if (result === undefined) result = r;
            });
            return result === undefined ? this : result;
        }
        return this.each(function () {
            if (this instanceof HTMLInputElement && !get(this)) new Tel3(this, arg);
        });
    };
}

const g = typeof window !== 'undefined' ? (window as unknown as { jQuery?: JQueryLike }) : undefined;
if (g?.jQuery) install(g.jQuery);

export default install;
