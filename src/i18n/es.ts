import type { Locale } from './types';

export const es: Locale = {
    searchPlaceholder: 'Buscar',
    searchLabel: 'Buscar países',
    countryListLabel: 'Países',
    selectedCountry: 'País seleccionado: {name} (+{dialCode})',
    noCountrySelected: 'Ningún país seleccionado',
    noResults: 'Sin resultados',
    results: '{count} resultados',
    oneResult: '1 resultado',
    closeLabel: 'Cerrar',
    errors: {
        INVALID: 'Número no válido',
        INVALID_COUNTRY: 'Código de país no válido',
        NOT_A_NUMBER: 'No es un número',
        TOO_SHORT: 'El número es demasiado corto',
        TOO_LONG: 'El número es demasiado largo',
        INVALID_LENGTH: 'Longitud de número no válida',
    },
};
export default es;
