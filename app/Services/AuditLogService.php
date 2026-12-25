<?php

namespace App\Services;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

class AuditLogService
{
    public function record(
        string $action,
        ?Model $auditable = null,
        array $oldValues = [],
        array $newValues = [],
        ?int $actorId = null,
        ?string $actorType = null,
        ?string $reason = null,
        array $metadata = []
    ): void {
        try {
            if (Schema::hasTable('audit_logs')) {
                DB::table('audit_logs')->insert([
                    'actor_id' => $actorId,
                    'actor_type' => $actorType,
                    'action' => $action,
                    'auditable_type' => $auditable ? get_class($auditable) : null,
                    'auditable_id' => $auditable?->getKey(),
                    'old_values' => !empty($oldValues) ? json_encode($oldValues) : null,
                    'new_values' => !empty($newValues) ? json_encode($newValues) : null,
                    'reason' => $reason,
                    'metadata' => !empty($metadata) ? json_encode($metadata) : null,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                return;
            }
        } catch (\Throwable) {
            // Fall back to application log if audit_logs schema differs
        }

        Log::info('[AuditLog] ' . $action, [
            'actor_id' => $actorId,
            'actor_type' => $actorType,
            'auditable' => $auditable ? (get_class($auditable) . '#' . $auditable->getKey()) : null,
            'new_values' => $newValues,
        ]);
    }
}
