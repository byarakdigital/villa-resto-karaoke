import Link from "next/link";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { and, eq, gt, inArray, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, folios, guests, units } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import {
  formatDate,
  formatTime,
  localDate,
  todayLocalDate,
  addDaysStr,
  dayRange,
} from "@/lib/time";
import { bookingStatusMeta } from "@/lib/status";
import { Badge, Card, PageHeader, buttonClass } from "@/components/ui";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  await requireUser();
  const params = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.date ?? "")
    ? (params.date as string)
    : todayLocalDate();
  const { start, end } = dayRange(date);
  const db = await getDb();

  const [unitRows, bookingRows] = await Promise.all([
    db
      .select()
      .from(units)
      .where(eq(units.isActive, 1))
      .orderBy(units.kind, units.sortOrder),
    db
      .select({ booking: bookings, unit: units, guest: guests })
      .from(bookings)
      .leftJoin(units, eq(units.id, bookings.unitId))
      .leftJoin(folios, eq(folios.id, bookings.folioId))
      .leftJoin(guests, eq(guests.id, folios.guestId))
      .where(
        and(
          lt(bookings.startAt, end),
          gt(bookings.endAt, start),
          inArray(bookings.status, ["hold", "confirmed", "checked_in", "completed"]),
        ),
      )
      .orderBy(bookings.startAt),
  ]);

  const villas = unitRows.filter((u) => u.kind === "villa");
  const rooms = unitRows.filter((u) => u.kind === "karaoke_room");
  const now = Date.now();
  const nowPercent = ((now - start) / (end - start)) * 100;
  const showNow = localDate(now) === date;

  const renderUnit = (unit: (typeof unitRows)[number]) => {
    const rows = bookingRows.filter((row) => row.booking.unitId === unit.id);
    return (
      <div key={unit.id} className="flex items-stretch border-b border-slate-100 last:border-0">
        <div className="w-36 shrink-0 border-r border-slate-100 px-3 py-3">
          <p className="truncate text-sm font-semibold text-slate-800">{unit.name}</p>
          <p className="text-[11px] text-slate-400">
            {unit.kind === "villa" ? "Villa" : "Karaoke"} · {unit.capacity} org
          </p>
        </div>
        <div className="relative h-16 flex-1">
          <div className="absolute inset-0 flex">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex-1 border-r border-dashed border-slate-100 last:border-0" />
            ))}
          </div>
          {showNow && nowPercent >= 0 && nowPercent <= 100 ? (
            <div
              className="absolute inset-y-0 z-10 w-px bg-rose-500"
              style={{ left: `${nowPercent}%` }}
            >
              <span className="absolute -top-0.5 left-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-rose-500" />
            </div>
          ) : null}
          {rows.map((row) => {
            const left = Math.max(0, ((row.booking.startAt - start) / (end - start)) * 100);
            const right = Math.min(100, ((row.booking.endAt - start) / (end - start)) * 100);
            const width = Math.max(2, right - left);
            const isRoom = row.unit?.kind === "karaoke_room";
            const meta = bookingStatusMeta[row.booking.status];
            const color = isRoom
              ? row.booking.status === "hold"
                ? "bg-violet-300 text-violet-950"
                : "bg-violet-500 text-white"
              : row.booking.status === "checked_in"
                ? "bg-emerald-600 text-white"
                : row.booking.status === "hold"
                  ? "bg-amber-300 text-amber-950"
                  : row.booking.status === "completed"
                    ? "bg-slate-300 text-slate-700"
                    : "bg-emerald-500 text-white";
            return (
              <Link
                key={row.booking.id}
                href={`/bookings/${row.booking.id}`}
                title={`${row.guest?.name ?? "Tamu"} · ${formatTime(row.booking.startAt)}–${formatTime(row.booking.endAt)} · ${meta.label}`}
                className={cn(
                  "absolute inset-y-2 z-20 flex flex-col justify-center overflow-hidden rounded-md px-2 text-[11px] font-medium shadow-sm transition hover:brightness-105",
                  color,
                )}
                style={{ left: `${left}%`, width: `${width}%` }}
              >
                <span className="truncate">{row.guest?.name ?? "Tamu"}</span>
                <span className="truncate opacity-80">
                  {formatTime(row.booking.startAt)}–{formatTime(row.booking.endAt)}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div>
      <PageHeader
        title="Kalender & Ketersediaan"
        description="Timeline villa dan room karaoke per jam."
        actions={
          <>
            <Link
              href={`/calendar?date=${addDaysStr(date, -1)}`}
              className={buttonClass("outline", "sm")}
            >
              <ChevronLeft className="h-4 w-4" /> Sebelumnya
            </Link>
            <form action="/calendar" className="flex items-center gap-2">
              <input
                type="date"
                name="date"
                defaultValue={date}
                className="h-8 rounded-lg border border-slate-300 px-2 text-xs"
              />
              <button className={buttonClass("secondary", "sm")}>Lihat</button>
            </form>
            <Link
              href={`/calendar?date=${addDaysStr(date, 1)}`}
              className={buttonClass("outline", "sm")}
            >
              Berikutnya <ChevronRight className="h-4 w-4" />
            </Link>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" />
          {formatDate(start, "EEEE, dd MMMM yyyy")}
        </span>
        <span className="hidden items-center gap-1 sm:inline-flex">
          <span className="h-2.5 w-2.5 rounded bg-emerald-500" /> Villa
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded bg-violet-500" /> Karaoke
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded bg-amber-300" /> Hold
        </span>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <div className="min-w-[840px]">
            <div className="flex border-b border-slate-100 bg-slate-50/70">
              <div className="w-36 shrink-0 border-r border-slate-100 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Unit
              </div>
              <div className="flex flex-1">
                {["00:00", "06:00", "12:00", "18:00", "24:00"].map((label, index) => (
                  <div
                    key={label}
                    className={cn(
                      "py-2 text-[11px] text-slate-400",
                      index === 4 ? "pr-2 text-right" : "pl-2",
                    )}
                    style={{ width: index === 4 ? "auto" : "25%" }}
                  >
                    {label}
                  </div>
                ))}
              </div>
            </div>

            {villas.length > 0 ? (
              <>
                <div className="bg-slate-50/50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Villa
                </div>
                {villas.map(renderUnit)}
              </>
            ) : null}
            {rooms.length > 0 ? (
              <>
                <div className="bg-slate-50/50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Karaoke
                </div>
                {rooms.map(renderUnit)}
              </>
            ) : null}
          </div>
        </div>
      </Card>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Klik blok untuk membuka detail booking. Slot yang tumpang tindih otomatis
          ditolak sistem.
        </p>
        <Link href={`/bookings/new?date=${date}`} className={buttonClass("primary", "sm")}>
          Booking pada tanggal ini
        </Link>
      </div>
    </div>
  );
}
