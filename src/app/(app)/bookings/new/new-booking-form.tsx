"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarCheck, Mic2, Wallet } from "lucide-react";
import { createBookingAction, type ActionResult } from "@/actions/bookings";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Card, CardHeader, Field, Input, PageHeader, Select, Textarea, buttonClass } from "@/components/ui";
import { calcBooking } from "@/lib/booking-calc";
import { rupiah } from "@/lib/format";
import { addDaysStr } from "@/lib/time";

type PlanOption = {
  id: string;
  name: string;
  mode: "nightly" | "hourly" | "package" | "half_day";
  price: number;
  minDurationMinutes: number;
  durationMinutes: number | null;
  extraHourPrice: number | null;
};

type UnitOption = {
  id: string;
  name: string;
  kind: "villa" | "karaoke_room";
  capacity: number;
  rentalMode: "nightly" | "hourly" | "mixed";
  accessMode: "public" | "villa_private";
  parentUnitId: string | null;
  checkInTime: string;
  checkOutTime: string;
  openTime: string;
  closeTime: string;
  bufferMinutes: number;
  plans: PlanOption[];
};

type MethodOption = { id: string; name: string };

export function NewBookingForm({
  units,
  methods,
  defaultDate,
  defaultUnitId,
}: {
  units: UnitOption[];
  methods: MethodOption[];
  defaultDate: string;
  defaultUnitId?: string;
}) {
  const villaUnits = units.filter((u) => u.kind === "villa");
  const firstUnit =
    units.find((u) => u.id === defaultUnitId && u.kind === "villa") ?? villaUnits[0];

  const [unitId, setUnitId] = useState(firstUnit?.id ?? "");
  const [mode, setMode] = useState<"nightly" | "hourly">(
    firstUnit?.rentalMode === "hourly" ? "hourly" : "nightly",
  );
  const [date, setDate] = useState(defaultDate);
  const [checkOutDate, setCheckOutDate] = useState(addDaysStr(defaultDate, 1));
  const [startTime, setStartTime] = useState("14:00");
  const [hours, setHours] = useState("3");
  const [ratePlanId, setRatePlanId] = useState(firstUnit?.plans[0]?.id ?? "");

  const [karaokeEnabled, setKaraokeEnabled] = useState(false);
  const [karaokeUnitId, setKaraokeUnitId] = useState("");
  const [karaokePlanId, setKaraokePlanId] = useState("");
  const [karaokeDate, setKaraokeDate] = useState(defaultDate);
  const [karaokeStartTime, setKaraokeStartTime] = useState("19:00");
  const [karaokeHours, setKaraokeHours] = useState("2");

  const [payNow, setPayNow] = useState("");

  const [state, formAction] = useActionState<ActionResult, FormData>(createBookingAction, {});

  const unit = units.find((u) => u.id === unitId) ?? null;
  const plan = unit?.plans.find((p) => p.id === ratePlanId) ?? unit?.plans[0] ?? null;

  const karaokeUnits = useMemo(
    () =>
      units.filter(
        (u) =>
          u.kind === "karaoke_room" &&
          (u.accessMode === "public" || u.parentUnitId === unitId),
      ),
    [units, unitId],
  );
  const karaokeUnit = karaokeUnits.find((u) => u.id === karaokeUnitId) ?? null;
  const karaokePlan =
    karaokeUnit?.plans.find((p) => p.id === karaokePlanId) ?? karaokeUnit?.plans[0] ?? null;

  const villaCalc =
    unit && plan
      ? calcBooking({
          mode,
          date,
          checkOutDate,
          startTime,
          hours: Number(hours),
          unit,
          plan,
        })
      : null;

  const karaokeCalc =
    karaokeEnabled && karaokeUnit && karaokePlan
      ? calcBooking({
          mode: "hourly",
          date: karaokeDate,
          startTime: karaokeStartTime,
          hours: Number(karaokeHours),
          unit: karaokeUnit,
          plan: karaokePlan,
        })
      : null;

  const villaPrice = villaCalc?.ok ? villaCalc.price : 0;
  const karaokePrice = karaokeCalc?.ok ? karaokeCalc.price : 0;
  const total = villaPrice + karaokePrice;

  function handleUnitChange(id: string) {
    const next = units.find((u) => u.id === id) ?? null;
    const nextMode = next?.rentalMode === "hourly" ? "hourly" : "nightly";
    setUnitId(id);
    setMode(nextMode);
    const nextPlan = next?.plans.find((p) =>
      nextMode === "nightly" ? p.mode === "nightly" : p.mode === "hourly" || p.mode === "package",
    );
    setRatePlanId(nextPlan?.id ?? next?.plans[0]?.id ?? "");
    setKaraokeEnabled(false);
    setKaraokeUnitId("");
    setKaraokePlanId("");
  }

  function handleModeChange(nextMode: "nightly" | "hourly") {
    setMode(nextMode);
    const nextPlan = unit?.plans.find((p) =>
      nextMode === "nightly" ? p.mode === "nightly" : p.mode === "hourly" || p.mode === "package",
    );
    setRatePlanId(nextPlan?.id ?? unit?.plans[0]?.id ?? "");
  }

  return (
    <div>
      <PageHeader
        title="Booking Baru"
        description="Buat booking villa, opsional paket karaoke, dan pembayaran awal."
        actions={
          <Link href="/bookings" className={buttonClass("outline", "sm")}>
            <ArrowLeft className="h-4 w-4" /> Kembali
          </Link>
        }
      />

      <form action={formAction} className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {state.error ? <Alert>{state.error}</Alert> : null}

          <Card>
            <CardHeader title="Unit & jadwal" description="Pilih villa dan waktu menginap." />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Villa" className="sm:col-span-2">
                <Select
                  name="unitId"
                  value={unitId}
                  onChange={(e) => handleUnitChange(e.target.value)}
                  required
                >
                  {villaUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} · {u.rentalMode === "hourly" ? "per jam" : u.rentalMode === "mixed" ? "harian/jam" : "harian"}
                    </option>
                  ))}
                </Select>
              </Field>

              {unit?.rentalMode === "mixed" ? (
                <Field label="Tipe sewa">
                  <Select
                    name="mode"
                    value={mode}
                    onChange={(e) => handleModeChange(e.target.value as "nightly" | "hourly")}
                  >
                    <option value="nightly">Harian</option>
                    <option value="hourly">Per jam</option>
                  </Select>
                </Field>
              ) : (
                <input type="hidden" name="mode" value={mode} />
              )}

              <Field label={mode === "nightly" ? "Tanggal check-in" : "Tanggal"}>
                <Input
                  type="date"
                  name="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setKaraokeDate(e.target.value);
                    if (mode === "nightly") setCheckOutDate(addDaysStr(e.target.value, 1));
                  }}
                  required
                />
              </Field>

              {mode === "nightly" ? (
                <>
                  <Field
                    label="Tanggal check-out"
                    hint={`Check-in ${unit?.checkInTime ?? "14:00"} · check-out ${unit?.checkOutTime ?? "12:00"}`}
                  >
                    <Input
                      type="date"
                      name="checkOutDate"
                      value={checkOutDate}
                      min={addDaysStr(date, 1)}
                      onChange={(e) => setCheckOutDate(e.target.value)}
                      required
                    />
                  </Field>
                  {unit && unit.plans.length > 1 ? (
                    <Field label="Tarif">
                      <Select
                        name="ratePlanId"
                        value={ratePlanId}
                        onChange={(e) => setRatePlanId(e.target.value)}
                      >
                        {unit.plans
                          .filter((p) => p.mode === "nightly")
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} · {rupiah(p.price)}/malam
                            </option>
                          ))}
                      </Select>
                    </Field>
                  ) : (
                    <input type="hidden" name="ratePlanId" value={ratePlanId} />
                  )}
                </>
              ) : (
                <>
                  <Field label="Jam mulai">
                    <Input
                      type="time"
                      name="startTime"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      required
                    />
                  </Field>
                  <Field label="Durasi (jam)">
                    <Input
                      type="number"
                      name="hours"
                      min={1}
                      step={0.5}
                      value={hours}
                      onChange={(e) => setHours(e.target.value)}
                      required
                    />
                  </Field>
                  {unit && unit.plans.length > 1 ? (
                    <Field label="Tarif">
                      <Select
                        name="ratePlanId"
                        value={ratePlanId}
                        onChange={(e) => setRatePlanId(e.target.value)}
                      >
                        {unit.plans
                          .filter((p) => p.mode === "hourly" || p.mode === "package")
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} · {rupiah(p.price)}
                            </option>
                          ))}
                      </Select>
                    </Field>
                  ) : (
                    <input type="hidden" name="ratePlanId" value={ratePlanId} />
                  )}
                </>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Data tamu" description="Nama wajib; nomor telepon dipakai untuk mengenali tamu berulang." />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Nama tamu" className="sm:col-span-2">
                <Input name="guestName" placeholder="Nama lengkap tamu" required />
              </Field>
              <Field label="No. telepon">
                <Input name="guestPhone" placeholder="0812..." />
              </Field>
              <Field label="Email (opsional)">
                <Input name="guestEmail" type="email" placeholder="tamu@email.com" />
              </Field>
              <Field label="Dewasa">
                <Input name="adults" type="number" min={1} defaultValue={1} />
              </Field>
              <Field label="Anak">
                <Input name="children" type="number" min={0} defaultValue={0} />
              </Field>
              <Field label="Sumber booking">
                <Select name="source" defaultValue="walk_in">
                  <option value="walk_in">Walk-in</option>
                  <option value="phone">Telepon</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="online">Online</option>
                  <option value="repeat">Tamu berulang</option>
                </Select>
              </Field>
              <Field label="Catatan" className="sm:col-span-2">
                <Textarea name="notes" placeholder="Permintaan khusus, jam kedatangan, dll." />
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Paket karaoke (opsional)"
              description="Room publik atau room privat milik villa ini."
              action={
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                  <input
                    type="checkbox"
                    name="addKaraoke"
                    value="on"
                    checked={karaokeEnabled}
                    onChange={(e) => setKaraokeEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Tambahkan
                </label>
              }
            />
            {karaokeEnabled ? (
              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <Field label="Room karaoke" className="sm:col-span-2">
                  <Select
                    name="karaokeUnitId"
                    value={karaokeUnitId}
                    onChange={(e) => {
                      setKaraokeUnitId(e.target.value);
                      const next = karaokeUnits.find((u) => u.id === e.target.value);
                      setKaraokePlanId(next?.plans[0]?.id ?? "");
                    }}
                    required
                  >
                    <option value="">Pilih room</option>
                    {karaokeUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} {u.accessMode === "villa_private" ? "· privat villa" : "· publik"}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Tanggal">
                  <Input
                    type="date"
                    name="karaokeDate"
                    value={karaokeDate}
                    onChange={(e) => setKaraokeDate(e.target.value)}
                    required
                  />
                </Field>
                <Field label="Jam mulai">
                  <Input
                    type="time"
                    name="karaokeStartTime"
                    value={karaokeStartTime}
                    onChange={(e) => setKaraokeStartTime(e.target.value)}
                    required
                  />
                </Field>
                <Field label="Durasi (jam)">
                  <Input
                    type="number"
                    name="karaokeHours"
                    min={1}
                    step={0.5}
                    value={karaokeHours}
                    onChange={(e) => setKaraokeHours(e.target.value)}
                    required
                  />
                </Field>
                {karaokeUnit && karaokeUnit.plans.length > 1 ? (
                  <Field label="Tarif karaoke">
                    <Select
                      name="karaokePlanId"
                      value={karaokePlanId}
                      onChange={(e) => setKaraokePlanId(e.target.value)}
                    >
                      {karaokeUnit.plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} · {p.price === 0 ? "Gratis" : rupiah(p.price)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ) : (
                  <input type="hidden" name="karaokePlanId" value={karaokePlanId} />
                )}
                {karaokeUnit?.accessMode === "villa_private" ? (
                  <p className="text-xs text-slate-500 sm:col-span-2">
                    <Mic2 className="mr-1 inline h-3.5 w-3.5" />
                    Room privat harus berada di dalam rentang menginap villa.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="px-5 py-4 text-sm text-slate-500">
                Tidak ada karaoke untuk booking ini.
              </p>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Pembayaran awal (opsional)"
              description="Catat DP atau pembayaran penuh secara manual."
            />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Nominal dibayar" hint="Kosongkan jika belum ada pembayaran.">
                <Input
                  type="number"
                  name="payNow"
                  min={0}
                  value={payNow}
                  onChange={(e) => setPayNow(e.target.value)}
                  placeholder="0"
                />
              </Field>
              <Field label="Metode pembayaran">
                <Select name="methodId" defaultValue={methods[0]?.id ?? ""} disabled={!payNow || Number(payNow) <= 0}>
                  {methods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Catatan pembayaran" className="sm:col-span-2">
                <Input name="paymentNote" placeholder="No. referensi, bukti transfer, dll." />
              </Field>
            </div>
          </Card>
        </div>

        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader title="Ringkasan" />
            <div className="space-y-3 p-5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Villa</span>
                <span className="font-semibold">{rupiah(villaPrice)}</span>
              </div>
              {villaCalc && !villaCalc.ok ? (
                <p className="text-xs text-rose-600">{villaCalc.error}</p>
              ) : null}
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Karaoke</span>
                <span className="font-semibold">{rupiah(karaokePrice)}</span>
              </div>
              {karaokeCalc && !karaokeCalc.ok ? (
                <p className="text-xs text-rose-600">{karaokeCalc.error}</p>
              ) : null}
              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-base">
                <span className="font-semibold text-slate-900">Total</span>
                <span className="font-bold text-emerald-600">{rupiah(total)}</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                Harga final dihitung ulang di server. Pajak & service mengikuti
                pengaturan saat pembayaran cafe.
              </p>
              <SubmitButton className="w-full" pendingText="Menyimpan booking...">
                <CalendarCheck className="h-4 w-4" /> Simpan Booking
              </SubmitButton>
            </div>
          </Card>

          <Card className="p-4">
            <p className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <Wallet className="h-4 w-4 text-emerald-600" /> Anti double-booking aktif
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Sistem menolak booking yang jamnya bertabrakan dengan booking aktif
              lain pada unit yang sama.
            </p>
          </Card>
        </div>
      </form>
    </div>
  );
}
