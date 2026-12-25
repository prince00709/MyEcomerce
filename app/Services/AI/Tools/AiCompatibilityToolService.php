<?php

namespace App\Services\AI\Tools;

use App\Models\Product;
use App\Models\ProductVehicleFitment;
use App\Models\User;
use App\Models\VehicleEngine;
use App\Models\VehicleMake;
use App\Models\VehicleModel;

class AiCompatibilityToolService
{
    public const STATUS_VERIFIED_FIT = 'verified_fit';
    public const STATUS_POTENTIAL_FIT = 'potential_fit';
    public const STATUS_NOT_COMPATIBLE = 'not_compatible';
    public const STATUS_UNKNOWN = 'unknown';

    /**
     * Resolve vehicle context from explicit IDs, text names (make/model/year/engine), or VIN.
     */
    public function resolveVehicleContext(array $input, ?User $user = null): array
    {
        $makeId = !empty($input['make_id']) ? (int) $input['make_id'] : (!empty($input['vehicle_make_id']) ? (int) $input['vehicle_make_id'] : null);
        $modelId = !empty($input['model_id']) ? (int) $input['model_id'] : (!empty($input['vehicle_model_id']) ? (int) $input['vehicle_model_id'] : null);
        $year = !empty($input['year']) ? (int) $input['year'] : null;
        $engineId = !empty($input['engine_id']) ? (int) $input['engine_id'] : (!empty($input['vehicle_engine_id']) ? (int) $input['vehicle_engine_id'] : null);
        $trim = !empty($input['trim']) ? trim((string) $input['trim']) : null;
        $vin = !empty($input['vin']) ? strtoupper(trim((string) $input['vin'])) : null;
        $makeName = !empty($input['make_name']) ? trim((string) $input['make_name']) : (!empty($input['make']) && !is_numeric($input['make']) ? trim((string) $input['make']) : null);
        $modelName = !empty($input['model_name']) ? trim((string) $input['model_name']) : (!empty($input['model']) && !is_numeric($input['model']) ? trim((string) $input['model']) : null);
        $engineText = !empty($input['engine_text']) ? trim((string) $input['engine_text']) : (!empty($input['engine']) && !is_numeric($input['engine']) ? trim((string) $input['engine']) : null);

        if (!$makeId && $makeName) {
            $matchedMake = VehicleMake::where('status', 1)
                ->where(function ($q) use ($makeName) {
                    $q->whereRaw('LOWER(name) = ?', [mb_strtolower($makeName)])
                        ->orWhere('name_ar', $makeName)
                        ->orWhereRaw('LOWER(slug) = ?', [mb_strtolower($makeName)]);
                })
                ->first();
            if ($matchedMake) {
                $makeId = $matchedMake->id;
                $makeName = $matchedMake->name;
            }
        } elseif ($makeId && !$makeName) {
            $makeName = VehicleMake::find($makeId)?->name;
        }

        if (!$modelId && $modelName) {
            $mq = VehicleModel::where('status', 1);
            if ($makeId) {
                $mq->where('vehicle_make_id', $makeId);
            }
            $matchedModel = $mq->where(function ($q) use ($modelName) {
                $q->whereRaw('LOWER(name) = ?', [mb_strtolower($modelName)])
                    ->orWhere('name_ar', $modelName)
                    ->orWhereRaw('LOWER(name) LIKE ?', ['%' . mb_strtolower($modelName) . '%']);
            })->first();

            if ($matchedModel) {
                $modelId = $matchedModel->id;
                $modelName = $matchedModel->name;
                if (!$makeId) {
                    $makeId = $matchedModel->vehicle_make_id;
                    $makeName = VehicleMake::find($makeId)?->name;
                }
            }
        } elseif ($modelId && !$modelName) {
            $mod = VehicleModel::with('make')->find($modelId);
            if ($mod) {
                $modelName = $mod->name;
                $makeId = $makeId ?: $mod->vehicle_make_id;
                $makeName = $makeName ?: $mod->make?->name;
            }
        }

        if ($engineId && !$engineText) {
            $eng = VehicleEngine::find($engineId);
            $engineText = $eng ? (method_exists($eng, 'label') ? $eng->label() : ($eng->name ?? null)) : null;
        }

        $labelParts = array_filter([$makeName, $modelName, $year ? (string) $year : null, $engineText, $trim]);

        return [
            'has_vehicle' => (bool) ($makeId || $modelId || $year || $engineId || $vin || $makeName || $modelName),
            'make_id' => $makeId,
            'make_name' => $makeName,
            'model_id' => $modelId,
            'model_name' => $modelName,
            'year' => $year,
            'engine_id' => $engineId,
            'engine_text' => $engineText,
            'trim' => $trim,
            'vin' => $vin,
            'decoded_vin' => null,
            'label' => !empty($labelParts) ? implode(' ', $labelParts) : null,
        ];
    }

