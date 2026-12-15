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
        ->toContain('hidden-phone="phone"')
        ->not->toContain(' name="phone"')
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

it('loads and saves rows that hold an invalid legacy value', function () {
    $c = (new Contact())->setRawAttributes(['phone' => '123'], true);
    expect((string) $c->phone)->toBe('123')
        ->and($c->toArray()['phone'])->toBe('123')
        ->and($c->isDirty())->toBeFalse();
});

it('serializes as the stored string', function () {
    $c = new Contact(['phone' => '+905321234567']);
    expect($c->toArray()['phone'])->toBe('+905321234567')
        ->and(json_decode($c->toJson(), true)['phone'])->toBe('+905321234567');
});

it('restores the old country over initial-country and supports array names', function () {
    session()->flashInput(['rows' => [['phone' => '+4930123456', 'phone_country' => 'de']]]);
    $this->app['request']->setLaravelSession(app('session.store'));
    $html = Blade::render('<x-tel3::input name="rows[0][phone]" initial-country="tr" />');
    expect($html)->toContain('hidden-country="rows[0][phone_country]"')
        ->toContain('initial-country="de"')
        ->toContain('value="+4930123456"');
});

it('ignores array old input instead of failing', function () {
    session()->flashInput(['phone' => ['x'], 'phone_country' => ['y']]);
    $this->app['request']->setLaravelSession(app('session.store'));
    expect(Blade::render('<x-tel3::input name="phone" />'))->toContain('<tel3-input');
});

it('adds wire:ignore with wire:model', function () {
    expect(Blade::render('<x-tel3::input name="phone" wire:model="phone" />'))->toContain('wire:ignore');
});

it('answers 304 and refuses null bytes', function () {
    $etag = $this->get('/vendor/tel3/tel3.css?v=1')->assertHeader('X-Content-Type-Options', 'nosniff')->headers->get('ETag');
    $this->get('/vendor/tel3/tel3.css?v=1', ['If-None-Match' => $etag])->assertStatus(304);
    $this->get('/vendor/tel3/tel3.css%00.js')->assertNotFound();
});

it('links a theme stylesheet on request', function () {
    expect(Blade::render("@tel3Scripts('bootstrap5')"))->toContain('/vendor/tel3/themes/bootstrap5.css?v=');
});

it('escapes old input so it cannot break out of the attribute', function () {
    session()->flashInput(['phone' => '"><script>alert(1)</script>', 'phone_country' => '"onfocus="x']);
    $this->app['request']->setLaravelSession(app('session.store'));
    $html = Blade::render('<x-tel3::input name="phone" />');
    expect($html)->not->toContain('<script>')->not->toContain('"onfocus')->toContain('value="&quot;&gt;&lt;script&gt;');
});
