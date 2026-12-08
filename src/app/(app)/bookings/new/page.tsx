import { requireUser } from "@/lib/auth";
import { getPaymentMethods, getUnitsWithPlans } from "@/lib/queries";
import { todayLocalDate } from "@/lib/time";
import { NewBookingForm } from "./new-booking-form";

export const dynamic = "force-dynamic";

export default async function NewBookingPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; unit?: string }>;
}) {
  await requireUser();
  const params = await searchParams;
  const [units, methods] = await Promise.all([getUnitsWithPlans(), getPaymentMethods()]);

  const defaultDate = /^\d{4}-\d{2}-\d{2}$/.test(params.date ?? "")
    ? (params.date as string)
    : todayLocalDate();

  return (
    <NewBookingForm
      units={units}
      methods={methods}
      defaultDate={defaultDate}
      defaultUnitId={params.unit}
    />
  );
}
