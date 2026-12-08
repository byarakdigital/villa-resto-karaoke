"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, getEnv } from "@/db";
import {
  bookings,
  folios,
  guests,
  paymentMethods,
  payments,
  ratePlans,
  units,
} from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { calcBooking } from "@/lib/booking-calc";
import { folioCode } from "@/lib/codes";
import { hasConflict } from "@/lib/queries";
import { bookingStatuses } from "@/lib/status";
import { isWithinOperatingHours } from "@/lib/time";
import { newId } from "@/lib/utils";

export type ActionResult = { error?: string };

function firstIssue(error: z.ZodError) {
  return error.issues[0]?.message ?? "Data tidak valid.";
}

function mapDbError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("SLOT_CONFLICT")) {
    return "Slot sudah terisi. Pilih waktu atau unit lain.";
  }
  if (message.includes("OUT_OF_STOCK")) {
    return "Stok salah satu item tidak mencukupi.";
  }
  return "Gagal menyimpan data. Silakan coba lagi.";
}

function toInt(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

const createSchema = z.object({
  unitId: z.string().min(1, "Unit wajib dipilih."),
  mode: z.enum(["nightly", "hourly"]),
  date: z.string().min(1, "Tanggal wajib diisi."),
  checkOutDate: z.string().optional(),
  startTime: z.string().optional(),
  hours: z.string().optional(),
  guestName: z.string().trim().min(1, "Nama tamu wajib diisi."),
  guestPhone: z.string().optional(),
  guestEmail: z.string().optional(),
  adults: z.string().optional(),
  children: z.string().optional(),
  source: z.string().optional(),
  notes: z.string().optional(),
  ratePlanId: z.string().optional(),
  addKaraoke: z.string().optional(),
  karaokeUnitId: z.string().optional(),
  karaokePlanId: z.string().optional(),
  karaokeDate: z.string().optional(),
  karaokeStartTime: z.string().optional(),
  karaokeHours: z.string().optional(),
  payNow: z.string().optional(),
  methodId: z.string().optional(),
  paymentNote: z.string().optional(),
});

export async function createBookingAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = createSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const data = parsed.data;

  const db = await getDb();
  const unit = await db.select().from(units).where(eq(units.id, data.unitId)).get();
  if (!unit || unit.isActive !== 1) return { error: "Unit tidak ditemukan." };

  if (unit.accessMode === "villa_private") {
    return {
      error: "Room privat hanya bisa dipesan lewat booking villa terkait.",
    };
  }

  if (data.mode === "nightly" && unit.rentalMode === "hourly") {
    return { error: "Unit ini hanya bisa disewa per jam." };
  }
  if (data.mode === "hourly" && unit.rentalMode === "nightly") {
    return { error: "Unit ini hanya bisa disewa harian." };
  }

  const plans = await db
    .select()
    .from(ratePlans)
    .where(and(eq(ratePlans.unitId, unit.id), eq(ratePlans.isActive, 1)))
    .orderBy(ratePlans.sortOrder);

  const plan =
    plans.find((p) => p.id === data.ratePlanId) ??
    (data.mode === "nightly"
      ? plans.find((p) => p.mode === "nightly")
      : plans.find((p) => p.mode === "hourly") ?? plans.find((p) => p.mode === "package"));

  if (!plan) return { error: "Tarif untuk unit ini belum diatur." };

  const calc = calcBooking({
    mode: data.mode,
    date: data.date,
    checkOutDate: data.checkOutDate,
    startTime: data.startTime,
    hours: toInt(data.hours),
    unit,
    plan,
  });
  if (!calc.ok) return { error: calc.error };

  if (await hasConflict(unit.id, calc.start, calc.blockEnd)) {
    return { error: "Slot villa tersebut sudah terisi pada waktu itu." };
  }

  let karaoke: {
    unitId: string;
    planId: string;
    start: number;
    end: number;
    blockEnd: number;
    price: number;
  } | null = null;

  if (data.addKaraoke === "on" && data.karaokeUnitId) {
    const kUnit = await db
      .select()
      .from(units)
      .where(eq(units.id, data.karaokeUnitId))
      .get();
    if (!kUnit || kUnit.kind !== "karaoke_room" || kUnit.isActive !== 1) {
      return { error: "Room karaoke tidak ditemukan." };
    }

    const kPlans = await db
      .select()
      .from(ratePlans)
      .where(and(eq(ratePlans.unitId, kUnit.id), eq(ratePlans.isActive, 1)))
      .orderBy(ratePlans.sortOrder);
    const kPlan =
      kPlans.find((p) => p.id === data.karaokePlanId) ??
      kPlans.find((p) => p.mode === "hourly") ??
      kPlans.find((p) => p.mode === "package");
    if (!kPlan) return { error: "Tarif room karaoke belum diatur." };

    const kCalc = calcBooking({
      mode: "hourly",
      date: data.karaokeDate || data.date,
      startTime: data.karaokeStartTime || "19:00",
      hours: toInt(data.karaokeHours),
      unit: kUnit,
      plan: kPlan,
    });
    if (!kCalc.ok) return { error: kCalc.error };

    if (!isWithinOperatingHours(kCalc.start, kUnit.openTime, kUnit.closeTime)) {
      return { error: "Jam karaoke di luar jam operasional." };
    }

    if (kUnit.accessMode === "villa_private") {
      if (kUnit.parentUnitId !== unit.id) {
        return { error: "Room karaoke privat bukan milik villa yang dipilih." };
      }
      if (kCalc.start < calc.start || kCalc.end > calc.end) {
        return {
          error: "Karaoke privat harus berada di dalam rentang menginap villa.",
        };
      }
    }

    if (await hasConflict(kUnit.id, kCalc.start, kCalc.blockEnd)) {
      return { error: "Room karaoke sudah terisi pada jam tersebut." };
    }

    karaoke = {
      unitId: kUnit.id,
      planId: kPlan.id,
      start: kCalc.start,
      end: kCalc.end,
      blockEnd: kCalc.blockEnd,
      price: kCalc.price,
    };
  }

  const totalCharges = calc.price + (karaoke?.price ?? 0);
  const payNow = Math.max(0, toInt(data.payNow));
  if (payNow > 0 && !data.methodId) {
    return { error: "Pilih metode pembayaran untuk DP/pembayaran." };
  }
  if (payNow > totalCharges) {
    return { error: "Nominal pembayaran melebihi total tagihan." };
  }

  let methodId: string | null = null;
  if (payNow > 0) {
    const method = await db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.id, data.methodId ?? ""))
      .get();
    if (!method) return { error: "Metode pembayaran tidak valid." };
    methodId = method.id;
  }

  const phone = data.guestPhone?.trim() || null;
  let guestId = "";
  let guestExists = false;
  if (phone) {
    const existing = await db.select().from(guests).where(eq(guests.phone, phone)).get();
    if (existing) {
      guestId = existing.id;
      guestExists = true;
    }
  }
  if (!guestId) guestId = newId();

  const now = Date.now();
  const folioId = newId();
  const bookingId = newId();
  const env = await getEnv();
  const statements: D1PreparedStatement[] = [];

  if (!guestExists) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO guests (id, name, phone, email, created_at) VALUES (?, ?, ?, ?, ?)`,
      ).bind(guestId, data.guestName, phone, data.guestEmail?.trim() || null, now),
    );
  }

  statements.push(
    env.DB.prepare(
      `INSERT INTO folios (id, code, guest_id, status, opened_at, notes) VALUES (?, ?, ?, 'open', ?, ?)`,
    ).bind(folioId, folioCode(), guestId, now, data.notes?.trim() || null),
  );

  statements.push(
    env.DB.prepare(
      `INSERT INTO bookings
        (id, folio_id, unit_id, rate_plan_id, parent_booking_id, start_at, end_at, block_end_at,
         status, hold_expires_at, price, adults, children, nights, source, notes, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 'confirmed', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      bookingId,
      folioId,
      unit.id,
      plan.id,
      calc.start,
      calc.end,
      calc.blockEnd,
      calc.price,
      Math.max(1, toInt(data.adults, 1)),
      Math.max(0, toInt(data.children)),
      calc.nights,
      data.source || "walk_in",
      data.notes?.trim() || null,
      user.id,
      now,
      now,
    ),
  );

  if (karaoke) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO bookings
          (id, folio_id, unit_id, rate_plan_id, parent_booking_id, start_at, end_at, block_end_at,
           status, hold_expires_at, price, adults, children, nights, source, notes, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', NULL, ?, 1, 0, NULL, 'walk_in', NULL, ?, ?, ?)`,
      ).bind(
        newId(),
        folioId,
        karaoke.unitId,
        karaoke.planId,
        bookingId,
        karaoke.start,
        karaoke.end,
        karaoke.blockEnd,
        karaoke.price,
        user.id,
        now,
        now,
      ),
    );
  }

  if (payNow > 0 && methodId) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO payments
          (id, folio_id, booking_id, order_id, method_id, amount, reference_no, proof_key, status,
           paid_at, verified_by, notes, created_at)
         VALUES (?, ?, NULL, NULL, ?, ?, NULL, NULL, 'verified', ?, ?, ?, ?)`,
      ).bind(
        newId(),
        folioId,
        methodId,
        payNow,
        now,
        user.id,
        data.paymentNote?.trim() || null,
        now,
      ),
    );
  }

  try {
    await env.DB.batch(statements);
  } catch (error) {
    return { error: mapDbError(error) };
  }

  revalidatePath("/bookings");
  revalidatePath("/calendar");
  redirect(`/bookings/${bookingId}`);
}

const statusSchema = z.object({
  bookingId: z.string().min(1),
  status: z.enum(["checked_in", "completed", "cancelled", "no_show"]),
  reason: z.string().optional(),
});

const allowedFrom: Record<string, string[]> = {
  checked_in: ["confirmed"],
  completed: ["checked_in", "confirmed"],
  cancelled: ["hold", "confirmed", "checked_in"],
  no_show: ["confirmed"],
};

export async function updateBookingStatusAction(formData: FormData) {
  await requireUser();
  const parsed = statusSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) redirect("/bookings");

  const { bookingId, status, reason } = parsed.data;
  const db = await getDb();
  const booking = await db.select().from(bookings).where(eq(bookings.id, bookingId)).get();
  if (!booking) redirect("/bookings");

  if (!allowedFrom[status]?.includes(booking.status)) {
    redirect(`/bookings/${bookingId}?error=Transisi+status+tidak+valid`);
  }

  const now = Date.now();
  await db
    .update(bookings)
    .set({
      status,
      updatedAt: now,
      ...(status === "cancelled"
        ? { cancelledAt: now, cancelReason: reason?.trim() || "Dibatalkan staf" }
        : {}),
    })
    .where(
      and(
        eq(bookings.id, bookingId),
        inArray(
          bookings.status,
          bookingStatuses.filter((value) => allowedFrom[status].includes(value)),
        ),
      ),
    );

  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  revalidatePath(`/bookings/${bookingId}`);
  redirect(`/bookings/${bookingId}`);
}

const karaokeSchema = z.object({
  folioId: z.string().min(1),
  parentBookingId: z.string().min(1),
  unitId: z.string().min(1),
  ratePlanId: z.string().optional(),
  date: z.string().min(1, "Tanggal wajib diisi."),
  startTime: z.string().min(1, "Jam mulai wajib diisi."),
  hours: z.string().min(1, "Durasi wajib diisi."),
});

export async function addKaraokeAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = karaokeSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const data = parsed.data;

  const db = await getDb();
  const parent = await db
    .select({ booking: bookings, unit: units })
    .from(bookings)
    .leftJoin(units, eq(units.id, bookings.unitId))
    .where(eq(bookings.id, data.parentBookingId))
    .get();
  if (!parent) return { error: "Booking villa tidak ditemukan." };
  if (!["confirmed", "checked_in"].includes(parent.booking.status)) {
    return { error: "Booking villa tidak aktif." };
  }

  const kUnit = await db.select().from(units).where(eq(units.id, data.unitId)).get();
  if (!kUnit || kUnit.kind !== "karaoke_room") {
    return { error: "Room karaoke tidak ditemukan." };
  }

  const plans = await db
    .select()
    .from(ratePlans)
    .where(and(eq(ratePlans.unitId, kUnit.id), eq(ratePlans.isActive, 1)))
    .orderBy(ratePlans.sortOrder);
  const plan =
    plans.find((p) => p.id === data.ratePlanId) ??
    plans.find((p) => p.mode === "hourly") ??
    plans.find((p) => p.mode === "package");
  if (!plan) return { error: "Tarif room karaoke belum diatur." };

  const calc = calcBooking({
    mode: "hourly",
    date: data.date,
    startTime: data.startTime,
    hours: toInt(data.hours),
    unit: kUnit,
    plan,
  });
  if (!calc.ok) return { error: calc.error };

  if (!isWithinOperatingHours(calc.start, kUnit.openTime, kUnit.closeTime)) {
    return { error: "Jam karaoke di luar jam operasional." };
  }

  if (kUnit.accessMode === "villa_private") {
    if (kUnit.parentUnitId !== parent.booking.unitId) {
      return { error: "Room ini bukan milik villa tersebut." };
    }
    if (calc.start < parent.booking.startAt || calc.end > parent.booking.endAt) {
      return { error: "Karaoke harus di dalam rentang menginap villa." };
    }
  }

  if (await hasConflict(kUnit.id, calc.start, calc.blockEnd)) {
    return { error: "Room karaoke sudah terisi pada jam tersebut." };
  }

  const now = Date.now();
  try {
    await db.insert(bookings).values({
      id: newId(),
      folioId: data.folioId,
      unitId: kUnit.id,
      ratePlanId: plan.id,
      parentBookingId: parent.booking.id,
      startAt: calc.start,
      endAt: calc.end,
      blockEndAt: calc.blockEnd,
      status: "confirmed",
      price: calc.price,
      adults: 1,
      children: 0,
      nights: null,
      source: "walk_in",
      createdBy: user.id,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    return { error: mapDbError(error) };
  }

  revalidatePath(`/bookings/${parent.booking.id}`);
  revalidatePath("/karaoke");
  redirect(`/bookings/${parent.booking.id}`);
}

const paymentSchema = z.object({
  folioId: z.string().min(1),
  methodId: z.string().min(1, "Pilih metode pembayaran."),
  amount: z.string().min(1, "Nominal wajib diisi."),
  referenceNo: z.string().optional(),
  notes: z.string().optional(),
  returnTo: z.string().optional(),
  bookingId: z.string().optional(),
});

export async function addPaymentAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = paymentSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const data = parsed.data;

  const amount = toInt(data.amount);
  if (amount <= 0) return { error: "Nominal harus lebih dari 0." };

  const db = await getDb();
  const folio = await db.select().from(folios).where(eq(folios.id, data.folioId)).get();
  if (!folio) return { error: "Folio tidak ditemukan." };
  if (folio.status !== "open") return { error: "Folio sudah ditutup." };

  const method = await db
    .select()
    .from(paymentMethods)
    .where(eq(paymentMethods.id, data.methodId))
    .get();
  if (!method) return { error: "Metode pembayaran tidak valid." };

  const now = Date.now();
  await db.insert(payments).values({
    id: newId(),
    folioId: data.folioId,
    bookingId: data.bookingId || null,
    methodId: data.methodId,
    amount,
    referenceNo: data.referenceNo?.trim() || null,
    status: "verified",
    paidAt: now,
    verifiedBy: user.id,
    notes: data.notes?.trim() || null,
    createdAt: now,
  });

  revalidatePath(`/bookings/${data.bookingId ?? ""}`);
  revalidatePath("/payments");
  redirect(data.returnTo || (data.bookingId ? `/bookings/${data.bookingId}` : "/payments"));
}

export async function closeFolioAction(formData: FormData) {
  await requireUser();
  const folioId = String(formData.get("folioId") ?? "");
  const returnTo = String(formData.get("returnTo") ?? "/bookings");
  if (!folioId) redirect(returnTo);

  const db = await getDb();
  await db
    .update(folios)
    .set({ status: "closed", closedAt: Date.now() })
    .where(and(eq(folios.id, folioId), eq(folios.status, "open")));

  revalidatePath(returnTo);
  redirect(returnTo);
}
