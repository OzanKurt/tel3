# AGENTS.md

Guide for coding agents and contributors working on this repository. Users of the library want [skills/tel3/SKILL.md](skills/tel3/SKILL.md) instead.

## What this is

`@ozankurt/tel3`: an international telephone input with zero runtime dependencies and zero third-party requests, plus `ozankurt/laravel-tel3` in its own repository ([OzanKurt/laravel-tel3](https://github.com/OzanKurt/laravel-tel3), checked out next to this one as `../laravel-tel3`). Working name "tel3"; the final name will replace `tel3` / `Tel3` everywhere in one pass, so keep the name in identifiers, CSS classes (`tel3__*`), events (`tel3:*`) and the element (`<tel3-input>`) consistent.

## Hard rules

- **No third-party requests.** Nothing may load from a CDN or call an external service by default: a CDN receives the visitor's IP (KVKK/GDPR). Flags, the engine and CSS ship in the package. External calls are opt-in and supplied by the integrator (`geoIpLookup`).
- **No runtime dependencies** in the published JS package. `libphonenumber-js` and `country-flag-icons` are devDependencies bundled at build time (`noExternal` in `tsup.config.ts`).
- **Core never imports the engine.** `src/core` talks to `Engine` (`src/engine/types.ts`) only; the engine arrives through `setEngine` / `loadUtils`. Importing `libphonenumber-js` from core would put ~37 KB gzip into every page.
- **PHP namespace is `OzanKurt\Tel3`** (capital K). Composer name stays `ozankurt/laravel-tel3`.
- Code comments and Git content in English. No AI attribution in commits.

## Map

| Path | What |
|---|---|
| `src/core/Tel3.ts` | the instance: DOM, typing and caret, detection, validation, dropdown, keyboard, events |
| `src/data/countries.ts` | country table parsed from `countries.generated.ts`; `detectCountry` without the engine |
| `src/data/names.ts` | `Intl.DisplayNames` names, search folding, locale guess |
| `src/engine/` | `Engine` interface and its libphonenumber-js implementation; `src/utils.ts` (min metadata), `src/utils-max.ts` (max) |
| `src/flags/` | flag painting; `loaders.generated.ts` maps ISO2 to one lazy SVG chunk each |
| `src/compat.ts` | intl-tel-input API on top of tel3 |
| `src/element.ts` | `<tel3-input>` custom element |
| `src/frameworks/` | React, Vue, Alpine, Svelte, jQuery, Angular adapters |
| `src/global*.ts` | script-tag (IIFE) builds; assets resolved next to the script |
| `src/tel3.css`, `src/themes/` | styles; `--t3-*` internal tokens fed by host `--color-*` tokens |
| `scripts/` | data generation, Angular ngc build, asset copy, size report |

Generated (gitignored, rebuilt by `npm run data`, `npm test` and `npm run build`): `src/flags/svg/*`, `src/flags/loaders.generated.ts`. Generated and committed: `src/data/countries.generated.ts`. The build also writes `../laravel-tel3/resources/dist/*`, committed there (the Laravel package must work from a Git checkout).

## Commands

```bash
npm test                 # regenerates data, then vitest (jsdom)
npx tsc --noEmit -p .    # typecheck (Angular is excluded; it builds with ngc)
npm run build            # data, tsup, ngc, assets, size report; rewrites dist and ../laravel-tel3/resources/dist when that checkout exists
cd ../laravel-tel3 && vendor/bin/pest
```

On Windows use `php.exe` from Git Bash. Browser checks: `http://tel3.localhost/examples/` (Laragon vhost, docroot is the repo root); do not start an ad-hoc dev server.

## Conventions

- Adapters create and own the `<input>` inside a container they render (React, Vue) so the framework never fights tel3 over the DOM. Keep it that way.
- Every DOM listener goes through `listen()` so `destroy()` removes it. Every open-only listener goes into `openCleanups`.
- Public events go through `emit()`, which also dispatches `tel3:<name>` on the input.
- New options: add to `Tel3Options` (`src/types.ts`) with a one-line doc, a default in `DEFAULTS`, the README options table, the `<tel3-input>` attribute list if it is a scalar, and the compat mapping if intl-tel-input has an equivalent.
- New UI strings: all five locales in `src/i18n/`.
- Size matters: run `npm run build` and compare the size report before and after a change to core.
- Tests: behavior tests in `tests/*.spec.ts`; use `flags: 'none'` or `'emoji'` in tests to avoid loading 245 chunks.
