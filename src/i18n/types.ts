/** UI strings. Country names are not here: they come from Intl.DisplayNames. */
export interface Locale {
    searchPlaceholder: string;
    searchLabel: string;
    countryListLabel: string;
    /** Button label; `{name}` and `{dialCode}` are replaced. */
    selectedCountry: string;
    noCountrySelected: string;
    noResults: string;
    /** Live-region text; `{count}` is replaced. */
    results: string;
    oneResult: string;
    closeLabel: string;
    errors: {
        INVALID: string;
        INVALID_COUNTRY: string;
        NOT_A_NUMBER: string;
        TOO_SHORT: string;
        TOO_LONG: string;
        INVALID_LENGTH: string;
    };
}
