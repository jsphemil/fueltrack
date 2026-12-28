import { describe, expect, it } from "@jest/globals";

import { listCosts, sumCosts, type CostData } from "@/lib/costs";
import { ownershipCost } from "@/lib/engine";

const data: CostData = {
  fills: [
    { id: "f1", occurredAt: "2026-12-21T12:00:00Z", volumeMl: 2960, amountPaise: 50000 },
    { id: "f2", occurredAt: "2026-11-02T12:00:00Z", volumeMl: 3000, amountPaise: 45050 },
  ],
  visits: [
    { id: "v1", kind: "MAINTENANCE", occurredOn: "2026-12-15T00:00:00.000Z", costPaise: 863600, note: null, items: [{ id: "i", name: "Engine oil" }], issues: [{ id: "x", title: "Vibration" }] },
    { id: "v2", kind: "REPAIR", occurredOn: "2026-10-27T00:00:00.000Z", costPaise: 310000, note: "Battery replaced", items: [], issues: [] },
  ],
  expenses: [{ id: "e1", vehicleId: "v", category: "Parking", occurredOn: "2026-12-22T00:00:00.000Z", amountPaise: 2000, note: null }],
};

describe("listCosts", () => {
  it("merges fuel, visits and expenses, newest first", () => {
    expect(listCosts(data).map((row) => [row.id, row.source, row.label, row.on, row.detail])).toEqual([
      ["e1", "other", "Parking", "2026-12-22", null],
      ["f1", "fuel", "Fuel", "2026-12-21", "2.96 L"],
      ["v1", "service", "Maintenance", "2026-12-15", "Engine oil, Vibration"],
      ["f2", "fuel", "Fuel", "2026-11-02", "3.00 L"],
      ["v2", "service", "Repairs", "2026-10-27", "Battery replaced"],
    ]);
  });

  it("adds up to the cost of ownership on Stats, per label too", () => {
    const rows = listCosts(data);
    const ownership = ownershipCost({ fuelPaise: 95050, maintenancePaise: 863600, repairPaise: 310000, expenses: data.expenses }, 1000);
    expect(sumCosts(rows)).toBe(ownership.totalPaise);
    for (const { label, paise } of ownership.breakdown) expect(sumCosts(rows.filter((row) => row.label === label))).toBe(paise);
  });

  it("is empty with nothing logged", () => {
    expect(listCosts({ fills: [], visits: [], expenses: [] })).toEqual([]);
  });
});
