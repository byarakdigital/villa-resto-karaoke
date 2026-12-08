import Link from "next/link";
import { ChevronLeft, ChevronRight, Lock, Mic2 } from "lucide-react";
import { and, eq, gt, inArray, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, folios, guests, units } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getPaymentMethods, getUnitsWithPlans } from "@/lib/queries";
import { bookingStatusMeta } from "@/lib/status";
import { formatDate, formatTime, addDaysStr, dayRange, todayLocalDate } from "@/lib/time";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  buttonClass,
} from "@/components/ui";
import { KaraokeWalkInForm } from "./walkin-form";

export const dynamic = "force-dynamic";

export default async function KaraokePage({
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
  const [allUnits, methods, bookingRows] = await Promise.all([
    getUnitsWithPlans(),
    getPaymentMethods(),
    db
      .select({ booking: bookings, guest: guests, unit: units })
      .from(bookings)
      .leftJoin(units, eq(units.id, bookings.unitId))
      .leftJoin(folios, eq(folios.id, bookings.folioId))
      .leftJoin(guests, eq(guests.id, folios.guestId))
      .where(
        and(
          lt(bookings.startAt, end),
          gt(bookings.endAt, start),
          inArray(bookings.status, ["confirmed", "checked_in", "completed"]),
        ),
      )
      .orderBy(bookings.startAt),
  ]);

  const rooms = allUnits.filter((u) => u.kind === "karaoke_room");
  const publicRooms = rooms.filter((r) => r.accessMode === "public");
  const parentNames = new Map(
    allUnits.filter((u) => u.kind === "villa").map((u) => [u.id, u.name]),
  );
  const now = Date.now();

  return (
    <div>
      <PageHeader
        title="Karaoke"
        description={`Papan jadwal room · ${formatDate(start, "EEEE, dd MMMM yyyy")}`}
        actions={
          <>
            <Link
              href={`/karaoke?date=${addDaysStr(date, -1)}`}
              className={buttonClass("outline", "sm")}
            >
              <ChevronLeft className="h-4 w-4" /> Sebelumnya
            </Link>
            <Link
              href={`/karaoke?date=${addDaysStr(date, 1)}`}
              className={buttonClass("outline", "sm")}
            >
              Berikutnya <ChevronRight className="h-4 w-4" />
            </Link>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-3">
          {rooms.length === 0 ? (
            <Card>
              <EmptyState title="Belum ada room karaoke" />
            </Card>
          ) : (
            rooms.map((room) => {
              const sessions = bookingRows.filter(
                (row) => row.booking.unitId === room.id,
              );
              const isPrivate = room.accessMode === "villa_private";
              return (
                <Card key={room.id}>
                  <CardHeader
                    title={room.name}
                    description={`${room.openTime}–${room.closeTime} · ${room.capacity} orang${
                      isPrivate
                        ? ` · privat ${parentNames.get(room.parentUnitId ?? "") ?? "villa"}`
                        : " · publik"
                    }`}
                    action={
                      isPrivate ? (
                        <Badge tone="violet">
                          <Lock className="h-3 w-3" /> Privat
                        </Badge>
                      ) : (
                        <Badge tone="green">Publik</Badge>
                      )
                    }
                  />
                  <div className="p-4">
                    {sessions.length === 0 ? (
                      <p className="py-2 text-sm text-slate-400">
                        Belum ada sesi pada tanggal ini.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {sessions.map((row) => {
                          const meta = bookingStatusMeta[row.booking.status];
                          const ongoing =
                            row.booking.startAt <= now && row.booking.endAt > now;
                          return (
                            <li
                              key={row.booking.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold text-slate-600">
                                    {formatTime(row.booking.startAt)}–
                                    {formatTime(row.booking.endAt)}
                                  </span>
                                  {ongoing ? <Badge tone="green">Berlangsung</Badge> : null}
                                </div>
                                <Link
                                  href={`/bookings/${row.booking.id}`}
                                  className="truncate text-sm font-medium text-slate-800 hover:text-emerald-600"
                                >
                                  {row.guest?.name ?? "Tamu"}
                                </Link>
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge tone={meta.tone}>{meta.label}</Badge>
                                <Link
                                  href={`/bookings/${row.booking.id}`}
                                  className="text-xs font-semibold text-emerald-600 hover:underline"
                                >
                                  Detail
                                </Link>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </Card>
              );
            })
          )}
          <p className="text-[11px] text-slate-400">
            Room privat hanya dapat dipesan dari booking villa terkait. Sesi yang
            tumpang tindih otomatis ditolak.
          </p>
        </div>

        <div className="lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader
              title="Booking karaoke walk-in"
              description="Room publik, tanpa villa."
            />
            {publicRooms.length === 0 ? (
              <div className="p-5 text-sm text-slate-500">
                Tidak ada room publik. Tambahkan room di Pengaturan.
              </div>
            ) : (
              <KaraokeWalkInForm
                rooms={publicRooms.map((room) => ({
                  id: room.id,
                  name: room.name,
                  accessMode: room.accessMode,
                  checkInTime: room.checkInTime,
                  checkOutTime: room.checkOutTime,
                  openTime: room.openTime,
                  closeTime: room.closeTime,
                  bufferMinutes: room.bufferMinutes,
                  plans: room.plans.map((plan) => ({
                    id: plan.id,
                    name: plan.name,
                    mode: plan.mode,
                    price: plan.price,
                    minDurationMinutes: plan.minDurationMinutes,
                    durationMinutes: plan.durationMinutes,
                    extraHourPrice: plan.extraHourPrice,
                  })),
                }))}
                methods={methods.map((m) => ({ id: m.id, name: m.name }))}
                defaultDate={date}
              />
            )}
          </Card>

          <Card className="mt-3 p-4">
            <p className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <Mic2 className="h-4 w-4 text-violet-500" /> Tips
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Untuk menambahkan karaoke ke tamu villa, buka detail booking villa lalu
              gunakan panel “Tambah karaoke”. Sistem memastikan waktunya di dalam
              rentang menginap.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
