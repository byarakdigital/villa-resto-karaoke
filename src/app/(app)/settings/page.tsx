import { Badge, Card, CardHeader, Field, Input, PageHeader, Select, buttonClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { requireRole } from "@/lib/auth";
import { getPaymentMethods, getUnitsWithPlans } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { titleCase } from "@/lib/format";
import {
  addPaymentMethodAction,
  addUnitAction,
  addUserAction,
  saveSettingsAction,
} from "@/actions/settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await requireRole(["owner", "admin"]);
  const params = await searchParams;
  const db = await getDb();
  const [settings, units, methods, userRows] = await Promise.all([
    getSettings(),
    getUnitsWithPlans(),
    getPaymentMethods(),
    db.select().from(users).orderBy(users.name),
  ]);

  const villas = units.filter((u) => u.kind === "villa");

  return (
    <div>
      <PageHeader
        title="Pengaturan"
        description="Konfigurasi bisnis, pajak, unit, metode pembayaran, dan pengguna."
      />

      {params.saved ? (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Perubahan berhasil disimpan.
        </div>
      ) : null}
      {params.error ? (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {params.error}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Bisnis & pajak" description="Tampil di invoice dan dipakai perhitungan." />
          <form action={saveSettingsAction} className="grid gap-3 p-5 sm:grid-cols-2">
            <Field label="Nama bisnis" className="sm:col-span-2">
              <Input name="business_name" defaultValue={settings.business_name ?? ""} />
            </Field>
            <Field label="Tagline">
              <Input name="business_tagline" defaultValue={settings.business_tagline ?? ""} />
            </Field>
            <Field label="Telepon">
              <Input name="business_phone" defaultValue={settings.business_phone ?? ""} />
            </Field>
            <Field label="Alamat" className="sm:col-span-2">
              <Input name="business_address" defaultValue={settings.business_address ?? ""} />
            </Field>
            <Field label="Prefix invoice">
              <Input name="invoice_prefix" defaultValue={settings.invoice_prefix ?? "INV"} />
            </Field>
            <Field label="Hold booking (menit)">
              <Input
                name="booking_hold_minutes"
                type="number"
                min={1}
                defaultValue={settings.booking_hold_minutes ?? "15"}
              />
            </Field>

            <div className="sm:col-span-2 mt-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  name="tax_enabled"
                  defaultChecked={settings.tax_enabled === "1"}
                  className="h-4 w-4"
                />
                Aktifkan pajak (PPN)
              </label>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <Field label="Persentase pajak (%)">
                  <Input
                    name="tax_percent"
                    type="number"
                    step="0.01"
                    min={0}
                    defaultValue={Number(settings.tax_percent_bp ?? 0) / 100}
                  />
                </Field>
                <label className="flex items-end gap-2 pb-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    name="tax_inclusive"
                    defaultChecked={settings.tax_inclusive === "1"}
                    className="h-4 w-4"
                  />
                  Harga sudah termasuk pajak
                </label>
              </div>
              <label className="mt-2 flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  name="service_enabled"
                  defaultChecked={settings.service_enabled === "1"}
                  className="h-4 w-4"
                />
                Aktifkan service charge
              </label>
              <div className="mt-2">
                <Field label="Persentase service (%)">
                  <Input
                    name="service_percent"
                    type="number"
                    step="0.01"
                    min={0}
                    defaultValue={Number(settings.service_percent_bp ?? 0) / 100}
                  />
                </Field>
              </div>
            </div>

            <div className="sm:col-span-2">
              <SubmitButton pendingText="Menyimpan...">Simpan Pengaturan</SubmitButton>
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader title="Tambah unit" description="Villa atau room karaoke baru." />
          <form action={addUnitAction} className="grid gap-3 p-5 sm:grid-cols-2">
            <Field label="Nama unit">
              <Input name="name" placeholder="Villa D" required />
            </Field>
            <Field label="Kode">
              <Input name="code" placeholder="VD" required />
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
            <Field label="Kapasitas">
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
            <Field label="Buka">
              <Input name="open_time" type="time" defaultValue="00:00" />
            </Field>
            <Field label="Tutup">
              <Input name="close_time" type="time" defaultValue="23:59" />
            </Field>
            <Field label="Tarif awal">
              <Input name="price" type="number" min={0} defaultValue={0} />
            </Field>
            <Field label="Mode tarif">
              <Select name="plan_mode" defaultValue="nightly">
                <option value="nightly">Harian</option>
                <option value="hourly">Per jam</option>
                <option value="package">Paket</option>
                <option value="half_day">Setengah hari</option>
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <SubmitButton pendingText="Menambahkan...">Tambah Unit</SubmitButton>
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader title="Unit & tarif" description={`${units.length} unit terdaftar.`} />
          <ul className="divide-y divide-slate-50">
            {units.map((unit) => (
              <li key={unit.id} className="px-5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      {unit.name}{" "}
                      <span className="font-mono text-[11px] text-slate-400">{unit.code}</span>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {unit.kind === "villa" ? "Villa" : "Karaoke"} ·{" "}
                      {titleCase(unit.rentalMode)} · {unit.capacity} org
                      {unit.accessMode === "villa_private" ? " · privat" : ""}
                    </p>
                  </div>
                  <Badge tone={unit.isActive ? "green" : "slate"}>
                    {unit.isActive ? "Aktif" : "Nonaktif"}
                  </Badge>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {unit.plans.length === 0 ? (
                    <span className="text-[11px] text-rose-500">Belum ada tarif</span>
                  ) : (
                    unit.plans.map((plan) => (
                      <span
                        key={plan.id}
                        className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600"
                      >
                        {plan.name}: Rp{plan.price.toLocaleString("id-ID")}
                      </span>
                    ))
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Metode pembayaran" description="Daftar statis untuk pencatatan pembayaran." />
          <form action={addPaymentMethodAction} className="grid gap-3 border-b border-slate-100 p-5 sm:grid-cols-2">
            <Field label="Nama">
              <Input name="name" placeholder="Transfer BRI" required />
            </Field>
            <Field label="Jenis">
              <Select name="kind" defaultValue="bank_transfer">
                <option value="cash">Tunai</option>
                <option value="bank_transfer">Transfer bank</option>
                <option value="qris">QRIS</option>
                <option value="card">Kartu</option>
                <option value="other">Lainnya</option>
              </Select>
            </Field>
            <Field label="Info akun (opsional)" className="sm:col-span-2">
              <Input name="account_info" placeholder="No. rekening / instruksi" />
            </Field>
            <div className="sm:col-span-2">
              <SubmitButton pendingText="Menambahkan...">Tambah Metode</SubmitButton>
            </div>
          </form>
          <ul className="divide-y divide-slate-50">
            {methods.map((method) => (
              <li key={method.id} className="flex items-center justify-between px-5 py-2.5">
                <div>
                  <p className="text-sm font-medium text-slate-800">{method.name}</p>
                  <p className="text-[11px] text-slate-400">
                    {titleCase(method.kind)}
                    {method.accountInfo ? ` · ${method.accountInfo}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Pengguna" description={`Login staf. Anda masuk sebagai ${user.name}.`} />
          <form action={addUserAction} className="grid gap-3 border-b border-slate-100 p-5 sm:grid-cols-5">
            <Field label="Nama">
              <Input name="name" required />
            </Field>
            <Field label="Email">
              <Input name="email" type="email" required />
            </Field>
            <Field label="Password">
              <Input name="password" type="password" minLength={6} required />
            </Field>
            <Field label="Role">
              <Select name="role" defaultValue="front_desk">
                <option value="owner">Owner</option>
                <option value="admin">Admin</option>
                <option value="front_desk">Front Desk</option>
                <option value="karaoke">Karaoke</option>
                <option value="cafe">Cafe</option>
              </Select>
            </Field>
            <div className="flex items-end">
              <SubmitButton className="w-full" pendingText="...">Tambah</SubmitButton>
            </div>
          </form>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-2">Nama</th>
                  <th className="px-5 py-2">Email</th>
                  <th className="px-5 py-2">Role</th>
                  <th className="px-5 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {userRows.map((row) => (
                  <tr key={row.id} className="border-t border-slate-50">
                    <td className="px-5 py-2.5 font-medium text-slate-800">{row.name}</td>
                    <td className="px-5 py-2.5 text-slate-500">{row.email}</td>
                    <td className="px-5 py-2.5">{titleCase(row.role)}</td>
                    <td className="px-5 py-2.5">
                      <Badge tone={row.isActive ? "green" : "slate"}>
                        {row.isActive ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <p className="mt-4 text-[11px] text-slate-400">
        Catatan: perubahan tarif per unit lanjutan dapat dilakukan melalui seed/DB.
        Form ini membuat unit beserta satu tarif awal.
      </p>
    </div>
  );
}
