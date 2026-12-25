"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Shield } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { Button, Input, Select } from "@/components/ui/primitives";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";

interface StaffPayload {
  staff: Array<{ id: number; name: string; email: string; user_type: string; roles: string[] }>;
  roles: Array<{ id: number; name: string; permissions: string[] }>;
}

export default function AdminStaffPage() {
  const qc = useQueryClient();
  const [roleName, setRoleName] = useState("");
  const [staffForm, setStaffForm] = useState({ name: "", email: "", password: "", role_id: "" });

  const { data } = useQuery({
    queryKey: ["admin-staff"],
    queryFn: async () => (await apiClient.get<ApiResponse<StaffPayload>>("/admin/staff")).data.data,
  });

  const staff = data?.staff || [];
  const roles = data?.roles || [];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Staff & Roles / Permissions"
        subtitle="Create staff accounts and assign Spatie roles."
        badge={staff.length}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
          <h2 className="text-sm font-extrabold">Staff Members ({staff.length})</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.post("/admin/staff", { ...staffForm, role_id: Number(staffForm.role_id) });
                setStaffForm({ name: "", email: "", password: "", role_id: "" });
                notify.success("Staff member created.");
                qc.invalidateQueries({ queryKey: ["admin-staff"] });
              } catch (err) {
                notify.error(getApiErrorMessage(err));
              }
            }}
            className="grid gap-2 sm:grid-cols-2"
          >
            <Input required value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} placeholder="Full Name" />
            <Input required type="email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} placeholder="Email" />
            <Input required type="password" minLength={6} value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} placeholder="Password" />
            <div className="flex gap-2">
              <Select required value={staffForm.role_id} onChange={(e) => setStaffForm({ ...staffForm, role_id: e.target.value })}>
                <option value="">Role</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </Select>
              <Button type="submit" size="sm">Add</Button>
            </div>
          </form>

          {staff.map((s) => (
            <div key={s.id} className="flex justify-between border-b border-[var(--sg-border)] pb-2 text-xs">
              <div>
                <div className="font-bold">{s.name}</div>
                <div className="text-[var(--sg-muted)]">{s.email}</div>
              </div>
              <span className="rounded-full bg-[var(--sg-surface)] px-2.5 py-0.5 font-bold">
                {s.roles?.join(", ") || s.user_type}
              </span>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
          <h2 className="text-sm font-extrabold">Configured Roles ({roles.length})</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.post("/admin/roles", { name: roleName });
                setRoleName("");
                notify.success("Role created.");
                qc.invalidateQueries({ queryKey: ["admin-staff"] });
              } catch (err) {
                notify.error(getApiErrorMessage(err));
              }
            }}
            className="flex gap-2"
          >
            <Input required value={roleName} onChange={(e) => setRoleName(e.target.value)} placeholder="New Role Name (e.g. Warehouse Manager)" />
            <Button type="submit" size="sm">Add</Button>
          </form>
          {roles.map((r) => (
            <div key={r.id} className="rounded-xl border border-[var(--sg-border)] p-3">
              <div className="flex items-center gap-1.5 font-bold text-sm">
                <Shield className="h-4 w-4 text-[var(--sg-red)]" /> {r.name}
              </div>
              <div className="mt-1 text-xs text-[var(--sg-muted)]">
                {r.permissions?.length || 0} permissions assigned
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
