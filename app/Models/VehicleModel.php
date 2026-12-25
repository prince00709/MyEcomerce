<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VehicleModel extends Model
{
    protected $fillable = ['vehicle_make_id', 'name', 'slug', 'status'];

    public function make()
    {
        return $this->belongsTo(VehicleMake::class, 'vehicle_make_id');
    }

    public function years()
    {
        return $this->hasMany(VehicleYear::class)->orderBy('year_start');
    }

    public function engines()
    {
        return $this->hasMany(VehicleEngine::class)->orderBy('name');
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
