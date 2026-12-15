"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPasswordAction } from "../actions";
import { Field, Notice, buttonClass, inputClass } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { useKeepTyped } from "@/components/keep-typed";

export function NewPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, null);
  const keep = useKeepTyped(action, state);
  if (state?.ok) {
    return (
      <div className="mt-8 flex flex-col gap-4">
        <Notice tone="ok">{state.message}</Notice>
        <Link className={buttonClass} href="/entrar">
          Entrar
        </Link>
      </div>
    );
  }
  return (
    <form {...keep} className="mt-8 flex flex-col gap-4">
      <input name="token" type="hidden" value={token} />
      <Field hint="Mínimo 8 caracteres." label="Contraseña nueva">
        <PasswordInput autoComplete="new-password" minLength={8} name="password" required />
      </Field>
      <Field label="Repítela">
        <PasswordInput autoComplete="new-password" minLength={8} name="confirm" required />
      </Field>
      {state?.message ? <Notice tone="error">{state.message}</Notice> : null}
      <button className={buttonClass} disabled={pending} type="submit">
        {pending ? "Guardando…" : "Guardar contraseña"}
      </button>
    </form>
  );
}
