"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Swal from "sweetalert2";
import {
  Award,
  BadgeCheck,
  Banknote,
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  Crown,
  ExternalLink,
  FileText,
  Flame,
  FolderTree,
  Gift,
  GitCompareArrows,
  Globe,
  Heart,
  HelpCircle,
  History,
  Image as ImageIcon,
  Kanban,
  Landmark,
  LayoutDashboard,
  LayoutGrid,
  LayoutTemplate,
  LifeBuoy,
  List,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  Monitor,
  Package,
  PackageCheck,
  Pencil,
  Plug,
  Plus,
  Puzzle,
  RotateCcw,
  Search,
  Settings,
  Share2,
  Shield,
  ShoppingCart,
  Sliders,
  Smartphone,
  Sparkles,
  Star,
  Store,
  Warehouse,
  Ticket,
  Trash2,
  Truck,
  Upload,
  UserCheck,
  Users,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { baseCurrencySymbol } from "@/lib/currency";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Button, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface ModuleItem {
  key: string;
  parent_key: string | null;
  group_key: "core" | "commerce" | "operations" | "growth" | "custom" | string;
  type: "builtin" | "custom" | string;
  name: string;
  name_ar: string;
  description: string;
  icon: string;
  version: string;
  feature_status: string;
  is_core: boolean;
  is_locked: boolean;
  activated: boolean;
  effective_enabled: boolean;
  previous_activated: boolean | null;
  dependencies: string[];
  settings_route: string | null;
  children?: ModuleItem[];
}

interface ModulesResponse {
  tree: ModuleItem[];
  flat: ModuleItem[];
  enabled_map: Record<string, boolean>;
  summary: {
    total: number;
    active: number;
    core: number;
    commerce: number;
    operations: number;
    growth: number;
    custom: number;
  };
}

interface ModulePreviewResponse {
  allowed?: boolean;
  can_toggle?: boolean;
  reason?: string;
  module?: { key: string; name: string; group_key: string };
  target?: boolean;
  affected_children?: Array<{ key: string; name: string }>;
  affected_dependents?: Array<{ key: string; name: string }>;
  missing_dependencies?: Array<{ key: string; name: string }>;
  in_flight_note?: string;
}

interface ModuleLogItem {
  id: number;
  module_key: string;
  action: string;
  user_name: string;
  details: Record<string, unknown> | null;
  created_at: string;
}

interface LegacyAddonsPayload {
  refunds: Array<{ id: number; order_code: string; customer_name: string; refund_amount: number; reason: string; refund_status: number }>;
  affiliates: Array<{ id: number; user_name: string; user_email: string; balance: number; status: number }>;
  club_points: Array<{ id: number; user_name: string; points: number; convert_status: number }>;
  stats: { wholesale_products: number; auction_products: number; preorder_products: number; refund_requests: number; affiliate_users: number };
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Shield,
  LayoutDashboard,
  Settings,
  Puzzle,
  Users,
  Image: ImageIcon,
  Globe,
  Package,
  FolderTree,
  Award,
  Sliders,
  Upload,
  Star,
  Heart,
  GitCompareArrows,
  Building2,
  FileText,
  Zap,
  ShoppingCart,
  UserCheck,
  Clock,
  RotateCcw,
  Wallet,
  Gift,
  Share2,
  Store,
  Warehouse,
  BadgeCheck,
  Crown,
  Monitor,
  CreditCard,
  Banknote,
  Landmark,
  Smartphone,
  Truck,
  PackageCheck,
  MapPin,
  Coins,
  Megaphone,
  Ticket,
  Flame,
  Mail,
  LifeBuoy,
  MessageCircle,
  HelpCircle,
  LayoutTemplate,
  BookOpen,
  Bot,
  Sparkles,
  BarChart3,
  Plug,
};

const ICON_CHOICES = [
  "Puzzle",
  "Sparkles",
  "Zap",
  "Package",
  "ShoppingCart",
  "CreditCard",
  "Truck",
  "Store",
  "Megaphone",
  "Bot",
  "BarChart3",
  "Plug",
  "Globe",
  "Gift",
  "Crown",
  "Shield",
];

interface AccentTheme {
  gradient: string;
  border: string;
  softBg: string;
  pillBg: string;
  pillText: string;
  strip: string;
}

const MODULE_ACCENTS: Record<string, AccentTheme> = {
  core: {
    gradient: "from-slate-800 to-indigo-700",
    border: "border-indigo-200/80",
    softBg: "bg-indigo-50/60",
    pillBg: "bg-indigo-100",
    pillText: "text-indigo-700",
    strip: "from-indigo-500 to-slate-700",
  },
  products: {
    gradient: "from-violet-600 to-purple-600",
    border: "border-violet-200/80",
    softBg: "bg-violet-50/50",
    pillBg: "bg-violet-100",
    pillText: "text-violet-700",
    strip: "from-violet-500 to-purple-500",
  },
  wholesale: {
    gradient: "from-cyan-600 to-sky-600",
    border: "border-cyan-200/80",
    softBg: "bg-cyan-50/50",
    pillBg: "bg-cyan-100",
    pillText: "text-cyan-700",
    strip: "from-cyan-500 to-sky-500",
  },
  orders: {
    gradient: "from-emerald-600 to-teal-600",
    border: "border-emerald-200/80",
    softBg: "bg-emerald-50/50",
    pillBg: "bg-emerald-100",
    pillText: "text-emerald-700",
    strip: "from-emerald-500 to-teal-500",
  },
  refund_request: {
    gradient: "from-rose-600 to-pink-600",
    border: "border-rose-200/80",
    softBg: "bg-rose-50/50",
    pillBg: "bg-rose-100",
    pillText: "text-rose-700",
    strip: "from-rose-500 to-pink-500",
  },
  customers: {
    gradient: "from-pink-600 to-fuchsia-600",
    border: "border-pink-200/80",
    softBg: "bg-pink-50/50",
    pillBg: "bg-pink-100",
    pillText: "text-pink-700",
    strip: "from-pink-500 to-fuchsia-500",
  },
  sellers: {
    gradient: "from-amber-500 to-orange-600",
    border: "border-amber-200/80",
    softBg: "bg-amber-50/50",
    pillBg: "bg-amber-100",
    pillText: "text-amber-800",
    strip: "from-amber-500 to-orange-500",
  },
  pos: {
    gradient: "from-orange-500 to-red-500",
    border: "border-orange-200/80",
    softBg: "bg-orange-50/50",
    pillBg: "bg-orange-100",
    pillText: "text-orange-700",
    strip: "from-orange-500 to-red-500",
  },
  payments: {
    gradient: "from-blue-600 to-indigo-600",
    border: "border-blue-200/80",
    softBg: "bg-blue-50/50",
    pillBg: "bg-blue-100",
    pillText: "text-blue-700",
    strip: "from-blue-500 to-indigo-500",
  },
  shipping: {
    gradient: "from-teal-600 to-cyan-600",
    border: "border-teal-200/80",
    softBg: "bg-teal-50/50",
    pillBg: "bg-teal-100",
    pillText: "text-teal-700",
    strip: "from-teal-500 to-cyan-500",
  },
  support_tickets: {
    gradient: "from-sky-500 to-blue-600",
    border: "border-sky-200/80",
    softBg: "bg-sky-50/50",
    pillBg: "bg-sky-100",
    pillText: "text-sky-700",
    strip: "from-sky-500 to-blue-500",
  },
  marketing: {
    gradient: "from-fuchsia-600 to-rose-600",
    border: "border-fuchsia-200/80",
    softBg: "bg-fuchsia-50/50",
    pillBg: "bg-fuchsia-100",
    pillText: "text-fuchsia-700",
    strip: "from-fuchsia-500 to-rose-500",
  },
  website: {
    gradient: "from-purple-600 to-indigo-600",
    border: "border-purple-200/80",
    softBg: "bg-purple-50/50",
    pillBg: "bg-purple-100",
    pillText: "text-purple-700",
    strip: "from-purple-500 to-indigo-500",
  },
  ai: {
    gradient: "from-indigo-600 via-violet-600 to-fuchsia-600",
    border: "border-violet-200/90",
    softBg: "bg-violet-50/60",
    pillBg: "bg-violet-100",
    pillText: "text-violet-700",
    strip: "from-indigo-500 via-violet-500 to-fuchsia-500",
  },
  reports: {
    gradient: "from-emerald-600 to-sky-600",
    border: "border-emerald-200/80",
    softBg: "bg-emerald-50/50",
    pillBg: "bg-emerald-100",
    pillText: "text-emerald-700",
    strip: "from-emerald-500 to-sky-500",
  },
  integrations: {
    gradient: "from-blue-600 to-cyan-600",
    border: "border-blue-200/80",
    softBg: "bg-blue-50/50",
    pillBg: "bg-blue-100",
    pillText: "text-blue-700",
    strip: "from-blue-500 to-cyan-500",
  },
};

const DEFAULT_CUSTOM_ACCENT: AccentTheme = {
  gradient: "from-emerald-500 via-teal-500 to-cyan-600",
  border: "border-teal-200/90",
  softBg: "bg-teal-50/50",
  pillBg: "bg-teal-100",
  pillText: "text-teal-700",
  strip: "from-emerald-400 via-teal-500 to-cyan-500",
};

function getAccent(key: string): AccentTheme {
  return MODULE_ACCENTS[key] || DEFAULT_CUSTOM_ACCENT;
}

function ModuleIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICON_MAP[name] || Puzzle;
  return <Icon className={className || "h-4 w-4"} />;
}

