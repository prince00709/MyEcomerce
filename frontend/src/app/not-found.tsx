import React from "react";
import Link from "next/link";
import { Search, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { tr } from "@/lib/i18n";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[75vh] items-center justify-center bg-[var(--sg-surface)] p-6">
      <div className="max-w-md rounded-2xl border border-[var(--sg-border)] bg-white p-8 text-center shadow-sm">
        <div className="text-5xl font-black text-[var(--sg-red)]">404</div>
        <h1 className="mt-3 text-xl font-black text-[var(--sg-black)]">{tr("Page Not Found")}</h1>
        <p className="mt-2 text-sm text-[var(--sg-muted)]">
          {tr("The spare part, category, or page you requested could not be found.")}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/">
            <Button>
              <ArrowLeft className="h-4 w-4" />
              {tr("Return Home")}</Button>
          </Link>
          <Link href="/search">
            <Button variant="outline">
              <Search className="h-4 w-4" />
              {tr("Search Parts")}</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
