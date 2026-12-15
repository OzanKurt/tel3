<?php

use OzanKurt\Tel3\PhoneNumber;

it('parses international numbers without a country', function () {
    $p = PhoneNumber::of('+90 532 123 45 67');
    expect($p->isValid())->toBeTrue()
        ->and($p->e164())->toBe('+905321234567')
        ->and($p->international())->toBe('+90 532 123 45 67')
        ->and($p->national())->toBe('0532 123 45 67')
        ->and($p->country())->toBe('TR')
        ->and($p->type())->toBe('mobile')
        ->and((string) $p)->toBe('+905321234567');
});

it('parses national numbers with a country, trying several', function () {
    expect(PhoneNumber::of('0532 123 45 67', 'tr')->e164())->toBe('+905321234567')
        ->and(PhoneNumber::of('030 123456', ['TR', 'DE'])->country())->toBe('DE')
        ->and(PhoneNumber::of('0532 123 45 67')->isValid())->toBeFalse();
});

it('uses the configured default country', function () {
    config(['tel3.default_country' => 'DE']);
    expect(PhoneNumber::of('030 123456')->isValid())->toBeTrue();
});

it('checks types, countries and equality', function () {
    $p = phone('+4930123456');
    expect($p->isOfType('fixed_line'))->toBeTrue()
        ->and($p->isOfType('mobile'))->toBeFalse()
        ->and($p->isOfCountry(['de', 'at']))->toBeTrue()
        ->and($p->equals('030 123456', 'DE'))->toBeTrue()
        ->and($p->formatFor('DE'))->toBe('030 123456');
});

it('handles empty and garbage input', function () {
    expect(PhoneNumber::of('')->isValid())->toBeFalse()
        ->and(PhoneNumber::of('not a phone')->e164())->toBeNull()
        ->and(PhoneNumber::of(null)->jsonSerialize()['valid'])->toBeFalse();
});
