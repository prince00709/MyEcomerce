<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('pages')) {
            Schema::table('pages', function (Blueprint $table) {
                if (!Schema::hasColumn('pages', 'style_config')) {
                    $table->longText('style_config')->nullable()->after('meta_image');
                }
                if (!Schema::hasColumn('pages', 'status')) {
                    $table->string('status', 24)->default('published')->after('style_config');
                }
                if (!Schema::hasColumn('pages', 'draft_payload')) {
                    $table->longText('draft_payload')->nullable()->after('status');
                }
                if (!Schema::hasColumn('pages', 'original_html_backup')) {
                    $table->longText('original_html_backup')->nullable()->after('draft_payload');
                }
            });
        }

        if (!Schema::hasTable('page_revisions')) {
            Schema::create('page_revisions', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('page_id')->index();
                $table->unsignedBigInteger('user_id')->nullable();
                $table->string('label', 140)->default('Published version');
                $table->longText('snapshot');
                $table->timestamp('created_at')->useCurrent()->index();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('page_revisions');
        if (Schema::hasTable('pages')) {
            Schema::table('pages', function (Blueprint $table) {
                $cols = array_values(array_filter(
                    ['style_config', 'status', 'draft_payload', 'original_html_backup'],
                    fn ($col) => Schema::hasColumn('pages', $col)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }
    }
};
