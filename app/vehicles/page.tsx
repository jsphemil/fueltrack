"use client";

import Link from "next/link";
import { useState } from "react";

import { MoreIcon, PlusIcon } from "@/components/Icons";
import { Notice, Page, PageHeader } from "@/components/ui";
import VehicleForm from "@/components/VehicleForm";
import { apiRequest } from "@/lib/api";
import { useFuel } from "@/lib/fuel-context";
import { formatKm, formatKmPerL, formatLitres, formatNumber, formatServiceDue } from "@/lib/format";
import type { VehicleSummary } from "@/lib/types";
import { cardClass, iconButtonClass, primaryButtonClass, secondaryButtonClass, smallButtonClass } from "@/lib/ui";

// Less common actions, behind a "..." button. Closes on Escape, on a choice and when focus leaves it.
function MoreMenu({ label, actions }: { label: string; actions: Array<{ text: string; danger?: boolean; onSelect: () => void }> }) {
  return (
    <details
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }}
    >
      <summary aria-label={label} title="More" className={`${iconButtonClass} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        <MoreIcon size={20} />
      </summary>
      <div className="absolute right-0 top-full z-10 mt-1 flex w-40 flex-col rounded-tile border border-border bg-surface p-1.5 shadow-float">
        {actions.map(({ text, danger, onSelect }) => (
          <button
            key={text}
            type="button"
            onClick={(event) => {
              const menu = event.currentTarget.closest("details");
              if (menu) menu.open = false;
              onSelect();
            }}
            className={`min-h-11 rounded-field px-3 text-left text-[15px] font-medium hover:bg-surface-muted ${danger ? "text-danger" : "text-foreground"}`}
          >
            {text}
          </button>
        ))}
      </div>
    </details>
  );
}

function MiniGauge({ vehicle }: { vehicle: VehicleSummary }) {
  const { gauge, rangeScaleKm } = vehicle;
  const onReserve = gauge.status === "on-reserve";
  const fraction = onReserve ? 0.05 : gauge.kmToReserve !== null && rangeScaleKm ? Math.min(1, gauge.kmToReserve / rangeScaleKm) : null;
  // Same level as the gauge on Home (reserve included) when the tank size is known.
  const level = gauge.fillPercent !== null ? gauge.fillPercent / 100 : fraction;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
      {level !== null ? (
        <div className={`h-full rounded-full ${onReserve || (fraction !== null && fraction < 0.15) ? "bg-reserve" : "bg-accent"}`} style={{ width: `${Math.max(4, level * 100)}%` }} />
      ) : null}
    </div>
  );
}

export default function VehiclesPage() {
  const { allVehicles, activeVehicle, setActiveVehicleId, refresh } = useFuel();
  const [mode, setMode] = useState<{ type: "add" } | { type: "edit"; id: string } | null>(null);
  const [error, setError] = useState("");

  async function patch(vehicle: VehicleSummary, body: Record<string, unknown>) {
    const result = await apiRequest(`/api/vehicles/${vehicle.id}`, { method: "PATCH", body });
    if (!result.ok) return setError(result.error);
    setError("");
    await refresh();
  }

  async function remove(vehicle: VehicleSummary) {
    if (!window.confirm(`Delete ${vehicle.name} and all of its entries? This can't be undone.`)) return;
    const result = await apiRequest(`/api/vehicles/${vehicle.id}`, { method: "DELETE" });
    if (!result.ok) return setError(result.error);
    await refresh();
  }

  return (
    <Page>
      <PageHeader
        title="Vehicles"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/documents" className={secondaryButtonClass}>Documents</Link>
            {mode?.type !== "add" ? (
              <button type="button" onClick={() => setMode({ type: "add" })} className={primaryButtonClass}>
                <PlusIcon size={18} /> Add vehicle
              </button>
            ) : null}
          </div>
        }
      />
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {mode?.type === "add" ? (
        <section className={cardClass}>
          <h2 className="mb-4 font-display text-xl font-bold tracking-[-0.01em] text-foreground">New vehicle</h2>
          <VehicleForm
            onSaved={(vehicle) => {
              setActiveVehicleId(vehicle.id);
              setMode(null);
              void refresh();
            }}
            onCancel={() => setMode(null)}
          />
        </section>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {allVehicles.map((vehicle) => {
          const isActive = vehicle.id === activeVehicle?.id;
          if (mode?.type === "edit" && mode.id === vehicle.id) {
            return (
              <section key={vehicle.id} className={cardClass}>
                <h2 className="mb-4 font-display text-xl font-bold tracking-[-0.01em] text-foreground">Edit {vehicle.name}</h2>
                <VehicleForm vehicle={vehicle} onSaved={() => { setMode(null); void refresh(); }} onCancel={() => setMode(null)} />
              </section>
            );
          }
          return (
            <section key={vehicle.id} className={`${cardClass} flex flex-col ${isActive ? "ring-2 ring-primary" : ""} ${vehicle.archived ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-foreground">{vehicle.name}</h2>
                  <p className="text-sm text-muted">{vehicle.kind}{vehicle.archived ? " · Archived" : ""}</p>
                </div>
                <div className="-mr-2 -mt-2 flex shrink-0 items-center gap-1">
                  {isActive ? <span className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Active</span> : null}
                  <MoreMenu
                    label={`More for ${vehicle.name}`}
                    actions={[
                      { text: vehicle.archived ? "Restore" : "Archive", onSelect: () => void patch(vehicle, { archived: !vehicle.archived }) },
                      { text: "Delete", danger: true, onSelect: () => void remove(vehicle) },
                    ]}
                  />
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted">To reserve</span>
                  <span className="tabular font-semibold text-foreground">
                    {vehicle.gauge.status === "on-reserve" ? "On reserve" : vehicle.gauge.kmToReserve !== null ? `≈ ${formatNumber(vehicle.gauge.kmToReserve, 0)} km` : "Learning"}
                    {vehicle.gauge.fillPercent !== null ? <span className="font-medium text-muted"> · ~{vehicle.gauge.fillPercent}% tank</span> : null}
                  </span>
                </div>
                <MiniGauge vehicle={vehicle} />
              </div>

              <dl className="tabular mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-xs text-muted">Mileage</dt><dd className="font-medium text-foreground">{formatKmPerL(vehicle.gauge.efficiency)}</dd></div>
                <div><dt className="text-xs text-muted">Odometer</dt><dd className="font-medium text-foreground">{vehicle.gauge.odometer.estimated ? "≈ " : ""}{formatKm(vehicle.gauge.odometer.odometer)}</dd></div>
                <div><dt className="text-xs text-muted">Tank</dt><dd className="font-medium text-foreground">{vehicle.tankCapacityMl !== null ? formatLitres(vehicle.tankCapacityMl, 1) : "Not set"}</dd></div>
                <div><dt className="text-xs text-muted">Reserve</dt><dd className="font-medium text-foreground">{vehicle.reserveMl !== null ? formatLitres(vehicle.reserveMl, 1) : "Not set"}</dd></div>
              </dl>
              {vehicle.services[0] ? (
                <p className={`tabular mt-3 text-sm ${vehicle.services[0].due ? "font-semibold text-foreground" : "text-muted"}`}>
                  {vehicle.services[0].name}: {formatServiceDue(vehicle.services[0])}
                </p>
              ) : null}

              <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
                {!isActive && !vehicle.archived ? (
                  <button type="button" onClick={() => setActiveVehicleId(vehicle.id)} className={`${primaryButtonClass} ${smallButtonClass}`}>Set active</button>
                ) : null}
                <Link href="/service" onClick={() => setActiveVehicleId(vehicle.id)} className={`${secondaryButtonClass} ${smallButtonClass}`}>Service</Link>
                <button type="button" onClick={() => setMode({ type: "edit", id: vehicle.id })} className={`${secondaryButtonClass} ${smallButtonClass}`}>Edit</button>
              </div>
            </section>
          );
        })}
      </div>
    </Page>
  );
}
