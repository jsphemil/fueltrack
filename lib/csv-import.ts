// CSV import: restores entries from the file Settings → Export CSV writes
// (app/api/export/route.ts). Pure functions; the API route does the database work.
// Rules (agreed with the owner):
//   - all or nothing: any bad row means nothing is imported
//   - rows that match an existing entry (vehicle, type, date-time, odometer) are skipped
//   - a vehicle name not in the account becomes a new vehicle

import { checkOdometerOrder, parseFillInput, parseOdometerInput, parseReserveInput, NOTE_MAX_LENGTH, VEHICLE_NAME_MAX_LENGTH } from "@/lib/validation";

export type ImportKind = "FILL" | "RESERVE" | "ODOMETER";

export const MAX_IMPORT_ROWS = 5000;
export const MAX_IMPORT_CHARS = 2_000_000;
export const IMPORT_COLUMNS = ["vehicle", "type", "date", "odometer_km", "odometer_approx", "litres", "amount_inr", "price_per_litre_inr", "full_tank", "note"] as const;

// The validators want an id and vehicle; the import assigns real ones later.
const PLACEHOLDER_ID = "00000000-0000-4000-8000-000000000000";

export type ImportRow = {
  line: number;
  vehicleName: string;
  kind: ImportKind;
  occurredAt: Date;
  odometer: number | null; // tenths of km
  odometerApprox: boolean;
  volumeMl: number | null;
  amountPaise: number | null;
  pricePaise: number | null;
  fullTank: boolean;
  note: string | null;
};

export type ImportError = { line: number; error: string };

// RFC 4180 CSV: quoted cells may hold commas, quotes ("") and line breaks.
// Returns null when a quote is never closed. Blank lines are dropped.
export function parseCsv(text: string): Array<{ line: number; cells: string[] }> | null {
  const records: Array<{ line: number; cells: string[] }> = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  const source = text.replace(/^﻿/, "");

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        if (char === "\n") line += 1;
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      cells.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      cells.push(cell);
      records.push({ line: start, cells });
      cells = [];
      cell = "";
      line += 1;
      start = line;
    } else {
      cell += char;
    }
  }
  if (quoted) return null;
  if (cell !== "" || cells.length > 0) {
    cells.push(cell);
    records.push({ line: start, cells });
  }
  return records.filter((record) => record.cells.some((value) => value.trim() !== ""));
}

function parseBoolean(value: string): boolean | null {
  const text = value.trim().toLowerCase();
  if (["true", "yes", "1"].includes(text)) return true;
  if (["false", "no", "0", ""].includes(text)) return false;
  return null;
}

