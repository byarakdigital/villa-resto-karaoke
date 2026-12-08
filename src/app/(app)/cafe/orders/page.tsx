import Link from "next/link";
import { AlertTriangle, Receipt } from "lucide-react";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { cafeItems, folios, guests, orderItems, orders } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getPaymentMethods } from "@/lib/queries";
import { rupiah, titleCase } from "@/lib/format";
import { orderStatusMeta } from "@/lib/status";
import { formatDate, formatTime } from "@/lib/time";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  PageHeader,
  Table,
  TD,
  TH,
  buttonClass,
} from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import {
  settleOrderAction,
  updateOrderStatusAction,
  voidOrderAction,
} from "@/actions/cafe";

export const dynamic = "force-dynamic";

const statuses = ["sent", "preparing", "served", "paid", "void"] as const;

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; error?: string }>;
}) {
  await requireUser();
  const params = await searchParams;
  const status = statuses.includes((params.status ?? "") as (typeof statuses)[number])
    ? (params.status as (typeof statuses)[number])
    : undefined;

  const db = await getDb();
  const where = status
    ? eq(orders.status, status)
    : inArray(orders.status, ["sent", "preparing", "served", "paid", "void"]);

  const [orderRows, methods] = await Promise.all([
    db
      .select({ order: orders, folio: folios, guest: guests })
      .from(orders)
      .leftJoin(folios, eq(folios.id, orders.folioId))
      .leftJoin(guests, eq(guests.id, folios.guestId))
      .where(where)
      .orderBy(desc(orders.createdAt))
      .limit(100),
    getPaymentMethods(),
  ]);

  const itemRows =
    orderRows.length > 0
      ? await db
          .select({ item: orderItems, cafe: cafeItems })
          .from(orderItems)
          .leftJoin(cafeItems, eq(cafeItems.id, orderItems.itemId))
          .where(
            inArray(
              orderItems.orderId,
              orderRows.map((row) => row.order.id),
            ),
          )
      : [];

  return (
    <div>
      <PageHeader
        title="Pesanan Cafe"
        description="Pantau status dapur dan selesaikan pembayaran."
        actions={
          <>
            <Link href="/cafe/pos" className={buttonClass("primary", "sm")}>
              Buka POS
            </Link>
            <Link href="/cafe/menu" className={buttonClass("outline", "sm")}>
              Menu & Stok
            </Link>
          </>
        }
      />

      {params.error ? (
        <div className="mb-4">
          <Alert>{params.error}</Alert>
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap gap-1">
        <Link
          href="/cafe/orders"
          className={buttonClass(!status ? "secondary" : "ghost", "sm")}
        >
          Semua
        </Link>
        {statuses.map((value) => (
          <Link
            key={value}
            href={`/cafe/orders?status=${value}`}
            className={buttonClass(status === value ? "secondary" : "ghost", "sm")}
          >
            {orderStatusMeta[value].label}
          </Link>
        ))}
      </div>

      <Card>
        {orderRows.length === 0 ? (
          <EmptyState title="Belum ada pesanan" description="Buat pesanan lewat POS cafe." />
        ) : (
          <Table>
            <thead>
              <tr>
                <TH>Kode</TH>
                <TH>Tamu / Folio</TH>
                <TH>Tipe</TH>
                <TH>Item</TH>
                <TH>Total</TH>
                <TH>Status</TH>
                <TH>Aksi</TH>
              </tr>
            </thead>
            <tbody>
              {orderRows.map((row) => {
                const meta = orderStatusMeta[row.order.status];
                const items = itemRows.filter((item) => item.item.orderId === row.order.id);
                const itemSummary = items
                  .map((item) => `${item.item.qty}× ${item.item.nameSnapshot}`)
                  .join(", ");
                const canSettle =
                  row.order.type !== "room_charge" &&
                  ["sent", "preparing", "served"].includes(row.order.status);
                return (
                  <tr key={row.order.id} className="align-top">
                    <TD>
                      <p className="font-mono text-xs text-slate-500">{row.order.code}</p>
                      <p className="text-[11px] text-slate-400">
                        {formatDate(row.order.createdAt, "dd MMM HH:mm")}
                      </p>
                    </TD>
                    <TD>
                      <p className="font-medium text-slate-800">{row.guest?.name ?? "Walk-in"}</p>
                      <p className="font-mono text-[11px] text-slate-400">{row.folio?.code}</p>
                    </TD>
                    <TD className="text-xs">{titleCase(row.order.type)}</TD>
                    <TD className="max-w-56 text-xs text-slate-500">
                      {itemSummary || "—"}
                    </TD>
                    <TD className="whitespace-nowrap font-medium">{rupiah(row.order.total)}</TD>
                    <TD>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </TD>
                    <TD>
                      <div className="flex min-w-40 flex-col gap-1.5">
                        {row.order.status === "sent" ? (
                          <form action={updateOrderStatusAction}>
                            <input type="hidden" name="orderId" value={row.order.id} />
                            <input type="hidden" name="status" value="preparing" />
                            <SubmitButton className="w-full" pendingText="...">
                              Proses
                            </SubmitButton>
                          </form>
                        ) : null}
                        {row.order.status === "preparing" ? (
                          <form action={updateOrderStatusAction}>
                            <input type="hidden" name="orderId" value={row.order.id} />
                            <input type="hidden" name="status" value="served" />
                            <button className={buttonClass("secondary", "sm", "w-full")}>
                              Sajikan
                            </button>
                          </form>
                        ) : null}
                        {canSettle ? (
                          <form action={settleOrderAction} className="flex gap-1">
                            <input type="hidden" name="orderId" value={row.order.id} />
                            <select
                              name="methodId"
                              className="h-8 min-w-0 flex-1 rounded-md border border-slate-300 px-1 text-[11px]"
                            >
                              {methods.map((method) => (
                                <option key={method.id} value={method.id}>
                                  {method.name}
                                </option>
                              ))}
                            </select>
                            <button className={buttonClass("primary", "sm")}>Bayar</button>
                          </form>
                        ) : null}
                        {["sent", "preparing", "served"].includes(row.order.status) ? (
                          <details className="rounded-md border border-rose-100 bg-rose-50/40 px-2 py-1">
                            <summary className="cursor-pointer text-[11px] font-medium text-rose-600">
                              Void
                            </summary>
                            <form action={voidOrderAction} className="mt-1 space-y-1">
                              <input type="hidden" name="orderId" value={row.order.id} />
                              <input
                                name="reason"
                                placeholder="Alasan"
                                className="h-7 w-full rounded border border-rose-200 px-1 text-[11px]"
                              />
                              <SubmitButton className="w-full" variant="danger" pendingText="...">
                                Batalkan
                              </SubmitButton>
                            </form>
                          </details>
                        ) : null}
                        {row.order.status === "paid" ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600">
                            <Receipt className="h-3 w-3" /> Lunas
                          </span>
                        ) : null}
                      </div>
                    </TD>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
        <AlertTriangle className="h-3.5 w-3.5" />
        Void pesanan mengembalikan stok secara otomatis. Pesanan room charge dibayar
        lewat folio tamu.
      </p>
    </div>
  );
}
