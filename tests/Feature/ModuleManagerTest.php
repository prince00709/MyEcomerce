<?php

namespace Tests\Feature;

use App\Services\ModuleManager;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ModuleManagerTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        ModuleManager::clearCache();
        parent::tearDown();
    }
    public function test_core_modules_are_locked_and_saudi_vehicle_are_removed(): void
    {
        ModuleManager::syncRegistry();
        $result = ModuleManager::toggle('core', false);

        $this->assertFalse($result['success']);
        $this->assertTrue(ModuleManager::isEnabled('core'));
        $this->assertTrue(ModuleManager::isEnabled('addons'));
        $this->assertEquals(0, DB::table('modules')->where('key', 'like', 'saudi%')->count());
        $this->assertEquals(0, DB::table('modules')->where('key', 'like', 'vehicle%')->count());
    }

    public function test_parent_off_cascades_and_parent_on_restores_child_states(): void
    {
        ModuleManager::syncRegistry();

        ModuleManager::toggle('marketing', true);
        ModuleManager::toggle('coupons', true);
        ModuleManager::toggle('flash_deals', true);
        ModuleManager::toggle('newsletter', false);

        $preview = ModuleManager::previewToggle('marketing', false);
        $this->assertTrue($preview['allowed']);
        $this->assertNotEmpty($preview['affected_children']);

        $off = ModuleManager::toggle('marketing', false);
        $this->assertTrue($off['success']);
        $this->assertFalse(ModuleManager::isEnabled('marketing'));
        $this->assertFalse(ModuleManager::isEnabled('coupons'));
        $this->assertFalse(ModuleManager::isEnabled('flash_deals'));

        $blocked = $this->getJson('/api/v1/flash-deals');
        $blocked->assertStatus(403)->assertJsonPath('code', 'MODULE_DISABLED');

        $on = ModuleManager::toggle('marketing', true);
        $this->assertTrue($on['success']);
        $this->assertTrue(ModuleManager::isEnabled('marketing'));
        $this->assertTrue(ModuleManager::isEnabled('coupons'));
        $this->assertTrue(ModuleManager::isEnabled('flash_deals'));
        $this->assertFalse(ModuleManager::isEnabled('newsletter'));

        ModuleManager::toggle('newsletter', true);
        $this->assertTrue(ModuleManager::isEnabled('newsletter'));
    }

    public function test_custom_module_crud_lifecycle(): void
    {
        ModuleManager::syncRegistry();
        $key = 'test_custom_gift_cards';
        DB::table('modules')->where('key', $key)->delete();
        ModuleManager::clearCache();

        $created = ModuleManager::createCustom([
            'key' => $key,
            'name' => 'Gift Cards',
            'group_key' => 'custom',
            'description' => 'Digital gift cards',
            'activated' => true,
        ]);
        $this->assertTrue($created['success']);
        $this->assertTrue(ModuleManager::isEnabled($key));

        $updated = ModuleManager::updateCustom($key, ['name' => 'Digital Gift Cards']);
        $this->assertTrue($updated['success']);

        $toggled = ModuleManager::toggle($key, false);
        $this->assertTrue($toggled['success']);
        $this->assertFalse(ModuleManager::isEnabled($key));

        $deleted = ModuleManager::deleteCustom($key);
        $this->assertTrue($deleted['success']);
        $this->assertNull(DB::table('modules')->where('key', $key)->first());
    }
}
