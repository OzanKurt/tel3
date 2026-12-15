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
    fn: object;
}
interface JQueryCollection extends ArrayLike<HTMLElement> {
    each(fn: (this: HTMLElement, i: number, el: HTMLElement) => void): JQueryCollection;
}

const get = (el: HTMLElement): Tel3 | undefined => (el as HTMLElement & { tel3?: Tel3 }).tel3;

export function install($: JQueryLike): void {
    ($.fn as Record<string, unknown>).tel3 = function (this: JQueryCollection, arg?: Tel3Options | string, ...args: unknown[]): unknown {
        if (typeof arg === 'string') {
            const els = Array.from(this);
            if (arg === 'instance') return els[0] ? get(els[0]) : undefined;
            const insts = els.map(get);
            // Check every element first, so a bad call changes nothing.
            if (insts.some((t) => !t || typeof (t as unknown as Record<string, unknown>)[arg] !== 'function')) throw new Error(`tel3: no method "${arg}" on every element`);
            let result: unknown;
            insts.forEach((t, i) => {
                const r = ((t as unknown as Record<string, (...a: unknown[]) => unknown>)[arg]!).apply(t, args);
                if (i === 0) result = r;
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

declare global {
    interface JQuery<TElement = HTMLElement> {
        tel3(options?: Tel3Options): JQuery<TElement>;
        tel3(method: 'instance'): Tel3 | undefined;
        tel3(method: string, ...args: unknown[]): unknown;
    }
}
