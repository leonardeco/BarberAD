import { withShop, type ShopTx } from "./db";
import { ShopError, messageFromDatabase } from "./errors";
import { formatCop } from "./money";
import type { ShopContext } from "./types";
import { isDay, isUuid } from "./agenda";

// Gastos del local y vales al barbero (plan Pro). No se editan: se anulan con motivo.

export const expenseCategories = {
  arriendo: "Arriendo",
  servicios: "Servicios públicos",
  insumos: "Insumos",
  otro: "Otro",
} as const;
export type ExpenseCategory = keyof typeof expenseCategories;

const MAX_OUTFLOW = 100_000_000;

function guard(error: unknown): never {
  if (error instanceof ShopError) throw error;
  const message = messageFromDatabase(error);
  if (message) throw new ShopError(message);
  throw error;
}

function ownerOnly(ctx: ShopContext) {
  if (ctx.role !== "owner") throw new ShopError("Solo el dueño puede manejar gastos y vales.");
}

async function requirePro(tx: ShopTx, ctx: ShopContext) {
  const [row] = await tx<{ pro: boolean }[]>`select app_is_pro(${ctx.shopId}::uuid) as pro`;
  if (!row?.pro) throw new ShopError("Los gastos y los vales son del plan Pro.");
}

function amount(value: number) {
  if (!Number.isInteger(value) || value < 1 || value > MAX_OUTFLOW) {
    throw new ShopError(`El valor debe ser un número entero de pesos entre 1 y ${formatCop(MAX_OUTFLOW)}.`);
  }
  return value;
}

function text(value: string, label: string) {
  const clean = value.trim();
  if (clean.length > 120) throw new ShopError(`${label} es demasiado largo (máximo 120 caracteres).`);
  return clean;
}

// El día de hoy en la barbería; si la plata sale de la gaveta, deja la caja del día abierta para el candado.
async function outflowDay(tx: ShopTx, ctx: ShopContext, requested: string | undefined, fromDrawer: boolean) {
  const [row] = await tx<{ today: string }[]>`
    select (now() at time zone timezone)::date::text as today from shops where id = ${ctx.shopId}::uuid
  `;
  if (!row) throw new ShopError("No encontramos la barbería.");
  const day = requested || row.today;
  if (!isDay(day) || day > row.today) throw new ShopError("La fecha no puede ser después de hoy.");
  if (fromDrawer && day !== row.today) throw new ShopError("De la caja solo sale plata del día de hoy.");
  if (fromDrawer) {
    await tx`
      insert into cash_drawers (shop_id, business_date, status)
      values (${ctx.shopId}::uuid, ${day}::date, 'open')
      on conflict (shop_id, business_date) do nothing
    `;
  }
  return day;
}

export async function createExpense(
  ctx: ShopContext,
  input: { category: string; description: string; amount: number; fromDrawer: boolean; day?: string },
) {
  ownerOnly(ctx);
  if (!Object.hasOwn(expenseCategories, input.category)) throw new ShopError("Elige el tipo de gasto.");
  const value = amount(input.amount);
  const description = text(input.description, "La descripción");
  try {
    await withShop(ctx, async (tx) => {
      await requirePro(tx, ctx);
      const day = await outflowDay(tx, ctx, input.day, input.fromDrawer);
      await tx`
        insert into expenses (shop_id, business_date, category, description, amount, from_drawer, created_by_member_id)
        values (${ctx.shopId}::uuid, ${day}::date, ${input.category}, ${description}, ${value}, ${input.fromDrawer}, ${ctx.memberId}::uuid)
      `;
    });
  } catch (error) {
    guard(error);
  }
}

export async function createAdvance(
  ctx: ShopContext,
  input: { memberId: string; amount: number; note: string; fromDrawer: boolean },
) {
  ownerOnly(ctx);
  if (!isUuid(input.memberId)) throw new ShopError("Elige el barbero.");
  const value = amount(input.amount);
  const note = text(input.note, "La nota");
  try {
    await withShop(ctx, async (tx) => {
      await requirePro(tx, ctx);
      // Mismo candado que la liquidación, para que no se crucen.
      const members = await tx`
        select id from shop_members
        where id = ${input.memberId}::uuid and shop_id = ${ctx.shopId}::uuid and role = 'barber' and active
        for update
      `;
      if (!members.length) throw new ShopError("Ese barbero no existe.");
      const day = await outflowDay(tx, ctx, undefined, input.fromDrawer);
      await tx`
        insert into advances (shop_id, member_id, business_date, amount, note, from_drawer, created_by_member_id)
        values (${ctx.shopId}::uuid, ${input.memberId}::uuid, ${day}::date, ${value}, ${note}, ${input.fromDrawer}, ${ctx.memberId}::uuid)
      `;
    });
  } catch (error) {
    guard(error);
  }
}

