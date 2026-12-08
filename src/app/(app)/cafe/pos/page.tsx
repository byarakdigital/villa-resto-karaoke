import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import {
  bookings,
  cafeCategories,
  cafeItems,
  folios,
  guests,
  units,
} from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getPaymentMethods } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { taxConfig } from "@/lib/tax";
import { PosClient } from "./pos-client";

export const dynamic = "force-dynamic";

export default async function PosPage({
  searchParams,
}: {
  searchParams: Promise<{ folio?: string }>;
}) {
  await requireUser();
  const params = await searchParams;
  const now = Date.now();
  const db = await getDb();

  const [categoryRows, itemRows, methods, openFolios, activeStays, settings] =
    await Promise.all([
      db.select().from(cafeCategories).orderBy(cafeCategories.sortOrder),
      db
        .select({ item: cafeItems, category: cafeCategories })
        .from(cafeItems)
        .leftJoin(cafeCategories, eq(cafeCategories.id, cafeItems.categoryId))
        .orderBy(cafeItems.name),
      getPaymentMethods(),
      db
        .select({ folio: folios, guest: guests })
        .from(folios)
        .leftJoin(guests, eq(guests.id, folios.guestId))
        .where(eq(folios.status, "open"))
        .orderBy(desc(folios.openedAt))
        .limit(50),
      db
        .select({
          folioId: bookings.folioId,
          unitName: units.name,
        })
        .from(bookings)
        .leftJoin(units, eq(units.id, bookings.unitId))
        .where(
          and(
            inArray(bookings.status, ["confirmed", "checked_in"]),
            gt(bookings.endAt, now),
          ),
        )
        .orderBy(desc(bookings.startAt))
        .limit(100),
      getSettings(),
    ]);

  const unitByFolio = new Map<string, string>();
  for (const stay of activeStays) {
    if (stay.unitName && !unitByFolio.has(stay.folioId)) {
      unitByFolio.set(stay.folioId, stay.unitName);
    }
  }

  const stays = openFolios.map((row) => ({
    folioId: row.folio.id,
    folioCode: row.folio.code,
    guestName: row.guest?.name ?? "Tamu",
    unitName: unitByFolio.get(row.folio.id) ?? "Walk-in",
  }));

  return (
    <PosClient
      categories={categoryRows.map((c) => ({ id: c.id, name: c.name }))}
      items={itemRows.map((row) => ({
        id: row.item.id,
        name: row.item.name,
        price: row.item.price,
        categoryId: row.item.categoryId,
        categoryName: row.category?.name ?? "Lainnya",
        stockQty: row.item.stockQty,
        trackStock: row.item.trackStock,
        isAvailable: row.item.isAvailable,
        unit: row.item.unit,
      }))}
      methods={methods.map((m) => ({ id: m.id, name: m.name }))}
      stays={stays}
      tax={taxConfig(settings)}
      initialFolioId={params.folio}
    />
  );
}
