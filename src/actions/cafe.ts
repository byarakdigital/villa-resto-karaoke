"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, getEnv } from "@/db";
import {
  bookings,
  cafeItems,
  folios,
  guests,
  orderItems,
  orders,
  paymentMethods,
  payments,
  stockMovements,
} from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { folioCode, orderCode } from "@/lib/codes";
import { getSettings } from "@/lib/settings";
import { computeTax, taxConfig } from "@/lib/tax";
import { newId } from "@/lib/utils";

export type CartLine = { itemId: string; qty: number; notes?: string };

export type CreateOrderInput = {
  folioId?: string;
  bookingId?: string;
  guestName?: string;
  type: "dine_in" | "takeaway" | "room_charge";
  notes?: string;
  items: CartLine[];
  payNow?: boolean;
  methodId?: string;
};

export type CreateOrderResult =
  | { ok: true; code: string; orderId: string; folioId: string; total: number }
  | { ok: false; error: string };

function mapDbError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("OUT_OF_STOCK")) {
    return "Stok salah satu item tidak mencukupi. Periksa jumlah pesanan.";
  }
  return "Gagal menyimpan pesanan. Silakan coba lagi.";
}

export async function createOrderAction(
  input: CreateOrderInput,
): Promise<CreateOrderResult> {
  const user = await requireUser();

  const merged = new Map<string, number>();
  for (const line of input.items ?? []) {
    const qty = Math.floor(Number(line.qty));
    if (!line.itemId || !Number.isFinite(qty) || qty <= 0) continue;
    merged.set(line.itemId, (merged.get(line.itemId) ?? 0) + Math.min(qty, 99));
  }
  if (merged.size === 0) return { ok: false, error: "Keranjang masih kosong." };

  const db = await getDb();
  const itemRows = await db
    .select()
    .from(cafeItems)
    .where(inArray(cafeItems.id, [...merged.keys()]));

  if (itemRows.length !== merged.size) {
    return { ok: false, error: "Ada item yang tidak ditemukan." };
  }
  for (const item of itemRows) {
    if (item.isAvailable !== 1) {
      return { ok: false, error: `${item.name} sedang tidak tersedia.` };
    }
  }

  const subtotal = itemRows.reduce(
    (sum, item) => sum + item.price * (merged.get(item.id) ?? 0),
    0,
  );
  const settings = await getSettings();
  const cfg = taxConfig(settings);
  const amounts = computeTax(subtotal, cfg);

  if (input.type === "room_charge" && !input.folioId) {
    return { ok: false, error: "Room charge membutuhkan folio tamu yang aktif." };
  }

  let folioId = input.folioId ?? "";
  let createGuest = false;
  let createFolio = false;
  let guestId: string | null = null;
  let resolvedBookingId = input.bookingId ?? null;

  if (folioId) {
    const folio = await db.select().from(folios).where(eq(folios.id, folioId)).get();
    if (!folio) return { ok: false, error: "Folio tidak ditemukan." };
    if (folio.status !== "open") return { ok: false, error: "Folio sudah ditutup." };
    guestId = folio.guestId ?? null;
  } else {
    createFolio = true;
    createGuest = true;
    folioId = newId();
    guestId = newId();
  }

  if (!resolvedBookingId && folioId) {
    const active = await db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.folioId, folioId),
          inArray(bookings.status, ["confirmed", "checked_in"]),
        ),
      )
      .orderBy(desc(bookings.startAt))
      .get();
    resolvedBookingId = active?.id ?? null;
  }

  let methodId: string | null = null;
  if (input.payNow) {
    if (!input.methodId) return { ok: false, error: "Pilih metode pembayaran." };
    const method = await db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.id, input.methodId))
      .get();
    if (!method) return { ok: false, error: "Metode pembayaran tidak valid." };
    methodId = method.id;
  }

  const now = Date.now();
  const orderId = newId();
  const code = orderCode();
  const status = input.payNow ? "paid" : "sent";
  const env = await getEnv();
  const statements: D1PreparedStatement[] = [];

  if (createGuest) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO guests (id, name, phone, email, created_at) VALUES (?, ?, NULL, NULL, ?)`,
      ).bind(guestId, input.guestName?.trim() || "Walk-in", now),
    );
  }

  if (createFolio) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO folios (id, code, guest_id, status, opened_at, notes) VALUES (?, ?, ?, 'open', ?, NULL)`,
      ).bind(folioId, folioCode(), guestId, now),
    );
  }

  statements.push(
    env.DB.prepare(
      `INSERT INTO orders
        (id, code, folio_id, booking_id, type, status, subtotal, discount, tax_bp, service_bp,
         tax_amount, service_amount, total, notes, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      orderId,
      code,
      folioId,
      resolvedBookingId,
      input.type,
      status,
      subtotal,
      cfg.enabled ? cfg.bp : 0,
      cfg.serviceEnabled ? cfg.serviceBp : 0,
      amounts.taxAmount,
      amounts.serviceAmount,
      amounts.total,
      input.notes?.trim() || null,
      user.id,
      now,
      now,
    ),
  );

  for (const item of itemRows) {
    const qty = merged.get(item.id) ?? 0;
    statements.push(
      env.DB.prepare(
        `INSERT INTO order_items (id, order_id, item_id, name_snapshot, price_snapshot, qty, notes, stock_deducted)
         VALUES (?, ?, ?, ?, ?, ?, NULL, 1)`,
      ).bind(newId(), orderId, item.id, item.name, item.price, qty),
    );
    if (item.trackStock === 1) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO stock_movements (id, item_id, qty_delta, type, ref_id, note, created_by, created_at)
           VALUES (?, ?, ?, 'sale', ?, ?, ?, ?)`,
        ).bind(newId(), item.id, -qty, orderId, `Pesanan ${code}`, user.id, now),
      );
    }
  }

  if (input.payNow && methodId) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO payments
          (id, folio_id, booking_id, order_id, method_id, amount, reference_no, proof_key, status,
           paid_at, verified_by, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, 'verified', ?, ?, ?, ?)`,
      ).bind(
        newId(),
        folioId,
        resolvedBookingId,
        orderId,
        methodId,
        amounts.total,
        now,
        user.id,
        `Pembayaran pesanan ${code}`,
        now,
      ),
    );
  }

  try {
    await env.DB.batch(statements);
  } catch (error) {
    return { ok: false, error: mapDbError(error) };
  }

  revalidatePath("/cafe/pos");
  revalidatePath("/cafe/orders");
  revalidatePath("/dashboard");
  revalidatePath(`/bookings/${resolvedBookingId ?? ""}`);

  return { ok: true, code, orderId, folioId, total: amounts.total };
}

export async function updateOrderStatusAction(formData: FormData) {
  await requireUser();
  const orderId = String(formData.get("orderId") ?? "");
  const status = String(formData.get("status") ?? "");
  const allowed = ["preparing", "served", "sent"];
  if (!orderId || !allowed.includes(status)) redirect("/cafe/orders");

  const db = await getDb();
  await db
    .update(orders)
    .set({ status: status as "preparing" | "served" | "sent", updatedAt: Date.now() })
    .where(and(eq(orders.id, orderId), inArray(orders.status, ["sent", "preparing", "draft"])));

  revalidatePath("/cafe/orders");
  revalidatePath("/dashboard");
  redirect("/cafe/orders");
}

export async function settleOrderAction(formData: FormData) {
  await requireUser();
  const orderId = String(formData.get("orderId") ?? "");
  const methodId = String(formData.get("methodId") ?? "");

  const db = await getDb();
  const order = await db.select().from(orders).where(eq(orders.id, orderId)).get();
  if (!order || order.status === "paid" || order.status === "void") {
    redirect("/cafe/orders");
  }
  const method = await db
    .select()
    .from(paymentMethods)
    .where(eq(paymentMethods.id, methodId))
    .get();
  if (!method) redirect("/cafe/orders?error=Metode+pembayaran+tidak+valid");

  const now = Date.now();
  const env = await getEnv();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO payments
        (id, folio_id, booking_id, order_id, method_id, amount, reference_no, proof_key, status,
         paid_at, verified_by, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, 'verified', ?, ?, ?, ?)`,
    ).bind(
      newId(),
      order.folioId,
      order.bookingId,
      order.id,
      method.id,
      order.total,
      now,
      null,
      `Pelunasan pesanan ${order.code}`,
      now,
    ),
    env.DB.prepare(
      `UPDATE orders SET status = 'paid', updated_at = ? WHERE id = ?`,
    ).bind(now, order.id),
  ]);

  revalidatePath("/cafe/orders");
  revalidatePath("/dashboard");
  redirect("/cafe/orders");
}

