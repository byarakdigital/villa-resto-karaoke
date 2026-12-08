import Link from "next/link";
import {
  ArrowLeft,
  BedDouble,
  Building2,
  Lock,
  Mic2,
  Plus,
  Power,
  Trash2,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getAllUnitsWithPlans } from "@/lib/queries";
import { rupiah, titleCase } from "@/lib/format";
import {
  Alert,
  Badge,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Textarea,
  buttonClass,
} from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import {
  addRatePlanAction,
  createUnitAction,
  deleteRatePlanAction,
  toggleRatePlanActiveAction,
  toggleUnitActiveAction,
  updateRatePlanAction,
  updateUnitAction,
} from "@/actions/units";

export const dynamic = "force-dynamic";

const planModeLabel: Record<string, string> = {
  nightly: "Harian",
  hourly: "Per jam",
  package: "Paket",
  half_day: "Setengah hari",
};

function planSummary(plan: {
  mode: string;
  price: number;
  durationMinutes: number | null;
  minDurationMinutes: number;
  extraHourPrice: number | null;
}) {
  const parts = [rupiah(plan.price)];
  if (plan.mode === "nightly") parts.push("per malam");
  if (plan.mode === "half_day") parts.push("setengah hari");
  if (plan.mode === "hourly") parts.push("per jam");
  if (plan.mode === "package") parts.push("per paket");
  if (plan.mode === "hourly" && plan.minDurationMinutes > 0) {
    parts.push(`min ${plan.minDurationMinutes / 60} jam`);
  }
  if (plan.mode === "package" && plan.durationMinutes) {
    parts.push(`termasuk ${plan.durationMinutes / 60} jam`);
    if (plan.extraHourPrice) {
      parts.push(`+ ${rupiah(plan.extraHourPrice)}/jam berikutnya`);
    }
  }
  return parts.join(" · ");
}

