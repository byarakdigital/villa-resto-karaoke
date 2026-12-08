import Link from "next/link";
import { AlertTriangle, PackagePlus } from "lucide-react";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cafeCategories, cafeItems, stockMovements, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { rupiah } from "@/lib/format";
import { formatDate } from "@/lib/time";
import {
  Alert,
  Badge,
  Card,
  CardHeader,
  EmptyState,
  Input,
  PageHeader,
  Select,
  buttonClass,
} from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { restockItemAction, updateMenuItemAction } from "@/actions/cafe";
import { AddMenuItemForm } from "./add-item-form";

export const dynamic = "force-dynamic";

export default async function MenuPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireUser();
  const params = await searchParams;
  const db = await getDb();

  const [categories, itemRows, movements] = await Promise.all([
    db.select().from(cafeCategories).orderBy(cafeCategories.sortOrder),
    db
      .select({ item: cafeItems, category: cafeCategories })
      .from(cafeItems)
      .leftJoin(cafeCategories, eq(cafeCategories.id, cafeItems.categoryId))
      .orderBy(cafeItems.name),
    db
      .select({ movement: stockMovements, item: cafeItems, user: users })
      .from(stockMovements)
      .leftJoin(cafeItems, eq(cafeItems.id, stockMovements.itemId))
      .leftJoin(users, eq(users.id, stockMovements.createdBy))
      .orderBy(desc(stockMovements.createdAt))
      .limit(12),
  ]);

  return (
    <div>
      <PageHeader
        title="Menu & Stok"
        description="Kelola harga, ketersediaan, dan pergerakan stok cafe."
        actions={
          <Link href="/cafe/pos" className={buttonClass("outline", "sm")}>
            Buka POS
          </Link>
        }
      />

      {params.error ? (
        <div className="mb-4">
          <Alert>{params.error}</Alert>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Tambah menu" description="Item baru langsung tersedia di POS." />
          <AddMenuItemForm categories={categories.map((c) => ({ id: c.id, name: c.name }))} />
        </Card>

        <Card>
          <CardHeader
            title="Stok masuk"
            description="Catat penambahan stok (pembelian/restock)."
          />
          <form action={restockItemAction} className="space-y-3 p-5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Item
              </label>
              <Select name="itemId" required>
                {itemRows
                  .filter((row) => row.item.trackStock === 1)
                  .map((row) => (
                    <option key={row.item.id} value={row.item.id}>
                      {row.item.name} · stok {row.item.stockQty} {row.item.unit}
                    </option>
                  ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Jumlah
                </label>
                <Input name="qty" type="number" min={1} required placeholder="10" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Catatan
                </label>
                <Input name="note" placeholder="Restock pagi" />
              </div>
            </div>
            <SubmitButton pendingText="Menyimpan...">
              <PackagePlus className="h-4 w-4" /> Tambah Stok
            </SubmitButton>
          </form>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Daftar menu"
          description={`${itemRows.length} item terdaftar.`}
        />
        {itemRows.length === 0 ? (
          <EmptyState title="Belum ada menu" />
        ) : (
          <div>
            <div className="hidden grid-cols-[1fr_130px_100px_130px_90px] gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400 sm:grid">
              <span>Item</span>
              <span>Harga</span>
              <span>Min. stok</span>
              <span>Ketersediaan</span>
              <span />
            </div>
            {itemRows.map(({ item, category }) => {
              const low = item.trackStock === 1 && item.stockQty <= item.minStock;
              return (
                <form
                  key={item.id}
                  action={updateMenuItemAction}
                  className="grid items-center gap-2 border-b border-slate-50 px-4 py-3 sm:grid-cols-[1fr_130px_100px_130px_90px]"
                >
                  <input type="hidden" name="itemId" value={item.id} />
                  <div>
                    <p className="text-sm font-medium text-slate-800">{item.name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      <span>{category?.name ?? "Lainnya"}</span>
                      {item.trackStock === 1 ? (
                        <Badge tone={low ? "red" : "green"}>
                          {low ? <AlertTriangle className="h-3 w-3" /> : null}
                          Stok {item.stockQty} {item.unit}
                        </Badge>
                      ) : (
                        <Badge tone="slate">Tanpa stok</Badge>
                      )}
                    </div>
                  </div>
                  <Input
                    name="price"
                    type="number"
                    min={0}
                    defaultValue={item.price}
                    className="h-8 text-xs"
                  />
                  <Input
                    name="minStock"
                    type="number"
                    min={0}
                    defaultValue={item.minStock}
                    className="h-8 text-xs"
                  />
                  <label className="flex items-center gap-1.5 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      name="isAvailable"
                      defaultChecked={item.isAvailable === 1}
                      className="h-4 w-4"
                    />
                    Tersedia
                  </label>
                  <SubmitButton className="h-8 px-2 text-xs" pendingText="...">
                    Simpan
                  </SubmitButton>
                </form>
              );
            })}
          </div>
        )}
      </Card>

      <Card className="mt-4">
        <CardHeader title="Pergerakan stok terakhir" description="Audit 12 transaksi terakhir." />
        {movements.length === 0 ? (
          <EmptyState title="Belum ada pergerakan stok" />
        ) : (
          <ul className="divide-y divide-slate-50">
            {movements.map(({ movement, item, user }) => (
              <li key={movement.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <div>
                  <p className="font-medium text-slate-700">{item?.name ?? "Item"}</p>
                  <p className="text-[11px] text-slate-400">
                    {formatDate(movement.createdAt, "dd MMM HH:mm")} · {movement.type} ·{" "}
                    {user?.name ?? "Sistem"}
                    {movement.note ? ` · ${movement.note}` : ""}
                  </p>
                </div>
                <span
                  className={
                    movement.qtyDelta >= 0
                      ? "font-semibold text-emerald-600"
                      : "font-semibold text-rose-600"
                  }
                >
                  {movement.qtyDelta > 0 ? "+" : ""}
                  {movement.qtyDelta}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="mt-3 text-[11px] text-slate-400">
        Stok dipotong otomatis saat pesanan dibuat dan dikembalikan saat pesanan
        di-void. Harga item disimpan sebagai snapshot pada tiap pesanan.
      </p>
    </div>
  );
}
