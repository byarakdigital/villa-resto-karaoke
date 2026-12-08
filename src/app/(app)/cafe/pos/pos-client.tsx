"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { createOrderAction, type CreateOrderInput } from "@/actions/cafe";
import {
  Alert,
  Badge,
  Card,
  CardHeader,
  Field,
  Input,
  PageHeader,
  Select,
  Textarea,
  buttonClass,
} from "@/components/ui";
import { rupiah } from "@/lib/format";
import { computeTax, type TaxSettings } from "@/lib/tax";

type Item = {
  id: string;
  name: string;
  price: number;
  categoryId: string | null;
  categoryName: string;
  stockQty: number;
  trackStock: number;
  isAvailable: number;
  unit: string;
};

type Stay = {
  folioId: string;
  folioCode: string;
  guestName: string;
  unitName: string;
};

export function PosClient({
  categories,
  items,
  methods,
  stays,
  tax,
  initialFolioId,
}: {
  categories: { id: string; name: string }[];
  items: Item[];
  methods: { id: string; name: string }[];
  stays: Stay[];
  tax: TaxSettings;
  initialFolioId?: string;
}) {
  const initialStay = stays.find((s) => s.folioId === initialFolioId);

  const [cart, setCart] = useState<Record<string, number>>({});
  const [type, setType] = useState<"dine_in" | "takeaway" | "room_charge">(
    initialFolioId ? "room_charge" : "dine_in",
  );
  const [folioId, setFolioId] = useState(initialFolioId ?? "");
  const [guestName, setGuestName] = useState("");
  const [notes, setNotes] = useState("");
  const [payNow, setPayNow] = useState(!initialFolioId);
  const [methodId, setMethodId] = useState(methods[0]?.id ?? "");
  const [result, setResult] = useState<
    { ok: true; code: string; total: number } | { ok: false; error: string } | null
  >(null);
  const [pending, startTransition] = useTransition();

  const activeItems = items.filter((item) => item.isAvailable === 1);
  const grouped = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const item of activeItems) {
      const key = item.categoryName;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return [...map.entries()];
  }, [activeItems]);

  const lines = Object.entries(cart)
    .map(([id, qty]) => {
      const item = items.find((i) => i.id === id);
      return item ? { item, qty } : null;
    })
    .filter(Boolean) as { item: Item; qty: number }[];

  const subtotal = lines.reduce((sum, line) => sum + line.item.price * line.qty, 0);
  const amounts = computeTax(subtotal, tax);
  const isRoomCharge = type === "room_charge";

  function addItem(item: Item) {
    setResult(null);
    setCart((prev) => {
      const current = prev[item.id] ?? 0;
      if (item.trackStock === 1 && current >= item.stockQty) return prev;
      return { ...prev, [item.id]: current + 1 };
    });
  }

  function changeQty(item: Item, delta: number) {
    setResult(null);
    setCart((prev) => {
      const next = (prev[item.id] ?? 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      }
      if (item.trackStock === 1 && next > item.stockQty) return prev;
      return { ...prev, [item.id]: next };
    });
  }

  function submit() {
    if (lines.length === 0) {
      setResult({ ok: false, error: "Keranjang masih kosong." });
      return;
    }
    if (isRoomCharge && !folioId) {
      setResult({ ok: false, error: "Pilih folio tamu untuk room charge." });
      return;
    }
    if (payNow && !isRoomCharge && !methodId) {
      setResult({ ok: false, error: "Pilih metode pembayaran." });
      return;
    }

    const payload: CreateOrderInput = {
      folioId: isRoomCharge ? folioId : undefined,
      type,
      guestName: guestName.trim() || undefined,
      notes: notes.trim() || undefined,
      items: lines.map((line) => ({ itemId: line.item.id, qty: line.qty })),
      payNow: isRoomCharge ? false : payNow,
      methodId: isRoomCharge || !payNow ? undefined : methodId,
    };

    startTransition(async () => {
      const response = await createOrderAction(payload);
      if (response.ok) {
        setResult({ ok: true, code: response.code, total: response.total });
        setCart({});
        setNotes("");
        setGuestName("");
      } else {
        setResult({ ok: false, error: response.error });
      }
    });
  }

  return (
    <div>
      <PageHeader
        title="Cafe POS"
        description="Pilih menu, tempel ke folio tamu atau buat pesanan walk-in."
        actions={
          <Link href="/cafe/orders" className={buttonClass("outline", "sm")}>
            Daftar pesanan
          </Link>
        }
      />

      {result?.ok ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            Pesanan <span className="font-mono font-semibold">{result.code}</span> tersimpan ·{" "}
            {rupiah(result.total)}
          </span>
          <Link href="/cafe/orders" className="text-xs font-semibold underline">
            Lihat pesanan
          </Link>
        </div>
      ) : null}
      {result && !result.ok ? <div className="mb-4"><Alert>{result.error}</Alert></div> : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          {grouped.map(([category, categoryItems]) => (
            <Card key={category}>
              <CardHeader title={category} />
              <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3">
                {categoryItems.map((item) => {
                  const inCart = cart[item.id] ?? 0;
                  const out = item.trackStock === 1 && item.stockQty <= 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => addItem(item)}
                      disabled={out || (item.trackStock === 1 && inCart >= item.stockQty)}
                      className="flex flex-col items-start rounded-lg border border-slate-200 bg-white p-3 text-left transition hover:border-emerald-400 hover:bg-emerald-50/40 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="line-clamp-2 text-sm font-medium text-slate-800">
                        {item.name}
                      </span>
                      <span className="mt-1 text-sm font-bold text-emerald-600">
                        {rupiah(item.price)}
                      </span>
                      <span className="mt-1 text-[10px] text-slate-400">
                        {item.trackStock === 1
                          ? out
                            ? "Stok habis"
                            : `Stok ${item.stockQty} ${item.unit}`
                          : "Tanpa stok"}
                      </span>
                      {inCart > 0 ? (
                        <Badge tone="green" className="mt-1">
                          {inCart} di keranjang
                        </Badge>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </Card>
          ))}
          {grouped.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              Belum ada menu tersedia. Tambahkan menu di halaman Menu & Stok.
            </Card>
          ) : null}
        </div>

        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader
              title="Keranjang"
              description={`${lines.length} item dipilih`}
              action={<ShoppingCart className="h-4 w-4 text-slate-400" />}
            />
            <div className="max-h-64 space-y-2 overflow-y-auto p-4">
              {lines.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">
                  Klik menu untuk menambahkan.
                </p>
              ) : (
                lines.map(({ item, qty }) => (
                  <div key={item.id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">{item.name}</p>
                      <p className="text-[11px] text-slate-400">{rupiah(item.price)}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => changeQty(item, -1)}
                        className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center text-sm font-semibold">{qty}</span>
                      <button
                        type="button"
                        onClick={() => changeQty(item, 1)}
                        className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCart((prev) => {
                          const copy = { ...prev };
                          delete copy[item.id];
                          return copy;
                        })}
                        className="grid h-7 w-7 place-items-center rounded-md text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3 border-t border-slate-100 p-4">
              <Field label="Tipe pesanan">
                <Select
                  value={type}
                  onChange={(e) => {
                    const next = e.target.value as typeof type;
                    setType(next);
                    if (next === "room_charge") setPayNow(false);
                  }}
                >
                  <option value="dine_in">Dine-in</option>
                  <option value="takeaway">Takeaway</option>
                  <option value="room_charge">Room charge (folio)</option>
                </Select>
              </Field>

              {isRoomCharge ? (
                <Field label="Folio tamu">
                  <Select value={folioId} onChange={(e) => setFolioId(e.target.value)}>
                    <option value="">Pilih folio</option>
                    {stays.map((stay) => (
                      <option key={stay.folioId} value={stay.folioId}>
                        {stay.guestName} · {stay.unitName} ({stay.folioCode})
                      </option>
                    ))}
                  </Select>
                  {initialStay ? (
                    <p className="mt-1 text-[11px] text-slate-400">
                      Dipilih dari booking: {initialStay.guestName}
                    </p>
                  ) : null}
                </Field>
              ) : (
                <Field label="Nama tamu (opsional)">
                  <Input
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Walk-in"
                  />
                </Field>
              )}

              <Field label="Catatan">
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Tanpa sambal, dibungkus, dll."
                  className="min-h-16"
                />
              </Field>

              {!isRoomCharge ? (
                <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={payNow}
                      onChange={(e) => setPayNow(e.target.checked)}
                      className="h-4 w-4"
                    />
                    Bayar sekarang
                  </label>
                  {payNow ? (
                    <Select value={methodId} onChange={(e) => setMethodId(e.target.value)}>
                      {methods.map((method) => (
                        <option key={method.id} value={method.id}>
                          {method.name}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      Pesanan masuk dapur; pembayaran dicatat di halaman pesanan.
                    </p>
                  )}
                </div>
              ) : (
                <p className="rounded-lg bg-sky-50 px-3 py-2 text-[11px] text-sky-700">
                  Room charge dimasukkan ke folio tamu dan dibayar saat check-out.
                </p>
              )}

              <div className="space-y-1 border-t border-slate-100 pt-3 text-sm">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal</span>
                  <span>{rupiah(subtotal)}</span>
                </div>
                {tax.serviceEnabled ? (
                  <div className="flex justify-between text-slate-500">
                    <span>Service {tax.serviceBp / 100}%</span>
                    <span>{rupiah(amounts.serviceAmount)}</span>
                  </div>
                ) : null}
                {tax.enabled ? (
                  <div className="flex justify-between text-slate-500">
                    <span>Pajak {tax.bp / 100}%</span>
                    <span>{rupiah(amounts.taxAmount)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between text-base font-bold text-slate-900">
                  <span>Total</span>
                  <span>{rupiah(amounts.total)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={submit}
                disabled={pending || lines.length === 0}
                className={buttonClass("primary", "md", "w-full")}
              >
                <UtensilsCrossed className="h-4 w-4" />
                {pending ? "Menyimpan..." : isRoomCharge ? "Kirim ke Folio" : payNow ? "Bayar & Simpan" : "Simpan Pesanan"}
              </button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
