"use server";

import { revalidatePath } from "next/cache";
import {
  blockTime,
  cancelAppointment,
  createStaffAppointment,
  moveAppointment,
  removeBlock,
  rescheduleAppointment,
  type AppointmentStep,
} from "@/server/agenda";
import { addWalkIn, moveWalkIn, type WalkInStep } from "@/server/walkins";
import { ShopError } from "@/server/errors";
import { getShopContext } from "@/server/session";

export type AgendaState = { ok: boolean; message: string } | null;

export async function createAppointmentAction(_prev: AgendaState, formData: FormData): Promise<AgendaState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  try {
    await createStaffAppointment(ctx, {
      memberId: String(formData.get("memberId") ?? ""),
      serviceId: String(formData.get("serviceId") ?? ""),
      day: String(formData.get("day") ?? ""),
      time: String(formData.get("time") ?? ""),
      clientName: String(formData.get("clientName") ?? ""),
      phone: String(formData.get("phone") ?? ""),
    });
  } catch (error) {
    if (error instanceof ShopError) return { ok: false, message: error.message };
    throw error;
  }
  revalidatePath("/agenda");
  revalidatePath("/clientes");
  return { ok: true, message: "Cita agendada." };
}

export async function cancelAppointmentAction(formData: FormData) {
  const ctx = await getShopContext();
  if (!ctx) return;
  try {
    await cancelAppointment(ctx, String(formData.get("appointmentId") ?? ""));
  } catch (error) {
    if (!(error instanceof ShopError)) throw error;
  }
  revalidatePath("/agenda");
}

const steps = new Set<AppointmentStep>(["confirm", "start", "no_show"]);

export async function moveAppointmentAction(formData: FormData) {
  const ctx = await getShopContext();
  if (!ctx) return;
  const step = String(formData.get("step") ?? "") as AppointmentStep;
  if (!steps.has(step)) return;
  try {
    await moveAppointment(ctx, String(formData.get("appointmentId") ?? ""), step);
  } catch (error) {
    if (!(error instanceof ShopError)) throw error;
  }
  revalidatePath("/agenda");
  revalidatePath("/hoy");
  revalidatePath("/clientes");
}

async function run(work: () => Promise<unknown>, ok: string): Promise<AgendaState> {
  try {
    await work();
  } catch (error) {
    if (error instanceof ShopError) return { ok: false, message: error.message };
    throw error;
  }
  revalidatePath("/agenda");
  revalidatePath("/hoy");
  return { ok: true, message: ok };
}

export async function rescheduleAction(_prev: AgendaState, formData: FormData): Promise<AgendaState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  const day = String(formData.get("day") ?? "");
  return run(
    () =>
      rescheduleAppointment(ctx, {
        appointmentId: String(formData.get("appointmentId") ?? ""),
        day,
        time: String(formData.get("time") ?? ""),
        memberId: String(formData.get("memberId") ?? "") || null,
      }),
    "Cita reprogramada. Avísale al cliente la nueva hora.",
  );
}

export async function blockTimeAction(_prev: AgendaState, formData: FormData): Promise<AgendaState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  return run(
    () =>
      blockTime(ctx, {
        memberId: String(formData.get("memberId") ?? ""),
        day: String(formData.get("day") ?? ""),
        untilDay: String(formData.get("untilDay") ?? ""),
        allDay: formData.get("allDay") === "on",
        from: String(formData.get("from") ?? ""),
        to: String(formData.get("to") ?? ""),
        reason: String(formData.get("reason") ?? ""),
      }),
    "Horario bloqueado.",
  );
}

export async function removeBlockAction(formData: FormData) {
  const ctx = await getShopContext();
  if (!ctx) return;
  await run(() => removeBlock(ctx, String(formData.get("blockId") ?? "")), "");
}

export async function addWalkInAction(_prev: AgendaState, formData: FormData): Promise<AgendaState> {
  const ctx = await getShopContext();
  if (!ctx) return { ok: false, message: "Tu sesión venció. Entra de nuevo." };
  return run(
    () =>
      addWalkIn(ctx, {
        clientName: String(formData.get("clientName") ?? ""),
        serviceId: String(formData.get("serviceId") ?? ""),
        memberId: String(formData.get("memberId") ?? ""),
      }),
    "Anotado en la fila.",
  );
}

const walkInSteps = new Set<WalkInStep>(["take", "release", "left"]);

export async function moveWalkInAction(formData: FormData) {
  const ctx = await getShopContext();
  if (!ctx) return;
  const step = String(formData.get("step") ?? "") as WalkInStep;
  if (!walkInSteps.has(step)) return;
  await run(() => moveWalkIn(ctx, String(formData.get("walkInId") ?? ""), step, String(formData.get("memberId") ?? "") || null), "");
}
