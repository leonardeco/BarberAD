import { redirect } from "next/navigation";
import { PageTitle, Stat, cardClass } from "@/components/ui";
import { dayLabel, shopToday } from "@/server/agenda";
import { expenseCategories, listOutflows, newExpenseCategories } from "@/server/expenses";
import { formatCop } from "@/server/money";
import { getShopContext } from "@/server/session";
import { listMembers } from "@/server/shop";
import { AdvanceForm, ExpenseForm, FixedCostsForm, VoidOutflow } from "./forms";

export const metadata = { title: "Gastos y vales" };

export default async function OutflowsPage() {
  const ctx = await getShopContext();
  if (!ctx) redirect("/salir");
  const [data, members, today] = await Promise.all([listOutflows(ctx), listMembers(ctx), shopToday(ctx)]);
  const barbers = members.filter((m) => m.active && m.role === "barber").map((m) => ({ id: m.id, name: m.display_name }));

  return (
    <>
      <PageTitle title="Gastos y vales" detail="Lo que gasta el local y lo que le adelantas a tu equipo." />

      <section className="mb-6 grid grid-cols-2 gap-3">
        <Stat
          label="Arriendo y servicios"
          value={formatCop(data.fixed.rent + data.fixed.utilities)}
          detail={data.fixed.rent + data.fixed.utilities ? `Arriendo ${formatCop(data.fixed.rent)} · servicios ${formatCop(data.fixed.utilities)}` : "Escríbelos abajo"}
        />
        <Stat label="Otros gastos de este mes" value={formatCop(data.monthExpenses)} />
        <div className="col-span-2">
          <Stat label="Vales por descontar" value={formatCop(data.pendingAdvances)} />
        </div>
      </section>

      <div className="flex flex-col gap-3">
        <FixedCostsForm rent={data.fixed.rent} utilities={data.fixed.utilities} />
        <ExpenseForm categories={Object.entries(newExpenseCategories)} today={today} />
        {barbers.length > 0 ? <AdvanceForm barbers={barbers} /> : null}
      </div>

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
