import Link from "next/link";
import { ArrowLeftRight, Banknote, CreditCard, HandCoins, Scissors, TrendingDown, TrendingUp } from "lucide-react";
import { EmptyState, Stat, buttonClass, cardClass } from "./ui";
import { dayLabel } from "@/server/agenda";
import { formatCop } from "@/server/money";
import type { BarberReport } from "@/server/reports";

const methods = {
  cash: { label: "Efectivo", icon: Banknote },
  transfer: { label: "Transferencia", icon: ArrowLeftRight },
  card: { label: "Tarjeta", icon: CreditCard },
} as const;

function Change({ current, previous, label }: { current: number; previous: number; label: string }) {
  if (previous === 0) return <span className="text-fg-3">Sin datos del {label} para comparar</span>;
  const pct = Math.round(((current - previous) / previous) * 100);
  const up = pct >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className={`inline-flex items-center gap-1 ${up ? "text-ok" : "text-err"}`}>
      <Icon aria-hidden="true" size={14} />
      {up ? "+" : ""}
      {pct}% frente al {label}
    </span>
  );
}

// Lo que hizo un barbero en el período: lo ve el barbero en su panel y el dueño desde Reportes.
export function BarberPanel({ report, self }: { report: BarberReport; self: boolean }) {
  const { totals, previous, owed } = report;
  const compareLabel = report.days === 1 ? "día anterior" : "período anterior";
  const maxDay = Math.max(1, ...report.byDay.map((d) => d.commission));
  const owedGross = owed.commission + owed.tips;
  const discount = Math.min(owed.advances, owedGross);
  const owedTotal = owedGross - discount;
  const you = (mine: string, theirs: string) => (self ? mine : theirs);

  return (
    <>
      <section
        className={`${cardClass} relative overflow-hidden p-5`}
        style={{ backgroundImage: "radial-gradient(circle at top left, var(--c-glow), transparent 70%)" }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full"
          style={{ background: "repeating-linear-gradient(135deg, color-mix(in srgb, var(--c-primary) 10%, transparent) 0 12px, transparent 12px 24px)" }}
        />
        <p className="text-sm text-fg-2">{you("Tu comisión", "Su comisión")}</p>
        <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">{formatCop(totals.commission)}</p>
        <p className="mt-1 text-sm">
          <Change current={totals.commission} label={compareLabel} previous={previous.commission} />
        </p>
        <p className="mt-2 text-sm text-fg-2">
          {totals.cuts === 1 ? "1 corte" : `${totals.cuts} cortes`} · propinas {formatCop(totals.tips)}
        </p>
        {totals.productUnits ? (
          <p className="mt-1 text-sm text-fg-2">
            {totals.productUnits === 1 ? "1 producto vendido" : `${totals.productUnits} productos vendidos`} ({formatCop(totals.productSales)})
            {totals.productCommission ? ` · comisión ${formatCop(totals.productCommission)}` : ""}
          </p>
        ) : null}
      </section>

      <section className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Cortes" value={totals.cuts} detail={<Change current={totals.cuts} label={compareLabel} previous={previous.cuts} />} />
        <Stat label="Cobrado" value={formatCop(totals.charged)} detail={`Ticket promedio ${formatCop(totals.averageTicket)}`} />
        <Stat label="Propinas" value={formatCop(totals.tips)} detail={you("Son todas tuyas", "Son todas del barbero")} />
        <Stat label="Descuentos" value={totals.discounts} detail={totals.discounts ? "Cobros por debajo del precio" : "Ninguno"} />
      </section>

      <section className={`${cardClass} mt-3 flex items-start gap-3 border-primary/30 p-4`}>
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-link">
          <HandCoins aria-hidden="true" size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-fg-2">{you("Lo que te deben", "Lo que se le debe")}</p>
          <p className="text-2xl font-semibold tabular-nums">{formatCop(owedTotal)}</p>
          <p className="text-sm text-fg-3">
            {owed.cuts + owed.products === 0
              ? "Todo está pagado."
              : `Comisión ${formatCop(owed.commission)} + propinas ${formatCop(owed.tips)} · desde ${dayLabel(owed.from!, "short").toLowerCase()}`}
          </p>
          {owed.advances ? (
            <p className="text-sm text-warn">
              {discount ? `Ya se restaron ${formatCop(discount)} de vales.` : `Vales por descontar: ${formatCop(owed.advances)}.`}
              {discount && owed.advances > discount ? ` Quedan ${formatCop(owed.advances - discount)} para la próxima.` : ""}
            </p>
          ) : null}
          <p className="mt-1 text-xs text-fg-3">No depende del período: es todo lo que falta por pagar.</p>
          {!self && owed.cuts + owed.products > 0 ? (
            <Link className="mt-2 inline-flex min-h-12 items-center text-sm text-link" href="/liquidar">
              Ir a liquidar
            </Link>
          ) : null}
        </div>
      </section>

      {report.days > 1 ? (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Día a día</h2>
          <p className="text-sm text-fg-3">Comisión de cada día, con la de productos.</p>
          <ul className="mt-3 flex flex-col gap-1.5">
            {report.byDay.map((day) => (
              <li key={day.day} className="grid grid-cols-[6.5rem_1fr_6rem] items-center gap-3 text-sm">
                <span className="text-fg-2">{dayLabel(day.day, "short")}</span>
                <span className="h-2 overflow-hidden rounded-full bg-surface">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(day.commission / maxDay) * 100}%` }} />
                </span>
                <span className="text-right tabular-nums">{day.cuts ? formatCop(day.commission) : "—"}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="text-lg font-semibold">Por servicio</h2>
          {report.byService.length === 0 ? (
            <p className="mt-2 text-sm text-fg-3">Sin cortes en este período.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {report.byService.map((row) => (
                <li key={row.name} className={`${cardClass} flex items-center justify-between gap-3 px-4 py-3 text-sm`}>
                  <span className="min-w-0">
                    <span className="block truncate">{row.name}</span>
                    <span className="text-fg-3">
                      {row.cuts === 1 ? "1 corte" : `${row.cuts} cortes`} · cobrado {formatCop(row.charged)}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatCop(row.commission)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="text-lg font-semibold">Citas</h2>
          <dl className="mt-3 grid grid-cols-2 gap-2">
            {[
              ["Atendidas", report.appointments.done],
              ["No vinieron", report.appointments.noShow],
              ["Canceladas", report.appointments.cancelled],
              ["Por atender", report.appointments.pending],
            ].map(([label, value]) => (
              <div key={label} className={`${cardClass} px-4 py-3`}>
                <dt className="text-xs text-fg-3">{label}</dt>
                <dd className="text-lg font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">{report.days === 1 ? "Cortes del día" : "Cortes del período"}</h2>
        {report.checkouts.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              icon={<Scissors aria-hidden="true" size={22} strokeWidth={1.75} />}
              title="Sin cortes en este período"
              detail={self ? "Cuando cobres uno, aparece aquí con tu comisión." : undefined}
            >
              {self ? (
                <Link className={buttonClass} href="/cobrar">
                  Cobrar un corte
                </Link>
              ) : null}
            </EmptyState>
          </div>
        ) : (
          <>
            <ul className="mt-3 flex flex-col gap-2">
              {report.checkouts.map((cut) => {
                const Icon = methods[cut.paymentMethod].icon;
                const voided = cut.voidReason !== null;
                return (
                  <li key={cut.id} className={`${cardClass} flex items-start gap-3 p-4 ${voided ? "opacity-60" : ""}`}>
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-base text-fg-2">
                      <Icon aria-hidden="true" size={18} strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className={`truncate font-medium ${voided ? "line-through" : ""}`}>{cut.serviceName}</p>
                        <p className={`font-semibold tabular-nums ${voided ? "line-through" : ""}`}>{formatCop(cut.commission)}</p>
                      </div>
                      <p className="text-sm text-fg-2">
                        {report.days > 1 ? `${dayLabel(cut.day, "short")}, ` : ""}
                        {cut.time} · cobrado {formatCop(cut.charged)}
                        {cut.tip > 0 ? ` · propina ${formatCop(cut.tip)}` : ""}
                      </p>
                      {voided ? <p className="mt-1 text-sm text-err">Anulado: {cut.voidReason}. No cuenta.</p> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
            {report.checkouts.length === 50 ? (
              <p className="mt-2 text-sm text-fg-3">Se muestran los últimos 50. Los totales de arriba sí cuentan todos.</p>
            ) : null}
          </>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">{you("Pagos recibidos", "Pagos que se le hicieron")}</h2>
        {report.payouts.length === 0 ? (
          <p className="mt-2 text-sm text-fg-3">Todavía no hay pagos registrados.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {report.payouts.map((payout) => (
              <li key={payout.id} className={`${cardClass} flex items-center justify-between gap-3 px-4 py-3 text-sm`}>
                <span className="min-w-0">
                  <span className="block">Pagado el {dayLabel(payout.paidAt.slice(0, 10), "short").toLowerCase()}</span>
                  <span className="text-fg-3">
                    {payout.cuts === 1 ? "1 corte" : `${payout.cuts} cortes`}
                    {payout.from && payout.to
                      ? ` · del ${dayLabel(payout.from, "short").toLowerCase()} al ${dayLabel(payout.to, "short").toLowerCase()}`
                      : ""}
                    {payout.advanceDeducted ? ` · vales ${formatCop(payout.advanceDeducted)}` : ""}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{formatCop(payout.commission + payout.tips - payout.advanceDeducted)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
