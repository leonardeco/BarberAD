"use client";

import { useActionState } from "react";
import { createProductAction, updateProductAction } from "./actions";
import { Field, Notice, buttonClass, cardClass, inputClass } from "@/components/ui";
import { useKeepTyped } from "@/components/keep-typed";

export type EditableProduct = {
  id: string;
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
  return (
    <form {...keep} className={product ? "mt-4 flex flex-col gap-4" : `${cardClass} flex flex-col gap-4 p-4`}>
      {product ? <input name="productId" type="hidden" value={product.id} /> : <h2 className="font-semibold">Agregar producto</h2>}
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <Field label="Nombre">
          <input className={inputClass} defaultValue={product?.name} maxLength={80} name="name" placeholder="Ej.: Cera mate" required />
        </Field>
        <Field label="Marca (opcional)">
          <input className={inputClass} defaultValue={product?.brand} maxLength={60} name="brand" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Precio de venta">
          <input className={`${inputClass} tabular-nums`} defaultValue={product?.salePrice} inputMode="numeric" name="salePrice" placeholder="25000" required />
        </Field>
        <Field label="Costo (opcional)" hint="Lo que te cuesta a ti. El barbero no lo ve.">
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
        {product ? (
          <Field label="Comisión (%)" hint="Vacío: no gana comisión.">
            <input className={`${inputClass} tabular-nums`} defaultValue={product.commissionPercent ?? ""} inputMode="numeric" maxLength={3} name="commissionPercent" placeholder="Sin comisión" />
          </Field>
        ) : null}
      </div>
      {product ? null : (
        <Field label="Comisión del barbero al venderlo (%)" hint="Déjalo vacío si no gana comisión por este producto.">
          <input className={`${inputClass} tabular-nums`} inputMode="numeric" maxLength={3} name="commissionPercent" placeholder="Sin comisión" />
        </Field>
      )}
      {product ? (
        <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-[#CBD5E1]">
          <input className="h-5 w-5 accent-[#D97706]" defaultChecked={product.active} name="active" type="checkbox" />
          Disponible para vender
        </label>
      ) : null}
      {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
      <button className={buttonClass} disabled={pending} type="submit">
        {pending ? "Guardando…" : product ? "Guardar cambios" : "Agregar producto"}
      </button>
    </form>
  );
}
