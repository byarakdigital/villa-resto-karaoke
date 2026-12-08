import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export const TZ = "Asia/Jakarta";

/** Konversi tanggal + jam lokal (WIB) menjadi epoch milidetik UTC. */
export function zonedToEpoch(date: string, time: string) {
  return fromZonedTime(`${date}T${time}:00`, TZ).getTime();
}

export function nowMs() {
  return Date.now();
}

/** Tanggal lokal YYYY-MM-DD dari sebuah epoch. */
export function localDate(ms: number) {
  return formatInTimeZone(new Date(ms), TZ, "yyyy-MM-dd");
}

export function localTime(ms: number) {
  return formatInTimeZone(new Date(ms), TZ, "HH:mm");
}

export function formatDate(ms: number, pattern = "dd MMM yyyy") {
  return formatInTimeZone(new Date(ms), TZ, pattern);
}

export function formatDateTime(ms: number) {
  return formatInTimeZone(new Date(ms), TZ, "dd MMM yyyy HH:mm");
}

export function formatTime(ms: number) {
  return formatInTimeZone(new Date(ms), TZ, "HH:mm");
}

export function formatDayName(ms: number) {
  return formatInTimeZone(new Date(ms), TZ, "EEEE");
}

export function todayLocalDate() {
  return localDate(Date.now());
}

/** Rentang satu hari lokal [00:00, 24:00). WIB tidak memakai DST. */
export function dayRange(date: string) {
  const start = zonedToEpoch(date, "00:00");
  return { start, end: start + 24 * 60 * 60 * 1000 };
}

export function addDaysStr(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Selisih hari kalender antara dua tanggal YYYY-MM-DD. */
export function diffDays(from: string, to: string) {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export function minutesBetween(start: number, end: number) {
  return Math.round((end - start) / 60000);
}

/** Rentang bulan penuh dari sebuah tanggal. */
export function monthRange(date: string) {
  const first = `${date.slice(0, 7)}-01`;
  const nextMonthDate = new Date(`${first}T00:00:00Z`);
  nextMonthDate.setUTCMonth(nextMonthDate.getUTCMonth() + 1);
  return {
    start: zonedToEpoch(first, "00:00"),
    end: zonedToEpoch(nextMonthDate.toISOString().slice(0, 10), "00:00"),
    first,
    last: addDaysStr(nextMonthDate.toISOString().slice(0, 10), -1),
  };
}

export function isSameLocalDay(a: number, b: number) {
  return localDate(a) === localDate(b);
}

/** Apakah jam lokal berada dalam jam operasional (mendukung lewat tengah malam). */
export function isWithinOperatingHours(ms: number, openTime: string, closeTime: string) {
  const t = localTime(ms);
  if (openTime <= closeTime) return t >= openTime && t <= closeTime;
  return t >= openTime || t <= closeTime;
}
