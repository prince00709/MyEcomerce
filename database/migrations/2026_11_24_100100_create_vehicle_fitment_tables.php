<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        if (!Schema::hasTable('vehicle_makes')) {
            Schema::create('vehicle_makes', function (Blueprint $table) {
                $table->id();
                $table->string('name', 120);
                $table->string('slug', 160)->unique();
                $table->string('logo', 255)->nullable();
                $table->tinyInteger('status')->default(1);
                $table->unsignedInteger('sort')->default(0);
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('vehicle_models')) {
            Schema::create('vehicle_models', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('vehicle_make_id');
                $table->string('name', 120);
                $table->string('slug', 160);
                $table->tinyInteger('status')->default(1);
                $table->timestamps();

                $table->index('vehicle_make_id');
                $table->unique(['vehicle_make_id', 'slug']);
            });
        }

        if (!Schema::hasTable('vehicle_years')) {
            Schema::create('vehicle_years', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('vehicle_model_id');
                $table->unsignedSmallInteger('year_start');
                $table->unsignedSmallInteger('year_end')->nullable();
                $table->timestamps();

                $table->index('vehicle_model_id');
                $table->index(['year_start', 'year_end']);
            });
        }

        if (!Schema::hasTable('vehicle_engines')) {
            Schema::create('vehicle_engines', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('vehicle_model_id');
                $table->string('name', 120);
                $table->string('capacity', 60)->nullable();
                $table->string('fuel_type', 40)->nullable();
                $table->timestamps();

                $table->index('vehicle_model_id');
            });
        }

        if (!Schema::hasTable('product_vehicle_fitments')) {
            Schema::create('product_vehicle_fitments', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('product_id');
                $table->unsignedBigInteger('vehicle_make_id');
                $table->unsignedBigInteger('vehicle_model_id');
                $table->unsignedBigInteger('vehicle_year_id')->nullable();
                $table->unsignedBigInteger('vehicle_engine_id')->nullable();
                $table->timestamps();

                $table->index('product_id');
                $table->index('vehicle_make_id');
                $table->index('vehicle_model_id');
                $table->index('vehicle_year_id');
                $table->index('vehicle_engine_id');
                $table->index(['vehicle_make_id', 'vehicle_model_id', 'vehicle_year_id'], 'pvf_make_model_year_idx');
            });
        }
    }

    public function down()
    {
        Schema::dropIfExists('product_vehicle_fitments');
        Schema::dropIfExists('vehicle_engines');
        Schema::dropIfExists('vehicle_years');
        Schema::dropIfExists('vehicle_models');
        Schema::dropIfExists('vehicle_makes');
    }
};
