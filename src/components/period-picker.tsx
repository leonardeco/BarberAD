import Link from "next/link";
import { Notice, buttonClass, cardClass, inputClass } from "./ui";
import { periodLabels, type PeriodKey } from "@/server/periods";

// Filtro de período: Hoy, Ayer, Esta semana, Este mes, Mes pasado o un rango de fechas.
export function PeriodPicker({
  basePath,
  period,
  today,
}: {
  basePath: string;
  period: { key: PeriodKey; from: string; to: string; error?: string };
  today: string;
}) {
  return (
    <>
      <nav aria-label="Período" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {periodLabels.map((item) => (
          <Link
            key={item.key}
            aria-current={period.key === item.key ? "page" : undefined}
            className={`inline-flex h-12 shrink-0 items-center rounded-full border px-4 text-sm ${
              period.key === item.key ? "border-[#D97706] bg-[#D97706] font-semibold text-[#0F172A]" : "border-white/10 text-[#CBD5E1]"
            }`}
            href={`${basePath}?p=${item.key}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      {period.error ? (
        <div className="mb-4">
          <Notice tone="error">{period.error} Se muestra el día de hoy.</Notice>
        </div>
      ) : null}
      <details className={`${cardClass} mb-6 px-4 py-1`} open={period.key === "rango" || Boolean(period.error)}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center text-sm text-[#D97706]">Elegir fechas</summary>
        <form action={basePath} key={`${period.from}-${period.to}`} className="grid grid-cols-2 items-end gap-2 pb-3">
          <input name="p" type="hidden" value="rango" />
          <label className="text-xs text-[#94A3B8]">
            Desde
            <input className={`${inputClass} mt-1 min-w-0 px-2`} defaultValue={period.from} max={today} name="desde" type="date" />
          </label>
          <label className="text-xs text-[#94A3B8]">
            Hasta
            <input className={`${inputClass} mt-1 min-w-0 px-2`} defaultValue={period.to} max={today} name="hasta" type="date" />
          </label>
          <button className={`${buttonClass} col-span-2`} type="submit">
            Ver
          </button>
        </form>
      </details>
    </>
  );
}
