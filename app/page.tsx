"use client";

import Link from "next/link";
import { FormEvent, useState, type ReactNode } from "react";

import Gauge from "@/components/Gauge";
import { FuelIcon, MapPinIcon, OdometerIcon, WalletIcon, WrenchIcon } from "@/components/Icons";
import { Figure, ListRow, Notice, Page, StatTile, SyncStatus, VehicleChips } from "@/components/ui";
import { listCosts, sumCosts } from "@/lib/costs";
import { confidenceTip, daysUntil, documentStage } from "@/lib/engine";
import { useFuel } from "@/lib/fuel-context";
import { DOCUMENT_LEADS } from "@/lib/preferences";
import { formatDateOnly, formatKm, formatKmPerL, formatLitres, formatMoney, formatNumber, formatExpiry, formatRelative, formatServiceDue, toLocalDate } from "@/lib/format";
import { useCosts } from "@/lib/hooks";
import { useAnimatedNumber } from "@/lib/motion";
import { newId } from "@/lib/outbox";
import type { VehicleSummary } from "@/lib/types";
import { cardClass, errorTextClass, inputClass, primaryButtonClass, secondaryButtonClass, smallButtonClass } from "@/lib/ui";
import { parseOdometerInput } from "@/lib/validation";

const confidenceLabel = { high: "High confidence", medium: "Medium confidence", low: "Low confidence" };
const chipClass = "tabular inline-flex h-8 items-center rounded-full px-3 text-sm font-medium";
// Small pill button for the action inside a notice.
const noticeActionClass = `${secondaryButtonClass} h-10! px-3.5! text-sm! shadow-none!`;

// Counts up from 0 on first show, then glides to new values.
function KmCounter({ km }: { km: number }) {
  const value = useAnimatedNumber(km, 1400, 0);
  return <>≈ {formatNumber(Math.round(value), 0)} km</>;
}

function GaugeCard({ vehicle }: { vehicle: VehicleSummary }) {
  const { gauge, rangeScaleKm } = vehicle;
  const onReserve = gauge.status === "on-reserve";
  // Shown only alongside the confidence label.
  const tip = gauge.status === "ok" || onReserve ? confidenceTip(gauge) : null;
  const reserveShare =
    vehicle.reserveMl !== null && vehicle.tankCapacityMl !== null ? vehicle.reserveMl / vehicle.tankCapacityMl : null;
  const fraction =
    gauge.fillPercent !== null && vehicle.reserveMl !== null && vehicle.tankCapacityMl !== null
      ? (gauge.fuelAboveReserveMl ?? 0) / (vehicle.tankCapacityMl - vehicle.reserveMl)
      : gauge.kmToReserve !== null && rangeScaleKm
        ? gauge.kmToReserve / rangeScaleKm
        : null;

  let headline: ReactNode;
  let caption: string;
  if (onReserve) {
    headline = "On reserve";
    caption =
      gauge.reserveKmLeft !== null ? `About ${formatNumber(gauge.reserveKmLeft, 0)} km left on reserve. Fill up soon.` : "Fill up soon.";
  } else if (gauge.status === "ok" && gauge.kmToReserve !== null) {
    headline = <KmCounter km={gauge.kmToReserve} />;
    caption = gauge.reserveAtOdometer !== null ? `to reserve · expected near ${formatKm(gauge.reserveAtOdometer)}` : "to reserve";
  } else if (gauge.status === "needs-tank-info") {
    headline = "Full tank";
    caption = "Add tank capacity and reserve in Vehicles to estimate range from a full tank, or mark reserve next time.";
  } else {
    headline = "Learning";
    caption = "Tap On reserve each time the bike sputters. After two reserve marks we'll show your range.";
  }

  return (
    <section aria-label="Fuel level" className={`${cardClass} flex flex-col items-center justify-center pb-[22px] text-center`}>
      <Gauge fraction={fraction} onReserve={onReserve} reserveShare={reserveShare} id={vehicle.id} />
      <p
        className={`tabular mt-1 font-display text-[40px] font-extrabold leading-[44px] tracking-[-0.02em] ${
          onReserve ? "text-reserve" : gauge.status === "ok" ? "text-primary" : "text-foreground"
        }`}
      >
        {headline}
      </p>
      <p className="mt-1 max-w-xs text-sm text-subtle">{caption}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {gauge.status === "ok" || onReserve ? (
          <span className={`${chipClass} bg-primary-soft text-on-primary-soft`}>{confidenceLabel[gauge.confidence]}</span>
        ) : null}
        {gauge.fillPercent !== null ? (
          <span className={`${chipClass} ${onReserve ? "bg-reserve-soft text-on-reserve-soft" : "bg-surface-muted text-subtle"}`}>~{gauge.fillPercent}% tank</span>
        ) : null}
      </div>
      {tip ? <p className="mt-1.5 max-w-xs text-[13px] font-medium leading-[18px] text-muted">{tip}</p> : null}
      {onReserve ? (
        <a
          href="https://www.google.com/maps/search/?api=1&query=petrol+pump"
          target="_blank"
          rel="noopener noreferrer"
          className={`${secondaryButtonClass} ${smallButtonClass} mt-3.5`}
        >
          <MapPinIcon size={20} /> Find nearest petrol pump
        </a>
      ) : null}
    </section>
  );
}

