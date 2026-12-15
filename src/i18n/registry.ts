import { en } from './en';
import type { Locale } from './types';

let globalLocale: Locale = en;

/** Set the global default UI strings (merged over the current default). */
export function setLocale(locale: Partial<Locale>): void {
    globalLocale = { ...globalLocale, ...locale, errors: { ...globalLocale.errors, ...locale.errors } };
}

export const getLocale = (): Locale => globalLocale;

export function resolveLocale(override?: Partial<Locale>): Locale {
    return override ? { ...globalLocale, ...override, errors: { ...globalLocale.errors, ...override.errors } } : globalLocale;
}
