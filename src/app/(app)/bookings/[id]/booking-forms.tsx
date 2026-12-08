"use client";

import { useActionState, useMemo, useState } from "react";
import { CreditCard, Mic2 } from "lucide-react";
import {
  addKaraokeAction,
  addPaymentAction,
  type ActionResult,
} from "@/actions/bookings";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Field, Input, Select } from "@/components/ui";
import { calcBooking } from "@/lib/booking-calc";
import { rupiah } from "@/lib/format";

type Plan = {
  id: string;
  name: string;
  mode: "nightly" | "hourly" | "package" | "half_day";
  price: number;
  minDurationMinutes: number;
  durationMinutes: number | null;
  extraHourPrice: number | null;
};

export type RoomOption = {
  id: string;
  name: string;
  accessMode: "public" | "villa_private";
  checkInTime: string;
  checkOutTime: string;
  openTime: string;
  closeTime: string;
  bufferMinutes: number;
  plans: Plan[];
};

export function AddKaraokeForm({
  folioId,
  parentBookingId,
  rooms,
  defaultDate,
}: {
  folioId: string;
  parentBookingId: string;
  rooms: RoomOption[];
  defaultDate: string;
}) {
  const [state, formAction] = useActionState<ActionResult, FormData>(addKaraokeAction, {});
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? "");
  const [planId, setPlanId] = useState(rooms[0]?.plans[0]?.id ?? "");
  const [date, setDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState("19:00");
  const [hours, setHours] = useState("2");

  const room = rooms.find((r) => r.id === roomId) ?? null;
  const plan = room?.plans.find((p) => p.id === planId) ?? room?.plans[0] ?? null;

  const calc = useMemo(
    () =>
      room && plan
        ? calcBooking({
            mode: "hourly",
            date,
            startTime,
            hours: Number(hours),
            unit: room,
            plan,
          })
        : null,
    [room, plan, date, startTime, hours],
  );

  if (rooms.length === 0) {
    return (
      <p className="px-5 py-4 text-sm text-slate-500">
        Tidak ada room karaoke yang tersedia untuk villa ini.
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-3 p-5">
      {state.error ? <Alert>{state.error}</Alert> : null}
      <input type="hidden" name="folioId" value={folioId} />
      <input type="hidden" name="parentBookingId" value={parentBookingId} />

      <Field label="Room">
        <Select
          name="unitId"
          value={roomId}
          onChange={(e) => {
            setRoomId(e.target.value);
            const next = rooms.find((r) => r.id === e.target.value);
            setPlanId(next?.plans[0]?.id ?? "");
          }}
          required
        >
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} {r.accessMode === "villa_private" ? "· privat" : "· publik"}
            </option>
          ))}
        </Select>
      </Field>

      <div className="grid grid-cols-3 gap-2">
        <Field label="Tanggal">
          <Input
            type="date"
            name="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </Field>
        <Field label="Mulai">
          <Input
            type="time"
            name="startTime"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            required
          />
        </Field>
        <Field label="Jam">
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
      </div>

      {room && room.plans.length > 1 ? (
        <Field label="Tarif">
          <Select
            name="ratePlanId"
            value={planId}
            onChange={(e) => setPlanId(e.target.value)}
          >
            {room.plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.price === 0 ? "Gratis" : rupiah(p.price)}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <input type="hidden" name="ratePlanId" value={planId} />
      )}

      <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
        <span className="text-slate-500">Perkiraan biaya</span>
        <span className="font-semibold text-slate-900">
          {calc?.ok ? rupiah(calc.price) : "—"}
        </span>
      </div>

      <SubmitButton className="w-full" pendingText="Menambahkan...">
        <Mic2 className="h-4 w-4" /> Tambah Karaoke
      </SubmitButton>
    </form>
  );
}

export function AddPaymentForm({
  folioId,
  bookingId,
  methods,
  balance,
  returnTo,
}: {
  folioId: string;
  bookingId: string;
  methods: { id: string; name: string }[];
  balance: number;
  returnTo: string;
}) {
  const [state, formAction] = useActionState<ActionResult, FormData>(addPaymentAction, {});

  return (
    <form action={formAction} className="space-y-3 p-5">
      {state.error ? <Alert>{state.error}</Alert> : null}
      <input type="hidden" name="folioId" value={folioId} />
      <input type="hidden" name="bookingId" value={bookingId} />
      <input type="hidden" name="returnTo" value={returnTo} />

      <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
        <span className="text-slate-500">Sisa tagihan</span>
        <span className="ml-2 font-bold text-slate-900">{rupiah(Math.max(0, balance))}</span>
      </div>

      <Field label="Nominal">
        <Input
          name="amount"
          type="number"
          min={1}
          defaultValue={balance > 0 ? balance : ""}
          required
        />
      </Field>
      <Field label="Metode">
        <Select name="methodId" defaultValue={methods[0]?.id ?? ""} required>
          {methods.map((method) => (
            <option key={method.id} value={method.id}>
              {method.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="No. referensi (opsional)">
        <Input name="referenceNo" placeholder="Mis. 123456 / kode QRIS" />
      </Field>
      <Field label="Catatan (opsional)">
        <Input name="notes" placeholder="Keterangan pembayaran" />
      </Field>

      <SubmitButton className="w-full" pendingText="Menyimpan...">
        <CreditCard className="h-4 w-4" /> Catat Pembayaran
      </SubmitButton>
    </form>
  );
}
