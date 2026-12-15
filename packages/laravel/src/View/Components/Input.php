<?php

namespace OzanKurt\Tel3\View\Components;

use Illuminate\Contracts\View\View;
use Illuminate\View\Component;

/**
 * <x-tel3::input name="phone" initial-country="tr" separate-dial-code input-class="form-control" />
 *
 * Renders the <tel3-input> element. The form posts the E.164 number under
 * `name` (a hidden input; the visible one has no name) and the country under
 * "{name}_country", so validated data can go straight into AsPhoneNumber.
 * Array names work: "rows[0][phone]" posts "rows[0][phone_country]".
 * old() input is restored, country included. Every other attribute goes to
 * the element. With wire:model the element gets wire:ignore so Livewire
 * re-renders keep the widget.
 */
class Input extends Component
{
    public function __construct(
        public string $name,
        public ?string $value = null,
        public string|bool|null $countryInput = null,
    ) {
    }

    public function countryInputName(): ?string
    {
        if ($this->countryInput === false || $this->countryInput === 'false') {
            return null;
        }
        if (is_string($this->countryInput) && $this->countryInput !== '') {
            return $this->countryInput;
        }

        return str_ends_with($this->name, ']')
            ? substr($this->name, 0, -1).'_country]'
            : $this->name.'_country';
    }

    /** "rows[0][phone]" => "rows.0.phone", the key old() understands. */
    public static function dotted(string $name): string
    {
        return trim(str_replace(['[]', '[', ']'], ['', '.', ''], $name), '.');
    }

    public function render(): View
    {
        return view('tel3::components.input');
    }
}
