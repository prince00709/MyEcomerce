"use client";

import React from "react";
import Skeleton from "react-loading-skeleton";

export function HeaderSkeleton() {
  return (
    <header className="border-b border-[var(--sg-border)] bg-white">
      <div className="h-9 bg-[#111111]" />
      <div className="sg-container flex h-[76px] items-center justify-between gap-4">
        <Skeleton width={160} height={42} borderRadius={8} />
        <div className="hidden flex-1 max-w-xl md:block">
          <Skeleton height={44} borderRadius={10} />
        </div>
        <div className="flex items-center gap-3">
          <Skeleton width={38} height={38} circle />
          <Skeleton width={38} height={38} circle />
          <Skeleton width={96} height={38} borderRadius={8} />
        </div>
      </div>
    </header>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--sg-border)] bg-white p-3">
      <Skeleton height={190} borderRadius={10} />
      <div className="mt-3 space-y-2">
        <div className="flex justify-between">
          <Skeleton width={70} height={14} />
          <Skeleton width={85} height={14} />
        </div>
        <Skeleton count={2} height={16} />
        <Skeleton width={90} height={14} />
        <div className="pt-2">
          <Skeleton width={110} height={22} />
        </div>
        <Skeleton height={40} borderRadius={8} />
      </div>
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, idx) => (
        <ProductCardSkeleton key={idx} />
      ))}
    </div>
  );
}

export function CategorySkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="overflow-hidden rounded-xl border border-[var(--sg-border)] bg-white">
          <Skeleton height={130} />
          <div className="p-3.5">
            <Skeleton width="75%" height={18} />
            <Skeleton width="45%" height={13} className="mt-1" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function HomepageSkeleton() {
  return (
    <div className="space-y-12 pb-16">
      <div className="bg-[#111111] py-16">
        <div className="sg-container grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <Skeleton width={200} height={28} baseColor="#262930" highlightColor="#323640" />
            <Skeleton height={52} count={2} baseColor="#262930" highlightColor="#323640" />
            <Skeleton height={20} count={2} width="85%" baseColor="#262930" highlightColor="#323640" />
            <div className="flex gap-3 pt-2">
              <Skeleton width={160} height={48} borderRadius={10} baseColor="#262930" highlightColor="#323640" />
              <Skeleton width={160} height={48} borderRadius={10} baseColor="#262930" highlightColor="#323640" />
            </div>
          </div>
          <div className="lg:col-span-5">
            <Skeleton height={290} borderRadius={16} baseColor="#1d2026" highlightColor="#2a2e38" />
          </div>
        </div>
      </div>
      <div className="sg-container">
        <Skeleton height={130} borderRadius={16} />
      </div>
      <div className="sg-container space-y-5">
        <Skeleton width={260} height={30} />
        <CategorySkeleton count={8} />
      </div>
      <div className="sg-container space-y-5">
        <Skeleton width={260} height={30} />
        <ProductGridSkeleton count={8} />
      </div>
    </div>
  );
}

export function ProductDetailsSkeleton() {
  return (
    <div className="sg-container py-8">
      <Skeleton width={280} height={16} className="mb-6" />
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-6">
          <Skeleton height={430} borderRadius={16} />
          <div className="grid grid-cols-5 gap-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} height={72} borderRadius={8} />
            ))}
          </div>
        </div>
        <div className="space-y-4 lg:col-span-6">
          <Skeleton width={140} height={24} />
          <Skeleton height={34} count={2} />
          <Skeleton width={190} height={32} />
          <Skeleton height={90} borderRadius={12} />
          <div className="flex gap-3 pt-2">
            <Skeleton width={140} height={48} borderRadius={10} />
            <Skeleton height={48} borderRadius={10} containerClassName="flex-1" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--sg-border)] bg-white">
      <div className="border-b border-[var(--sg-border)] bg-[var(--sg-surface)] p-4">
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} height={16} />
          ))}
        </div>
      </div>
      <div className="divide-y divide-[var(--sg-border)]">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="grid gap-4 p-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: cols }).map((_, c) => (
              <Skeleton key={c} height={16} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartSkeleton({ height = 280 }: { height?: number }) {
  return (
    <div className="rounded-xl border border-[var(--sg-border)] bg-white p-5">
      <Skeleton width={180} height={20} className="mb-4" />
      <Skeleton height={height} borderRadius={10} />
    </div>
  );
}

export function CustomerDashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-[var(--sg-border)] bg-white p-5">
            <Skeleton width={90} height={14} />
            <Skeleton width={70} height={32} className="mt-2" />
          </div>
        ))}
      </div>
      <TableSkeleton rows={5} cols={5} />
    </div>
  );
}

export function SellerDashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-[var(--sg-border)] bg-white p-5">
            <Skeleton width={110} height={14} />
            <Skeleton width={85} height={32} className="mt-2" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ChartSkeleton />
        </div>
        <div className="lg:col-span-5">
          <TableSkeleton rows={5} cols={3} />
        </div>
      </div>
    </div>
  );
}

export function AdminDashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-[var(--sg-border)] bg-white p-4">
            <Skeleton width={85} height={13} />
            <Skeleton width={65} height={28} className="mt-2" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ChartSkeleton height={300} />
        </div>
        <div className="lg:col-span-4">
          <ChartSkeleton height={300} />
        </div>
      </div>
      <TableSkeleton rows={6} cols={6} />
    </div>
  );
}

export function OrderListSkeleton() {
  return <TableSkeleton rows={7} cols={6} />;
}

export function OrderDetailsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[var(--sg-border)] bg-white p-6">
        <Skeleton width={220} height={26} />
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <Skeleton height={80} borderRadius={10} />
          <Skeleton height={80} borderRadius={10} />
          <Skeleton height={80} borderRadius={10} />
        </div>
      </div>
      <TableSkeleton rows={4} cols={5} />
    </div>
  );
}

export function CheckoutSkeleton() {
  return (
    <div className="sg-container py-8">
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <Skeleton height={220} borderRadius={14} />
          <Skeleton height={180} borderRadius={14} />
        </div>
        <div className="lg:col-span-4">
          <Skeleton height={340} borderRadius={14} />
        </div>
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="rounded-xl border border-[var(--sg-border)] bg-white p-6 space-y-5">
      <div className="flex items-center gap-4">
        <Skeleton circle width={72} height={72} />
        <div className="space-y-2">
          <Skeleton width={180} height={22} />
          <Skeleton width={220} height={14} />
        </div>
      </div>
      <FormSkeleton fields={6} />
    </div>
  );
}

export function FormSkeleton({ fields = 6 }: { fields?: number }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton width={120} height={14} />
          <Skeleton height={44} borderRadius={8} />
        </div>
      ))}
    </div>
  );
}
