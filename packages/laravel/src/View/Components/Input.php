<?php

namespace OzanKurt\Tel3\View\Components;

use Illuminate\Contracts\View\View;
use Illuminate\View\Component;

/**
 * <x-tel3::input name="phone" initial-country="tr" separate-dial-code />
 *
 * Renders the <tel3-input> element with a hidden country input
 * ("{name}_country" by default) so the Phone rule can read it through
 * countryField(). Every attribute is passed to the element; booleans render
 * as bare attributes. old() input is restored automatically.
 */
class Input extends Component
{
    public function __construct(
        public string $name,
        public ?string $value = null,
        public string|false|null $countryInput = null,
    ) {
    }

    public function countryInputName(): ?string
    {
        return $this->countryInput === false ? null : ($this->countryInput ?? $this->name.'_country');
    }

    public function render(): View
    {
        return view('tel3::components.input');
    }
}
