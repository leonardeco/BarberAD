"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Pencil } from "lucide-react";
import { PhotoField } from "@/components/photo-field";
import { Field, Notice, buttonClass, inputClass, quietButtonClass } from "@/components/ui";
import { useKeepTyped } from "@/components/keep-typed";
import { removeMemberPhotoAction, saveMemberPhotoAction } from "../../cuenta/photo-actions";
import { deactivateMemberAction, updateMemberDataAction } from "./actions";
import { MemberTools } from "./member-tools";

export type EditableMember = {
  id: string;
  name: string;
  email: string;
  commissionPercent: number;
  photoUrl: string | null;
  // Lo que se le debe de comisión y propinas, menos vales, ya con formato; vacío si no se le debe nada.
  owed: string;
};

const sectionClass = "flex flex-col gap-3 rounded-xl border border-white/10 p-3";

function DataForm({ member }: { member: EditableMember }) {
  const [state, action, pending] = useActionState(updateMemberDataAction, null);
  const keep = useKeepTyped(action, state, false);
  return (
    <form {...keep} className={sectionClass}>
      <h3 className="font-semibold">Sus datos</h3>
      <input name="memberId" type="hidden" value={member.id} />
      <input name="emailBefore" type="hidden" value={member.email} />
      <Field label="Nombre">
        <input className={inputClass} defaultValue={member.name} maxLength={80} name="displayName" required />
      </Field>
      <Field hint="Con este correo entra a la app. Si lo cambias, se cierra su sesión y entra de nuevo." label="Correo">
        <input autoComplete="off" className={inputClass} defaultValue={member.email} name="email" required type="email" />
      </Field>
      {state?.message ? <Notice tone={state.ok ? "ok" : "error"}>{state.message}</Notice> : null}
      <button className={quietButtonClass} disabled={pending} type="submit">
        {pending ? "Guardando…" : "Guardar datos"}
      </button>
    </form>
  );
}

function FinishContract({ member }: { member: EditableMember }) {
  const [asking, setAsking] = useState(false);
  return (
    <div className={sectionClass}>
      <h3 className="font-semibold">Finalizar contrato</h3>
      {asking ? (
        <>
          <p className="text-sm text-[#CBD5E1]">
            {member.owed
              ? `A ${member.name} todavía se le deben ${member.owed} entre comisión y propinas, menos sus vales. Lo mejor es pagarle antes en Liquidar. Si lo finalizas igual, esa deuda queda anotada y se la puedes pagar después.`
              : `A ${member.name} no se le debe nada.`}{" "}
            Ya no podrá entrar ni saldrá en la agenda, los cobros ni las reservas. Sus cobros y comisiones quedan guardados, y lo puedes reactivar cuando quieras.
          </p>
          {member.owed ? (
            <Link className={`${buttonClass}`} href="/liquidar">
              Ir a Liquidar
            </Link>
          ) : null}
          <form action={deactivateMemberAction}>
            <input name="memberId" type="hidden" value={member.id} />
            <button className={member.owed ? `${quietButtonClass} w-full` : buttonClass} type="submit">
              {member.owed ? "Finalizar igual" : "Sí, finalizar contrato"}
            </button>
          </form>
          <button className={`${quietButtonClass} w-full`} onClick={() => setAsking(false)} type="button">
            Todavía no
          </button>
        </>
      ) : (
        <>
          <p className="text-sm text-[#CBD5E1]">Cuando deja de trabajar contigo. No se borra nada de lo que hizo.</p>
          <button className={`${quietButtonClass} w-full`} onClick={() => setAsking(true)} type="button">
            Finalizar contrato
          </button>
        </>
      )}
    </div>
  );
}

export function MemberEditor({ member }: { member: EditableMember }) {
  return (
    <details className="group mt-3 border-t border-white/5 pt-3">
      <summary className={`${quietButtonClass} w-full list-none`}>
        <Pencil aria-hidden="true" size={16} />
        <span className="group-open:hidden">Editar</span>
        <span className="hidden group-open:inline">Cerrar</span>
      </summary>
      <div className="mt-4 flex flex-col gap-4">
        <DataForm member={member} />
        <PhotoField
          hint="Si no la sube él, la puedes poner tú."
          memberId={member.id}
          name={member.name}
          remove={removeMemberPhotoAction}
          save={saveMemberPhotoAction}
          src={member.photoUrl}
          title={`Foto de ${member.name}`}
        />
        <div className={sectionClass}>
          <h3 className="font-semibold">Comisión y contraseña</h3>
          <MemberTools commissionPercent={member.commissionPercent} memberId={member.id} />
        </div>
        <FinishContract member={member} />
      </div>
    </details>
  );
}
