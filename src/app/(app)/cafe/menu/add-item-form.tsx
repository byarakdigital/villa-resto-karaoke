"use client";

import { useActionState } from "react";
import { Plus } from "lucide-react";
import { addMenuItemAction } from "@/actions/cafe";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Field, Input, Select } from "@/components/ui";

export function AddMenuItemForm({
  categories,
}: {
  categories: { id: string; name: string }[];
}) {
  const [state, formAction] = useActionState<
    { error?: string },
    FormData
  >(addMenuItemAction, {});

  return (
    <form action={formAction} className="space-y-3 p-5">
      {state.error ? <Alert>{state.error}</Alert> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nama item" className="sm:col-span-2">
          <Input name="name" placeholder="Mis. Nasi Goreng Spesial" required />
        </Field>
        <Field label="Kategori">
          <Select name="categoryId" defaultValue={categories[0]?.id ?? ""}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Harga">
          <Input name="price" type="number" min={0} placeholder="25000" required />
        </Field>
        <Field label="Satuan">
          <Input name="unit" placeholder="porsi" defaultValue="porsi" />
        </Field>
        <Field label="Min. stok">
          <Input name="minStock" type="number" min={0} defaultValue={0} />
        </Field>
        <div className="sm:col-span-2">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input type="checkbox" name="trackStock" className="h-4 w-4" />
            Kelola stok otomatis
          </label>
        </div>
        <Field label="Stok awal">
          <Input name="stockQty" type="number" min={0} defaultValue={0} />
        </Field>
      </div>
      <SubmitButton pendingText="Menambahkan...">
        <Plus className="h-4 w-4" /> Tambah Menu
      </SubmitButton>
    </form>
  );
}