    public function extractVehicleHintsFromText(string $text, array $existingContext = []): array
    {
        $merged = $existingContext;

        if (empty($merged['vin']) && preg_match('/\b([A-HJ-NPR-Z0-9]{17})\b/i', $text, $m)) {
            $merged['vin'] = strtoupper($m[1]);
        }

        if (empty($merged['year']) && preg_match('/\b(199\d|20[0-2]\d|2030)\b/', $text, $m)) {
            $merged['year'] = (int) $m[1];
        }

        $lower = mb_strtolower($text);

        if (empty($merged['make_id'])) {
            $makes = VehicleMake::where('status', 1)->get(['id', 'name', 'name_ar', 'slug']);
            foreach ($makes as $make) {
                $n = mb_strtolower((string) $make->name);
                $ar = trim((string) $make->name_ar);
                if (($n !== '' && mb_strpos($lower, $n) !== false) || ($ar !== '' && mb_strpos($text, $ar) !== false)) {
                    $merged['make_id'] = $make->id;
                    $merged['make_name'] = $make->name;
                    break;
                }
            }
        }

        if (empty($merged['model_id'])) {
            $modelsQuery = VehicleModel::where('status', 1);
            if (!empty($merged['make_id'])) {
                $modelsQuery->where('vehicle_make_id', (int) $merged['make_id']);
            }
            $models = $modelsQuery->get(['id', 'vehicle_make_id', 'name', 'name_ar']);
            foreach ($models as $mod) {
                $n = mb_strtolower((string) $mod->name);
                $ar = trim((string) $mod->name_ar);
                if ((mb_strlen($n) >= 3 && mb_strpos($lower, $n) !== false) || ($ar !== '' && mb_strpos($text, $ar) !== false)) {
                    $merged['model_id'] = $mod->id;
                    $merged['model_name'] = $mod->name;
                    if (empty($merged['make_id'])) {
                        $merged['make_id'] = $mod->vehicle_make_id;
                    }
                    break;
                }
            }
        }

        return $this->resolveVehicleContext($merged);
    }

