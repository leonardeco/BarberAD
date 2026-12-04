import Link from "next/link";
import { redirect } from "next/navigation";
import { Crown } from "lucide-react";
import { PageTitle, Stat, buttonClass, cardClass } from "@/components/ui";
import { dayLabel, shopToday } from "@/server/agenda";
import { expenseCategories, listOutflows } from "@/server/expenses";
import { formatCop } from "@/server/money";
import { getShopContext } from "@/server/session";
import { listMembers } from "@/server/shop";
import { AdvanceForm, ExpenseForm, VoidOutflow } from "./forms";

export const metadata = { title: "Gastos y vales" };

export default async function OutflowsPage() {
  const ctx = await getShopContext();
  if (!ctx) redirect("/salir");
  const [data, members, today] = await Promise.all([listOutflows(ctx), listMembers(ctx), shopToday(ctx)]);
  const barbers = members.filter((m) => m.active && m.role === "barber").map((m) => ({ id: m.id, name: m.display_name }));

  return (
    <>
      <PageTitle title="Gastos y vales" detail="Lo que gasta el local y lo que le adelantas a tu equipo." />

      {!data.pro ? (
        <section className={`${cardClass} mb-6 border-[#D97706]/40 p-5`}>
          <p className="flex items-center gap-2 font-semibold">
            <Crown aria-hidden="true" className="text-[#FBBF24]" size={18} /> Gastos y vales son del plan Pro
          </p>
          <p className="mt-1 text-sm text-[#CBD5E1]">
            Anota arriendo, recibos e insumos para ver la ganancia real, y descuenta los vales solos al liquidar.
            {data.expenses.length + data.advances.length ? " Lo que ya registraste se conserva." : ""}
          </p>
          <Link className={`${buttonClass} mt-4`} href="/plan">
            Pasarme a Pro
          </Link>
        </section>
      ) : null}

      {data.expenses.length + data.advances.length > 0 ? (
        <section className="mb-6 grid grid-cols-2 gap-3">
          <Stat label="Gastos de este mes" value={formatCop(data.monthExpenses)} />
          <Stat label="Vales por descontar" value={formatCop(data.pendingAdvances)} />
        </section>
      ) : null}

      {data.pro ? (
        <div className="flex flex-col gap-3">
          <ExpenseForm categories={Object.entries(expenseCategories)} today={today} />
          {barbers.length > 0 ? <AdvanceForm barbers={barbers} /> : null}
        </div>
      ) : null}

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Vales</h2>
        {data.advances.length === 0 ? (
          <p className="mt-2 text-sm text-[#94A3B8]">No has dado vales.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {data.advances.map((row) => (
              <li key={row.id} className={`${cardClass} p-4 ${row.voidReason ? "opacity-60" : ""}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 truncate font-medium">{row.memberName}</p>
                  <p className={`font-semibold tabular-nums ${row.voidReason ? "line-through" : ""}`}>{formatCop(row.amount)}</p>
                </div>
                <p className="break-words text-sm text-[#94A3B8]">
                  {dayLabel(row.day, "short")}
                  {row.fromDrawer ? " · salió de la caja" : ""}
                  {row.note ? ` · ${row.note}` : ""}
                </p>
                {row.voidReason ? (
                  <p className="text-sm text-[#FECACA]">Anulado: {row.voidReason}</p>
                ) : (
                  <p className={`text-sm ${row.remaining ? "text-[#FBBF24]" : "text-[#BBF7D0]"}`}>
                    {row.remaining === 0 ? "Ya se descontó" : row.remaining === row.amount ? "Por descontar" : `Faltan por descontar ${formatCop(row.remaining)}`}
                  </p>
                )}
                {!row.voidReason && row.remaining === row.amount ? <VoidOutflow id={row.id} kind="advance" /> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Gastos</h2>
        {data.expenses.length === 0 ? (
          <p className="mt-2 text-sm text-[#94A3B8]">No hay gastos registrados.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {data.expenses.map((row) => (
              <li key={row.id} className={`${cardClass} p-4 ${row.voidReason ? "opacity-60" : ""}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 truncate font-medium">{expenseCategories[row.category]}</p>
                  <p className={`font-semibold tabular-nums ${row.voidReason ? "line-through" : ""}`}>{formatCop(row.amount)}</p>
                </div>
                <p className="break-words text-sm text-[#94A3B8]">
                  {dayLabel(row.day, "short")}
                  {row.fromDrawer ? " · salió de la caja" : ""}
                  {row.description ? ` · ${row.description}` : ""}
                </p>
                {row.voidReason ? <p className="text-sm text-[#FECACA]">Anulado: {row.voidReason}</p> : <VoidOutflow id={row.id} kind="expense" />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
