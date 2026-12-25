<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\VehicleEngine;
use App\Models\VehicleMake;
use App\Models\VehicleModel;
use App\Models\VehicleYear;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Session;

class VehicleController extends Controller
{
    use ApiResponseTrait;

    public function makes()
    {
        $fitmentCounts = DB::table('product_vehicle_fitments')
            ->select('vehicle_make_id', DB::raw('COUNT(DISTINCT product_id) as total'))
            ->groupBy('vehicle_make_id')
            ->pluck('total', 'vehicle_make_id');

        $makes = VehicleMake::where('status', 1)
            ->orderBy('sort')
            ->orderBy('name')
            ->get()
            ->map(fn ($m) => [
                'id' => $m->id,
                'name' => $m->name,
                'slug' => $m->slug,
                'logo' => $m->logo
                    ? (is_numeric($m->logo)
                        ? uploaded_asset($m->logo)
                        : (str_starts_with((string) $m->logo, 'http') ? $m->logo : my_asset($m->logo)))
                    : null,
                'parts_count' => (int) ($fitmentCounts[$m->id] ?? 0),
            ]);

        return $this->successResponse($makes, 'Vehicle makes retrieved successfully');
    }

    public function models(int $makeId)
    {
        $models = VehicleModel::where('status', 1)
            ->where('vehicle_make_id', $makeId)
            ->orderBy('name')
            ->get(['id', 'name', 'slug']);

        return $this->successResponse($models, 'Vehicle models retrieved successfully');
    }

    public function years(int $modelId)
    {
        $years = VehicleYear::where('vehicle_model_id', $modelId)->orderBy('year_start')->get();
        $expanded = [];
        foreach ($years as $row) {
            $end = $row->year_end ?: $row->year_start;
            for ($y = (int) $row->year_start; $y <= (int) $end; $y++) {
                $expanded[$y] = $y;
            }
        }
        krsort($expanded);

        return $this->successResponse([
            'ranges' => $years->map(fn ($r) => ['id' => $r->id, 'label' => $r->label()])->values(),
            'years' => array_values($expanded),
        ], 'Vehicle years retrieved successfully');
    }

    public function engines(int $modelId)
    {
        $engines = VehicleEngine::where('vehicle_model_id', $modelId)
            ->orderBy('name')
            ->get()
            ->map(fn ($e) => [
                'id' => $e->id,
                'name' => $e->label(),
                'capacity' => $e->capacity,
                'fuel_type' => $e->fuel_type,
            ]);

        return $this->successResponse($engines, 'Vehicle engines retrieved successfully');
    }

    public function selectVehicle(Request $request)
    {
        if ($request->boolean('clear')) {
            Session::forget('selected_vehicle');
            return $this->successResponse(null, translate('Vehicle selection cleared.'));
        }

        $validated = $request->validate([
            'make' => ['required', 'integer', 'exists:vehicle_makes,id'],
            'model' => ['nullable', 'integer', 'exists:vehicle_models,id'],
            'year' => ['nullable', 'integer', 'min:1950', 'max:2100'],
            'engine' => ['nullable', 'integer', 'exists:vehicle_engines,id'],
        ]);

        Session::put('selected_vehicle', $validated);

        $make = VehicleMake::find($validated['make']);
        $model = !empty($validated['model']) ? VehicleModel::find($validated['model']) : null;

        return $this->successResponse([
            'make_id' => $make->id,
            'make_name' => $make->name,
            'model_id' => $model?->id,
            'model_name' => $model?->name,
            'year' => $validated['year'] ?? null,
            'engine_id' => $validated['engine'] ?? null,
            'label' => trim($make->name . ' ' . ($model?->name ?? '') . ' ' . ($validated['year'] ?? '')),
        ], translate('Vehicle selected.'));
    }
}
