<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VehicleMake extends Model
{
    protected $fillable = ['name', 'slug', 'logo', 'status', 'sort'];

    public function models()
    {
        return $this->hasMany(VehicleModel::class)->orderBy('name');
    }

    public function fitments()
    {
        return $this->hasMany(ProductVehicleFitment::class);
    }

    public function scopeActive($query)
    {
        return $query->where('status', 1);
    }
}
