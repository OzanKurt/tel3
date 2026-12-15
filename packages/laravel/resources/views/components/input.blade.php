@php
    $countryName = $countryInputName();
    $old = old(\OzanKurt\Tel3\View\Components\Input::dotted($name), $value);
    $oldCountry = $countryName ? old(\OzanKurt\Tel3\View\Components\Input::dotted($countryName)) : null;
    $wireModel = collect($attributes->getAttributes())->keys()->contains(fn ($k) => str_starts_with($k, 'wire:model'));
    // Defaults < the tag's own attributes < what the component computes.
    // The bag prints values as they are; tag attributes arrive escaped, so escape what is computed here (old input is user data).
    $esc = fn (array $a) => array_map(fn ($v) => is_string($v) ? e($v) : $v, $a);
    $attrs = array_merge($esc(config('tel3.defaults', [])), $attributes->getAttributes(), $esc(array_filter([
        'hidden-phone' => $name,
        'value' => is_string($old) ? $old : null,
        'hidden-country' => $countryName,
        'initial-country' => is_string($oldCountry) && $oldCountry !== '' ? $oldCountry : null,
        'wire:ignore' => $wireModel ?: null,
    ], fn ($v) => $v !== null && $v !== '')));
    unset($attrs['name']);
@endphp
<tel3-input {{ new \Illuminate\View\ComponentAttributeBag($attrs) }}></tel3-input>
