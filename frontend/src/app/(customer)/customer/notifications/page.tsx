"use client";

import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { TableSkeleton } from "@/components/skeletons";
import { Button, EmptyState } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

export default function CustomerNotificationsPage() {
  const { isArabic } = useApp();
  const qc = useQueryClient();
  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ["customer-notifications"],
    queryFn: async () => {
      const r = await apiClient.get<
        ApiResponse<Array<{ id: string; type: string; data: Record<string, string>; read_at?: string; created_at: string }>>
      >("/customer/notifications");
      return r.data.data || [];
    },
  });

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-[var(--sg-black)]">
          {isArabic ? "الإشعارات" : "Notifications"}
        </h1>
        {notifications.length > 0 && (
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await apiClient.post("/customer/notifications/read-all");
              notify.success(isArabic ? "تم تحديد الكل كمقروء" : "All marked as read");
              qc.invalidateQueries({ queryKey: ["customer-notifications"] });
            }}
          >
            <CheckCheck className="h-4 w-4" />
            {isArabic ? "تحديد الكل كمقروء" : "Mark All Read"}
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState icon={<Bell className="h-10 w-10" />} title={isArabic ? "لا توجد إشعارات" : "No notifications"} />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <div key={n.id} className="rounded-2xl border border-[var(--sg-border)] bg-white p-4">
              <div className="text-sm font-bold text-[var(--sg-ink)]">
                {n.data?.order_code ? `Order #${n.data.order_code} (${n.data.status || "updated"})` : n.type}
              </div>
              <div className="mt-1 text-xs text-[var(--sg-muted)]">{n.created_at}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
