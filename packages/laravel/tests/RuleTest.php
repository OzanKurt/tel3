<?php

use Illuminate\Support\Facades\Validator;
use OzanKurt\Tel3\Rules\Phone;

function check(array $data, array $rules): bool
{
    return Validator::make($data, $rules)->passes();
}

it('validates with the rule object', function () {
    expect(check(['p' => '+905321234567'], ['p' => [Phone::make()]]))->toBeTrue()
        ->and(check(['p' => '+90532'], ['p' => [Phone::make()]]))->toBeFalse()
        ->and(check(['p' => '0532 123 45 67'], ['p' => [Phone::make()->country('TR')]]))->toBeTrue()
        ->and(check(['p' => 12345], ['p' => [Phone::make()]]))->toBeFalse()
        ->and(check(['p' => ['x']], ['p' => [Phone::make()]]))->toBeFalse();
});

it('reads the country from another field, like tel3 hidden inputs', function () {
    $rules = ['p' => [Phone::make()->countryField('p_country')]];
    expect(check(['p' => '0532 123 45 67', 'p_country' => 'tr'], $rules))->toBeTrue()
        ->and(check(['p' => '0532 123 45 67', 'p_country' => 'us'], $rules))->toBeFalse();
});

it('restricts types and countries', function () {
    expect(check(['p' => '+4930123456'], ['p' => [Phone::make()->mobile()]]))->toBeFalse()
        ->and(check(['p' => '+905321234567'], ['p' => [Phone::make()->mobile()]]))->toBeTrue()
        ->and(check(['p' => '+4930123456'], ['p' => [Phone::make()->country('TR')->onlyCountries()]]))->toBeFalse()
        ->and(check(['p' => '+4930123456'], ['p' => [Phone::make()->country('TR')]]))->toBeTrue();
});

it('supports the string rule', function () {
    expect(check(['p' => '0532 123 45 67'], ['p' => 'phone:TR']))->toBeTrue()
        ->and(check(['p' => '+4930123456'], ['p' => 'phone:TR,strict']))->toBeFalse()
        ->and(check(['p' => '+4930123456'], ['p' => 'phone:mobile']))->toBeFalse()
        ->and(check(['p' => '0532 123 45 67', 'c' => 'TR'], ['p' => 'phone:field=c']))->toBeTrue();
});

it('has translated messages', function () {
    $v = Validator::make(['phone_number' => 'x'], ['phone_number' => 'phone']);
    expect($v->errors()->first('phone_number'))->toBe('The phone number field must be a valid phone number.');
    $v = Validator::make(['p' => 'x'], ['p' => [Phone::make()]]);
    expect($v->errors()->first('p'))->toBe('The p field must be a valid phone number.');
    app()->setLocale('tr');
    $v = Validator::make(['telefon' => 'x'], ['telefon' => 'phone']);
    expect($v->errors()->first('telefon'))->toBe('telefon alanı geçerli bir telefon numarası olmalıdır.');
});

it('does not crash on array country input', function () {
    $v = Validator::make(['p' => '05321234567', 'c' => ['x']], ['p' => [Phone::make()->countryField('c')]]);
    expect($v->fails())->toBeTrue();
});

it('resolves wildcards in the country field', function () {
    $v = Validator::make(['rows' => [['p' => '0532 123 45 67', 'c' => 'TR']]], ['rows.*.p' => [Phone::make()->countryField('rows.*.c')]]);
    expect($v->passes())->toBeTrue();
});

it('falls back to the default country', function () {
    config(['tel3.default_country' => 'TR']);
    expect(Phone::make()->country('GB')->passes('0532 123 45 67'))->toBeTrue();
});

it('rejects unknown type names', function () {
    Phone::make()->type('mobil');
})->throws(InvalidArgumentException::class);
