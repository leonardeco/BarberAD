"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createAdvanceAction, createExpenseAction, voidOutflowAction, type OutflowState } from "./actions";
import { Field, Notice, buttonClass, cardClass, inputClass, quietButtonClass } from "@/components/ui";

// Al guardar bien, el formulario queda limpio para el siguiente.
function useClearOnSave(state: OutflowState) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);
  return form;
}

function DrawerCheck({ checked, onChange }: { checked?: boolean; onChange?: (value: boolean) => void }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-[#CBD5E1]">
      <input
        className="h-5 w-5 accent-[#D97706]"
        name="fromDrawer"
        type="checkbox"
        {...(onChange ? { checked, onChange: (event) => onChange(event.target.checked) } : {})}
      />
      Salió de la caja de hoy (en efectivo)
    </label>
  );
}

export function ExpenseForm({ categories, today }: { categories: [string, string][]; today: string }) {
  const [state, action, pending] = useActionState(createExpenseAction, null);
  const form = useClearOnSave(state);
  const [day, setDay] = useState(today);
  return (
    <details className={`${cardClass} group p-4`}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between font-semibold">
        Registrar un gasto
        <span className="text-sm font-normal text-[#D97706] group-open:hidden">Abrir</span>
        <span className="hidden text-sm font-normal text-[#D97706] group-open:inline">Cerrar</span>
      </summary>
      <form action={action} className="mt-3 flex flex-col gap-4" ref={form}>
        <div className="grid gap-4 min-[420px]:grid-cols-2">
          <Field label="Tipo">
            <select className={inputClass} name="category">
              {categories.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Valor">
            <input className={`${inputClass} tabular-nums`} inputMode="numeric" name="amount" placeholder="50000" required />
          </Field>
        </div>
        <Field label="Descripción (opcional)">
          <input className={inputClass} maxLength={120} name="description" placeholder="Ej.: recibo de la luz" />
        </Field>
        <Field label="Fecha">
          <input className={`${inputClass} min-w-0`} max={today} name="day" onChange={(event) => setDay(event.target.value)} required type="date" value={day} />
        </Field>
        {day === today ? <DrawerCheck /> : <p className="text-sm text-[#94A3B8]">Un gasto de otro día no cambia la caja.</p>}
        {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
        <button className={buttonClass} disabled={pending} type="submit">
          {pending ? "Guardando…" : "Guardar gasto"}
        </button>
      </form>
    </details>
  );
}

export function AdvanceForm({ barbers }: { barbers: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createAdvanceAction, null);
  const form = useClearOnSave(state);
  return (
    <details className={`${cardClass} group p-4`}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between font-semibold">
        Dar un vale a un barbero
        <span className="text-sm font-normal text-[#D97706] group-open:hidden">Abrir</span>
        <span className="hidden text-sm font-normal text-[#D97706] group-open:inline">Cerrar</span>
      </summary>
      <form action={action} className="mt-3 flex flex-col gap-4" ref={form}>
        <div className="grid gap-4 min-[420px]:grid-cols-2">
          <Field label="Barbero">
            <select className={inputClass} name="memberId">
              {barbers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Valor">
            <input className={`${inputClass} tabular-nums`} inputMode="numeric" name="amount" placeholder="50000" required />
          </Field>
        </div>
        <Field label="Nota (opcional)">
          <input className={inputClass} maxLength={120} name="note" placeholder="Ej.: adelanto para el transporte" />
        </Field>
        <DrawerCheck />
        {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
        <button className={buttonClass} disabled={pending} type="submit">
          {pending ? "Guardando…" : "Guardar vale"}
        </button>
      </form>
    </details>
  );
}

export function VoidOutflow({ id, kind }: { id: string; kind: "expense" | "advance" }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(voidOutflowAction, null);
  if (!open) {
    return (
      <button className="min-h-12 cursor-pointer text-sm text-[#94A3B8]" onClick={() => setOpen(true)} type="button">
        Anular
      </button>
    );
  }
  return (
    <form action={action} className="mt-2 flex flex-col gap-2">
      <input name="id" type="hidden" value={id} />
      <input name="kind" type="hidden" value={kind} />
      <input aria-label="Motivo de la anulación" className={inputClass} maxLength={120} name="reason" placeholder="¿Por qué lo anulas?" required />
      {state?.message && !state.ok ? <Notice tone="error">{state.message}</Notice> : null}
      <div className="grid grid-cols-2 gap-2">
        <button className={quietButtonClass} onClick={() => setOpen(false)} type="button">
          Cancelar
        </button>
        <button className={quietButtonClass} disabled={pending} type="submit">
          {pending ? "Anulando…" : "Anular"}
        </button>
      </div>
    </form>
  );
}
