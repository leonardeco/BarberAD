"use client";

import { useActionState, useState } from "react";
import { PackagePlus, Pencil, SlidersHorizontal, Trash2 } from "lucide-react";
import { deleteProductAction, moveStockAction } from "./actions";
import { ProductForm, type EditableProduct } from "./product-form";
import { Field, Notice, buttonClass, inputClass, quietButtonClass } from "@/components/ui";
import { useKeepTyped } from "@/components/keep-typed";

type Panel = "edit" | "entrada" | "ajuste" | "delete";

export function ProductActions({ product }: { product: EditableProduct }) {
  const [open, setOpen] = useState<Panel | null>(null);
  const toggle = (panel: Panel) => setOpen(open === panel ? null : panel);
  const tabs: { id: Panel; label: string; icon: typeof Pencil }[] = [
    { id: "entrada", label: "Entrada", icon: PackagePlus },
    { id: "ajuste", label: "Ajustar", icon: SlidersHorizontal },
    { id: "edit", label: "Editar", icon: Pencil },
    { id: "delete", label: "Eliminar", icon: Trash2 },
  ];
  return (
    <div className="mt-3 border-t border-white/5 pt-3">
      <div className="grid grid-cols-4 gap-2">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            aria-expanded={open === id}
            className={`${quietButtonClass} flex-col gap-1 px-1 text-xs ${open === id ? "border-[#D97706] text-[#FBBF24]" : ""}`}
            onClick={() => toggle(id)}
            type="button"
          >
            <Icon aria-hidden="true" size={16} />
            {label}
          </button>
        ))}
      </div>
      {open === "edit" ? <ProductForm product={product} /> : null}
      {open === "entrada" ? <EntryForm productId={product.id} supply={product.kind === "insumo"} /> : null}
      {open === "ajuste" ? <AdjustForm productId={product.id} /> : null}
      {open === "delete" ? <DeleteForm onCancel={() => setOpen(null)} product={product} /> : null}
    </div>
  );
}

function EntryForm({ productId, supply }: { productId: string; supply: boolean }) {
  const [state, action, pending] = useActionState(moveStockAction, null);
  const keep = useKeepTyped(action, state, true);
  return (
    <form {...keep} className="mt-4 flex flex-col gap-3">
      <input name="productId" type="hidden" value={productId} />
      <input name="kind" type="hidden" value="entrada" />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Unidades que llegaron">
          <input className={`${inputClass} tabular-nums`} inputMode="numeric" name="qty" required />
        </Field>
        <Field label="Costo por unidad" hint={supply ? "Lo que pagaste. Se suma a tus gastos." : "Opcional. Actualiza el costo."}>
          <input className={`${inputClass} tabular-nums`} inputMode="numeric" name="unitCost" />
        </Field>
      </div>
      <Field label="Nota (opcional)">
        <input className={inputClass} maxLength={120} name="reason" placeholder="Ej.: pedido al distribuidor" />
      </Field>
      {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
      <button className={buttonClass} disabled={pending} type="submit">
        {pending ? "Guardando…" : "Sumar al inventario"}
      </button>
    </form>
  );
}

function AdjustForm({ productId }: { productId: string }) {
  const [state, action, pending] = useActionState(moveStockAction, null);
  const keep = useKeepTyped(action, state, true);
  const [kind, setKind] = useState<"uso_interno" | "ajuste">("uso_interno");
  return (
    <form {...keep} className="mt-4 flex flex-col gap-3">
      <input name="productId" type="hidden" value={productId} />
      <input name="kind" type="hidden" value={kind} />
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["uso_interno", "Uso en la silla"],
            ["ajuste", "Corregir conteo"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            aria-pressed={kind === id}
            className={`h-12 cursor-pointer rounded-xl border text-sm ${
              kind === id ? "border-[#D97706] bg-[#D97706] font-semibold text-[#0F172A]" : "border-white/10 text-[#CBD5E1]"
            }`}
            onClick={() => setKind(id)}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {kind === "ajuste" ? (
          <Field label="¿Sumar o restar?">
            <select className={inputClass} name="direction">
              <option value="restar">Restar</option>
              <option value="sumar">Sumar</option>
            </select>
          </Field>
        ) : null}
        <Field label="Unidades">
          <input className={`${inputClass} tabular-nums`} inputMode="numeric" name="qty" required />
        </Field>
      </div>
      <Field label="Motivo">
        <input
          className={inputClass}
          maxLength={120}
          name="reason"
          placeholder={kind === "uso_interno" ? "Ej.: se usó en los cortes de la semana" : "Ej.: se dañó, conteo físico"}
          required
        />
      </Field>
      {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
      <button className={buttonClass} disabled={pending} type="submit">
        {pending ? "Guardando…" : kind === "uso_interno" ? "Descontar" : "Guardar ajuste"}
      </button>
    </form>
  );
}

function DeleteForm({ product, onCancel }: { product: EditableProduct; onCancel: () => void }) {
  const [state, action, pending] = useActionState(deleteProductAction, null);
  return (
    <form action={action} className="mt-3 flex flex-col gap-3">
      <input name="productId" type="hidden" value={product.id} />
      <p className="text-sm text-[#CBD5E1]">
        ¿Eliminar «{product.name}»? Sale del inventario y no se puede deshacer. Sus ventas pasadas se conservan.
      </p>
      {state?.message ? <Notice tone="error">{state.message}</Notice> : null}
      <button
        className="inline-flex h-12 cursor-pointer items-center justify-center rounded-xl bg-[#B91C1C] px-4 text-base font-semibold text-white transition hover:bg-[#DC2626] disabled:cursor-wait disabled:opacity-50"
        disabled={pending}
        type="submit"
      >
        {pending ? "Eliminando…" : "Sí, eliminar"}
      </button>
      <button className={quietButtonClass} onClick={onCancel} type="button">
        Cancelar
      </button>
    </form>
  );
}
