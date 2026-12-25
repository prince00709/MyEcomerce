<?php

namespace App\Services;

use App\Models\Order;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class CustomerIntelligenceService
{
    private const DISPOSABLE_DOMAINS = [
        'tempmail.com', 'temp-mail.org', 'mailinator.com', 'guerrillamail.com',
        'yopmail.com', '10minutemail.com', 'sharklasers.com', 'trashmail.com',
        'throwawaymail.com', 'fakeinbox.com', 'getnada.com', 'dispostable.com',
        'maildrop.cc', 'mintemail.com', 'mohmal.com',
    ];

    /**
     * Lightweight fraud + lifecycle summary for customer table rows.
     */
    public function summarizeRegisteredCustomer(User $user, ?Collection $orders = null): array
    {
        $orders = $orders ?? Order::where('user_id', $user->id)->orderByDesc('id')->get();
        $fraud = $this->evaluateRegisteredFraud($user, $orders);
        $stage = $this->resolveLifecycleStage($user, $orders, false);

        return [
            'lifecycle_stage' => $stage,
            'fraud' => [
                'detected' => $fraud['detected'],
                'score' => $fraud['score'],
                'risk_level' => $fraud['risk_level'],
                'flags_count' => count($fraud['signals']),
                'top_reason' => $fraud['signals'][0]['title'] ?? null,
            ],
        ];
    }

    /**
     * Full lifecycle + fraud intelligence for Registered Customer Details drawer.
     */
    public function analyzeRegisteredCustomer(User $user): array
    {
        $orders = Order::where('user_id', $user->id)
            ->withCount('orderDetails')
            ->orderByDesc('id')
            ->get();

        $refunds = Schema::hasTable('refund_requests')
            ? DB::table('refund_requests')->where('user_id', $user->id)->orderByDesc('id')->get()
            : collect();

        $rfqs = Schema::hasTable('rfq_requests')
            ? DB::table('rfq_requests')->where('user_id', $user->id)->orderByDesc('id')->get()
            : collect();

        $tickets = Schema::hasTable('tickets')
            ? DB::table('tickets')->where('user_id', $user->id)->orderByDesc('id')->get()
            : collect();

        $wallets = Schema::hasTable('wallets')
            ? DB::table('wallets')->where('user_id', $user->id)->orderByDesc('id')->get()
            : collect();

        $reviewsCount = Schema::hasTable('reviews')
            ? (int) DB::table('reviews')->where('user_id', $user->id)->count()
            : 0;

        $fraud = $this->evaluateRegisteredFraud($user, $orders, $refunds);
        $lifecycle = $this->buildRegisteredLifecycle($user, $orders, $refunds, $rfqs, $tickets, $wallets, $reviewsCount);

        return [
            'lifecycle' => $lifecycle,
            'fraud' => $fraud,
        ];
    }

    /**
     * Full lifecycle + fraud intelligence for Guest Customer (grouped by email/phone from guest orders).
     */
    public function analyzeGuestCustomer(array $guestMeta, Collection $guestOrders): array
    {
        $orders = $guestOrders->sortByDesc('id')->values();
        $fraud = $this->evaluateGuestFraud($guestMeta, $orders);
        $lifecycle = $this->buildGuestLifecycle($guestMeta, $orders);

        return [
            'lifecycle' => $lifecycle,
            'fraud' => $fraud,
        ];
    }

    private function resolveLifecycleStage(?User $user, Collection $orders, bool $isGuest): array
    {
        if ($isGuest) {
            $count = $orders->count();
            return [
                'code' => $count >= 2 ? 'repeat_guest' : 'guest_buyer',
                'label' => $count >= 2 ? 'Repeat Guest' : 'Guest Checkout',
                'tone' => 'amber',
            ];
        }

        if ($user && $user->banned) {
            return [
                'code' => 'blocked',
                'label' => 'Suspended / Blocked',
                'tone' => 'rose',
            ];
        }

        $ordersCount = $orders->count();
        $totalSpent = (float) $orders->where('delivery_status', '!=', 'cancelled')->sum('grand_total');

        if ($ordersCount === 0) {
            return [
                'code' => 'prospect',
                'label' => 'Registered Lead',
                'tone' => 'slate',
            ];
        }

        $lastOrderTs = $this->extractOrderTimestamp($orders->first());
        $daysSinceLast = max(0, (int) floor((time() - $lastOrderTs) / 86400));

        if ($daysSinceLast > 180) {
            return [
                'code' => 'churned',
                'label' => 'Dormant / Churned',
                'tone' => 'rose',
            ];
        }
        if ($daysSinceLast > 90) {
            return [
                'code' => 'at_risk',
                'label' => 'At-Risk',
                'tone' => 'amber',
            ];
        }
        if ($ordersCount >= 5 || $totalSpent >= 5000 || ($user && $user->account_type === 'business' && $user->b2b_status === 'approved' && $ordersCount >= 2)) {
            return [
                'code' => 'vip',
                'label' => 'VIP / High-Value',
                'tone' => 'violet',
            ];
        }
        if ($ordersCount >= 2) {
            return [
                'code' => 'active',
                'label' => 'Repeat Buyer',
                'tone' => 'emerald',
            ];
        }

        return [
            'code' => 'new_buyer',
            'label' => 'First-Time Buyer',
            'tone' => 'sky',
        ];
    }

    private function buildRegisteredLifecycle(
        User $user,
        Collection $orders,
        Collection $refunds,
        Collection $rfqs,
        Collection $tickets,
        Collection $wallets,
        int $reviewsCount
    ): array {
        $stage = $this->resolveLifecycleStage($user, $orders, false);
        $ordersCount = $orders->count();
        $deliveredCount = $orders->where('delivery_status', 'delivered')->count();
        $cancelledCount = $orders->where('delivery_status', 'cancelled')->count();
        $validOrders = $orders->where('delivery_status', '!=', 'cancelled');
        $totalSpent = (float) $validOrders->sum('grand_total');
        $avgOrderValue = $validOrders->count() > 0 ? ($totalSpent / $validOrders->count()) : 0.0;

        $createdAt = $user->created_at ? Carbon::parse($user->created_at) : null;
        $accountAgeDays = $createdAt ? max(0, (int) $createdAt->diffInDays(now())) : 0;

        $sortedAsc = $orders->sortBy(fn ($o) => $this->extractOrderTimestamp($o))->values();
        $firstOrder = $sortedAsc->first();
        $lastOrder = $sortedAsc->last();
        $firstOrderTs = $firstOrder ? $this->extractOrderTimestamp($firstOrder) : null;
        $lastOrderTs = $lastOrder ? $this->extractOrderTimestamp($lastOrder) : null;
        $daysSinceLastOrder = $lastOrderTs ? max(0, (int) floor((time() - $lastOrderTs) / 86400)) : null;

        $fulfillmentRate = $ordersCount > 0 ? round(($deliveredCount / $ordersCount) * 100, 1) : 0.0;
        $cancellationRate = $ordersCount > 0 ? round(($cancelledCount / $ordersCount) * 100, 1) : 0.0;

        // 5-Step Journey Progress
        $isVerified = !empty($user->email_verified_at) || ($user->account_type === 'business' && $user->b2b_status === 'approved');
        $steps = [
            [
                'key' => 'registered',
                'label' => 'Registered',
                'completed' => true,
                'date' => $createdAt ? $createdAt->format('d M Y') : null,
            ],
            [
                'key' => 'verified',
                'label' => $user->account_type === 'business' ? 'B2B Verified' : 'Verified',
                'completed' => $isVerified,
                'date' => $user->email_verified_at ? Carbon::parse($user->email_verified_at)->format('d M Y') : null,
            ],
            [
                'key' => 'first_order',
                'label' => 'First Order',
                'completed' => $ordersCount >= 1,
                'date' => $firstOrderTs ? date('d M Y', $firstOrderTs) : null,
            ],
            [
                'key' => 'repeat',
                'label' => 'Repeat Buyer',
                'completed' => $ordersCount >= 2,
                'date' => $ordersCount >= 2 && $sortedAsc->get(1) ? date('d M Y', $this->extractOrderTimestamp($sortedAsc->get(1))) : null,
            ],
            [
                'key' => 'vip',
                'label' => 'VIP Account',
                'completed' => $stage['code'] === 'vip',
                'date' => null,
            ],
        ];

        // Build chronological timeline
        $events = [];

        if ($createdAt) {
            $events[] = [
                'id' => 'user-created-' . $user->id,
                'type' => 'account_created',
                'tone' => 'slate',
                'title' => 'Customer Account Created',
                'description' => ($user->account_type === 'business' ? 'Registered as B2B Business account' : 'Registered as Retail customer')
                    . ($user->company_name ? " ({$user->company_name})" : ''),
                'timestamp' => $createdAt->timestamp,
                'date_formatted' => $createdAt->format('d M Y, h:i A'),
                'order_encrypted_id' => null,
            ];
        }

        if (!empty($user->email_verified_at)) {
            $verifiedAt = Carbon::parse($user->email_verified_at);
            $events[] = [
                'id' => 'user-verified-' . $user->id,
                'type' => 'verified',
                'tone' => 'emerald',
                'title' => 'Email Address Verified',
                'description' => "Verified {$user->email}",
                'timestamp' => $verifiedAt->timestamp,
                'date_formatted' => $verifiedAt->format('d M Y, h:i A'),
                'order_encrypted_id' => null,
            ];
        }

        if ($user->account_type === 'business') {
            $b2bStatus = $user->b2b_status ?: 'pending';
            $events[] = [
                'id' => 'b2b-status-' . $user->id,
                'type' => 'b2b',
                'tone' => $b2bStatus === 'approved' ? 'indigo' : ($b2bStatus === 'rejected' ? 'rose' : 'amber'),
                'title' => 'B2B Business Status: ' . ucfirst($b2bStatus),
                'description' => trim(($user->company_name ?: 'Business Account') . ($user->commercial_registration_no ? " · CR {$user->commercial_registration_no}" : '')),
                'timestamp' => ($user->updated_at ? Carbon::parse($user->updated_at)->timestamp : time()) - 1,
                'date_formatted' => $user->updated_at ? Carbon::parse($user->updated_at)->format('d M Y, h:i A') : 'Active',
                'order_encrypted_id' => null,
            ];
        }

        foreach ($orders->take(20) as $o) {
            $ts = $this->extractOrderTimestamp($o);
            $status = $o->delivery_status ?: 'pending';
            $tone = match ($status) {
                'delivered' => 'emerald',
                'cancelled' => 'rose',
                'on_the_way', 'picked_up', 'confirmed' => 'sky',
                default => 'amber',
            };
            $events[] = [
                'id' => 'order-' . $o->id,
                'type' => $status === 'cancelled' ? 'order_cancelled' : ($status === 'delivered' ? 'order_delivered' : 'order_placed'),
                'tone' => $tone,
                'title' => "Order #{$o->code} — " . ucfirst(str_replace('_', ' ', $status)),
                'description' => single_price((float) $o->grand_total)
                    . ' · ' . ($o->payment_status === 'paid' ? 'Paid' : 'Unpaid')
                    . ' (' . strtoupper(str_replace('_', ' ', (string) ($o->payment_type ?: 'COD'))) . ')',
                'timestamp' => $ts,
                'date_formatted' => date('d M Y, h:i A', $ts),
                'order_encrypted_id' => encrypt((string) $o->id),
            ];
        }

        foreach ($refunds->take(10) as $r) {
            $ts = !empty($r->created_at) ? Carbon::parse($r->created_at)->timestamp : time();
            $events[] = [
                'id' => 'refund-' . $r->id,
                'type' => 'refund',
                'tone' => 'rose',
                'title' => 'Refund Request Submitted',
                'description' => 'Amount: ' . single_price((float) ($r->refund_amount ?? 0)) . (!empty($r->reason) ? ' · ' . mb_strimwidth((string) $r->reason, 0, 80, '...') : ''),
                'timestamp' => $ts,
                'date_formatted' => date('d M Y, h:i A', $ts),
                'order_encrypted_id' => null,
            ];
        }

        foreach ($rfqs->take(10) as $rfq) {
            $ts = !empty($rfq->created_at) ? Carbon::parse($rfq->created_at)->timestamp : time();
            $ref = $rfq->reference_code ?? ('RFQ-' . $rfq->id);
            $events[] = [
                'id' => 'rfq-' . $rfq->id,
                'type' => 'rfq',
                'tone' => 'violet',
                'title' => "B2B RFQ {$ref} — " . ucfirst((string) ($rfq->status ?? 'pending')),
                'description' => !empty($rfq->quoted_total) ? 'Quoted: ' . single_price((float) $rfq->quoted_total) : 'Quote request submitted',
                'timestamp' => $ts,
                'date_formatted' => date('d M Y, h:i A', $ts),
                'order_encrypted_id' => null,
            ];
        }

        foreach ($wallets->take(8) as $w) {
            $ts = !empty($w->created_at) ? Carbon::parse($w->created_at)->timestamp : time();
            $events[] = [
                'id' => 'wallet-' . $w->id,
                'type' => 'wallet',
                'tone' => 'emerald',
                'title' => 'Wallet Transaction — ' . single_price((float) ($w->amount ?? 0)),
                'description' => ucfirst(str_replace('_', ' ', (string) ($w->payment_method ?? 'wallet'))),
                'timestamp' => $ts,
                'date_formatted' => date('d M Y, h:i A', $ts),
                'order_encrypted_id' => null,
            ];
        }

        foreach ($tickets->take(8) as $t) {
            $ts = !empty($t->created_at) ? Carbon::parse($t->created_at)->timestamp : time();
            $events[] = [
                'id' => 'ticket-' . $t->id,
                'type' => 'ticket',
                'tone' => 'amber',
                'title' => 'Support Ticket #' . ($t->code ?? $t->id),
                'description' => (string) ($t->subject ?? 'Customer support inquiry'),
                'timestamp' => $ts,
                'date_formatted' => date('d M Y, h:i A', $ts),
                'order_encrypted_id' => null,
            ];
        }

        if ($user->banned) {
            $ts = $user->updated_at ? Carbon::parse($user->updated_at)->timestamp : time();
            $events[] = [
                'id' => 'user-banned-' . $user->id,
                'type' => 'blocked',
                'tone' => 'rose',
                'title' => 'Account Suspended / Blocked',
                'description' => 'Customer access is currently restricted by an administrator.',
                'timestamp' => $ts,
                'date_formatted' => date('d M Y, h:i A', $ts),
                'order_encrypted_id' => null,
            ];
        }

        usort($events, fn ($a, $b) => $b['timestamp'] <=> $a['timestamp']);

        return [
            'stage' => $stage,
            'steps' => $steps,
            'metrics' => [
                'account_age_days' => $accountAgeDays,
                'first_order_date' => $firstOrderTs ? date('d M Y', $firstOrderTs) : null,
                'last_order_date' => $lastOrderTs ? date('d M Y', $lastOrderTs) : null,
                'days_since_last_order' => $daysSinceLastOrder,
                'avg_order_value' => round($avgOrderValue, 2),
                'avg_order_value_formatted' => single_price($avgOrderValue),
                'delivered_orders_count' => $deliveredCount,
                'cancelled_orders_count' => $cancelledCount,
                'fulfillment_rate' => $fulfillmentRate,
                'cancellation_rate' => $cancellationRate,
                'refund_requests_count' => $refunds->count(),
                'rfqs_count' => $rfqs->count(),
                'tickets_count' => $tickets->count(),
                'wallet_tx_count' => $wallets->count(),
                'reviews_count' => $reviewsCount,
            ],
            'timeline' => array_slice($events, 0, 30),
        ];
    }

    private function buildGuestLifecycle(array $guestMeta, Collection $orders): array
    {
        $stage = $this->resolveLifecycleStage(null, $orders, true);
        $ordersCount = $orders->count();
        $deliveredCount = $orders->where('delivery_status', 'delivered')->count();
        $cancelledCount = $orders->where('delivery_status', 'cancelled')->count();
        $validOrders = $orders->where('delivery_status', '!=', 'cancelled');
        $totalSpent = (float) $validOrders->sum('grand_total');
        $avgOrderValue = $validOrders->count() > 0 ? ($totalSpent / $validOrders->count()) : 0.0;

        $sortedAsc = $orders->sortBy(fn ($o) => $this->extractOrderTimestamp($o))->values();
        $firstOrderTs = $sortedAsc->first() ? $this->extractOrderTimestamp($sortedAsc->first()) : null;
        $lastOrderTs = $sortedAsc->last() ? $this->extractOrderTimestamp($sortedAsc->last()) : null;
        $daysSinceLastOrder = $lastOrderTs ? max(0, (int) floor((time() - $lastOrderTs) / 86400)) : null;

        $steps = [
            [
                'key' => 'guest_checkout',
                'label' => 'Guest Checkout',
                'completed' => true,
                'date' => $firstOrderTs ? date('d M Y', $firstOrderTs) : null,
            ],
            [
                'key' => 'first_order',
                'label' => 'First Order',
                'completed' => $ordersCount >= 1,
                'date' => $firstOrderTs ? date('d M Y', $firstOrderTs) : null,
            ],
            [
                'key' => 'repeat',
                'label' => 'Repeat Guest',
                'completed' => $ordersCount >= 2,
                'date' => $ordersCount >= 2 && $sortedAsc->get(1) ? date('d M Y', $this->extractOrderTimestamp($sortedAsc->get(1))) : null,
            ],
            [
                'key' => 'registered',
                'label' => 'Registered Account',
                'completed' => false,
                'date' => null,
            ],
        ];

        $events = [];
        foreach ($orders->take(20) as $o) {
            $ts = $this->extractOrderTimestamp($o);
            $status = $o->delivery_status ?: 'pending';
            $tone = match ($status) {
                'delivered' => 'emerald',
                'cancelled' => 'rose',
                'on_the_way', 'picked_up', 'confirmed' => 'sky',
                default => 'amber',
            };
            $events[] = [
                'id' => 'guest-order-' . $o->id,
                'type' => $status === 'cancelled' ? 'order_cancelled' : ($status === 'delivered' ? 'order_delivered' : 'order_placed'),
                'tone' => $tone,
                'title' => "Guest Order #{$o->code} — " . ucfirst(str_replace('_', ' ', $status)),
                'description' => single_price((float) $o->grand_total)
                    . ' · ' . ($o->payment_status === 'paid' ? 'Paid' : 'Unpaid')
                    . ' (' . strtoupper(str_replace('_', ' ', (string) ($o->payment_type ?: 'COD'))) . ')',
                'timestamp' => $ts,
                'date_formatted' => date('d M Y, h:i A', $ts),
                'order_encrypted_id' => encrypt((string) $o->id),
            ];
        }

        usort($events, fn ($a, $b) => $b['timestamp'] <=> $a['timestamp']);

        return [
            'stage' => $stage,
            'steps' => $steps,
            'metrics' => [
                'account_age_days' => $firstOrderTs ? max(0, (int) floor((time() - $firstOrderTs) / 86400)) : 0,
                'first_order_date' => $firstOrderTs ? date('d M Y', $firstOrderTs) : null,
                'last_order_date' => $lastOrderTs ? date('d M Y', $lastOrderTs) : null,
                'days_since_last_order' => $daysSinceLastOrder,
                'avg_order_value' => round($avgOrderValue, 2),
                'avg_order_value_formatted' => single_price($avgOrderValue),
                'delivered_orders_count' => $deliveredCount,
                'cancelled_orders_count' => $cancelledCount,
                'fulfillment_rate' => $ordersCount > 0 ? round(($deliveredCount / $ordersCount) * 100, 1) : 0.0,
                'cancellation_rate' => $ordersCount > 0 ? round(($cancelledCount / $ordersCount) * 100, 1) : 0.0,
                'refund_requests_count' => 0,
                'rfqs_count' => 0,
                'tickets_count' => 0,
                'wallet_tx_count' => 0,
                'reviews_count' => 0,
            ],
            'timeline' => $events,
        ];
    }

    private function evaluateRegisteredFraud(User $user, Collection $orders, ?Collection $refunds = null): array
    {
        $signals = [];
        $checkedRules = 10;

        // 1. Account currently banned/blocked
        if ($user->banned) {
            $signals[] = [
                'code' => 'account_banned',
                'severity' => 'high',
                'points' => 50,
                'title' => 'Account Previously Blocked / Suspended',
                'reason' => 'This customer account is currently flagged as blocked in the system.',
                'evidence' => 'users.banned = 1',
            ];
        }

        // 2. Duplicate phone number across multiple accounts
        $normalizedPhone = $this->normalizePhone($user->phone);
        if (strlen($normalizedPhone) >= 7) {
            $dupes = User::where('id', '!=', $user->id)
                ->whereNotNull('phone')
                ->where('phone', '!=', '')
                ->get(['id', 'name', 'email', 'phone', 'banned'])
                ->filter(fn ($other) => $this->normalizePhone($other->phone) === $normalizedPhone)
                ->values();

            if ($dupes->isNotEmpty()) {
                $hasBannedDupe = $dupes->contains(fn ($d) => (bool) $d->banned);
                $signals[] = [
                    'code' => 'duplicate_phone',
                    'severity' => 'high',
                    'points' => $hasBannedDupe ? 45 : 35,
                    'title' => $hasBannedDupe ? 'Phone Shared With Blocked Account' : 'Duplicate Phone Number Detected',
                    'reason' => 'The phone number on this account is also registered on ' . $dupes->count() . ' other account(s), which is a common multi-account fraud indicator.',
                    'evidence' => 'Matches: ' . $dupes->take(3)->map(fn ($d) => "{$d->email} (#{$d->id}" . ($d->banned ? ', BLOCKED' : '') . ')')->implode(', '),
                ];
            }
        }

        // 3. Duplicate CR or VAT number for B2B accounts
        if (!empty($user->commercial_registration_no) && Schema::hasColumn('users', 'commercial_registration_no')) {
            $crDupes = User::where('id', '!=', $user->id)
                ->where('commercial_registration_no', $user->commercial_registration_no)
                ->get(['id', 'email', 'company_name']);
            if ($crDupes->isNotEmpty()) {
                $signals[] = [
                    'code' => 'duplicate_cr',
                    'severity' => 'high',
                    'points' => 40,
                    'title' => 'Duplicate Commercial Registration (CR) Number',
                    'reason' => 'Another account is using the exact same CR number, indicating potential B2B identity impersonation or duplicate credit farming.',
                    'evidence' => "CR {$user->commercial_registration_no} also on: " . $crDupes->take(3)->map(fn ($d) => "{$d->email} (#{$d->id})")->implode(', '),
                ];
            }
        }

        // 4. Disposable / temporary email domain
        $emailDomain = strtolower((string) substr(strrchr((string) $user->email, '@') ?: '', 1));
        if ($emailDomain !== '' && in_array($emailDomain, self::DISPOSABLE_DOMAINS, true)) {
            $signals[] = [
                'code' => 'disposable_email',
                'severity' => 'medium',
                'points' => 25,
                'title' => 'Disposable / Temporary Email Domain',
                'reason' => "The email domain \"{$emailDomain}\" is a known throwaway email provider frequently used in fraudulent signups.",
                'evidence' => $user->email,
            ];
        }

        // 5. High order cancellation rate
        $ordersCount = $orders->count();
        $cancelledCount = $orders->where('delivery_status', 'cancelled')->count();
        if ($ordersCount >= 2) {
            $cancelRate = ($cancelledCount / $ordersCount) * 100;
            if ($cancelRate >= 50 || $cancelledCount >= 3) {
                $signals[] = [
                    'code' => 'high_cancellation_rate',
                    'severity' => $cancelRate >= 70 ? 'high' : 'medium',
                    'points' => $cancelRate >= 70 ? 35 : 25,
                    'title' => 'High Order Cancellation Rate',
                    'reason' => sprintf('%d of %d orders (%.0f%%) were cancelled, exceeding normal buyer thresholds.', $cancelledCount, $ordersCount, $cancelRate),
                    'evidence' => "{$cancelledCount} cancelled / {$ordersCount} total orders",
                ];
            }
        }

        // 6. Unpaid / COD abuse pattern
        $unpaidOrders = $orders->where('payment_status', '!=', 'paid')->where('delivery_status', '!=', 'cancelled');
        $paidOrdersCount = $orders->where('payment_status', 'paid')->count();
        $unpaidTotal = (float) $unpaidOrders->sum('grand_total');
        if ($unpaidOrders->count() >= 3 && $paidOrdersCount === 0) {
            $signals[] = [
                'code' => 'unpaid_order_accumulation',
                'severity' => 'medium',
                'points' => 25,
                'title' => 'Multiple Unpaid Orders With Zero Paid History',
                'reason' => 'Customer has accumulated multiple open unpaid orders without completing a single paid order.',
                'evidence' => $unpaidOrders->count() . ' unpaid orders totaling ' . single_price($unpaidTotal),
            ];
        } elseif ($unpaidOrders->count() >= 2 && $unpaidTotal >= 2000 && $paidOrdersCount === 0) {
            $signals[] = [
                'code' => 'high_value_unpaid_cod',
                'severity' => 'medium',
                'points' => 25,
                'title' => 'High-Value Unpaid Exposure',
                'reason' => 'High-value unpaid orders placed by an account with no prior paid order history.',
                'evidence' => $unpaidOrders->count() . ' unpaid orders totaling ' . single_price($unpaidTotal),
            ];
        }

        // 7. Refund / dispute abuse
        if ($refunds === null && Schema::hasTable('refund_requests')) {
            $refunds = DB::table('refund_requests')->where('user_id', $user->id)->get(['id', 'refund_amount']);
        }
        $refundCount = $refunds ? $refunds->count() : 0;
        if ($refundCount >= 2 || ($ordersCount > 0 && $refundCount >= 1 && ($refundCount / $ordersCount) >= 0.4)) {
            $signals[] = [
                'code' => 'high_refund_rate',
                'severity' => 'high',
                'points' => 35,
                'title' => 'Elevated Refund / Dispute Activity',
                'reason' => "Customer submitted {$refundCount} refund request(s) across {$ordersCount} order(s), indicating potential return/refund abuse.",
                'evidence' => "{$refundCount} refund requests",
            ];
        }

        // 8. Rapid order velocity burst (>= 3 orders within 1 hour)
        if ($ordersCount >= 3) {
            $timestamps = $orders->map(fn ($o) => $this->extractOrderTimestamp($o))->sort()->values()->all();
            $maxBurst = 1;
            for ($i = 0; $i < count($timestamps); $i++) {
                $burst = 1;
                for ($j = $i + 1; $j < count($timestamps); $j++) {
                    if (($timestamps[$j] - $timestamps[$i]) <= 3600) {
                        $burst++;
                    }
                }
                if ($burst > $maxBurst) {
                    $maxBurst = $burst;
                }
            }
            if ($maxBurst >= 3) {
                $signals[] = [
                    'code' => 'velocity_burst',
                    'severity' => 'high',
                    'points' => 30,
                    'title' => 'Abnormal Order Velocity Spike',
                    'reason' => "Placed {$maxBurst} orders within a single 60-minute window, which is characteristic of automated card testing or inventory locking.",
                    'evidence' => "{$maxBurst} orders within 1 hour",
                ];
            }
        }

        // 9. Unverified email placing high-value unpaid order
        if (empty($user->email_verified_at) && $unpaidTotal >= 1500) {
            $signals[] = [
                'code' => 'unverified_high_value',
                'severity' => 'medium',
                'points' => 20,
                'title' => 'Unverified Account With High-Value Unpaid Order',
                'reason' => 'Email address has not been verified, yet the account has high-value unpaid orders.',
                'evidence' => 'Unverified email · Unpaid total ' . single_price($unpaidTotal),
            ];
        }

        // 10. Multiple distinct shipping cities in last 30 days
        $recentCities = $orders
            ->filter(fn ($o) => (time() - $this->extractOrderTimestamp($o)) <= 30 * 86400)
            ->map(function ($o) {
                $addr = json_decode((string) $o->shipping_address, true) ?: [];
                return strtolower(trim((string) ($addr['city'] ?? '')));
            })
            ->filter(fn ($c) => $c !== '')
            ->unique()
            ->values();

        if ($recentCities->count() >= 3) {
            $signals[] = [
                'code' => 'multi_city_shipping',
                'severity' => 'medium',
                'points' => 20,
                'title' => 'Multiple Shipping Cities in 30 Days',
                'reason' => 'Orders were shipped to ' . $recentCities->count() . ' distinct cities within the past 30 days, which can indicate drop-shipping abuse or stolen payment methods.',
                'evidence' => 'Cities: ' . $recentCities->implode(', '),
            ];
        }

        return $this->finalizeFraudVerdict($signals, $checkedRules);
    }

    private function evaluateGuestFraud(array $guestMeta, Collection $orders): array
    {
        $signals = [];
        $checkedRules = 7;

        $email = strtolower(trim((string) ($guestMeta['email'] ?? '')));
        $phone = $this->normalizePhone($guestMeta['phone'] ?? null);

        // 1. Guest email or phone matches a BLOCKED registered account
        $blockedMatches = User::where('banned', 1)
            ->where(function ($q) use ($email, $phone) {
                if ($email && !str_ends_with($email, '@checkout.local')) {
                    $q->orWhereRaw('LOWER(email) = ?', [$email]);
                }
                if (strlen($phone) >= 7) {
                    $q->orWhere('phone', 'like', '%' . substr($phone, -8) . '%');
                }
            })
            ->get(['id', 'email', 'phone']);

        if ($blockedMatches->isNotEmpty()) {
            $signals[] = [
                'code' => 'guest_matches_blocked_user',
                'severity' => 'high',
                'points' => 50,
                'title' => 'Guest Identity Matches Blocked Account',
                'reason' => 'This guest buyer is using an email or phone number belonging to a previously banned registered account (ban evasion).',
                'evidence' => 'Blocked account(s): ' . $blockedMatches->take(3)->map(fn ($u) => "{$u->email} (#{$u->id})")->implode(', '),
            ];
        }

        // 2. Disposable email
        $emailDomain = strtolower((string) substr(strrchr($email, '@') ?: '', 1));
        if ($emailDomain !== '' && in_array($emailDomain, self::DISPOSABLE_DOMAINS, true)) {
            $signals[] = [
                'code' => 'disposable_email',
                'severity' => 'medium',
                'points' => 25,
                'title' => 'Disposable / Temporary Email Used at Checkout',
                'reason' => "Guest checked out with disposable email domain \"{$emailDomain}\".",
                'evidence' => $email,
            ];
        }

        // 3. High-value unpaid guest order
        $unpaidOrders = $orders->where('payment_status', '!=', 'paid')->where('delivery_status', '!=', 'cancelled');
        $unpaidTotal = (float) $unpaidOrders->sum('grand_total');
        if ($unpaidTotal >= 1500) {
            $signals[] = [
                'code' => 'guest_high_value_unpaid',
                'severity' => 'medium',
                'points' => 25,
                'title' => 'High-Value Unpaid Guest Checkout',
                'reason' => 'Unregistered guest placed high-value unpaid order(s) without an authenticated profile.',
                'evidence' => $unpaidOrders->count() . ' unpaid order(s) totaling ' . single_price($unpaidTotal),
            ];
        }

        // 4. High cancellation rate
        $ordersCount = $orders->count();
        $cancelledCount = $orders->where('delivery_status', 'cancelled')->count();
        if ($ordersCount >= 2 && ($cancelledCount / $ordersCount) >= 0.5) {
            $signals[] = [
                'code' => 'high_cancellation_rate',
                'severity' => 'medium',
                'points' => 25,
                'title' => 'High Guest Cancellation Rate',
                'reason' => "{$cancelledCount} of {$ordersCount} guest orders were cancelled.",
                'evidence' => "{$cancelledCount} cancelled / {$ordersCount} total",
            ];
        }

        // 5. Velocity burst
        if ($ordersCount >= 3) {
            $timestamps = $orders->map(fn ($o) => $this->extractOrderTimestamp($o))->sort()->values()->all();
            for ($i = 0; $i < count($timestamps) - 2; $i++) {
                if (($timestamps[$i + 2] - $timestamps[$i]) <= 3600) {
                    $signals[] = [
                        'code' => 'velocity_burst',
                        'severity' => 'high',
                        'points' => 30,
                        'title' => 'Rapid Guest Checkout Burst',
                        'reason' => '3 or more guest orders were placed within 60 minutes.',
                        'evidence' => "{$ordersCount} guest orders in short window",
                    ];
                    break;
                }
            }
        }

        return $this->finalizeFraudVerdict($signals, $checkedRules);
    }

    private function finalizeFraudVerdict(array $signals, int $checkedRules): array
    {
        usort($signals, fn ($a, $b) => $b['points'] <=> $a['points']);
        $score = min(100, array_sum(array_column($signals, 'points')));

        $riskLevel = $score >= 45 ? 'high' : ($score >= 20 ? 'medium' : 'low');
        $detected = $score >= 20;

        $summary = match ($riskLevel) {
            'high' => count($signals) . ' high-risk fraud signal(s) detected — manual review or account restriction recommended.',
            'medium' => count($signals) . ' moderate risk signal(s) detected — keep account on watchlist.',
            default => "No fraud signals detected across {$checkedRules} automated checks.",
        };

        return [
            'detected' => $detected,
            'score' => $score,
            'risk_level' => $riskLevel,
            'summary' => $summary,
            'checked_rules_count' => $checkedRules,
            'signals' => $signals,
        ];
    }

    private function extractOrderTimestamp($order): int
    {
        if (!empty($order->date) && is_numeric($order->date)) {
            return (int) $order->date;
        }
        if (!empty($order->created_at)) {
            return Carbon::parse($order->created_at)->timestamp;
        }
        return time();
    }

    private function normalizePhone(?string $phone): string
    {
        if (!$phone) {
            return '';
        }
        return preg_replace('/\D+/', '', $phone) ?: '';
    }
}
