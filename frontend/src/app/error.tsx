"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { tr } from "@/lib/i18n";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-[var(--sg-surface)] p-6">
      <div className="max-w-md rounded-2xl border border-[var(--sg-border)] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-[var(--sg-red)]">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-black text-[var(--sg-black)]">{tr("Something went wrong")}</h1>
        <p className="mt-2 text-xs text-[var(--sg-muted)]">
          {error.message || tr("An unexpected error occurred while loading this page.")}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button type="button" onClick={reset}>
            <RefreshCw className="h-4 w-4" />
            {tr("Try Again")}</Button>
          <Link href="/">
            <Button type="button" variant="outline">{tr("Back to Home")}</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
