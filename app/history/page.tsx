"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import { AlertIcon, FuelIcon, OdometerIcon, PencilIcon, ReserveIcon, TrashIcon } from "@/components/Icons";
import { Notice, Page, PageHeader, SyncStatus, VehicleChips } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { useFuel } from "@/lib/fuel-context";
import { formatDateTime, formatKm, formatKmPerL, formatLitres, formatMoney, toInputNumber } from "@/lib/format";
import type { FuelEvent, TimelineCycle } from "@/lib/types";
import { cardClass, errorTextClass, iconButtonClass, inputClass, mutedTextClass, primaryButtonClass, secondaryButtonClass, tagClass } from "@/lib/ui";
import { STARTING_POINT_LABEL } from "@/lib/labels";

const KIND_META = {
  FILL: { icon: FuelIcon, label: "Fuel", tone: "bg-primary-soft text-on-primary-soft" },
  RESERVE: { icon: ReserveIcon, label: "Reserve", tone: "bg-reserve-soft text-reserve" },
  ODOMETER: { icon: OdometerIcon, label: "Odometer", tone: "bg-surface-muted text-subtle" },
} as const;

const CYCLE_TYPES: Record<TimelineCycle["type"], string> = {
  RR: "Reserve → reserve",
  FF: "Full → full",
  RF: "Reserve → full",
  FR: "Full → reserve",
};

function CycleBand({ cycle }: { cycle: TimelineCycle }) {
  const ok = cycle.status === "ok";
  const message =
    cycle.status === "needs-tank-info"
      ? "Add tank capacity and reserve to measure this cycle"
      : cycle.status === "implausible"
        ? "Result looks wrong (check odometer and litres), not used"
        : cycle.status === "invalid"
          ? "No fuel or distance recorded, not used"
          : null;

  const outlier = ok && cycle.outlierUsualKmPerL !== null;

  return (
    <div
      className={`tabular flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-alert px-4 py-3 text-sm font-medium ${
        outlier ? "bg-reserve-soft text-on-reserve-soft" : "bg-surface-muted text-subtle"
      }`}
    >
      <span>{CYCLE_TYPES[cycle.type]}</span>
      {ok ? (
        <span className={outlier ? "font-semibold" : "font-semibold text-foreground"}>
          {formatKm(cycle.distance)} · {formatLitres(cycle.burnedMl, 2)} ·{" "}
          <span className={outlier ? "font-bold" : "font-bold text-primary"}>{formatKmPerL(cycle.kmPerL)}</span>
          {cycle.approx ? <span className="font-normal opacity-80"> (approx.)</span> : null}
        </span>
      ) : (
        <span className="text-muted">{message}</span>
      )}
      {outlier ? (
        <>
          <span className={`${tagClass} ml-auto bg-surface`}>
            <AlertIcon size={14} /> Looks off
          </span>
          <span className="w-full pt-1.5 font-normal">
            Usually {formatKmPerL(cycle.outlierUsualKmPerL)}. Check the reserve marks at both ends.
          </span>
        </>
      ) : null}
    </div>
  );
}

