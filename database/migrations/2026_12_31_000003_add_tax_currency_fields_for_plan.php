<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('products') && !Schema::hasColumn('products', 'tax_exempt')) {
            Schema::table('products', function (Blueprint $table) {
                $table->boolean('tax_exempt')->default(0);
            });
        }

        if (Schema::hasTable('orders')) {
            Schema::table('orders', function (Blueprint $table) {
                if (!Schema::hasColumn('orders', 'tax_breakdown')) {
                    $table->longText('tax_breakdown')->nullable();
                }
                if (!Schema::hasColumn('orders', 'tax_mode')) {
                    $table->string('tax_mode', 20)->nullable();
                }
                if (!Schema::hasColumn('orders', 'tax_label')) {
                    $table->string('tax_label', 50)->nullable();
                }
                if (!Schema::hasColumn('orders', 'tax_bin')) {
                    $table->string('tax_bin', 100)->nullable();
                }
                if (!Schema::hasColumn('orders', 'currency_code')) {
                    $table->string('currency_code', 10)->nullable();
                }
                if (!Schema::hasColumn('orders', 'currency_symbol')) {
                    $table->string('currency_symbol', 20)->nullable();
                }
                if (!Schema::hasColumn('orders', 'currency_exchange_rate')) {
                    $table->decimal('currency_exchange_rate', 16, 6)->nullable();
                }
            });
        }

        if (Schema::hasTable('currencies')) {
            Schema::table('currencies', function (Blueprint $table) {
                if (!Schema::hasColumn('currencies', 'rate_locked')) {
                    $table->boolean('rate_locked')->default(0);
                }
                if (!Schema::hasColumn('currencies', 'rate_updated_at')) {
                    $table->timestamp('rate_updated_at')->nullable();
                }
            });
        }

        if (!Schema::hasTable('currency_rate_histories')) {
            Schema::create('currency_rate_histories', function (Blueprint $table) {
                $table->id();
                $table->string('base_code', 10);
                $table->unsignedBigInteger('currency_id')->nullable();
                $table->string('code', 10);
                $table->decimal('old_rate', 16, 6)->default(0);
                $table->decimal('new_rate', 16, 6)->default(0);
                $table->decimal('change_percent', 8, 2)->default(0);
                $table->string('source', 40)->default('open.er-api.com');
                $table->timestamp('created_at')->nullable();
                $table->index(['code', 'created_at']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('currency_rate_histories');

        if (Schema::hasTable('currencies')) {
            Schema::table('currencies', function (Blueprint $table) {
                $cols = [];
                foreach (['rate_locked', 'rate_updated_at'] as $col) {
                    if (Schema::hasColumn('currencies', $col)) {
                        $cols[] = $col;
                    }
                }
                if ($cols) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('orders')) {
            Schema::table('orders', function (Blueprint $table) {
                $cols = [];
                foreach (['tax_breakdown', 'tax_mode', 'tax_label', 'tax_bin', 'currency_code', 'currency_symbol', 'currency_exchange_rate'] as $col) {
                    if (Schema::hasColumn('orders', $col)) {
                        $cols[] = $col;
                    }
                }
                if ($cols) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('products') && Schema::hasColumn('products', 'tax_exempt')) {
            Schema::table('products', function (Blueprint $table) {
                $table->dropColumn('tax_exempt');
            });
        }
    }
};
