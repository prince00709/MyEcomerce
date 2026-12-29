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
        if ($activeDb === 'myecomerce_db' || $activeDb === '') {
            throw new \RuntimeException(
                "Safety guard: refusing to run PHPUnit against live/empty database '{$activeDb}'. Expected 'myecomerce_db_test'."
            );
        }
    }
}