function EventRow({ event, onChanged }: { event: FuelEvent; onChanged: () => void }) {
  const meta = KIND_META[event.kind];
  const Icon = meta.icon;
  const isStart = event.note === STARTING_POINT_LABEL;
  const needsReading = event.kind === "RESERVE" && event.odometer === null;
  const [editing, setEditing] = useState(needsReading);
  const [value, setValue] = useState(toInputNumber(event.odometer, 10, 1));
  const [error, setError] = useState("");

  const title =
    event.kind === "FILL"
      ? isStart
        ? "Full tank (starting point)"
        : `${formatLitres(event.volumeMl)} · ${formatMoney(event.amountPaise)}`
      : event.kind === "RESERVE"
        ? isStart ? "On reserve (starting point)" : "Went on reserve"
        : "Odometer reading";

  // For screen readers on the icon buttons, e.g. "Edit Went on reserve, 30 Nov 2026, 9:51 am".
  const label = `${title}, ${formatDateTime(event.occurredAt)}`;

  async function saveReading(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    const result = await apiRequest(`/api/events/${event.id}`, {
      method: "PATCH",
      body: { occurredAt: event.occurredAt, odometerKm: value },
    });
    if (!result.ok) return setError(result.error);
    setError("");
    setEditing(false);
    onChanged();
  }

  async function remove() {
    if (!window.confirm(`Delete this ${meta.label.toLowerCase()} entry?`)) return;
    const result = await apiRequest(`/api/events/${event.id}`, { method: "DELETE" });
    if (!result.ok) return setError(result.error);
    onChanged();
  }

  return (
    <div className="flex gap-3.5 py-3">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] ${meta.tone}`}>
        <Icon size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="tabular text-base font-semibold leading-[22px] text-foreground">{title}</p>
            <p className="tabular text-sm leading-5 text-muted">
              {formatDateTime(event.occurredAt)}
              {event.odometer !== null ? ` · ${event.odometerApprox ? "≈ " : ""}${formatKm(event.odometer, 1)}` : ""}
              {event.kind === "FILL" && event.pricePaise ? ` · ${formatMoney(event.pricePaise)}/L` : ""}
            </p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {event.fullTank && !isStart ? <span className={`${tagClass} bg-surface-muted text-subtle`}>Full tank</span> : null}
              {needsReading ? <span className={`${tagClass} bg-reserve-soft text-on-reserve-soft`}>Needs odometer</span> : null}
              {event.odometerApprox ? <span className={`${tagClass} bg-surface-muted text-subtle`}>Approximate reading</span> : null}
              {event.note && !isStart ? <span className="self-center text-[13px] text-muted">{event.note}</span> : null}
            </div>
          </div>
          {!editing ? (
            <div className="-mr-2 -mt-1.5 flex">
              {event.kind === "FILL" && !isStart ? (
                <Link href={`/fill?edit=${event.id}&vehicle=${event.vehicleId}`} aria-label={`Edit ${label}`} className={iconButtonClass}>
                  <PencilIcon size={20} />
                </Link>
              ) : event.kind !== "FILL" ? (
                <button type="button" onClick={() => setEditing(true)} aria-label={`Edit ${label}`} className={iconButtonClass}>
                  <PencilIcon size={20} />
                </button>
              ) : null}
              <button type="button" onClick={() => void remove()} aria-label={`Delete ${label}`} className={`${iconButtonClass} hover:text-danger!`}>
                <TrashIcon size={20} />
              </button>
            </div>
          ) : null}
        </div>
        {editing ? (
          <form onSubmit={saveReading} className="mt-3 flex gap-2" noValidate>
            <input type="number" inputMode="decimal" min="0" step="0.1" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Odometer in km" className={`${inputClass} h-11!`} aria-label="Odometer in km" />
            <button type="submit" className={`${primaryButtonClass} h-11!`}>Save</button>
            {!needsReading ? <button type="button" onClick={() => setEditing(false)} className={`${secondaryButtonClass} h-11!`}>Cancel</button> : null}
          </form>
        ) : null}
        {error ? <p className={`mt-1 ${errorTextClass}`}>{error}</p> : null}
      </div>
    </div>
  );
}

export default function HistoryPage() {
  const { activeVehicle, refresh } = useFuel();
  const [events, setEvents] = useState<FuelEvent[]>([]);
  const [cycles, setCycles] = useState<TimelineCycle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const vehicleId = activeVehicle?.id ?? null;

  const load = useCallback(async (id: string) => {
    const result = await apiRequest<{ events: FuelEvent[]; cycles: TimelineCycle[] }>(`/api/vehicles/${id}/events`);
    if (result.ok) {
      setEvents(result.data.events);
      setCycles(result.data.cycles);
      setError("");
    } else {
      setError(result.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!vehicleId) return;
    const timerId = window.setTimeout(() => void load(vehicleId), 0);
    return () => window.clearTimeout(timerId);
  }, [vehicleId, load, activeVehicle?.eventCount]);

  const cycleByEnd = useMemo(() => new Map(cycles.map((cycle) => [cycle.endId, cycle])), [cycles]);

  function changed() {
    if (vehicleId) void load(vehicleId);
    void refresh();
  }

  return (
    <Page>
      <PageHeader title="History" subtitle={activeVehicle ? `${activeVehicle.name} · newest first` : undefined} />
      <VehicleChips />
      <SyncStatus />
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <section className={cardClass}>
        {loading && events.length === 0 ? (
          <p className={mutedTextClass}>Loading...</p>
        ) : events.length === 0 ? (
          <p className={mutedTextClass}>Nothing logged yet. Tap On reserve or Add fuel to start.</p>
        ) : (
          <ul className="divide-y divide-border">
            {events.map((event) => {
              const cycle = cycleByEnd.get(event.id);
              return (
                <li key={event.id}>
                  {cycle ? <div className="pt-3"><CycleBand cycle={cycle} /></div> : null}
                  <EventRow event={event} onChanged={changed} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Page>
  );
}
