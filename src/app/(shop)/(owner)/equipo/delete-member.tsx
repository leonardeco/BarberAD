"use client";

import { useActionState, useState } from "react";
import { Trash2 } from "lucide-react";
import { Notice, buttonClass, quietButtonClass } from "@/components/ui";
import { deactivateMemberAction, deleteMemberAction } from "./actions";

// La papelera va arriba a la derecha de la tarjeta (que es `relative`). Antes de hacer nada pregunta
// qué se quiere: finalizar el contrato (queda inactivo, con su historial) o borrarlo del todo.
export function DeleteMember({ memberId, name, active, owed }: { memberId: string; name: string; active: boolean; owed: string }) {
  const [asking, setAsking] = useState(false);
  const [state, action, pending] = useActionState(deleteMemberAction, null);
  return (
    <>
      <button
        aria-label={`Eliminar a ${name}`}
        className="absolute right-3 top-3 inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl text-[#94A3B8] hover:bg-white/5 hover:text-[#FECACA]"
        onClick={() => setAsking(!asking)}
        type="button"
      >
        <Trash2 aria-hidden="true" size={20} />
      </button>
      {asking ? (
        <div className="mt-3 flex flex-col gap-3 rounded-xl border border-[#7F1D1D] p-3">
          <p className="font-semibold">¿Qué quieres hacer con {name}?</p>
          {active ? (
            <form action={deactivateMemberAction} className="flex flex-col gap-2">
              <input name="memberId" type="hidden" value={memberId} />
              <p className="text-sm text-[#CBD5E1]">
                <strong>Finalizar contrato:</strong> deja de trabajar contigo. Ya no puede entrar y queda inactivo, con todo su historial guardado. Lo puedes reactivar.
                {owed ? ` Ojo: todavía se le deben ${owed}; págaselo en Liquidar.` : ""}
              </p>
              <button className={buttonClass} type="submit">
                Finalizar contrato
              </button>
            </form>
          ) : null}
          <form action={action} className="flex flex-col gap-2">
            <input name="memberId" type="hidden" value={memberId} />
            <p className="text-sm text-[#CBD5E1]">
              <strong>Eliminar del todo:</strong> se borra su cuenta y desaparece. Solo se puede si todavía no tiene cobros, citas ni ventas.
            </p>
            {state?.message && !state.ok ? <Notice tone="error">{state.message}</Notice> : null}
            <button className={`${quietButtonClass} w-full`} disabled={pending} type="submit">
              {pending ? "Borrando…" : "Eliminar del todo"}
            </button>
          </form>
          <button className={`${quietButtonClass} w-full`} onClick={() => setAsking(false)} type="button">
            Todavía no
          </button>
        </div>
      ) : null}
    </>
  );
}
