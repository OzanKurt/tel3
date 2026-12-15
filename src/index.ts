/**
 * @ozankurt/tel3: dependency-free international telephone input.
 * See docs/specs/2026-12-15-tel3-design.md.
 */
import createTel3, { Tel3, DEFAULTS, setEngine, loadUtils, getEngine } from './core/Tel3';
import { Emitter } from './core/emitter';
import { COUNTRIES, getCountry, detectCountry } from './data/countries';
import { countryName, guessCountryFromLocale } from './data/names';
import { emojiFlag, loadFlagSvg } from './flags';
import { setLocale, getLocale } from './i18n/registry';

export const VERSION = '0.1.0';
export { Tel3, createTel3, DEFAULTS, setEngine, loadUtils, getEngine, Emitter, COUNTRIES, getCountry, detectCountry, countryName, guessCountryFromLocale, emojiFlag, loadFlagSvg, setLocale, getLocale };
export type { CountryData } from './data/countries';
export type { Analysis } from './engine/types';
export type * from './types';
export default createTel3;
