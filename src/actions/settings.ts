"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, getEnv } from "@/db";
import { appSettings, paymentMethods, users } from "@/db/schema";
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
