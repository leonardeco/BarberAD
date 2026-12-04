import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeftRight, Banknote, CreditCard, Plus, Scissors } from "lucide-react";
import { Guide } from "@/components/guide";
import { RefreshToday } from "@/components/refresh-today";
import { VoidForm } from "./void-form";
import { EmptyState, PageTitle, Stat, buttonClass, cardClass } from "@/components/ui";
import { formatCop } from "@/server/money";
import { getShopContext } from "@/server/session";
import { guideStatus, listToday } from "@/server/shop";
import { dayAgenda, shopToday, timeLabel } from "@/server/agenda";
import { BarberHome } from "./barber-home";
import { pendingReminderCount } from "@/server/reminders";
import { BellRing, PackageOpen, ShoppingBag } from "lucide-react";
import { lowStockCount } from "@/server/inventory";

export const metadata = { title: "Hoy" };

const methods = {
  cash: { label: "Efectivo", icon: Banknote },
  transfer: { label: "Transferencia", icon: ArrowLeftRight },
  card: { label: "Tarjeta", icon: CreditCard },
} as const;

function longDay(day: string) {
  const text = new Date(`${day}T12:00:00`).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ p?: string; desde?: string; hasta?: string }> }) {
  const ctx = await getShopContext();
  if (!ctx) redirect("/salir");
  // El barbero ve su panel con filtro de período; el dueño, el día de toda la barbería.
  if (ctx.role !== "owner") {
    return <BarberHome ctx={ctx} params={await searchParams} today={await shopToday(ctx)} />;
  }
  const [today, guide] = await Promise.all([listToday(ctx), guideStatus(ctx)]);
  const [agenda, reminders, lowStock] = await Promise.all([dayAgenda(ctx, today.day), pendingReminderCount(ctx), lowStockCount(ctx)]);
  const pending = agenda.appointments.filter((item) => item.status === "booked");
  const attended = agenda.appointments.filter((item) => item.status === "done").length;
  const noShows = agenda.appointments.filter((item) => item.status === "no_show").length;
  const owner = ctx.role === "owner";
  const cuts = today.checkouts.length;
  const top = today.barbers[0]?.charged ?? 0;

  return (
    <>
      <RefreshToday />
      <PageTitle
        title="Hoy"
        detail={`${longDay(today.day)} · ${today.drawerStatus === "closed" ? "caja cerrada" : "caja abierta"}`}
        action={
          <div className="hidden shrink-0 lg:block">
            <Link className={`${buttonClass.replace("w-full", "w-auto")} px-6`} href="/cobrar">
              <Plus aria-hidden="true" size={18} strokeWidth={2.25} />
              Cobrar
            </Link>
          </div>
        }
      />

      {guide && !guide.hidden ? <Guide done={guide.done} steps={guide.steps} /> : null}

      {reminders > 0 ? (
        <Link className={`${cardClass} mb-4 flex min-h-14 items-center gap-3 border-[#16A34A]/40 px-4`} href="/avisos">
          <BellRing aria-hidden="true" className="text-[#4ADE80]" size={20} />
          <span className="flex-1 text-sm">
            {reminders === 1 ? "Tienes 1 aviso por WhatsApp por enviar" : `Tienes ${reminders} avisos por WhatsApp por enviar`}
          </span>
          <span className="text-sm font-semibold text-[#4ADE80]">Ver</span>
        </Link>
      ) : null}

      {lowStock > 0 ? (
        <Link className={`${cardClass} mb-4 flex min-h-14 items-center gap-3 border-[#D97706]/40 px-4`} href="/inventario">
          <PackageOpen aria-hidden="true" className="text-[#FBBF24]" size={20} />
          <span className="flex-1 text-sm">
            {lowStock === 1 ? "1 producto está por acabarse" : `${lowStock} productos están por acabarse`}
          </span>
          <span className="text-sm font-semibold text-[#FBBF24]">Ver</span>
        </Link>
      ) : null}

      <section className={`${cardClass} relative overflow-hidden p-5`}>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full opacity-10"
          style={{ background: "repeating-linear-gradient(135deg, #D97706 0 12px, transparent 12px 24px)" }}
        />
        <p className="text-sm text-[#CBD5E1]">{owner ? "Cobrado hoy" : "Tu comisión hoy"}</p>
        <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">
          {formatCop(owner ? today.charged : today.commission)}
        </p>
        <p className="mt-1 text-sm text-[#CBD5E1]">
          {cuts === 1 ? "1 corte" : `${cuts} cortes`} · propinas {formatCop(today.tips)}
          {owner && today.productSales ? ` · productos ${formatCop(today.productSales)}` : ""}
        </p>
        {owner ? (
          <dl className="mt-5 grid grid-cols-3 gap-2">
            {(Object.keys(methods) as (keyof typeof methods)[]).map((key) => {
              const Icon = methods[key].icon;
              return (
                <div key={key} className="min-w-0 rounded-xl bg-[#0F172A]/60 px-2 py-2 min-[400px]:px-3">
                  <dt className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
                    {/* En un celular angosto el icono no cabe junto a "Transferencia". */}
                    <Icon aria-hidden="true" className="hidden shrink-0 min-[400px]:block" size={14} strokeWidth={1.75} />
                    {methods[key].label}
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold tabular-nums">{formatCop(today.byMethod[key])}</dd>
                </div>
              );
            })}
          </dl>
        ) : null}
      </section>

      <section className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
        {owner ? (
          <>
            <Stat
              label="Para la barbería"
              value={formatCop(today.charged - today.commission + today.productSales - today.productCost - today.productCommission)}
              detail={<Link className="inline-flex min-h-12 items-center text-[#D97706]" href="/reportes">Ver reportes</Link>}
            />
            <Stat label="Ticket promedio" value={formatCop(today.averageTicket)} />
            <Stat label="Comisiones" value={formatCop(today.commission)} detail="Lo que se le debe al equipo" />
            <Stat label="Efectivo en caja" value={formatCop(today.expectedCash)} detail={today.outflows ? `Menos ${formatCop(today.outflows)} de gastos y vales` : "Cobros y propinas en efectivo"} />
            <Stat
              label="Descuentos"
              value={today.discounts}
              detail={today.discounts ? "Revisa el motivo abajo" : "Ninguno hoy"}
            />
            {today.sales.length > 0 ? (
              <Stat
                label="Productos"
                value={formatCop(today.productSales)}
                detail={today.productCommission ? `Comisión ${formatCop(today.productCommission)}` : "Sin comisión"}
              />
            ) : null}
          </>
        ) : (
          <>
            <Stat label="Cortes" value={cuts} />
            <Stat label="Propinas" value={formatCop(today.tips)} />
          </>
        )}
      </section>

      {agenda.appointments.length > 0 ? (
        <section className="mt-8">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Citas de hoy</h2>
            <Link className="inline-flex min-h-12 items-center text-sm text-[#D97706]" href="/agenda">
              Ver agenda
            </Link>
          </div>
          <p className="mt-1 text-sm text-[#CBD5E1]">
            {pending.length} por atender · {attended} atendidas{noShows ? ` · ${noShows} no vinieron` : ""}
          </p>
          {pending.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-2">
              {pending.slice(0, 4).map((item) => (
                <li key={item.id} className={`${cardClass} flex items-center gap-3 p-3`}>
                  <span className="w-12 shrink-0 font-semibold tabular-nums">{timeLabel(item.startsAt, ctx.timezone)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{item.clientName}</span>
                    <span className="block truncate text-sm text-[#94A3B8]">
                      {item.serviceName}
                      {owner ? ` · ${item.memberName}` : ""}
                      {item.started ? " · en silla" : ""}
                    </span>
                  </span>
                  <Link className={`${buttonClass.replace("w-full", "w-auto")} shrink-0 px-4 text-sm`} href={`/cobrar?cita=${item.id}`}>
                    Cobrar
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {owner && today.barbers.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Por barbero</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {today.barbers.map((barber) => (
              <li key={barber.memberId} className={`${cardClass} p-4`}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-medium">{barber.name}</p>
                  <p className="font-semibold tabular-nums">{formatCop(barber.charged)}</p>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#0F172A]">
                  <div
                    className="h-full rounded-full bg-[#D97706]"
                    style={{ width: `${top ? Math.max(4, Math.round((barber.charged / top) * 100)) : 0}%` }}
                  />
                </div>
                <p className="mt-2 text-sm text-[#CBD5E1]">
                  {barber.cuts === 1 ? "1 corte" : `${barber.cuts} cortes`}
                  {barber.isOwner ? "" : ` · comisión ${formatCop(barber.commission)}`}
                  {barber.tips ? ` · propinas ${formatCop(barber.tips)}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Cortes del día</h2>
        {cuts === 0 ? (
          <div className="mt-3">
            <EmptyState
              icon={<Scissors aria-hidden="true" size={22} strokeWidth={1.75} />}
              title="Hoy todavía no hay cortes"
              detail="Cuando cobres el primero, aparece aquí con su comisión."
            >
              <Link className={buttonClass} href="/cobrar">
                Cobrar un corte
              </Link>
            </EmptyState>
          </div>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {today.checkouts.map((cut) => {
              const Icon = methods[cut.paymentMethod].icon;
              return (
                <li key={cut.id} className={`${cardClass} flex items-start gap-3 p-4`}>
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-[#CBD5E1]">
                    <Icon aria-hidden="true" size={18} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate font-medium">{cut.serviceName}</p>
                      <p className="font-semibold tabular-nums">{formatCop(cut.charged)}</p>
                    </div>
                    <p className="text-sm text-[#CBD5E1]">
                      {cut.time} · {owner ? `${cut.barberName} · ` : ""}
                      {methods[cut.paymentMethod].label}
                      {cut.tip > 0 ? ` · propina ${formatCop(cut.tip)}` : ""}
                    </p>
                    {cut.discount > 0 ? (
                      <p className="mt-1 text-sm text-[#FBBF24]">
                        Descuento de {formatCop(cut.discount)} sobre {formatCop(cut.listPrice)}: {cut.discountReason}
                      </p>
                    ) : null}
                    {cut.isOwner ? null : (
                      <p className="mt-1 text-xs text-[#94A3B8]">Comisión {formatCop(cut.commissionAmount)}</p>
                    )}
                    {owner && today.drawerStatus === "open" ? <VoidForm checkoutId={cut.id} /> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {today.sales.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Productos vendidos hoy</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {today.sales.map((sale) => {
              const Icon = methods[sale.paymentMethod].icon;
              return (
                <li key={sale.saleKey} className={`${cardClass} flex items-start gap-3 p-4`}>
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-[#CBD5E1]">
                    <ShoppingBag aria-hidden="true" size={18} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate font-medium">{sale.lines.map((line) => `${line.qty} × ${line.productName}`).join(", ")}</p>
                      <p className="font-semibold tabular-nums">{formatCop(sale.total)}</p>
                    </div>
                    <p className="flex items-center gap-1.5 text-sm text-[#CBD5E1]">
                      {sale.time} · {sale.sellerName} · <Icon aria-hidden="true" size={14} /> {methods[sale.paymentMethod].label}
                      {sale.checkoutId ? " · con un corte" : ""}
                    </p>
                    {sale.commission ? <p className="mt-1 text-xs text-[#94A3B8]">Comisión {formatCop(sale.commission)}</p> : null}
                    {!sale.checkoutId && today.drawerStatus === "open" ? <VoidForm saleKey={sale.saleKey} /> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {today.voided.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Anulados hoy</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {today.voided.map((cut) => (
              <li key={cut.id} className={`${cardClass} p-4 opacity-70`}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="truncate font-medium line-through">{cut.serviceName}</p>
                  <p className="tabular-nums line-through">{formatCop(cut.charged + cut.tip)}</p>
                </div>
                <p className="text-sm text-[#CBD5E1]">
                  {cut.time}
                  {owner ? ` · ${cut.barberName}` : ""} · {cut.reason}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
