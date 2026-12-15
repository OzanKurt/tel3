import type { Locale } from './types';

export const de: Locale = {
    searchPlaceholder: 'Suchen',
    searchLabel: 'Länder durchsuchen',
    countryListLabel: 'Länder',
    selectedCountry: 'Ausgewähltes Land: {name} (+{dialCode})',
    noCountrySelected: 'Kein Land ausgewählt',
    noResults: 'Keine Ergebnisse',
    results: '{count} Ergebnisse',
    oneResult: '1 Ergebnis',
    closeLabel: 'Schließen',
    errors: {
        INVALID: 'Ungültige Nummer',
        INVALID_COUNTRY: 'Ungültige Ländervorwahl',
        NOT_A_NUMBER: 'Keine gültige Telefonnummer',
        TOO_SHORT: 'Nummer ist zu kurz',
        TOO_LONG: 'Nummer ist zu lang',
        INVALID_LENGTH: 'Ungültige Nummernlänge',
    },
};
export default de;
