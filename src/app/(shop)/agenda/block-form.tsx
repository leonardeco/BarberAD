"use client";

import { useActionState, useState } from "react";
import { blockTimeAction } from "./actions";
import { Field, Notice, buttonClass, cardClass, inputClass } from "@/components/ui";
import { useKeepTyped } from "@/components/keep-typed";

export function BlockForm({
  day,
  members,
  defaultMemberId,
}: {
  day: string;
  members: { id: string; name: string }[];
  defaultMemberId: string;
}) {
  const [state, action, pending] = useActionState(blockTimeAction, null);
  const keep = useKeepTyped(action, state, true);
  const [allDay, setAllDay] = useState(false);
  return (
    <details className={`${cardClass} group mt-6 p-4`}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between font-semibold">
        Bloquear horas o días
        <span className="text-sm font-normal text-[#D97706] group-open:hidden">Abrir</span>
        <span className="hidden text-sm font-normal text-[#D97706] group-open:inline">Cerrar</span>
      </summary>
      <form {...keep} className="mt-3 flex flex-col gap-4" key={day} onReset={() => setAllDay(false)}>
        {members.length > 1 ? (
          <Field label="Barbero">
            <select className={inputClass} defaultValue={defaultMemberId} name="memberId">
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
        <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-[#CBD5E1]">
          <input checked={allDay} className="h-5 w-5 accent-[#D97706]" name="allDay" onChange={(event) => setAllDay(event.target.checked)} type="checkbox" />
          Días completos (vacaciones, permiso)
        </label>
        {allDay ? (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Desde">
              <input className={`${inputClass} min-w-0`} defaultValue={day} name="day" required type="date" />
            </Field>
            <Field label="Hasta">
              <input className={`${inputClass} min-w-0`} defaultValue={day} name="untilDay" required type="date" />
            </Field>
          </div>
        ) : (
          <>
            <Field label="Día">
              <input className={inputClass} defaultValue={day} name="day" required type="date" />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="De">
                <input className={`${inputClass} min-w-0`} name="from" required step={300} type="time" />
              </Field>
              <Field label="A">
                <input className={`${inputClass} min-w-0`} name="to" required step={300} type="time" />
              </Field>
            </div>
          </>
        )}
        <Field label="Motivo (opcional)">
          <input className={inputClass} maxLength={120} name="reason" placeholder="Ej.: almuerzo, cita médica" />
        </Field>
        {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
        <button className={buttonClass} disabled={pending} type="submit">
          {pending ? "Guardando…" : "Bloquear"}
        </button>
      </form>
    </details>
  );
}
