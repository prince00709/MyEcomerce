<?php

namespace App\Services;

use App\Models\Product;
use App\Models\Tax;
use Throwable;

class TaxCalculator
{
    /** @var array<int, Tax>|null */
    protected static ?array $classes = null;

    public static function flush(): void
    {
        self::$classes = null;
    }

    public static function enabled(): bool
    {
        try {
            return (string) get_setting('tax_enabled', '1') !== '0';
        } catch (Throwable $e) {
            return true;
        }
    }

    public static function included(): bool
    {
        return self::enabled() && (int) get_setting('tax_included_in_price', 0) === 1;
    }

    public static function label(): string
    {
        $label = trim((string) get_setting('tax_label', 'VAT'));
        return $label !== '' ? $label : 'VAT';
    }

    public static function bin(): string
    {
        return trim((string) get_setting('tax_bin', ''));
    }

    public static function shippingEnabled(): bool
    {
        return self::enabled() && (string) get_setting('tax_shipping', '0') === '1';
    }

    public static function defaultRate(): float
    {
        return max(0.0, (float) get_setting('vat_percentage', 0));
    }

    public static function mode(): string
    {
        if (!self::enabled()) {
            return 'disabled';
        }
        return self::included() ? 'inclusive' : 'exclusive';
    }

    /** @return array<int, Tax> */
    protected static function classes(): array
    {
        if (self::$classes === null) {
            try {
                self::$classes = Tax::query()->get()->keyBy('id')->all();
            } catch (Throwable $e) {
                self::$classes = [];
            }
        }
        return self::$classes;
    }

    /**
     * Calculate the tax for one unit of a product.
     *
     * Priority: master off > tax exempt > product tax classes > default VAT.
     * Flat product taxes are always added on top of the price (per unit).
     *
     * @return array{tax: float, included: bool, name: string, rate: float, type: string, mode: string, breakdown: array<int, array<string, mixed>>}
     */
    public static function unitTax(Product $product, float $unitPrice): array
    {
        $label = self::label();
        $result = [
            'tax' => 0.0,
            'tax_payable' => 0.0,
            'tax_included_amount' => 0.0,
            'included' => false,
            'name' => $label,
            'rate' => 0.0,
            'type' => 'percent',
            'mode' => 'default',
            'breakdown' => [],
        ];

        if (!self::enabled()) {
            $result['mode'] = 'disabled';
            return $result;
        }
        if ((int) ($product->tax_exempt ?? 0) === 1) {
            $result['mode'] = 'exempt';
            return $result;
        }

        $unitPrice = max(0.0, $unitPrice);
        $included = self::included();
        $classes = self::classes();

        $lines = [];
        $inclusiveTotal = 0.0;
        $exclusiveTotal = 0.0;
        $hasProductTax = false;

        foreach ($product->taxes as $productTax) {
            $rate = (float) ($productTax->tax ?? 0);
            if ($rate <= 0) {
                continue;
            }
            $class = $classes[$productTax->tax_id] ?? null;
            if ($class && (int) $class->tax_status !== 1) {
                continue;
            }
            $hasProductTax = true;
            $type = ($productTax->tax_type ?? 'amount') === 'percent' ? 'percent' : 'flat';
            $name = $class?->name ?: $label;

            if ($type === 'percent') {
                $lineIsInclusive = $included;
                $amount = $lineIsInclusive
                    ? ($unitPrice - ($unitPrice / (1 + $rate / 100)))
                    : ($unitPrice * $rate / 100);
            } else {
                // Flat product taxes are always added on top of unit price (exclusive),
                // without altering inclusive percent lines!
                $lineIsInclusive = false;
                $amount = $rate;
            }

            $roundedAmount = round(max(0.0, $amount), 2);
            if ($lineIsInclusive) {
                $inclusiveTotal += $roundedAmount;
            } else {
                $exclusiveTotal += $roundedAmount;
            }

            $lines[] = [
                'name' => $name,
                'rate' => round($rate, 2),
                'type' => $type,
                'amount' => $roundedAmount,
                'mode' => $lineIsInclusive ? 'inclusive' : 'exclusive',
            ];
        }

        if (!$hasProductTax) {
            $rate = self::defaultRate();
            if ($rate > 0) {
                $amount = $included
                    ? ($unitPrice - ($unitPrice / (1 + $rate / 100)))
                    : ($unitPrice * $rate / 100);
                $roundedAmount = round(max(0.0, $amount), 2);
                if ($included) {
                    $inclusiveTotal += $roundedAmount;
                } else {
                    $exclusiveTotal += $roundedAmount;
                }
                $lines[] = [
                    'name' => $label,
                    'rate' => $rate,
                    'type' => 'percent',
                    'amount' => $roundedAmount,
                    'mode' => $included ? 'inclusive' : 'exclusive',
                ];
            }
        }

        if (empty($lines)) {
            return $result;
        }

        $inclusiveTotal = round(max(0.0, $inclusiveTotal), 2);
        $exclusiveTotal = round(max(0.0, $exclusiveTotal), 2);
        $tax = round($inclusiveTotal + $exclusiveTotal, 2);
        if ($tax <= 0) {
            return $result;
        }

        $allIncluded = $exclusiveTotal <= 0 && $inclusiveTotal > 0;
        $primary = $lines[0];
        return [
            'tax' => $tax,
            'tax_payable' => $exclusiveTotal,
            'tax_included_amount' => $inclusiveTotal,
            'included' => $allIncluded,
            'name' => $primary['name'],
            'rate' => (float) $primary['rate'],
            'type' => (string) $primary['type'],
            'mode' => $allIncluded ? 'inclusive' : ($inclusiveTotal > 0 ? 'mixed' : 'exclusive'),
            'breakdown' => $lines,
        ];
    }

    /** Default VAT applied on the shipping fee when shipping tax is enabled. */
    public static function shippingTax(float $shippingCost): float
    {
        if (!self::shippingEnabled() || $shippingCost <= 0) {
            return 0.0;
        }
        $rate = self::defaultRate();
        if ($rate <= 0) {
            return 0.0;
        }
        return round($shippingCost * $rate / 100, 2);
    }
}
