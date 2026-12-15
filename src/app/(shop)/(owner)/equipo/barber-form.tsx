"use client";

import { useActionState } from "react";
import { addBarberAction } from "./actions";
import { Field, Notice, buttonClass, cardClass, inputClass } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { useKeepTyped } from "@/components/keep-typed";

export function BarberForm() {
  const [state, action, pending] = useActionState(addBarberAction, null);
  const keep = useKeepTyped(action, state, true);
  return (
    <form {...keep} className={`${cardClass} flex flex-col gap-4 p-4`}>
      <h2 className="font-semibold">Agregar barbero</h2>
      <Field label="Nombre">
        <input className={inputClass} name="displayName" required />
      </Field>
      <Field label="Correo">
        <input className={inputClass} name="email" type="email" required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem] sm:gap-3">
        <Field label="Contraseña inicial" hint="Mínimo 8 caracteres.">
          <PasswordInput autoComplete="new-password" name="password" minLength={8} required />
        </Field>
        <Field label="Comisión (%)">
          <input className={`${inputClass} tabular-nums`} name="commissionPercent" inputMode="numeric" placeholder="50" required />
        </Field>
      </div>
      {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
      <button className={buttonClass} disabled={pending} type="submit">
        {pending ? "Guardando…" : "Agregar barbero"}
      </button>
    </form>
  );
}
