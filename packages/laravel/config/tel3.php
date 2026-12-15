<?php

return [
    /*
    | Region used to parse numbers typed without "+" when a rule or the
    | PhoneNumber object gets no country. Null means such numbers are invalid.
    */
    'default_country' => env('TEL3_DEFAULT_COUNTRY'),

    /*
    | The script-tag build, its engine, CSS and flags ship inside this package
    | and are served by the package's own route, so no request ever leaves your
    | domain (a CDN would receive every visitor's IP: a KVKK/GDPR problem).
    | Set 'url' to serve them elsewhere (after vendor:publish --tag=tel3-assets).
    | Apps that use Vite import '@ozankurt/tel3/element' and '@ozankurt/tel3/css'.
    */
    'assets' => [
        'route' => 'vendor/tel3',
        'url' => env('TEL3_ASSET_URL'),
        // Bundle the engine into the script (one file, ~51 KB gzip) or load it on first use.
        'with_utils' => true,
    ],

    /*
    | Default attributes for <x-tel3::input>, e.g. ['initial-country' => 'tr',
    | 'preferred-countries' => 'tr,de', 'separate-dial-code' => true].
    */
    'defaults' => [],
];
