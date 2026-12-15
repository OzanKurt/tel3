<?php

namespace OzanKurt\Tel3;

use JsonSerializable;
use libphonenumber\NumberParseException;
use libphonenumber\PhoneNumber as LibPhoneNumber;
use libphonenumber\PhoneNumberFormat;
use libphonenumber\PhoneNumberType;
use libphonenumber\PhoneNumberUtil;
use Stringable;

/**
 * An immutable phone number. Parses once, then formats and checks without
 * re-parsing. Numbers without "+" need a country (ISO2).
 */
final class PhoneNumber implements JsonSerializable, Stringable
{
    /** Type names accepted by isOfType() and the Phone rule. */
    public const TYPES = [
        'fixed_line' => PhoneNumberType::FIXED_LINE,
        'mobile' => PhoneNumberType::MOBILE,
        'fixed_line_or_mobile' => PhoneNumberType::FIXED_LINE_OR_MOBILE,
        'toll_free' => PhoneNumberType::TOLL_FREE,
        'premium_rate' => PhoneNumberType::PREMIUM_RATE,
        'shared_cost' => PhoneNumberType::SHARED_COST,
        'voip' => PhoneNumberType::VOIP,
        'personal_number' => PhoneNumberType::PERSONAL_NUMBER,
        'pager' => PhoneNumberType::PAGER,
        'uan' => PhoneNumberType::UAN,
        'voicemail' => PhoneNumberType::VOICEMAIL,
    ];

    private function __construct(
        public readonly string $raw,
        private readonly ?LibPhoneNumber $parsed,
    ) {
    }

    /** @param  string|array<int, string>|null  $country  ISO2 (or several, first that parses validly wins) */
    public static function of(?string $number, string|array|null $country = null): self
    {
        $number = trim((string) $number);
        $util = PhoneNumberUtil::getInstance();
        $countries = array_values(array_filter(array_map(
            static fn ($c) => strtoupper(trim((string) $c)),
            (array) ($country ?: config('tel3.default_country')),
        )));

        if ($number === '') {
            return new self($number, null);
        }

        $first = null;
        foreach (str_starts_with($number, '+') ? [null] : ($countries ?: [null]) as $region) {
            try {
                $parsed = $util->parse($number, $region);
            } catch (NumberParseException) {
                continue;
            }
            if ($util->isValidNumber($parsed)) {
                return new self($number, $parsed);
            }
            $first ??= $parsed;
        }

        return new self($number, $first);
    }

    public function isValid(): bool
    {
        return $this->parsed !== null && PhoneNumberUtil::getInstance()->isValidNumber($this->parsed);
    }

    /** @param  string|array<int, string>  $countries */
    public function isOfCountry(string|array $countries): bool
    {
        $country = $this->country();

        return $country !== null && in_array($country, array_map('strtoupper', (array) $countries), true);
    }

    /** @param  string|array<int, string>  $types  e.g. 'mobile' or ['mobile', 'fixed_line'] */
    public function isOfType(string|array $types): bool
    {
        $type = $this->type();
        if ($type === null) {
            return false;
        }
        $types = array_map('strtolower', (array) $types);

        return in_array($type, $types, true)
            || ($type === 'fixed_line_or_mobile' && array_intersect($types, ['mobile', 'fixed_line']) !== []);
    }

    /** Uppercase ISO2, or null when unknown. */
    public function country(): ?string
    {
        return $this->parsed ? PhoneNumberUtil::getInstance()->getRegionCodeForNumber($this->parsed) : null;
    }

    /** Lowercase type name such as 'mobile', or null. */
    public function type(): ?string
    {
        if (! $this->parsed) {
            return null;
        }
        $type = PhoneNumberUtil::getInstance()->getNumberType($this->parsed);
        $name = array_search($type, self::TYPES, true);

        return $name === false ? null : $name;
    }

    public function e164(): ?string
    {
        return $this->format(PhoneNumberFormat::E164);
    }

    public function international(): ?string
    {
        return $this->format(PhoneNumberFormat::INTERNATIONAL);
    }

    public function national(): ?string
    {
        return $this->format(PhoneNumberFormat::NATIONAL);
    }

    public function rfc3966(): ?string
    {
        return $this->format(PhoneNumberFormat::RFC3966);
    }

    /** Dialable from `$fromCountry`, e.g. national inside the country, international elsewhere. */
    public function formatFor(string $fromCountry): ?string
    {
        return $this->parsed ? PhoneNumberUtil::getInstance()->formatOutOfCountryCallingNumber($this->parsed, strtoupper($fromCountry)) : null;
    }

    public function extension(): ?string
    {
        return $this->parsed?->getExtension() ?: null;
    }

    public function equals(self|string|null $other, string|array|null $country = null): bool
    {
        $other = $other instanceof self ? $other : self::of($other, $country);

        return $this->e164() !== null && $this->e164() === $other->e164();
    }

    private function format(PhoneNumberFormat $format): ?string
    {
        return $this->parsed ? PhoneNumberUtil::getInstance()->format($this->parsed, $format) : null;
    }

    public function __toString(): string
    {
        return $this->e164() ?? $this->raw;
    }

    /** @return array{e164: ?string, international: ?string, national: ?string, country: ?string, type: ?string, valid: bool} */
    public function jsonSerialize(): array
    {
        return [
            'e164' => $this->e164(),
            'international' => $this->international(),
            'national' => $this->national(),
            'country' => $this->country(),
            'type' => $this->type(),
            'valid' => $this->isValid(),
        ];
    }
}
