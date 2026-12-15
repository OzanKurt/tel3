# ozankurt/laravel-tel3

Laravel companion for [@ozankurt/tel3](../../README.md): phone validation, an E.164 Eloquent cast, a `PhoneNumber` value object and a Blade component. The tel3 script, engine, CSS and flags ship inside this package and are served from your own domain, so no visitor IP ever reaches a CDN (KVKK / GDPR).

```bash
composer require ozankurt/laravel-tel3
```

## Blade

```blade
<head>
    @tel3Scripts
</head>

<x-tel3::input name="phone" initial-country="tr" separate-dial-code preferred-countries="tr,de" input-class="form-control" />
```

`@tel3Scripts` prints the stylesheet and script tags for `/vendor/tel3/...`, served by the package's route; `@tel3Scripts('bootstrap5')` (or `bootstrap4`, `tailwind`) adds a theme preset. The component renders `<tel3-input>`. The form posts the E.164 number under `name` and the country under `phone_country`, so validated data can go straight into the cast; array names such as `rows[0][phone]` post `rows[0][phone_country]`. After a failed validation the number and the country come back from `old()`. Every other attribute goes to the element (see the tel3 README); `input-class` styles the visible input. Apps that bundle with Vite can skip `@tel3Scripts` and `import '@ozankurt/tel3/element'` instead.

Livewire: `<x-tel3::input name="phone" wire:model.blur="phone" />` binds the E.164 value; the component adds `wire:ignore` so re-renders keep the widget. Prefer `.blur` or `.live.debounce` over plain `.live`.

## Validation

```php
use OzanKurt\Tel3\Rules\Phone;

$request->validate([
    'phone' => ['required', Phone::make()->countryField('phone_country')->mobile()],
    'fax' => ['nullable', Phone::make()->country('TR', 'DE')->onlyCountries()],
]);
```

String form: `'phone'`, `'phone:TR,DE'`, `'phone:TR,strict'`, `'phone:mobile'`, `'phone:field=phone_country'`.

Numbers with `+` parse on their own. Others try the country field, then the listed countries, then `config('tel3.default_country')`. `countryField('rows.*.country')` resolves `*` to the validated row. Unknown type names throw. Messages ship in en, tr and de (`vendor:publish --tag=tel3-lang`); an app's own `validation.phone` message wins.

## PhoneNumber and the cast

```php
use OzanKurt\Tel3\Casts\AsPhoneNumber;

protected $casts = [
    'phone' => AsPhoneNumber::class.':phone_country', // country column for national input
    'fax' => AsPhoneNumber::class.':TR',              // fixed country
];

$user->phone->national();        // "0532 123 45 67"
$user->phone->international();   // "+90 532 123 45 67"
(string) $user->phone;           // "+905321234567" (stored value)

phone('0532 123 45 67', 'TR')->isOfType('mobile');   // true
```

The cast stores E.164 and throws when you set an invalid number, so validate first. Rows that already hold an invalid value still load and save unchanged, and `toArray()` / JSON give the stored string. A non-E.164 row is rewritten as E.164 on its next save. `PhoneNumber::of()` never throws: check `isValid()` before trusting the formatters.

## Config

`php artisan vendor:publish --tag=tel3-config`

| Key | Default | |
|---|---|---|
| `default_country` | `env('TEL3_DEFAULT_COUNTRY')` | region for numbers without `+` |
| `assets.route` | `'vendor/tel3'` | route prefix that serves the bundled assets; `null` disables it |
| `assets.url` | `env('TEL3_ASSET_URL')` | serve from elsewhere, e.g. after `vendor:publish --tag=tel3-assets` |
| `assets.with_utils` | `true` | bundle the engine into the script (one request) |
| `defaults` | `[]` | default attributes for `<x-tel3::input>` |

## Testing

```bash
composer install
vendor/bin/pest
```
