"use client";

import { useActionState } from "react";
import { changePasswordAction, updateProfileAction } from "./actions";
import { Field, Notice, buttonClass, cardClass, inputClass } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import type { ShopProfile } from "@/server/shop";
import { useKeepTyped } from "@/components/keep-typed";

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, null);
  const keep = useKeepTyped(action, state, true);
  return (
    <form {...keep} className={`${cardClass} flex flex-col gap-4 p-4`}>
      <h2 className="font-semibold">Cambiar contraseña</h2>
      <Field label="Contraseña actual">
        <PasswordInput autoComplete="current-password" name="current" required />
      </Field>
      <Field hint="Mínimo 8 caracteres." label="Contraseña nueva">
        <PasswordInput autoComplete="new-password" minLength={8} name="next" required />
      </Field>
      <Field label="Repite la contraseña nueva">
        <PasswordInput autoComplete="new-password" minLength={8} name="confirm" required />
      </Field>
      {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
      <button className={buttonClass} disabled={pending} type="submit">
        {pending ? "Guardando…" : "Cambiar contraseña"}
      </button>
    </form>
  );
}

export function ProfileForm({ profile }: { profile: ShopProfile }) {
  const [state, action, pending] = useActionState(updateProfileAction, null);
  const keep = useKeepTyped(action, state, false);
  return (
    <form {...keep} className={`${cardClass} flex flex-col gap-4 p-4`}>
      <h2 className="font-semibold">Datos de la barbería</h2>
      <Field label="Nombre">
        <input className={inputClass} defaultValue={profile.name} name="name" required />
      </Field>
      <Field label="Teléfono o WhatsApp">
        <input
          autoComplete="tel"
          className={inputClass}
          defaultValue={profile.phone}
          inputMode="tel"
          name="phone"
          placeholder="300 123 4567"
        />
      </Field>
      <Field label="Dirección">
        <input
          autoComplete="street-address"
          className={inputClass}
          defaultValue={profile.address}
          name="address"
          placeholder="Calle 10 # 5-20, Bogotá"
        />
      </Field>
      <Field label="Instagram" hint="Solo tu usuario. Sale en tu página de reservas.">
        <input className={inputClass} defaultValue={profile.instagram} maxLength={40} name="instagram" placeholder="@labarberia" />
      </Field>
      <Field label="Sobre tu barbería" hint="Una o dos frases para tus clientes. Máximo 400 caracteres.">
        <textarea
          className={`${inputClass} h-auto min-h-24 py-3`}
          defaultValue={profile.about}
          maxLength={400}
          name="about"
          placeholder="Cortes clásicos y fades desde 2015, con cerveza fría mientras esperas."
        />
      </Field>
      {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
      <button className={buttonClass} disabled={pending} type="submit">
        {pending ? "Guardando…" : "Guardar datos"}
      </button>
    </form>
  );
}
