<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VehicleEngine extends Model
{
    protected $fillable = ['vehicle_model_id', 'name', 'capacity', 'fuel_type'];

    public function model()
    {
        return $this->belongsTo(VehicleModel::class, 'vehicle_model_id');
    }

    public function fitments()
    {
        return $this->hasMany(ProductVehicleFitment::class);
    }

    public function label(): string
    {
        $parts = array_filter([$this->name, $this->capacity, $this->fuel_type]);
        return implode(' · ', $parts);
    }
}
