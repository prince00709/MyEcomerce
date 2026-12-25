<?php

namespace App\Services\AI\Reports;

class ReportRelationshipPathService
{
    /**
     * Approved foreign-key edges across ecomerceNext's reportable schema.
     * Each edge can be traversed in both directions during BFS shortest-path resolution.
     *
     * @var array<int, array{from: string, to: string, from_key: string, to_key: string, weight: int}>
     */
    private const EDGES = [
        // Sales & Order Details
        ['from' => 'orders', 'to' => 'users', 'from_key' => 'user_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'orders', 'to' => 'inventory_locations', 'from_key' => 'pos_location_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'order_details', 'to' => 'orders', 'from_key' => 'order_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'order_details', 'to' => 'products', 'from_key' => 'product_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'order_details', 'to' => 'seller_products', 'from_key' => 'seller_product_id', 'to_key' => 'id', 'weight' => 1],

        // Catalog
        ['from' => 'products', 'to' => 'categories', 'from_key' => 'category_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'products', 'to' => 'brands', 'from_key' => 'brand_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'products', 'to' => 'users', 'from_key' => 'user_id', 'to_key' => 'id', 'weight' => 2],

        // Sellers & Businesses
        ['from' => 'shops', 'to' => 'users', 'from_key' => 'user_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'businesses', 'to' => 'users', 'from_key' => 'owner_user_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'businesses', 'to' => 'shops', 'from_key' => 'shop_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'seller_products', 'to' => 'products', 'from_key' => 'product_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'seller_products', 'to' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'seller_products', 'to' => 'shops', 'from_key' => 'shop_id', 'to_key' => 'id', 'weight' => 1],

        // Inventory & POS
        ['from' => 'inventory_stocks', 'to' => 'products', 'from_key' => 'product_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'inventory_stocks', 'to' => 'inventory_locations', 'from_key' => 'location_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'inventory_stocks', 'to' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'inventory_locations', 'to' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'pos_invoices', 'to' => 'orders', 'from_key' => 'order_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'pos_invoices', 'to' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'pos_expenses', 'to' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'pos_expenses', 'to' => 'inventory_locations', 'from_key' => 'location_id', 'to_key' => 'id', 'weight' => 1],

        // B2B & RFQ
        ['from' => 'rfq_requests', 'to' => 'users', 'from_key' => 'user_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'rfq_quotes', 'to' => 'rfq_requests', 'from_key' => 'rfq_request_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'rfq_quotes', 'to' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id', 'weight' => 1],

        // Garages & Bookings
        ['from' => 'garages', 'to' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'service_bookings', 'to' => 'garages', 'from_key' => 'garage_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'service_bookings', 'to' => 'users', 'from_key' => 'customer_user_id', 'to_key' => 'id', 'weight' => 1],

        // Finance & Operations
        ['from' => 'payout_requests', 'to' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'payout_requests', 'to' => 'users', 'from_key' => 'seller_user_id', 'to_key' => 'id', 'weight' => 2],
        ['from' => 'disputes', 'to' => 'orders', 'from_key' => 'order_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'disputes', 'to' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'disputes', 'to' => 'users', 'from_key' => 'buyer_user_id', 'to_key' => 'id', 'weight' => 2],
        ['from' => 'refund_requests', 'to' => 'orders', 'from_key' => 'order_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'refund_requests', 'to' => 'users', 'from_key' => 'user_id', 'to_key' => 'id', 'weight' => 2],

        // AI Assistant Conversations & Safety
        ['from' => 'ai_conversations', 'to' => 'users', 'from_key' => 'user_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'ai_conversation_messages', 'to' => 'ai_conversations', 'from_key' => 'conversation_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'ai_safety_events', 'to' => 'ai_conversations', 'from_key' => 'conversation_id', 'to_key' => 'id', 'weight' => 1],
        ['from' => 'ai_safety_events', 'to' => 'users', 'from_key' => 'user_id', 'to_key' => 'id', 'weight' => 2],
    ];

    /**
     * Resolve an ordered, deduplicated list of LEFT JOIN specifications connecting
     * `$primaryEntity` to all `$targetEntities`.
     *
     * @param array<int, string> $targetEntities
     * @return array<int, array{from: string, to: string, from_key: string, to_key: string}>
     */
    public function resolveJoinChain(string $primaryEntity, array $targetEntities): array
    {
        $adjacency = $this->buildAdjacency();
        $joined = [$primaryEntity => true];
        $orderedJoins = [];

        foreach (array_values(array_unique($targetEntities)) as $target) {
            if ($target === '' || $target === $primaryEntity || isset($joined[$target])) {
                continue;
            }

            $path = $this->findShortestPath($primaryEntity, $target, $adjacency);
            if ($path === null) {
                continue;
            }

            foreach ($path as $edge) {
                if (!isset($joined[$edge['to']])) {
                    $orderedJoins[] = $edge;
                    $joined[$edge['to']] = true;
                }
            }
        }

        return $orderedJoins;
    }

    public function canJoin(string $primaryEntity, string $targetEntity): bool
    {
        if ($primaryEntity === $targetEntity) {
            return true;
        }
        return $this->findShortestPath($primaryEntity, $targetEntity, $this->buildAdjacency()) !== null;
    }

    /**
     * @return array<string, array<int, array{from: string, to: string, from_key: string, to_key: string, weight: int}>>
     */
    private function buildAdjacency(): array
    {
        $adj = [];
        foreach (self::EDGES as $e) {
            $adj[$e['from']][] = $e;
            $adj[$e['to']][] = [
                'from' => $e['to'],
                'to' => $e['from'],
                'from_key' => $e['to_key'],
                'to_key' => $e['from_key'],
                'weight' => $e['weight'] + 1,
            ];
        }
        return $adj;
    }

    /**
     * Dijkstra shortest path capped at 3 hops to prevent cartesian explosion.
     *
     * @param array<string, array<int, array{from: string, to: string, from_key: string, to_key: string, weight: int}>> $adj
     * @return array<int, array{from: string, to: string, from_key: string, to_key: string}>|null
     */
    private function findShortestPath(string $start, string $goal, array $adj): ?array
    {
        if ($start === $goal) {
            return [];
        }

        $dist = [$start => 0];
        $hops = [$start => 0];
        $prev = [];
        $queue = [$start => 0];

        while (!empty($queue)) {
            asort($queue);
            $current = array_key_first($queue);
            unset($queue[$current]);

            if ($current === $goal) {
                $path = [];
                $node = $goal;
                while (isset($prev[$node])) {
                    $path[] = $prev[$node];
                    $node = $prev[$node]['from'];
                }
                return array_reverse($path);
            }

            if (($hops[$current] ?? 0) >= 3) {
                continue;
            }

            foreach ($adj[$current] ?? [] as $edge) {
                $next = $edge['to'];
                $newDist = ($dist[$current] ?? 0) + $edge['weight'];
                if (!isset($dist[$next]) || $newDist < $dist[$next]) {
                    $dist[$next] = $newDist;
                    $hops[$next] = ($hops[$current] ?? 0) + 1;
                    $prev[$next] = [
                        'from' => $edge['from'],
                        'to' => $edge['to'],
                        'from_key' => $edge['from_key'],
                        'to_key' => $edge['to_key'],
                    ];
                    $queue[$next] = $newDist;
                }
            }
        }

        return null;
    }
}
