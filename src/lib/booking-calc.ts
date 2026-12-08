import { diffDays, zonedToEpoch } from "./time";

export type PlanLike = {
  mode: "nightly" | "hourly" | "package" | "half_day";
  price: number;
  minDurationMinutes: number;
  durationMinutes: number | null;
  extraHourPrice: number | null;
};

export type UnitTiming = {
  checkInTime: string;
  checkOutTime: string;
  bufferMinutes: number;
};

export type BookingCalcInput = {
  mode: "nightly" | "hourly";
  date: string;
  checkOutDate?: string;
  startTime?: string;
  hours?: number;
  unit: UnitTiming;
  plan: PlanLike;
};

export type BookingCalcResult =
  | {
      ok: true;
      start: number;
      end: number;
      blockEnd: number;
      nights: number | null;
      minutes: number;
      price: number;
    }
  | { ok: false; error: string };

export function calcBooking(input: BookingCalcInput): BookingCalcResult {
  const { mode, plan } = input;

  if (mode === "nightly") {
    if (!input.checkOutDate) {
      return { ok: false, error: "Tanggal check-out wajib diisi." };
    }
    const nights = diffDays(input.date, input.checkOutDate);
    if (nights < 1) {
      return { ok: false, error: "Check-out harus setelah check-in." };
    }
    const start = zonedToEpoch(input.date, input.unit.checkInTime);
    const end = zonedToEpoch(input.checkOutDate, input.unit.checkOutTime);
    const buffer = input.unit.bufferMinutes * 60 * 1000;
    return {
      ok: true,
      start,
      end,
      blockEnd: end + buffer,
      nights,
      minutes: Math.round((end - start) / 60000),
      price: plan.price * nights,
    };
  }

  if (!input.startTime) {
    return { ok: false, error: "Jam mulai wajib diisi." };
  }
  const hours = input.hours ?? 0;
  if (hours <= 0) {
    return { ok: false, error: "Durasi harus lebih dari 0 jam." };
  }
  const start = zonedToEpoch(input.date, input.startTime);
  const minutes = Math.round(hours * 60);
  const end = start + minutes * 60 * 1000;
  const buffer = input.unit.bufferMinutes * 60 * 1000;

  let price = 0;
  if (plan.mode === "hourly") {
    const billable = Math.max(plan.minDurationMinutes || 0, minutes);
    price = plan.price * Math.ceil(billable / 60);
  } else if (plan.mode === "package") {
    const included = plan.durationMinutes ?? minutes;
    const extraMinutes = Math.max(0, minutes - included);
    price = plan.price + Math.ceil(extraMinutes / 60) * (plan.extraHourPrice ?? 0);
  } else if (plan.mode === "half_day") {
    price = plan.price;
  } else {
    price = plan.price;
  }

  return {
    ok: true,
    start,
    end,
    blockEnd: end + buffer,
    nights: null,
    minutes,
    price,
  };
}
