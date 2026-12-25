import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const shadcnButtonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sg-red)]/30 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--sg-red)] text-white shadow-sm shadow-red-600/20 hover:bg-[var(--sg-red-dark)]",
        dark: "bg-slate-900 text-white shadow-sm hover:bg-slate-800",
        outline:
          "border border-slate-200 bg-white/90 text-slate-900 shadow-2xs hover:border-[var(--sg-red)] hover:text-[var(--sg-red)]",
        subtle:
          "border border-red-100 bg-red-50/80 text-[var(--sg-red)] hover:bg-red-100/80",
        ghost: "text-slate-700 hover:bg-slate-100/80 hover:text-slate-950",
      },
      size: {
        sm: "h-9 px-3.5 text-xs",
        md: "h-11 px-5 text-sm",
        lg: "h-12 px-6 text-sm",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  }
);

export interface ShadcnButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof shadcnButtonVariants> {}

const ShadcnButton = React.forwardRef<HTMLButtonElement, ShadcnButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(shadcnButtonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
ShadcnButton.displayName = "ShadcnButton";

export { ShadcnButton, shadcnButtonVariants };