export function normaliseVehicleName(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function parseRow(get: (column: (typeof IMPORT_COLUMNS)[number]) => string, now: Date): { ok: true; value: Omit<ImportRow, "line"> } | { ok: false; error: string } {
  const vehicleName = normaliseVehicleName(get("vehicle"));
  if (!vehicleName) return { ok: false, error: "Vehicle name is missing" };
  if (vehicleName.length > VEHICLE_NAME_MAX_LENGTH) return { ok: false, error: `Vehicle name must be at most ${VEHICLE_NAME_MAX_LENGTH} characters` };

  const date = get("date").trim();
  if (!date) return { ok: false, error: "Date is missing" };
  const note = get("note").trim();
  if (note.length > NOTE_MAX_LENGTH) return { ok: false, error: `Note must be at most ${NOTE_MAX_LENGTH} characters` };
  const fullTank = parseBoolean(get("full_tank"));
  const odometerApprox = parseBoolean(get("odometer_approx"));
  if (fullTank === null || odometerApprox === null) return { ok: false, error: "full_tank and odometer_approx must be true or false" };

  const base = { id: PLACEHOLDER_ID, vehicleId: "import", occurredAt: date, odometerKm: get("odometer_km").trim() };
  const shared = { vehicleName, note: note || null };
  const type = get("type").trim().toLowerCase();

  if (type === "fill") {
    const litres = get("litres").trim();
    const amount = get("amount_inr").trim();
    const price = get("price_per_litre_inr").trim();
    // A starting point ("tank is full now") has no litres or money.
    if (!litres && !amount && !price) {
      if (!fullTank) return { ok: false, error: "A fill needs at least two of litres, amount and price per litre" };
      const reading = parseOdometerInput(base, now);
      if (!reading.ok) return reading;
      return { ok: true, value: { ...shared, kind: "FILL", occurredAt: reading.value.occurredAt, odometer: reading.value.odometer, odometerApprox: false, volumeMl: null, amountPaise: null, pricePaise: null, fullTank: true } };
    }
    const fill = parseFillInput({ ...base, litres, amount, price, fullTank, note }, now);
    if (!fill.ok) return fill;
    const { occurredAt, odometer, volumeMl, amountPaise, pricePaise } = fill.value;
    return { ok: true, value: { ...shared, kind: "FILL", occurredAt, odometer, odometerApprox: false, volumeMl, amountPaise, pricePaise, fullTank } };
  }

  if (type === "reserve") {
    const reserve = parseReserveInput(base, now);
    if (!reserve.ok) return reserve;
    const { occurredAt, odometer } = reserve.value;
    return { ok: true, value: { ...shared, kind: "RESERVE", occurredAt, odometer, odometerApprox: odometer !== null && odometerApprox, volumeMl: null, amountPaise: null, pricePaise: null, fullTank: false } };
  }

  if (type === "odometer") {
    const reading = parseOdometerInput(base, now);
    if (!reading.ok) return reading;
    return { ok: true, value: { ...shared, kind: "ODOMETER", occurredAt: reading.value.occurredAt, odometer: reading.value.odometer, odometerApprox: false, volumeMl: null, amountPaise: null, pricePaise: null, fullTank: false } };
  }

  return { ok: false, error: 'Type must be "fill", "reserve" or "odometer"' };
}

export function parseImportCsv(text: string, now: Date = new Date()): { rows: ImportRow[]; errors: ImportError[] } {
  const records = parseCsv(text);
  if (!records) return { rows: [], errors: [{ line: 0, error: "A quote in the file is never closed" }] };
  if (records.length === 0) return { rows: [], errors: [{ line: 0, error: "The file is empty" }] };

  const header = records[0].cells.map((cell) => cell.trim().toLowerCase());
  const missing = IMPORT_COLUMNS.filter((column) => !header.includes(column));
  if (missing.length > 0) {
    return { rows: [], errors: [{ line: 1, error: `This isn't a FuelTrack export (missing ${missing.join(", ")})` }] };
  }
  const data = records.slice(1);
  if (data.length === 0) return { rows: [], errors: [{ line: 0, error: "The file has no entries" }] };
  if (data.length > MAX_IMPORT_ROWS) {
    return { rows: [], errors: [{ line: 0, error: `The file has more than ${MAX_IMPORT_ROWS.toLocaleString("en-IN")} entries` }] };
  }

  const rows: ImportRow[] = [];
  const errors: ImportError[] = [];
  for (const record of data) {
    const parsed = parseRow((column) => record.cells[header.indexOf(column)] ?? "", now);
    if (parsed.ok) rows.push({ line: record.line, ...parsed.value });
    else errors.push({ line: record.line, error: parsed.error });
  }
  return { rows, errors };
}

export type ExistingVehicle = { id: string; name: string; startOdometer: number };
export type ExistingEvent = { vehicleId: string; kind: ImportKind; occurredAt: Date; odometer: number | null };

export type PlannedVehicle = {
  name: string;
  existingId: string | null; // null = create
  startOdometer: number; // tenths of km
  rows: ImportRow[]; // to insert
  duplicates: number; // rows already in the account (or repeated in the file)
};

const entryKey = (entry: { kind: string; occurredAt: Date; odometer: number | null }) =>
  `${entry.kind}|${entry.occurredAt.getTime()}|${entry.odometer ?? ""}`;

// Groups rows by vehicle, drops duplicates and checks odometer order against
// everything the vehicle will hold afterwards (the same rule as a single entry).
export function planImport(rows: ImportRow[], vehicles: ExistingVehicle[], existing: ExistingEvent[]): { vehicles: PlannedVehicle[]; errors: ImportError[] } {
  const errors: ImportError[] = [];
  const groups = new Map<string, ImportRow[]>();
  for (const row of rows) {
    const key = row.vehicleName.toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  const planned: PlannedVehicle[] = [];
  for (const group of groups.values()) {
    const name = group[0].vehicleName;
    const matches = vehicles.filter((vehicle) => normaliseVehicleName(vehicle.name).toLowerCase() === name.toLowerCase());
    if (matches.length > 1) {
      errors.push({ line: group[0].line, error: `You have ${matches.length} vehicles named "${name}". Rename all but one first.` });
      continue;
    }
    const match = matches[0] ?? null;
    const current = match ? existing.filter((event) => event.vehicleId === match.id) : [];

    const seen = new Set(current.map(entryKey));
    const fresh: ImportRow[] = [];
    for (const row of group) {
      const key = entryKey(row);
      if (seen.has(key)) continue;
      seen.add(key);
      fresh.push(row);
    }

    const readings = group.filter((row) => row.odometer !== null).map((row) => row.odometer as number);
    if (!match && readings.length === 0) {
      errors.push({ line: group[0].line, error: `"${name}" needs at least one odometer reading to be created` });
      continue;
    }
    const startOdometer = match ? match.startOdometer : Math.min(...readings);

    // ponytail: O(n²) per vehicle, fine for MAX_IMPORT_ROWS; sort and scan if files grow.
    const all = [...current, ...fresh];
    for (const row of fresh) {
      if (row.odometer === null) continue;
      const order = checkOdometerOrder({ odometer: row.odometer, occurredAt: row.occurredAt, startOdometer, otherEvents: all.filter((other) => other !== row) });
      if (!order.ok) errors.push({ line: row.line, error: `${name}: ${order.error}` });
    }

    planned.push({ name: match?.name ?? name, existingId: match?.id ?? null, startOdometer, rows: fresh, duplicates: group.length - fresh.length });
  }

  return { vehicles: planned, errors: errors.sort((a, b) => a.line - b.line) };
}
