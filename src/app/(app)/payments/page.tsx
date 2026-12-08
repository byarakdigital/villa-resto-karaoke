import Link from "next/link";
import { Wallet } from "lucide-react";
import { and, desc, eq, gte, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { folios, guests, paymentMethods, payments } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { rupiah } from "@/lib/format";
import { paymentStatusMeta } from "@/lib/status";
import { formatDate, monthRange, todayLocalDate } from "@/lib/time";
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

export default async function PaymentsPage() {
  await requireUser();
  const range = monthRange(todayLocalDate());
  const db = await getDb();

  const rows = await db
    .select({
      payment: payments,
      method: paymentMethods,
      folio: folios,
      guest: guests,
    })
    .from(payments)
    .leftJoin(paymentMethods, eq(paymentMethods.id, payments.methodId))
    .leftJoin(folios, eq(folios.id, payments.folioId))
    .leftJoin(guests, eq(guests.id, folios.guestId))
    .where(
      and(
        eq(payments.status, "verified"),
        gte(payments.paidAt, range.start),
        lt(payments.paidAt, range.end),
      ),
    )
    .orderBy(desc(payments.paidAt))
    .limit(300);

  const total = rows.reduce((sum, row) => sum + row.payment.amount, 0);
  const byMethod = new Map<string, { name: string; total: number; count: number }>();
  for (const row of rows) {
    const key = row.method?.id ?? "unknown";
    const current = byMethod.get(key) ?? {
      name: row.method?.name ?? "Lainnya",
      total: 0,
      count: 0,
    };
    current.total += row.payment.amount;
    current.count += 1;
    byMethod.set(key, current);
  }
  const methodList = [...byMethod.values()].sort((a, b) => b.total - a.total);

  return (
    <div>
      <PageHeader
        title="Pembayaran"
        description={`Pembayaran terverifikasi · ${formatDate(range.start, "MMMM yyyy")}`}
        actions={
          <Link href="/reports" className={buttonClass("outline", "sm")}>
            Laporan bulanan
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Total Bulan Ini"
          value={rupiah(total)}
          hint={`${rows.length} transaksi`}
          tone="violet"
          icon={<Wallet className="h-5 w-5" />}
        />
        {methodList.slice(0, 2).map((method) => (
          <StatCard
            key={method.name}
            label={method.name}
            value={rupiah(method.total)}
            hint={`${method.count} transaksi`}
            tone="green"
          />
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_300px]">
        <Card>
          <CardHeader title="Transaksi" description="Diurutkan dari yang terbaru." />
          {rows.length === 0 ? (
            <EmptyState title="Belum ada pembayaran bulan ini" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <TH>Tanggal</TH>
                  <TH>Tamu / Folio</TH>
                  <TH>Metode</TH>
                  <TH>Ref</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Nominal</TH>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const meta = paymentStatusMeta[row.payment.status];
                  return (
                    <tr key={row.payment.id}>
                      <TD className="whitespace-nowrap text-xs">
                        {formatDate(row.payment.paidAt, "dd MMM yyyy HH:mm")}
                      </TD>
                      <TD>
                        <p className="font-medium text-slate-800">
                          {row.guest?.name ?? "Tamu"}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {row.folio?.code}
                        </p>
                      </TD>
                      <TD className="text-xs">{row.method?.name}</TD>
                      <TD className="text-xs text-slate-500">
                        {row.payment.referenceNo ?? "—"}
                      </TD>
                      <TD>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </TD>
                      <TD className="whitespace-nowrap text-right font-medium">
                        {rupiah(row.payment.amount)}
                      </TD>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader title="Per metode" />
          <ul className="divide-y divide-slate-50">
            {methodList.map((method) => (
              <li key={method.name} className="flex items-center justify-between px-5 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-800">{method.name}</p>
                  <p className="text-[11px] text-slate-400">{method.count} transaksi</p>
                </div>
                <span className="text-sm font-semibold">{rupiah(method.total)}</span>
              </li>
            ))}
            {methodList.length === 0 ? (
              <li className="px-5 py-6 text-center text-sm text-slate-400">Belum ada data.</li>
            ) : null}
          </ul>
        </Card>
      </div>
    </div>
  );
}
