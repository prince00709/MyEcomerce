<?php

namespace App\Console\Commands;

use App\Models\AI\AiConversation;
use App\Services\AI\AiConfigService;
use Illuminate\Console\Command;

class PruneAiConversationsCommand extends Command
{
    protected $signature = 'ai:prune-expired';
    protected $description = 'Prune expired AI assistant conversations according to configured data retention days.';

    public function handle(AiConfigService $config): int
    {
        if (!\App\Services\ModuleManager::isEnabled('ai')) {
            $this->info('Module ai is disabled; skipping conversation pruning.');
            return self::SUCCESS;
        }

        $retentionDays = max(1, (int) ($config->getSetting('retention_days', 90) ?: 90));
        $cutoff = now()->subDays($retentionDays);

        $deleted = AiConversation::where(function ($q) use ($cutoff) {
            $q->whereNotNull('expires_at')->where('expires_at', '<=', now())
                ->orWhere(function ($inner) use ($cutoff) {
                    $inner->whereNull('expires_at')->where('updated_at', '<', $cutoff);
                });
        })->delete();

        $this->info("Pruned {$deleted} expired AI conversation(s) (retention: {$retentionDays} days).");

        return self::SUCCESS;
    }
}
