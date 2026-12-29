<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    use CreatesApplication;

    protected function setUp(): void
    {
        parent::setUp();

        $activeDb = (string) config('database.connections.' . config('database.default') . '.database');
        if (
            $activeDb === ''
            || $activeDb === 'db_ecommerce'
            || $activeDb === 'myecomerce_db'
            || !str_ends_with($activeDb, '_test')
        ) {
            throw new \RuntimeException(
                "Safety guard: refusing to run PHPUnit against non-test/live database '{$activeDb}'. Database name must end with '_test' (expected 'db_ecommerce_test')."
            );
        }
    }
}
