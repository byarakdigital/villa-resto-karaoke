"use client";

import { useActionState, useMemo, useState } from "react";
import { Mic2 } from "lucide-react";
import { createBookingAction, type ActionResult } from "@/actions/bookings";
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

type Room = {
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

export function KaraokeWalkInForm({
  rooms,
  methods,
  defaultDate,
}: {
  rooms: Room[];
  methods: { id: string; name: string }[];
  defaultDate: string;
}) {
  const [state, formAction] = useActionState<ActionResult, FormData>(createBookingAction, {});
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? "");
  const [planId, setPlanId] = useState(rooms[0]?.plans[0]?.id ?? "");
  const [date, setDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState("19:00");
  const [hours, setHours] = useState("2");
  const [payNow, setPayNow] = useState("");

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

  return (
    <form action={formAction} className="space-y-3 p-5">
      {state.error ? <Alert>{state.error}</Alert> : null}
      <input type="hidden" name="mode" value="hourly" />
      <input type="hidden" name="source" value="walk_in" />

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Room" className="sm:col-span-2">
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
        <Field label="Tanggal">
          <Input
            type="date"
            name="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </Field>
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
        <Field label="Nama tamu">
          <Input name="guestName" placeholder="Nama tamu" required />
        </Field>
        <Field label="No. telepon">
          <Input name="guestPhone" placeholder="0812..." />
        </Field>
        <Field label="Dibayar sekarang">
          <Input
            name="payNow"
            type="number"
            min={0}
            value={payNow}
            onChange={(e) => setPayNow(e.target.value)}
            placeholder="0"
          />
        </Field>
        <Field label="Metode">
          <Select name="methodId" defaultValue={methods[0]?.id ?? ""}>
            {methods.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
        <span className="text-slate-500">Perkiraan biaya</span>
        <span className="font-semibold text-slate-900">
          {calc?.ok ? rupiah(calc.price) : "—"}
        </span>
      </div>

      <SubmitButton className="w-full" pendingText="Menyimpan...">
        <Mic2 className="h-4 w-4" /> Buat Booking Karaoke
      </SubmitButton>
    </form>
  );
}
