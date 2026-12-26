<?php

namespace App\Services;

use App\Models\BusinessSetting;
use App\Models\Currency;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use RuntimeException;

class CurrencyRateService
{
    public const ATTRIBUTION_URL = 'https://www.exchangerate-api.com';

    public function sourceUrl(string $base): string
    {
        return 'https://open.er-api.com/v6/latest/' . strtoupper($base);
    }

    protected function baseCurrency(): Currency
    {
        $base = get_system_default_currency();
        if (!$base) {
            throw new RuntimeException(translate('Base currency is not configured.'));
        }
        return $base;
    }

    /** Fetch and validate the provider response. Throws on failure so nothing is changed. */
    protected function fetchRates(string $base): array
    {
        $res = Http::timeout(20)->acceptJson()->get($this->sourceUrl($base));
        if (!$res->successful()) {
            throw new RuntimeException(translate('Rate provider returned HTTP error.') . ' (' . $res->status() . ')');
        }
        $json = $res->json();
        if (!is_array($json) || strtolower((string) ($json['result'] ?? '')) !== 'success' || empty($json['rates']) || !is_array($json['rates'])) {
            $reason = is_array($json) ? (string) ($json['error-type'] ?? '') : '';
            throw new RuntimeException(translate('Rate provider returned an invalid response.') . ($reason !== '' ? ' (' . $reason . ')' : ''));
        }
        return $json;
    }

    /**
     * Build a preview of all rate changes without saving anything.
     *
     * @return array<string, mixed>
     */
    public function preview(): array
    {
        $baseCurrency = $this->baseCurrency();
        $base = strtoupper((string) $baseCurrency->code);
        $json = $this->fetchRates($base);
        $apiRates = $json['rates'];

        $items = [];
        $skipped = [];
        foreach (Currency::orderBy('code')->get() as $currency) {
            $code = strtoupper((string) $currency->code);
            if ($code === $base) {
                continue;
            }
            $raw = $apiRates[$code] ?? null;
            if (!is_numeric($raw) || (float) $raw <= 0) {
                $skipped[] = [
                    'code' => $code,
                    'name' => $currency->name,
                    'reason' => translate('Rate not provided by provider'),
                ];
                continue;
            }
            $old = (float) $currency->exchange_rate;
            $new = round((float) $raw, 6);
            $change = $old > 0 ? (($new - $old) / $old) * 100 : null;
            $items[] = [
                'id' => (int) $currency->id,
                'code' => $code,
                'name' => $currency->name,
                'symbol' => $currency->symbol,
                'old_rate' => $old,
                'new_rate' => $new,
                'change_percent' => $change !== null ? round($change, 2) : null,
                'warning' => $change !== null && abs($change) > 10,
                'locked' => (int) ($currency->rate_locked ?? 0) === 1,
            ];
        }

        return [
            'base' => $base,
            'source' => $this->sourceUrl($base),
            'attribution_url' => self::ATTRIBUTION_URL,
            'provider_updated_at' => (string) ($json['time_last_update_utc'] ?? ''),
            'last_updated' => (string) get_setting('currency_rate_last_updated', ''),
            'items' => $items,
            'skipped' => $skipped,
            'has_warning' => collect($items)->contains(fn ($i) => $i['warning']),
        ];
    }

    /**
     * Fetch fresh rates and save all unlocked currencies. On provider failure nothing changes.
     *
     * @return array<string, mixed>
     */
    public function apply(): array
    {
        $preview = $this->preview();
        $base = $preview['base'];
        $applied = [];
        $skipped = $preview['skipped'];
        $now = now();

        DB::transaction(function () use ($preview, $base, $now, &$applied, &$skipped) {
            foreach ($preview['items'] as $item) {
                if (!empty($item['locked'])) {
                    $skipped[] = [
                        'code' => $item['code'],
                        'name' => $item['name'],
                        'reason' => translate('Rate is locked'),
                    ];
                    continue;
                }
                $currency = Currency::find($item['id']);
                if (!$currency || (int) ($currency->rate_locked ?? 0) === 1) {
                    continue;
                }
                $old = (float) $currency->exchange_rate;
                $new = (float) $item['new_rate'];
                if ($new <= 0) {
                    continue;
                }
                $change = $old > 0 ? (($new - $old) / $old) * 100 : null;
                $currency->exchange_rate = $new;
                if (Schema::hasColumn('currencies', 'rate_updated_at')) {
                    $currency->rate_updated_at = $now;
                }
                $currency->save();

                if (Schema::hasTable('currency_rate_histories')) {
                    DB::table('currency_rate_histories')->insert([
                        'base_code' => $base,
                        'currency_id' => $currency->id,
                        'code' => $currency->code,
                        'old_rate' => $old,
                        'new_rate' => $new,
                        'change_percent' => $change !== null ? round($change, 2) : null,
                        'source' => $preview['source'],
                        'created_at' => $now,
                    ]);
                }
                $applied[] = array_merge($item, [
                    'old_rate' => $old,
                    'change_percent' => $change !== null ? round($change, 2) : null,
                    'warning' => $change !== null && abs($change) > 10,
                ]);
            }

            BusinessSetting::updateOrCreate(
                ['type' => 'currency_rate_last_updated'],
                ['value' => $now->toDateTimeString()]
            );
        });

        Cache::forget('system_default_currency');
        Cache::forget('api_v1_bootstrap_currencies_v2');
        Cache::forget('business_settings');
        Cache::flush();

        return [
            'base' => $base,
            'applied' => $applied,
            'skipped' => $skipped,
            'has_warning' => collect($applied)->contains(fn ($i) => $i['warning']),
            'updated_at' => $now->toDateTimeString(),
            'attribution_url' => self::ATTRIBUTION_URL,
        ];
    }

    public function history(int $limit = 50): array
    {
        if (!Schema::hasTable('currency_rate_histories')) {
            return [];
        }
        $base = strtoupper((string) (get_system_default_currency()->code ?? 'BDT'));
        return DB::table('currency_rate_histories')
            ->where('base_code', $base)
            ->orderByDesc('id')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => (array) $row)
            ->all();
    }

    public function setLocked(int $currencyId, bool $locked): Currency
    {
        $currency = Currency::findOrFail($currencyId);
        $currency->rate_locked = $locked ? 1 : 0;
        $currency->save();
        Cache::forget('system_default_currency');
        Cache::forget('api_v1_bootstrap_currencies_v2');
        return $currency;
    }
}
