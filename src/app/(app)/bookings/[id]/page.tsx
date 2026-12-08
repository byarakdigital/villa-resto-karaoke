import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  BedDouble,
  CheckCircle2,
  CircleDollarSign,
  LogIn,
  LogOut,
  Printer,
  Receipt,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import {
  getBookingDetail,
  getOrderItemsForFolio,
  getPaymentMethods,
  getUnitsWithPlans,
} from "@/lib/queries";
import { rupiah, titleCase } from "@/lib/format";
import {
  bookingStatusMeta,
  folioStatusMeta,
  orderStatusMeta,
  paymentStatusMeta,
} from "@/lib/status";
import { formatDate, formatTime, localDate } from "@/lib/time";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Table,
  TD,
  TH,
  buttonClass,
} from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { closeFolioAction, updateBookingStatusAction } from "@/actions/bookings";
import { AddKaraokeForm, AddPaymentForm, type RoomOption } from "./booking-forms";

export const dynamic = "force-dynamic";

export default async function BookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUser();
  const { id } = await params;
  const detail = await getBookingDetail(id);
  if (!detail) notFound();

  const { booking, unit, folio, guest, summary } = detail;
  if (!folio || !summary) notFound();

  const [units, methods, orderDetails] = await Promise.all([
    getUnitsWithPlans(),
    getPaymentMethods(),
    getOrderItemsForFolio(folio.id),
  ]);

  const rooms: RoomOption[] = units
    .filter(
      (u) =>
        u.kind === "karaoke_room" &&
        (u.accessMode === "public" || u.parentUnitId === booking.unitId),
    )
    .map((u) => ({
      id: u.id,
      name: u.name,
      accessMode: u.accessMode,
      checkInTime: u.checkInTime,
      checkOutTime: u.checkOutTime,
      openTime: u.openTime,
      closeTime: u.closeTime,
      bufferMinutes: u.bufferMinutes,
      plans: u.plans.map((p) => ({
        id: p.id,
        name: p.name,
        mode: p.mode,
        price: p.price,
        minDurationMinutes: p.minDurationMinutes,
        durationMinutes: p.durationMinutes,
        extraHourPrice: p.extraHourPrice,
      })),
    }));

  const meta = bookingStatusMeta[booking.status];
  const folioMeta = folioStatusMeta[folio.status];
  const isVilla = unit?.kind === "villa";
  const canAddKaraoke =
    isVilla && ["confirmed", "checked_in"].includes(booking.status) && folio.status === "open";

  return (
    <div>
      <PageHeader
        title={`Booking ${folio.code}`}
        description={`${guest?.name ?? "Tamu"} · ${unit?.name ?? "Unit"}`}
        actions={
          <>
            <Link href="/bookings" className={buttonClass("outline", "sm")}>
              <ArrowLeft className="h-4 w-4" /> Kembali
            </Link>
            <Link
              href={`/bookings/${booking.id}/invoice`}
              className={buttonClass("secondary", "sm")}
            >
              <Printer className="h-4 w-4" /> Invoice
            </Link>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={meta.tone}>{meta.label}</Badge>
        <Badge tone={isVilla ? "green" : "violet"}>
          {isVilla ? "Villa" : "Karaoke"}
        </Badge>
        <Badge tone={folioMeta.tone}>Folio {folioMeta.label}</Badge>
        {summary.balance > 0 ? (
          <Badge tone="red">Sisa {rupiah(summary.balance)}</Badge>
        ) : summary.total > 0 ? (
          <Badge tone="green">Lunas</Badge>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Informasi booking" />
            <dl className="grid gap-4 p-5 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-400">Tamu</dt>
                <dd className="font-medium text-slate-900">{guest?.name ?? "-"}</dd>
                {guest?.phone ? (
                  <dd className="text-xs text-slate-500">{guest.phone}</dd>
                ) : null}
              </div>
              <div>
                <dt className="text-xs text-slate-400">Unit</dt>
                <dd className="font-medium text-slate-900">{unit?.name ?? "-"}</dd>
                <dd className="text-xs text-slate-500">
                  {unit?.capacity ?? 0} orang · {unit ? titleCase(unit.rentalMode) : ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Check-in</dt>
                <dd className="font-medium text-slate-900">
                  {formatDate(booking.startAt)} · {formatTime(booking.startAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Check-out</dt>
                <dd className="font-medium text-slate-900">
                  {formatDate(booking.endAt)} · {formatTime(booking.endAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Durasi</dt>
                <dd className="font-medium text-slate-900">
                  {booking.nights ? `${booking.nights} malam` : `${Math.round((booking.endAt - booking.startAt) / 3600000)} jam`}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Tamu</dt>
                <dd className="font-medium text-slate-900">
                  {booking.adults} dewasa{booking.children ? ` · ${booking.children} anak` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Sumber</dt>
                <dd className="font-medium text-slate-900">{titleCase(booking.source)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Harga sewa</dt>
                <dd className="font-medium text-slate-900">{rupiah(booking.price)}</dd>
              </div>
              {booking.notes ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-400">Catatan</dt>
                  <dd className="text-slate-700">{booking.notes}</dd>
                </div>
              ) : null}
            </dl>
          </Card>

          <Card>
            <CardHeader
              title="Rincian tagihan"
              description="Villa, karaoke, dan pesanan cafe dalam satu folio."
            />
            <div className="p-5 pb-0">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Sewa & sesi
              </h3>
              <Table>
                <thead>
                  <tr>
                    <TH>Item</TH>
                    <TH>Jadwal</TH>
                    <TH>Status</TH>
                    <TH className="text-right">Harga</TH>
                  </tr>
                </thead>
                <tbody>
                  {summary.bookings.map((row) => {
                    const rowMeta = bookingStatusMeta[row.booking.status];
                    const charged = ["confirmed", "checked_in", "completed"].includes(
                      row.booking.status,
                    );
                    return (
                      <tr key={row.booking.id}>
                        <TD>
                          <p className="font-medium text-slate-800">{row.unit?.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {row.unit?.kind === "villa" ? "Villa" : "Karaoke"}
                          </p>
                        </TD>
                        <TD className="whitespace-nowrap text-xs">
                          {formatDate(row.booking.startAt)} · {formatTime(row.booking.startAt)}–
                          {formatTime(row.booking.endAt)}
                        </TD>
                        <TD>
                          <Badge tone={rowMeta.tone}>{rowMeta.label}</Badge>
                        </TD>
                        <TD className="text-right font-medium">
                          {charged ? rupiah(row.booking.price) : "—"}
                        </TD>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </div>

            <div className="p-5 pb-0">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Pesanan cafe
              </h3>
              {orderDetails.length === 0 ? (
                <p className="pb-3 text-sm text-slate-500">Belum ada pesanan cafe.</p>
              ) : (
                <div className="space-y-3">
                  {orderDetails.map(({ order, items }) => {
                    const orderMeta = orderStatusMeta[order.status];
                    return (
                      <div
                        key={order.id}
                        className="rounded-lg border border-slate-100 bg-slate-50/60 p-3"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-slate-500">{order.code}</span>
                            <Badge tone={orderMeta.tone}>{orderMeta.label}</Badge>
                          </div>
                          <span className="text-sm font-semibold">{rupiah(order.total)}</span>
                        </div>
                        <ul className="space-y-1 text-xs text-slate-600">
                          {items.map((item) => (
                            <li key={item.id} className="flex justify-between">
                              <span>
                                {item.qty}× {item.nameSnapshot}
                              </span>
                              <span>{rupiah(item.qty * item.priceSnapshot)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-4 space-y-1.5 border-t border-slate-100 p-5 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Sewa & sesi</span>
                <span>{rupiah(summary.bookingTotal)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Pesanan cafe</span>
                <span>{rupiah(summary.orderTotal)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-slate-900">
                <span>Total tagihan</span>
                <span>{rupiah(summary.total)}</span>
              </div>
              <div className="flex justify-between text-emerald-600">
                <span>Sudah dibayar</span>
                <span>{rupiah(summary.paid)}</span>
              </div>
              <div className="flex justify-between font-semibold text-rose-600">
                <span>Sisa</span>
                <span>{rupiah(summary.balance)}</span>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Pembayaran"
              description="Pembayaran manual yang tercatat pada folio."
              action={
                <Link href="/payments" className="text-xs font-semibold text-emerald-600 hover:underline">
                  Semua
                </Link>
              }
            />
            {summary.payments.length === 0 ? (
              <EmptyState title="Belum ada pembayaran" />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <TH>Tanggal</TH>
                    <TH>Metode</TH>
                    <TH>Ref</TH>
                    <TH>Status</TH>
                    <TH className="text-right">Nominal</TH>
                  </tr>
                </thead>
                <tbody>
                  {summary.payments.map((row) => {
                    const pMeta = paymentStatusMeta[row.payment.status];
                    return (
                      <tr key={row.payment.id}>
                        <TD className="whitespace-nowrap text-xs">
                          {formatDate(row.payment.paidAt, "dd MMM yyyy HH:mm")}
                        </TD>
                        <TD>{row.method?.name}</TD>
                        <TD className="text-xs text-slate-500">{row.payment.referenceNo ?? "—"}</TD>
                        <TD>
                          <Badge tone={pMeta.tone}>{pMeta.label}</Badge>
                        </TD>
                        <TD className="text-right font-medium">{rupiah(row.payment.amount)}</TD>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </Card>
        </div>

        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader title="Aksi booking" />
            <div className="space-y-2 p-5">
              {booking.status === "confirmed" ? (
                <form action={updateBookingStatusAction}>
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <input type="hidden" name="status" value="checked_in" />
                  <SubmitButton className="w-full" pendingText="Memproses...">
                    <LogIn className="h-4 w-4" /> Check-in tamu
                  </SubmitButton>
                </form>
              ) : null}

              {booking.status === "checked_in" ? (
                <form action={updateBookingStatusAction}>
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <input type="hidden" name="status" value="completed" />
                  <SubmitButton className="w-full" variant="secondary" pendingText="Memproses...">
                    <LogOut className="h-4 w-4" /> Check-out / selesai
                  </SubmitButton>
                </form>
              ) : null}

              {booking.status === "confirmed" ? (
                <form action={updateBookingStatusAction}>
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <input type="hidden" name="status" value="no_show" />
                  <SubmitButton className="w-full" variant="outline" pendingText="Memproses...">
                    <XCircle className="h-4 w-4" /> Tandai no-show
                  </SubmitButton>
                </form>
              ) : null}

              {["hold", "confirmed", "checked_in"].includes(booking.status) ? (
                <details className="rounded-lg border border-rose-100 bg-rose-50/40 p-3">
                  <summary className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-rose-600">
                    <Ban className="h-4 w-4" /> Batalkan booking
                  </summary>
                  <form action={updateBookingStatusAction} className="mt-2 space-y-2">
                    <input type="hidden" name="bookingId" value={booking.id} />
                    <input type="hidden" name="status" value="cancelled" />
                    <input
                      name="reason"
                      placeholder="Alasan pembatalan"
                      className="h-9 w-full rounded-lg border border-rose-200 px-2 text-xs"
                    />
                    <SubmitButton className="w-full" variant="danger" pendingText="Membatalkan...">
                      Konfirmasi batal
                    </SubmitButton>
                  </form>
                </details>
              ) : null}

              {folio.status === "open" ? (
                <form action={closeFolioAction}>
                  <input type="hidden" name="folioId" value={folio.id} />
                  <input type="hidden" name="returnTo" value={`/bookings/${booking.id}`} />
                  <SubmitButton className="w-full" variant="outline" pendingText="Menutup...">
                    <CheckCircle2 className="h-4 w-4" /> Tutup folio
                  </SubmitButton>
                </form>
              ) : (
                <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                  <Receipt className="h-4 w-4" /> Folio sudah ditutup.
                </div>
              )}
            </div>
          </Card>

          {canAddKaraoke ? (
            <Card>
              <CardHeader
                title="Tambah karaoke"
                description="Tambahkan sesi ke folio tamu."
              />
              <AddKaraokeForm
                folioId={folio.id}
                parentBookingId={booking.id}
                rooms={rooms}
                defaultDate={localDate(booking.startAt)}
              />
            </Card>
          ) : null}

          {folio.status === "open" ? (
            <Card>
              <CardHeader
                title="Catat pembayaran"
                description="Tunai, transfer, QRIS, atau kartu."
              />
              <AddPaymentForm
                folioId={folio.id}
                bookingId={booking.id}
                methods={methods.map((m) => ({ id: m.id, name: m.name }))}
                balance={summary.balance}
                returnTo={`/bookings/${booking.id}`}
              />
            </Card>
          ) : null}

          <Card className="p-4">
            <p className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <CircleDollarSign className="h-4 w-4 text-emerald-600" /> Ringkasan cepat
            </p>
            <div className="mt-2 space-y-1 text-xs text-slate-500">
              <p className="flex justify-between">
                <span>Total</span>
                <span className="font-semibold text-slate-800">{rupiah(summary.total)}</span>
              </p>
              <p className="flex justify-between">
                <span>Dibayar</span>
                <span className="font-semibold text-emerald-600">{rupiah(summary.paid)}</span>
              </p>
              <p className="flex justify-between">
                <span>Sisa</span>
                <span className="font-semibold text-rose-600">{rupiah(summary.balance)}</span>
              </p>
            </div>
          </Card>

          {unit?.kind === "villa" ? (
            <Link
              href={`/cafe/pos?folio=${folio.id}`}
              className={buttonClass("outline", "md", "w-full")}
            >
              <UtensilsCrossed className="h-4 w-4" /> Tambah pesanan cafe
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
