"use server";

import { revalidatePath } from "next/cache";
import { getShopContext } from "@/server/session";
import { completeCheckout, sellProducts } from "@/server/shop";
import { ShopError } from "@/server/errors";
import type { SaleItem, SoldLine } from "@/server/inventory";
import type { CheckoutReceipt } from "@/server/types";

export async function chargeAction(input: {
  serviceId: string;
  amount: number;
  reason: string;
  tip: number;
  paymentMethod: string;
  clientKey: string;
  appointmentId?: string | null;
  memberId?: string | null;
  products?: SaleItem[];
  extraServiceIds?: string[];
  walkInId?: string | null;
}): Promise<{ ok: true; receipt: CheckoutReceipt } | { ok: false; message: string }> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  try {
    const receipt = await completeCheckout(ctx, input);
    // Revalidar vuelve a pintar esta misma página: con una cita o un turno ya cobrados saltaría a la
    // agenda y se perdería el recibo. Las demás pantallas son dinámicas y al abrirlas leen lo nuevo.
    if (input.products?.length && !input.appointmentId && !input.walkInId) revalidatePath("/inventario");
    return { ok: true, receipt };
  } catch (error) {
    if (error instanceof ShopError) return { ok: false, message: error.message };
    console.error("[BarberAD] No se pudo guardar el cobro:", error);
    return { ok: false, message: "No se pudo guardar el cobro. Inténtalo de nuevo; no se cobra dos veces." };
  }
}

export async function sellAction(input: {
  items: SaleItem[];
  paymentMethod: string;
  clientKey: string;
  memberId?: string | null;
}): Promise<{ ok: true; lines: SoldLine[]; total: number; commission: number } | { ok: false; message: string }> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  try {
    const sale = await sellProducts(ctx, input);
    revalidatePath("/inventario");
    revalidatePath("/hoy");
    return { ok: true, lines: sale.lines, total: sale.total, commission: sale.commission };
  } catch (error) {
    if (error instanceof ShopError) return { ok: false, message: error.message };
    console.error("[BarberAD] No se pudo guardar la venta:", error);
    return { ok: false, message: "No se pudo guardar la venta. Inténtalo de nuevo; no se cobra dos veces." };
  }
}
