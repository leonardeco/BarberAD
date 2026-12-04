import Link from "next/link";
import { redirect } from "next/navigation";
import { Scissors } from "lucide-react";
import { EmptyState, PageTitle, buttonClass } from "@/components/ui";
import { getShopContext } from "@/server/session";
import { listMembers, listServices } from "@/server/shop";
import { appointmentForCheckout } from "@/server/agenda";
import { sellableProducts } from "@/server/inventory";
import { walkInForCheckout } from "@/server/walkins";
import { CheckoutForm } from "./checkout-form";

export const metadata = { title: "Cobrar" };

export default async function ChargePage({ searchParams }: { searchParams: Promise<{ cita?: string; turno?: string }> }) {
  const ctx = await getShopContext();
  if (!ctx) redirect("/salir");
  const { cita: citaId, turno: turnoId } = await searchParams;
  const [appointment, walkIn, products] = await Promise.all([
    citaId ? appointmentForCheckout(ctx, citaId) : Promise.resolve(null),
    turnoId && !citaId ? walkInForCheckout(ctx, turnoId) : Promise.resolve(null),
    sellableProducts(ctx),
  ]);
  if ((citaId && !appointment) || (turnoId && !citaId && !walkIn)) redirect("/agenda");
  // Una cita sin servicio se cobra eligiéndolo ahora, así que sigue abajo con toda la carta.
  if (appointment?.serviceId) {
    const catalog = (await listServices(ctx, true)).map((item) => ({
      id: item.id,
      name: item.name,
      durationMin: item.duration_min,
      listPrice: item.list_price,
    }));
    return (
      <>
        <PageTitle title="Cobrar cita" detail="El servicio y el barbero vienen de la cita. Ajusta el monto si hubo algo extra o un descuento." />
        <CheckoutForm
          products={products}
          catalog={catalog}
          appointment={{
            id: appointment.id,
            clientName: appointment.clientName,
            memberName: appointment.memberName,
            time: appointment.time,
          }}
          services={[
            {
              id: appointment.serviceId,
              name: appointment.serviceName,
              durationMin: appointment.durationMin,
              listPrice: appointment.listPrice,
            },
          ]}
        />
      </>
    );
  }
  const [services, members] = await Promise.all([
    listServices(ctx, true),
    ctx.role === "owner" ? listMembers(ctx) : Promise.resolve([]),
  ]);
  const pick = appointment && !appointment.serviceId ? appointment : null;
  const barbers = members.filter((m) => m.active).map((m) => ({ id: m.id, name: m.display_name }));
  return (
    <>
      <PageTitle
        title={pick ? "Cobrar cita" : "Cobrar"}
        detail={pick ? "La cita no tiene servicio: elígelo ahora." : "Servicio, monto y pago. La comisión sale sola."}
      />
      {services.length === 0 ? (
        <EmptyState
          icon={<Scissors aria-hidden="true" size={22} strokeWidth={1.75} />}
          title={ctx.role === "owner" ? "Primero arma tu carta" : "Aún no hay servicios"}
          detail={
            ctx.role === "owner"
              ? "Agrega los cortes que ofreces con su precio y vuelve aquí."
              : "Pídele al dueño que cargue los servicios."
          }
        >
          {ctx.role === "owner" ? (
            <Link className={buttonClass} href="/servicios">
              Ir a servicios
            </Link>
          ) : null}
        </EmptyState>
      ) : (
        <CheckoutForm
          appointment={
            pick
              ? { id: pick.id, clientName: pick.clientName, memberName: pick.memberName, time: pick.time, pickService: true }
              : undefined
          }
          barbers={barbers}
          // Con otra llave el formulario arranca limpio al pasar de un turno a otro.
          key={walkIn?.id ?? pick?.id ?? "libre"}
          walkIn={walkIn ? { id: walkIn.id, clientName: walkIn.clientName, memberId: walkIn.memberId, serviceId: walkIn.serviceId } : undefined}
          products={products}
          selfId={ctx.memberId}
          services={services.map((service) => ({
            id: service.id,
            name: service.name,
            durationMin: service.duration_min,
            listPrice: service.list_price,
          }))}
        />
      )}
    </>
  );
}
