"use client";

import { startTransition, useEffect, useRef, type FormEvent } from "react";

// React 19 vacía el formulario cuando la acción termina, también si falló: en el celular tocaba escribir
// todo otra vez. Con estas props lo escrito se conserva y, con clearOnSave, se limpia solo al guardar bien.
// `action` se queda en el <form> para que funcione antes de que cargue JavaScript.
export function useKeepTyped(action: (data: FormData) => void, state: object | null, clearOnSave = false) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (clearOnSave && state && "ok" in state && state.ok) ref.current?.reset();
  }, [clearOnSave, state]);
  return {
    ref,
    action,
    onSubmit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      // Con el botón que envió, por si algún día uno lleva name y value.
      const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
      startTransition(() => action(data));
    },
  };
}
