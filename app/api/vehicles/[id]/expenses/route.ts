import { prisma } from "@/lib/prisma";
import { getOwnedVehicle, jsonError, withUser } from "@/lib/server";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

// Everything this vehicle cost: other expenses, plus fills and service visits that have an amount.
export async function GET(request: Request, context: Context) {
  return withUser(request, "load expenses", async (user) => {
    const { id } = await context.params;
    const vehicle = await getOwnedVehicle(user.id, id);
    if (!vehicle) return jsonError("Vehicle not found", 404);

    const [expenses, fills, visits] = await Promise.all([
      prisma.expense.findMany({ where: { vehicleId: id }, orderBy: [{ occurredOn: "desc" }, { createdAt: "desc" }] }),
      // Fills without a volume are starting points, not purchases (same rule as calculateStats).
      prisma.event.findMany({
        where: { vehicleId: id, kind: "FILL", volumeMl: { not: null }, amountPaise: { not: null } },
        orderBy: { occurredAt: "desc" },
        select: { id: true, occurredAt: true, volumeMl: true, amountPaise: true },
      }),
      prisma.serviceRecord.findMany({
        where: { vehicleId: id, costPaise: { not: null } },
        orderBy: { occurredOn: "desc" },
        select: {
          id: true, kind: true, occurredOn: true, costPaise: true, note: true,
          items: { select: { item: { select: { id: true, name: true } } } },
          issues: { select: { id: true, title: true } },
        },
      }),
    ]);
    return Response.json({
      expenses,
      fills,
      visits: visits.map(({ items, ...visit }) => ({ ...visit, items: items.map(({ item }) => item) })),
    });
  });
}
