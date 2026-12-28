"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

import { FuelIcon, PlusIcon, WalletIcon, WrenchIcon } from "@/components/Icons";
import { Field, ListRow, Notice, Page, PageHeader, RowActions, VehicleChips } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { listCosts, sumCosts, type CostRow, type CostSource } from "@/lib/costs";
import { useFuel } from "@/lib/fuel-context";
import { formatDateOnly, formatMoney, toLocalDate } from "@/lib/format";
import { useCosts } from "@/lib/hooks";
import type { Expense } from "@/lib/types";
import { cardClass, choiceClass, errorTextClass, inputClass, mutedTextClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";
import { EXPENSE_CATEGORIES, NOTE_MAX_LENGTH, parseExpenseInput } from "@/lib/validation";

type ExpenseFormProps = { vehicleId: string; expense?: Expense; onSaved: () => void; onCancel: () => void };

function ExpenseForm({ vehicleId, expense, onSaved, onCancel }: ExpenseFormProps) {
  const [category, setCategory] = useState<string>(expense?.category ?? "Parts");
  const [occurredOn, setOccurredOn] = useState(expense?.occurredOn.slice(0, 10) ?? toLocalDate());
  const [amountRupees, setAmountRupees] = useState(expense ? String(expense.amountPaise / 100) : "");
  const [note, setNote] = useState(expense?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = { vehicleId, category, occurredOn, amountRupees, note };
    const parsed = parseExpenseInput(body);
    if (!parsed.ok) return setError(parsed.error);
    setSaving(true);
    const result = await apiRequest(expense ? `/api/expenses/${expense.id}` : "/api/expenses", { method: expense ? "PATCH" : "POST", body });
    setSaving(false);
    if (!result.ok) return setError(result.error);
    onSaved();
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-xl space-y-4" noValidate>
      <div className="flex flex-wrap gap-2">
        {EXPENSE_CATEGORIES.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={category === option}
            onClick={() => setCategory(option)}
            className={choiceClass(category === option)}
          >
            {option}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount (₹)">
          <input type="number" inputMode="decimal" min="0" step="1" value={amountRupees} onChange={(event) => setAmountRupees(event.target.value)} className={`${inputClass} tabular`} />
        </Field>
        <Field label="Date">
          <input type="date" value={occurredOn} max={toLocalDate()} onChange={(event) => setOccurredOn(event.target.value)} className={`${inputClass} tabular`} />
        </Field>
      </div>
      <Field label="Note (optional)" hint="What it was for, shop, policy number...">
        <input value={note} maxLength={NOTE_MAX_LENGTH} onChange={(event) => setNote(event.target.value)} className={inputClass} />
      </Field>
      {error ? <p className={errorTextClass}>{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className={`${primaryButtonClass} flex-1`}>{saving ? "Saving..." : expense ? "Save changes" : "Add expense"}</button>
        <button type="button" onClick={onCancel} disabled={saving} className={secondaryButtonClass}>Cancel</button>
      </div>
    </form>
  );
}

const FILTERS: Array<[CostSource | "all", string]> = [["all", "All"], ["fuel", "Fuel"], ["service", "Service"], ["other", "Other"]];

const SOURCE_META = {
  fuel: { icon: FuelIcon, tone: "bg-primary-soft text-on-primary-soft" },
  service: { icon: WrenchIcon, tone: undefined },
  other: { icon: WalletIcon, tone: undefined },
} as const;

export default function ExpensesPage() {
  const { activeVehicle } = useFuel();
  const { data, error: loadError, reload } = useCosts(activeVehicle?.id ?? null, activeVehicle?.eventCount);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<CostSource | "all">("all");
  const [actionError, setActionError] = useState("");
  const error = actionError || loadError;

  async function remove(row: CostRow) {
    if (!window.confirm(`Delete this ${row.label.toLowerCase()} expense of ${formatMoney(row.paise, true)}?`)) return;
    const result = await apiRequest(`/api/expenses/${row.id}`, { method: "DELETE" });
    if (!result.ok) return setActionError(result.error);
    setActionError("");
    void reload();
  }

  if (!activeVehicle) {
    return (
      <Page>
        <PageHeader title="Expenses" />
        <p className={mutedTextClass}>Add a vehicle first.</p>
      </Page>
    );
  }

  const costs = data ? listCosts(data) : [];
  const shown = filter === "all" ? costs : costs.filter((row) => row.source === filter);

  return (
    <Page>
      <PageHeader
        title="Expenses"
        subtitle={`${activeVehicle.name} · fuel, service and everything else`}
        actions={
          !adding ? (
            <button type="button" onClick={() => setAdding(true)} className={primaryButtonClass}>
              <PlusIcon size={18} /> Add
            </button>
          ) : null
        }
      />
      <VehicleChips />
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {adding ? (
        <section className={cardClass}>
          <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-foreground">New expense</h2>
          <p className={`mb-4 mt-1 ${mutedTextClass}`}>Fills and service visits are already counted. Add anything else here.</p>
          <ExpenseForm
            key={activeVehicle.id}
            vehicleId={activeVehicle.id}
            onSaved={() => {
              setAdding(false);
              void reload();
            }}
            onCancel={() => setAdding(false)}
          />
        </section>
      ) : null}

      <section className={cardClass}>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-foreground">{filter === "all" ? "All costs" : `${FILTERS.find(([key]) => key === filter)?.[1]} costs`}</h2>
          {shown.length > 0 ? <span className="tabular text-xl font-bold text-foreground">{formatMoney(sumCosts(shown), true)}</span> : null}
        </div>
        {costs.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {FILTERS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={choiceClass(filter === key)}>
                {label}
              </button>
            ))}
          </div>
        ) : null}
        {!data ? (
          loadError ? null : <p className={`mt-3 ${mutedTextClass}`}>Loading...</p>
        ) : shown.length === 0 ? (
          <p className={`mt-3 ${mutedTextClass}`}>
            {costs.length === 0
              ? "Nothing yet. Fills and service visits show up here by themselves; add parts, insurance, parking, tolls and washes."
              : "Nothing of this type yet."}
          </p>
        ) : null}
        <ul className="mt-2 divide-y divide-border">
          {shown.map((row) => {
            const expense = row.source === "other" ? data?.expenses.find((item) => item.id === row.id) : undefined;
            if (expense && editingId === row.id) {
              return (
                <li key={row.id} className="py-4">
                  <ExpenseForm
                    vehicleId={activeVehicle.id}
                    expense={expense}
                    onSaved={() => {
                      setEditingId(null);
                      void reload();
                    }}
                    onCancel={() => setEditingId(null)}
                  />
                </li>
              );
            }
            return (
              <ListRow
                key={row.id}
                {...SOURCE_META[row.source]}
                title={row.label}
                meta={formatDateOnly(row.on)}
                amount={formatMoney(row.paise, true)}
                actions={
                  // Same width for every row, so the amounts line up.
                  <div className="flex min-h-11 w-20 items-center justify-end">
                    {expense ? (
                      <RowActions label={`${row.label}, ${formatDateOnly(row.on)}`} onEdit={() => setEditingId(row.id)} onDelete={() => void remove(row)} />
                    ) : (
                      <Link href={row.source === "fuel" ? "/history" : "/service"} className="text-sm font-semibold text-primary hover:underline">
                        {row.source === "fuel" ? "History" : "Service"}
                      </Link>
                    )}
                  </div>
                }
              >
                {row.detail ? <p className="tabular mt-1 text-sm text-subtle">{row.detail}</p> : null}
              </ListRow>
            );
          })}
        </ul>
      </section>
    </Page>
  );
}
