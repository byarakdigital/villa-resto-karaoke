"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { getDb, getEnv } from "@/db";
import { bookings, ratePlans, units } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { newId } from "@/lib/utils";

const UNIT_KINDS = ["villa", "karaoke_room"] as const;
const RENTAL_MODES = ["nightly", "hourly", "mixed"] as const;
const ACCESS_MODES = ["public", "villa_private"] as const;
const PLAN_MODES = ["nightly", "hourly", "package", "half_day"] as const;

type UnitKind = (typeof UNIT_KINDS)[number];
type RentalMode = (typeof RENTAL_MODES)[number];
type AccessMode = (typeof ACCESS_MODES)[number];
type PlanMode = (typeof PLAN_MODES)[number];

function int(value: FormDataEntryValue | null, fallback = 0) {
  const n = Math.round(Number(value ?? fallback));
  return Number.isFinite(n) ? n : fallback;
}

function text(value: FormDataEntryValue | null) {
  return String(value ?? "").trim();
}

function fail(message: string): never {
  redirect(`/units?error=${encodeURIComponent(message)}`);
}

function revalidateAll() {
  revalidatePath("/units");
  revalidatePath("/settings");
  revalidatePath("/bookings/new");
  revalidatePath("/bookings");
  revalidatePath("/karaoke");
  revalidatePath("/calendar");
}

/** Validasi induk villa untuk room privat. */
async function resolveParent(
  kind: UnitKind,
  accessMode: AccessMode,
  parentUnitId: string | null,
  selfId?: string,
) {
  if (kind === "villa" || accessMode !== "villa_private") return null;
  if (!parentUnitId) fail("Room privat wajib memilih villa induk.");
  if (selfId && parentUnitId === selfId) fail("Unit tidak boleh menjadi induk dirinya sendiri.");

  const db = await getDb();
  const parent = await db.select().from(units).where(eq(units.id, parentUnitId)).get();
  if (!parent || parent.kind !== "villa") {
    fail("Villa induk tidak ditemukan.");
  }
  return parentUnitId;
}

function readPlan(formData: FormData) {
  const name = text(formData.get("plan_name"));
  const mode = text(formData.get("plan_mode")) as PlanMode;
  const price = Math.max(0, int(formData.get("plan_price")));
  const durationMinutes = Math.max(0, int(formData.get("plan_duration")));
  const minDurationMinutes = Math.max(0, int(formData.get("plan_min_duration")));
  const extraHourPrice = Math.max(0, int(formData.get("plan_extra_hour")));

  if (!name) fail("Nama tarif wajib diisi.");
  if (!PLAN_MODES.includes(mode)) fail("Mode tarif tidak valid.");
  if (mode === "package" && durationMinutes < 1) {
    fail("Paket wajib punya durasi termasuk (menit).");
  }

  return {
    name,
    mode,
    price,
    durationMinutes: mode === "package" ? durationMinutes : null,
    minDurationMinutes: mode === "hourly" ? minDurationMinutes : 0,
    extraHourPrice:
      mode === "package" || mode === "hourly" ? extraHourPrice || null : null,
  };
}

