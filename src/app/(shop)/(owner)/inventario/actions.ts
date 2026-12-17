"use server";

import { revalidatePath } from "next/cache";
import { ShopError } from "@/server/errors";
import { createProduct, deleteProduct, moveStock, updateProduct, type MovementKind } from "@/server/inventory";
import { readInt, readPesos } from "@/server/money";
import { getShopContext } from "@/server/session";

export type InventoryState = { ok: boolean; message: string } | null;

function readProduct(formData: FormData) {
  const percent = String(formData.get("commissionPercent") ?? "").trim();
  const min = String(formData.get("minStock") ?? "").trim();
  const cost = String(formData.get("costPrice") ?? "").trim();
  return {
    kind: formData.get("kind") === "insumo" ? ("insumo" as const) : ("venta" as const),
    name: String(formData.get("name") ?? ""),
    brand: String(formData.get("brand") ?? ""),
    // Un insumo no se vende: el formulario no pide precio.
    salePrice: formData.get("kind") === "insumo" ? 0 : readPesos(formData.get("salePrice")),
    costPrice: cost === "" ? 0 : readPesos(cost),
    minStock: min === "" ? 0 : readInt(min),
    commissionPercent: percent === "" ? null : readInt(percent),
  };
}

function refresh() {
  revalidatePath("/inventario");
  revalidatePath("/cobrar");
  revalidatePath("/hoy");
}

async function run(work: () => Promise<unknown>, ok: string): Promise<InventoryState> {
  try {
    await work();
  } catch (error) {
    if (error instanceof ShopError) return { ok: false, message: error.message };
    throw error;
  }
  refresh();
  return { ok: true, message: ok };
}

export async function createProductAction(_prev: InventoryState, formData: FormData): Promise<InventoryState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  const stock = String(formData.get("stock") ?? "").trim();
  return run(() => createProduct(ctx, { ...readProduct(formData), stock: stock === "" ? 0 : readInt(stock) }), "Producto agregado.");
}

export async function updateProductAction(_prev: InventoryState, formData: FormData): Promise<InventoryState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  return run(
    () =>
      updateProduct(ctx, String(formData.get("productId") ?? ""), {
        ...(({ kind: _kind, ...rest }) => rest)(readProduct(formData)),
        active: formData.get("active") === "on",
      }),
    "Cambios guardados. Las ventas pasadas no cambian.",
  );
}

export async function moveStockAction(_prev: InventoryState, formData: FormData): Promise<InventoryState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  const kind = String(formData.get("kind") ?? "") as MovementKind;
  const qtyText = String(formData.get("qty") ?? "").trim();
  const sign = formData.get("direction") === "restar" ? -1 : 1;
  const qty = /^\d{1,6}$/.test(qtyText) ? Number(qtyText) * (kind === "ajuste" ? sign : 1) : Number.NaN;
  const cost = String(formData.get("unitCost") ?? "").trim();
  const labels: Record<MovementKind, string> = {
    entrada: "Entrada registrada.",
    ajuste: "Ajuste registrado.",
    uso_interno: "Uso interno registrado.",
  };
  if (!(kind in labels)) return { ok: false, message: "Movimiento no válido." };
  return run(
    () =>
      moveStock(ctx, String(formData.get("productId") ?? ""), {
        kind,
        qty,
        reason: String(formData.get("reason") ?? ""),
        unitCost: cost === "" ? null : readPesos(cost),
      }),
    labels[kind],
  );
}

export async function deleteProductAction(_prev: InventoryState, formData: FormData): Promise<InventoryState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  const result = await run(() => deleteProduct(ctx, String(formData.get("productId") ?? "")), "");
  return result?.ok ? null : result;
}
