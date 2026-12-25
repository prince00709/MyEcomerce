<?php

namespace App\Services\AI\DTOs;

class AiUsage
{
    public function __construct(
        public readonly int $inputTokens = 0,
        public readonly int $outputTokens = 0,
        public readonly int $totalTokens = 0,
        public readonly ?float $providerReportedCostUsd = null,
    ) {}

    public static function fromCounts(int $input, int $output, ?int $total = null, ?float $reportedCostUsd = null): self
    {
        $in = max(0, $input);
        $out = max(0, $output);
        $tot = $total !== null ? max(0, $total) : ($in + $out);

        return new self($in, $out, $tot, $reportedCostUsd);
    }
}
