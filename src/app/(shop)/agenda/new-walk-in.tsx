"use client";

import { useActionState } from "react";
import { addWalkInAction } from "./actions";
import { Field, Notice, buttonClass, inputClass } from "@/components/ui";
import { useKeepTyped } from "@/components/keep-typed";

type Option = { id: string; name: string };

export function NewWalkIn({ barbers, services }: { barbers: Option[]; services: Option[] }) {
  const [state, action, pending] = useActionState(addWalkInAction, null);
  const keep = useKeepTyped(action, state, true);
  return (
    <form {...keep} className="mt-3 flex flex-col gap-4">
      <Field label="Nombre (opcional)">
        <input className={inputClass} maxLength={80} name="clientName" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Servicio (opcional)">
          <select className={inputClass} name="serviceId">
            <option value="">Sin definir</option>
            {services.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
        {barbers.length > 0 ? (
          <Field label="¿Con quién? (opcional)">
            <select className={inputClass} name="memberId">
              <option value="">El que se desocupe</option>
              {barbers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
      </div>
      {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
      <button className={buttonClass} disabled={pending} type="submit">
        {pending ? "Guardando…" : "Anotar en la fila"}
      </button>
    </form>
  );
}
