"use client";

import type { ReactNode } from "react";

import Link from "next/link";

import { CheckIcon, InfoIcon, PencilIcon, ReserveIcon, TrashIcon } from "@/components/Icons";
import { useFuel } from "@/lib/fuel-context";
import { removeQueued } from "@/lib/outbox";
import { cardClass, choiceClass, hintClass, iconButtonClass, labelClass } from "@/lib/ui";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 lg:flex-nowrap">
      <div className="min-w-0">
        <h1 className="page-title font-display text-[26px] font-bold leading-8 tracking-[-0.015em] text-foreground">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2 lg:shrink-0">{actions}</div> : null}
    </header>
  );
}

// A titled card of reading text (Guide, About, Privacy).
export function TextSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={cardClass}>
      <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-foreground">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-subtle">{children}</div>
    </section>
  );
}

export function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

// Every screen with the menu shares one width, so titles stay put between screens.
// narrow: centred column for the focused flows. reading: text pages with a readable line length.
export function Page({ children, narrow = false, reading = false }: { children: ReactNode; narrow?: boolean; reading?: boolean }) {
  return (
    <div className={`stagger mx-auto w-full ${narrow ? "max-w-xl" : "max-w-5xl"} ${reading ? "[&>*]:max-w-3xl" : ""} space-y-4 px-4 pt-4 sm:px-6 sm:pt-10`}>
      {children}
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <label className="block" htmlFor={htmlFor}>
      <span className={labelClass}>{label}</span>
      {children}
      {hint ? <span className={hintClass}>{hint}</span> : null}
    </label>
  );
}

// Soft alerts: tinted fill, no border, a tinted icon so colour never stands alone.
const noticeTones = {
  info: { box: "bg-primary-soft", icon: "text-primary", Icon: InfoIcon },
  reserve: { box: "bg-reserve-soft", icon: "text-reserve", Icon: ReserveIcon },
  danger: { box: "bg-danger-soft", icon: "text-danger", Icon: InfoIcon },
  good: { box: "bg-good-soft", icon: "text-good", Icon: CheckIcon },
};

