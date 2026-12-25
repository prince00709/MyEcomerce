<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProductVehicleFitment extends Model
{
    protected $fillable = [
        'product_id',
        'vehicle_make_id',
        'vehicle_model_id',
        'vehicle_year_id',
        'vehicle_engine_id',
    ];

    public function product()
    {
        return $this->belongsTo(Product::class);
    }

    public function make()
    {
        return $this->belongsTo(VehicleMake::class, 'vehicle_make_id');
    }

    public function model()
    {
        return $this->belongsTo(VehicleModel::class, 'vehicle_model_id');
    }

    public function year()
    {
        return $this->belongsTo(VehicleYear::class, 'vehicle_year_id');
    }

    public function engine()
    {
        return $this->belongsTo(VehicleEngine::class, 'vehicle_engine_id');
    }

    public function displayLabel(): string
    {
        $parts = [];
        if ($this->make) {
            $parts[] = $this->make->name;
        }
        if ($this->model) {
            $parts[] = $this->model->name;
        }
        if ($this->year) {
            $parts[] = $this->year->label();
        }
        if ($this->engine) {
            $parts[] = $this->engine->label();
        }
        return implode(' / ', $parts);
    }
}
