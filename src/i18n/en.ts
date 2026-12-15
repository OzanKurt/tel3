import type { Locale } from './types';

export const en: Locale = {
    searchPlaceholder: 'Search',
    searchLabel: 'Search countries',
    countryListLabel: 'Countries',
    selectedCountry: 'Selected country: {name} (+{dialCode})',
    noCountrySelected: 'No country selected',
    noResults: 'No results',
    results: '{count} results',
    oneResult: '1 result',
    closeLabel: 'Close',
    errors: {
        INVALID: 'Invalid number',
        INVALID_COUNTRY: 'Invalid country code',
        NOT_A_NUMBER: 'Not a number',
        TOO_SHORT: 'Number is too short',
        TOO_LONG: 'Number is too long',
        INVALID_LENGTH: 'Invalid number length',
    },
};
export default en;
