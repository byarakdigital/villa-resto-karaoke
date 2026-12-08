import { and, desc, eq, gt, inArray, lt } from "drizzle-orm";
import { getDb } from "@/db";
import {
  bookings,
  cafeItems,
  folios,
  guests,
  orderItems,
  orders,
  paymentMethods,
  payments,
  ratePlans,
  units,
} from "@/db/schema";

export async function getUnitsWithPlans() {
  const db = await getDb();
  const [unitRows, planRows] = await Promise.all([
    db
      .select()
      .from(units)
      .where(eq(units.isActive, 1))
      .orderBy(units.kind, units.sortOrder),
    db
      .select()
      .from(ratePlans)
      .where(eq(ratePlans.isActive, 1))
      .orderBy(ratePlans.sortOrder),
  ]);
  return unitRows.map((unit) => ({
    ...unit,
    plans: planRows.filter((plan) => plan.unitId === unit.id),
  }));
}

/** Semua unit (termasuk nonaktif) beserta tarifnya, untuk halaman pengelolaan. */
export async function getAllUnitsWithPlans() {
  const db = await getDb();
  const [unitRows, planRows] = await Promise.all([
    db.select().from(units).orderBy(units.kind, units.sortOrder, units.name),
    db.select().from(ratePlans).orderBy(ratePlans.sortOrder, ratePlans.name),
  ]);
  return unitRows.map((unit) => ({
    ...unit,
    plans: planRows.filter((plan) => plan.unitId === unit.id),
  }));
}

export async function getPaymentMethods() {
  const db = await getDb();
  return db
    .select()
    .from(paymentMethods)
    .where(eq(paymentMethods.isActive, 1))
    .orderBy(paymentMethods.sortOrder);
}

export type FolioSummary = Awaited<ReturnType<typeof getFolioSummary>>;

export async function getFolioSummary(folioId: string) {
  const db = await getDb();

  const folioRow = await db
    .select({
      folio: folios,
      guest: guests,
    })
    .from(folios)
    .leftJoin(guests, eq(guests.id, folios.guestId))
    .where(eq(folios.id, folioId))
    .get();

  if (!folioRow) return null;

  const [bookingRows, orderRows, paymentRows] = await Promise.all([
    db
      .select({ booking: bookings, unit: units, plan: ratePlans })
      .from(bookings)
      .leftJoin(units, eq(units.id, bookings.unitId))
      .leftJoin(ratePlans, eq(ratePlans.id, bookings.ratePlanId))
      .where(eq(bookings.folioId, folioId))
      .orderBy(bookings.startAt),
    db
      .select()
      .from(orders)
      .where(eq(orders.folioId, folioId))
      .orderBy(desc(orders.createdAt)),
    db
      .select({ payment: payments, method: paymentMethods })
      .from(payments)
      .leftJoin(paymentMethods, eq(paymentMethods.id, payments.methodId))
      .where(eq(payments.folioId, folioId))
      .orderBy(desc(payments.paidAt)),
  ]);

  const chargedBookings = bookingRows.filter((row) =>
    ["confirmed", "checked_in", "completed"].includes(row.booking.status),
  );
  const activeOrders = orderRows.filter((row) => row.status !== "void");
  const verifiedPayments = paymentRows.filter(
    (row) => row.payment.status === "verified",
  );

  const bookingTotal = chargedBookings.reduce((sum, row) => sum + row.booking.price, 0);
  const orderTotal = activeOrders.reduce((sum, row) => sum + row.total, 0);
  const total = bookingTotal + orderTotal;
  const paid = verifiedPayments.reduce((sum, row) => sum + row.payment.amount, 0);

  return {
    folio: folioRow.folio,
    guest: folioRow.guest,
    bookings: bookingRows,
    orders: orderRows,
    payments: paymentRows,
    bookingTotal,
    orderTotal,
    total,
    paid,
    balance: total - paid,
    chargedBookings,
    activeOrders,
    verifiedPayments,
  };
}

export async function getBookingDetail(bookingId: string) {
  const db = await getDb();
  const row = await db
    .select({ booking: bookings, unit: units, folio: folios, guest: guests })
    .from(bookings)
    .leftJoin(units, eq(units.id, bookings.unitId))
    .leftJoin(folios, eq(folios.id, bookings.folioId))
    .leftJoin(guests, eq(guests.id, folios.guestId))
    .where(eq(bookings.id, bookingId))
    .get();

  if (!row) return null;
  const summary = await getFolioSummary(row.booking.folioId);
  return { ...row, summary };
}

export async function getOrderItemsForFolio(folioId: string) {
  const db = await getDb();
  const orderRows = await db
    .select()
    .from(orders)
    .where(eq(orders.folioId, folioId))
    .orderBy(desc(orders.createdAt));
  if (orderRows.length === 0) return [];
  const itemRows = await db
    .select()
    .from(orderItems)
    .where(
      inArray(
        orderItems.orderId,
        orderRows.map((row) => row.id),
      ),
    );
  return orderRows.map((order) => ({
    order,
    items: itemRows.filter((item) => item.orderId === order.id),
  }));
}

export async function getLowStockItems() {
  const db = await getDb();
  const rows = await db.select().from(cafeItems).orderBy(cafeItems.name);
  return rows
    .filter((item) => item.trackStock === 1 && item.stockQty <= item.minStock)
    .sort((a, b) => a.stockQty - b.stockQty);
}

export const activeBookingStatuses = ["hold", "confirmed", "checked_in"] as const;

/** Cek apakah sebuah unit punya booking aktif yang beririsan dengan interval. */
export async function hasConflict(
  unitId: string,
  start: number,
  end: number,
  excludeBookingId?: string,
) {
  const db = await getDb();
  const now = Date.now();
  const rows = await db
    .select({
      id: bookings.id,
      status: bookings.status,
      holdExpiresAt: bookings.holdExpiresAt,
    })
    .from(bookings)
    .where(
      and(
        eq(bookings.unitId, unitId),
        inArray(bookings.status, [...activeBookingStatuses]),
        lt(bookings.startAt, end),
        gt(bookings.blockEndAt, start),
      ),
    );

  return rows.some(
    (row) =>
      row.id !== excludeBookingId &&
      (row.status !== "hold" || (row.holdExpiresAt ?? 0) > now),
  );
}
