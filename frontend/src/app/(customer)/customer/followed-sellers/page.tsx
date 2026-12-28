"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  ExternalLink,
  MapPin,
  MessageSquare,
  Package,
  Search,
  Send,
  Star,
  Store,
  UserMinus,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import {
  AdminViewSwitcher,
  AdminWorkspaceModal,
  type WorkspaceViewMode,
} from "@/components/admin/AdminWorkspaceModal";
import { ProductGridSkeleton } from "@/components/skeletons";
import { Badge, EmptyState, Input, Select, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface FollowedShop {
  id: number;
  user_id?: number;
  name: string;
  slug: string;
  logo: string | null;
  rating: number;
  address: string | null;
  verification_status?: boolean;
  products_count?: number;
}

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

export default function CustomerFollowedSellersPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("grid");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "rating">("rating");

  const [msgShop, setMsgShop] = useState<FollowedShop | null>(null);
  const [msgTitle, setMsgTitle] = useState("");
  const [msgBody, setMsgBody] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  const { data: shops = [], isLoading } = useQuery({
    queryKey: ["customer-followed-sellers"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<FollowedShop[]>>("/customer/followed-sellers")).data.data || [],
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = shops.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.address || "").toLowerCase().includes(q)
    );
    return sortBy === "rating"
      ? [...list].sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0))
      : [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [shops, search, sortBy]);

  const verifiedCount = shops.filter((s) => s.verification_status).length;
  const topRatedCount = shops.filter((s) => Number(s.rating || 0) >= 4.5).length;
  const totalCatalog = shops.reduce((sum, s) => sum + Number(s.products_count || 0), 0);

  const handleUnfollow = async (shop: FollowedShop) => {
    const ok = await confirmAction({
      title: tr("Unfollow {name}?", { name: shop.name }),
      text: tr("You will stop seeing this shop in your followed directory."),
      confirmButtonText: tr("Unfollow"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      const r = await apiClient.post(`/customer/followed-sellers/${shop.id}/toggle`);
      await notifySuccess(r.data.message || tr("Unfollowed seller"));
      qc.invalidateQueries({ queryKey: ["customer-followed-sellers"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleStartMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgShop?.user_id) return;
    const ok = await confirmAction({
      title: tr("Send message to {name}?", { name: msgShop.name }),
      text: msgTitle,
      confirmButtonText: tr("Send Message"),
      icon: "question",
    });
    if (!ok) return;
    setSendingMsg(true);
    try {
      const r = await apiClient.post<ApiResponse<{ id?: number }>>("/customer/conversations", {
        receiver_id: msgShop.user_id,
        title: msgTitle,
        message: msgBody,
      });
      await notifySuccess(tr("Message sent to {name}", { name: msgShop.name }));
      setMsgShop(null);
      setMsgTitle("");
      setMsgBody("");
      qc.invalidateQueries({ queryKey: ["customer-conversations"] });
      if (r.data?.data?.id) {
        router.push(`/customer/conversations/${r.data.data.id}`);
      }
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSendingMsg(false);
    }
  };

  if (isLoading) return <ProductGridSkeleton count={4} />;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Followed Shops")}
        subtitle={tr("Quick access to your favorite storefront vendors, exclusive drops, and direct chat.")}
        badge={`${shops.length} ${tr("Shops")}`}
        actions={
          <Link
            href="/sellers"
            className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-black active:scale-[0.98]"
          >
            <Store className="h-3.5 w-3.5" /> {tr("Discover Sellers")}
          </Link>
        }
      />

      <StatStrip
        items={[
          { label: tr("Followed Shops"), value: shops.length },
          { label: tr("Verified Vendors"), value: verifiedCount, tone: "success" },
          { label: tr("Top Rated (4.5★+)"), value: topRatedCount, tone: "warning" },
          { label: tr("Combined Products"), value: totalCatalog },
        ]}
      />

      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[210px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Search shops by name or city...")}
              className={`ps-9 ${fieldCls}`}
            />
          </div>
          <Select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "name" | "rating")}
            className={`h-9 w-auto min-w-[140px] text-xs font-bold ${fieldCls}`}
          >
            <option value="rating">{tr("Highest Rated")}</option>
            <option value="name">{tr("Name (A–Z)")}</option>
          </Select>
        </div>
        <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban={false} />
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12">
          <EmptyState
            icon={<Store className="h-10 w-10" />}
            title={tr("You are not following any shops yet")}
            description={tr("Follow verified storefronts to keep their catalogs and deals one tap away.")}
            action={
              <Link href="/sellers" className="admin-accent-btn inline-flex rounded-xl px-4 py-2 text-xs font-black">
                {tr("Explore Verified Vendors")}
              </Link>
            }
          />
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => (
            <div
              key={s.id}
              className="admin-card flex flex-col justify-between rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 transition hover:border-[var(--admin-accent-border)]"
            >
              <div>
                <div className="flex items-start gap-3.5">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1.5">
                    {s.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.logo} alt={s.name} className="h-full w-full object-contain" />
                    ) : (
                      <Store className="h-6 w-6 text-[var(--admin-muted)]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/shop/${s.slug}`}
                        className="truncate text-sm font-black text-[var(--admin-ink)] hover:underline"
                      >
                        {s.name}
                      </Link>
                      {s.verification_status && (
                        <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                      )}
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[var(--admin-muted)]">
                      <MapPin className="h-3 w-3 shrink-0" />
                      {s.address || tr("Verified Online Storefront")}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-amber-600">
                        <Star className="h-3 w-3 fill-current" />
                        {Number(s.rating || 0) > 0 ? Number(s.rating).toFixed(1) : tr("New")}
                      </span>
                      {typeof s.products_count === "number" && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-muted)]">
                          <Package className="h-3 w-3" /> {s.products_count} {tr("Products")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2 border-t border-[var(--admin-line)] pt-3.5">
                <Link
                  href={`/shop/${s.slug}`}
                  className="admin-accent-btn inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-black active:scale-[0.98]"
                >
                  {tr("Visit Shop")} <ExternalLink className="h-3 w-3" />
                </Link>
                {s.user_id && (
                  <button
                    type="button"
                    onClick={() => {
                      setMsgShop(s);
                      setMsgTitle(tr("Inquiry for {shop}", { shop: s.name }));
                      setMsgBody("");
                    }}
                    title={tr("Message Seller")}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] cursor-pointer"
                  >
                    <MessageSquare className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleUnfollow(s)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] text-[var(--admin-danger)] cursor-pointer"
                  title={tr("Unfollow")}
                >
                  <UserMinus className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tr("Shop")}</th>
                <th className="px-4 py-3 text-start">{tr("Rating")}</th>
                <th className="px-4 py-3 text-start">{tr("Catalog")}</th>
                <th className="px-4 py-3 text-end">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((s) => (
                <tr key={s.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]">
                        {s.logo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={s.logo} alt={s.name} className="h-full w-full object-contain" />
                        ) : (
                          <Store className="h-4 w-4 text-[var(--admin-muted)]" />
                        )}
                      </div>
                      <div>
                        <Link href={`/shop/${s.slug}`} className="font-black text-[var(--admin-ink)] hover:underline">
                          {s.name}
                        </Link>
                        <p className="text-[11px] text-[var(--admin-muted)]">{s.address || "—"}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-black text-amber-500">
                    ★ {Number(s.rating || 0).toFixed(1)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone="default">{s.products_count ?? 0} {tr("items")}</Badge>
                  </td>
                  <td className="px-4 py-3 text-end">
                    <div className="inline-flex items-center gap-1.5">
                      <Link href={`/shop/${s.slug}`} className="admin-accent-btn rounded-xl px-3 py-1.5 text-[11px] font-black">
                        {tr("Visit")}
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleUnfollow(s)}
                        className="rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-1.5 text-[var(--admin-danger)] cursor-pointer"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminWorkspaceModal
        open={Boolean(msgShop)}
        onClose={() => setMsgShop(null)}
        title={msgShop ? tr("Message {shop}", { shop: msgShop.name }) : tr("Message Seller")}
        subtitle={tr("Start a direct conversation thread with this storefront.")}
        maxWidth="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setMsgShop(null)}
              className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-4 py-2 text-xs font-bold text-[var(--admin-ink)] cursor-pointer"
            >
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              form="seller-dm-form"
              disabled={sendingMsg}
              className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-black cursor-pointer disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" /> {sendingMsg ? tr("Sending...") : tr("Send Message")}
            </button>
          </>
        }
      >
        <form id="seller-dm-form" onSubmit={handleStartMessage} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Subject *")}</label>
            <Input required value={msgTitle} onChange={(e) => setMsgTitle(e.target.value)} className={fieldCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Message *")}</label>
            <Textarea
              required
              rows={4}
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
              placeholder={tr("Ask about product availability, bulk pricing, or shipping times...")}
              className={fieldCls}
            />
          </div>
        </form>
      </AdminWorkspaceModal>
    </div>
  );
}