export async function voidOrderAction(formData: FormData) {
  await requireUser();
  const orderId = String(formData.get("orderId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim() || "Dibatalkan";

  const db = await getDb();
  const order = await db.select().from(orders).where(eq(orders.id, orderId)).get();
  if (!order || order.status === "void" || order.status === "paid") {
    redirect("/cafe/orders?error=Pesanan+tidak+bisa+dibatalkan");
  }

  const items = await db
    .select({ item: orderItems, cafe: cafeItems })
    .from(orderItems)
    .leftJoin(cafeItems, eq(cafeItems.id, orderItems.itemId))
    .where(eq(orderItems.orderId, orderId));

  const now = Date.now();
  const env = await getEnv();
  const statements: D1PreparedStatement[] = [
    env.DB.prepare(
      `UPDATE orders SET status = 'void', voided_at = ?, void_reason = ?, updated_at = ? WHERE id = ?`,
    ).bind(now, reason, now, orderId),
  ];

  for (const row of items) {
    if (row.cafe?.trackStock === 1) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO stock_movements (id, item_id, qty_delta, type, ref_id, note, created_by, created_at)
           VALUES (?, ?, ?, 'void', ?, ?, NULL, ?)`,
        ).bind(newId(), row.item.itemId, row.item.qty, orderId, `Void ${order.code}: ${reason}`, now),
      );
    }
  }

  await env.DB.batch(statements);

  revalidatePath("/cafe/orders");
  revalidatePath("/cafe/menu");
  revalidatePath("/dashboard");
  redirect("/cafe/orders");
}

const restockSchema = z.object({
  itemId: z.string().min(1),
  qty: z.string().min(1, "Jumlah wajib diisi."),
  note: z.string().optional(),
});

export async function restockItemAction(formData: FormData) {
  const user = await requireUser();
  const parsed = restockSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) redirect("/cafe/menu?error=Data+stok+tidak+valid");

  const qty = Math.floor(Number(parsed.data.qty));
  if (!Number.isFinite(qty) || qty <= 0) {
    redirect("/cafe/menu?error=Jumlah+stok+harus+lebih+dari+0");
  }

  const now = Date.now();
  const env = await getEnv();
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE cafe_items SET stock_qty = stock_qty + ?, updated_at = ? WHERE id = ?`,
    ).bind(qty, now, parsed.data.itemId),
    env.DB.prepare(
      `INSERT INTO stock_movements (id, item_id, qty_delta, type, ref_id, note, created_by, created_at)
       VALUES (?, ?, ?, 'stock_in', NULL, ?, ?, ?)`,
    ).bind(newId(), parsed.data.itemId, qty, parsed.data.note?.trim() || "Stok masuk", user.id, now),
  ]);

  revalidatePath("/cafe/menu");
  revalidatePath("/dashboard");
  redirect("/cafe/menu");
}

