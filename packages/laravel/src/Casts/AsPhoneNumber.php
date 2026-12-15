<?php

namespace OzanKurt\Tel3\Casts;

use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Contracts\Database\Eloquent\SerializesCastableAttributes;
use Illuminate\Database\Eloquent\Model;
use InvalidArgumentException;
use OzanKurt\Tel3\PhoneNumber;

/**
 * Stores E.164 and returns a PhoneNumber.
 *
 *   protected $casts = ['phone' => AsPhoneNumber::class];
 *   protected $casts = ['phone' => AsPhoneNumber::class.':phone_country'];   // country column for national input
 *   protected $casts = ['phone' => AsPhoneNumber::class.':TR'];              // fixed default country
 *
 * Setting an invalid number throws, so bad data never reaches the column;
 * validate first with the Phone rule. Rows that already hold an invalid value
 * still load and save unchanged. Serializes (toArray, JSON) as the stored string.
 */
class AsPhoneNumber implements CastsAttributes, SerializesCastableAttributes
{
    public function __construct(protected ?string $country = null)
    {
    }

    public function get(Model $model, string $key, mixed $value, array $attributes): ?PhoneNumber
    {
        return $value === null || $value === '' ? null : PhoneNumber::of((string) $value, $this->countryFor($attributes));
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        if ($value instanceof PhoneNumber) {
            // An object read from the column goes back as it came, even when the stored value was never valid.
            return $value->isValid() ? $value->e164() : $value->raw;
        }
        if (! is_string($value) && ! is_int($value)) {
            throw new InvalidArgumentException("Invalid phone number for [{$key}].");
        }
        $phone = PhoneNumber::of((string) $value, $this->countryFor($attributes));
        if (! $phone->isValid()) {
            throw new InvalidArgumentException("Invalid phone number for [{$key}].");
        }

        return $phone->e164();
    }

    public function serialize(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        return $value instanceof PhoneNumber ? (string) $value : $value;
    }

    /** @param  array<string, mixed>  $attributes */
    protected function countryFor(array $attributes): ?string
    {
        if ($this->country === null) {
            return null;
        }
        // A column name wins over an ISO2 code, so a column called "cc" still works.
        if (array_key_exists($this->country, $attributes)) {
            $value = $attributes[$this->country];

            return is_string($value) ? $value : null;
        }

        return preg_match('/^[A-Za-z]{2}$/', $this->country) ? $this->country : null;
    }
}
