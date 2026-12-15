# @ozankurt/tel3

International telephone input with **zero runtime dependencies** and **zero third-party requests**. A from-scratch successor to [intl-tel-input](https://intl-tel-input.com/), built like [@ozankurt/select3](https://github.com/OzanKurt/select3): TypeScript, tree-shakeable ESM, an accessible combobox and listbox (WAI-ARIA patterns, keyboard, screen-reader announcements, forced colors), and adapters for every common stack.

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

Without a bundler, copy `dist/` to your server and load a script-tag build; it finds `utils.js`, `utils-max.js`, `flags/` and the CSS next to itself. `tel3.global.js` loads the engine on first use, `tel3-with-utils.global.js` has it built in. UI strings follow `<html lang>` (en, tr, de, fr, es):

```html
<link rel="stylesheet" href="/vendor/tel3/tel3.css">
<script src="/vendor/tel3/tel3.global.js"></script>
<script>
    Tel3.createTel3('#phone', { initialCountry: 'tr' });
    // Tel3.Tel3.defaults.flags = 'emoji';  Tel3.setLocale(Tel3.locales.de);
</script>
```

Laravel apps get this for free from [ozankurt/laravel-tel3](https://github.com/OzanKurt/laravel-tel3).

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

Global defaults: `import { Tel3 } from '@ozankurt/tel3'; Tel3.defaults.flags = 'emoji';` (script tag: `Tel3.Tel3.defaults`).

`allowExtensions` accepts `ext.`, `x`, `#` and `;ext=`; `getNumber()` never includes the extension, `getExtension()` returns it.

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
| `setOptions(partial)` | rebuilds the list and placeholder; `separateDialCode`, `theme` and `hiddenInputs` are read once |
| `destroy()` | restores the original input |
| `ready` | promise: engine and auto country settled |

## Events

`tel.on(name, handler)` returns an unsubscribe function. The same events fire on the input as bubbling DOM events named `tel3:<name>`.

| Event | Payload |
|---|---|
| `input` | `{ number, valid }`, user edits only (`setNumber` does not fire it) |
| `countrychange` | `{ country }` |
| `validate` | `{ valid, error }` |
| `open`, `close`, `ready`, `destroy` | |

## Frameworks

```tsx
// React 17 to 19, StrictMode-safe, "use client" for Next.js. ref = the Tel3 instance
import Tel3Input from '@ozankurt/tel3/react';
<Tel3Input ref={tel} name="phone" value={phone} onChange={(number, { valid }) => setPhone(number)} options={{ initialCountry: 'tr' }} />
```

```vue
<!-- Vue 3 -->
<script setup>import { Tel3Input } from '@ozankurt/tel3/vue';</script>
<Tel3Input v-model="phone" name="phone" :options="{ initialCountry: 'tr' }" aria-describedby="phone-help" />
<!-- class/style go on the wrapper, other attributes on the input -->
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

```js
import Alpine from 'alpinejs';
import tel3Plugin from '@ozankurt/tel3/alpine';
Alpine.plugin(tel3Plugin);
```

```html
<!-- Alpine -->
<div x-data="tel3({ initialCountry: 'tr' })" x-modelable="number" x-model="form.phone">
    <input type="tel" x-ref="input">
</div>
<!-- or simply: <input type="tel" x-tel3="{ initialCountry: 'tr' }"> -->
```

```js
// jQuery: installs itself on window.jQuery; with a bundled jQuery call install($)
import { install } from '@ozankurt/tel3/jquery';
install($);
$('#phone').tel3({ initialCountry: 'tr' });
$('#phone').tel3('getNumber');
```

```html
<!-- Web Component: any HTML, htmx, Livewire. The form posts E.164 under `name`; el.value is the same number -->
<script type="module">import '@ozankurt/tel3/element';</script>
<tel3-input name="phone" initial-country="tr" separate-dial-code hidden-country="phone_country"></tel3-input>
<!-- Livewire: <tel3-input wire:model.blur="phone" wire:ignore ...>; utils="max" for number types -->
```

## Migrating from intl-tel-input

```js
import intlTelInput from '@ozankurt/tel3/compat';

const iti = intlTelInput(input, { initialCountry: 'auto', separateDialCode: true, showFlags: true });
iti.getNumber(intlTelInput.NUMBER_FORMAT.NATIONAL); // numbers from intlTelInputUtils work too
iti.getNumberType() === intlTelInput.NUMBER_TYPE.MOBILE;
input.addEventListener('countrychange', () => iti.getSelectedCountry());
```

The compat layer maps option names from v17 to v29 (`allowNumberExtensions`, `placeholderNumberPolicy`, `countrySelectorMode`, `initialCountryLookup` / `geoIpLookup`, `uiTranslations` / `i18n` incl. `countryNames`, `hiddenInput(s)`, `nationalMode`, `useFullscreenPopup`, `localizedCountries`, `dropdownContainer`, ...), keeps the method names, `intlTelInput.defaults`, `getAllCountries`, `attachUtils`, and fires `countrychange`, `open:countryselector` / `close:countryselector` and the older `...:countrydropdown`. Like v29, `getNumberType()` and `getValidationError()` return strings (`'MOBILE'`, `'TOO_SHORT'`); code written for v17 to v24 that compares them with `intlTelInputUtils` numbers needs the string constants instead. It always uses tel3's engine; intl-tel-input's `utils.js` is not compatible.

## Localization

Country names come from `Intl.DisplayNames` for any locale. UI strings ship in en, tr, de, fr and es:

```js
import { setLocale } from '@ozankurt/tel3';
import tr from '@ozankurt/tel3/i18n/tr';
setLocale(tr);
```

## Theming

Colors come from the same `--color-*` tokens as select3 (`--color-surface`, `--color-content`, `--color-border`, `--color-primary-500`, ...); set `--tel3-surface`, `--tel3-content`, `--tel3-muted`, `--tel3-border`, `--tel3-primary`, `--tel3-danger`, `--tel3-radius` to override tel3 alone. Dark colors follow the page's `color-scheme`. Presets: `@ozankurt/tel3/themes/bootstrap5`, `bootstrap4`, `tailwind`, enabled per instance with `theme`. RTL uses logical properties throughout.

## Known limits

- Placeholder examples are mobile numbers: libphonenumber-js ships no fixed-line examples.
- `strictMode` keeps digits, a leading `+` and, with `allowExtensions`, the `x` / `#` extension markers.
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
