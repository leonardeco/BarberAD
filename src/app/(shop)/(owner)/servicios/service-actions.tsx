"use client";

import { useActionState, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { deleteServiceAction } from "./actions";
import { ServiceForm, type Service } from "./service-form";
import { Notice, quietButtonClass } from "@/components/ui";

export function ServiceActions({ service, active }: { service: Service; active: boolean }) {
  const [open, setOpen] = useState<"edit" | "delete" | null>(null);
  const toggle = (panel: "edit" | "delete") => setOpen(open === panel ? null : panel);

  return (
    <div className="mt-3 border-t border-line-soft pt-3">
      <div className="flex gap-2">
        {active ? (
          <button
            aria-expanded={open === "edit"}
            className={`${quietButtonClass} flex-1`}
            onClick={() => toggle("edit")}
            type="button"
          >
            <Pencil aria-hidden="true" size={16} />
            {open === "edit" ? "Cerrar" : "Editar"}
          </button>
        ) : null}
        <button
          aria-expanded={open === "delete"}
          className={`${quietButtonClass} flex-1`}
          onClick={() => toggle("delete")}
          type="button"
        >
          <Trash2 aria-hidden="true" size={16} />
          Eliminar
        </button>
      </div>
      {open === "edit" ? <ServiceForm service={service} /> : null}
      {open === "delete" ? <DeleteForm onCancel={() => setOpen(null)} service={service} /> : null}
    </div>
  );
}

// Se monta al abrir, así un error anterior no reaparece.
function DeleteForm({ service, onCancel }: { service: Service; onCancel: () => void }) {
  const [state, action, pending] = useActionState(deleteServiceAction, null);
  return (
    <form action={action} className="mt-3 flex flex-col gap-3">
      <input name="serviceId" type="hidden" value={service.id} />
      <p className="text-sm text-fg-2">
        ¿Eliminar «{service.name}»? Sale de tu carta y no se puede deshacer. Los cobros y las citas que ya tiene se
        conservan.
      </p>
      {state?.message ? <Notice tone="error">{state.message}</Notice> : null}
      <button
        className="inline-flex h-12 cursor-pointer items-center justify-center rounded-xl bg-err-solid-hover px-4 text-base font-semibold text-white transition hover:bg-err-solid disabled:cursor-wait disabled:opacity-50"
        disabled={pending}
        type="submit"
      >
        {pending ? "Eliminando…" : "Sí, eliminar"}
      </button>
      <button className={quietButtonClass} onClick={onCancel} type="button">
        Cancelar
      </button>
    </form>
  );
}
