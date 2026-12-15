<?php

namespace OzanKurt\Tel3;

use Illuminate\Contracts\Validation\Factory;
use Illuminate\Support\Facades\Blade;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;
use OzanKurt\Tel3\Http\AssetController;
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

        // A route prefix of "/" would turn this into a catch-all, so it needs a real segment.
        if (($route = trim((string) config('tel3.assets.route'), '/')) !== '') {
            Route::get($route.'/{path}', AssetController::class)->where('path', '.*')->name('tel3.asset');
        }
        // @tel3Scripts or @tel3Scripts('bootstrap5'): stylesheet(s) + script from this app's own domain.
        Blade::directive('tel3Scripts', fn ($theme) => '<?php echo \\OzanKurt\\Tel3\\Tel3ServiceProvider::scripts('.($theme ?: '').'); ?>');

        // Registered when the validator is first used, so requests that never validate skip it.
        $this->callAfterResolving('validator', fn (Factory $factory) => $this->registerRule($factory));

        if ($this->app->runningInConsole()) {
            $this->publishes([__DIR__.'/../config/tel3.php' => $this->app->configPath('tel3.php')], 'tel3-config');
            $this->publishes([__DIR__.'/../lang' => $this->app->langPath('vendor/tel3')], 'tel3-lang');
            $this->publishes([__DIR__.'/../resources/views' => $this->app->resourcePath('views/vendor/tel3')], 'tel3-views');
            $this->publishes([__DIR__.'/../resources/dist' => $this->app->publicPath('vendor/tel3')], 'tel3-assets');
        }
    }

    /** String form: 'phone', 'phone:TR,DE', 'phone:TR,mobile', 'phone:TR,strict', 'phone:field=phone_country,mobile'. */
    protected function registerRule(Factory $factory): void
    {
        $factory->extend('phone', function (string $attribute, mixed $value, array $parameters, $validator): bool {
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

            return $rule->country(...$countries)->type(...$types)->passes($value, $attribute);
        });
        // Apps can override the message in lang/*/validation.php; otherwise use the package's.
        $factory->replacer('phone', fn (string $message, string $attribute, string $rule, array $parameters, $validator) => $message === 'validation.phone'
            ? trans('tel3::validation.phone', ['attribute' => $validator->getDisplayableAttribute($attribute)])
            : $message);
    }

    /**
     * Tags for the bundled assets; the file's mtime busts caches after upgrades.
     *
     * @param  string|null  $theme  'bootstrap5', 'bootstrap4' or 'tailwind' to add that preset's stylesheet
     */
    public static function scripts(?string $theme = null): string
    {
        $base = config('tel3.assets.url') ?: (trim((string) config('tel3.assets.route'), '/') !== '' ? url(trim((string) config('tel3.assets.route'), '/')) : null);
        if (! $base) {
            return '<!-- tel3: set tel3.assets.route or tel3.assets.url -->';
        }
        $url = static function (string $file) use ($base): string {
            $v = @filemtime(__DIR__.'/../resources/dist/'.$file) ?: '0';

            return e(rtrim($base, '/').'/'.$file.'?v='.$v);
        };
        $script = config('tel3.assets.with_utils', true) ? 'tel3-with-utils.global.js' : 'tel3.global.js';
        $html = '<link rel="stylesheet" href="'.$url('tel3.css').'">';
        if ($theme !== null && preg_match('/^[a-z0-9-]+$/', $theme) && is_file(__DIR__.'/../resources/dist/themes/'.$theme.'.css')) {
            $html .= '<link rel="stylesheet" href="'.$url('themes/'.$theme.'.css').'">';
        }

        return $html.'<script src="'.$url($script).'" defer></script>';
    }
}
