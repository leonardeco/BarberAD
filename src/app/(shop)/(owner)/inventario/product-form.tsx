"use client";

import { useActionState, useState } from "react";
import { createProductAction, updateProductAction } from "./actions";
import { Field, Notice, buttonClass, cardClass, inputClass } from "@/components/ui";
import { useKeepTyped } from "@/components/keep-typed";

export type EditableProduct = {
  id: string;
  kind: "venta" | "insumo";
  name: string;
  brand: string;
  salePrice: number;
  costPrice: number;
  minStock: number;
  commissionPercent: number | null;
  active: boolean;
};

export function ProductForm({ product }: { product?: EditableProduct }) {
  const [state, action, pending] = useActionState(product ? updateProductAction : createProductAction, null);
  const keep = useKeepTyped(action, state, !product);
  const [chosen, setChosen] = useState<"venta" | "insumo">("venta");
  // Al editar, el tipo es el del producto y no se cambia.
  const kind = product ? product.kind : chosen;
  const supply = kind === "insumo";
  return (
    <form {...keep} className={product ? "mt-4 flex flex-col gap-4" : `${cardClass} flex flex-col gap-4 p-4`} onReset={() => setChosen("venta")}>
      {product ? <input name="productId" type="hidden" value={product.id} /> : <h2 className="font-semibold">Agregar producto</h2>}
      {product ? null : (
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de producto">
          {(
            [
              ["venta", "Para vender", "Ceras, aceites, cremas"],
              ["insumo", "Insumo (se gasta)", "Cuchillas, talco, toallas"],
            ] as const
          ).map(([id, label, example]) => (
            <label
              key={id}
              className="flex min-h-12 cursor-pointer flex-col justify-center rounded-xl border border-white/10 px-3 py-2 text-sm has-[:checked]:border-[#D97706] has-[:checked]:bg-[#D97706]/10"
            >
              <input checked={chosen === id} className="sr-only" name="kindChoice" onChange={() => setChosen(id)} type="radio" value={id} />
              <span className="font-medium">{label}</span>
              <span className="text-xs text-[#94A3B8]">{example}</span>
            </label>
          ))}
        </div>
      )}
      <input name="kind" type="hidden" value={kind} />
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <Field label="Nombre">
          <input className={inputClass} defaultValue={product?.name} maxLength={80} name="name" placeholder="Ej.: Cera mate" required />
        </Field>
        <Field label="Marca (opcional)">
          <input className={inputClass} defaultValue={product?.brand} maxLength={60} name="brand" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {supply ? null : (
          <Field label="Precio de venta">
            <input className={`${inputClass} tabular-nums`} defaultValue={product?.salePrice} inputMode="numeric" name="salePrice" placeholder="25000" required />
          </Field>
        )}
        <Field label={supply ? "Costo por unidad" : "Costo (opcional)"} hint={supply ? "Lo que pagas por cada una." : "Lo que te cuesta a ti. El barbero no lo ve."}>
          <input className={`${inputClass} tabular-nums`} defaultValue={product?.costPrice || ""} inputMode="numeric" name="costPrice" placeholder="15000" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {product ? null : (
          <Field label="Unidades que tienes">
            <input className={`${inputClass} tabular-nums`} inputMode="numeric" name="stock" placeholder="0" />
          </Field>
        )}
        <Field label="Avisar cuando queden" hint="Unidades mínimas.">
          <input className={`${inputClass} tabular-nums`} defaultValue={product?.minStock || ""} inputMode="numeric" name="minStock" placeholder="2" />
        </Field>
        {product && !supply ? (
          <Field label="Comisión (%)" hint="Vacío: no gana comisión.">
            <input className={`${inputClass} tabular-nums`} defaultValue={product.commissionPercent ?? ""} inputMode="numeric" maxLength={3} name="commissionPercent" placeholder="Sin comisión" />
          </Field>
        ) : null}
      </div>
      {product || supply ? null : (
        <Field label="Comisión del barbero al venderlo (%)" hint="Déjalo vacío si no gana comisión por este producto.">
          <input className={`${inputClass} tabular-nums`} inputMode="numeric" maxLength={3} name="commissionPercent" placeholder="Sin comisión" />
        </Field>
      )}
      {product ? (
        <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-[#CBD5E1]">
          <input className="h-5 w-5 accent-[#D97706]" defaultChecked={product.active} name="active" type="checkbox" />
          {supply ? "Lo sigo usando" : "Disponible para vender"}
        </label>
      ) : null}
      {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
      <button className={buttonClass} disabled={pending} type="submit">
        {pending ? "Guardando…" : product ? "Guardar cambios" : "Agregar producto"}
      </button>
    </form>
  );
}
