import { withShop } from "./db";
import { ShopError } from "./errors";
import type { ShopContext } from "./types";
import { cleanName } from "./validation";
import { isUuid } from "./agenda";

// La fila de quienes llegan sin cita. Solo cuenta la de hoy, en la hora de la barbería.
export type WalkIn = {
  id: string;
  clientName: string;
  serviceId: string | null;
  serviceName: string | null;
  memberId: string | null;
  // El barbero solo conoce su propio nombre: el de otro llega vacío.
  memberName: string | null;
  status: "waiting" | "attending";
  time: string;
  waitMin: number;
};

export async function listWalkIns(ctx: ShopContext) {
  return withShop(ctx, (tx) => tx<WalkIn[]>`
    select w.id, w.client_name as "clientName", w.service_id as "serviceId", v.name as "serviceName",
           w.member_id as "memberId", m.display_name as "memberName", w.status,
           to_char(w.created_at at time zone s.timezone, 'HH24:MI') as time,
           greatest(0, floor(extract(epoch from now() - w.created_at) / 60))::int as "waitMin"
    from walk_ins w
    join shops s on s.id = w.shop_id
    left join services v on v.id = w.service_id
    left join shop_members m on m.id = w.member_id
    where w.shop_id = ${ctx.shopId}::uuid and w.status in ('waiting', 'attending')
      and w.business_date = (now() at time zone s.timezone)::date
    order by w.created_at
  `);
}

export async function addWalkIn(ctx: ShopContext, input: { clientName: string; serviceId: string; memberId: string }) {
  const name = input.clientName.trim() ? cleanName(input.clientName, "el nombre del cliente") : "";
  const serviceId = input.serviceId || null;
  const memberId = input.memberId || null;
  if (serviceId && !isUuid(serviceId)) throw new ShopError("Ese servicio no está disponible.");
  if (memberId && !isUuid(memberId)) throw new ShopError("Ese barbero no existe.");
  if (memberId && ctx.role !== "owner" && memberId !== ctx.memberId) {
    throw new ShopError("Solo el dueño puede anotar un turno para otro barbero.");
  }
  await withShop(ctx, async (tx) => {
    if (serviceId) {
      const services = await tx`select 1 from services where id = ${serviceId}::uuid and shop_id = ${ctx.shopId}::uuid and active`;
      if (!services.length) throw new ShopError("Ese servicio no está disponible.");
    }
    if (memberId) {
      const members = await tx`select 1 from shop_members where id = ${memberId}::uuid and shop_id = ${ctx.shopId}::uuid and active`;
      if (!members.length) throw new ShopError("Ese barbero no existe.");
    }
    await tx`
      insert into walk_ins (shop_id, business_date, client_name, service_id, member_id)
      select ${ctx.shopId}::uuid, (now() at time zone s.timezone)::date, ${name}, ${serviceId}::uuid, ${memberId}::uuid
      from shops s where s.id = ${ctx.shopId}::uuid
    `;
  });
}

export type WalkInStep = "take" | "release" | "left";

// take: lo sienta un barbero (uno mismo; el dueño puede asignarlo). release: vuelve a esperar. left: se fue.
export async function moveWalkIn(ctx: ShopContext, walkInId: string, step: WalkInStep, memberId?: string | null) {
  if (!isUuid(walkInId)) throw new ShopError("Ese turno no existe.");
  const target = memberId || ctx.memberId;
  if (!isUuid(target)) throw new ShopError("Ese barbero no existe.");
  if (target !== ctx.memberId && ctx.role !== "owner") throw new ShopError("Solo el dueño puede asignar turnos a otro barbero.");
  const rows = await withShop(ctx, async (tx) => {
    if (step === "take") {
      const members = await tx`select 1 from shop_members where id = ${target}::uuid and shop_id = ${ctx.shopId}::uuid and active`;
      if (!members.length) throw new ShopError("Ese barbero no existe.");
      return tx`
        update walk_ins set status = 'attending', member_id = ${target}::uuid, taken_at = now()
        where id = ${walkInId}::uuid and shop_id = ${ctx.shopId}::uuid and status = 'waiting'
        returning id
      `;
    }
    if (step === "release") {
      return tx`
        update walk_ins set status = 'waiting', member_id = null, taken_at = null
        where id = ${walkInId}::uuid and shop_id = ${ctx.shopId}::uuid and status = 'attending'
        returning id
      `;
    }
    return tx`
      update walk_ins set status = 'left', closed_at = now()
      where id = ${walkInId}::uuid and shop_id = ${ctx.shopId}::uuid and status in ('waiting', 'attending')
      returning id
    `;
  });
  if (!rows[0]) throw new ShopError("Ese turno ya cambió. Actualiza la pantalla.");
}

export async function walkInForCheckout(ctx: ShopContext, walkInId: string) {
  if (!isUuid(walkInId)) return null;
  const rows = await listWalkIns(ctx);
  const turn = rows.find((row) => row.id === walkInId);
  if (!turn) return null;
  if (ctx.role !== "owner" && turn.memberId && turn.memberId !== ctx.memberId) return null;
  return turn;
}
