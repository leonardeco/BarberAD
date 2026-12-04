import { addDays, isDay } from "./agenda";

export type PeriodKey = "hoy" | "ayer" | "semana" | "mes" | "mes-pasado" | "rango";

export function resolvePeriod(
  today: string,
  params: { p?: string; desde?: string; hasta?: string },
): { key: PeriodKey; from: string; to: string; error?: string } {
  const key = (params.p ?? "hoy") as PeriodKey;
  const date = new Date(`${today}T12:00:00Z`);
  const weekday = (date.getUTCDay() + 6) % 7; // lunes = 0
  const monthStart = `${today.slice(0, 8)}01`;
  if (key === "ayer") return { key, from: addDays(today, -1), to: addDays(today, -1) };
  if (key === "semana") return { key, from: addDays(today, -weekday), to: today };
  if (key === "mes") return { key, from: monthStart, to: today };
  if (key === "mes-pasado") {
    const lastDay = addDays(monthStart, -1);
    return { key, from: `${lastDay.slice(0, 8)}01`, to: lastDay };
  }
  const fallback = { key: "hoy" as PeriodKey, from: today, to: today };
  if (key === "rango") {
    const { desde, hasta } = params;
    if (!desde || !hasta || !isDay(desde) || !isDay(hasta)) return { ...fallback, error: "Elige las dos fechas." };
    if (desde > hasta) return { ...fallback, error: "La fecha inicial va antes que la final." };
    if (addDays(desde, 365) < hasta) return { ...fallback, error: "El rango no puede pasar de un año." };
    return { key, from: desde, to: hasta };
  }
  return fallback;
}

export const periodLabels: { key: PeriodKey; label: string }[] = [
  { key: "hoy", label: "Hoy" },
  { key: "ayer", label: "Ayer" },
  { key: "semana", label: "Esta semana" },
  { key: "mes", label: "Este mes" },
  { key: "mes-pasado", label: "Mes pasado" },
];
