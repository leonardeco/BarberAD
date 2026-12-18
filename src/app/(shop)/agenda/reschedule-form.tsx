"use client";

import { useActionState } from "react";
import { rescheduleAction } from "./actions";
import { Field, Notice, inputClass, quietButtonClass } from "@/components/ui";
import { useKeepTyped } from "@/components/keep-typed";

export function RescheduleForm({
  appointmentId,
  day,
  time,
  memberId,
  members,
}: {
  appointmentId: string;
  day: string;
  time: string;
  memberId: string;
  members: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(rescheduleAction, null);
  const keep = useKeepTyped(action, state, false);
  return (
    <form {...keep} className="mt-3 flex flex-col gap-3 border-t border-line-soft pt-3">
      <input name="appointmentId" type="hidden" value={appointmentId} />
      <p className="text-sm font-medium">Reprogramar</p>
      <div className="grid gap-3 min-[420px]:grid-cols-2">
        <Field label="Nuevo día">
          <input className={`${inputClass} min-w-0`} defaultValue={day} name="day" required type="date" />
        </Field>
        <Field label="Nueva hora">
          <input className={`${inputClass} min-w-0`} defaultValue={time} name="time" required step={300} type="time" />
        </Field>
      </div>
      {members.length > 1 ? (
        <Field label="Barbero">
          <select className={inputClass} defaultValue={memberId} name="memberId">
            {members.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
      <button className={quietButtonClass} disabled={pending} type="submit">
        {pending ? "Guardando…" : "Mover la cita"}
      </button>
    </form>
  );
}
