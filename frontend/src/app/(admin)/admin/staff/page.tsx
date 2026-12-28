"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckSquare,
  Info,
  Pencil,
  Plus,
  Save,
  Search,
  Shield,
  ShieldCheck,
  Square,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { Input } from "@/components/ui/primitives";
import { AdminPageHeader, AdminQueryError } from "@/components/admin/AdminViewPrimitives";
import { AdminTabPanel } from "@/components/admin/ui/AdminTabPanel";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface StaffRow {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  user_type: string;
  roles: string[];
}

interface RoleRow {
  id: number;
  name: string;
  permissions: string[];
  is_super_admin?: boolean;
}

interface StaffPayload {
  staff: StaffRow[];
  roles: RoleRow[];
  permissions?: string[];
}

const DEFAULT_PERMISSIONS = [
  "view_dashboard",
  "view_all_orders",
  "manage_orders",
  "delete_orders",
  "view_products",
  "add_new_product",
  "edit_products",
  "delete_products",
  "manage_categories",
  "manage_brands",
  "view_customers",
  "manage_customers",
  "view_sellers",
  "manage_sellers",
  "manage_marketing",
  "manage_coupons",
  "view_reports",
  "manage_settings",
  "manage_languages",
  "manage_currencies",
  "manage_media",
  "manage_staff",
  "manage_roles",
];

const AVATAR_TONES = ["#2d2c6b", "#b45309", "#15803d", "#6d28d9", "#be123c", "#0f766e"];
const EMPTY_STAFF: StaffRow[] = [];
const EMPTY_ROLES: RoleRow[] = [];

function toneFor(name: string) {
  const sum = Array.from(name).reduce((n, ch) => n + ch.charCodeAt(0), 0);
  return AVATAR_TONES[sum % AVATAR_TONES.length];
}

