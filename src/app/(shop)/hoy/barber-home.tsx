import Link from "next/link";
import { BellRing } from "lucide-react";
import { BarberPanel } from "@/components/barber-panel";
import { PeriodPicker } from "@/components/period-picker";
import { RefreshToday } from "@/components/refresh-today";
import { PageTitle, buttonClass, cardClass } from "@/components/ui";
import { dayAgenda, dayLabel, timeLabel } from "@/server/agenda";
import { resolvePeriod } from "@/server/periods";
import { pendingReminderCount } from "@/server/reminders";
import { barberReport } from "@/server/reports";
import type { ShopContext } from "@/server/types";

// Lo que ve el barbero al entrar: su panel con filtro de período y, si mira hoy, las citas que le faltan.
export async function BarberHome({
  ctx,
  today,
  params,
}: {
  ctx: ShopContext;
  today: string;
  params: { p?: string; desde?: string; hasta?: string };
}) {
  const period = resolvePeriod(today, params);
  const isToday = period.from === today && period.to === today;
  const [report, agenda, reminders] = await Promise.all([
    barberReport(ctx, ctx.memberId, period.from, period.to),
    isToday ? dayAgenda(ctx, today) : Promise.resolve(null),
    pendingReminderCount(ctx),
  ]);
  const pending = agenda?.appointments.filter((item) => item.status === "booked") ?? [];
  const range = period.from === period.to ? dayLabel(period.from) : `${dayLabel(period.from, "short")} al ${dayLabel(period.to, "short").toLowerCase()}`;

  return (
    <>
      {isToday ? <RefreshToday /> : null}
      <PageTitle title="Mi panel" detail={range} />
      <PeriodPicker basePath="/hoy" period={period} today={today} />

      {reminders > 0 ? (
        <Link className={`${cardClass} mb-4 flex min-h-14 items-center gap-3 border-[#16A34A]/40 px-4`} href="/avisos">
          <BellRing aria-hidden="true" className="text-[#4ADE80]" size={20} />
          <span className="flex-1 text-sm">
            {reminders === 1 ? "Tienes 1 aviso por WhatsApp por enviar" : `Tienes ${reminders} avisos por WhatsApp por enviar`}
          </span>
          <span className="text-sm font-semibold text-[#4ADE80]">Ver</span>
        </Link>
      ) : null}

      {pending.length > 0 ? (
        <section className="mb-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">Te faltan hoy</h2>
            <Link className="inline-flex min-h-12 items-center text-sm text-[#D97706]" href="/agenda">
              Ver agenda
            </Link>
          </div>
          <ul className="mt-3 flex flex-col gap-2">
            {pending.slice(0, 4).map((item) => (
              <li key={item.id} className={`${cardClass} flex items-center gap-3 p-3`}>
                <span className="w-12 shrink-0 font-semibold tabular-nums">{timeLabel(item.startsAt, ctx.timezone)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.clientName}</span>
                  <span className="block truncate text-sm text-[#94A3B8]">
                    {item.serviceName}
                    {item.started ? " · en silla" : ""}
                  </span>
                </span>
                <Link className={`${buttonClass.replace("w-full", "w-auto")} shrink-0 px-4 text-sm`} href={`/cobrar?cita=${item.id}`}>
                  Cobrar
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <BarberPanel report={report} self />
    </>
  );
}
