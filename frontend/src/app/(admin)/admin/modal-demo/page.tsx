"use client";

import React, { useRef, useState } from "react";
import { OriginModal } from "@/components/admin/modal/OriginModal";
import { tr } from "@/lib/i18n";

type DemoKind = "view" | "form" | "drawer" | "stack" | "gone" | null;

export default function ModalDemoPage() {
  const [kind, setKind] = useState<DemoKind>(null);
  const [stackOpen, setStackOpen] = useState(false);
  const [rowVisible, setRowVisible] = useState(true);
  const [note, setNote] = useState("Sparegate brake pad set");
  const originRef = useRef<HTMLElement | null>(null);
  const stackOriginRef = useRef<HTMLElement | null>(null);

  const openFrom = (next: DemoKind, event: React.MouseEvent<HTMLElement>) => {
    originRef.current = event.currentTarget;
    setKind(next);
  };

  const close = () => {
    setStackOpen(false);
    setKind(null);
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#E31824]">{tr("Demo only")}</p>
        <h1 className="mt-1 text-xl font-black text-slate-950">{tr("Modal motion demo")}</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          {tr("Center modals grow out of the clicked button and spring back into it. The drawer uses a full iOS slide: it comes in from the edge and leaves the same way. While open, the modal stays in place. Edges and corners stretch toward the pointer. Inner inputs and cards stretch too.")}</p>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-extrabold text-slate-900">{tr("Open from different corners")}</h2>
          <div className="mt-4 flex min-h-44 flex-col justify-between">
            <div className="flex justify-between">
              <button type="button" onClick={(event) => openFrom("view", event)} className="rounded-xl bg-slate-950 px-3 py-2 text-xs font-bold text-white">
                {tr("View from left")}</button>
              <button type="button" onClick={(event) => openFrom("form", event)} className="rounded-xl bg-[#E31824] px-3 py-2 text-xs font-bold text-white">
                {tr("Edit from right")}</button>
            </div>
            <div className="flex justify-between">
              <button type="button" onClick={(event) => openFrom("drawer", event)} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700">
                {tr("Drawer from left")}</button>
              <button type="button" onClick={(event) => openFrom("stack", event)} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700">
                {tr("Stacked modal")}</button>
            </div>
          </div>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-extrabold text-slate-900">{tr("Close after the trigger is gone")}</h2>
          <p className="mt-1 text-xs text-slate-500">{tr("Open the row, delete it inside the modal, then close. The modal fades at the center because the button is gone.")}</p>
          <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 px-3 py-3">
            <span className="text-sm font-bold text-slate-800">{rowVisible ? tr("Brake pad row") : tr("Row deleted")}</span>
            {!rowVisible && kind !== "gone" && (
              <button type="button" onClick={() => setRowVisible(true)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700">
                {tr("Restore row")}</button>
            )}
            {rowVisible ? (
              <button type="button" onClick={(event) => openFrom("gone", event)} className="rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-bold text-white">
                {tr("View row")}</button>
            ) : (
              <span className="text-xs font-bold text-slate-400">{tr("Trigger removed")}</span>
            )}
          </div>
        </article>
      </section>

      <OriginModal open={kind === "view" || kind === "gone"} origin={originRef.current} onClose={close} labelledBy="demo-view-title">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h3 id="demo-view-title" className="text-base font-extrabold text-slate-950">{tr("Homepage preview")}</h3>
              <p className="mt-1 text-xs text-slate-500">{tr("This panel flew out of the button you clicked.")}</p>
            </div>
            <button type="button" onClick={close} className="rounded-lg px-2 py-1 text-sm font-bold text-slate-500 hover:bg-slate-100" aria-label={tr("Close")}>
              X
            </button>
          </div>
          <div className="space-y-3 px-5 py-4 text-sm text-slate-600">
            <div data-modal-stretch="" className="admin-card rounded-2xl border border-slate-200 px-4 py-3">
              <p className="text-xs font-extrabold text-slate-900">{tr("Preview card")}</p>
              <p className="mt-1">{tr("Move the pointer over this card. It stretches. The modal shell stays still.")}</p>
            </div>
            {kind === "gone" && (
              <button
                type="button"
                onClick={() => setRowVisible(false)}
                className="rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700"
              >
                {tr("Delete this row")}</button>
            )}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
            <button type="button" onClick={close} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700">
              {tr("Cancel")}</button>
            <button type="button" onClick={close} className="rounded-xl bg-[#E31824] px-3 py-2 text-xs font-bold text-white">
              {tr("Save")}</button>
          </div>
        </div>
      </OriginModal>

      <OriginModal open={kind === "form"} origin={originRef.current} onClose={close} labelledBy="demo-form-title">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h3 id="demo-form-title" className="text-base font-extrabold text-slate-950">{tr("Edit product note")}</h3>
              <p className="mt-1 text-xs text-slate-500">{tr("The field and the inner card stretch. The modal shell stays still.")}</p>
            </div>
            <button type="button" onClick={close} className="rounded-lg px-2 py-1 text-sm font-bold text-slate-500 hover:bg-slate-100" aria-label={tr("Close")}>
              X
            </button>
          </div>
          <div className="space-y-3 px-5 py-4">
            <div data-modal-stretch="" className="admin-card rounded-2xl border border-slate-200 px-4 py-3">
              <p className="text-xs font-extrabold text-slate-900">{tr("Note card")}</p>
              <p className="mt-1 text-xs text-slate-500">{tr("This card follows the pointer.")}</p>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              {tr("Note")}<input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-slate-400"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
            <button type="button" onClick={close} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700">
              {tr("Cancel")}</button>
            <button type="button" onClick={close} className="rounded-xl bg-[#E31824] px-3 py-2 text-xs font-bold text-white">
              {tr("Save")}</button>
          </div>
        </div>
      </OriginModal>

      <OriginModal open={kind === "drawer"} origin={originRef.current} onClose={close} labelledBy="demo-drawer-title" variant="right">
        <div className="flex h-full flex-col rounded-s-[28px] border-s border-slate-200 bg-white shadow-2xl">
          <div className="flex justify-center pt-3">
            <span className="h-1.5 w-10 rounded-full bg-slate-300" />
          </div>
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h3 id="demo-drawer-title" className="text-base font-extrabold text-slate-950">{tr("Customer drawer")}</h3>
              <p className="mt-1 text-xs text-slate-500">{tr("iOS slide from the edge, then back out the same edge.")}</p>
            </div>
            <button type="button" onClick={close} className="rounded-lg px-2 py-1 text-sm font-bold text-slate-500 hover:bg-slate-100" aria-label={tr("Close")}>
              X
            </button>
          </div>
          <div className="flex-1 space-y-3 px-5 py-4 text-sm text-slate-600">
            <div data-modal-stretch="" className="admin-card rounded-2xl border border-slate-200 px-4 py-3">
              <p className="text-xs font-extrabold text-slate-900">{tr("Customer card")}</p>
              <p className="mt-1">{tr("The drawer shell stays docked. This card stretches with the pointer.")}</p>
            </div>
          </div>
          <div className="border-t border-slate-100 px-5 py-3">
            <button type="button" onClick={close} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700">
              {tr("Cancel")}</button>
          </div>
        </div>
      </OriginModal>

      <OriginModal open={kind === "stack"} origin={originRef.current} onClose={close} labelledBy="demo-stack-title">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h3 id="demo-stack-title" className="text-base font-extrabold text-slate-950">{tr("Account details")}</h3>
              <p className="mt-1 text-xs text-slate-500">{tr("Open the second modal from the button inside this one.")}</p>
            </div>
            <button type="button" onClick={close} className="rounded-lg px-2 py-1 text-sm font-bold text-slate-500 hover:bg-slate-100" aria-label={tr("Close")}>
              X
            </button>
          </div>
          <div className="space-y-3 px-5 py-4">
            <div data-modal-stretch="" className="admin-card rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-600">
              <p className="text-xs font-extrabold text-slate-900">{tr("Account card")}</p>
              <p className="mt-1">{tr("Inner cards stretch. The modal shell does not move.")}</p>
            </div>
            <button
              type="button"
              onClick={(event) => {
                stackOriginRef.current = event.currentTarget;
                setStackOpen(true);
              }}
              className="rounded-xl bg-slate-950 px-3 py-2 text-xs font-bold text-white"
            >
              {tr("Open confirm")}</button>
          </div>
        </div>
      </OriginModal>

      <OriginModal open={stackOpen} origin={stackOriginRef.current} onClose={() => setStackOpen(false)} labelledBy="demo-confirm-title">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="px-5 py-4">
            <h3 id="demo-confirm-title" className="text-base font-extrabold text-slate-950">{tr("Confirm change?")}</h3>
            <p className="mt-1 text-xs text-slate-500">{tr("This second modal returns to the button inside the first modal.")}</p>
            <div data-modal-stretch="" className="admin-card mt-3 rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-600">
              {tr("Confirm card stretches with the pointer.")}</div>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
            <button type="button" onClick={() => setStackOpen(false)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700">
              {tr("Cancel")}</button>
            <button type="button" onClick={() => setStackOpen(false)} className="rounded-xl bg-[#E31824] px-3 py-2 text-xs font-bold text-white">
              {tr("Confirm")}</button>
          </div>
        </div>
      </OriginModal>
    </div>
  );
}