export async function createUnitAction(formData: FormData) {
  await requireRole(["owner", "admin"]);

  const name = text(formData.get("name"));
  const code = text(formData.get("code")).toUpperCase();
  const kind = text(formData.get("kind")) as UnitKind;
  const rentalMode = text(formData.get("rental_mode")) as RentalMode;
  const accessMode = text(formData.get("access_mode")) as AccessMode;
  const parentUnitId = text(formData.get("parent_unit_id")) || null;
  const capacity = Math.max(1, int(formData.get("capacity"), 1));
  const bufferMinutes = Math.max(0, int(formData.get("buffer_minutes")));
  const sortOrder = int(formData.get("sort_order"), 99);
  const description = text(formData.get("description")) || null;
  const checkInTime = text(formData.get("check_in_time")) || "14:00";
  const checkOutTime = text(formData.get("check_out_time")) || "12:00";
  const openTime = text(formData.get("open_time")) || "00:00";
  const closeTime = text(formData.get("close_time")) || "23:59";

  if (!name) fail("Nama unit wajib diisi.");
  if (!code) fail("Kode unit wajib diisi.");
  if (!UNIT_KINDS.includes(kind)) fail("Jenis unit tidak valid.");
  if (!RENTAL_MODES.includes(rentalMode)) fail("Mode sewa tidak valid.");
  if (!ACCESS_MODES.includes(accessMode)) fail("Mode akses tidak valid.");
  if (kind === "villa" && accessMode === "villa_private") {
    fail("Villa tidak bisa memakai akses privat.");
  }

  const resolvedParent = await resolveParent(kind, accessMode, parentUnitId);

  const db = await getDb();
  const existing = await db.select().from(units).where(eq(units.code, code)).get();
  if (existing) fail(`Kode unit "${code}" sudah dipakai.`);

  const unitId = newId();
  const now = Date.now();
  const env = await getEnv();
  const statements: D1PreparedStatement[] = [
    env.DB.prepare(
      `INSERT INTO units
        (id, kind, code, name, description, capacity, rental_mode, access_mode, parent_unit_id,
         check_in_time, check_out_time, open_time, close_time, buffer_minutes, is_active, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    ).bind(
      unitId,
      kind,
      code,
      name,
      description,
      capacity,
      rentalMode,
      kind === "villa" ? "public" : accessMode,
      kind === "villa" ? null : resolvedParent,
      checkInTime,
      checkOutTime,
      openTime,
      closeTime,
      bufferMinutes,
      sortOrder,
      now,
    ),
  ];

  // Tarif awal bersifat opsional; bisa ditambah lagi dari kartu unit.
  if (text(formData.get("plan_name"))) {
    const plan = readPlan(formData);
    statements.push(
      env.DB.prepare(
        `INSERT INTO rate_plans
          (id, unit_id, name, mode, duration_minutes, price, min_duration_minutes, extra_hour_price,
           days_of_week, valid_from, valid_to, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, 1, 1)`,
      ).bind(
        newId(),
        unitId,
        plan.name,
        plan.mode,
        plan.durationMinutes,
        plan.price,
        plan.minDurationMinutes,
        plan.extraHourPrice,
      ),
    );
  }

  // D1 tidak punya transaksi interaktif; batch menjaga unit + tarif konsisten.
  await env.DB.batch(statements);

  revalidateAll();
  redirect("/units?saved=1");
}

export async function updateUnitAction(formData: FormData) {
  await requireRole(["owner", "admin"]);

  const id = text(formData.get("unitId"));
  if (!id) fail("Unit tidak ditemukan.");

  const db = await getDb();
  const unit = await db.select().from(units).where(eq(units.id, id)).get();
  if (!unit) fail("Unit tidak ditemukan.");

  const name = text(formData.get("name"));
  const code = text(formData.get("code")).toUpperCase();
  const capacity = Math.max(1, int(formData.get("capacity"), 1));
  const bufferMinutes = Math.max(0, int(formData.get("buffer_minutes")));
  const sortOrder = int(formData.get("sort_order"), unit.sortOrder);
  const description = text(formData.get("description")) || null;

  if (!name) fail("Nama unit wajib diisi.");
  if (!code) fail("Kode unit wajib diisi.");

  const duplicate = await db
    .select()
    .from(units)
    .where(and(eq(units.code, code), ne(units.id, id)))
    .get();
  if (duplicate) fail(`Kode unit "${code}" sudah dipakai.`);

  let accessMode = unit.accessMode as AccessMode;
  let parentUnitId = unit.parentUnitId;
  if (unit.kind === "karaoke_room") {
    accessMode = text(formData.get("access_mode")) as AccessMode;
    if (!ACCESS_MODES.includes(accessMode)) fail("Mode akses tidak valid.");
    const rawParent = text(formData.get("parent_unit_id")) || null;
    parentUnitId = await resolveParent(unit.kind, accessMode, rawParent, id);
  }

  await db
    .update(units)
    .set({
      name,
      code,
      description,
      capacity,
      accessMode,
      parentUnitId,
      checkInTime: text(formData.get("check_in_time")) || unit.checkInTime,
      checkOutTime: text(formData.get("check_out_time")) || unit.checkOutTime,
      openTime: text(formData.get("open_time")) || unit.openTime,
      closeTime: text(formData.get("close_time")) || unit.closeTime,
      bufferMinutes,
      sortOrder,
    })
    .where(eq(units.id, id));

  revalidateAll();
  redirect("/units?saved=1");
}

export async function toggleUnitActiveAction(formData: FormData) {
  await requireRole(["owner", "admin"]);
  const id = text(formData.get("unitId"));

  const db = await getDb();
  const unit = await db.select().from(units).where(eq(units.id, id)).get();
  if (!unit) fail("Unit tidak ditemukan.");

  await db
    .update(units)
    .set({ isActive: unit.isActive === 1 ? 0 : 1 })
    .where(eq(units.id, id));

  revalidateAll();
  redirect("/units?saved=1");
}

export async function addRatePlanAction(formData: FormData) {
  await requireRole(["owner", "admin"]);
  const unitId = text(formData.get("unitId"));
  if (!unitId) fail("Unit tidak ditemukan.");

  const db = await getDb();
  const unit = await db.select().from(units).where(eq(units.id, unitId)).get();
  if (!unit) fail("Unit tidak ditemukan.");

  const plan = readPlan(formData);
  const existingPlans = await db
    .select()
    .from(ratePlans)
    .where(eq(ratePlans.unitId, unitId));
  const nextSort =
    existingPlans.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1;

  await db.insert(ratePlans).values({
    id: newId(),
    unitId,
    name: plan.name,
    mode: plan.mode,
    durationMinutes: plan.durationMinutes,
    price: plan.price,
    minDurationMinutes: plan.minDurationMinutes,
    extraHourPrice: plan.extraHourPrice,
    isActive: 1,
    sortOrder: nextSort,
  });

  revalidateAll();
  redirect("/units?saved=1");
}

export async function updateRatePlanAction(formData: FormData) {
  await requireRole(["owner", "admin"]);
  const planId = text(formData.get("planId"));
  if (!planId) fail("Tarif tidak ditemukan.");

  const db = await getDb();
  const existing = await db
    .select()
    .from(ratePlans)
    .where(eq(ratePlans.id, planId))
    .get();
  if (!existing) fail("Tarif tidak ditemukan.");

  const plan = readPlan(formData);

  await db
    .update(ratePlans)
    .set({
      name: plan.name,
      mode: plan.mode,
      durationMinutes: plan.durationMinutes,
      price: plan.price,
      minDurationMinutes: plan.minDurationMinutes,
      extraHourPrice: plan.extraHourPrice,
    })
    .where(eq(ratePlans.id, planId));

  revalidateAll();
  redirect("/units?saved=1");
}

export async function toggleRatePlanActiveAction(formData: FormData) {
  await requireRole(["owner", "admin"]);
  const planId = text(formData.get("planId"));

  const db = await getDb();
  const plan = await db
    .select()
    .from(ratePlans)
    .where(eq(ratePlans.id, planId))
    .get();
  if (!plan) fail("Tarif tidak ditemukan.");

  await db
    .update(ratePlans)
    .set({ isActive: plan.isActive === 1 ? 0 : 1 })
    .where(eq(ratePlans.id, planId));

  revalidateAll();
  redirect("/units?saved=1");
}

export async function deleteRatePlanAction(formData: FormData) {
  await requireRole(["owner", "admin"]);
  const planId = text(formData.get("planId"));

  const db = await getDb();
  const used = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(eq(bookings.ratePlanId, planId))
    .limit(1)
    .get();
  if (used) fail("Tarif sudah dipakai booking. Nonaktifkan saja agar riwayat tetap utuh.");

  await db.delete(ratePlans).where(eq(ratePlans.id, planId));

  revalidateAll();
  redirect("/units?saved=1");
}
