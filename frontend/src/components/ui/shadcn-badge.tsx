import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold tracking-wide transition-colors",
  {
    variants: {
      variant: {
        default: "border-red-200/80 bg-red-50 text-[var(--sg-red)]",
        secondary: "border-slate-200 bg-slate-100/90 text-slate-700",
        success: "border-emerald-200 bg-emerald-50 text-emerald-700",
        warning: "border-amber-200 bg-amber-50 text-amber-800",
        outline: "border-slate-200 bg-white/80 text-slate-700",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface ShadcnBadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function ShadcnBadge({ className, variant, ...props }: ShadcnBadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { ShadcnBadge, badgeVariants };
