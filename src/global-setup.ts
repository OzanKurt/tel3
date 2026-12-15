// Runs before any other script-tag module so <tel3-input> elements upgraded
// during import already see the local flag folder and the page's language.
import { Tel3 } from './core/Tel3';
import { setLocale } from './i18n/registry';
import { SCRIPT_BASE } from './global-base';
import { de } from './i18n/de';
import { en } from './i18n/en';
import { es } from './i18n/es';
import { fr } from './i18n/fr';
import { tr } from './i18n/tr';

Tel3.defaults.flagUrl = `${SCRIPT_BASE}flags/{iso2}.svg`;

export const locales = { en, tr, de, fr, es };
const lang = (typeof document !== 'undefined' ? document.documentElement.lang : '').slice(0, 2).toLowerCase() as keyof typeof locales;
if (locales[lang]) setLocale(locales[lang]);
