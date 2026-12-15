<?php

namespace OzanKurt\Tel3\Casts;

use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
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
 * validate first with the Phone rule.
 */
class AsPhoneNumber implements CastsAttributes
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
        $phone = $value instanceof PhoneNumber ? $value : PhoneNumber::of((string) $value, $this->countryFor($attributes));
        if (! $phone->isValid()) {
            throw new InvalidArgumentException("Invalid phone number for [{$key}].");
        }

        return $phone->e164();
    }

    /** @param  array<string, mixed>  $attributes */
    protected function countryFor(array $attributes): ?string
    {
        if ($this->country === null) {
            return null;
        }

        return preg_match('/^[A-Za-z]{2}$/', $this->country) ? $this->country : ($attributes[$this->country] ?? null);
    }
}