function humanizePermission(raw: string) {
  return raw
    .replace(/[_.-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function groupForPermission(raw: string): string {
  const lower = raw.toLowerCase();
  if (/dashboard/.test(lower)) return "Dashboard";
  if (/order_configuration|setting|language|currenc|tax|vat|smtp|payment|shipping|media|upload|website|filesystem|cache|social|facebook|google|addon|ai_/.test(lower)) {
    return "Setup & Configurations";
  }
  if (/order|invoice|refund|pickup|delivery/.test(lower)) return "Orders & Fulfillment";
  if (/product|categor|brand|attribute|review|wholesale|meta_catalog/.test(lower)) return "Catalog & Products";
  if (/customer|b2b|rfq|support|ticket|conversation|quer/.test(lower)) return "Customers, B2B & Support";
  if (/seller|vendor|payout|commission|verification/.test(lower)) return "Sellers & Vendors";
  if (/market|coupon|flash|newsletter|blog|banner|subscriber|affiliate|club_point/.test(lower)) return "Marketing & Content";
  if (/report|analytic|earning|sale|stock/.test(lower)) return "Reports & Analytics";
  if (/staff|role|permission/.test(lower)) return "Staff & Access Control";
  return "General";
}

function isSuperAdminRole(role?: { name?: string | null; is_super_admin?: boolean } | null) {
  if (!role) return false;
  if (role.is_super_admin) return true;
  return (role.name || "").trim().toLowerCase() === "super admin";
}

function AdminStaffInner() {
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const activeTab = searchParams.get("tab") === "roles" ? "roles" : "staff";

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-staff"],
    queryFn: async () => (await apiClient.get<ApiResponse<StaffPayload>>("/admin/staff")).data.data,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  const staff = data?.staff || EMPTY_STAFF;
  const roles = data?.roles || EMPTY_ROLES;
  const assignableRoles = useMemo(() => roles.filter((r) => !isSuperAdminRole(r)), [roles]);

  const allPermissions = useMemo(() => {
    const set = new Set<string>();
    (data?.permissions || []).forEach((p) => set.add(p));
    roles.forEach((r) => (r.permissions || []).forEach((p) => set.add(p)));
    if (set.size === 0) {
      DEFAULT_PERMISSIONS.forEach((p) => set.add(p));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data?.permissions, roles]);

  // --- Staff tab state ---
  const [staffSearch, setStaffSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [savingStaff, setSavingStaff] = useState(false);
  const [staffForm, setStaffForm] = useState<{
    id: number | null;
    name: string;
    email: string;
    phone: string;
    password: string;
    role_id: string;
  }>({ id: null, name: "", email: "", phone: "", password: "", role_id: "" });

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staff.filter((s) => {
      if (roleFilter !== "all" && !(s.roles || []).includes(roleFilter)) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.phone || "").toLowerCase().includes(q) ||
        (s.roles || []).some((r) => r.toLowerCase().includes(q))
      );
    });
  }, [staff, staffSearch, roleFilter]);

  // --- Roles & Permissions tab state ---
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [permSearch, setPermSearch] = useState("");
  const [draftPerms, setDraftPerms] = useState<string[]>([]);
  const [savingPerms, setSavingPerms] = useState(false);

  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [savingRole, setSavingRole] = useState(false);
  const [roleForm, setRoleForm] = useState<{ id: number | null; name: string }>({ id: null, name: "" });

  useEffect(() => {
    if (roles.length === 0) {
      if (selectedRoleId !== null) setSelectedRoleId(null);
      return;
    }
    if (!selectedRoleId || !roles.some((r) => r.id === selectedRoleId)) {
      const superAdmin = roles.find((r) => isSuperAdminRole(r));
      setSelectedRoleId((superAdmin || roles[0]).id);
    }
  }, [roles, selectedRoleId]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) || null,
    [roles, selectedRoleId]
  );

  const selectedIsSuperAdmin = isSuperAdminRole(selectedRole);

  useEffect(() => {
    if (selectedIsSuperAdmin) {
      setDraftPerms([...allPermissions]);
      return;
    }
    setDraftPerms(selectedRole?.permissions ? [...selectedRole.permissions] : []);
  }, [selectedRole, selectedIsSuperAdmin, allPermissions]);

  const groupedPermissions = useMemo(() => {
    const q = permSearch.trim().toLowerCase();
    const groups = new Map<string, string[]>();
    allPermissions.forEach((perm) => {
      const label = humanizePermission(perm);
      if (q && !perm.toLowerCase().includes(q) && !label.toLowerCase().includes(q)) return;
      const group = groupForPermission(perm);
      const list = groups.get(group) || [];
      list.push(perm);
      groups.set(group, list);
    });
    return Array.from(groups.entries());
  }, [allPermissions, permSearch]);

  const hasUnsavedPerms = useMemo(() => {
    if (!selectedRole || selectedIsSuperAdmin) return false;
    const orig = new Set(selectedRole.permissions || []);
    if (orig.size !== draftPerms.length) return true;
    return draftPerms.some((p) => !orig.has(p));
  }, [selectedRole, selectedIsSuperAdmin, draftPerms]);

  const editingPrimaryAdmin = useMemo(() => {
    if (staffForm.id === null) return false;
    return staff.find((s) => s.id === staffForm.id)?.user_type === "admin";
  }, [staffForm.id, staff]);

  // --- Staff handlers ---
  const openCreateStaff = () => {
    setStaffForm({
      id: null,
      name: "",
      email: "",
      phone: "",
      password: "",
      role_id: assignableRoles[0] ? String(assignableRoles[0].id) : "",
    });
    setStaffModalOpen(true);
  };

  const openEditStaff = (s: StaffRow) => {
    const isPrimaryAdmin = s.user_type === "admin";
    const superAdminRole = roles.find((r) => isSuperAdminRole(r));
    const matchedRole = roles.find((r) => !isSuperAdminRole(r) && (s.roles || []).includes(r.name));
    setStaffForm({
      id: s.id,
      name: s.name,
      email: s.email,
      phone: s.phone || "",
      password: "",
      role_id: isPrimaryAdmin
        ? superAdminRole
          ? String(superAdminRole.id)
          : ""
        : matchedRole
          ? String(matchedRole.id)
          : assignableRoles[0]
            ? String(assignableRoles[0].id)
            : "",
    });
    setStaffModalOpen(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffForm.role_id) {
      await notifyError(tr("Please select a role first (create one in Staff Permissions if none exist)."));
      return;
    }
    const chosenRole = roles.find((r) => String(r.id) === staffForm.role_id);
    if (!chosenRole) {
      await notifyError(tr("Please select a valid role."));
      return;
    }
    if (!editingPrimaryAdmin && isSuperAdminRole(chosenRole)) {
      await notifyError(tr("Super Admin role cannot be assigned to staff."));
      return;
    }
    const selectedRoleName = chosenRole.name;
    const ok = await confirmAction({
      title:
        staffForm.id === null
          ? tr("Add \"{member}\"?", { member: staffForm.name.trim() || "staff member" })
          : tr("Update \"{member}\"?", { member: staffForm.name.trim() || "staff member" }),
      text:
        staffForm.id === null
          ? tr("{email} will get admin panel access as {selectedRoleName}.", { email: staffForm.email.trim(), selectedRoleName: selectedRoleName })
          : tr("{email} details and role ({selectedRoleName}) will be updated.", { email: staffForm.email.trim(), selectedRoleName: selectedRoleName }),
      confirmButtonText: staffForm.id === null ? tr("Add staff") : tr("Save changes"),
      icon: "question",
    });
    if (!ok) return;
    setSavingStaff(true);
    try {
      const payload: Record<string, unknown> = {
        name: staffForm.name.trim(),
        email: staffForm.email.trim(),
        phone: staffForm.phone.trim() || null,
        role_id: Number(staffForm.role_id),
      };
      if (staffForm.password.trim()) {
        payload.password = staffForm.password.trim();
      }
      if (staffForm.id === null) {
        await apiClient.post("/admin/staff", payload);
        await notifySuccess(tr("Staff member created."));
      } else {
        await apiClient.put(`/admin/staff/${staffForm.id}`, payload);
        await notifySuccess(tr("Staff member updated."));
      }
      setStaffModalOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-staff"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingStaff(false);
    }
  };

  const handleDeleteStaff = async (s: StaffRow) => {
    if (s.user_type === "admin") {
      await notifyError(tr("Primary admin accounts cannot be deleted."));
      return;
    }
    const ok = await confirmAction({
      title: tr("Delete \"{name}\"?", { name: s.name }),
      text: tr("This staff account will lose access to the admin panel immediately."),
      confirmButtonText: tr("Delete"),
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/staff/${s.id}`);
      await notifySuccess(tr("Staff member deleted."));
      qc.invalidateQueries({ queryKey: ["admin-staff"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  // --- Role & Permission handlers ---
  const openCreateRole = () => {
    setRoleForm({ id: null, name: "" });
    setRoleModalOpen(true);
  };

  const openEditRole = (r: RoleRow) => {
    if (isSuperAdminRole(r)) {
      void notifyError(tr("Super Admin role is locked and cannot be renamed."));
      return;
    }
    setRoleForm({ id: r.id, name: r.name });
    setRoleModalOpen(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleForm.name.trim()) return;
    if (roleForm.name.trim().toLowerCase() === "super admin") {
      await notifyError(tr("Super Admin role is reserved and cannot be created again."));
      return;
    }
    const ok = await confirmAction({
      title:
        roleForm.id === null
          ? tr("Create role \"{name}\"?", { name: roleForm.name.trim() })
          : tr("Rename role to \"{name}\"?", { name: roleForm.name.trim() }),
      text:
        roleForm.id === null
          ? tr("You can configure its permissions after the role is created.")
          : tr("Staff assigned to this role will see the new name immediately."),
      confirmButtonText: roleForm.id === null ? tr("Create role") : tr("Save name"),
      icon: "question",
    });
    if (!ok) return;
    setSavingRole(true);
    try {
      if (roleForm.id === null) {
        const res = await apiClient.post("/admin/roles", {
          name: roleForm.name.trim(),
          permissions: [],
        });
        const newId = res.data?.data?.id;
        await notifySuccess(tr("Role created."));
        await qc.invalidateQueries({ queryKey: ["admin-staff"] });
        if (newId) setSelectedRoleId(Number(newId));
      } else {
        const existing = roles.find((r) => r.id === roleForm.id);
        await apiClient.put(`/admin/roles/${roleForm.id}`, {
          name: roleForm.name.trim(),
          permissions: existing?.permissions || [],
        });
        await notifySuccess(tr("Role renamed."));
        qc.invalidateQueries({ queryKey: ["admin-staff"] });
      }
      setRoleModalOpen(false);
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingRole(false);
    }
  };

  const handleDeleteRole = async (r: RoleRow) => {
    if (isSuperAdminRole(r)) {
      await notifyError(tr("Super Admin role is protected and cannot be deleted."));
      return;
    }
    const ok = await confirmAction({
      title: tr("Delete role \"{name}\"?", { name: r.name }),
      text: tr("Staff assigned only to this role will need another role assigned."),
      confirmButtonText: tr("Delete"),
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/roles/${r.id}`);
      await notifySuccess(tr("Role deleted."));
      qc.invalidateQueries({ queryKey: ["admin-staff"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const togglePerm = (perm: string) => {
    if (selectedIsSuperAdmin) return;
    setDraftPerms((prev) => (prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]));
  };

  const toggleGroup = (perms: string[]) => {
    if (selectedIsSuperAdmin) return;
    const allChecked = perms.every((p) => draftPerms.includes(p));
    setDraftPerms((prev) => {
      if (allChecked) return prev.filter((p) => !perms.includes(p));
      const set = new Set(prev);
      perms.forEach((p) => set.add(p));
      return Array.from(set);
    });
  };

  const handleSavePermissions = async () => {
    if (!selectedRole) return;
    if (selectedIsSuperAdmin) {
      await notifyError(tr("Super Admin always has all permissions. Nothing to save."));
      return;
    }
    const ok = await confirmAction({
      title: tr("Save permissions for \"{name}\"?", { name: selectedRole.name }),
      text: tr("{draftPerms} permission{s} will be enabled for every staff member with this role.", { draftPerms: draftPerms.length, s: draftPerms.length === 1 ? "" : "s" }),
      confirmButtonText: tr("Save permissions"),
      icon: "question",
    });
    if (!ok) return;
    setSavingPerms(true);
    try {
      await apiClient.put(`/admin/roles/${selectedRole.id}`, {
        name: selectedRole.name,
        permissions: draftPerms,
      });
      await notifySuccess(tr("Permissions saved for \"{name}\".", { name: selectedRole.name }));
      qc.invalidateQueries({ queryKey: ["admin-staff"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingPerms(false);
    }
  };

  if (isError) {
    return (
      <AdminQueryError
        title={tr("Could not load staff & permissions")}
        message={getApiErrorMessage(error, tr("Please retry to load staff accounts and roles."))}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <AdminTabPanel tabKey={activeTab} className="space-y-5">
      {activeTab === "staff" ? (
        <>
          <AdminPageHeader
            title={tr("All Staff Members")}
            subtitle={tr("Create staff accounts, assign roles, and manage admin team access.")}
            badge={staff.length}
            actions={
              <button
                type="button"
                onClick={openCreateStaff}
                className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {tr("Add Staff")}</button>
            }
          />

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: tr("Total Team"), value: String(staff.length), hint: tr("Admin & staff accounts"), tone: "var(--admin-dark)" },
              {
                label: tr("Staff Accounts"),
                value: String(staff.filter((s) => s.user_type === "staff").length),
                hint: tr("Role-scoped members"),
                tone: "var(--admin-success)",
              },
              {
                label: tr("Primary Admins"),
                value: String(staff.filter((s) => s.user_type === "admin").length),
                hint: tr("Full access owners"),
                tone: "var(--admin-warning)",
              },
              { label: tr("Active Roles"), value: String(roles.length), hint: tr("Permission profiles"), tone: "var(--admin-accent-strong)" },
            ].map((card) => (
              <div
                key={card.label}
                className="admin-card admin-follow rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-3 shadow-[var(--admin-shadow)]"
              >
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--admin-muted)]">
                  <span className="h-2 w-2 rounded-full" style={{ background: card.tone }} />
                  {card.label}
                </div>
                <div className="mt-2 truncate text-2xl font-bold text-[var(--admin-ink)]">{card.value}</div>
                <div className="mt-0.5 text-xs text-[var(--admin-muted)]">{card.hint}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="relative block w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
              <input
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                placeholder={tr("Search by name, email, or role")}
                aria-label={tr("Search staff")}
                className="h-11 w-full rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] ps-9 pe-4 text-sm text-[var(--admin-ink)] outline-none"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setRoleFilter("all")}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  roleFilter === "all"
                    ? "border-transparent bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                    : "border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)]"
                }`}
              >
                {tr("All")}</button>
              {roles.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRoleFilter(r.name)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    roleFilter === r.name
                      ? "border-transparent bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                      : "border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-ink)]"
                  }`}
                >
                  {r.name}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="admin-card h-56 animate-pulse rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]" />
          ) : filteredStaff.length === 0 ? (
            <div className="admin-card admin-follow rounded-2xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-card)] px-6 py-14 text-center">
              <Users className="mx-auto h-7 w-7 text-[var(--admin-muted)]" />
              <h3 className="mt-3 text-base font-bold text-[var(--admin-ink)]">{tr("No staff members found")}</h3>
              <p className="mt-1 text-xs text-[var(--admin-muted)]">{tr("Add your first staff member or adjust your search filter.")}</p>
            </div>
          ) : (
            <section className="admin-card admin-table-card admin-follow overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-start text-sm">
                  <thead>
                    <tr className="border-b border-[var(--admin-line)] text-[11px] font-bold uppercase tracking-wide text-[var(--admin-muted)]">
                      <th className="px-5 py-3.5 text-start">{tr("Member")}</th>
                      <th className="px-5 py-3.5 text-start">{tr("Email")}</th>
                      <th className="px-5 py-3.5 text-start">{tr("Role")}</th>
                      <th className="px-5 py-3.5 text-start">{tr("Account Type")}</th>
                      <th className="px-5 py-3.5 text-end">{tr("Actions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStaff.map((s) => (
                      <tr key={s.id} className="border-b border-[var(--admin-line)] last:border-b-0">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                              style={{ background: toneFor(s.name) }}
                            >
                              {s.name.slice(0, 1).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-bold text-[var(--admin-ink)]">{s.name}</div>
                              <div className="text-xs text-[var(--admin-muted)]">{s.phone || tr("No phone")}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-xs font-medium text-[var(--admin-ink)]">{s.email}</td>
                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap gap-1.5">
                            {(s.roles && s.roles.length > 0 ? s.roles : [s.user_type === "admin" ? "Super Admin" : "Unassigned"]).map(
                              (roleName) => (
                                <span
                                  key={roleName}
                                  className="inline-flex items-center gap-1 rounded-full bg-[var(--admin-accent-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--admin-accent-strong)]"
                                >
                                  <ShieldCheck className="h-3 w-3" />
                                  {roleName}
                                </span>
                              )
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                              s.user_type === "admin"
                                ? "bg-amber-50 text-amber-700 border border-amber-200"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {s.user_type}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              title={tr("Edit staff")}
                              aria-label={tr("Edit {name}", { name: s.name })}
                              onClick={() => openEditStaff(s)}
                              className="admin-action admin-action-edit"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title={s.user_type === "admin" ? tr("Protected admin account") : tr("Delete staff")}
                              aria-label={tr("Delete {name}", { name: s.name })}
                              disabled={s.user_type === "admin"}
                              onClick={() => void handleDeleteStaff(s)}
                              className="admin-action admin-action-delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          <AdminPageHeader
            title={tr("Staff Roles & Permissions")}
            subtitle={tr("Create custom roles and toggle module-level permissions with one click.")}
            badge={roles.length}
            actions={
              <button
                type="button"
                onClick={openCreateRole}
                className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr("Add Role")}</button>
            }
          />

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: tr("Configured Roles"), value: String(roles.length), hint: tr("Reusable access templates"), tone: "var(--admin-dark)" },
              { label: tr("Total Permissions"), value: String(allPermissions.length), hint: tr("Available capabilities"), tone: "var(--admin-accent-strong)" },
              { label: tr("Selected Role"), value: selectedRole?.name || "—", hint: tr("Currently editing"), tone: "var(--admin-warning)" },
              {
                label: tr("Enabled Rules"),
                value: `${draftPerms.length} / ${allPermissions.length}`,
                hint: selectedIsSuperAdmin
                  ? tr("Super Admin · locked")
                  : hasUnsavedPerms
                    ? tr("Unsaved changes")
                    : tr("Synced with server"),
                tone: "var(--admin-success)",
              },
            ].map((card) => (
              <div
                key={card.label}
                className="admin-card admin-follow rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-3 shadow-[var(--admin-shadow)]"
              >
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--admin-muted)]">
                  <span className="h-2 w-2 rounded-full" style={{ background: card.tone }} />
                  {card.label}
                </div>
                <div className="mt-2 truncate text-2xl font-bold text-[var(--admin-ink)]">{card.value}</div>
                <div className="mt-0.5 text-xs text-[var(--admin-muted)]">{card.hint}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Roles sidebar */}
            <section className="admin-card admin-follow space-y-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 shadow-[var(--admin-shadow)] lg:col-span-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Roles (")}{roles.length})</h2>
                <button
                  type="button"
                  onClick={openCreateRole}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--admin-accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-accent-strong)] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  {tr("New")}</button>
              </div>

              {roles.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--admin-line)] p-6 text-center text-xs text-[var(--admin-muted)]">
                  No roles yet. Click &ldquo;Add Role&rdquo; to create your first permission profile.
                </div>
              ) : (
                <div className="space-y-2">
                  {roles.map((r) => {
                    const selected = r.id === selectedRoleId;
                    const memberCount = staff.filter((s) => (s.roles || []).includes(r.name)).length;
                    return (
                      <div
                        key={r.id}
                        onClick={() => setSelectedRoleId(r.id)}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 transition ${
                          selected
                            ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent-soft)]"
                            : "border-[var(--admin-line)] bg-[var(--admin-bg)]/50 hover:border-[var(--admin-accent-strong)]/50"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--admin-ink)]">
                            <Shield className="h-3.5 w-3.5 shrink-0 text-[var(--admin-accent-strong)]" />
                            <span className="truncate">{r.name}</span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--admin-muted)]">
                            {(r.permissions || []).length} {tr("permissions •")}{" "}{memberCount} staff
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            title={isSuperAdminRole(r) ? tr("Super Admin role is locked") : tr("Rename role")}
                            aria-label={tr("Rename {name}", { name: r.name })}
                            disabled={isSuperAdminRole(r)}
                            onClick={() => openEditRole(r)}
                            className="admin-action admin-action-edit"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title={tr("Delete role")}
                            aria-label={tr("Delete {name}", { name: r.name })}
                            disabled={isSuperAdminRole(r)}
                            onClick={() => void handleDeleteRole(r)}
                            className="admin-action admin-action-delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Permission matrix */}
            <section className="admin-card admin-follow space-y-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 shadow-[var(--admin-shadow)] lg:col-span-8">
              {!selectedRole ? (
                <div className="py-16 text-center text-xs text-[var(--admin-muted)]">
                  {tr("Select or create a role on the left to configure its permissions.")}</div>
              ) : (
                <>
                  <div className="flex flex-col gap-3 border-b border-[var(--admin-line)] pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="text-base font-bold text-[var(--admin-ink)]">{selectedRole.name} {tr("Permissions")}</h2>
                      <p className="text-xs text-[var(--admin-muted)]">
                        {tr("Toggle individual permissions or entire module groups, then save.")}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={selectedIsSuperAdmin}
                        onClick={() => setDraftPerms([...allPermissions])}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[11px] font-bold text-[var(--admin-ink)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckSquare className="h-3.5 w-3.5" />
                        {tr("Select All")}</button>
                      <button
                        type="button"
                        disabled={selectedIsSuperAdmin}
                        onClick={() => setDraftPerms([])}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)] px-3 text-[11px] font-bold text-[var(--admin-ink)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Square className="h-3.5 w-3.5" />
                        {tr("Clear All")}</button>
                      <button
                        type="button"
                        disabled={savingPerms || selectedIsSuperAdmin}
                        onClick={() => void handleSavePermissions()}
                        className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {savingPerms ? tr("Saving...") : tr("Save Permissions")}
                      </button>
                    </div>
                  </div>

                  {selectedIsSuperAdmin && (
                    <div className="flex items-start gap-2 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-accent-soft)] px-3.5 py-2.5 text-[11px] font-semibold text-[var(--admin-accent-strong)]">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        {tr("Super Admin always gets all permissions. Every option below stays selected and locked for this role.")}</span>
                    </div>
                  )}

                  <label className="relative block max-w-sm">
                    <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
                    <input
                      value={permSearch}
                      onChange={(e) => setPermSearch(e.target.value)}
                      placeholder={tr("Filter permissions...")}
                      aria-label={tr("Filter permissions")}
                      className="h-10 w-full rounded-full border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 ps-9 pe-4 text-xs text-[var(--admin-ink)] outline-none"
                    />
                  </label>

                  <div className="space-y-4">
                    {groupedPermissions.map(([group, perms]) => {
                      const checkedCount = perms.filter((p) => draftPerms.includes(p)).length;
                      const allInGroup = checkedCount === perms.length;
                      return (
                        <div key={group} className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/45 p-4">
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-[var(--admin-ink)]">{group}</span>
                              <span className="rounded-full bg-[var(--admin-card)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-muted)]">
                                {checkedCount}/{perms.length}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={selectedIsSuperAdmin}
                              onClick={() => toggleGroup(perms)}
                              className="text-[11px] font-bold text-[var(--admin-accent-strong)] hover:underline cursor-pointer disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
                            >
                              {selectedIsSuperAdmin ? tr("All selected") : allInGroup ? tr("Unselect group") : tr("Select group")}
                            </button>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                            {perms.map((perm) => {
                              const checked = draftPerms.includes(perm);
                              return (
                                <label
                                  key={perm}
                                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                                    selectedIsSuperAdmin ? "cursor-not-allowed" : "cursor-pointer"
                                  } ${
                                    checked
                                      ? "border-[var(--admin-accent-strong)] bg-[var(--admin-accent-soft)] text-[var(--admin-ink)]"
                                      : "border-[var(--admin-line)] bg-[var(--admin-card)] text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={selectedIsSuperAdmin}
                                    onChange={() => togglePerm(perm)}
                                    className="h-3.5 w-3.5 accent-[var(--admin-accent-strong)] disabled:cursor-not-allowed"
                                  />
                                  <span className="truncate" title={perm}>
                                    {humanizePermission(perm)}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          </div>
        </>
      )}

      {/* Configuration Guidelines */}
      <section className="admin-card admin-follow rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 shadow-[var(--admin-shadow)]">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
            <Info className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-[var(--admin-ink)]">{tr("Configuration Guidelines")}</h2>
            <p className="text-xs text-[var(--admin-muted)]">
              {tr("Follow least-privilege access control when managing staff accounts and role permissions.")}</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5">
            <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("Least Privilege")}</div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {tr("Grant staff only the module permissions they need (e.g. Orders or Catalog) instead of full admin access.")}</p>
          </div>
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5">
            <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("Role-Based Templates")}</div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {tr("Updating a role's permissions automatically applies to every staff member assigned to that role.")}</p>
          </div>
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5">
            <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("Protected Owners")}</div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {tr("Primary admin accounts and the Super Admin role are protected against accidental deletion.")}</p>
          </div>
          <div className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 p-3.5">
            <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("Password Rotation")}</div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--admin-muted)]">
              {tr("When editing a staff member, leave Password blank to keep their current password unchanged.")}</p>
          </div>
        </div>
      </section>
      </AdminTabPanel>

      {/* Add / Edit Staff Modal */}
      {staffModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingStaff) setStaffModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-modal-title"
            className="admin-card admin-follow w-full max-w-md rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--admin-line)] px-5 py-4">
              <div>
                <h2 id="staff-modal-title" className="text-base font-bold text-[var(--admin-ink)]">
                  {staffForm.id === null ? tr("Add Staff Member") : tr("Edit Staff Member")}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--admin-muted)]">
                  {staffForm.id === null
                    ? tr("Create a new staff login and assign a permission role.")
                    : tr("Update staff details, assigned role, or reset password.")}
                </p>
              </div>
              <button
                type="button"
                aria-label={tr("Close dialog")}
                onClick={() => !savingStaff && setStaffModalOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--admin-muted)] hover:bg-[var(--admin-line)]/60 hover:text-[var(--admin-ink)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="space-y-4 px-5 py-5">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--admin-ink)]">{tr("Full Name")}</span>
                <Input
                  required
                  value={staffForm.name}
                  onChange={(e) => setStaffForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder={tr("e.g. Sarah Ahmed")}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--admin-ink)]">{tr("Email Address")}</span>
                <Input
                  required
                  type="email"
                  value={staffForm.email}
                  onChange={(e) => setStaffForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="staff@markethub.com"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--admin-ink)]">{tr("Phone (Optional)")}</span>
                <Input
                  value={staffForm.phone}
                  onChange={(e) => setStaffForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder={tr("+966 5X XXX XXXX")}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--admin-ink)]">
                  {tr("Password")}{" "}{staffForm.id !== null ? tr("(leave blank to keep current)") : ""}
                </span>
                <Input
                  type="password"
                  required={staffForm.id === null}
                  minLength={6}
                  value={staffForm.password}
                  onChange={(e) => setStaffForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder={tr("Minimum 6 characters")}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--admin-ink)]">{tr("Assigned Role")}</span>
                <select
                  required
                  value={staffForm.role_id}
                  disabled={editingPrimaryAdmin}
                  onChange={(e) => setStaffForm((f) => ({ ...f, role_id: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <option value="">{tr("Select role...")}</option>
                  {(editingPrimaryAdmin ? roles.filter((r) => isSuperAdminRole(r)) : assignableRoles).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                {editingPrimaryAdmin ? (
                  <span className="block text-[11px] text-[var(--admin-muted)]">
                    {tr("Super Admin role is locked for the primary admin account.")}</span>
                ) : (
                  <span className="block text-[11px] text-[var(--admin-muted)]">
                    {tr("The Super Admin role cannot be assigned to staff accounts.")}</span>
                )}
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--admin-line)] pt-4">
                <button
                  type="button"
                  disabled={savingStaff}
                  onClick={() => setStaffModalOpen(false)}
                  className="admin-cancel-btn inline-flex h-9 items-center rounded-lg px-4 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {tr("Cancel")}</button>
                <button
                  type="submit"
                  disabled={savingStaff}
                  className="admin-accent-btn inline-flex h-9 items-center rounded-lg px-4 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingStaff ? tr("Saving...") : staffForm.id === null ? tr("Add Staff") : tr("Save Changes")}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.querySelector(".admin-portal") || document.body
      )}

      {/* Add / Rename Role Modal */}
      {roleModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingRole) setRoleModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="role-modal-title"
            className="admin-card admin-follow w-full max-w-md rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--admin-line)] px-5 py-4">
              <div>
                <h2 id="role-modal-title" className="text-base font-bold text-[var(--admin-ink)]">
                  {roleForm.id === null ? tr("Add New Role") : tr("Rename Role")}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--admin-muted)]">
                  {tr("Give this role a clear operational name, then configure its permissions.")}</p>
              </div>
              <button
                type="button"
                aria-label={tr("Close dialog")}
                onClick={() => !savingRole && setRoleModalOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--admin-muted)] hover:bg-[var(--admin-line)]/60 hover:text-[var(--admin-ink)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRole} className="space-y-4 px-5 py-5">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--admin-ink)]">{tr("Role Name")}</span>
                <Input
                  required
                  value={roleForm.name}
                  onChange={(e) => setRoleForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder={tr("e.g. Warehouse Manager")}
                />
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--admin-line)] pt-4">
                <button
                  type="button"
                  disabled={savingRole}
                  onClick={() => setRoleModalOpen(false)}
                  className="admin-cancel-btn inline-flex h-9 items-center rounded-lg px-4 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {tr("Cancel")}</button>
                <button
                  type="submit"
                  disabled={savingRole}
                  className="admin-accent-btn inline-flex h-9 items-center rounded-lg px-4 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingRole ? tr("Saving...") : roleForm.id === null ? tr("Create Role") : tr("Save Name")}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.querySelector(".admin-portal") || document.body
      )}
    </div>
  );
}

export default function AdminStaffPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]" />}>
      <AdminStaffInner />
    </Suspense>
  );
}
