"use client";

import React, { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Button, Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import type { FitmentRow, VehicleMakeMeta } from "./types";
import { tr } from "@/lib/i18n";

interface ModelOption {
  id: number;
  name: string;
}

interface YearRangeOption {
  id: number;
  label: string;
}

interface EngineOption {
  id: number;
  name: string;
}

function FitmentRowItem({
  row,
  makes,
  canRemove,
  onChange,
  onRemove,
}: {
  row: FitmentRow;
  makes: VehicleMakeMeta[];
  canRemove: boolean;
  onChange: (next: FitmentRow) => void;
  onRemove: () => void;
}) {
  const [models, setModels] = useState<ModelOption[]>([]);
  const [years, setYears] = useState<YearRangeOption[]>([]);
  const [engines, setEngines] = useState<EngineOption[]>([]);

  useEffect(() => {
    if (!row.vehicle_make_id) {
      setModels([]);
      return;
    }
    let active = true;
    apiClient
      .get<ApiResponse<ModelOption[]>>(`/vehicles/makes/${row.vehicle_make_id}/models`)
      .then((res) => {
        if (active) setModels(res.data.data || []);
      })
      .catch(() => {
        if (active) setModels([]);
      });
    return () => {
      active = false;
    };
  }, [row.vehicle_make_id]);

  useEffect(() => {
    if (!row.vehicle_model_id) {
      setYears([]);
      setEngines([]);
      return;
    }
    let active = true;
    Promise.all([
      apiClient.get<ApiResponse<{ ranges: YearRangeOption[] }>>(
        `/vehicles/models/${row.vehicle_model_id}/years`
      ),
      apiClient.get<ApiResponse<EngineOption[]>>(
        `/vehicles/models/${row.vehicle_model_id}/engines`
      ),
    ])
      .then(([yRes, eRes]) => {
        if (!active) return;
        setYears(yRes.data.data?.ranges || []);
        setEngines(eRes.data.data || []);
      })
      .catch(() => {
        if (!active) return;
        setYears([]);
        setEngines([]);
      });
    return () => {
      active = false;
    };
  }, [row.vehicle_model_id]);

  return (
    <div className="rounded-xl border border-[var(--sg-border)] bg-slate-50/50 p-3">
      <div className="grid gap-3 sm:grid-cols-12">
        <div className="sm:col-span-3">
          <label className="mb-1 block text-xs font-semibold text-slate-600">{tr("Make")}</label>
          <Select
            value={row.vehicle_make_id}
            onChange={(e) =>
              onChange({
                ...row,
                vehicle_make_id: e.target.value,
                vehicle_model_id: "",
                vehicle_year_id: "",
                vehicle_engine_id: "",
              })
            }
            className="h-10 text-xs"
          >
            <option value="">{tr("Select")}</option>
            {makes.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="sm:col-span-3">
          <label className="mb-1 block text-xs font-semibold text-slate-600">{tr("Model")}</label>
          <Select
            value={row.vehicle_model_id}
            disabled={!row.vehicle_make_id}
            onChange={(e) =>
              onChange({
                ...row,
                vehicle_model_id: e.target.value,
                vehicle_year_id: "",
                vehicle_engine_id: "",
              })
            }
            className="h-10 text-xs disabled:opacity-60"
          >
            <option value="">{tr("Select")}</option>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-slate-600">{tr("Year Range")}</label>
          <Select
            value={row.vehicle_year_id}
            disabled={!row.vehicle_model_id}
            onChange={(e) => onChange({ ...row, vehicle_year_id: e.target.value })}
            className="h-10 text-xs disabled:opacity-60"
          >
            <option value="">{tr("Any")}</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="sm:col-span-3">
          <label className="mb-1 block text-xs font-semibold text-slate-600">{tr("Engine")}</label>
          <Select
            value={row.vehicle_engine_id}
            disabled={!row.vehicle_model_id}
            onChange={(e) => onChange({ ...row, vehicle_engine_id: e.target.value })}
            className="h-10 text-xs disabled:opacity-60"
          >
            <option value="">{tr("Any")}</option>
            {engines.map((eng) => (
              <option key={eng.id} value={eng.id}>
                {eng.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex items-end justify-end sm:col-span-1">
          <button
            type="button"
            disabled={!canRemove}
            onClick={onRemove}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-40 cursor-pointer"
            title={tr("Remove fitment")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

interface VehicleFitmentEditorProps {
  makes: VehicleMakeMeta[];
  fitments: FitmentRow[];
  onChange: (fitments: FitmentRow[]) => void;
}

export function VehicleFitmentEditor({
  makes,
  fitments,
  onChange,
}: VehicleFitmentEditorProps) {
  const addRow = () => {
    onChange([
      ...fitments,
      {
        key: `fit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        vehicle_make_id: "",
        vehicle_model_id: "",
        vehicle_year_id: "",
        vehicle_engine_id: "",
      },
    ]);
  };

  return (
    <div className="space-y-3">
      {fitments.map((row, idx) => (
        <FitmentRowItem
          key={row.key}
          row={row}
          makes={makes}
          canRemove={fitments.length > 1}
          onChange={(next) => {
            const copy = [...fitments];
            copy[idx] = next;
            onChange(copy);
          }}
          onRemove={() => {
            if (fitments.length <= 1) return;
            onChange(fitments.filter((_, i) => i !== idx));
          }}
        />
      ))}

      <Button type="button" variant="outline" size="sm" onClick={addRow}>
        <Plus className="h-3.5 w-3.5" /> {tr("Add Fitment")}</Button>
    </div>
  );
}