export default async function UnitsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireRole(["owner", "admin"]);
  const params = await searchParams;
  const allUnits = await getAllUnitsWithPlans();
  const villas = allUnits.filter((unit) => unit.kind === "villa");
  const karaokeRooms = allUnits.filter((unit) => unit.kind === "karaoke_room");

  return (
    <div>
      <PageHeader
        title="Unit & Tarif"
        description="Tambah villa, room karaoke, dan paket tarifnya. Perubahan langsung dipakai form booking."
        actions={
          <Link href="/settings" className={buttonClass("outline", "sm")}>
            <ArrowLeft className="h-4 w-4" /> Pengaturan umum
          </Link>
        }
      />

      {params.saved ? (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Perubahan berhasil disimpan.
        </div>
      ) : null}
      {params.error ? (
        <div className="mb-4">
          <Alert>{params.error}</Alert>
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="Tambah unit"
          description="Villa baru atau room karaoke, lengkap dengan tarif awal (opsional)."
          action={<Building2 className="h-4 w-4 text-slate-400" />}
        />
        <form action={createUnitAction} className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Nama unit" className="sm:col-span-2">
              <Input name="name" placeholder="Villa D / Room VIP" required />
            </Field>
            <Field label="Kode">
              <Input name="code" placeholder="VD" required />
            </Field>
            <Field label="Urutan tampil">
              <Input name="sort_order" type="number" defaultValue={99} />
            </Field>

            <Field label="Jenis">
              <Select name="kind" defaultValue="villa">
                <option value="villa">Villa</option>
                <option value="karaoke_room">Room Karaoke</option>
              </Select>
            </Field>
            <Field label="Mode sewa">
              <Select name="rental_mode" defaultValue="nightly">
                <option value="nightly">Harian</option>
                <option value="hourly">Per jam</option>
                <option value="mixed">Harian / per jam</option>
              </Select>
            </Field>
            <Field label="Akses">
              <Select name="access_mode" defaultValue="public">
                <option value="public">Publik</option>
                <option value="villa_private">Privat villa</option>
              </Select>
            </Field>
            <Field label="Induk villa (untuk privat)">
              <Select name="parent_unit_id" defaultValue="">
                <option value="">Tidak ada</option>
                {villas.map((villa) => (
                  <option key={villa.id} value={villa.id}>
                    {villa.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Kapasitas (orang)">
              <Input name="capacity" type="number" min={1} defaultValue={4} />
            </Field>
            <Field label="Buffer bersih (menit)">
              <Input name="buffer_minutes" type="number" min={0} defaultValue={0} />
            </Field>
            <Field label="Check-in">
              <Input name="check_in_time" type="time" defaultValue="14:00" />
            </Field>
            <Field label="Check-out">
              <Input name="check_out_time" type="time" defaultValue="12:00" />
            </Field>
            <Field label="Jam buka">
              <Input name="open_time" type="time" defaultValue="00:00" />
            </Field>
            <Field label="Jam tutup">
              <Input name="close_time" type="time" defaultValue="23:59" />
            </Field>
          </div>

          <Field label="Deskripsi (opsional)">
            <Textarea
              name="description"
              placeholder="Fasilitas, kolam, kapasitas, dll."
              className="min-h-16"
            />
          </Field>

          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Tarif awal (boleh dikosongkan)
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Field label="Nama tarif" className="lg:col-span-2">
                <Input name="plan_name" placeholder="Harian / Paket 3 Jam" />
              </Field>
              <Field label="Mode tarif">
                <Select name="plan_mode" defaultValue="nightly">
                  <option value="nightly">Harian</option>
                  <option value="hourly">Per jam</option>
                  <option value="package">Paket</option>
                  <option value="half_day">Setengah hari</option>
                </Select>
              </Field>
              <Field label="Harga (Rp)">
                <Input name="plan_price" type="number" min={0} defaultValue={0} />
              </Field>
              <Field label="Durasi termasuk (menit)" hint="Untuk mode paket">
                <Input name="plan_duration" type="number" min={0} defaultValue={0} />
              </Field>
              <Field label="Min. durasi (menit)">
                <Input name="plan_min_duration" type="number" min={0} defaultValue={0} />
              </Field>
              <Field label="Harga jam tambahan">
                <Input name="plan_extra_hour" type="number" min={0} defaultValue={0} />
              </Field>
            </div>
          </div>

          <SubmitButton pendingText="Menyimpan...">
            <Plus className="h-4 w-4" /> Tambah Unit
          </SubmitButton>
        </form>
      </Card>

      <div className="mt-6 space-y-4">
        <SectionHeader
          icon={<BedDouble className="h-4 w-4 text-emerald-600" />}
          title="Villa"
          count={villas.length}
        />
        {villas.length === 0 ? (
          <Card>
            <EmptyState title="Belum ada villa" description="Tambahkan lewat form di atas." />
          </Card>
        ) : (
          villas.map((unit) => (
            <UnitCard key={unit.id} unit={unit} villas={villas} />
          ))
        )}

        <SectionHeader
          icon={<Mic2 className="h-4 w-4 text-violet-600" />}
          title="Room Karaoke"
          count={karaokeRooms.length}
        />
        {karaokeRooms.length === 0 ? (
          <Card>
            <EmptyState
              title="Belum ada room karaoke"
              description="Tambahkan room publik atau room privat villa."
            />
          </Card>
        ) : (
          karaokeRooms.map((unit) => (
            <UnitCard key={unit.id} unit={unit} villas={villas} />
          ))
        )}
      </div>

      <p className="mt-4 text-[11px] text-slate-400">
        Unit nonaktif tidak muncul di form booking, tetapi riwayat booking tetap aman.
        Tarif yang sudah dipakai booking tidak bisa dihapus — nonaktifkan saja.
      </p>
    </div>
  );
}

function SectionHeader({
  icon,
  title,
  count,
}: {
  icon: React.ReactNode;
  title: string;
  count: number;
}) {
  return (
    <div className="flex items-center gap-2 pt-2">
      {icon}
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
        {count}
      </span>
    </div>
  );
}

type UnitWithPlans = Awaited<ReturnType<typeof getAllUnitsWithPlans>>[number];

function UnitCard({
  unit,
  villas,
}: {
  unit: UnitWithPlans;
  villas: UnitWithPlans[];
}) {
  const isPrivate = unit.accessMode === "villa_private";
  const parent = villas.find((villa) => villa.id === unit.parentUnitId);

  return (
    <Card>
      <CardHeader
        title={`${unit.name} · ${unit.code}`}
        description={[
          unit.kind === "villa" ? "Villa" : "Karaoke",
          titleCase(unit.rentalMode),
          `${unit.capacity} orang`,
          isPrivate ? `privat ${parent?.name ?? "villa"}` : "publik",
          `check-in ${unit.checkInTime} / check-out ${unit.checkOutTime}`,
          unit.bufferMinutes > 0 ? `buffer ${unit.bufferMinutes} menit` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        action={
          <div className="flex items-center gap-2">
            <Badge tone={unit.isActive ? "green" : "slate"}>
              {unit.isActive ? "Aktif" : "Nonaktif"}
            </Badge>
            <form action={toggleUnitActiveAction}>
              <input type="hidden" name="unitId" value={unit.id} />
              <SubmitButton
                variant={unit.isActive ? "outline" : "primary"}
                className="h-8 px-2 text-xs"
                pendingText="..."
              >
                <Power className="h-3.5 w-3.5" />
                {unit.isActive ? "Nonaktifkan" : "Aktifkan"}
              </SubmitButton>
            </form>
          </div>
        }
      />

      <div className="space-y-3 p-4">
        <details className="rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-slate-600">
            Edit detail unit
          </summary>
          <form action={updateUnitAction} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="hidden" name="unitId" value={unit.id} />
            <Field label="Nama" className="sm:col-span-2">
              <Input name="name" defaultValue={unit.name} required />
            </Field>
            <Field label="Kode">
              <Input name="code" defaultValue={unit.code} required />
            </Field>
            <Field label="Urutan">
              <Input name="sort_order" type="number" defaultValue={unit.sortOrder} />
            </Field>
            <Field label="Kapasitas">
              <Input name="capacity" type="number" min={1} defaultValue={unit.capacity} />
            </Field>
            <Field label="Buffer (menit)">
              <Input
                name="buffer_minutes"
                type="number"
                min={0}
                defaultValue={unit.bufferMinutes}
              />
            </Field>
            <Field label="Check-in">
              <Input name="check_in_time" type="time" defaultValue={unit.checkInTime} />
            </Field>
            <Field label="Check-out">
              <Input name="check_out_time" type="time" defaultValue={unit.checkOutTime} />
            </Field>
            <Field label="Jam buka">
              <Input name="open_time" type="time" defaultValue={unit.openTime} />
            </Field>
            <Field label="Jam tutup">
              <Input name="close_time" type="time" defaultValue={unit.closeTime} />
            </Field>

            {unit.kind === "karaoke_room" ? (
              <>
                <Field label="Akses">
                  <Select name="access_mode" defaultValue={unit.accessMode}>
                    <option value="public">Publik</option>
                    <option value="villa_private">Privat villa</option>
                  </Select>
                </Field>
                <Field label="Induk villa">
                  <Select name="parent_unit_id" defaultValue={unit.parentUnitId ?? ""}>
                    <option value="">Tidak ada</option>
                    {villas.map((villa) => (
                      <option key={villa.id} value={villa.id}>
                        {villa.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </>
            ) : null}

            <Field label="Deskripsi" className="sm:col-span-2 lg:col-span-4">
              <Textarea name="description" defaultValue={unit.description ?? ""} />
            </Field>

            <div className="sm:col-span-2 lg:col-span-4">
              <SubmitButton pendingText="Menyimpan...">Simpan Unit</SubmitButton>
            </div>
          </form>
        </details>

        <div className="rounded-lg border border-slate-200">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Tarif & paket
            </p>
            {isPrivate ? (
              <Badge tone="violet">
                <Lock className="h-3 w-3" /> Privat
              </Badge>
            ) : null}
          </div>

          {unit.plans.length === 0 ? (
            <p className="px-3 py-4 text-xs text-slate-400">
              Belum ada tarif. Unit ini belum bisa dipakai booking.
            </p>
          ) : (
            <ul className="divide-y divide-slate-50">
              {unit.plans.map((plan) => (
                <li key={plan.id} className="px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium text-slate-800">{plan.name}</span>
                        <Badge tone="slate">{planModeLabel[plan.mode] ?? plan.mode}</Badge>
                        {plan.isActive !== 1 ? <Badge tone="red">Nonaktif</Badge> : null}
                      </div>
                      <p className="text-[11px] text-slate-500">{planSummary(plan)}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <form action={toggleRatePlanActiveAction}>
                        <input type="hidden" name="planId" value={plan.id} />
                        <SubmitButton
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          pendingText="..."
                        >
                          {plan.isActive === 1 ? "Nonaktifkan" : "Aktifkan"}
                        </SubmitButton>
                      </form>
                      <form action={deleteRatePlanAction}>
                        <input type="hidden" name="planId" value={plan.id} />
                        <SubmitButton
                          variant="ghost"
                          className="h-7 px-2 text-[11px] text-rose-600 hover:bg-rose-50"
                          pendingText="..."
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Hapus
                        </SubmitButton>
                      </form>
                    </div>
                  </div>

                  <details className="mt-1.5">
                    <summary className="cursor-pointer text-[11px] font-semibold text-emerald-700">
                      Edit tarif
                    </summary>
                    <form
                      action={updateRatePlanAction}
                      className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-6"
                    >
                      <input type="hidden" name="planId" value={plan.id} />
                      <Field label="Nama" className="lg:col-span-2">
                        <Input name="plan_name" defaultValue={plan.name} required className="h-9" />
                      </Field>
                      <Field label="Mode">
                        <Select name="plan_mode" defaultValue={plan.mode} className="h-9">
                          <option value="nightly">Harian</option>
                          <option value="hourly">Per jam</option>
                          <option value="package">Paket</option>
                          <option value="half_day">Setengah hari</option>
                        </Select>
                      </Field>
                      <Field label="Harga">
                        <Input
                          name="plan_price"
                          type="number"
                          min={0}
                          defaultValue={plan.price}
                          className="h-9"
                        />
                      </Field>
                      <Field label="Durasi (menit)">
                        <Input
                          name="plan_duration"
                          type="number"
                          min={0}
                          defaultValue={plan.durationMinutes ?? 0}
                          className="h-9"
                        />
                      </Field>
                      <Field label="Min. durasi">
                        <Input
                          name="plan_min_duration"
                          type="number"
                          min={0}
                          defaultValue={plan.minDurationMinutes}
                          className="h-9"
                        />
                      </Field>
                      <Field label="Jam tambahan">
                        <Input
                          name="plan_extra_hour"
                          type="number"
                          min={0}
                          defaultValue={plan.extraHourPrice ?? 0}
                          className="h-9"
                        />
                      </Field>
                      <div className="flex items-end sm:col-span-2 lg:col-span-6">
                        <SubmitButton className="h-9 px-3 text-xs" pendingText="...">
                          Simpan Tarif
                        </SubmitButton>
                      </div>
                    </form>
                  </details>
                </li>
              ))}
            </ul>
          )}

          <details className="border-t border-slate-100 px-3 py-2">
            <summary className="cursor-pointer text-xs font-semibold text-emerald-700">
              + Tambah tarif / paket
            </summary>
            <form
              action={addRatePlanAction}
              className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-6"
            >
              <input type="hidden" name="unitId" value={unit.id} />
              <Field label="Nama" className="lg:col-span-2">
                <Input name="plan_name" placeholder="Paket 3 Jam" required className="h-9" />
              </Field>
              <Field label="Mode">
                <Select name="plan_mode" defaultValue="package" className="h-9">
                  <option value="nightly">Harian</option>
                  <option value="hourly">Per jam</option>
                  <option value="package">Paket</option>
                  <option value="half_day">Setengah hari</option>
                </Select>
              </Field>
              <Field label="Harga">
                <Input name="plan_price" type="number" min={0} defaultValue={0} className="h-9" />
              </Field>
              <Field label="Durasi (menit)">
                <Input name="plan_duration" type="number" min={0} defaultValue={0} className="h-9" />
              </Field>
              <Field label="Min. durasi">
                <Input name="plan_min_duration" type="number" min={0} defaultValue={0} className="h-9" />
              </Field>
              <Field label="Jam tambahan">
                <Input name="plan_extra_hour" type="number" min={0} defaultValue={0} className="h-9" />
              </Field>
              <div className="flex items-end sm:col-span-2 lg:col-span-6">
                <SubmitButton className="h-9 px-3 text-xs" pendingText="Menyimpan...">
                  <Plus className="h-3.5 w-3.5" /> Tambah Tarif
                </SubmitButton>
              </div>
            </form>
          </details>
        </div>
      </div>
    </Card>
  );
}
