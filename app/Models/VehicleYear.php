<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VehicleYear extends Model
{
    protected $fillable = ['vehicle_model_id', 'year_start', 'year_end'];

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
        if ($this->year_end && (int) $this->year_end !== (int) $this->year_start) {
            return $this->year_start . '–' . $this->year_end;
        }
        return (string) $this->year_start;
    }

    public function coversYear(int $year): bool
    {
        $end = $this->year_end ?: $this->year_start;
        return $year >= (int) $this->year_start && $year <= (int) $end;
    }
}
