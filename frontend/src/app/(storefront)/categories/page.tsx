"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { CategorySkeleton } from "@/components/skeletons";
import type { ApiResponse, CategoryItem } from "@/types";

export default function CategoriesPage() {
  const { isArabic } = useApp();
  const { data: categories = [], isLoading } = useQuery({
    queryKey: ["all-categories"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<CategoryItem[]>>("/categories");
      return r.data.data || [];
    },
  });

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container">
        <h1 className="mb-2 text-2xl font-extrabold text-[var(--sg-black)]">
          {isArabic ? "جميع أقسام قطع الغيار" : "All Auto Parts Categories"}
        </h1>
        <p className="mb-7 text-sm text-[var(--sg-muted)]">
          {isArabic ? "تصفح كافة الأقسام الرئيسية والفرعية للقطع الأصلية والبديلة." : "Browse top-level and nested OEM & aftermarket auto parts categories."}
        </p>

        {isLoading ? (
          <CategorySkeleton count={8} />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {categories.map((cat) => (
              <div key={cat.id} className="rounded-xl border border-[var(--sg-border)] bg-white p-5">
                <Link href={`/category/${cat.slug}`} className="flex items-center gap-3 group">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cat.banner || cat.icon || "http://localhost/ecommerceNext/public/assets/img/placeholder.jpg"}
                    alt={cat.name}
                    className="h-14 w-14 rounded-lg object-cover bg-[var(--sg-surface)]"
                  />
                  <div>
                    <h2 className="text-base font-extrabold text-[var(--sg-ink)] group-hover:text-[var(--sg-red)]">
                      {cat.name}
                    </h2>
                    <span className="text-xs text-[var(--sg-muted)]">
                      {cat.children?.length || 0} {isArabic ? "قسم فرعي" : "subcategories"}
                    </span>
                  </div>
                </Link>

                {cat.children && cat.children.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[var(--sg-border)] pt-3">
                    {cat.children.map((sub) => (
                      <Link
                        key={sub.id}
                        href={`/category/${sub.slug}`}
                        className="rounded-full bg-[var(--sg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--sg-ink-2)] hover:bg-[var(--sg-red)] hover:text-white transition"
                      >
                        {sub.name}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
