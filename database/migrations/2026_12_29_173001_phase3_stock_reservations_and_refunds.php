<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private function hasIndex(string $table, string $indexName): bool
    {
        $rows = DB::select("SHOW INDEX FROM `{$table}` WHERE Key_name = ?", [$indexName]);
        return count($rows) > 0;
    }

    public function up(): void
    {
        if (Schema::hasTable('product_stocks')) {
            Schema::table('product_stocks', function (Blueprint $table) {
                if (!Schema::hasColumn('product_stocks', 'reserved_qty')) {
                    $table->integer('reserved_qty')->default(0)->after('qty');
                }
                if (!Schema::hasColumn('product_stocks', 'low_stock_threshold')) {
                    $table->integer('low_stock_threshold')->nullable()->after('reserved_qty');
                }
                if (!Schema::hasColumn('product_stocks', 'low_stock_alerted_at')) {
                    $table->timestamp('low_stock_alerted_at')->nullable()->after('low_stock_threshold');
                }
            });
        }

        if (Schema::hasTable('stock_movements')) {
            Schema::table('stock_movements', function (Blueprint $table) {
                if (!Schema::hasColumn('stock_movements', 'variant_name')) {
                    $table->string('variant_name', 255)->nullable()->after('product_stock_id');
                }
                if (!Schema::hasColumn('stock_movements', 'unit_snapshot_scope')) {
                    $table->string('unit_snapshot_scope', 16)->default('variant')->after('variant_name');
                }
            });

            if (!$this->hasIndex('stock_movements', 'stock_movements_created_at_index')) {
                Schema::table('stock_movements', function (Blueprint $table) {
                    $table->index('created_at', 'stock_movements_created_at_index');
                });
            }

            if (!$this->hasIndex('stock_movements', 'stock_movements_type_reference_unique')) {
                // Verify no duplicate non-null (type, reference) pairs exist before adding unique constraint
                $dupes = DB::select(
                    'SELECT type, reference, COUNT(*) AS c FROM stock_movements WHERE reference IS NOT NULL GROUP BY type, reference HAVING c > 1 LIMIT 1'
                );
                if (empty($dupes)) {
                    Schema::table('stock_movements', function (Blueprint $table) {
                        $table->unique(['type', 'reference'], 'stock_movements_type_reference_unique');
                    });
                }
            }
        }

        if (!Schema::hasTable('stock_reservations')) {
            Schema::create('stock_reservations', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('product_id')->index();
                $table->unsignedBigInteger('product_stock_id')->index();
                $table->unsignedBigInteger('order_id')->nullable()->index();
                $table->unsignedBigInteger('order_detail_id')->nullable()->index();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->string('temp_user_id', 100)->nullable()->index();
                $table->integer('quantity');
                $table->string('status', 20)->default('active')->index();
                $table->timestamp('expires_at')->index();
                $table->timestamps();
            });
        }

        if (Schema::hasTable('orders')) {
            Schema::table('orders', function (Blueprint $table) {
                if (!Schema::hasColumn('orders', 'checkout_idempotency_key')) {
                    $table->string('checkout_idempotency_key', 80)->nullable()->after('code');
                }
                if (!Schema::hasColumn('orders', 'stock_issue_flag')) {
                    $table->boolean('stock_issue_flag')->default(false)->after('payment_status');
                }
                if (!Schema::hasColumn('orders', 'stock_issue_note')) {
                    $table->string('stock_issue_note', 255)->nullable()->after('stock_issue_flag');
                }
            });

            if (!$this->hasIndex('orders', 'orders_checkout_idempotency_key_index')) {
                Schema::table('orders', function (Blueprint $table) {
                    $table->index('checkout_idempotency_key', 'orders_checkout_idempotency_key_index');
                });
            }
        }

        if (Schema::hasTable('order_details')) {
            Schema::table('order_details', function (Blueprint $table) {
                if (!Schema::hasColumn('order_details', 'stock_deducted')) {
                    $table->boolean('stock_deducted')->default(false)->after('quantity');
                }
                if (!Schema::hasColumn('order_details', 'returned_qty')) {
                    $table->integer('returned_qty')->default(0)->after('stock_deducted');
                }
            });
        }

        if (!Schema::hasTable('refund_requests')) {
            Schema::create('refund_requests', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('user_id')->index();
                $table->unsignedBigInteger('order_id')->index();
                $table->unsignedBigInteger('order_detail_id')->index();
                $table->unsignedBigInteger('seller_id')->default(0)->index();
                $table->tinyInteger('seller_approval')->default(0);
                $table->tinyInteger('admin_approval')->default(0);
                $table->double('refund_amount', 20, 2)->default(0);
                $table->integer('return_quantity')->default(0);
                $table->text('reason')->nullable();
                $table->text('reject_reason')->nullable();
                $table->tinyInteger('admin_seen')->default(0);
                $table->tinyInteger('refund_status')->default(0)->index();
                $table->boolean('restock_items')->default(true);
                $table->timestamp('restocked_at')->nullable();
                $table->string('refund_method', 30)->default('wallet');
                $table->timestamps();
            });
        } else {
            Schema::table('refund_requests', function (Blueprint $table) {
                if (!Schema::hasColumn('refund_requests', 'return_quantity')) {
                    $table->integer('return_quantity')->default(0);
                }
                if (!Schema::hasColumn('refund_requests', 'restock_items')) {
                    $table->boolean('restock_items')->default(true);
                }
                if (!Schema::hasColumn('refund_requests', 'restocked_at')) {
                    $table->timestamp('restocked_at')->nullable();
                }
                if (!Schema::hasColumn('refund_requests', 'refund_method')) {
                    $table->string('refund_method', 30)->default('wallet');
                }
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_reservations');

        if (Schema::hasTable('order_details')) {
            Schema::table('order_details', function (Blueprint $table) {
                $cols = array_values(array_filter(
                    ['stock_deducted', 'returned_qty'],
                    fn ($c) => Schema::hasColumn('order_details', $c)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('orders')) {
            if ($this->hasIndex('orders', 'orders_checkout_idempotency_key_index')) {
                Schema::table('orders', function (Blueprint $table) {
                    $table->dropIndex('orders_checkout_idempotency_key_index');
                });
            }
            Schema::table('orders', function (Blueprint $table) {
                $cols = array_values(array_filter(
                    ['checkout_idempotency_key', 'stock_issue_flag', 'stock_issue_note'],
                    fn ($c) => Schema::hasColumn('orders', $c)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('stock_movements')) {
            if ($this->hasIndex('stock_movements', 'stock_movements_type_reference_unique')) {
                Schema::table('stock_movements', function (Blueprint $table) {
                    $table->dropUnique('stock_movements_type_reference_unique');
                });
            }
            if ($this->hasIndex('stock_movements', 'stock_movements_created_at_index')) {
                Schema::table('stock_movements', function (Blueprint $table) {
                    $table->dropIndex('stock_movements_created_at_index');
                });
            }
            Schema::table('stock_movements', function (Blueprint $table) {
                $cols = array_values(array_filter(
                    ['variant_name', 'unit_snapshot_scope'],
                    fn ($c) => Schema::hasColumn('stock_movements', $c)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('product_stocks')) {
            Schema::table('product_stocks', function (Blueprint $table) {
                $cols = array_values(array_filter(
                    ['reserved_qty', 'low_stock_threshold', 'low_stock_alerted_at'],
                    fn ($c) => Schema::hasColumn('product_stocks', $c)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }
    }
};
