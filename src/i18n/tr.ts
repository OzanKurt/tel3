import type { Locale } from './types';

export const tr: Locale = {
    searchPlaceholder: 'Ara',
    searchLabel: 'Ülke ara',
    countryListLabel: 'Ülkeler',
    selectedCountry: 'Seçili ülke: {name} (+{dialCode})',
    noCountrySelected: 'Ülke seçilmedi',
    noResults: 'Sonuç yok',
    results: '{count} sonuç',
    oneResult: '1 sonuç',
    closeLabel: 'Kapat',
    errors: {
        INVALID: 'Geçersiz numara',
        INVALID_COUNTRY: 'Geçersiz ülke kodu',
        NOT_A_NUMBER: 'Geçerli bir numara değil',
        TOO_SHORT: 'Numara çok kısa',
        TOO_LONG: 'Numara çok uzun',
        INVALID_LENGTH: 'Geçersiz numara uzunluğu',
    },
};
export default tr;