    public function evaluateProductFitment(Product $product, array $vehicleContext): array
    {
        if (empty($vehicleContext['has_vehicle']) || empty($vehicleContext['make_id'])) {
            return [
                'status' => self::STATUS_UNKNOWN,
                'label_en' => 'Unknown',
                'label_ar' => 'غير معروف',
                'reason' => 'Select or provide your vehicle make, model, and year to check verified compatibility.',
                'matching_fitments' => [],
                'total_fitments' => $product->relationLoaded('vehicle_fitments')
                    ? $product->vehicle_fitments->count()
                    : $product->vehicle_fitments()->count(),
            ];
        }

        $fitments = $product->relationLoaded('vehicle_fitments')
            ? $product->vehicle_fitments
            : $product->vehicle_fitments()->with(['make', 'model', 'year', 'engine'])->get();

        $nonRejected = $fitments->filter(fn (ProductVehicleFitment $f) => ($f->verification_status ?? 'verified') !== 'rejected');

        if ($nonRejected->isEmpty()) {
            return [
                'status' => self::STATUS_UNKNOWN,
                'label_en' => 'Unknown',
                'label_ar' => 'غير معروف',
                'reason' => 'No verified vehicle fitment records exist yet for this listing. Confirm OEM number before purchase.',
                'matching_fitments' => [],
                'total_fitments' => 0,
            ];
        }

        $makeId = (int) $vehicleContext['make_id'];
        $modelId = !empty($vehicleContext['model_id']) ? (int) $vehicleContext['model_id'] : null;
        $year = !empty($vehicleContext['year']) ? (int) $vehicleContext['year'] : null;
        $engineId = !empty($vehicleContext['engine_id']) ? (int) $vehicleContext['engine_id'] : null;

        $matched = $nonRejected->filter(function (ProductVehicleFitment $f) use ($makeId, $modelId, $year, $engineId) {
            if ((int) $f->vehicle_make_id !== $makeId) {
                return false;
            }
            if ($modelId && (int) $f->vehicle_model_id !== $modelId) {
                return false;
            }
            if ($engineId && $f->vehicle_engine_id && (int) $f->vehicle_engine_id !== $engineId) {
                return false;
            }
            if ($year && $f->vehicle_year_id && $f->year && method_exists($f->year, 'coversYear') && !$f->year->coversYear($year)) {
                return false;
            }
            return true;
        })->values();

        if ($matched->isEmpty()) {
            return [
                'status' => self::STATUS_NOT_COMPATIBLE,
                'label_en' => 'Not Compatible',
                'label_ar' => 'غير متوافق',
                'reason' => 'Verified fitment records for this product do not match the selected vehicle.',
                'matching_fitments' => [],
                'total_fitments' => $nonRejected->count(),
            ];
        }

        $hasModelContext = $modelId !== null;
        $verifiedMatches = $matched->filter(fn (ProductVehicleFitment $f) => ($f->verification_status ?? 'verified') === 'verified');

        if ($verifiedMatches->isNotEmpty() && $hasModelContext) {
            return [
                'status' => self::STATUS_VERIFIED_FIT,
                'label_en' => 'Verified Fit',
                'label_ar' => 'توافق موثق',
                'reason' => 'Confirmed against ecomerceNext verified vehicle fitment database.',
                'matching_fitments' => $verifiedMatches->map(fn (ProductVehicleFitment $f) => [
                    'id' => $f->id,
                    'label' => method_exists($f, 'displayLabel') ? $f->displayLabel() : trim(($f->make?->name ?? '') . ' ' . ($f->model?->name ?? '')),
                    'fitment_position' => $f->fitment_position ?? null,
                    'trim_name' => $f->trim_name ?? null,
                    'verification_status' => 'verified',
                ])->values()->all(),
                'total_fitments' => $nonRejected->count(),
            ];
        }

        return [
            'status' => self::STATUS_POTENTIAL_FIT,
            'label_en' => 'Potential Fit',
            'label_ar' => 'توافق محتمل',
            'reason' => !$hasModelContext
                ? 'Matches vehicle make; specify exact model, year, and engine to confirm Verified Fit.'
                : 'Fitment record is pending verification; confirm OEM number or consult seller/technician.',
            'matching_fitments' => $matched->map(fn (ProductVehicleFitment $f) => [
                'id' => $f->id,
                'label' => method_exists($f, 'displayLabel') ? $f->displayLabel() : trim(($f->make?->name ?? '') . ' ' . ($f->model?->name ?? '')),
                'fitment_position' => $f->fitment_position ?? null,
                'trim_name' => $f->trim_name ?? null,
                'verification_status' => $f->verification_status ?? 'pending_review',
            ])->values()->all(),
            'total_fitments' => $nonRejected->count(),
        ];
    }
}
