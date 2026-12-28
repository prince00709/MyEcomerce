"use client";

import React from "react";
import { CustomerDashboardShell } from "@/components/customer/shell/CustomerDashboardShell";

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return <CustomerDashboardShell>{children}</CustomerDashboardShell>;
}
