import Link from "next/link";
import { BarChart3, BedDouble, Mic2, TrendingUp, Wallet } from "lucide-react";
import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, cafeItems, orderItems, orders, payments, units } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { rupiah } from "@/lib/format";
import { addDaysStr, diffDays, formatDate, monthRange, todayLocalDate } from "@/lib/time";
import {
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

function shiftMonth(firstOfMonth: string, delta: number) {
  const d = new Date(`${firstOfMonth}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.toISOString().slice(0, 7);
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  await requireUser();
  const params = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(params.month ?? "")
    ? (params.month as string)
    : todayLocalDate().slice(0, 7);
  const range = monthRange(`${month}-01`);
  const daysInMonth = diffDays(range.first, addDaysStr(range.last, 1));

  const db = await getDb();
  const [paymentRows, bookingRows, orderRows, orderItemRows, villaRows, karaokeRows] =
    await Promise.all([
      db
        .select()
        .from(payments)
        .where(
          and(
            eq(payments.status, "verified"),
            gte(payments.paidAt, range.start),
            lt(payments.paidAt, range.end),
          ),
        ),
      db
        .select({ booking: bookings, unit: units })
        .from(bookings)
        .leftJoin(units, eq(units.id, bookings.unitId))
        .where(
          and(
            inArray(bookings.status, ["confirmed", "checked_in", "completed"]),
            gte(bookings.startAt, range.start),
            lt(bookings.startAt, range.end),
          ),
        ),
      db
        .select()
        .from(orders)
        .where(
          and(
            inArray(orders.status, ["sent", "preparing", "served", "paid"]),
            gte(orders.createdAt, range.start),
            lt(orders.createdAt, range.end),
          ),
        ),
      db
        .select({ item: orderItems, cafe: cafeItems, order: orders })
        .from(orderItems)
        .leftJoin(cafeItems, eq(cafeItems.id, orderItems.itemId))
        .leftJoin(orders, eq(orders.id, orderItems.orderId))
        .where(
          and(
            inArray(orders.status, ["sent", "preparing", "served", "paid"]),
            gte(orders.createdAt, range.start),
            lt(orders.createdAt, range.end),
          ),
        ),
      db.select().from(units).where(and(eq(units.kind, "villa"), eq(units.isActive, 1))),
      db
        .select({ booking: bookings, unit: units })
        .from(bookings)
        .leftJoin(units, eq(units.id, bookings.unitId))
        .where(
          and(
            eq(units.kind, "karaoke_room"),
            inArray(bookings.status, ["confirmed", "checked_in", "completed"]),
            gte(bookings.startAt, range.start),
            lt(bookings.startAt, range.end),
          ),
        ),
    ]);

  const paidTotal = paymentRows.reduce((sum, row) => sum + row.amount, 0);
  const villaBookingRows = bookingRows.filter((row) => row.unit?.kind === "villa");
  const bookingRevenue = villaBookingRows.reduce((sum, row) => sum + row.booking.price, 0);
  const orderRevenue = orderRows.reduce((sum, row) => sum + row.total, 0);

  const villaNights = villaBookingRows.reduce((sum, row) => {
    const nights =
      row.booking.nights ??
      Math.max(1, Math.round((row.booking.endAt - row.booking.startAt) / 86400000));
    return sum + nights;
  }, 0);
  const capacity = villaRows.length * daysInMonth;
  const occupancy = capacity > 0 ? Math.min(100, Math.round((villaNights / capacity) * 100)) : 0;

  const revenueByUnit = new Map<string, { name: string; total: number; count: number }>();
  for (const row of villaBookingRows) {
    const key = row.unit?.id ?? "unknown";
    const current = revenueByUnit.get(key) ?? {
      name: row.unit?.name ?? "Lainnya",
      total: 0,
      count: 0,
    };
    current.total += row.booking.price;
    current.count += 1;
    revenueByUnit.set(key, current);
  }
  const unitList = [...revenueByUnit.values()].sort((a, b) => b.total - a.total);
  const maxUnit = Math.max(1, ...unitList.map((row) => row.total));

  const itemMap = new Map<string, { name: string; qty: number; revenue: number }>();
  for (const row of orderItemRows) {
    const key = row.item.itemId;
    const current = itemMap.get(key) ?? {
      name: row.cafe?.name ?? row.item.nameSnapshot,
      qty: 0,
      revenue: 0,
    };
    current.qty += row.item.qty;
    current.revenue += row.item.qty * row.item.priceSnapshot;
    itemMap.set(key, current);
  }
  const topItems = [...itemMap.values()].sort((a, b) => b.qty - a.qty).slice(0, 10);

  return (
    <div>
      <PageHeader
        title="Laporan"
        description={`Ringkasan operasional ${formatDate(range.start, "MMMM yyyy")}.`}
        actions={
          <>
            <Link
              href={`/reports?month=${shiftMonth(`${month}-01`, -1)}`}
              className={buttonClass("outline", "sm")}
            >
              Bulan lalu
            </Link>
            <form action="/reports" className="flex items-center gap-2">
              <input
                type="month"
                name="month"
                defaultValue={month}
                className="h-8 rounded-lg border border-slate-300 px-2 text-xs"
              />
              <button className={buttonClass("secondary", "sm")}>Lihat</button>
            </form>
            <Link
              href={`/reports?month=${shiftMonth(`${month}-01`, 1)}`}
              className={buttonClass("outline", "sm")}
            >
              Bulan depan
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Pembayaran Diterima"
          value={rupiah(paidTotal)}
          hint={`${paymentRows.length} transaksi`}
          tone="violet"
          icon={<Wallet className="h-5 w-5" />}
        />
        <StatCard
          label="Pendapatan Sewa"
          value={rupiah(bookingRevenue)}
          hint={`${villaBookingRows.length} booking villa`}
          tone="green"
          icon={<BedDouble className="h-5 w-5" />}
        />
        <StatCard
          label="Penjualan Cafe"
          value={rupiah(orderRevenue)}
          hint={`${orderRows.length} pesanan`}
          tone="amber"
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <StatCard
          label="Okupansi Villa"
          value={`${occupancy}%`}
          hint={`${villaNights} malam dari ${capacity} kapasitas`}
          tone="blue"
          icon={<BarChart3 className="h-5 w-5" />}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Pendapatan per villa" description="Berdasarkan harga sewa booking." />
          {unitList.length === 0 ? (
            <EmptyState title="Belum ada data booking" />
          ) : (
            <ul className="space-y-3 p-5">
              {unitList.map((row) => (
                <li key={row.name}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700">{row.name}</span>
                    <span className="font-semibold">{rupiah(row.total)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.round((row.total / maxUnit) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">{row.count} booking</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Item cafe terlaris"
            description="Berdasarkan jumlah terjual."
            action={<Mic2 className="h-4 w-4 text-slate-300" />}
          />
          {topItems.length === 0 ? (
            <EmptyState title="Belum ada penjualan cafe" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <TH>Item</TH>
                  <TH className="text-right">Qty</TH>
                  <TH className="text-right">Pendapatan</TH>
                </tr>
              </thead>
              <tbody>
                {topItems.map((row) => (
                  <tr key={row.name}>
                    <TD className="font-medium text-slate-800">{row.name}</TD>
                    <TD className="text-right">{row.qty}</TD>
                    <TD className="text-right">{rupiah(row.revenue)}</TD>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Aktivitas karaoke" description={`${karaokeRows.length} sesi pada bulan ini.`} />
          {karaokeRows.length === 0 ? (
            <EmptyState title="Belum ada sesi karaoke" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <TH>Tanggal</TH>
                  <TH>Room</TH>
                  <TH>Jam</TH>
                  <TH>Durasi</TH>
                  <TH className="text-right">Harga</TH>
                </tr>
              </thead>
              <tbody>
                {karaokeRows.slice(0, 30).map((row) => (
                  <tr key={row.booking.id}>
                    <TD className="whitespace-nowrap text-xs">
                      {formatDate(row.booking.startAt, "dd MMM yyyy")}
                    </TD>
                    <TD>{row.unit?.name}</TD>
                    <TD className="text-xs">
                      {formatDate(row.booking.startAt, "HH:mm")}–
                      {formatDate(row.booking.endAt, "HH:mm")}
                    </TD>
                    <TD className="text-xs">
                      {Math.round((row.booking.endAt - row.booking.startAt) / 3600000)} jam
                    </TD>
                    <TD className="text-right">{rupiah(row.booking.price)}</TD>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  );
}
