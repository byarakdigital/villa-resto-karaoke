import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { and, desc, eq, like, or } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, folios, guests, units } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { rupiah } from "@/lib/format";
import { bookingStatusMeta, bookingStatuses } from "@/lib/status";
import { formatDate, formatTime } from "@/lib/time";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  Table,
  TD,
  TH,
  buttonClass,
} from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  await requireUser();
  const params = await searchParams;
  const status = bookingStatuses.includes(
    (params.status ?? "") as (typeof bookingStatuses)[number],
  )
    ? params.status
    : undefined;
  const q = params.q?.trim();

  const db = await getDb();
  const conditions = [];
  if (status) conditions.push(eq(bookings.status, status as (typeof bookingStatuses)[number]));
  if (q) {
    const term = `%${q}%`;
    conditions.push(
      or(like(guests.name, term), like(folios.code, term), like(units.name, term)),
    );
  }

  const rows = await db
    .select({ booking: bookings, unit: units, folio: folios, guest: guests })
    .from(bookings)
    .leftJoin(units, eq(units.id, bookings.unitId))
    .leftJoin(folios, eq(folios.id, bookings.folioId))
    .leftJoin(guests, eq(guests.id, folios.guestId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(bookings.startAt))
    .limit(200);

  return (
    <div>
      <PageHeader
        title="Booking"
        description="Semua booking villa dan sesi karaoke."
        actions={
          <Link href="/bookings/new" className={buttonClass("primary", "md")}>
            <Plus className="h-4 w-4" /> Booking Baru
          </Link>
        }
      />

      <Card className="mb-4 p-3">
        <form className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              name="q"
              defaultValue={q ?? ""}
              placeholder="Cari nama tamu, kode folio, atau unit..."
              className="h-9 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            name="status"
            defaultValue={status ?? ""}
            className="h-9 rounded-lg border border-slate-300 px-3 text-sm"
          >
            <option value="">Semua status</option>
            {bookingStatuses.map((value) => (
              <option key={value} value={value}>
                {bookingStatusMeta[value].label}
              </option>
            ))}
          </select>
          <button className={buttonClass("secondary", "sm")}>Filter</button>
          {(q || status) && (
            <Link href="/bookings" className={buttonClass("ghost", "sm")}>
              Reset
            </Link>
          )}
        </form>
      </Card>

      <Card>
        {rows.length === 0 ? (
          <EmptyState
            title="Belum ada booking"
            description="Mulai dengan membuat booking villa baru."
            action={
              <Link href="/bookings/new" className={buttonClass("primary", "sm")}>
                Booking Baru
              </Link>
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <TH>Kode</TH>
                <TH>Tamu</TH>
                <TH>Unit</TH>
                <TH>Jadwal</TH>
                <TH>Total</TH>
                <TH>Status</TH>
                <TH />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const meta = bookingStatusMeta[row.booking.status];
                return (
                  <tr key={row.booking.id} className="hover:bg-slate-50/60">
                    <TD className="font-mono text-xs text-slate-500">{row.folio?.code}</TD>
                    <TD>
                      <Link
                        href={`/bookings/${row.booking.id}`}
                        className="font-medium text-slate-900 hover:text-emerald-600"
                      >
                        {row.guest?.name ?? "Tamu"}
                      </Link>
                      {row.guest?.phone ? (
                        <p className="text-[11px] text-slate-400">{row.guest.phone}</p>
                      ) : null}
                    </TD>
                    <TD>
                      <p className="font-medium text-slate-700">{row.unit?.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {row.unit?.kind === "villa" ? "Villa" : "Karaoke"}
                      </p>
                    </TD>
                    <TD className="whitespace-nowrap text-xs">
                      <p>{formatDate(row.booking.startAt)}</p>
                      <p className="text-slate-400">
                        {formatTime(row.booking.startAt)} – {formatTime(row.booking.endAt)}
                      </p>
                    </TD>
                    <TD className="whitespace-nowrap font-medium">{rupiah(row.booking.price)}</TD>
                    <TD>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </TD>
                    <TD>
                      <Link
                        href={`/bookings/${row.booking.id}`}
                        className="text-xs font-semibold text-emerald-600 hover:underline"
                      >
                        Detail
                      </Link>
                    </TD>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
