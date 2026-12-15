<?php

namespace OzanKurt\Tel3\Tests;

use Orchestra\Testbench\TestCase as Orchestra;
use OzanKurt\Tel3\Tel3ServiceProvider;

abstract class TestCase extends Orchestra
{
    protected function getPackageProviders($app): array
    {
        return [Tel3ServiceProvider::class];
    }
}
