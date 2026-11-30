import { describe, expect, it } from "@jest/globals";

import { IMPORT_COLUMNS, parseCsv, parseImportCsv, planImport, type ExistingEvent } from "@/lib/csv-import";

const NOW = new Date("2026-11-30T12:00:00Z");
const HEADER = IMPORT_COLUMNS.join(",");

// Rows exactly as Settings → Export CSV writes them.
const EXPORT = [
  HEADER,
  "Classic 350,fill,2026-10-01T04:00:00.000Z,43000,false,,,,true,Starting point",
  "Classic 350,reserve,2026-10-20T04:00:00.000Z,43300,false,,,,false,",
  'Classic 350,fill,2026-10-20T04:05:00.000Z,43301,false,4,420,105,false,"Shell, highway"',
  "Classic 350,reserve,2026-11-01T04:00:00.000Z,43430,true,,,,false,",
  "Classic 350,reserve,2026-11-20T04:00:00.000Z,,false,,,,false,",
  "Classic 350,odometer,2026-11-25T04:00:00.000Z,43600,false,,,,false,",
].join("\n");

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, line breaks in cells, CRLF and a BOM", () => {
    const records = parseCsv('﻿a,b\r\n"x, y","say ""hi""\nthere"\r\n\r\nlast,');
    expect(records).toEqual([
      { line: 1, cells: ["a", "b"] },
      { line: 2, cells: ["x, y", 'say "hi"\nthere'] },
      { line: 5, cells: ["last", ""] },
    ]);
  });

  it("rejects an unclosed quote", () => {
    expect(parseCsv('a,"b\nc')).toBeNull();
  });
});

describe("parseImportCsv", () => {
  it("reads every kind of row from an export", () => {
    const { rows, errors } = parseImportCsv(EXPORT, NOW);
    expect(errors).toEqual([]);
    expect(rows.map((row) => [row.kind, row.odometer, row.odometerApprox, row.volumeMl, row.amountPaise, row.pricePaise, row.fullTank, row.note])).toEqual([
      ["FILL", 430000, false, null, null, null, true, "Starting point"],
      ["RESERVE", 433000, false, null, null, null, false, null],
      ["FILL", 433010, false, 4000, 42000, 10500, false, "Shell, highway"],
      ["RESERVE", 434300, true, null, null, null, false, null],
      ["RESERVE", null, false, null, null, null, false, null],
      ["ODOMETER", 436000, false, null, null, null, false, null],
    ]);
    expect(rows[0]).toMatchObject({ line: 2, vehicleName: "Classic 350", occurredAt: new Date("2026-10-01T04:00:00.000Z") });
  });

  it("reports bad rows with their line numbers", () => {
    const csv = [
      HEADER,
      "Classic 350,fill,2026-10-01T04:00:00Z,43000,false,4,,,false,",
      "Classic 350,refuel,2026-10-01T04:00:00Z,43000,false,,,,false,",
      "Classic 350,odometer,2027-01-01T00:00:00Z,43000,false,,,,false,",
      ",odometer,2026-10-01T04:00:00Z,43000,false,,,,false,",
      "Classic 350,odometer,2026-10-01T04:00:00Z,-5,false,,,,false,",
    ].join("\n");
    expect(parseImportCsv(csv, NOW).errors).toEqual([
      { line: 2, error: "Enter at least two of amount, price per litre and litres" },
      { line: 3, error: 'Type must be "fill", "reserve" or "odometer"' },
      { line: 4, error: "Date cannot be in the future" },
      { line: 5, error: "Vehicle name is missing" },
      { line: 6, error: "Odometer must be a reading between 0 and 99,99,999 km" },
    ]);
  });

  it("refuses files that are not a FuelTrack export", () => {
    expect(parseImportCsv("date,litres\n2026-10-01,4", NOW).errors[0].error).toMatch(/isn't a FuelTrack export/);
    expect(parseImportCsv("", NOW).errors).toEqual([{ line: 0, error: "The file is empty" }]);
  });
});

describe("planImport", () => {
  const { rows } = parseImportCsv(EXPORT, NOW);

  it("creates a missing vehicle starting at its earliest reading", () => {
    const plan = planImport(rows, [], []);
    expect(plan.errors).toEqual([]);
    expect(plan.vehicles).toHaveLength(1);
    expect(plan.vehicles[0]).toMatchObject({ name: "Classic 350", existingId: null, startOdometer: 430000, duplicates: 0 });
    expect(plan.vehicles[0].rows).toHaveLength(6);
  });

  it("matches vehicles by name ignoring case and skips entries already there", () => {
    const vehicles = [{ id: "v1", name: "classic  350", startOdometer: 430000 }];
    const existing: ExistingEvent[] = rows.slice(0, 4).map((row) => ({ vehicleId: "v1", kind: row.kind, occurredAt: row.occurredAt, odometer: row.odometer }));
    const plan = planImport(rows, vehicles, existing);
    expect(plan.errors).toEqual([]);
    expect(plan.vehicles[0]).toMatchObject({ existingId: "v1", duplicates: 4 });
    expect(plan.vehicles[0].rows.map((row) => row.kind)).toEqual(["RESERVE", "ODOMETER"]);
  });

  it("skips a row repeated in the same file", () => {
    const plan = planImport([...rows, rows[5]], [], []);
    expect(plan.vehicles[0]).toMatchObject({ duplicates: 1 });
  });

  it("checks odometer order against existing entries", () => {
    const vehicles = [{ id: "v1", name: "Classic 350", startOdometer: 430000 }];
    const existing: ExistingEvent[] = [{ vehicleId: "v1", kind: "ODOMETER", occurredAt: new Date("2026-10-10T00:00:00Z"), odometer: 440000 }];
    const plan = planImport(rows, vehicles, existing);
    expect(plan.errors.map((error) => error.line)).toEqual([3, 4, 5, 7]);
    expect(plan.errors[0].error).toBe("Classic 350: Odometer can't be less than the earlier reading (44,000 km)");
  });

  it("refuses to guess between two vehicles with the same name", () => {
    const vehicles = [
      { id: "v1", name: "Classic 350", startOdometer: 0 },
      { id: "v2", name: "Classic 350", startOdometer: 0 },
    ];
    expect(planImport(rows, vehicles, []).errors).toEqual([{ line: 2, error: 'You have 2 vehicles named "Classic 350". Rename all but one first.' }]);
  });

  it("needs a reading to create a vehicle", () => {
    const reserveOnly = rows.filter((row) => row.odometer === null);
    expect(planImport(reserveOnly, [], []).errors[0].error).toBe('"Classic 350" needs at least one odometer reading to be created');
  });
});
