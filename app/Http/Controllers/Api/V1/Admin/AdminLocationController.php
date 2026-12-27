<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Area;
use App\Models\City;
use App\Models\Country;
use App\Models\State;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AdminLocationController extends Controller
{
    use ApiResponseTrait;

    protected function clearLocationCaches(): void
    {
        Cache::forget('business_settings');
        Cache::forget('api_v1_shipping_locations_summary');
    }

    /**
     * Summary of active countries with state, city, and area counts.
     */
    public function summary()
    {
        $activeCountries = Country::where('status', 1)
            ->orderByRaw("CASE WHEN code = 'BD' THEN 0 ELSE 1 END")
            ->orderBy('name')
            ->get(['id', 'code', 'name']);

        $activeIds = $activeCountries->pluck('id')->all();

        $stateCounts = State::whereIn('country_id', $activeIds)
            ->select('country_id', DB::raw('COUNT(*) as total'))
            ->groupBy('country_id')
            ->pluck('total', 'country_id');

        $cityCounts = City::join('states', 'states.id', '=', 'cities.state_id')
            ->whereIn('states.country_id', $activeIds)
            ->select('states.country_id', DB::raw('COUNT(cities.id) as total'))
            ->groupBy('states.country_id')
            ->pluck('total', 'states.country_id');

        $hasAreas = Schema::hasTable('areas');
        $areaCounts = $hasAreas
            ? Area::join('cities', 'cities.id', '=', 'areas.city_id')
                ->join('states', 'states.id', '=', 'cities.state_id')
                ->whereIn('states.country_id', $activeIds)
                ->select('states.country_id', DB::raw('COUNT(areas.id) as total'))
                ->groupBy('states.country_id')
                ->pluck('total', 'states.country_id')
            : collect();

        $countries = $activeCountries->map(fn ($c) => [
            'id' => (int) $c->id,
            'code' => $c->code,
            'name' => $c->name,
            'states_count' => (int) ($stateCounts[$c->id] ?? 0),
            'cities_count' => (int) ($cityCounts[$c->id] ?? 0),
            'areas_count' => (int) ($areaCounts[$c->id] ?? 0),
        ])->values();

        return $this->successResponse([
            'countries' => $countries,
            'totals' => [
                'active_countries' => $countries->count(),
                'states' => (int) $countries->sum('states_count'),
                'cities' => (int) $countries->sum('cities_count'),
                'areas' => (int) $countries->sum('areas_count'),
            ],
        ]);
    }

    /* =====================================================================
     * DIVISIONS / STATES
     * ===================================================================== */

    public function states(Request $request)
    {
        $perPage = min(100, max(10, (int) $request->input('per_page', 30)));
        $activeCountryIds = Country::where('status', 1)->pluck('id')->all();

        $query = State::with('country:id,name,code')
            ->when(
                $request->filled('country_id'),
                fn ($q) => $q->where('country_id', (int) $request->input('country_id')),
                fn ($q) => $q->whereIn('country_id', $activeCountryIds)
            );

        if ($request->filled('search')) {
            $s = trim((string) $request->input('search'));
            $query->where('name', 'like', "%{$s}%");
        }
        $status = $request->input('status', 'all');
        if ($status === 'active') {
            $query->where('status', 1);
        } elseif ($status === 'inactive') {
            $query->where('status', 0);
        }

        $page = $query->orderByDesc('status')->orderBy('name')->paginate($perPage);
        $stateIds = $page->getCollection()->pluck('id')->all();
        $cityCounts = City::whereIn('state_id', $stateIds)
            ->select('state_id', DB::raw('COUNT(*) as total'))
            ->groupBy('state_id')
            ->pluck('total', 'state_id');

        $items = $page->getCollection()->map(fn (State $st) => [
            'id' => (int) $st->id,
            'name' => $st->name,
            'country_id' => (int) $st->country_id,
            'country_name' => $st->country?->name ?? '',
            'country_code' => $st->country?->code ?? '',
            'cities_count' => (int) ($cityCounts[$st->id] ?? 0),
            'status' => (int) $st->status,
        ])->values();

        return $this->paginatedResponse($page, $items, 'States retrieved');
    }

    public function storeState(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'country_id' => ['required', 'integer', 'exists:countries,id'],
            'status' => ['nullable', 'boolean'],
        ]);
        $state = State::create([
            'name' => trim($validated['name']),
            'country_id' => (int) $validated['country_id'],
            'status' => array_key_exists('status', $validated) ? ($validated['status'] ? 1 : 0) : 1,
        ]);
        $this->clearLocationCaches();
        return $this->successResponse($state, translate('Division / State created.'), 201);
    }

    public function updateState(Request $request, int $id)
    {
        $state = State::findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'country_id' => ['nullable', 'integer', 'exists:countries,id'],
            'status' => ['nullable', 'boolean'],
        ]);
        $state->name = trim($validated['name']);
        if (!empty($validated['country_id'])) {
            $state->country_id = (int) $validated['country_id'];
        }
        if (array_key_exists('status', $validated)) {
            $state->status = $validated['status'] ? 1 : 0;
        }
        $state->save();
        $this->clearLocationCaches();
        return $this->successResponse($state, translate('Division / State updated.'));
    }

    public function toggleState(int $id)
    {
        $state = State::findOrFail($id);
        $state->status = $state->status ? 0 : 1;
        $state->save();
        $this->clearLocationCaches();
        return $this->successResponse(['id' => $state->id, 'status' => (int) $state->status], translate('Status updated.'));
    }

    public function bulkStatusStates(Request $request)
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
            'status' => ['required', 'boolean'],
        ]);
        $status = $validated['status'] ? 1 : 0;
        $affected = State::whereIn('id', $validated['ids'])->update(['status' => $status]);
        $this->clearLocationCaches();
        return $this->successResponse(
            ['updated' => $affected, 'status' => $status],
            translate($status ? 'Selected divisions/states activated.' : 'Selected divisions/states deactivated.')
        );
    }

    /* =====================================================================
     * DISTRICTS / CITIES (WITH DELIVERY COST)
     * ===================================================================== */

    public function cities(Request $request)
    {
        $perPage = min(100, max(10, (int) $request->input('per_page', 30)));
        $activeCountryIds = Country::where('status', 1)->pluck('id')->all();

        $query = City::with(['state:id,name,country_id', 'state.country:id,name,code']);

        if ($request->filled('state_id')) {
            $query->where('state_id', (int) $request->input('state_id'));
        } elseif ($request->filled('country_id')) {
            $cid = (int) $request->input('country_id');
            $query->whereHas('state', fn ($sq) => $sq->where('country_id', $cid));
        } else {
            $query->whereHas('state', fn ($sq) => $sq->whereIn('country_id', $activeCountryIds));
        }

        if ($request->filled('search')) {
            $s = trim((string) $request->input('search'));
            $query->where('name', 'like', "%{$s}%");
        }
        $status = $request->input('status', 'all');
        if ($status === 'active') {
            $query->where('status', 1);
        } elseif ($status === 'inactive') {
            $query->where('status', 0);
        }

        $page = $query->orderByDesc('status')->orderBy('name')->paginate($perPage);
        $cityIds = $page->getCollection()->pluck('id')->all();
        $areaCounts = Schema::hasTable('areas')
            ? Area::whereIn('city_id', $cityIds)
                ->select('city_id', DB::raw('COUNT(*) as total'))
                ->groupBy('city_id')
                ->pluck('total', 'city_id')
            : collect();

        $items = $page->getCollection()->map(fn (City $ct) => [
            'id' => (int) $ct->id,
            'name' => $ct->name,
            'state_id' => (int) $ct->state_id,
            'state_name' => $ct->state?->name ?? '',
            'country_id' => (int) ($ct->state?->country_id ?? $ct->country_id ?? 0),
            'country_name' => $ct->state?->country?->name ?? '',
            'cost' => round((float) ($ct->cost ?? 0), 2),
            'areas_count' => (int) ($areaCounts[$ct->id] ?? 0),
            'status' => (int) $ct->status,
        ])->values();

        return $this->paginatedResponse($page, $items, 'Cities retrieved');
    }

    public function storeCity(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'state_id' => ['required', 'integer', 'exists:states,id'],
            'cost' => ['nullable', 'numeric', 'min:0'],
            'status' => ['nullable', 'boolean'],
        ]);
        $state = State::findOrFail((int) $validated['state_id']);
        $city = City::create([
            'name' => trim($validated['name']),
            'state_id' => $state->id,
            'country_id' => $state->country_id,
            'cost' => round((float) ($validated['cost'] ?? 0), 2),
            'status' => array_key_exists('status', $validated) ? ($validated['status'] ? 1 : 0) : 1,
        ]);
        $this->clearLocationCaches();
        return $this->successResponse($city, translate('City / District created.'), 201);
    }

    public function updateCity(Request $request, int $id)
    {
        $city = City::findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'state_id' => ['nullable', 'integer', 'exists:states,id'],
            'cost' => ['nullable', 'numeric', 'min:0'],
            'status' => ['nullable', 'boolean'],
        ]);
        $city->name = trim($validated['name']);
        if (!empty($validated['state_id'])) {
            $state = State::findOrFail((int) $validated['state_id']);
            $city->state_id = $state->id;
            $city->country_id = $state->country_id;
        }
        if (array_key_exists('cost', $validated)) {
            $city->cost = round((float) ($validated['cost'] ?? 0), 2);
        }
        if (array_key_exists('status', $validated)) {
            $city->status = $validated['status'] ? 1 : 0;
        }
        $city->save();
        $this->clearLocationCaches();
        return $this->successResponse($city, translate('City / District updated.'));
    }

    public function toggleCity(int $id)
    {
        $city = City::findOrFail($id);
        $city->status = $city->status ? 0 : 1;
        $city->save();
        $this->clearLocationCaches();
        return $this->successResponse(['id' => $city->id, 'status' => (int) $city->status], translate('City status updated.'));
    }

    public function bulkUpdateCities(Request $request)
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
            'status' => ['nullable', 'boolean'],
            'cost' => ['nullable', 'numeric', 'min:0'],
        ]);
        $updates = [];
        if (array_key_exists('status', $validated) && $validated['status'] !== null) {
            $updates['status'] = $validated['status'] ? 1 : 0;
        }
        if (array_key_exists('cost', $validated) && $validated['cost'] !== null) {
            $updates['cost'] = round((float) $validated['cost'], 2);
        }
        if (empty($updates)) {
            return $this->errorResponse(translate('Provide a status or delivery cost to update.'), 422);
        }
        $affected = City::whereIn('id', $validated['ids'])->update($updates);
        $this->clearLocationCaches();
        return $this->successResponse(['updated' => $affected], translate('Selected cities updated.'));
    }

    /* =====================================================================
     * AREAS / THANAS (WITH DELIVERY COST)
     * ===================================================================== */

    public function areas(Request $request)
    {
        if (!Schema::hasTable('areas')) {
            return $this->successResponse([
                'data' => [],
                'meta' => ['current_page' => 1, 'last_page' => 1, 'per_page' => 30, 'total' => 0],
            ]);
        }
        $perPage = min(100, max(10, (int) $request->input('per_page', 30)));
        $activeCountryIds = Country::where('status', 1)->pluck('id')->all();

        $query = Area::with(['city:id,name,state_id', 'city.state:id,name,country_id', 'city.state.country:id,name,code']);

        if ($request->filled('city_id')) {
            $query->where('city_id', (int) $request->input('city_id'));
        } elseif ($request->filled('state_id')) {
            $sid = (int) $request->input('state_id');
            $query->whereHas('city', fn ($cq) => $cq->where('state_id', $sid));
        } elseif ($request->filled('country_id')) {
            $cid = (int) $request->input('country_id');
            $query->whereHas('city.state', fn ($sq) => $sq->where('country_id', $cid));
        } else {
            $query->whereHas('city.state', fn ($sq) => $sq->whereIn('country_id', $activeCountryIds));
        }

        if ($request->filled('search')) {
            $s = trim((string) $request->input('search'));
            $query->where('name', 'like', "%{$s}%");
        }
        $status = $request->input('status', 'all');
        if ($status === 'active') {
            $query->where('status', 1);
        } elseif ($status === 'inactive') {
            $query->where('status', 0);
        }

        $page = $query->orderByDesc('status')->orderBy('name')->paginate($perPage);
        $items = $page->getCollection()->map(fn (Area $a) => [
            'id' => (int) $a->id,
            'name' => $a->name,
            'city_id' => (int) $a->city_id,
            'city_name' => $a->city?->name ?? '',
            'state_id' => (int) ($a->city?->state_id ?? 0),
            'state_name' => $a->city?->state?->name ?? '',
            'country_id' => (int) ($a->city?->state?->country_id ?? 0),
            'country_name' => $a->city?->state?->country?->name ?? '',
            'cost' => round((float) ($a->cost ?? 0), 2),
            'status' => (int) $a->status,
        ])->values();

        return $this->paginatedResponse($page, $items, 'Areas retrieved');
    }

    public function storeArea(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'city_id' => ['required', 'integer', 'exists:cities,id'],
            'cost' => ['nullable', 'numeric', 'min:0'],
            'status' => ['nullable', 'boolean'],
        ]);
        $area = Area::create([
            'name' => trim($validated['name']),
            'city_id' => (int) $validated['city_id'],
            'cost' => round((float) ($validated['cost'] ?? 0), 2),
            'status' => array_key_exists('status', $validated) ? ($validated['status'] ? 1 : 0) : 1,
        ]);
        $this->clearLocationCaches();
        return $this->successResponse($area, translate('Area created.'), 201);
    }

    public function updateArea(Request $request, int $id)
    {
        $area = Area::findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'city_id' => ['nullable', 'integer', 'exists:cities,id'],
            'cost' => ['nullable', 'numeric', 'min:0'],
            'status' => ['nullable', 'boolean'],
        ]);
        $area->name = trim($validated['name']);
        if (!empty($validated['city_id'])) {
            $area->city_id = (int) $validated['city_id'];
        }
        if (array_key_exists('cost', $validated)) {
            $area->cost = round((float) ($validated['cost'] ?? 0), 2);
        }
        if (array_key_exists('status', $validated)) {
            $area->status = $validated['status'] ? 1 : 0;
        }
        $area->save();
        $this->clearLocationCaches();
        return $this->successResponse($area, translate('Area updated.'));
    }

    public function toggleArea(int $id)
    {
        $area = Area::findOrFail($id);
        $area->status = $area->status ? 0 : 1;
        $area->save();
        $this->clearLocationCaches();
        return $this->successResponse(['id' => $area->id, 'status' => (int) $area->status], translate('Area status updated.'));
    }

    public function deleteArea(int $id)
    {
        Area::findOrFail($id)->delete();
        $this->clearLocationCaches();
        return $this->successResponse(null, translate('Area deleted.'));
    }

    public function bulkUpdateAreas(Request $request)
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
            'status' => ['nullable', 'boolean'],
            'cost' => ['nullable', 'numeric', 'min:0'],
        ]);
        $updates = [];
        if (array_key_exists('status', $validated) && $validated['status'] !== null) {
            $updates['status'] = $validated['status'] ? 1 : 0;
        }
        if (array_key_exists('cost', $validated) && $validated['cost'] !== null) {
            $updates['cost'] = round((float) $validated['cost'], 2);
        }
        if (empty($updates)) {
            return $this->errorResponse(translate('Provide a status or delivery cost to update.'), 422);
        }
        $affected = Area::whereIn('id', $validated['ids'])->update($updates);
        $this->clearLocationCaches();
        return $this->successResponse(['updated' => $affected], translate('Selected areas updated.'));
    }

    /**
     * Idempotently seed popular starter areas for Bangladesh & major active-country cities.
     */
    public function seedStarterAreas()
    {
        if (!Schema::hasTable('areas')) {
            return $this->errorResponse(translate('Areas table does not exist.'), 422);
        }

        $created = 0;

        $presets = [
            ['keys' => ['Dhaka'], 'areas' => [
                ['Gulshan', 60],
                ['Banani', 60],
                ['Dhanmondi', 60],
                ['Mirpur', 70],
                ['Uttara', 70],
                ['Mohammadpur', 60],
                ['Motijheel', 60],
                ['Badda', 70],
                ['Bashundhara R/A', 70],
                ['Tejgaon', 60],
                ['Rampura', 70],
                ['Jatrabari', 80],
            ]],
            ['keys' => ['Chattogram', 'Chittagong', 'Chattagam'], 'areas' => [
                ['Agrabad', 110],
                ['Nasirabad', 110],
                ['GEC Circle', 110],
                ['Halishahar', 120],
                ['Panchlaish', 110],
            ]],
            ['keys' => ['Sylhet', 'Silhat'], 'areas' => [
                ['Zindabazar', 120],
                ['Amberkhana', 120],
                ['Upashahar', 120],
            ]],
            ['keys' => ['Khulna'], 'areas' => [
                ['Sonadanga', 120],
                ['Khalishpur', 120],
                ['Shib Bari', 120],
            ]],
            ['keys' => ['Rajshahi'], 'areas' => [
                ['Shaheb Bazar', 120],
                ['Uposhohor', 120],
                ['Motihar', 120],
            ]],
        ];

        $bd = Country::where('code', 'BD')->first();
        if ($bd) {
            $bdStateIds = State::where('country_id', $bd->id)->pluck('id');
            foreach ($presets as $group) {
                $city = City::whereIn('state_id', $bdStateIds)
                    ->where(function ($q) use ($group) {
                        foreach ($group['keys'] as $k) {
                            $q->orWhere('name', 'like', $k . '%');
                        }
                    })
                    ->orderBy('id')
                    ->first();
                if (!$city) {
                    continue;
                }
                if (!$city->status) {
                    $city->status = 1;
                }
                if ((float) ($city->cost ?? 0) <= 0) {
                    $city->cost = $group['areas'][0][1];
                }
                $city->save();
                State::where('id', $city->state_id)->update(['status' => 1]);
                foreach ($group['areas'] as [$areaName, $fee]) {
                    $row = Area::firstOrCreate(
                        ['city_id' => $city->id, 'name' => $areaName],
                        ['cost' => $fee, 'status' => 1]
                    );
                    if ($row->wasRecentlyCreated) {
                        $created++;
                    }
                }
            }
        }

        // Also seed a default "City Center" area for top city of other activated countries if missing
        $otherActive = Country::where('status', 1)->where('code', '!=', 'BD')->get(['id', 'code', 'name']);
        foreach ($otherActive as $country) {
            $stateIds = State::where('country_id', $country->id)->where('status', 1)->pluck('id');
            $topCity = City::whereIn('state_id', $stateIds)->where('status', 1)->orderBy('id')->first();
            if ($topCity) {
                $row = Area::firstOrCreate(
                    ['city_id' => $topCity->id, 'name' => $topCity->name . ' Central'],
                    ['cost' => (float) ($topCity->cost > 0 ? $topCity->cost : 150), 'status' => 1]
                );
                if ($row->wasRecentlyCreated) {
                    $created++;
                }
            }
        }

        $this->clearLocationCaches();
        return $this->successResponse(
            ['created' => $created],
            $created > 0
                ? translate("{$created} starter areas added successfully.")
                : translate('Starter areas are already seeded.')
        );
    }
}
