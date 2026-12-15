<?php

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Blade;
use OzanKurt\Tel3\Casts\AsPhoneNumber;
use OzanKurt\Tel3\PhoneNumber;

class Contact extends Model
{
    protected $guarded = [];

    protected $casts = ['phone' => AsPhoneNumber::class.':phone_country', 'fax' => AsPhoneNumber::class.':DE'];
}

it('stores E.164 and returns a PhoneNumber', function () {
    $c = new Contact(['phone_country' => 'TR']);
    $c->phone = '0532 123 45 67';
    $c->fax = '030 123456';
    expect($c->getAttributes()['phone'])->toBe('+905321234567')
        ->and($c->getAttributes()['fax'])->toBe('+4930123456')
        ->and($c->phone)->toBeInstanceOf(PhoneNumber::class)
        ->and($c->phone->national())->toBe('0532 123 45 67');
    $c->phone = null;
    expect($c->phone)->toBeNull();
});

it('refuses invalid numbers', function () {
    $c = new Contact();
    $c->phone = '123';
})->throws(InvalidArgumentException::class);

it('renders the blade component', function () {
    config(['tel3.defaults' => ['preferred-countries' => 'tr,de']]);
    $html = Blade::render('<x-tel3::input name="phone" value="+905321234567" initial-country="tr" separate-dial-code class="form-control" />');
    expect($html)->toContain('<tel3-input')
        ->toContain('name="phone"')
        ->toContain('value="+905321234567"')
        ->toContain('hidden-country="phone_country"')
        ->toContain('initial-country="tr"')
        ->toContain('preferred-countries="tr,de"')
        ->toContain('separate-dial-code');
});

it('prints tags for its own assets, never a CDN', function () {
    $html = Blade::render('@tel3Scripts');
    expect($html)->toContain('/vendor/tel3/tel3-with-utils.global.js?v=')
        ->toContain('/vendor/tel3/tel3.css?v=')
        ->not->toContain('cdn');
});

it('serves bundled assets and refuses traversal', function () {
    $this->get('/vendor/tel3/flags/tr.svg')->assertOk()->assertHeader('Content-Type', 'image/svg+xml');
    $this->get('/vendor/tel3/tel3.css')->assertOk();
    $this->get('/vendor/tel3/tel3-with-utils.global.js')->assertOk();
    $this->get('/vendor/tel3/../composer.json')->assertNotFound();
    $this->get('/vendor/tel3/..%2F..%2Fcomposer.json')->assertNotFound();
    $this->get('/vendor/tel3/README.md')->assertNotFound();
});
