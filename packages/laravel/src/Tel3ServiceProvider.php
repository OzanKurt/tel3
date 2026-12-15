<?php

namespace OzanKurt\Tel3;

use Illuminate\Support\Facades\Blade;
use Illuminate\Support\Facades\Route;
use OzanKurt\Tel3\Http\AssetController;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\ServiceProvider;
use OzanKurt\Tel3\Rules\Phone;

class Tel3ServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../config/tel3.php', 'tel3');
    }

    public function boot(): void
    {
        $this->loadViewsFrom(__DIR__.'/../resources/views', 'tel3');
        $this->loadTranslationsFrom(__DIR__.'/../lang', 'tel3');
        Blade::componentNamespace('OzanKurt\\Tel3\\View\\Components', 'tel3');

        if ($route = config('tel3.assets.route')) {
            Route::get(trim($route, '/').'/{path}', AssetController::class)->where('path', '.*')->name('tel3.asset');
        }
        // @tel3Scripts: stylesheet + script tags pointing at this app's own domain.
        Blade::directive('tel3Scripts', fn () => '<?php echo \\OzanKurt\\Tel3\\Tel3ServiceProvider::scripts(); ?>');

        // String form: 'phone', 'phone:TR,DE', 'phone:TR,mobile', 'phone:field=phone_country,mobile'.
        Validator::extend('phone', function (string $attribute, mixed $value, array $parameters, $validator): bool {
            $rule = Phone::make()->setData($validator->getData());
            $countries = [];
            $types = [];
            foreach ($parameters as $p) {
                if (str_starts_with($p, 'field=')) {
                    $rule->countryField(substr($p, 6));
                } elseif (preg_match('/^[A-Za-z]{2}$/', $p)) {
                    $countries[] = $p;
                } elseif ($p === 'strict') {
                    $rule->onlyCountries();
                } else {
                    $types[] = $p;
                }
            }

            return $rule->country(...$countries)->type(...$types)->passes($value);
        });
        // Apps can override the message in lang/*/validation.php; otherwise use the package's.
        Validator::replacer('phone', fn (string $message, string $attribute, string $rule, array $parameters, $validator) => $message === 'validation.phone'
            ? trans('tel3::validation.phone', ['attribute' => $validator->getDisplayableAttribute($attribute)])
            : $message);

        if ($this->app->runningInConsole()) {
            $this->publishes([__DIR__.'/../config/tel3.php' => $this->app->configPath('tel3.php')], 'tel3-config');
            $this->publishes([__DIR__.'/../lang' => $this->app->langPath('vendor/tel3')], 'tel3-lang');
            $this->publishes([__DIR__.'/../resources/views' => $this->app->resourcePath('views/vendor/tel3')], 'tel3-views');
            $this->publishes([__DIR__.'/../resources/dist' => $this->app->publicPath('vendor/tel3')], 'tel3-assets');
        }
    }

    /** Tags for the bundled assets; the file's mtime busts caches after upgrades. */
    public static function scripts(): string
    {
        $script = config('tel3.assets.with_utils', true) ? 'tel3-with-utils.global.js' : 'tel3.global.js';
        $url = static function (string $file): string {
            $v = @filemtime(__DIR__.'/../resources/dist/'.$file) ?: '0';
            $base = config('tel3.assets.url') ?: url(trim((string) config('tel3.assets.route'), '/'));

            return e(rtrim($base, '/').'/'.$file.'?v='.$v);
        };

        return '<link rel="stylesheet" href="'.$url('tel3.css').'"><script src="'.$url($script).'" defer></script>';
    }
}
