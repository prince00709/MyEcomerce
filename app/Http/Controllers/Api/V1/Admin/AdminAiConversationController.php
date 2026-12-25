<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\AI\AiConversation;
use App\Models\AI\AiConversationMessage;
use App\Models\AI\AiSafetyEvent;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AdminAiConversationController extends Controller
{
    use ApiResponseTrait;

    /**
     * Paginated list of all AI Assistant conversations with dynamic filters,
     * chat/reply previews, aggregate KPIs, and available filter facets.
     */
    public function index(Request $request)
    {
        $perPage = max(5, min(100, (int) $request->input('per_page', 20)));

        $query = $this->buildFilteredConversationQuery($request);

        // Compute dynamic KPIs across the filtered set
        $filteredIdsSub = (clone $query)->select('ai_conversations.id');

        $totalConversations = (clone $query)->count();
        $registeredCount = (clone $query)->whereNotNull('user_id')->count();
        $guestCount = max(0, $totalConversations - $registeredCount);

        $msgAgg = AiConversationMessage::query()
            ->whereIn('conversation_id', $filteredIdsSub)
            ->selectRaw('COUNT(*) as total_messages')
            ->selectRaw("SUM(CASE WHEN role = 'user' THEN 1 ELSE 0 END) as user_messages")
            ->selectRaw("SUM(CASE WHEN role = 'assistant' THEN 1 ELSE 0 END) as assistant_replies")
            ->selectRaw('COALESCE(SUM(input_tokens + output_tokens), 0) as total_tokens')
            ->selectRaw("ROUND(AVG(CASE WHEN role = 'assistant' AND latency_ms > 0 THEN latency_ms ELSE NULL END)) as avg_latency_ms")
            ->first();

        $safetyAlertsCount = AiSafetyEvent::query()
            ->whereIn('conversation_id', $filteredIdsSub)
            ->count();

        $paginator = (clone $query)
            ->with([
                'user:id,name,email,user_type,phone',
                'messages' => fn ($q) => $q->orderBy('id'),
            ])
            ->withCount('safetyEvents')
            ->orderByDesc('last_message_at')
            ->orderByDesc('id')
            ->paginate($perPage);

        $items = $paginator->getCollection()->map(function (AiConversation $conv) {
            $messages = $conv->messages;
            $userMsgs = $messages->where('role', 'user')->values();
            $assistantMsgs = $messages->where('role', 'assistant')->values();

            $firstUser = $userMsgs->first();
            $lastUser = $userMsgs->last();
            $lastAssistant = $assistantMsgs->last();

            $totalTokens = (int) $messages->sum(fn ($m) => (int) $m->input_tokens + (int) $m->output_tokens);
            $latencies = $assistantMsgs->pluck('latency_ms')->filter(fn ($v) => (int) $v > 0);
            $avgLatency = $latencies->count() > 0 ? (int) round($latencies->avg()) : 0;

            $hasSafety = ((int) $conv->safety_events_count > 0)
                || $assistantMsgs->contains(fn ($m) => !empty($m->safety_payload_json['triggered']));

            return [
                'id' => (int) $conv->id,
                'uuid' => (string) $conv->uuid,
                'title' => $conv->title ?: Str::limit((string) ($firstUser?->content ?? 'Untitled Chat'), 80),
                'language' => (string) ($conv->language ?: 'en'),
                'entry_source' => (string) ($conv->entry_source ?: 'storefront'),
                'is_guest' => $conv->user_id === null,
                'user' => $conv->user ? [
                    'id' => (int) $conv->user->id,
                    'name' => (string) $conv->user->name,
                    'email' => (string) $conv->user->email,
                    'user_type' => (string) ($conv->user->user_type ?? 'customer'),
                ] : null,
                'vehicle_label' => $conv->context_json['vehicle']['label'] ?? null,
                'city' => $conv->context_json['city'] ?? null,
                'message_count' => (int) ($conv->message_count ?: $messages->count()),
                'user_messages_count' => $userMsgs->count(),
                'assistant_messages_count' => $assistantMsgs->count(),
                'first_user_message' => $firstUser ? Str::limit((string) $firstUser->content, 160) : null,
                'last_user_message' => $lastUser ? Str::limit((string) $lastUser->content, 180) : null,
                'last_assistant_reply' => $lastAssistant ? Str::limit((string) $lastAssistant->content, 220) : null,
                'provider_slug' => $lastAssistant?->provider_slug,
                'model_identifier' => $lastAssistant?->model_identifier,
                'total_tokens' => $totalTokens,
                'avg_latency_ms' => $avgLatency,
                'safety_events_count' => (int) $conv->safety_events_count,
                'safety_triggered' => $hasSafety,
                'last_message_at' => $conv->last_message_at?->toIso8601String(),
                'created_at' => $conv->created_at?->toIso8601String(),
            ];
        })->values();

        // Dynamic filter facets from real DB data
        $entrySources = AiConversation::query()
            ->whereNotNull('entry_source')
            ->where('entry_source', '!=', '')
            ->distinct()
            ->orderBy('entry_source')
            ->pluck('entry_source')
            ->values();

        $providers = AiConversationMessage::query()
            ->whereNotNull('provider_slug')
            ->where('provider_slug', '!=', '')
            ->distinct()
            ->orderBy('provider_slug')
            ->pluck('provider_slug')
            ->values();

        return $this->successResponse([
            'conversations' => $items,
            'kpis' => [
                'total_conversations' => $totalConversations,
                'registered_conversations' => $registeredCount,
                'guest_conversations' => $guestCount,
                'total_messages' => (int) ($msgAgg->total_messages ?? 0),
                'user_messages' => (int) ($msgAgg->user_messages ?? 0),
                'assistant_replies' => (int) ($msgAgg->assistant_replies ?? 0),
                'safety_alerts' => $safetyAlertsCount,
                'total_tokens' => (int) ($msgAgg->total_tokens ?? 0),
                'avg_latency_ms' => (int) ($msgAgg->avg_latency_ms ?? 0),
            ],
            'filters' => [
                'entry_sources' => $entrySources,
                'languages' => ['en', 'ar', 'bn'],
                'providers' => $providers,
            ],
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    /**
     * Full conversation detail with all chronological user chats and assistant replies,
     * grounded recommendations, safety payloads, and telemetry.
     */
    public function show(string $uuid)
    {
        $conv = AiConversation::with([
            'user:id,name,email,phone,user_type',
            'messages' => fn ($q) => $q->orderBy('id'),
            'safetyEvents' => fn ($q) => $q->orderBy('id'),
        ])->where('uuid', $uuid)->first();

        if (!$conv) {
            return $this->notFoundResponse('AI conversation not found.');
        }

        $messages = $conv->messages->map(function (AiConversationMessage $m) {
            return [
                'id' => (int) $m->id,
                'conversation_id' => (int) $m->conversation_id,
                'role' => (string) $m->role,
                'content' => (string) $m->content,
                'language' => (string) ($m->language ?: 'en'),
                'attachments_json' => $m->attachments_json,
                'structured_payload_json' => $m->structured_payload_json,
                'safety_payload_json' => $m->safety_payload_json,
                'provider_slug' => $m->provider_slug,
                'model_identifier' => $m->model_identifier,
                'input_tokens' => (int) $m->input_tokens,
                'output_tokens' => (int) $m->output_tokens,
                'latency_ms' => (int) $m->latency_ms,
                'status' => (string) ($m->status ?: 'completed'),
                'created_at' => $m->created_at?->toIso8601String(),
            ];
        })->values();

        $totalTokens = (int) $conv->messages->sum(fn ($m) => (int) $m->input_tokens + (int) $m->output_tokens);
        $assistantMsgs = $conv->messages->where('role', 'assistant');
        $latencies = $assistantMsgs->pluck('latency_ms')->filter(fn ($v) => (int) $v > 0);

        return $this->successResponse([
            'conversation' => [
                'id' => (int) $conv->id,
                'uuid' => (string) $conv->uuid,
                'title' => $conv->title ?: 'Untitled Chat',
                'language' => (string) ($conv->language ?: 'en'),
                'entry_source' => (string) ($conv->entry_source ?: 'storefront'),
                'is_guest' => $conv->user_id === null,
                'user' => $conv->user ? [
                    'id' => (int) $conv->user->id,
                    'name' => (string) $conv->user->name,
                    'email' => (string) $conv->user->email,
                    'phone' => $conv->user->phone,
                    'user_type' => (string) ($conv->user->user_type ?? 'customer'),
                ] : null,
                'context_json' => $conv->context_json,
                'message_count' => (int) ($conv->message_count ?: $messages->count()),
                'total_tokens' => $totalTokens,
                'avg_latency_ms' => $latencies->count() > 0 ? (int) round($latencies->avg()) : 0,
                'last_message_at' => $conv->last_message_at?->toIso8601String(),
                'created_at' => $conv->created_at?->toIso8601String(),
                'safety_events' => $conv->safetyEvents->map(fn ($ev) => [
                    'id' => (int) $ev->id,
                    'severity' => (string) $ev->severity,
                    'categories' => $ev->categories_json ?? [],
                    'stop_driving' => (bool) $ev->stop_driving,
                    'created_at' => $ev->created_at?->toIso8601String(),
                ])->values(),
            ],
            'messages' => $messages,
        ]);
    }

    /**
     * Dynamic CSV export of paired User Chat -> Assistant Reply rows matching active filters.
     */
    public function export(Request $request)
    {
        $conversations = $this->buildFilteredConversationQuery($request)
            ->with([
                'user:id,name,email',
                'messages' => fn ($q) => $q->orderBy('id'),
            ])
            ->orderByDesc('last_message_at')
            ->limit(500)
            ->get();

        $filename = 'ecomercenext-ai-conversations-' . now()->format('Y-m-d-His') . '.csv';

        return response()->streamDownload(function () use ($conversations) {
            $out = fopen('php://output', 'w');
            // UTF-8 BOM for clean Arabic/Bengali rendering in Excel
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'Conversation UUID',
                'Title',
                'User / Guest',
                'Email',
                'Language',
                'Entry Source',
                'User Chat',
                'AI Assistant Reply',
                'Scope Status',
                'Safety Triggered',
                'Provider',
                'Model',
                'Total Tokens',
                'Latency (ms)',
                'Timestamp',
            ]);

            foreach ($conversations as $conv) {
                $msgs = $conv->messages->values();
                $count = $msgs->count();
                for ($i = 0; $i < $count; $i++) {
                    $m = $msgs[$i];
                    if ($m->role !== 'user') {
                        continue;
                    }
                    $reply = null;
                    for ($j = $i + 1; $j < $count; $j++) {
                        if ($msgs[$j]->role === 'assistant') {
                            $reply = $msgs[$j];
                            break;
                        }
                        if ($msgs[$j]->role === 'user') {
                            break;
                        }
                    }

                    $scopeStatus = $reply?->structured_payload_json['scope_status'] ?? 'in_scope';
                    $safetyFlag = !empty($reply?->safety_payload_json['triggered']) ? 'Yes' : 'No';
                    $tokens = (int) ($reply?->input_tokens ?? 0) + (int) ($reply?->output_tokens ?? 0);

                    fputcsv($out, [
                        $conv->uuid,
                        $conv->title ?: 'Untitled Chat',
                        $conv->user ? $conv->user->name : 'Guest',
                        $conv->user?->email ?? '',
                        $conv->language ?: 'en',
                        $conv->entry_source ?: 'storefront',
                        $m->content,
                        $reply?->content ?? '(No reply recorded)',
                        $scopeStatus,
                        $safetyFlag,
                        $reply?->provider_slug ?? '',
                        $reply?->model_identifier ?? '',
                        $tokens,
                        (int) ($reply?->latency_ms ?? 0),
                        $m->created_at?->toDateTimeString() ?? '',
                    ]);
                }
            }
            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Soft-delete an AI Assistant conversation from admin history.
     */
    public function destroy(string $uuid)
    {
        $conv = AiConversation::where('uuid', $uuid)->first();
        if (!$conv) {
            return $this->notFoundResponse('AI conversation not found.');
        }

        $conv->delete();

        return $this->successResponse(['uuid' => $uuid], 'Conversation deleted successfully.');
    }

    /**
     * Shared dynamic filter builder used by both index() and export().
     */
    private function buildFilteredConversationQuery(Request $request): Builder
    {
        $query = AiConversation::query();

        $search = trim((string) $request->input('q', ''));
        if ($search !== '') {
            $like = '%' . $search . '%';
            $query->where(function (Builder $q) use ($like) {
                $q->where('ai_conversations.title', 'like', $like)
                    ->orWhere('ai_conversations.uuid', 'like', $like)
                    ->orWhereHas('user', function (Builder $uq) use ($like) {
                        $uq->where('name', 'like', $like)
                            ->orWhere('email', 'like', $like);
                    })
                    ->orWhereHas('messages', function (Builder $mq) use ($like) {
                        $mq->where('content', 'like', $like);
                    });
            });
        }

        $userType = (string) $request->input('user_type', 'all');
        if ($userType === 'registered') {
            $query->whereNotNull('user_id');
        } elseif ($userType === 'guest') {
            $query->whereNull('user_id');
        }

        $language = trim((string) $request->input('language', ''));
        if ($language !== '' && $language !== 'all') {
            $query->where('language', $language);
        }

        $entrySource = trim((string) $request->input('entry_source', ''));
        if ($entrySource !== '' && $entrySource !== 'all') {
            $query->where('entry_source', $entrySource);
        }

        $providerSlug = trim((string) $request->input('provider_slug', ''));
        if ($providerSlug !== '' && $providerSlug !== 'all') {
            $query->whereHas('messages', fn (Builder $mq) => $mq->where('provider_slug', $providerSlug));
        }

        if ($request->boolean('safety_only')) {
            $query->where(function (Builder $q) {
                $q->whereHas('safetyEvents')
                    ->orWhereHas('messages', function (Builder $mq) {
                        $mq->whereNotNull('safety_payload_json')
                            ->where('safety_payload_json', 'like', '%"triggered":true%');
                    });
            });
        }

        $dateFrom = trim((string) $request->input('date_from', ''));
        if ($dateFrom !== '') {
            try {
                $query->where('ai_conversations.created_at', '>=', Carbon::parse($dateFrom)->startOfDay());
            } catch (\Throwable) {
                // Ignore malformed date filter
            }
        }

        $dateTo = trim((string) $request->input('date_to', ''));
        if ($dateTo !== '') {
            try {
                $query->where('ai_conversations.created_at', '<=', Carbon::parse($dateTo)->endOfDay());
            } catch (\Throwable) {
                // Ignore malformed date filter
            }
        }

        return $query;
    }
}
