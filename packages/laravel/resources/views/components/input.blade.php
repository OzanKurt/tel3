@php
    $defaults = config('tel3.defaults', []);
    $countryName = $countryInputName();
    $current = old($name, $value);
    $merged = $attributes->merge(array_filter([
        'name' => $name,
        'value' => $current,
        'hidden-country' => $countryName,
        'country' => $countryName ? old($countryName) : null,
    ], fn ($v) => $v !== null && $v !== ''))->merge($defaults);
@endphp
<tel3-input {{ $merged }}></tel3-input>