// Anular no borra: queda el registro con el motivo. Si salió de la gaveta y esa caja ya se cerró, no se puede.
export async function voidOutflow(ctx: ShopContext, kind: "expense" | "advance", id: string, reason: string) {
  ownerOnly(ctx);
  if (!isUuid(id)) throw new ShopError("Ese registro no existe.");
  const why = text(reason, "El motivo");
  if (!why) throw new ShopError("Escribe por qué lo anulas.");
  try {
    await withShop(ctx, async (tx) => {
      const rows =
        kind === "expense"
          ? await tx<{ day: string; from_drawer: boolean; member_id: string | null }[]>`
              select business_date::text as day, from_drawer, null::uuid as member_id from expenses
              where id = ${id}::uuid and shop_id = ${ctx.shopId}::uuid`
          : await tx<{ day: string; from_drawer: boolean; member_id: string | null }[]>`
              select business_date::text as day, from_drawer, member_id from advances
              where id = ${id}::uuid and shop_id = ${ctx.shopId}::uuid`;
      const row = rows[0];
      if (!row) throw new ShopError("Ese registro no existe.");
      if (row.member_id) await tx`select id from shop_members where id = ${row.member_id}::uuid for update`;
      if (row.from_drawer) {
        const drawer = await tx<{ status: string }[]>`
          select status from cash_drawers
          where shop_id = ${ctx.shopId}::uuid and business_date = ${row.day}::date
          for update
        `;
        if (drawer[0]?.status === "closed") throw new ShopError("La caja de ese día ya se cerró; no se puede anular.");
      }
      const already =
        kind === "expense"
          ? await tx`select 1 from expense_voids where expense_id = ${id}::uuid`
          : await tx`select 1 from advance_voids where advance_id = ${id}::uuid`;
      if (already.length) throw new ShopError("Eso ya estaba anulado.");
      if (kind === "advance") {
        const used = await tx`select 1 from advance_deductions where advance_id = ${id}::uuid limit 1`;
        if (used.length) throw new ShopError("Ese vale ya se descontó en una liquidación; no se puede anular.");
        await tx`
          insert into advance_voids (advance_id, shop_id, reason, voided_by_member_id)
          values (${id}::uuid, ${ctx.shopId}::uuid, ${why}, ${ctx.memberId}::uuid)
        `;
      } else {
        await tx`
          insert into expense_voids (expense_id, shop_id, reason, voided_by_member_id)
          values (${id}::uuid, ${ctx.shopId}::uuid, ${why}, ${ctx.memberId}::uuid)
        `;
      }
    });
  } catch (error) {
    guard(error);
  }
}

export type ExpenseRow = {
  id: string;
  day: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  fromDrawer: boolean;
  voidReason: string | null;
};

export type AdvanceRow = {
  id: string;
  day: string;
  memberName: string;
  note: string;
  amount: number;
  remaining: number;
  fromDrawer: boolean;
  voidReason: string | null;
};

// Lo registrado últimamente, con los anulados a la vista.
export async function listOutflows(ctx: ShopContext) {
  ownerOnly(ctx);
  return withShop(ctx, async (tx) => {
    const [proRow] = await tx<{ pro: boolean }[]>`select app_is_pro(${ctx.shopId}::uuid) as pro`;
    const expenses = await tx<ExpenseRow[]>`
      select e.id, e.business_date::text as day, e.category, e.description, e.amount,
             e.from_drawer as "fromDrawer", v.reason as "voidReason"
      from expenses e
      left join expense_voids v on v.expense_id = e.id
      where e.shop_id = ${ctx.shopId}::uuid
      order by e.business_date desc, e.created_at desc
      limit 30
    `;
    const advances = await tx<AdvanceRow[]>`
      select a.id, a.business_date::text as day, m.display_name as "memberName", a.note, a.amount,
             coalesce(l.remaining, 0) as remaining, a.from_drawer as "fromDrawer", v.reason as "voidReason"
      from advances a
      join shop_members m on m.id = a.member_id
      left join live_advances l on l.id = a.id
      left join advance_voids v on v.advance_id = a.id
      where a.shop_id = ${ctx.shopId}::uuid
      order by (coalesce(l.remaining, 0) > 0) desc, a.created_at desc
      limit 30
    `;
    const [month] = await tx<{ expenses: number; owed: number }[]>`
      select
        (select coalesce(sum(e.amount), 0)::int from live_expenses e
          where e.shop_id = s.id and e.business_date >= date_trunc('month', now() at time zone s.timezone)::date) as expenses,
        (select coalesce(sum(a.remaining), 0)::int from live_advances a where a.shop_id = s.id) as owed
      from shops s where s.id = ${ctx.shopId}::uuid
    `;
    return { pro: Boolean(proRow?.pro), expenses, advances, monthExpenses: month?.expenses ?? 0, pendingAdvances: month?.owed ?? 0 };
  });
}