function OdometerCard({ vehicle }: { vehicle: VehicleSummary }) {
  const { saveEntry } = useFuel();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const { odometer } = vehicle.gauge;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = { id: newId(), kind: "ODOMETER", vehicleId: vehicle.id, occurredAt: new Date().toISOString(), odometerKm: value };
    const parsed = parseOdometerInput(body);
    if (!parsed.ok) return setError(parsed.error);
    if (parsed.value.odometer < odometer.odometer && !odometer.estimated) {
      return setError(`That's below the last reading (${formatKm(odometer.odometer, 1)}).`);
    }
    setError("");
    setEditing(false);
    setValue("");
    await saveEntry(body);
  }

  return (
    <section className={cardClass}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">Odometer</p>
          <p className="tabular text-[28px] font-bold leading-[34px] tracking-[-0.01em] text-foreground"><Figure value={`${odometer.estimated ? "≈ " : ""}${formatKm(odometer.odometer)}`} /></p>
          <p className="text-[13px] font-medium leading-[18px] text-muted">
            {odometer.estimated
              ? `Estimated from your average · last reading ${odometer.lastReadingAt ? formatRelative(odometer.lastReadingAt) : ""}`
              : odometer.lastReadingAt
                ? `Read ${formatRelative(odometer.lastReadingAt)}`
                : "Starting reading"}
          </p>
        </div>
        {!editing ? (
          <button type="button" onClick={() => setEditing(true)} className={`${secondaryButtonClass} ${smallButtonClass}`}>
            <OdometerIcon size={20} /> Update
          </button>
        ) : null}
      </div>
      {editing ? (
        <form onSubmit={handleSubmit} className="mt-4 flex gap-2" noValidate>
          <input
            autoFocus
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={`e.g. ${Math.round(odometer.odometer / 10)}`}
            className={`${inputClass} tabular`}
            aria-label="Current odometer in km"
          />
          <button type="submit" className={primaryButtonClass}>Save</button>
        </form>
      ) : null}
      {error ? <p className={`mt-2 ${errorTextClass}`}>{error}</p> : null}
    </section>
  );
}

// This month's spending and the latest costs. Extra information: hidden until loaded and when offline.
function SpendingCard({ vehicle }: { vehicle: VehicleSummary }) {
  const { data } = useCosts(vehicle.id, vehicle.eventCount);
  const costs = data ? listCosts(data) : [];
  if (costs.length === 0) return null;
  const month = toLocalDate().slice(0, 7);

  return (
    <section className={cardClass}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">Spent this month</h2>
          <p className="tabular text-[28px] font-bold leading-[34px] tracking-[-0.01em] text-foreground">{formatMoney(sumCosts(costs.filter((row) => row.on.startsWith(month))), true)}</p>
        </div>
        <Link href="/expenses" className={`${secondaryButtonClass} ${smallButtonClass}`}>All costs</Link>
      </div>
      <ul className="mt-2 divide-y divide-border">
        {costs.slice(0, 3).map((row) => (
          <ListRow
            key={row.id}
            icon={{ fuel: FuelIcon, service: WrenchIcon, other: WalletIcon }[row.source]}
            tone={row.source === "fuel" ? "bg-primary-soft text-on-primary-soft" : undefined}
            title={row.label}
            meta={formatDateOnly(row.on)}
            amount={formatMoney(row.paise, true)}
          />
        ))}
      </ul>
    </section>
  );
}

