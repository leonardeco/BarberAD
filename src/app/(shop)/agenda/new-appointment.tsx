"use client";

import { useActionState } from "react";
import { createAppointmentAction } from "./actions";
import { Field, Notice, buttonClass, cardClass, inputClass } from "@/components/ui";
import { useKeepTyped } from "@/components/keep-typed";

type Option = { id: string; name: string };

export function NewAppointment({
  day,
  members,
  services,
  defaultMemberId,
}: {
  day: string;
  members: Option[];
  services: (Option & { durationMin: number })[];
  defaultMemberId: string;
}) {
  const [state, action, pending] = useActionState(createAppointmentAction, null);
  const keep = useKeepTyped(action, state, true);
  return (
    <details className={`${cardClass} group mt-6 p-4`}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between font-semibold">
        Agendar una cita
        <span className="text-sm font-normal text-[#D97706] group-open:hidden">Abrir</span>
        <span className="hidden text-sm font-normal text-[#D97706] group-open:inline">Cerrar</span>
      </summary>
      <form {...keep} className="mt-3 flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Día">
            <input className={inputClass} defaultValue={day} name="day" required type="date" />
          </Field>
          <Field label="Hora">
            <input className={inputClass} name="time" required step={300} type="time" />
          </Field>
        </div>
        <Field label="Servicio (opcional)">
          <select className={inputClass} name="serviceId">
            <option value="">Sin definir · 30 min</option>
            {services.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.durationMin} min
              </option>
            ))}
          </select>
        </Field>
        {members.length > 1 ? (
          <Field label="Barbero">
            <select className={inputClass} defaultValue={defaultMemberId} name="memberId" required>
              {members.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <input name="memberId" type="hidden" value={members[0]?.id ?? ""} />
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Cliente (opcional)">
            <input className={inputClass} maxLength={80} name="clientName" />
          </Field>
          <Field label="WhatsApp (opcional)" hint="Sin número no hay avisos.">
            <input className={inputClass} inputMode="tel" maxLength={20} name="phone" placeholder="300 123 4567" />
          </Field>
        </div>
        {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
        <button className={buttonClass} disabled={pending} type="submit">
          {pending ? "Guardando…" : "Agendar"}
        </button>
      </form>
    </details>
  );
}
