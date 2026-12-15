# @ozankurt/tel3

International telephone input with **zero runtime dependencies** and **zero third-party requests**. A from-scratch successor to [intl-tel-input](https://intl-tel-input.com/), built like [@ozankurt/select3](https://github.com/OzanKurt/select3): TypeScript, tree-shakeable ESM, full WAI-ARIA, and adapters for every common stack.

```js
import { createTel3 } from '@ozankurt/tel3';
import '@ozankurt/tel3/css';

const tel = createTel3('#phone', {
    initialCountry: 'auto',
    loadUtils: () => import('@ozankurt/tel3/utils'),
});

tel.getNumber();   // "+905321234567"
tel.isValid();     // true
```

## Why tel3

| | intl-tel-input 29.5 | **tel3** |
|---|---|---|
| Core (min + gzip) | 17.5 KB | **14.4 KB** |
| Validation engine (gzip) | 58.4 KB, one size | **36.9 KB** (`utils`) or 56.7 KB with number types (`utils-max`) |
| Flags | 38 to 87 KB sprite, all at once | **~0.4 KB per flag, only the ones on screen** (inline SVG) |
| Country names | 50+ locale files | **every locale, no data** (`Intl.DisplayNames`) |
| Third-party requests | setup guide uses a CDN and a geo-IP service | **none by default**; every asset ships in the package |
| Search | name | localized name, English name, ISO2 and dial code, diacritics-insensitive |
| Native form validation | no | `nativeValidation: true` sets `setCustomValidity` |
| Web Component | no | `<tel3-input>` |
| Adapters | React, Vue, Angular, Svelte | React, Vue, Angular, Svelte, **Alpine, jQuery, Web Component, Laravel** |
| Migration | | `@ozankurt/tel3/compat` takes intl-tel-input options and methods |

Sizes are measured from the builds (`npm run build` prints them).

## Privacy (KVKK / GDPR)

A request to a CDN sends the visitor's IP address to that CDN. tel3 makes none:

- Flags are inline SVG chunks bundled with your app, or files in `dist/flags` served from your own domain.
- The engine is a local module (`@ozankurt/tel3/utils`).
- `initialCountry: 'auto'` guesses from the browser language (`navigator.languages`) on the device. It only calls a server if you pass your own `geoIpLookup`.

## Install

```bash
npm install @ozankurt/tel3
```

Without a bundler, copy `dist/` to your server and load the script-tag build; it finds `utils.js` and `flags/` next to itself:

```html
<link rel="stylesheet" href="/vendor/tel3/tel3.css">
<script src="/vendor/tel3/tel3-with-utils.global.js"></script>
<script>Tel3.createTel3('#phone', { initialCountry: 'tr' });</script>
```

Laravel apps get this for free from [ozankurt/laravel-tel3](packages/laravel/README.md).

## Options

| Option | Default | |
|---|---|---|
| `initialCountry` | `'auto'` | ISO2, `'auto'` (browser language, then `geoIpLookup`) or `''` |
| `geoIpLookup` | | `async () => iso2` or `(success, failure) => void`, called once per page |
| `onlyCountries` / `excludeCountries` | `[]` | ISO2 lists |
| `preferredCountries` | `[]` | pinned above a divider |
| `countryOrder` | `[]` | sorted first in the main list |
| `separateDialCode` | `false` | dial code beside the flag, national number in the input |
| `allowDropdown` | `true` | let the user change country |
| `countrySearch` | `true` | search box in the dropdown |
| `countrySelectorMode` | `'auto'` | `'dropdown'`, `'fullscreen'`, or fullscreen on narrow screens |
| `fullscreenQuery` | `'(max-width: 500px)'` | media query for `'auto'` |
| `dropdownParent` | `'auto'` | `'self'`, `'body'`, an element; `'auto'` portals into a modal ancestor |
| `flags` | `'svg'` | `'svg'`, `'url'`, `'emoji'` (Windows shows letters), `'none'` |
| `flagUrl` | | template for `flags: 'url'`, e.g. `'/vendor/tel3/flags/{iso2}.svg'` |
| `formatAsYouType` | `true` | needs the engine |
| `displayFormat` | `'auto'` | reformat on blur: keep the user's style, `'national'` or `'international'` |
| `strictMode` | `false` | drop characters that cannot be part of a number, refuse too-long numbers |
| `allowExtensions` | `true` | accept `ext. 123` |
| `allowPhonewords` | `false` | accept letters (1-800-FLOWERS) |
| `internationalPrefix00` | `true` | treat a leading `00` as `+` |
| `autoPlaceholder` | `'polite'` | example-number placeholder; `'polite'` keeps your own |
| `customPlaceholder` | | `(example, iso2) => string` |
| `allowedNumberTypes` | | e.g. `['MOBILE']`; needs `utils-max` |
| `nativeValidation` | `false` | write errors to the input's validity |
| `validateOn` | `'blur'` | when to set `aria-invalid`: `'blur'`, `'input'`, `'off'` |
| `hiddenInputs` | | `{ phone, country }` or `(name) => ({ phone, country })` |
| `loadUtils` | | `() => import('@ozankurt/tel3/utils')` |
| `countryNameLocale` | document `lang` | locale for country names |
| `countryNameOverrides` | `{}` | e.g. `{ tr: 'Türkiye' }` |
| `i18n` | English | UI strings, see [Localization](#localization) |
| `theme` | | `'bootstrap5'`, `'bootstrap4'`, `'tailwind'` |
| `containerClass` | | extra class on the wrapper |

Global defaults: `Tel3.defaults.flags = 'emoji'`.

## Methods

| Method | |
|---|---|
| `getNumber(format?)` | `'E164'` (default), `'INTERNATIONAL'`, `'NATIONAL'`, `'RFC3966'`; `''` when empty or unparseable |
| `setNumber(number)` | an international number also selects its country |
| `getCountry()` / `setCountry(iso2)` | `{ iso2, dialCode, name }` |
| `isValid()` | `null` until the engine has loaded |
| `isPossible()` | length-only check |
| `getValidationError()` | `'TOO_SHORT'`, `'TOO_LONG'`, `'INVALID_COUNTRY'`, `'NOT_A_NUMBER'`, `'INVALID_LENGTH'`, `'INVALID'` or `null` |
| `getNumberType()` | `'MOBILE'`, `'FIXED_LINE'`, ...; needs `utils-max` |
| `getExtension()` | |
| `validate()` | run validation now (aria-invalid, native validity, `validate` event) |
| `open()` / `close()` | the country picker |
| `setDisabled(bool)` / `setReadonly(bool)` | also follows the input's own attributes |
| `setOptions(partial)` | |
| `destroy()` | restores the original input |
| `ready` | promise: engine and auto country settled |

## Events

`tel.on(name, handler)` returns an unsubscribe function. The same events fire on the input as bubbling DOM events named `tel3:<name>`.

| Event | Payload |
|---|---|
| `input` | `{ number, valid }` |
| `countrychange` | `{ country }` |
| `validate` | `{ valid, error }` |
| `open`, `close`, `ready`, `destroy` | |

## Frameworks

```tsx
// React (tested on 18), StrictMode-safe
import Tel3Input from '@ozankurt/tel3/react';
<Tel3Input name="phone" value={phone} onChange={(number, { valid }) => setPhone(number)} options={{ initialCountry: 'tr' }} />
```

```vue
<!-- Vue 3 -->
<script setup>import { Tel3Input } from '@ozankurt/tel3/vue';</script>
<Tel3Input v-model="phone" name="phone" :options="{ initialCountry: 'tr' }" />
```

```ts
// Angular: standalone directive, ControlValueAccessor + Validator, AOT-ready (partial compilation)
import { Tel3Directive } from '@ozankurt/tel3/angular';
// <input type="tel" [formControl]="phone" tel3 [tel3Options]="{ initialCountry: 'tr' }">
```

```svelte
<script>import { tel3 } from '@ozankurt/tel3/svelte';</script>
<input type="tel" use:tel3={{ options: { initialCountry: 'tr' }, onChange: (n) => (phone = n) }} />
```

```html
<!-- Alpine -->
<div x-data="tel3({ initialCountry: 'tr' })" x-modelable="number" x-model="form.phone">
    <input type="tel" x-ref="input">
</div>
<!-- or simply: <input type="tel" x-tel3="{ initialCountry: 'tr' }"> -->
```

```js
// jQuery
import '@ozankurt/tel3/jquery';
$('#phone').tel3({ initialCountry: 'tr' });
$('#phone').tel3('getNumber');
```

```html
<!-- Web Component: any HTML, Livewire (wire:model reads the E.164 value), htmx -->
<script type="module">import '@ozankurt/tel3/element';</script>
<tel3-input name="phone" initial-country="tr" separate-dial-code hidden-country="phone_country"></tel3-input>
```

## Migrating from intl-tel-input

```js
import intlTelInput from '@ozankurt/tel3/compat';

const iti = intlTelInput(input, { initialCountry: 'auto', separateDialCode: true, showFlags: true });
iti.getNumber(intlTelInput.utils.numberFormat.E164);
input.addEventListener('countrychange', () => iti.getSelectedCountry());
```

The compat layer maps option names from v17 to v29 (`allowNumberExtensions`, `placeholderNumberPolicy`, `initialCountryLookup` / `geoIpLookup`, `uiTranslations` / `i18n`, `hiddenInput(s)`, `nationalMode`, `useFullscreenPopup`, ...), keeps the method names and numeric enums, and fires `countrychange`, `open:countrydropdown`, `close:countrydropdown`. It always uses tel3's engine; intl-tel-input's `utils.js` is not compatible.

## Localization

Country names come from `Intl.DisplayNames` for any locale. UI strings ship in en, tr, de, fr and es:

```js
import { setLocale } from '@ozankurt/tel3';
import tr from '@ozankurt/tel3/i18n/tr';
setLocale(tr);
```

## Theming

Colors come from the same `--color-*` tokens as select3 (`--color-surface`, `--color-content`, `--color-border`, `--color-primary-500`, ...) with light and dark fallbacks. Presets: `@ozankurt/tel3/themes/bootstrap5`, `bootstrap4`, `tailwind`, enabled per instance with `theme`. RTL uses logical properties throughout.

## Known limits

- Placeholder examples are mobile numbers: libphonenumber-js ships no fixed-line examples.
- `strictMode` keeps digits and a leading `+` only, so extensions cannot be typed in strict mode.
- `getNumberType()` and `allowedNumberTypes` need `utils-max`.

## Development

```bash
npm install
npm test          # vitest + jsdom
npm run build     # data, ESM + script-tag builds, Angular, assets, size report
```

Examples: `examples/index.html` (script-tag build) and `examples/esm.html` (ESM), served over HTTP.

## License

MIT. Bundled third-party code and data: see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