const menuItemSchema = z.object({
  name: z.string().trim().min(1, "Nama item wajib diisi."),
  categoryId: z.string().optional(),
  price: z.string().min(1, "Harga wajib diisi."),
  trackStock: z.string().optional(),
  stockQty: z.string().optional(),
  minStock: z.string().optional(),
  unit: z.string().optional(),
});

export async function addMenuItemAction(
  _prev: { error?: string },
  formData: FormData,
): Promise<{ error?: string }> {
  await requireUser();
  const parsed = menuItemSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }
  const data = parsed.data;
  const price = Math.round(Number(data.price));
  if (!Number.isFinite(price) || price < 0) return { error: "Harga tidak valid." };

  const now = Date.now();
  const id = newId();
  const trackStock = data.trackStock === "on" ? 1 : 0;
  const stockQty = Math.max(0, Math.round(Number(data.stockQty ?? 0)));

  const db = await getDb();
  await db.insert(cafeItems).values({
    id,
    categoryId: data.categoryId || null,
    name: data.name,
    price,
    isAvailable: 1,
    trackStock,
    stockQty,
    minStock: Math.max(0, Math.round(Number(data.minStock ?? 0))),
    unit: data.unit?.trim() || "porsi",
    createdAt: now,
    updatedAt: now,
  });

  revalidatePath("/cafe/menu");
  redirect("/cafe/menu");
}

export async function updateMenuItemAction(formData: FormData) {
  await requireUser();
  const id = String(formData.get("itemId") ?? "");
  if (!id) redirect("/cafe/menu");

  const price = Math.round(Number(formData.get("price") ?? 0));
  const minStock = Math.max(0, Math.round(Number(formData.get("minStock") ?? 0)));
  const isAvailable = formData.get("isAvailable") === "on" ? 1 : 0;
  if (!Number.isFinite(price) || price < 0) redirect("/cafe/menu?error=Harga+tidak+valid");

  const db = await getDb();
  await db
    .update(cafeItems)
    .set({ price, minStock, isAvailable, updatedAt: Date.now() })
    .where(eq(cafeItems.id, id));

  revalidatePath("/cafe/menu");
  revalidatePath("/cafe/pos");
  redirect("/cafe/menu");
}
