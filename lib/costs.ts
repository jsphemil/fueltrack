// Everything a vehicle cost, as one list: fills, service visits and other expenses.
import { formatLitres, toLocalDate } from "@/lib/format";
import type { Expense, ServiceRecord } from "@/lib/types";

// What GET /api/vehicles/[id]/expenses returns. Fills and visits come only with a cost.
export type CostData = {
  expenses: Expense[];
  fills: Array<{ id: string; occurredAt: string; volumeMl: number; amountPaise: number }>;
  visits: Array<Pick<ServiceRecord, "id" | "kind" | "occurredOn" | "note" | "items" | "issues"> & { costPaise: number }>;
};

export type CostSource = "fuel" | "service" | "other";

export type CostRow = {
  id: string;
  source: CostSource;
  label: string; // same names as the Stats cost breakdown
  on: string; // YYYY-MM-DD
  paise: number;
  detail: string | null;
};

// Newest first. The total equals Stats' cost of ownership (see tests/costs.test.ts).
export function listCosts({ fills, visits, expenses }: CostData): CostRow[] {
  const rows: CostRow[] = [
    ...fills.map((fill) => ({
      id: fill.id,
      source: "fuel" as const,
      label: "Fuel",
      on: toLocalDate(new Date(fill.occurredAt)),
      paise: fill.amountPaise,
      detail: formatLitres(fill.volumeMl),
    })),
    ...visits.map((visit) => ({
      id: visit.id,
      source: "service" as const,
      label: visit.kind === "REPAIR" ? "Repairs" : "Maintenance",
      on: visit.occurredOn.slice(0, 10),
      paise: visit.costPaise,
      detail: visit.note || [...visit.items.map((item) => item.name), ...visit.issues.map((issue) => issue.title)].join(", ") || null,
    })),
    ...expenses.map((expense) => ({
      id: expense.id,
      source: "other" as const,
      label: expense.category,
      on: expense.occurredOn.slice(0, 10),
      paise: expense.amountPaise,
      detail: expense.note,
    })),
  ];
  return rows.sort((a, b) => b.on.localeCompare(a.on));
}

export function sumCosts(rows: CostRow[]) {
  return rows.reduce((sum, row) => sum + row.paise, 0);
}
