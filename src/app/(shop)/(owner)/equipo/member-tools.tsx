"use client";

import { useActionState } from "react";
import { reactivateMemberAction, resetPasswordAction, updateCommissionAction } from "./actions";
import { Field, Notice, inputClass, quietButtonClass } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { useKeepTyped } from "@/components/keep-typed";

export function ReactivateMember({ memberId }: { memberId: string }) {
  const [state, action, pending] = useActionState(reactivateMemberAction, null);
  return (
    <form action={action} className="mt-3 flex flex-col gap-2 border-t border-line-soft pt-3">
      <input name="memberId" type="hidden" value={memberId} />
      {state?.message && !state.ok ? <Notice tone="error">{state.message}</Notice> : null}
      <button className={`${quietButtonClass} w-full`} disabled={pending} type="submit">
        {pending ? "Reactivando…" : "Reactivar barbero"}
      </button>
    </form>
  );
}

export function MemberTools({ memberId, commissionPercent }: { memberId: string; commissionPercent: number }) {
  const [commission, commissionAction, savingCommission] = useActionState(updateCommissionAction, null);
  const commissionKeep = useKeepTyped(commissionAction, commission, false);
  const [password, passwordAction, savingPassword] = useActionState(resetPasswordAction, null);
  const passwordKeep = useKeepTyped(passwordAction, password, true);
  return (
    <div className="mt-3 grid gap-4 sm:grid-cols-2">
      <form {...commissionKeep} className="flex flex-col gap-2">
        <input name="memberId" type="hidden" value={memberId} />
        <Field label="Comisión (%)">
          <input
            className={`${inputClass} tabular-nums`}
            defaultValue={commissionPercent}
            inputMode="numeric"
            name="commissionPercent"
            required
          />
        </Field>
        {commission?.message ? <Notice tone={commission.ok ? "ok" : "error"}>{commission.message}</Notice> : null}
        <button className={quietButtonClass} disabled={savingCommission} type="submit">
          {savingCommission ? "Guardando…" : "Guardar comisión"}
        </button>
      </form>
      <form {...passwordKeep} className="flex flex-col gap-2">
        <input name="memberId" type="hidden" value={memberId} />
        <Field label="Contraseña nueva" hint="Si la olvidó. Mínimo 8 caracteres.">
          <PasswordInput autoComplete="new-password" minLength={8} name="password" required />
        </Field>
        {password?.message ? <Notice tone={password.ok ? "ok" : "error"}>{password.message}</Notice> : null}
        <button className={quietButtonClass} disabled={savingPassword} type="submit">
          {savingPassword ? "Guardando…" : "Cambiar contraseña"}
        </button>
      </form>
    </div>
  );
}
