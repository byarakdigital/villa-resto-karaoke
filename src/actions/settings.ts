"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, getEnv } from "@/db";
import { appSettings, paymentMethods, ratePlans, units, users } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { newId } from "@/lib/utils";

export async function saveSettingsAction(formData: FormData) {
  await requireRole(["owner", "admin"]);

  const text = (key: string, fallback = "") =>
    String(formData.get(key) ?? fallback).trim();
  const percentToBp = (key: string) => {
    const value = Number(formData.get(key) ?? 0);
    return String(Number.isFinite(value) ? Math.round(value * 100) : 0);
  };

  const entries: [string, string][] = [
    ["business_name", text("business_name", "Villa Resto Karaoke")],
    ["business_tagline", text("business_tagline")],
    ["business_address", text("business_address")],
    ["business_phone", text("business_phone")],
    ["invoice_prefix", text("invoice_prefix", "INV")],
    ["booking_hold_minutes", String(Math.max(1, Number(formData.get("booking_hold_minutes") ?? 15)))],
    ["tax_enabled", formData.get("tax_enabled") === "on" ? "1" : "0"],
    ["tax_inclusive", formData.get("tax_inclusive") === "on" ? "1" : "0"],
    ["tax_percent_bp", percentToBp("tax_percent")],
    ["service_enabled", formData.get("service_enabled") === "on" ? "1" : "0"],
    ["service_percent_bp", percentToBp("service_percent")],
  ];

  const env = await getEnv();
  await env.DB.batch(
    entries.map(([key, value]) =>
      env.DB.prepare(
        `INSERT INTO app_settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      ).bind(key, value),
    ),
  );

  revalidatePath("/settings");
  revalidatePath("/cafe/pos");
  redirect("/settings?saved=1");
}

export async function addUserAction(formData: FormData) {
  await requireRole(["owner", "admin"]);
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "front_desk");

  if (!name || !email || password.length < 6) {
    redirect("/settings?error=Nama,+email,+dan+password+(min+6)+wajib+diisi");
  }
  if (!["owner", "admin", "front_desk", "karaoke", "cafe"].includes(role)) {
    redirect("/settings?error=Role+tidak+valid");
  }

  const db = await getDb();
  const existing = await db.select().from(users).where(eq(users.email, email)).get();
  if (existing) redirect("/settings?error=Email+sudah+terdaftar");

  await db.insert(users).values({
    id: newId(),
    name,
    email,
    passwordHash: await hashPassword(password),
    role: role as "owner" | "admin" | "front_desk" | "karaoke" | "cafe",
    isActive: 1,
    createdAt: Date.now(),
  });

  revalidatePath("/settings");
  redirect("/settings?saved=1");
}

export async function addPaymentMethodAction(formData: FormData) {
  await requireRole(["owner", "admin"]);
  const name = String(formData.get("name") ?? "").trim();
  const kind = String(formData.get("kind") ?? "cash");
  const accountInfo = String(formData.get("account_info") ?? "").trim();

  if (!name) redirect("/settings?error=Nama+metode+wajib+diisi");
  if (!["cash", "bank_transfer", "qris", "card", "other"].includes(kind)) {
    redirect("/settings?error=Jenis+metode+tidak+valid");
  }

  const db = await getDb();
  await db.insert(paymentMethods).values({
    id: newId(),
    name,
    kind: kind as "cash" | "bank_transfer" | "qris" | "card" | "other",
    accountInfo: accountInfo || null,
    isActive: 1,
    sortOrder: 99,
  });

  revalidatePath("/settings");
  revalidatePath("/cafe/pos");
  redirect("/settings?saved=1");
}

export async function addUnitAction(formData: FormData) {
  await requireRole(["owner", "admin"]);
  const name = String(formData.get("name") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const kind = String(formData.get("kind") ?? "villa");
  const rentalMode = String(formData.get("rental_mode") ?? "nightly");
  const accessMode = String(formData.get("access_mode") ?? "public");
  const parentUnitId = String(formData.get("parent_unit_id") ?? "").trim() || null;
  const capacity = Math.max(1, Math.round(Number(formData.get("capacity") ?? 1)));
  const checkInTime = String(formData.get("check_in_time") ?? "14:00");
  const checkOutTime = String(formData.get("check_out_time") ?? "12:00");
  const openTime = String(formData.get("open_time") ?? "00:00");
  const closeTime = String(formData.get("close_time") ?? "23:59");
  const bufferMinutes = Math.max(0, Math.round(Number(formData.get("buffer_minutes") ?? 0)));
  const price = Math.max(0, Math.round(Number(formData.get("price") ?? 0)));
  const planMode = String(formData.get("plan_mode") ?? "nightly");

  if (!name || !code) redirect("/settings?error=Nama+dan+kode+unit+wajib+diisi");
  if (!["villa", "karaoke_room"].includes(kind)) redirect("/settings?error=Jenis+unit+tidak+valid");
  if (!["nightly", "hourly", "mixed"].includes(rentalMode)) {
    redirect("/settings?error=Mode+sewa+tidak+valid");
  }
  if (!["nightly", "hourly", "package", "half_day"].includes(planMode)) {
    redirect("/settings?error=Mode+tarif+tidak+valid");
  }

  const db = await getDb();
  const existing = await db.select().from(units).where(eq(units.code, code)).get();
  if (existing) redirect("/settings?error=Kode+unit+sudah+dipakai");

  const unitId = newId();
  const now = Date.now();
  const env = await getEnv();
  const statements = [
    env.DB.prepare(
      `INSERT INTO units
        (id, kind, code, name, description, capacity, rental_mode, access_mode, parent_unit_id,
         check_in_time, check_out_time, open_time, close_time, buffer_minutes, is_active, sort_order, created_at)
       VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 99, ?)`,
    ).bind(
      unitId,
      kind,
      code,
      name,
      capacity,
      rentalMode,
      accessMode,
      parentUnitId,
      checkInTime,
      checkOutTime,
      openTime,
      closeTime,
      bufferMinutes,
      now,
    ),
    env.DB.prepare(
      `INSERT INTO rate_plans
        (id, unit_id, name, mode, duration_minutes, price, min_duration_minutes, extra_hour_price,
         days_of_week, valid_from, valid_to, is_active, sort_order)
       VALUES (?, ?, ?, ?, NULL, ?, 0, NULL, NULL, NULL, NULL, 1, 1)`,
    ).bind(
      newId(),
      unitId,
      planMode === "nightly" ? "Harian" : "Per Jam",
      planMode,
      price,
    ),
  ];

  try {
    await env.DB.batch(statements);
  } catch {
    redirect("/settings?error=Gagal+menyimpan+unit");
  }

  revalidatePath("/settings");
  redirect("/settings?saved=1");
}
