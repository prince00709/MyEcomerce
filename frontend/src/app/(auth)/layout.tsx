import React from "react";
import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--sg-surface)] flex flex-col">
      <header className="border-b border-[var(--sg-border)] bg-white py-4">
        <div className="sg-container flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="http://localhost/sparegate/public/assets/img/sparegate-logo.png"
              alt="Sparegate Auto Parts"
              className="h-11 w-auto object-contain"
            />
          </Link>
          <Link href="/" className="text-xs font-bold text-[var(--sg-muted)] hover:text-[var(--sg-red)]">
            Back to Storefront
          </Link>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">{children}</main>
    </div>
  );
}
