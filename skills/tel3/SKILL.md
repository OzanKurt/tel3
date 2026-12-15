---
name: tel3
description: Use when adding, configuring or debugging an international phone number input built with @ozankurt/tel3 (JS, React, Vue, Angular, Svelte, Alpine, jQuery, <tel3-input>) or ozankurt/laravel-tel3 (Laravel validation, cast, Blade component), or when migrating from intl-tel-input.
---

# tel3

Phone input that stores E.164 (`+905321234567`), validates with a bundled libphonenumber-js engine and makes no third-party requests. Server side, `ozankurt/laravel-tel3` validates and stores the same value.

## Pick the integration

| Stack | Use |
|---|---|
| Bundler, plain JS | `createTel3('#phone', { loadUtils: () => import('@ozankurt/tel3/utils') })` + `import '@ozankurt/tel3/css'` |
| React | `import Tel3Input from '@ozankurt/tel3/react'`; `value` / `onChange(number, details)` |
| Vue 3 | `import { Tel3Input } from '@ozankurt/tel3/vue'`; `v-model` |
| Angular | `Tel3Directive` from `@ozankurt/tel3/angular` on `<input tel3>`; works with `formControl` / `ngModel`, adds a validator |
| Svelte | `use:tel3={{ options, onChange }}` from `@ozankurt/tel3/svelte` |
| Alpine | `Alpine.plugin(tel3Plugin)` (default export of `@ozankurt/tel3/alpine`), then `x-tel3="{...}"` or `x-data="tel3({...})"` + `x-modelable="number"` |
| jQuery | `import { install } from '@ozankurt/tel3/jquery'; install($)` (automatic with `window.jQuery`); `$(el).tel3(options)`, `$(el).tel3('getNumber')` |
| Plain HTML, Livewire, htmx | `<tel3-input name="phone" initial-country="tr">` from `@ozankurt/tel3/element`; the form posts E.164 under `name` and `el.value` is E.164; add `wire:ignore` with Livewire |
| No bundler | copy `dist/` to your server, load `tel3-with-utils.global.js` (global `Tel3`) |
| Laravel | `composer require ozankurt/laravel-tel3`, `@tel3Scripts` in `<head>`, `<x-tel3::input name="phone" />` |
| Existing intl-tel-input code | `import intlTelInput from '@ozankurt/tel3/compat'`; same options, methods, events; `getNumberType()` / `getValidationError()` return v29 strings |

## Rules

- Always pass `loadUtils` (or use a `with-utils` build). Without the engine, `isValid()` returns `null` and nothing formats.
- `utils` (37 KB gzip) is enough for validation and formatting. Use `utils-max` only for `getNumberType()` or `allowedNumberTypes`.
- Store and submit `getNumber()` (E.164). Never parse the visible text yourself.
- Validate again on the server. With Laravel: `Phone::make()->countryField('phone_country')`; the Blade component already posts `phone_country`.
- Do not load flags or scripts from a CDN. Serve `dist/` (or use the Laravel asset route). `geoIpLookup` is the only network call and only if you write it.
- Flags: default `'svg'` needs a bundler (one chunk per flag). Script-tag builds use `dist/flags/{iso2}.svg` automatically. `'emoji'` shows letters on Windows.
- Listen with `tel.on('input' | 'countrychange' | 'validate', fn)` or DOM events `tel3:input` etc. on the input. `input` fires for user edits only; `setNumber()` never echoes, so two-way bindings need no loop guard.
- Call `destroy()` when the input leaves the page in a plain-JS setup; adapters do it for you.

## Recipes

```js
// Turkish site, TR first, mobile numbers only, native browser validation
createTel3('#phone', {
    initialCountry: 'tr',
    preferredCountries: ['tr'],
    allowedNumberTypes: ['MOBILE'],
    nativeValidation: true,
    loadUtils: () => import('@ozankurt/tel3/utils-max'),
});
```

```php
// Laravel: validate, then store E.164
$data = $request->validate(['phone' => ['required', Phone::make()->countryField('phone_country')->mobile()]]);
$user->update(['phone' => phone($data['phone'], $request->input('phone_country'))->e164()]);
```

## Debugging

| Symptom | Cause |
|---|---|
| `isValid()` is `null` | engine not loaded: pass `loadUtils` or await `tel.ready` |
| Letters instead of flags | `flags: 'emoji'` on Windows, or `flags: 'url'` without `flagUrl` |
| Huge flags in the dropdown | `tel3.css` not loaded |
| `getNumberType()` is `null` | needs `utils-max` |
| Placeholder is a mobile number | by design: the engine has mobile examples only |
| Laravel `/vendor/tel3/...` 404 | `tel3.assets.route` set to `null`, or route cache from before install |

Full options, methods and events: the package README.
