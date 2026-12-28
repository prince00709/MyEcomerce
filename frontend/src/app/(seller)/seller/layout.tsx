"use client";

import React from "react";
import { SellerDashboardShell } from "@/components/seller/shell/SellerDashboardShell";

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  return <SellerDashboardShell>{children}</SellerDashboardShell>;
}
