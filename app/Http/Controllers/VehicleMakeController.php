<?php

namespace App\Http\Controllers;

use App\Models\VehicleMake;
use App\Models\VehicleModel;
use App\Models\VehicleYear;
use App\Models\VehicleEngine;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class VehicleMakeController extends Controller
{
    public function index(Request $request)
    {
        $sort_search = null;
        $makes = VehicleMake::withCount('models')->orderBy('sort')->orderBy('name');
        if ($request->filled('search')) {
            $sort_search = $request->search;
            $makes->where('name', 'like', '%' . $sort_search . '%');
        }
        $makes = $makes->paginate(20);
        return view('backend.product.vehicles.makes.index', compact('makes', 'sort_search'));
    }

    public function store(Request $request)
    {
        $request->validate(['name' => 'required|string|max:120']);
        $slug = Str::slug($request->name);
        $base = $slug;
        $i = 1;
        while (VehicleMake::where('slug', $slug)->exists()) {
            $slug = $base . '-' . $i++;
        }

        VehicleMake::create([
            'name' => $request->name,
            'slug' => $slug,
            'logo' => $request->filled('logo') ? $request->logo : null,
            'status' => $request->status ?? 1,
            'sort' => (int) ($request->sort ?? 0),
        ]);

        flash(translate('Vehicle make has been added successfully'))->success();
        return back();
    }

    public function edit($id)
    {
        $make = VehicleMake::with(['models.years', 'models.engines'])->findOrFail($id);
        return view('backend.product.vehicles.makes.edit', compact('make'));
    }

    public function update(Request $request, $id)
    {
        $make = VehicleMake::findOrFail($id);
        $request->validate(['name' => 'required|string|max:120']);

        $slug = Str::slug($request->name);
        if (VehicleMake::where('slug', $slug)->where('id', '!=', $make->id)->exists()) {
            $slug = $slug . '-' . $make->id;
        }

        $make->update([
            'name' => $request->name,
            'slug' => $slug,
            'logo' => $request->filled('logo') ? $request->logo : null,
            'status' => $request->status ?? 1,
            'sort' => (int) ($request->sort ?? 0),
        ]);

        flash(translate('Vehicle make has been updated successfully'))->success();
        return back();
    }

    public function destroy($id)
    {
        $make = VehicleMake::findOrFail($id);
        foreach ($make->models as $model) {
            $model->years()->delete();
            $model->engines()->delete();
            $model->delete();
        }
        $make->delete();
        flash(translate('Vehicle make has been deleted successfully'))->success();
        return back();
    }

    public function storeModel(Request $request, $makeId)
    {
        $make = VehicleMake::findOrFail($makeId);
        $request->validate(['name' => 'required|string|max:120']);
        $slug = Str::slug($request->name);
        $base = $slug;
        $i = 1;
        while (VehicleModel::where('vehicle_make_id', $make->id)->where('slug', $slug)->exists()) {
            $slug = $base . '-' . $i++;
        }

        $model = VehicleModel::create([
            'vehicle_make_id' => $make->id,
            'name' => $request->name,
            'slug' => $slug,
            'status' => 1,
        ]);

        if ($request->filled('year_start')) {
            VehicleYear::create([
                'vehicle_model_id' => $model->id,
                'year_start' => (int) $request->year_start,
                'year_end' => $request->year_end ? (int) $request->year_end : (int) $request->year_start,
            ]);
        }

        if ($request->filled('engine_name')) {
            VehicleEngine::create([
                'vehicle_model_id' => $model->id,
                'name' => $request->engine_name,
                'capacity' => $request->engine_capacity,
                'fuel_type' => $request->fuel_type,
            ]);
        }

        flash(translate('Vehicle model has been added successfully'))->success();
        return back();
    }

    public function storeYear(Request $request, $modelId)
    {
        $model = VehicleModel::findOrFail($modelId);
        $request->validate(['year_start' => 'required|integer|min:1950|max:2100']);
        VehicleYear::create([
            'vehicle_model_id' => $model->id,
            'year_start' => (int) $request->year_start,
            'year_end' => $request->year_end ? (int) $request->year_end : (int) $request->year_start,
        ]);
        flash(translate('Year range added'))->success();
        return back();
    }

    public function storeEngine(Request $request, $modelId)
    {
        $model = VehicleModel::findOrFail($modelId);
        $request->validate(['name' => 'required|string|max:120']);
        VehicleEngine::create([
            'vehicle_model_id' => $model->id,
            'name' => $request->name,
            'capacity' => $request->capacity,
            'fuel_type' => $request->fuel_type,
        ]);
        flash(translate('Engine added'))->success();
        return back();
    }

    public function destroyModel($id)
    {
        $model = VehicleModel::findOrFail($id);
        $model->years()->delete();
        $model->engines()->delete();
        $model->delete();
        flash(translate('Vehicle model deleted'))->success();
        return back();
    }

    public function destroyYear($id)
    {
        VehicleYear::findOrFail($id)->delete();
        flash(translate('Year range deleted'))->success();
        return back();
    }

    public function destroyEngine($id)
    {
        VehicleEngine::findOrFail($id)->delete();
        flash(translate('Engine deleted'))->success();
        return back();
    }

    /** Cascading AJAX helpers for product forms / storefront */
    public function ajaxModels($makeId)
    {
        return response()->json(
            VehicleModel::active()->where('vehicle_make_id', $makeId)->orderBy('name')->get(['id', 'name'])
        );
    }

    public function ajaxYears($modelId)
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
        return response()->json([
            'ranges' => $years->map(fn ($r) => ['id' => $r->id, 'label' => $r->label()]),
            'years' => array_values($expanded),
        ]);
    }

    public function ajaxEngines($modelId)
    {
        return response()->json(
            VehicleEngine::where('vehicle_model_id', $modelId)->orderBy('name')->get()->map(fn ($e) => [
                'id' => $e->id,
                'name' => $e->label(),
            ])
        );
    }
}
