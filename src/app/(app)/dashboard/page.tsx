import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BedDouble,
  CalendarCheck,
  CalendarClock,
  Mic2,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { and, desc, eq, gt, gte, inArray, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  bookings,
  folios,
  guests,
  orders,
  payments,
  units,
} from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { rupiah } from "@/lib/format";
import { getLowStockItems } from "@/lib/queries";
import { bookingStatusMeta, orderStatusMeta } from "@/lib/status";
import { dayRange, formatDate, formatTime, todayLocalDate } from "@/lib/time";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  StatCard,
  Table,
  TD,
  TH,
  buttonClass,
} from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireUser();
  const today = todayLocalDate();
  const { start, end } = dayRange(today);
  const db = await getDb();

  const [unitRows, bookingRows, activeOrderRows, paymentRows, lowStock, openFolios] =
    await Promise.all([
      db.select().from(units).where(and(eq(units.isActive, 1), eq(units.kind, "villa"))),
      db
        .select({ booking: bookings, unit: units, folio: folios, guest: guests })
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
      db
        .select({ order: orders, guest: guests })
        .from(orders)
        .leftJoin(folios, eq(folios.id, orders.folioId))
        .leftJoin(guests, eq(guests.id, folios.guestId))
        .where(inArray(orders.status, ["sent", "preparing", "served"]))
        .orderBy(desc(orders.createdAt))
        .limit(6),
      db
        .select({ payment: payments })
        .from(payments)
        .where(
          and(
            eq(payments.status, "verified"),
            gte(payments.paidAt, start),
            lt(payments.paidAt, end),
          ),
        ),
      getLowStockItems(),
      db
        .select({ count: sql<number>`count(*)` })
        .from(folios)
        .where(eq(folios.status, "open"))
        .get(),
    ]);

  const villaBookings = bookingRows.filter((row) => row.unit?.kind === "villa");
  const karaokeBookings = bookingRows.filter((row) => row.unit?.kind === "karaoke_room");

  const arrivals = villaBookings.filter(
    (row) => row.booking.startAt >= start && row.booking.startAt < end,
  );
  const departures = villaBookings.filter(
    (row) => row.booking.endAt >= start && row.booking.endAt < end,
  );
  const now = Date.now();
  const bookedTonight = new Set(
    villaBookings
      .filter(
        (row) =>
          ["confirmed", "checked_in"].includes(row.booking.status) &&
          row.booking.endAt > now,
      )
      .map((row) => row.booking.unitId),
  );
  const occupancy = unitRows.length
    ? Math.round((bookedTonight.size / unitRows.length) * 100)
    : 0;
  const revenue = paymentRows.reduce((sum, row) => sum + row.payment.amount, 0);

  return (
    <div>
      <PageHeader
        title={`Selamat datang, ${user.name}`}
        description={`Ringkasan operasional ${formatDate(Date.now(), "EEEE, dd MMMM yyyy")}`}
        actions={
          <>
            <Link href="/bookings/new" className={buttonClass("primary", "md")}>
              <CalendarCheck className="h-4 w-4" /> Booking Baru
            </Link>
            <Link href="/cafe/pos" className={buttonClass("outline", "md")}>
              <UtensilsCrossed className="h-4 w-4" /> Buka POS
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Okupansi Villa"
          value={`${occupancy}%`}
          hint={`${bookedTonight.size} dari ${unitRows.length} villa terisi`}
          tone="green"
          icon={<BedDouble className="h-5 w-5" />}
        />
        <StatCard
          label="Tamu Datang"
          value={arrivals.length}
          hint={`${departures.length} tamu pulang hari ini`}
          tone="blue"
          icon={<CalendarClock className="h-5 w-5" />}
        />
        <StatCard
          label="Pendapatan Hari Ini"
          value={rupiah(revenue)}
          hint={`${paymentRows.length} transaksi terverifikasi`}
          tone="violet"
          icon={<Wallet className="h-5 w-5" />}
        />
        <StatCard
          label="Folio Terbuka"
          value={openFolios?.count ?? 0}
          hint={`${activeOrderRows.length} pesanan aktif`}
          tone="amber"
          icon={<UtensilsCrossed className="h-5 w-5" />}
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Tamu hari ini"
            description="Kedatangan dan kepulangan villa"
            action={
              <Link href="/calendar" className="text-xs font-semibold text-emerald-600 hover:underline">
                Kalender
              </Link>
            }
          />
          {villaBookings.length === 0 ? (
            <EmptyState title="Belum ada aktivitas villa hari ini" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <TH>Tamu</TH>
                  <TH>Unit</TH>
                  <TH>Waktu</TH>
                  <TH>Status</TH>
                </tr>
              </thead>
              <tbody>
                {villaBookings.slice(0, 8).map((row) => {
                  const meta = bookingStatusMeta[row.booking.status];
                  return (
                    <tr key={row.booking.id}>
                      <TD>
                        <Link
                          href={`/bookings/${row.booking.id}`}
                          className="font-medium text-slate-900 hover:text-emerald-600"
                        >
                          {row.guest?.name ?? "Tamu"}
                        </Link>
                      </TD>
                      <TD>{row.unit?.name}</TD>
                      <TD className="whitespace-nowrap text-xs">
                        {formatTime(row.booking.startAt)} – {formatTime(row.booking.endAt)}
                      </TD>
                      <TD>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </TD>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Karaoke hari ini"
            description="Sesi room karaoke"
            action={
              <Link href="/karaoke" className="text-xs font-semibold text-emerald-600 hover:underline">
                Papan jadwal
              </Link>
            }
          />
          {karaokeBookings.length === 0 ? (
            <EmptyState title="Tidak ada sesi karaoke hari ini" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <TH>Room</TH>
                  <TH>Tamu</TH>
                  <TH>Jam</TH>
                  <TH>Status</TH>
                </tr>
              </thead>
              <tbody>
                {karaokeBookings.slice(0, 8).map((row) => {
                  const meta = bookingStatusMeta[row.booking.status];
                  return (
                    <tr key={row.booking.id}>
                      <TD className="font-medium text-slate-900">{row.unit?.name}</TD>
                      <TD>{row.guest?.name ?? "Tamu"}</TD>
                      <TD className="whitespace-nowrap text-xs">
                        {formatTime(row.booking.startAt)} – {formatTime(row.booking.endAt)}
                      </TD>
                      <TD>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </TD>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Pesanan cafe aktif"
            description="Belum dibayar / belum selesai"
            action={
              <Link href="/cafe/orders" className="text-xs font-semibold text-emerald-600 hover:underline">
                Semua pesanan
              </Link>
            }
          />
          {activeOrderRows.length === 0 ? (
            <EmptyState title="Tidak ada pesanan aktif" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <TH>Kode</TH>
                  <TH>Tamu</TH>
                  <TH>Total</TH>
                  <TH>Status</TH>
                </tr>
              </thead>
              <tbody>
                {activeOrderRows.map((row) => {
                  const meta = orderStatusMeta[row.order.status];
                  return (
                    <tr key={row.order.id}>
                      <TD className="font-mono text-xs">{row.order.code}</TD>
                      <TD>{row.guest?.name ?? "Walk-in"}</TD>
                      <TD>{rupiah(row.order.total)}</TD>
                      <TD>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </TD>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Stok menipis"
            description="Item dengan stok di bawah minimum"
            action={
              <Link href="/cafe/menu" className="text-xs font-semibold text-emerald-600 hover:underline">
                Kelola stok
              </Link>
            }
          />
          {lowStock.length === 0 ? (
            <div className="flex items-center gap-2 px-5 py-6 text-sm text-emerald-600">
              <CalendarCheck className="h-4 w-4" /> Semua stok aman.
            </div>
          ) : (
            <ul className="divide-y divide-slate-50">
              {lowStock.slice(0, 6).map((item) => (
                <li key={item.id} className="flex items-center justify-between px-5 py-3">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    <span className="text-sm font-medium text-slate-800">{item.name}</span>
                  </div>
                  <span className="text-xs text-slate-500">
                    {item.stockQty} {item.unit} · min {item.minStock}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/bookings" className={buttonClass("outline", "sm")}>
          Semua booking <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        <Link href="/karaoke" className={buttonClass("outline", "sm")}>
          <Mic2 className="h-3.5 w-3.5" /> Papan karaoke
        </Link>
        <Link href="/reports" className={buttonClass("outline", "sm")}>
          Lihat laporan
        </Link>
      </div>
    </div>
  );
}
