<?php

namespace OzanKurt\Tel3\Rules;

use Closure;
use Illuminate\Contracts\Validation\DataAwareRule;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Support\Arr;
use InvalidArgumentException;
use OzanKurt\Tel3\PhoneNumber;

/**
 * Phone validation rule.
 *
 *   'phone' => ['required', Phone::make()->countryField('phone_country')->type('mobile')]
 *   'phone' => ['required', (new Phone)->country('TR', 'DE')->onlyCountries()]
 *   'rows.*.phone' => [Phone::make()->countryField('rows.*.country')]
 *
 * Numbers with "+" parse on their own; others try the country field's value,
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

    /** Read the country from another input, e.g. tel3's hidden country input. "*" matches the validated row. */
    public function countryField(string $field): static
    {
        $this->countryField = $field;

        return $this;
    }

    /** @throws InvalidArgumentException for names not in PhoneNumber::TYPES */
    public function type(string ...$types): static
    {
        $types = array_map('strtolower', $types);
        if ($unknown = array_diff($types, array_keys(PhoneNumber::TYPES))) {
            throw new InvalidArgumentException('Unknown phone number type: '.implode(', ', $unknown).'.');
        }
        $this->types = $types;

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

    /** @param  string|null  $attribute  the validated key, used to resolve "*" in the country field */
    public function passes(mixed $value, ?string $attribute = null): bool
    {
        if (! is_string($value) && ! is_int($value)) {
            return false;
        }
        $countries = $this->countries;
        $field = $this->countryField ? Arr::get($this->data, $this->resolveField($attribute)) : null;
        if (is_string($field) && preg_match('/^[A-Za-z]{2}$/', $field)) {
            array_unshift($countries, strtoupper($field));
        }
        if ($default = config('tel3.default_country')) {
            $countries[] = strtoupper($default);
        }
        $phone = PhoneNumber::of((string) $value, array_values(array_unique($countries)) ?: null);

        return $phone->isValid()
            && (! $this->restrictCountries || ! $this->countries || $phone->isOfCountry($this->countries))
            && (! $this->types || $phone->isOfType($this->types));
    }

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! $this->passes($value, $attribute)) {
            // An app's own validation.phone message wins over the package's.
            $fail(trans()->has('validation.phone') ? 'validation.phone' : 'tel3::validation.phone')->translate();
        }
    }

    /** "rows.*.country" + "rows.3.phone" => "rows.3.country". */
    protected function resolveField(?string $attribute): string
    {
        $field = (string) $this->countryField;
        if ($attribute === null || ! str_contains($field, '*')) {
            return $field;
        }
        $indices = array_values(array_filter(explode('.', $attribute), static fn ($s) => ctype_digit($s)));

        return preg_replace_callback('/\*/', static function () use (&$indices) {
            return array_shift($indices) ?? '*';
        }, $field);
    }
}
