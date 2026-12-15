import type { Locale } from './types';

export const fr: Locale = {
    searchPlaceholder: 'Rechercher',
    searchLabel: 'Rechercher un pays',
    countryListLabel: 'Pays',
    selectedCountry: 'Pays sélectionné : {name} (+{dialCode})',
    noCountrySelected: 'Aucun pays sélectionné',
    noResults: 'Aucun résultat',
    results: '{count} résultats',
    oneResult: '1 résultat',
    closeLabel: 'Fermer',
    errors: {
        INVALID: 'Numéro invalide',
        INVALID_COUNTRY: 'Indicatif de pays invalide',
        NOT_A_NUMBER: 'Ce n\'est pas un numéro',
        TOO_SHORT: 'Numéro trop court',
        TOO_LONG: 'Numéro trop long',
        INVALID_LENGTH: 'Longueur de numéro invalide',
    },
};
export default fr;
