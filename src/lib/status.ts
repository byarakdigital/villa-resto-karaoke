import type { Tone } from "@/components/ui";

type StatusMeta = { label: string; tone: Tone };

export const bookingStatusMeta: Record<string, StatusMeta> = {
  hold: { label: "Hold", tone: "amber" },
  confirmed: { label: "Terkonfirmasi", tone: "blue" },
  checked_in: { label: "Check-in", tone: "green" },
  completed: { label: "Selesai", tone: "slate" },
  cancelled: { label: "Batal", tone: "red" },
  expired: { label: "Kedaluwarsa", tone: "slate" },
  no_show: { label: "No-show", tone: "red" },
};

export const orderStatusMeta: Record<string, StatusMeta> = {
  draft: { label: "Draft", tone: "slate" },
  sent: { label: "Dikirim", tone: "amber" },
  preparing: { label: "Diproses", tone: "blue" },
  served: { label: "Disajikan", tone: "green" },
  paid: { label: "Lunas", tone: "green" },
  void: { label: "Void", tone: "red" },
};

export const paymentStatusMeta: Record<string, StatusMeta> = {
  pending: { label: "Pending", tone: "amber" },
  verified: { label: "Terverifikasi", tone: "green" },
  void: { label: "Void", tone: "red" },
};

export const folioStatusMeta: Record<string, StatusMeta> = {
  open: { label: "Terbuka", tone: "blue" },
  closed: { label: "Ditutup", tone: "slate" },
  void: { label: "Void", tone: "red" },
};

export const bookingStatuses = [
  "hold",
  "confirmed",
  "checked_in",
  "completed",
  "cancelled",
  "expired",
  "no_show",
] as const;

export const activeBookingStatuses = ["hold", "confirmed", "checked_in"] as const;
