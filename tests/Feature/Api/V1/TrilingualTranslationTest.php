<?php

namespace Tests\Feature\Api\V1;

use App\Models\Language;
use App\Models\User;
use App\Services\Localization;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TrilingualTranslationTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        Localization::clearCache();
    }

    protected function tearDown(): void
    {
        parent::tearDown();
        Localization::clearCache();
    }

    private function admin(): User
    {
        return User::where('user_type', 'admin')->firstOrFail();
    }

    private function asAdmin(): self
    {
        $this->actingAs($this->admin(), 'sanctum');
        return $this;
    }

    public function test_locale_switching_accepts_codes_and_aliases(): void
    {
        foreach (['en' => 'en', 'bd' => 'bd', 'bn' => 'bd', 'sa' => 'sa', 'ar' => 'sa'] as $input => $expected) {
            $this->postJson('/api/v1/locale', ['locale' => $input])
                ->assertOk()
                ->assertJsonPath('data.code', $expected);

            $response = $this->withHeader('X-App-Language', $input)
                ->getJson('/api/v1/bootstrap')
                ->assertOk()
                ->assertJsonPath('data.locale.code', $expected);

            $this->assertSame($expected === 'sa', (bool) $response->json('data.locale.rtl'));
        }

        $this->postJson('/api/v1/locale', ['locale' => 'xx'])->assertStatus(422);
    }

    public function test_default_language_and_fallback(): void
    {
        DB::table('business_settings')->updateOrInsert(
            ['type' => 'DEFAULT_LANGUAGE'],
            ['value' => 'bd']
        );
        Localization::clearCache();
        $this->assertSame('bd', default_language());

        $this->getJson('/api/v1/bootstrap')
            ->assertOk()
            ->assertJsonPath('data.locale.code', 'bd');

        Localization::save('test.fallback.key', ['en' => 'English fallback', 'bd' => 'বাংলা বিকল্প', 'sa' => ''], 'custom', true);
        Localization::clearCache();
        $this->assertSame('বাংলা বিকল্প', Localization::translate('test.fallback.key', 'sa'));

        Localization::save('test.fallback.key', ['bd' => '']);
        Localization::clearCache();
        $this->assertSame('English fallback', Localization::translate('test.fallback.key', 'sa'));
        $this->assertSame('Unknown translation text', Localization::translate('Unknown translation text', 'bd'));
    }

    public function test_translation_management_requires_permission(): void
    {
        $this->getJson('/api/v1/admin/translations')->assertStatus(401);

        foreach (['customer', 'seller'] as $type) {
            $user = User::where('user_type', $type)->where('banned', 0)->first();
            if ($user) {
                $this->actingAs($user, 'sanctum')->getJson('/api/v1/admin/translations')->assertStatus(403);
                $this->actingAs($user, 'sanctum')->putJson('/api/v1/admin/translations', [
                    'key' => 'Cart', 'bd' => 'কার্ট',
                ])->assertStatus(403);
            }
        }

        $staff = User::where('user_type', 'staff')->where('banned', 0)->first();
        if (!$staff) {
            $staff = $this->admin()->replicate();
            $staff->user_type = 'staff';
            $staff->email = 'translation-staff-' . bin2hex(random_bytes(4)) . '@example.com';
            $staff->save();
        }
        $staff->syncRoles([]);
        $staff->syncPermissions([]);
        $this->actingAs($staff->fresh(), 'sanctum')
            ->getJson('/api/v1/admin/translations')
            ->assertStatus(403);

        $staff->givePermissionTo('manage_languages');
        $this->actingAs($staff->fresh(), 'sanctum')
            ->getJson('/api/v1/admin/translations')
            ->assertOk();
    }

    public function test_admin_can_create_edit_reset_and_delete_translations(): void
    {
        $this->asAdmin();
        $key = 'test.custom.' . bin2hex(random_bytes(4));

        $this->postJson('/api/v1/admin/translations', [
            'key' => $key,
            'en' => 'Hello {name}',
            'bd' => 'হ্যালো {name}',
            'sa' => 'مرحبا {name}',
        ])->assertStatus(201);

        $this->putJson('/api/v1/admin/translations', [
            'key' => $key,
            'bd' => 'হ্যালো',
        ])->assertStatus(422);

        $this->putJson('/api/v1/admin/translations', [
            'key' => $key,
            'bd' => 'স্বাগতম {name}',
        ])->assertOk()->assertJsonPath('data.bd', 'স্বাগতম {name}');

        $this->withHeader('X-App-Language', 'bd')
            ->getJson('/api/v1/bootstrap')
            ->assertOk();
        $this->assertSame('স্বাগতম {name}', Localization::translate($key, 'bd'));

        $this->deleteJson('/api/v1/admin/translations', ['key' => $key])->assertOk();
        $this->assertDatabaseMissing('translation_overrides', ['key_hash' => hash('sha256', $key)]);

        $default = Localization::catalog('bd')['Cart'];
        $this->putJson('/api/v1/admin/translations', ['key' => 'Cart', 'bd' => 'আমার কার্ট'])->assertOk();
        $this->assertSame('আমার কার্ট', Localization::translate('Cart', 'bd'));

        $this->deleteJson('/api/v1/admin/translations', ['key' => 'Cart'])->assertStatus(422);

        $this->postJson('/api/v1/admin/translations/reset', ['key' => 'Cart'])->assertOk();
        $this->assertSame($default, Localization::translate('Cart', 'bd'));

        $this->getJson('/api/v1/admin/translations?search=Cart&per_page=5')
            ->assertOk()
            ->assertJsonStructure(['data' => ['items', 'sections', 'total', 'page', 'last_page']]);
    }

    public function test_json_and_csv_import_and_export(): void
    {
        $this->asAdmin();
        $key = 'test.import.' . bin2hex(random_bytes(4));
        $json = json_encode([[
            'key' => $key,
            'section' => 'custom',
            'en' => 'Imported, "quoted" text',
            'bd' => 'আমদানি করা লেখা',
            'sa' => 'نص مستورد',
        ]], JSON_UNESCAPED_UNICODE);

        $this->postJson('/api/v1/admin/translations/import', [
            'format' => 'json', 'content' => $json,
        ])->assertOk()
            ->assertJsonPath('data.applied', false)
            ->assertJsonPath('data.change_count', 1);
        $this->assertDatabaseMissing('translation_overrides', ['key_hash' => hash('sha256', $key)]);

        $this->postJson('/api/v1/admin/translations/import', [
            'format' => 'json', 'content' => $json, 'apply' => true,
        ])->assertOk()->assertJsonPath('data.applied', true);
        $this->assertSame('আমদানি করা লেখা', Localization::translate($key, 'bd'));

        $csv = "key,section,en,bn,ar\n{$key},custom,Imported,পরিবর্তিত লেখা,نص معدل\n";
        $this->postJson('/api/v1/admin/translations/import', [
            'format' => 'csv', 'content' => $csv, 'apply' => true,
        ])->assertOk()->assertJsonPath('data.applied', true);
        $this->assertSame('পরিবর্তিত লেখা', Localization::translate($key, 'bd'));

        $export = $this->get('/api/v1/admin/translations/export?format=json&section=custom')->assertOk();
        $rows = collect(json_decode($export->getContent(), true));
        $this->assertSame('نص معدل', $rows->firstWhere('key', $key)['sa']);

        $csvExport = $this->get('/api/v1/admin/translations/export?format=csv&section=custom')->assertOk();
        $this->assertStringContainsString('পরিবর্তিত লেখা', $csvExport->getContent());

        $invalid = json_encode([
            ['key' => $key, 'bd' => 'আবার পরিবর্তন'],
            ['key' => 'Cart', 'en' => 'Cart', 'bd' => 'কার্ট {unexpected}'],
        ], JSON_UNESCAPED_UNICODE);
        $this->postJson('/api/v1/admin/translations/import', [
            'format' => 'json', 'content' => $invalid, 'apply' => true,
        ])->assertStatus(422);
        Localization::forgetMemo();
        $this->assertSame('পরিবর্তিত লেখা', Localization::translate($key, 'bd'));

        $this->postJson('/api/v1/admin/translations/import', [
            'format' => 'json', 'content' => '{invalid',
        ])->assertStatus(422);
    }

    public function test_content_translations_and_core_language_protection(): void
    {
        $this->asAdmin();
        $product = DB::table('products')->orderBy('id')->first();
        if ($product) {
            $id = 'products:' . $product->id . ':name';
            $this->putJson('/api/v1/admin/translations/content', [
                'id' => $id, 'bd' => 'পরীক্ষামূলক পণ্য',
            ])->assertOk();

            app()->setLocale('bd');
            $this->assertSame('পরীক্ষামূলক পণ্য', \App\Models\Product::findOrFail($product->id)->getTranslation('name'));

            $this->getJson('/api/v1/admin/translations/content?section=products&entity_id=' . $product->id)
                ->assertOk();
        }

        $bangla = Language::where('code', 'bd')->firstOrFail();
        $this->deleteJson('/api/v1/admin/languages/' . $bangla->id)->assertStatus(422);
        $this->assertDatabaseHas('languages', ['id' => $bangla->id, 'status' => 1]);
    }
}
