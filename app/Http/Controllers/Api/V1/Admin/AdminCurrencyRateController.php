<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Services\CurrencyRateService;
use Illuminate\Http\Request;
use Throwable;

class AdminCurrencyRateController extends Controller
{
    use ApiResponseTrait;

    public function __construct(protected CurrencyRateService $rates)
    {
    }

    public function preview()
    {
        try {
            return $this->successResponse($this->rates->preview(), translate('Rate preview fetched.'));
        } catch (Throwable $e) {
            return $this->errorResponse($e->getMessage(), 422);
        }
    }

    public function apply()
    {
        try {
            return $this->successResponse($this->rates->apply(), translate('Currency rates updated.'));
        } catch (Throwable $e) {
            return $this->errorResponse($e->getMessage(), 422);
        }
    }

    public function history()
    {
        return $this->successResponse(['history' => $this->rates->history()], translate('Rate history fetched.'));
    }

    public function toggleLock(Request $request, int $id)
    {
        $validated = $request->validate(['locked' => ['required', 'boolean']]);
        $currency = $this->rates->setLocked($id, (bool) $validated['locked']);
        return $this->successResponse($currency, $locked = $validated['locked']
            ? translate('Currency rate locked.')
            : translate('Currency rate unlocked.'));
    }
}