export function Notice({
  tone = "info",
  children,
  action,
  icon: CustomIcon,
}: {
  tone?: keyof typeof noticeTones;
  children: ReactNode;
  action?: ReactNode;
  icon?: (props: { size?: number; className?: string }) => ReactNode;
}) {
  const { box, icon, Icon } = noticeTones[tone];
  const Shown = CustomIcon ?? Icon;
  return (
    <div className={`flex flex-wrap items-center gap-3 rounded-alert px-4 py-3.5 text-sm leading-5 text-foreground ${box}`}>
      <Shown size={20} className={`shrink-0 self-start ${icon}`} />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

// "26.4 km/l" → 26.4 with a smaller "km/l" after it, as in the design's big figures.
export function Figure({ value }: { value: ReactNode }) {
  const match = typeof value === "string" ? /^(.*\d)\s+([^\d\s][^\d]*)$/.exec(value) : null;
  if (!match) return <>{value}</>;
  return (
    <>
      {match[1]}
      <span className="ml-[3px] text-[0.6em] font-semibold tracking-normal opacity-80">{match[2]}</span>
    </>
  );
}

// Stat tile: radius 20, padding 16; label caps, value 28/34 bold tabular, sub 13/18.
// tone "reserve" = the soft orange variant used while on reserve.
export function StatTile({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "reserve" }) {
  const reserve = tone === "reserve";
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 rounded-tile p-4 ${reserve ? "bg-reserve-soft text-on-reserve-soft" : "border border-card-border bg-surface shadow-card"}`}>
      <p className={`text-xs font-semibold uppercase tracking-[0.06em] ${reserve ? "" : "text-muted"}`}>{label}</p>
      <p className={`tabular text-[28px] font-bold leading-[34px] tracking-[-0.01em] ${reserve ? "" : "text-foreground"}`}><Figure value={value} /></p>
      {hint ? <p className={`tabular text-[13px] font-medium leading-[18px] ${reserve ? "" : "text-muted"}`}>{hint}</p> : null}
    </div>
  );
}

// Edit and Delete for one list entry. label names the entry for screen readers.
export function RowActions({ label, onEdit, editHref, onDelete }: { label: string; onEdit?: () => void; editHref?: string; onDelete: () => void }) {
  return (
    <div className="-mr-2 flex shrink-0">
      {editHref ? (
        <Link href={editHref} aria-label={`Edit ${label}`} title="Edit" className={iconButtonClass}>
          <PencilIcon size={20} />
        </Link>
      ) : onEdit ? (
        <button type="button" onClick={onEdit} aria-label={`Edit ${label}`} title="Edit" className={iconButtonClass}>
          <PencilIcon size={20} />
        </button>
      ) : null}
      <button type="button" onClick={onDelete} aria-label={`Delete ${label}`} title="Delete" className={`${iconButtonClass} hover:text-danger!`}>
        <TrashIcon size={20} />
      </button>
    </div>
  );
}

// A cost or visit in a list: icon tile, title, small print, amount on the right.
export function ListRow({
  icon: Icon,
  tone = "bg-surface-muted text-subtle",
  title,
  meta,
  amount,
  actions,
  children,
}: {
  icon: (props: { size?: number }) => ReactNode;
  tone?: string;
  title: ReactNode;
  meta: ReactNode;
  amount?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-start gap-x-3.5 py-3">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] ${tone}`}>
        <Icon size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold leading-[22px] text-foreground">{title}</p>
        <p className="tabular text-sm leading-5 text-muted">{meta}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end sm:min-h-11 sm:flex-row sm:items-center sm:gap-3">
        {amount ? <span className="tabular font-semibold text-foreground">{amount}</span> : null}
        {actions}
      </div>
      {/* Its own line, so long notes get the full width on phones. */}
      {children ? <div className="w-full pl-[58px]">{children}</div> : null}
    </li>
  );
}

// Switches the active vehicle; hidden when there's only one.
export function VehicleChips() {
  const { vehicles, activeVehicle, setActiveVehicleId } = useFuel();
  if (vehicles.length < 2) return null;

  return (
    // Phones switch vehicles from the top bar instead.
    <div className="-mx-4 hidden gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0 lg:flex" role="tablist" aria-label="Vehicle">
      {vehicles.map((vehicle) => {
        const active = vehicle.id === activeVehicle?.id;
        return (
          <button
            key={vehicle.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setActiveVehicleId(vehicle.id)}
            className={choiceClass(active)}
          >
            {vehicle.name}
          </button>
        );
      })}
    </div>
  );
}

// Offline queue status: pending entries and any the server rejected.
export function SyncStatus() {
  const { outbox, sync } = useFuel();
  if (outbox.length === 0) return null;
  const failed = outbox.filter((item) => item.error);
  const pending = outbox.length - failed.length;

  return (
    <div className="space-y-2">
      {pending > 0 ? (
        <Notice
          tone="info"
          action={
            <button type="button" onClick={() => void sync()} className="text-sm font-semibold text-foreground underline">
              Retry now
            </button>
          }
        >
          {pending} {pending === 1 ? "entry is" : "entries are"} saved on this phone and will sync when you&apos;re online.
        </Notice>
      ) : null}
      {failed.map((item) => (
        <FailedEntry key={item.id} id={item.id} kind={String(item.body.kind)} error={item.error ?? ""} />
      ))}
    </div>
  );
}

function FailedEntry({ id, kind, error }: { id: string; kind: string; error: string }) {
  return (
    <Notice
      tone="danger"
      action={
        <button
          type="button"
          onClick={() => removeQueued(id)}
          className="text-sm font-semibold text-danger underline"
        >
          Discard
        </button>
      }
    >
      Couldn&apos;t save a {kind.toLowerCase()} entry: {error}
    </Notice>
  );
}
