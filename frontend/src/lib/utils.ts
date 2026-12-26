import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { currentLocale, tr } from "@/lib/i18n";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function toArabicDigits(input: string | number, isArabic: boolean): string {
  const str = String(input);
  if (!isArabic && currentLocale() === "bd") {
    return str.replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
  }
  if (!isArabic) return str;
  const map: Record<string, string> = {
    "0": "٠",
    "1": "١",
    "2": "٢",
    "3": "٣",
    "4": "٤",
    "5": "٥",
    "6": "٦",
    "7": "٧",
    "8": "٨",
    "9": "٩",
  };
  return str.replace(/[0-9]/g, (d) => map[d] || d);
}

export function formatStatusLabel(status: string | null | undefined): string {
  if (!status) return tr("Pending");
  return tr(status
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase()));
}

export function getStatusBadgeClass(status: string | null | undefined): string {
  switch ((status || "").toLowerCase()) {
    case "delivered":
    case "paid":
    case "approved":
    case "completed":
    case "quoted":
    case "active":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "confirmed":
    case "picked_up":
    case "on_the_way":
    case "reviewed":
    case "processing":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "cancelled":
    case "rejected":
    case "unpaid":
    case "failed":
      return "bg-red-50 text-red-700 border-red-200";
    default:
      return "bg-amber-50 text-amber-800 border-amber-200";
  }
}
