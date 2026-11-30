import { randomUUID } from "node:crypto";

import { ensureUser } from "@/lib/auth";
import { MAX_IMPORT_CHARS, parseImportCsv, planImport } from "@/lib/csv-import";
import { prisma } from "@/lib/prisma";
import { jsonError, withUser } from "@/lib/server";
import { readJsonBody } from "@/lib/validation";

export const runtime = "nodejs";

const MAX_ERRORS_SHOWN = 50;

// Imports a FuelTrack CSV export. { csv, confirm: false } previews; { csv, confirm: true }
// checks everything again and writes it in one transaction, or nothing if any row is bad.
export async function POST(request: Request) {
  return withUser(request, "import CSV", async (user) => {
    const body = await readJsonBody(request);
    const csv = typeof body?.csv === "string" ? body.csv : null;
    if (!csv) return jsonError("Choose a CSV file to import", 400);
    if (csv.length > MAX_IMPORT_CHARS) return jsonError("The file is too large (2 MB at most)", 413);

    const parsed = parseImportCsv(csv);
    const [vehicles, existing] = await Promise.all([
      prisma.vehicle.findMany({ where: { userId: user.id }, select: { id: true, name: true, startOdometer: true } }),
      prisma.event.findMany({ where: { userId: user.id }, select: { vehicleId: true, kind: true, occurredAt: true, odometer: true } }),
    ]);
    const plan = planImport(parsed.rows, vehicles, existing);
    const errors = [...parsed.errors, ...plan.errors].sort((a, b) => a.line - b.line);

    const summary = {
      entries: plan.vehicles.reduce((sum, vehicle) => sum + vehicle.rows.length, 0),
      duplicates: plan.vehicles.reduce((sum, vehicle) => sum + vehicle.duplicates, 0),
      vehicles: plan.vehicles.map((vehicle) => ({ name: vehicle.name, isNew: vehicle.existingId === null, entries: vehicle.rows.length })),
      errorCount: errors.length,
    };
    const response = { summary, errors: errors.slice(0, MAX_ERRORS_SHOWN), imported: false };
    if (body?.confirm !== true || errors.length > 0 || summary.entries === 0) return Response.json(response);

    await ensureUser(user.id);
    const targets = plan.vehicles
      .filter((vehicle) => vehicle.rows.length > 0)
      .map((vehicle) => ({ vehicle, id: vehicle.existingId ?? randomUUID() }));

    await prisma.$transaction([
      ...targets
        .filter(({ vehicle }) => vehicle.existingId === null)
        .map(({ vehicle, id }) =>
          prisma.vehicle.create({
            data: {
              id,
              userId: user.id,
              name: vehicle.name,
              kind: "Other",
              startOdometer: vehicle.startOdometer,
              // Back-date to the first entry: the start reading counts as a reading at createdAt.
              createdAt: new Date(Math.min(...vehicle.rows.map((row) => row.occurredAt.getTime()))),
            },
          })
        ),
      prisma.event.createMany({
        data: targets.flatMap(({ vehicle, id }) =>
          vehicle.rows.map((row) => ({
            id: randomUUID(),
            userId: user.id,
            vehicleId: id,
            kind: row.kind,
            occurredAt: row.occurredAt,
            odometer: row.odometer,
            odometerApprox: row.odometerApprox,
            volumeMl: row.volumeMl,
            amountPaise: row.amountPaise,
            pricePaise: row.pricePaise,
            fullTank: row.fullTank,
            note: row.note,
          }))
        ),
      }),
    ]);

    return Response.json({ ...response, imported: true }, { status: 201 });
  });
}
