<?php

namespace OzanKurt\Tel3\Rules;

use Closure;
use Illuminate\Contracts\Validation\DataAwareRule;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Support\Arr;
use OzanKurt\Tel3\PhoneNumber;

/**
 * Phone validation rule.
 *
 *   'phone' => ['required', Phone::make()->countryField('phone_country')->type('mobile')]
 *   'phone' => ['required', (new Phone)->country('TR', 'DE')->onlyCountries()]
 *
 * Numbers with "+" parse on their own; others use the country field's value,
 * then the listed countries, then config('tel3.default_country').
 */
class Phone implements DataAwareRule, ValidationRule
{
    /** @var array<int, string> */
    protected array $countries = [];

    protected ?string $countryField = null;

    /** @var array<int, string> */
    protected array $types = [];

    protected bool $restrictCountries = false;

    /** @var array<string, mixed> */
    protected array $data = [];

    public static function make(): static
    {
        return new static();
    }

    public function country(string ...$countries): static
    {
        $this->countries = array_map('strtoupper', $countries);

        return $this;
    }

    /** Read the country from another input, e.g. tel3's hidden country input. */
    public function countryField(string $field): static
    {
        $this->countryField = $field;

        return $this;
    }

    public function type(string ...$types): static
    {
        $this->types = array_map('strtolower', $types);

        return $this;
    }

    public function mobile(): static
    {
        return $this->type('mobile');
    }

    public function fixedLine(): static
    {
        return $this->type('fixed_line');
    }

    /** Reject valid numbers from countries not listed in country(). */
    public function onlyCountries(bool $restrict = true): static
    {
        $this->restrictCountries = $restrict;

        return $this;
    }

    public function setData(array $data): static
    {
        $this->data = $data;

        return $this;
    }

    public function passes(mixed $value): bool
    {
        if (! is_string($value) && ! is_int($value)) {
            return false;
        }
        $countries = $this->countries;
        if ($this->countryField && ($field = Arr::get($this->data, $this->countryField))) {
            array_unshift($countries, strtoupper((string) $field));
        }
        $phone = PhoneNumber::of((string) $value, $countries ?: null);

        return $phone->isValid()
            && (! $this->restrictCountries || ! $this->countries || $phone->isOfCountry($this->countries))
            && (! $this->types || $phone->isOfType($this->types));
    }

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! $this->passes($value)) {
            $fail('tel3::validation.phone')->translate();
        }
    }
}