function ToggleSwitch({
  checked,
  disabled,
  busy,
  onClick,
  ariaLabel,
}: {
  checked: boolean;
  disabled?: boolean;
  busy?: boolean;
  onClick: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled || busy}
      onClick={onClick}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-violet-500/40 ${
        checked ? "bg-gradient-to-r from-emerald-500 to-teal-500 shadow-xs" : "bg-slate-200"
      } ${disabled || busy ? "cursor-not-allowed opacity-55" : "cursor-pointer"}`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200 ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

type GroupTab = "all" | "core" | "commerce" | "operations" | "growth" | "custom" | "refunds" | "affiliate" | "club_points" | "logs";
type StatusFilter = "all" | "active" | "inactive";
type ViewMode = "tree" | "list" | "kanban";

interface ModuleFormState {
  key: string;
  name: string;
  name_ar: string;
  parent_key: string;
  group_key: "commerce" | "operations" | "growth" | "custom";
  description: string;
  icon: string;
  settings_route: string;
  dependencies: string[];
  activated: boolean;
}

const EMPTY_FORM: ModuleFormState = {
  key: "",
  name: "",
  name_ar: "",
  parent_key: "",
  group_key: "custom",
  description: "",
  icon: "Sparkles",
  settings_route: "",
  dependencies: [],
  activated: true,
};

export default function AdminAddonsPage() {
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab") || "";

  const [groupTab, setGroupTab] = useState<GroupTab>("all");
  const [refundFilter, setRefundFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("tree");
  const [search, setSearch] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("admin_modules_view_mode") as ViewMode | null;
      if (saved === "tree" || saved === "list" || saved === "kanban") {
        setViewMode(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const changeViewMode = (next: ViewMode) => {
    setViewMode(next);
    try {
      window.localStorage.setItem("admin_modules_view_mode", next);
    } catch {
      // ignore storage errors
    }
  };
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    products: true,
    payments: true,
    marketing: true,
  });
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Add / Edit custom module modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [form, setForm] = useState<ModuleFormState>(EMPTY_FORM);
  const [savingForm, setSavingForm] = useState(false);

  // Deep-link ?tab=refunds|affiliate|club-points|logs directly to their dedicated views
  useEffect(() => {
    if (["refunds", "refund-requests"].includes(urlTab)) {
      setGroupTab("refunds");
    } else if (["affiliate", "affiliate-users"].includes(urlTab)) {
      setGroupTab("affiliate");
    } else if (["club-points", "user-points"].includes(urlTab)) {
      setGroupTab("club_points");
    } else if (urlTab === "logs") {
      setGroupTab("logs");
    } else if (urlTab === "") {
      setGroupTab("all");
    }
  }, [urlTab]);

  const { data: modulesData, isLoading } = useQuery({
    queryKey: ["admin-modules"],
    queryFn: async () => (await apiClient.get<ApiResponse<ModulesResponse>>("/admin/modules")).data.data,
  });

  const { data: logsData } = useQuery({
    queryKey: ["admin-module-logs"],
    queryFn: async () => (await apiClient.get<ApiResponse<ModuleLogItem[]>>("/admin/modules/logs")).data.data,
    enabled: groupTab === "logs",
  });

  const { data: legacyData } = useQuery({
    queryKey: ["admin-addons"],
    queryFn: async () => (await apiClient.get<ApiResponse<LegacyAddonsPayload>>("/admin/addons")).data.data,
    enabled: groupTab === "refunds" || groupTab === "affiliate" || groupTab === "club_points",
  });

  const nameByKey = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of modulesData?.flat || []) {
      map[m.key] = m.name;
    }
    return map;
  }, [modulesData?.flat]);

  const parentOptions = useMemo(
    () => (modulesData?.tree || []).filter((p) => !p.is_core),
    [modulesData?.tree]
  );

  const filteredTree = useMemo(() => {
    const tree = modulesData?.tree || [];
    const q = search.trim().toLowerCase();

    const matchesStatus = (item: ModuleItem) => {
      if (statusFilter === "all") return true;
      if (statusFilter === "active") return item.effective_enabled;
      return !item.effective_enabled;
    };

    const matchesQuery = (item: ModuleItem) => {
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.name_ar.toLowerCase().includes(q) ||
        item.key.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    };

    return tree
      .filter((parent) => {
        if (groupTab === "all") return true;
        if (groupTab === "custom") {
          return (
            parent.type === "custom" ||
            (parent.children || []).some((c) => c.type === "custom")
          );
        }
        return parent.group_key === groupTab;
      })
      .map((parent) => {
        const children = (parent.children || []).filter((child) => {
          if (groupTab === "custom" && parent.type !== "custom" && child.type !== "custom") {
            return false;
          }
          return matchesQuery(child) && matchesStatus(child);
        });
        const parentMatches = matchesQuery(parent) && matchesStatus(parent);
        if (!parentMatches && children.length === 0) return null;
        return {
          ...parent,
          children: q || statusFilter !== "all" || groupTab === "custom" ? children : parent.children || [],
        };
      })
      .filter(Boolean) as ModuleItem[];
  }, [modulesData?.tree, groupTab, statusFilter, search]);

  const refreshAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["admin-modules"] }),
      qc.invalidateQueries({ queryKey: ["admin-module-logs"] }),
      qc.invalidateQueries({ queryKey: ["admin-addons"] }),
      qc.invalidateQueries({ queryKey: ["bootstrap"] }),
    ]);
  };

  const handleToggle = async (mod: ModuleItem) => {
    if (mod.is_locked) {
      await Swal.fire({
        icon: "info",
        title: tr("Core Module Locked"),
        text: tr("Core platform modules stay locked ON so the admin panel and settings remain accessible."),
      });
      return;
    }

    const target = !mod.effective_enabled;
    setBusyKey(mod.key);

    try {
      const previewRes = await apiClient.post<ApiResponse<ModulePreviewResponse>>(
        `/admin/modules/${encodeURIComponent(mod.key)}/preview`,
        { target }
      );
      const preview = previewRes.data.data;
      const isAllowed = preview.allowed ?? preview.can_toggle ?? false;

      if (!isAllowed) {
        await Swal.fire({
          icon: "warning",
          title: tr("Action Blocked"),
          text: preview.reason || tr("This module cannot be toggled right now."),
        });
        return;
      }

      const childrenList = preview.affected_children || [];
      const dependentsList = preview.affected_dependents || [];
      const missingDeps = preview.missing_dependencies || [];

      if (target && missingDeps.length > 0) {
        await Swal.fire({
          icon: "warning",
          title: tr("Enable Required Dependencies First"),
          html: `<p style="font-size:13px;color:#334155"><strong>${mod.name}</strong> requires these modules to be enabled first:</p>
                 <div style="margin-top:8px;padding:10px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:12px;font-weight:700">
                   ${missingDeps.map((d) => d.name).join(" • ")}
                 </div>`,
          confirmButtonText: tr("Got it"),
        });
        return;
      }

      const parts: string[] = [];
      parts.push(
        `<p style="font-size:13px;color:#334155;margin-bottom:10px">${
          target
            ? `Enable <strong>${mod.name}</strong>? Menus, pages, widgets, and APIs for this module will activate immediately.`
            : `Disable <strong>${mod.name}</strong>? Its menus, pages, widgets, APIs, and scheduled jobs will be paused.`
        }</p>`
      );

      if (childrenList.length > 0) {
        parts.push(
          `<div style="text-align:left;background:#f5f3ff;border:1px solid #ddd6fe;border-radius:10px;padding:10px;margin-bottom:8px;font-size:12px">
            <div style="font-weight:700;color:#4c1d95;margin-bottom:4px">${
              target ? "Sub-modules to restore:" : "Sub-modules that will also pause:"
            }</div>
            <div style="color:#5b21b6">${childrenList.map((c) => c.name).join(" • ")}</div>
          </div>`
        );
      }

      if (dependentsList.length > 0) {
        parts.push(
          `<div style="text-align:left;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:10px;margin-bottom:8px;font-size:12px">
            <div style="font-weight:700;color:#92400e;margin-bottom:4px">Dependent modules that will also pause:</div>
            <div style="color:#78350f">${dependentsList.map((d) => d.name).join(" • ")}</div>
          </div>`
        );
      }

      parts.push(
        `<div style="text-align:left;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;padding:9px;font-size:11.5px;color:#065f46">
          <strong>Data & In-Flight Safety:</strong> ${
            preview.in_flight_note ||
            "No data will be deleted. Existing pending orders, payment callbacks, and refund requests will continue to finish safely."
          }
        </div>`
      );

      const confirm = await Swal.fire({
        icon: target ? "question" : "warning",
        title: target ? tr("Enable {name}?", { name: mod.name }) : tr("Disable {name}?", { name: mod.name }),
        html: parts.join(""),
        showCancelButton: true,
        confirmButtonText: target ? tr("Yes, Enable Module") : tr("Yes, Disable Module"),
        cancelButtonText: tr("Cancel"),
        confirmButtonColor: target ? "#10b981" : "#dc2626",
        reverseButtons: true,
      });

      if (!confirm.isConfirmed) return;

      await apiClient.post(`/admin/modules/${encodeURIComponent(mod.key)}/toggle`, { target });
      notify.success(
        target
          ? tr("{name} is now ON.", { name: mod.name })
          : tr("{name} is now OFF.", { name: mod.name })
      );
      await refreshAll();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setBusyKey(null);
    }
  };

  const openAddModal = () => {
    setEditingKey(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (mod: ModuleItem) => {
    setEditingKey(mod.key);
    setForm({
      key: mod.key,
      name: mod.name,
      name_ar: mod.name_ar || "",
      parent_key: mod.parent_key || "",
      group_key: (["commerce", "operations", "growth", "custom"].includes(mod.group_key)
        ? mod.group_key
        : "custom") as ModuleFormState["group_key"],
      description: mod.description || "",
      icon: mod.icon || "Sparkles",
      settings_route: mod.settings_route || "",
      dependencies: mod.dependencies || [],
      activated: mod.activated,
    });
    setModalOpen(true);
  };

  const handleSaveModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      notify.error(tr("Module name is required."));
      return;
    }

    const confirm = await Swal.fire({
      icon: "question",
      title: editingKey ? tr("Save changes to {name}?", { name: form.name }) : tr("Add new module {name}?", { name: form.name }),
      text: editingKey
        ? tr("This will update the custom module configuration in the registry.")
        : tr("The new module will be registered immediately and can be toggled ON/OFF anytime."),
      showCancelButton: true,
      confirmButtonText: editingKey ? tr("Yes, Save Changes") : tr("Yes, Add Module"),
      cancelButtonText: tr("Cancel"),
      confirmButtonColor: "#7c3aed",
      reverseButtons: true,
    });

    if (!confirm.isConfirmed) return;

    setSavingForm(true);
    try {
      if (editingKey) {
        await apiClient.put(`/admin/modules/${encodeURIComponent(editingKey)}`, {
          name: form.name.trim(),
          name_ar: form.name_ar.trim(),
          group_key: form.group_key,
          description: form.description.trim(),
          icon: form.icon,
          settings_route: form.settings_route.trim() || null,
          dependencies: form.dependencies,
        });
        notify.success(tr("Module updated."));
      } else {
        await apiClient.post("/admin/modules", {
          key: form.key.trim() || undefined,
          name: form.name.trim(),
          name_ar: form.name_ar.trim(),
          parent_key: form.parent_key || null,
          group_key: form.group_key,
          description: form.description.trim(),
          icon: form.icon,
          settings_route: form.settings_route.trim() || null,
          dependencies: form.dependencies,
          activated: form.activated,
        });
        notify.success(tr("Custom module added to registry."));
      }
      setModalOpen(false);
      await refreshAll();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSavingForm(false);
    }
  };

  const handleDeleteCustom = async (mod: ModuleItem) => {
    const confirm = await Swal.fire({
      icon: "warning",
      title: tr("Delete custom module {name}?", { name: mod.name }),
      text: tr("This removes the custom module definition from the registry. Built-in modules cannot be deleted."),
      showCancelButton: true,
      confirmButtonText: tr("Yes, Delete"),
      cancelButtonText: tr("Cancel"),
      confirmButtonColor: "#dc2626",
      reverseButtons: true,
    });
    if (!confirm.isConfirmed) return;

    try {
      await apiClient.delete(`/admin/modules/${encodeURIComponent(mod.key)}`);
      notify.success(tr("{name} deleted.", { name: mod.name }));
      await refreshAll();
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  const handleRefundAction = async (id: number, orderCode: string, action: "approve" | "reject") => {
    const confirm = await Swal.fire({
      icon: action === "approve" ? "question" : "warning",
      title: action === "approve" ? tr("Approve refund for #{code}?", { code: orderCode }) : tr("Reject refund for #{code}?", { code: orderCode }),
      showCancelButton: true,
      confirmButtonText: action === "approve" ? tr("Yes, Approve") : tr("Yes, Reject"),
      cancelButtonText: tr("Cancel"),
      confirmButtonColor: action === "approve" ? "#10b981" : "#dc2626",
      reverseButtons: true,
    });
    if (!confirm.isConfirmed) return;

    try {
      await apiClient.post(`/admin/refunds/${id}/status`, {
        action,
        ...(action === "reject" ? { reject_reason: "Policy criteria not met" } : {}),
      });
      notify.success(action === "approve" ? tr("Refund approved.") : tr("Refund rejected."));
      qc.invalidateQueries({ queryKey: ["admin-addons"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  const handleAffiliateToggle = async (id: number, name: string, currentStatus: number) => {
    const nextStatus = !currentStatus;
    const confirm = await Swal.fire({
      icon: "question",
      title: nextStatus ? tr("Approve affiliate {name}?", { name }) : tr("Pause affiliate {name}?", { name }),
      showCancelButton: true,
      confirmButtonText: nextStatus ? tr("Yes, Approve") : tr("Yes, Pause"),
      cancelButtonText: tr("Cancel"),
      confirmButtonColor: nextStatus ? "#10b981" : "#f59e0b",
      reverseButtons: true,
    });
    if (!confirm.isConfirmed) return;

    try {
      await apiClient.post(`/admin/affiliates/${id}/status`, { status: nextStatus });
      notify.success(tr("Affiliate status updated."));
      qc.invalidateQueries({ queryKey: ["admin-addons"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  const toggleExpand = (key: string) => {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (isLoading) return <TableSkeleton rows={8} cols={4} />;

  const summary = modulesData?.summary;

  return (
    <div className="space-y-6">
      {/* Vibrant Gradient Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-violet-200/80 bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-950 p-6 text-white shadow-lg sm:p-7">
        <div className="pointer-events-none absolute -end-16 -top-16 h-56 w-56 rounded-full bg-fuchsia-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 start-1/3 h-48 w-48 rounded-full bg-cyan-400/20 blur-3xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-violet-200 backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              {tr("Modular eCommerce Control Center")}
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
              {tr("Modules & Addons Hub")}
            </h1>
            <p className="text-xs text-slate-300 sm:text-sm">
              {tr("Switch any feature ON/OFF cleanly across Storefront, Seller, Customer & Admin panels — or register your own custom modules.")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-center backdrop-blur-xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                {tr("Active Now")}
              </div>
              <div className="text-xl font-black">
                {summary?.active ?? 0} <span className="text-xs font-semibold text-slate-300">/ {summary?.total ?? 0}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-5 text-xs font-extrabold text-slate-950 shadow-md transition hover:brightness-105 active:scale-[0.98] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {tr("Add New Module")}
            </button>
          </div>
        </div>
      </div>

      {/* Colorful Category KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: tr("Core Locked"), value: summary?.core ?? 0, gradient: "from-indigo-500 to-slate-700", bg: "from-indigo-50 to-white border-indigo-200/80" },
          { label: tr("Commerce"), value: summary?.commerce ?? 0, gradient: "from-violet-500 to-fuchsia-500", bg: "from-violet-50 to-white border-violet-200/80" },
          { label: tr("Operations"), value: summary?.operations ?? 0, gradient: "from-amber-500 to-orange-500", bg: "from-amber-50 to-white border-amber-200/80" },
          { label: tr("Growth & AI"), value: summary?.growth ?? 0, gradient: "from-emerald-500 to-teal-500", bg: "from-emerald-50 to-white border-emerald-200/80" },
          { label: tr("Custom Modules"), value: summary?.custom ?? 0, gradient: "from-cyan-500 to-blue-500", bg: "from-cyan-50 to-white border-cyan-200/80" },
        ].map((stat) => (
          <div
            key={stat.label}
            className={`admin-card admin-follow rounded-2xl border bg-gradient-to-br p-4 shadow-2xs ${stat.bg}`}
          >
            <div className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full bg-gradient-to-r ${stat.gradient}`} />
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {stat.label}
              </span>
            </div>
            <div className="mt-2 text-2xl font-black text-slate-900">{stat.value}</div>
          </div>
        ))}
      </div>

      {/* Colorful Group Tabs + Search & Status Filter */}
      <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-4 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: tr("All Modules"), count: summary?.total, activeCls: "from-slate-900 to-indigo-900" },
                { id: "core", label: tr("Core"), count: summary?.core, activeCls: "from-indigo-600 to-slate-700" },
                { id: "commerce", label: tr("Commerce"), count: summary?.commerce, activeCls: "from-violet-600 to-purple-600" },
                { id: "operations", label: tr("Operations"), count: summary?.operations, activeCls: "from-amber-500 to-orange-600" },
                { id: "growth", label: tr("Growth & AI"), count: summary?.growth, activeCls: "from-emerald-600 to-teal-600" },
                { id: "custom", label: tr("Custom"), count: summary?.custom, activeCls: "from-cyan-600 to-blue-600" },
                { id: "refunds", label: tr("Refunds"), count: undefined, activeCls: "from-rose-600 to-pink-600" },
                { id: "affiliate", label: tr("Affiliate"), count: undefined, activeCls: "from-emerald-600 to-cyan-600" },
                { id: "club_points", label: tr("Club Points"), count: undefined, activeCls: "from-amber-500 to-yellow-600" },
                { id: "logs", label: tr("Audit Log"), count: undefined, activeCls: "from-slate-700 to-slate-900" },
              ] as const
            ).map((tab) => {
              const active = groupTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGroupTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                    active
                      ? `bg-gradient-to-r ${tab.activeCls} text-white shadow-sm`
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {tab.id === "logs" && <History className="h-3.5 w-3.5" />}
                  {tab.id === "refunds" && <RotateCcw className="h-3.5 w-3.5" />}
                  {tab.id === "affiliate" && <Share2 className="h-3.5 w-3.5" />}
                  {tab.id === "club_points" && <Gift className="h-3.5 w-3.5" />}
                  <span>{tab.label}</span>
                  {typeof tab.count === "number" && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        active ? "bg-white/20 text-white" : "bg-white text-slate-600"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {!["refunds", "affiliate", "club_points", "logs"].includes(groupTab) && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr("Search modules or keys...")}
                  className="ps-9"
                />
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                {(
                  [
                    { id: "all", label: tr("All") },
                    { id: "active", label: tr("ON") },
                    { id: "inactive", label: tr("OFF") },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      statusFilter === f.id
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1" role="group" aria-label={tr("View mode")}>
                {(
                  [
                    { id: "tree", label: tr("Tab View"), Icon: LayoutGrid },
                    { id: "list", label: tr("List View"), Icon: List },
                    { id: "kanban", label: tr("Kanban View"), Icon: Kanban },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => changeViewMode(id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      viewMode === id
                        ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">{label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Module Views: Tab/Tree, List, or Kanban */}
      {!["refunds", "affiliate", "club_points", "logs"].includes(groupTab) ? (
        filteredTree.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
              <Puzzle className="h-6 w-6" />
            </div>
            <p className="text-sm font-bold text-slate-700">
              {groupTab === "custom"
                ? tr("No custom modules added yet.")
                : tr("No modules match your search or filter.")}
            </p>
            {groupTab === "custom" && (
              <Button size="sm" onClick={openAddModal}>
                <Plus className="h-4 w-4" />
                {tr("Add Your First Custom Module")}
              </Button>
            )}
          </div>
        ) : viewMode === "list" ? (
          /* LIST VIEW */
          <div className="overflow-hidden rounded-2xl border border-[var(--sg-border)] bg-white shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-start">{tr("Module")}</th>
                    <th className="px-4 py-3 text-start">{tr("Key")}</th>
                    <th className="px-4 py-3 text-start">{tr("Category")}</th>
                    <th className="px-4 py-3 text-start">{tr("Status")}</th>
                    <th className="px-4 py-3 text-end">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTree.flatMap((parent) => [
                    { mod: parent, isChild: false, parentEnabled: true, accentKey: parent.key },
                    ...(parent.children || []).map((child) => ({
                      mod: child,
                      isChild: true,
                      parentEnabled: parent.effective_enabled,
                      accentKey: parent.key,
                    })),
                  ]).map(({ mod, isChild, parentEnabled, accentKey }) => {
                    const accent = getAccent(accentKey);
                    return (
                      <tr
                        key={mod.key}
                        className={`transition hover:bg-slate-50/80 ${
                          mod.effective_enabled ? "" : "bg-slate-50/40 opacity-75"
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className={`flex items-center gap-2.5 ${isChild ? "ps-6" : ""}`}>
                            <span
                              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                                isChild
                                  ? `${accent.pillBg} ${accent.pillText}`
                                  : `bg-gradient-to-br ${accent.gradient} text-white shadow-2xs`
                              }`}
                            >
                              <ModuleIcon name={mod.icon} className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900">
                                <span>{mod.name}</span>
                                {isChild && mod.parent_key && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                    ↳ {nameByKey[mod.parent_key] || mod.parent_key}
                                  </span>
                                )}
                                {mod.type === "custom" && (
                                  <span className="rounded-full bg-cyan-100 px-1.5 py-0.5 text-[10px] font-bold text-cyan-800">
                                    {tr("Custom")}
                                  </span>
                                )}
                              </div>
                              <div className="line-clamp-1 text-[11px] text-slate-500">{mod.description}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{mod.key}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${accent.pillBg} ${accent.pillText}`}>
                            {mod.group_key}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {mod.is_locked ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                              <Lock className="h-2.5 w-2.5" /> {tr("Locked ON")}
                            </span>
                          ) : mod.effective_enabled ? (
                            <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              {tr("Active")}
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              {tr("Paused")}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-2">
                            {mod.type === "custom" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(mod)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-indigo-600 cursor-pointer"
                                  title={tr("Edit module")}
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCustom(mod)}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                                  title={tr("Delete custom module")}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </>
                            )}
                            {mod.settings_route && mod.effective_enabled && (
                              <Link
                                href={mod.settings_route}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                              >
                                {tr("Configure")}
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            )}
                            <ToggleSwitch
                              checked={mod.effective_enabled}
                              disabled={mod.is_locked || (isChild && !parentEnabled)}
                              busy={busyKey === mod.key}
                              onClick={() => handleToggle(mod)}
                              ariaLabel={`Toggle ${mod.name}`}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : viewMode === "kanban" ? (
          /* KANBAN VIEW */
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {(
              [
                { id: "core", title: tr("Core Platform"), headerGrad: "from-indigo-600 to-slate-800", border: "border-indigo-200", bg: "bg-indigo-50/40" },
                { id: "commerce", title: tr("Commerce"), headerGrad: "from-violet-600 to-purple-600", border: "border-violet-200", bg: "bg-violet-50/40" },
                { id: "operations", title: tr("Operations"), headerGrad: "from-amber-500 to-orange-600", border: "border-amber-200", bg: "bg-amber-50/40" },
                { id: "growth", title: tr("Growth & AI"), headerGrad: "from-emerald-600 to-teal-600", border: "border-emerald-200", bg: "bg-emerald-50/40" },
                ...(filteredTree.some((p) => p.group_key === "custom")
                  ? [{ id: "custom", title: tr("Custom Modules"), headerGrad: "from-cyan-600 to-blue-600", border: "border-cyan-200", bg: "bg-cyan-50/40" }]
                  : []),
              ] as const
            ).map((col) => {
              const colItems = filteredTree.filter((p) => p.group_key === col.id);
              return (
                <div key={col.id} className={`flex flex-col overflow-hidden rounded-2xl border ${col.border} ${col.bg}`}>
                  <div className={`flex items-center justify-between bg-gradient-to-r ${col.headerGrad} px-4 py-3 text-white`}>
                    <span className="text-xs font-extrabold uppercase tracking-wider">{col.title}</span>
                    <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold">
                      {colItems.length}
                    </span>
                  </div>
                  <div className="flex-1 space-y-3 p-3">
                    {colItems.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300/80 bg-white/60 p-5 text-center text-[11px] text-slate-400">
                        {tr("No modules in this column")}
                      </div>
                    ) : (
                      colItems.map((parent) => {
                        const accent = getAccent(parent.key);
                        const children = parent.children || [];
                        return (
                          <div
                            key={parent.key}
                            className={`rounded-2xl border bg-white p-3.5 shadow-2xs space-y-3 transition ${
                              parent.effective_enabled ? accent.border : "border-slate-200 opacity-75"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${
                                    parent.effective_enabled ? accent.gradient : "from-slate-400 to-slate-500"
                                  } text-white shadow-2xs`}
                                >
                                  <ModuleIcon name={parent.icon} className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-extrabold text-slate-900">{parent.name}</div>
                                  <div className="font-mono text-[10px] text-slate-400">{parent.key}</div>
                                </div>
                              </div>
                              <ToggleSwitch
                                checked={parent.effective_enabled}
                                disabled={parent.is_locked}
                                busy={busyKey === parent.key}
                                onClick={() => handleToggle(parent)}
                                ariaLabel={`Toggle ${parent.name}`}
                              />
                            </div>

                            <p className="text-[11px] leading-relaxed text-slate-500 line-clamp-2">
                              {parent.description}
                            </p>

                            {children.length > 0 && (
                              <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  {tr("Sub-modules")} ({children.filter((c) => c.effective_enabled).length}/{children.length})
                                </div>
                                <div className="space-y-1">
                                  {children.map((child) => (
                                    <div
                                      key={child.key}
                                      className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1.5"
                                    >
                                      <span className="truncate text-[11px] font-semibold text-slate-700">
                                        {child.name}
                                      </span>
                                      <ToggleSwitch
                                        checked={child.effective_enabled}
                                        disabled={child.is_locked || !parent.effective_enabled}
                                        busy={busyKey === child.key}
                                        onClick={() => handleToggle(child)}
                                        ariaLabel={`Toggle ${child.name}`}
                                      />
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                              {parent.is_locked ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600">
                                  <Lock className="h-3 w-3" /> {tr("Core Locked")}
                                </span>
                              ) : parent.type === "custom" ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(parent)}
                                    className="rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-bold text-slate-600 hover:text-indigo-600 cursor-pointer"
                                  >
                                    {tr("Edit")}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCustom(parent)}
                                    className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-600 cursor-pointer"
                                  >
                                    {tr("Delete")}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[10px] font-semibold text-slate-400">v{parent.version}</span>
                              )}

                              {parent.settings_route && parent.effective_enabled && (
                                <Link
                                  href={parent.settings_route}
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${accent.softBg} ${accent.pillText} hover:brightness-95`}
                                >
                                  {tr("Configure")}
                                  <ExternalLink className="h-3 w-3" />
                                </Link>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* TAB / TREE VIEW */
          <div className="space-y-3.5">
            {filteredTree.map((parent) => {
              const children = parent.children || [];
              const hasChildren = children.length > 0;
              const isOpen = Boolean(expanded[parent.key] || search.trim() !== "" || groupTab === "custom");
              const activeChildren = children.filter((c) => c.effective_enabled).length;
              const accent = getAccent(parent.key);

              return (
                <div
                  key={parent.key}
                  className={`admin-card overflow-hidden rounded-2xl border transition ${
                    parent.effective_enabled
                      ? `${accent.border} bg-white shadow-2xs`
                      : "border-slate-200 bg-slate-50/70 opacity-85"
                  }`}
                >
                  {/* Top colorful accent bar */}
                  <div
                    className={`h-1 w-full bg-gradient-to-r ${
                      parent.effective_enabled ? accent.strip : "from-slate-300 to-slate-200"
                    }`}
                  />

                  {/* Parent Row */}
                  <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <button
                        type="button"
                        onClick={() => hasChildren && toggleExpand(parent.key)}
                        disabled={!hasChildren}
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition ${
                          hasChildren
                            ? "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                            : "border-transparent bg-transparent text-slate-300 cursor-default"
                        }`}
                        aria-label={isOpen ? tr("Collapse sub-modules") : tr("Expand sub-modules")}
                      >
                        {hasChildren ? (
                          isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />
                        ) : (
                          <span className="h-2 w-2 rounded-full bg-slate-300" />
                        )}
                      </button>

                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${
                          parent.effective_enabled ? accent.gradient : "from-slate-400 to-slate-500"
                        } text-white shadow-sm`}
                      >
                        <ModuleIcon name={parent.icon} className="h-5 w-5" />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-extrabold text-slate-900">{parent.name}</h3>
                          {parent.name_ar && (
                            <span className="text-xs font-medium text-slate-400" dir="rtl">
                              {parent.name_ar}
                            </span>
                          )}
                          {parent.is_locked ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                              <Lock className="h-2.5 w-2.5" />
                              {tr("Core Locked")}
                            </span>
                          ) : parent.type === "custom" ? (
                            <span className="inline-flex items-center rounded-full bg-cyan-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-800">
                              {tr("Custom")}
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                parent.effective_enabled
                                  ? `${accent.pillBg} ${accent.pillText}`
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {parent.effective_enabled ? tr("Active") : tr("Paused")}
                            </span>
                          )}
                          {hasChildren && (
                            <span className="text-[11px] font-semibold text-slate-500">
                              • {activeChildren}/{children.length} {tr("sub-modules ON")}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600">{parent.description}</p>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-slate-400">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] text-slate-600">
                            {parent.key}
                          </span>
                          {parent.dependencies.length > 0 && (
                            <span>
                              • {tr("Requires:")}{" "}
                              {parent.dependencies.map((d) => nameByKey[d] || d).join(", ")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {parent.type === "custom" && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(parent)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-indigo-600 cursor-pointer"
                            title={tr("Edit module")}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustom(parent)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            title={tr("Delete custom module")}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                      {parent.settings_route && parent.effective_enabled && (
                        <Link
                          href={parent.settings_route}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${accent.border} ${accent.softBg} ${accent.pillText} hover:brightness-95`}
                        >
                          {tr("Configure")}
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                      <ToggleSwitch
                        checked={parent.effective_enabled}
                        disabled={parent.is_locked}
                        busy={busyKey === parent.key}
                        onClick={() => handleToggle(parent)}
                        ariaLabel={`Toggle ${parent.name}`}
                      />
                    </div>
                  </div>

                  {/* Children Tree */}
                  {hasChildren && isOpen && (
                    <div className={`divide-y divide-slate-100 border-t border-slate-100 ${accent.softBg}`}>
                      {children.map((child) => {
                        const parentOff = !parent.effective_enabled;
                        return (
                          <div
                            key={child.key}
                            className="flex flex-wrap items-center justify-between gap-3 py-3 ps-12 pe-5 sm:ps-16"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex h-6 w-6 items-center justify-center rounded-lg ${
                                    child.effective_enabled ? `${accent.pillBg} ${accent.pillText}` : "bg-slate-200 text-slate-500"
                                  }`}
                                >
                                  <ModuleIcon name={child.icon} className="h-3.5 w-3.5" />
                                </span>
                                <span className="text-xs font-bold text-slate-900">{child.name}</span>
                                {child.name_ar && (
                                  <span className="text-[11px] text-slate-400" dir="rtl">
                                    {child.name_ar}
                                  </span>
                                )}
                                {child.type === "custom" && (
                                  <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-[10px] font-bold text-cyan-800">
                                    {tr("Custom")}
                                  </span>
                                )}
                                {parentOff && child.previous_activated && (
                                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                    {tr("Auto-restores when parent turns ON")}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11.5px] text-slate-500">{child.description}</p>
                              <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-slate-400">
                                <span className="font-mono">{child.key}</span>
                                {child.dependencies.length > 0 && (
                                  <span>
                                    • {tr("Depends on:")}{" "}
                                    {child.dependencies.map((d) => nameByKey[d] || d).join(", ")}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {child.type === "custom" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(child)}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-indigo-600 cursor-pointer"
                                    title={tr("Edit module")}
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCustom(child)}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                                    title={tr("Delete custom module")}
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </>
                              )}
                              {child.settings_route && child.effective_enabled && (
                                <Link
                                  href={child.settings_route}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                                >
                                  {tr("Configure")}
                                  <ExternalLink className="h-3 w-3" />
                                </Link>
                              )}
                              <ToggleSwitch
                                checked={child.effective_enabled}
                                disabled={child.is_locked || parentOff}
                                busy={busyKey === child.key}
                                onClick={() => handleToggle(child)}
                                ariaLabel={`Toggle ${child.name}`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : groupTab === "refunds" ? (
        /* Dedicated Refund Requests Panel */
        <div className="rounded-2xl border border-rose-200/80 bg-white p-6 space-y-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-slate-900">
                {tr("Return & Refund Requests")} ({legacyData?.refunds?.length || 0})
              </h2>
              <p className="text-xs text-slate-500">
                {tr("Review customer refund claims and approve or reject payouts safely.")}
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
              {(["all", "pending", "approved", "rejected"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setRefundFilter(f)}
                  className={`rounded-lg px-3 py-1 capitalize transition cursor-pointer ${
                    refundFilter === f ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {tr(f)}
                </button>
              ))}
            </div>
          </div>

          {(() => {
            const list = (legacyData?.refunds || []).filter((r) => {
              if (refundFilter === "pending") return r.refund_status === 0;
              if (refundFilter === "approved") return r.refund_status === 1;
              if (refundFilter === "rejected") return r.refund_status !== 0 && r.refund_status !== 1;
              return true;
            });
            if (list.length === 0) {
              return (
                <div className="rounded-xl border border-dashed border-rose-200 bg-rose-50/40 p-10 text-center text-xs font-semibold text-slate-500">
                  {tr("No refund requests match this filter.")}
                </div>
              );
            }
            return (
              <div className="grid gap-3 md:grid-cols-2">
                {list.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 text-xs space-y-2.5">
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-slate-900">
                        {tr("Order #")}{r.order_code} · {r.customer_name}
                      </span>
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-black text-rose-700">
                        {r.refund_amount} {baseCurrencySymbol()}
                      </span>
                    </div>
                    <p className="text-slate-600">{r.reason || tr("No reason provided.")}</p>
                    {r.refund_status === 0 ? (
                      <div className="flex gap-2 pt-1">
                        <Button size="sm" onClick={() => handleRefundAction(r.id, r.order_code, "approve")}>
                          {tr("Approve Refund")}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleRefundAction(r.id, r.order_code, "reject")}>
                          {tr("Reject")}
                        </Button>
                      </div>
                    ) : (
                      <Badge tone={r.refund_status === 1 ? "success" : "danger"}>
                        {r.refund_status === 1 ? tr("Approved") : tr("Rejected")}
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      ) : groupTab === "affiliate" ? (
        /* Dedicated Affiliate Partners Panel */
        <div className="rounded-2xl border border-emerald-200/80 bg-white p-6 space-y-4 shadow-2xs">
          <div>
            <h2 className="text-base font-black text-slate-900">
              {tr("Affiliate Partners")} ({legacyData?.affiliates?.length || 0})
            </h2>
            <p className="text-xs text-slate-500">
              {tr("Approve affiliate applications and manage active referral partners.")}
            </p>
          </div>
          {!legacyData?.affiliates?.length ? (
            <div className="rounded-xl border border-dashed border-emerald-200 bg-emerald-50/40 p-10 text-center text-xs font-semibold text-slate-500">
              {tr("No affiliate applications yet.")}
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {legacyData.affiliates.map((af) => (
                <div key={af.id} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/40 p-4 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{af.user_name}</div>
                    <div className="text-slate-500">
                      {af.user_email} {tr("• Balance:")} <strong>{af.balance} {baseCurrencySymbol()}</strong>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={af.status ? "primary" : "outline"}
                    onClick={() => handleAffiliateToggle(af.id, af.user_name, af.status)}
                  >
                    {af.status ? tr("Approved") : tr("Approve")}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : groupTab === "club_points" ? (
        /* Dedicated Club Points Panel */
        <div className="rounded-2xl border border-amber-200/80 bg-white p-6 space-y-4 shadow-2xs">
          <div>
            <h2 className="text-base font-black text-slate-900">
              {tr("Club Points & Loyalty Rewards")} ({legacyData?.club_points?.length || 0})
            </h2>
            <p className="text-xs text-slate-500">
              {tr("Track customer loyalty points earned on orders and wallet conversions.")}
            </p>
          </div>
          {!legacyData?.club_points?.length ? (
            <div className="rounded-xl border border-dashed border-amber-200 bg-amber-50/40 p-10 text-center text-xs font-semibold text-slate-500">
              {tr("No club points transactions recorded yet.")}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {legacyData.club_points.map((cp) => (
                <div key={cp.id} className="flex items-center justify-between py-3 text-xs">
                  <div className="font-bold text-slate-900">{cp.user_name}</div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-black text-amber-800">
                      {cp.points} pts
                    </span>
                    <Badge tone={cp.convert_status ? "success" : "info"}>
                      {cp.convert_status ? tr("Converted") : tr("Available")}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Dedicated Module Change Audit Log */
        <div className="rounded-2xl border border-indigo-200/80 bg-white p-6 space-y-3 shadow-2xs">
          <div>
            <h2 className="text-base font-black text-slate-900">{tr("Module Change Audit Log")}</h2>
            <p className="text-xs text-slate-500">
              {tr("Complete history of module activations, pauses, custom creations, and secret reveals.")}
            </p>
          </div>
          {!logsData?.length ? (
            <p className="text-xs text-[var(--sg-muted)]">{tr("No module changes recorded yet.")}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {logsData.map((log) => (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={
                        log.action === "enabled" || log.action === "created"
                          ? "success"
                          : log.action === "disabled" || log.action === "deleted"
                          ? "danger"
                          : "info"
                      }
                    >
                      {log.action}
                    </Badge>
                    <span className="font-mono font-bold text-slate-800">{log.module_key}</span>
                    <span className="text-slate-500">by {log.user_name}</span>
                  </div>
                  <span className="text-[11px] text-slate-400">{log.created_at}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Custom Module Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-violet-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600 px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-5 w-5 text-amber-300" />
                <h2 className="text-base font-extrabold">
                  {editingKey ? tr("Edit Custom Module") : tr("Add New Module")}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModule} className="max-h-[78vh] overflow-y-auto p-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">{tr("Module Name")} *</label>
                  <Input
                    required
                    value={form.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        name: val,
                        ...(!editingKey && !prev.key
                          ? {}
                          : {}),
                      }));
                    }}
                    placeholder="e.g. Loyalty Gift Cards"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">{tr("Arabic Name (Optional)")}</label>
                  <Input
                    dir="rtl"
                    value={form.name_ar}
                    onChange={(e) => setForm((p) => ({ ...p, name_ar: e.target.value }))}
                    placeholder="بطاقات الهدايا"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">{tr("Module Key (Auto if blank)")}</label>
                  <Input
                    disabled={Boolean(editingKey)}
                    value={form.key}
                    onChange={(e) => setForm((p) => ({ ...p, key: e.target.value }))}
                    placeholder="e.g. gift_cards"
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">{tr("Category Group")}</label>
                  <select
                    value={form.group_key}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        group_key: e.target.value as ModuleFormState["group_key"],
                      }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800"
                  >
                    <option value="custom">{tr("Custom")}</option>
                    <option value="commerce">{tr("Commerce")}</option>
                    <option value="operations">{tr("Operations")}</option>
                    <option value="growth">{tr("Growth & AI")}</option>
                  </select>
                </div>
              </div>

              {!editingKey && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">{tr("Parent Module (Optional)")}</label>
                    <select
                      value={form.parent_key}
                      onChange={(e) => setForm((p) => ({ ...p, parent_key: e.target.value }))}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800"
                    >
                      <option value="">{tr("None (Top-Level Module)")}</option>
                      {parentOptions.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.name} ({p.key})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">{tr("Configure Route (Optional)")}</label>
                    <Input
                      value={form.settings_route}
                      onChange={(e) => setForm((p) => ({ ...p, settings_route: e.target.value }))}
                      placeholder="/admin/settings?tab=general"
                      className="font-mono text-xs"
                    />
                  </div>
                </div>
              )}

              {editingKey && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">{tr("Configure Route (Optional)")}</label>
                  <Input
                    value={form.settings_route}
                    onChange={(e) => setForm((p) => ({ ...p, settings_route: e.target.value }))}
                    placeholder="/admin/settings?tab=general"
                    className="font-mono text-xs"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">{tr("Description")}</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder={tr("Short description of what this module controls...")}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-violet-400 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">{tr("Icon")}</label>
                <div className="flex flex-wrap gap-1.5">
                  {ICON_CHOICES.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, icon: ic }))}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border transition cursor-pointer ${
                        form.icon === ic
                          ? "border-violet-600 bg-violet-600 text-white shadow-xs"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                      title={ic}
                    >
                      <ModuleIcon name={ic} className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              </div>

              {!editingKey && (
                <label className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 text-xs font-bold text-emerald-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.activated}
                    onChange={(e) => setForm((p) => ({ ...p, activated: e.target.checked }))}
                    className="h-4 w-4 rounded accent-emerald-600"
                  />
                  {tr("Enable module immediately after creation")}
                </label>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  {tr("Cancel")}
                </Button>
                <Button type="submit" disabled={savingForm}>
                  {savingForm
                    ? tr("Saving...")
                    : editingKey
                    ? tr("Save Changes")
                    : tr("Add Module")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