export default function HomePage() {
  const { me, activeVehicle, allVehicles, documents, loading, error, preferences } = useFuel();
  const leadDays = DOCUMENT_LEADS[preferences.documentLead].days;
  // Documents come soonest expiry first, so the first due one is the most urgent.
  const dueDocuments = documents.filter((document) => documentStage(daysUntil(document.expiresOn), leadDays) !== null);

  if (loading && !activeVehicle) {
    return (
      <Page>
        <p className="text-sm text-muted">Loading...</p>
      </Page>
    );
  }

  if (!activeVehicle) {
    return (
      <Page>
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </Page>
    );
  }

  const { gauge, lastFill, openReserve } = activeVehicle;
  const greeting = me?.name ? `Hi ${me.name.split(" ")[0]}` : "Hi";

  return (
    <Page>
      <div>
        <p className="text-sm text-muted">{greeting}</p>
        <h1 className="mt-1 font-display text-[26px] font-bold leading-8 tracking-[-0.015em] text-foreground">{activeVehicle.name}</h1>
      </div>
      <VehicleChips />
      <SyncStatus />
      {error ? <Notice tone="info">{error}</Notice> : null}

      {openReserve ? (
        <Notice
          tone="reserve"
          action={
            <Link href={`/quick/reserve?id=${openReserve.id}`} className={noticeActionClass}>
              Add reading
            </Link>
          }
        >
          Reserve marked {formatRelative(openReserve.occurredAt)}. Add the odometer reading now, or the trip-meter reading when you fill up.
        </Notice>
      ) : null}

      {dueDocuments.length > 0 ? (
        <Notice
          tone={daysUntil(dueDocuments[0].expiresOn) < 0 ? "danger" : "info"}
          action={
            <Link href="/documents" className={noticeActionClass}>
              Documents
            </Link>
          }
        >
          {dueDocuments[0].kind}
          {dueDocuments[0].vehicleId ? ` (${allVehicles.find((vehicle) => vehicle.id === dueDocuments[0].vehicleId)?.name ?? "vehicle"})` : ""}:{" "}
          {formatExpiry(daysUntil(dueDocuments[0].expiresOn)).toLowerCase()}.
          {dueDocuments.length > 1 ? ` ${dueDocuments.length - 1} more due soon.` : ""}
        </Notice>
      ) : null}

      {activeVehicle.services[0]?.due ? (
        <Notice
          tone="info"
          action={
            <Link href="/service" className={noticeActionClass}>
              Service
            </Link>
          }
        >
          {activeVehicle.services[0].name} due: {formatServiceDue(activeVehicle.services[0])}.
          {activeVehicle.services.filter((status) => status.due).length > 1
            ? ` ${activeVehicle.services.filter((status) => status.due).length - 1} more due.`
            : ""}
        </Notice>
      ) : null}

      {activeVehicle.mileageDrop ? (
        <Notice
          tone="info"
          action={
            <Link href="/stats" className={noticeActionClass}>
              Stats
            </Link>
          }
        >
          Mileage is down {activeVehicle.mileageDrop.dropPercent}%: {formatKmPerL(activeVehicle.mileageDrop.recent)} lately vs{" "}
          {formatKmPerL(activeVehicle.mileageDrop.usual)} usually. Check tyre pressure, chain and air filter.
        </Notice>
      ) : null}

      {activeVehicle.openIssues.length > 0 ? (
        <Notice
          tone="reserve"
          icon={WrenchIcon}
          action={
            <Link href="/service" className={noticeActionClass}>
              Service
            </Link>
          }
        >
          {activeVehicle.openIssues.length === 1 ? "Open issue" : `${activeVehicle.openIssues.length} open issues`}:{" "}
          {activeVehicle.openIssues.map((issue) => issue.title).join(", ")}.
        </Notice>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <GaugeCard vehicle={activeVehicle} />
        <div className="grid content-start gap-4">
          <OdometerCard vehicle={activeVehicle} />
          <div className="grid grid-cols-2 gap-3 [&>*:last-child:nth-child(odd)]:col-span-2">
            {preferences.showLastFill ? (
            <StatTile
              label="Last fill"
              value={lastFill ? formatLitres(lastFill.volumeMl, 1) : "—"}
              hint={lastFill ? `${formatMoney(lastFill.amountPaise, true)} · ${formatRelative(lastFill.occurredAt)}` : "No fills yet"}
            />
            ) : null}
            {preferences.showReserveRange ? (
            <StatTile
              label="On reserve"
              tone={gauge.status === "on-reserve" ? "reserve" : undefined}
              value={gauge.reserveRangeKm !== null ? `≈ ${formatNumber(gauge.reserveRangeKm, 0)} km` : "—"}
              hint={gauge.reserveRangeKm !== null ? "Range once you switch" : activeVehicle.reserveMl !== null ? "Needs your mileage first" : "Add reserve litres in Vehicles"}
            />
            ) : null}
            {preferences.showRecentMileage ? (
            <StatTile
              label="Average mileage"
              value={formatKmPerL(gauge.efficiency)}
              hint={
                gauge.recentCycles > 1
                  ? `Last ${gauge.recentCycles} cycles · latest ${formatKmPerL(gauge.latestEfficiency)}`
                  : gauge.recentCycles === 1
                    ? "1 reserve cycle"
                    : "Needs 2 reserve marks"
              }
            />
            ) : null}
            {/* Until there are more cycles than the average covers, lifetime is the same number. */}
            {preferences.showLifetime && (gauge.validCycles > gauge.recentCycles || !preferences.showRecentMileage) ? <StatTile label="Lifetime" value={formatKmPerL(gauge.lifetimeEfficiency)} hint="Distance-weighted" /> : null}
          </div>
        </div>
      </div>
      <SpendingCard vehicle={activeVehicle} />
      <p className="px-1 text-sm">
        <Link href="/guide" className="font-semibold text-primary underline decoration-[1.5px] underline-offset-[3px]">How to get the most out of FuelTrack</Link>
      </p>
    </Page>
  );
}
