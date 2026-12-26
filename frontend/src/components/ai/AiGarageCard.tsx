"use client";

import React from "react";
import Link from "next/link";
import { CalendarCheck, Clock, ExternalLink, MapPin, MessageCircle, Phone, Star, Wrench } from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import type { AiGroundedGarage } from "@/types/ai";
import { tr } from "@/lib/i18n";
import { localizePair } from "@/lib/i18n";

export function AiGarageCard({ garage, lang = "en" }: { garage: AiGroundedGarage; lang?: string }) {
  const { isArabic } = useApp();
  const isAr = lang === "ar" || isArabic;

  const hoursSummary = Object.entries(garage.operating_hours || {})
    .slice(0, 2)
    .map(([k, v]) => `${k}: ${v}`)
    .join(" | ");

  return (
    <div className="rounded-xl border border-[#E2E5EC] bg-white p-3.5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link
            href={garage.actions.view_garage_url}
            className="text-xs font-bold text-[#111111] hover:text-[#E31824]"
          >
            {garage.name}
          </Link>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#666D7A]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              {garage.city}
              {garage.district ? `, ${garage.district}` : ""}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
              <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
              {garage.rating.toFixed(1)} ({garage.reviews_count})
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {garage.accepts_home_service && (
            <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
              {tr("Home Service")}
            </span>
          )}
          {garage.accepts_walkins && (
            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#3F444E]">
              {tr("Walk-ins")}
            </span>
          )}
        </div>
      </div>

      {hoursSummary && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#666D7A]">
          <Clock className="h-3 w-3 shrink-0" />
          <span className="truncate">{hoursSummary}</span>
        </div>
      )}

      {garage.services && garage.services.length > 0 && (
        <div className="mt-2 space-y-1 rounded-lg bg-[#F5F6F8] p-2 text-[11px]">
          {garage.services.slice(0, 3).map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-2">
              <span className="truncate font-medium text-[#181A1F]">{localizePair(s.title_en, s.title_ar, (s as unknown as Record<string, unknown> | null | undefined)?.["title_bd"])}</span>
              <span className="shrink-0 font-bold text-[#111111]">{s.price_formatted}</span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#F0F2F6] pt-2.5">
        <Link
          href={garage.actions.book_appointment_url}
          className="inline-flex items-center gap-1 rounded-lg bg-[#E31824] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#B9121C]"
        >
          <CalendarCheck className="h-3 w-3" />
          {tr("Book Appointment")}
        </Link>

        <Link
          href={garage.actions.view_garage_url}
          className="inline-flex items-center gap-1 rounded-lg bg-[#111111] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2a2e37]"
        >
          <ExternalLink className="h-3 w-3" />
          {tr("View Garage")}
        </Link>

        <Link
          href={garage.actions.request_service_url}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#181A1F] hover:bg-[#F5F6F8]"
        >
          <Wrench className="h-3 w-3" />
          {tr("Request Service")}
        </Link>

        {garage.actions.phone && (
          <a
            href={`tel:${garage.actions.phone}`}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#181A1F] hover:bg-[#F5F6F8]"
          >
            <Phone className="h-3 w-3" />
            {tr("Contact")}
          </a>
        )}

        {garage.actions.whatsapp_url && (
          <a
            href={garage.actions.whatsapp_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-600 hover:text-white"
          >
            <MessageCircle className="h-3 w-3" />
            WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}
