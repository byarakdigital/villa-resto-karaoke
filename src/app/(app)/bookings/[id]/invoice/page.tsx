import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getBookingDetail, getOrderItemsForFolio } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { rupiah } from "@/lib/format";
import { formatDate, formatTime } from "@/lib/time";
import { buttonClass } from "@/components/ui";
import { PrintButton } from "./print-button";

export const dynamic = "force-dynamic";

export default async function InvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUser();
  const { id } = await params;
  const [detail, settings] = await Promise.all([getBookingDetail(id), getSettings()]);
  if (!detail || !detail.summary || !detail.folio) notFound();

  const { booking, unit, folio, guest, summary } = detail;
  const orderDetails = await getOrderItemsForFolio(folio.id);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-4 flex items-center justify-between">
        <Link href={`/bookings/${booking.id}`} className={buttonClass("outline", "sm")}>
          <ArrowLeft className="h-4 w-4" /> Kembali
        </Link>
        <PrintButton />
      </div>

      <div className="print-area rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-start justify-between border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {settings.business_name ?? "Villa Resto Karaoke"}
            </h1>
            <p className="text-xs text-slate-500">{settings.business_tagline}</p>
            <p className="mt-1 max-w-xs text-xs text-slate-500">
              {settings.business_address}
            </p>
            <p className="text-xs text-slate-500">{settings.business_phone}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
              Invoice
            </p>
            <p className="font-mono text-sm font-semibold text-slate-900">{folio.code}</p>
            <p className="mt-1 text-xs text-slate-500">
              {formatDate(folio.openedAt, "dd MMM yyyy HH:mm")}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 py-5 text-sm">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-400">Ditagihkan kepada</p>
            <p className="font-semibold text-slate-900">{guest?.name ?? "Tamu"}</p>
            {guest?.phone ? <p className="text-xs text-slate-500">{guest.phone}</p> : null}
            {guest?.email ? <p className="text-xs text-slate-500">{guest.email}</p> : null}
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wide text-slate-400">Unit</p>
            <p className="font-semibold text-slate-900">{unit?.name}</p>
            <p className="text-xs text-slate-500">
              {formatDate(booking.startAt)} {formatTime(booking.startAt)} —{" "}
              {formatDate(booking.endAt)} {formatTime(booking.endAt)}
            </p>
          </div>
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
              <th className="py-2">Deskripsi</th>
              <th className="py-2 text-right">Jumlah</th>
            </tr>
          </thead>
          <tbody>
            {summary.bookings
              .filter((row) =>
                ["confirmed", "checked_in", "completed"].includes(row.booking.status),
              )
              .map((row) => (
                <tr key={row.booking.id} className="border-b border-slate-100">
                  <td className="py-2">
                    <p className="font-medium text-slate-800">
                      {row.unit?.name} · {row.unit?.kind === "villa" ? "Villa" : "Karaoke"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDate(row.booking.startAt)} {formatTime(row.booking.startAt)} –{" "}
                      {formatTime(row.booking.endAt)}
                      {row.booking.nights ? ` · ${row.booking.nights} malam` : ""}
                    </p>
                  </td>
                  <td className="py-2 text-right">{rupiah(row.booking.price)}</td>
                </tr>
              ))}

            {orderDetails
              .filter(({ order }) => order.status !== "void")
              .map(({ order, items }) => (
                <tr key={order.id} className="border-b border-slate-100">
                  <td className="py-2">
                    <p className="font-medium text-slate-800">Pesanan cafe {order.code}</p>
                    <p className="text-xs text-slate-500">
                      {items.map((i) => `${i.qty}× ${i.nameSnapshot}`).join(", ")}
                    </p>
                    {order.taxAmount > 0 || order.serviceAmount > 0 ? (
                      <p className="text-[11px] text-slate-400">
                        Subtotal {rupiah(order.subtotal)}
                        {order.serviceAmount > 0
                          ? ` · Service ${rupiah(order.serviceAmount)}`
                          : ""}
                        {order.taxAmount > 0 ? ` · Pajak ${rupiah(order.taxAmount)}` : ""}
                      </p>
                    ) : null}
                  </td>
                  <td className="py-2 text-right">{rupiah(order.total)}</td>
                </tr>
              ))}
          </tbody>
        </table>

        <div className="ml-auto mt-4 w-full max-w-xs space-y-1 text-sm">
          <div className="flex justify-between text-slate-500">
            <span>Total tagihan</span>
            <span className="font-semibold text-slate-900">{rupiah(summary.total)}</span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>Sudah dibayar</span>
            <span className="font-semibold text-emerald-600">{rupiah(summary.paid)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-bold">
            <span>Sisa tagihan</span>
            <span className={summary.balance > 0 ? "text-rose-600" : "text-emerald-600"}>
              {rupiah(summary.balance)}
            </span>
          </div>
        </div>

        {summary.payments.length > 0 ? (
          <div className="mt-6 border-t border-slate-100 pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Pembayaran
            </p>
            <ul className="space-y-1 text-xs text-slate-600">
              {summary.payments.map((row) => (
                <li key={row.payment.id} className="flex justify-between">
                  <span>
                    {formatDate(row.payment.paidAt, "dd MMM yyyy HH:mm")} ·{" "}
                    {row.method?.name}
                    {row.payment.referenceNo ? ` · ${row.payment.referenceNo}` : ""}
                  </span>
                  <span>{rupiah(row.payment.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-8 flex items-end justify-between text-xs text-slate-400">
          <p>Terima kasih atas kunjungan Anda.</p>
          <div className="text-center">
            <p>Hormat kami,</p>
            <div className="mt-10 border-t border-slate-300 pt-1">Staf Front Desk</div>
          </div>
        </div>
      </div>
    </div>
  );
}
