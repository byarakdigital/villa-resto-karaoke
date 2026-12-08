import { getDb } from "@/db";
import { appSettings } from "@/db/schema";

export type Settings = Record<string, string>;

export async function getSettings(): Promise<Settings> {
  const db = await getDb();
  const rows = await db.select().from(appSettings);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export function settingNumber(settings: Settings, key: string, fallback = 0) {
  const n = Number(settings[key]);
  return Number.isFinite(n) ? n : fallback;
}

export function settingBool(settings: Settings, key: string) {
  return settings[key] === "1" || settings[key] === "true";
}
