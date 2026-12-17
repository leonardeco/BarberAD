"use server";

import { revalidatePath } from "next/cache";
import { ShopError } from "@/server/errors";
import { createAdvance, createExpense, saveFixedCosts, voidOutflow } from "@/server/expenses";
import { readPesos } from "@/server/money";
import { getShopContext } from "@/server/session";

export type OutflowState = { ok: boolean; message: string } | null;

function refresh() {
  for (const path of ["/gastos", "/hoy", "/reportes", "/liquidar"]) revalidatePath(path);
}

async function run(work: () => Promise<unknown>, ok: string): Promise<OutflowState> {
  try {
    await work();
  } catch (error) {
    if (error instanceof ShopError) return { ok: false, message: error.message };
    throw error;
  }
  refresh();
  return { ok: true, message: ok };
}

export async function createExpenseAction(_prev: OutflowState, formData: FormData): Promise<OutflowState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  return run(
    () =>
      createExpense(ctx, {
        category: String(formData.get("category") ?? ""),
        description: String(formData.get("description") ?? ""),
        amount: readPesos(formData.get("amount")),
        day: String(formData.get("day") ?? "") || undefined,
      }),
    "Gasto registrado.",
  );
}

export async function saveFixedCostsAction(_prev: OutflowState, formData: FormData): Promise<OutflowState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  // Vacío vale 0: así se quita un costo que ya no pagas.
  const read = (name: string) => (String(formData.get(name) ?? "").trim() === "" ? 0 : readPesos(formData.get(name)));
  return run(() => saveFixedCosts(ctx, { rent: read("rent"), utilities: read("utilities") }), "Guardado. Se resta solo en los reportes de cada mes.");
}

export async function createAdvanceAction(_prev: OutflowState, formData: FormData): Promise<OutflowState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  return run(
    () =>
      createAdvance(ctx, {
        memberId: String(formData.get("memberId") ?? ""),
        amount: readPesos(formData.get("amount")),
        note: String(formData.get("note") ?? ""),
      }),
    "Vale registrado. Se descuenta en la próxima liquidación.",
  );
}

export async function voidOutflowAction(_prev: OutflowState, formData: FormData): Promise<OutflowState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  const kind = formData.get("kind") === "advance" ? "advance" : "expense";
  return run(() => voidOutflow(ctx, kind, String(formData.get("id") ?? ""), String(formData.get("reason") ?? "")), "Anulado.");
}
