<?php

namespace Tests\Feature;

use App\Services\HomepageService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class HomepageSectionsTest extends TestCase
{
    use DatabaseTransactions;
    public function test_homepage_returns_category_product_showcase_with_products(): void
    {
        HomepageService::clearCache();
        HomepageService::ensureCategoryShowcaseSection();

        $res = $this->getJson('/api/v1/homepage');
        $res->assertOk()->assertJsonPath('success', true);

        $sections = collect($res->json('data.sections', []));
        $showcase = $sections->firstWhere('key', 'category_product_showcase');

        $this->assertNotNull($showcase, 'category_product_showcase section should be present on homepage');
        $this->assertIsArray($showcase['data']['showcases'] ?? null);
        $this->assertGreaterThanOrEqual(1, count($showcase['data']['showcases']));
    }
}
