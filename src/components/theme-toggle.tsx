"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "claro" | "oscuro";

const KEY = "barberad-tema";

function isTheme(value: unknown): value is Theme {
  return value === "claro" || value === "oscuro";
}

function current(): Theme {
  return document.documentElement.dataset.theme === "claro" ? "claro" : "oscuro";
}

export function ThemeToggle({ withLabel = false, className = "" }: { withLabel?: boolean; className?: string }) {
  // Hasta montar no se sabe el tema: así servidor y cliente pintan lo mismo.
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(current());
    const root = document.documentElement;
    // El script del layout también cambia data-theme cuando el celular cambia de tema.
    const observer = new MutationObserver(() => setTheme(current()));
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    // Otra pestaña cambió la elección: se aplica aquí también.
    function onStorage(event: StorageEvent) {
      if (event.key !== KEY && event.key !== null) return;
      if (isTheme(event.newValue)) {
        root.dataset.theme = event.newValue;
        root.dataset.themeManual = "1";
      } else {
        // Valor borrado o inválido: se quita la elección manual y se vuelve al celular.
        delete root.dataset.themeManual;
        root.dataset.theme = matchMedia("(prefers-color-scheme: light)").matches ? "claro" : "oscuro";
      }
    }
    window.addEventListener("storage", onStorage);
    return () => {
      observer.disconnect();
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  function toggle() {
    const next: Theme = current() === "claro" ? "oscuro" : "claro";
    document.documentElement.dataset.theme = next;
    // Elección manual: el cambio de tema del celular ya no la pisa, aunque no haya storage.
    document.documentElement.dataset.themeManual = "1";
    setTheme(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Sin almacenamiento: el cambio vale solo para esta sesión.
    }
  }

  const target: Theme | null = theme === null ? null : theme === "oscuro" ? "claro" : "oscuro";
  const label = target === null ? "Cambiar tema" : `Cambiar a tema ${target}`;
  // El ícono sigue el tema por CSS, así no parpadea antes de montar.
  const icons = (
    <>
      <Sun aria-hidden="true" className="icono-sol" size={22} strokeWidth={1.75} />
      <Moon aria-hidden="true" className="icono-luna" size={22} strokeWidth={1.75} />
    </>
  );

  if (withLabel) {
    return (
      <button
        aria-label={label}
        className={`flex h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-sm text-fg-2 hover:bg-hover ${className}`}
        onClick={toggle}
        type="button"
      >
        {icons}
        {target === null ? "Tema" : `Tema ${target}`}
      </button>
    );
  }
  return (
    <button
      aria-label={label}
      className={`inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line text-fg-2 hover:bg-hover ${className}`}
      onClick={toggle}
      type="button"
    >
      {icons}
    </button>
  );
}
