import { redirect } from "next/navigation";
import { Check, Crown } from "lucide-react";
import { RefreshToday } from "@/components/refresh-today";
import { Notice, PageTitle, cardClass } from "@/components/ui";
import { dayLabel } from "@/server/agenda";
import { planStatus, wompiEnabled } from "@/server/billing";
import { formatCop } from "@/server/money";
import { planOptions, planPrice, planTotal } from "@/server/plans";
import { getShopContext } from "@/server/session";
import { BuyForm } from "./buy-form";

export const metadata = { title: "Plan" };

const statusText: Record<string, string> = {
  pending: "Esperando confirmación",
  approved: "Aprobado",
  declined: "Rechazado",
  voided: "Anulado",
  error: "Con error",
};

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const ctx = await getShopContext();
  if (!ctx) redirect("/salir");
  const { ref } = await searchParams;
  const status = await planStatus(ctx);
  const returned = ref ? status.payments.find((p) => p.reference === ref) : undefined;
  const options = planOptions.map((option) => {
    const total = planTotal(option.months)!;
    return { ...option, total, totalLabel: formatCop(total), perMonth: formatCop(Math.round(total / option.months)) };
  });

  return (
    <>
      {returned?.status === "pending" ? <RefreshToday /> : null}
      <PageTitle title="Tu plan" detail={status.paid ? `Pagado hasta el ${dayLabel(status.until!).toLowerCase()}` : "Por ahora usas BarberAD sin pagar"} />

      {returned ? (
        <div className="mb-4">
          <Notice tone={returned.status === "approved" ? "ok" : returned.status === "pending" ? "ok" : "error"}>
            {returned.status === "approved"
              ? "¡Pago aprobado! Tu plan ya está activo."
              : returned.status === "pending"
                ? "Estamos esperando que Wompi confirme tu pago. Esta pantalla se actualiza sola."
                : "El pago no se aprobó. Puedes intentarlo otra vez."}
          </Notice>
        </div>
      ) : null}

      <section className={`${cardClass} mt-4 border-[#D97706]/40 p-5`}>
        <div className="flex items-center gap-2">
          <Crown aria-hidden="true" className="text-[#FBBF24]" size={20} />
          <h2 className="text-lg font-semibold">Plan BarberAD</h2>
          <span className="ml-auto text-sm text-[#CBD5E1]">{formatCop(planPrice())} al mes</span>
        </div>
        <ul className="mt-3 flex flex-col gap-1.5 text-sm text-[#CBD5E1]">
          {["Barberos y reservas en línea sin límite", "Agenda, cobros, comisiones y liquidaciones", "Inventario: productos para vender e insumos", "Gastos, arriendo, servicios y vales a los barberos", "Reportes de ganancias y avisos por WhatsApp"].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <Check aria-hidden="true" className="mt-0.5 shrink-0 text-[#4ADE80]" size={16} /> {item}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-[#94A3B8]">
          Pagas un mes por adelantado. {status.paid ? "Si pagas ahora, se suma al tiempo que te queda." : "Por ahora no se cobra."}
        </p>
        <div className="mt-4">
          <BuyForm enabled={wompiEnabled()} options={options} />
        </div>
      </section>

      {status.payments.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Pagos</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {status.payments.map((payment) => (
              <li key={payment.reference} className={`${cardClass} flex items-center justify-between gap-3 p-4 text-sm`}>
                <span>
                  {payment.months === 1 ? "1 mes" : `${payment.months} meses`} · {dayLabel(payment.createdAt, "short")}
                  <span className="block text-xs text-[#94A3B8]">{statusText[payment.status] ?? payment.status}</span>
                </span>
                <span className="font-semibold tabular-nums">{formatCop(payment.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
