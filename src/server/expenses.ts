import { withShop, type ShopTx } from "./db";
import { ShopError, messageFromDatabase } from "./errors";
import { formatCop } from "./money";
import type { ShopContext } from "./types";
import { isDay, isUuid } from "./agenda";

// Gastos del local y vales al barbero. No se editan: se anulan con motivo.
// Además, lo que se paga fijo cada mes de arriendo y de servicios (shop_fixed_costs).

export const expenseCategories = {
  arriendo: "Arriendo",
  servicios: "Servicios públicos",
  insumos: "Insumos",
  otro: "Otro",
} as const;
export type ExpenseCategory = keyof typeof expenseCategories;

// Lo que se ofrece al anotar un gasto nuevo. Arriendo y servicios van en los costos fijos, para no contarlos dos veces.
export const newExpenseCategories = { insumos: expenseCategories.insumos, otro: expenseCategories.otro } as const;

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

// El día pedido, o el de hoy en la barbería. Nunca uno futuro.
async function outflowDay(tx: ShopTx, ctx: ShopContext, requested: string | undefined) {
  const [row] = await tx<{ today: string }[]>`
    select (now() at time zone timezone)::date::text as today from shops where id = ${ctx.shopId}::uuid
  `;
  if (!row) throw new ShopError("No encontramos la barbería.");
  const day = requested || row.today;
  if (!isDay(day) || day > row.today) throw new ShopError("La fecha no puede ser después de hoy.");
  return day;
}

export async function createExpense(
  ctx: ShopContext,
  input: { category: string; description: string; amount: number; day?: string },
) {
  ownerOnly(ctx);
  if (!Object.hasOwn(expenseCategories, input.category)) throw new ShopError("Elige el tipo de gasto.");
  const value = amount(input.amount);
  const description = text(input.description, "La descripción");
  try {
    await withShop(ctx, async (tx) => {
      const day = await outflowDay(tx, ctx, input.day);
      await tx`
        insert into expenses (shop_id, business_date, category, description, amount, created_by_member_id)
        values (${ctx.shopId}::uuid, ${day}::date, ${input.category}, ${description}, ${value}, ${ctx.memberId}::uuid)
      `;
    });
  } catch (error) {
    guard(error);
  }
}

export async function createAdvance(
  ctx: ShopContext,
  input: { memberId: string; amount: number; note: string },
) {
  ownerOnly(ctx);
  if (!isUuid(input.memberId)) throw new ShopError("Elige el barbero.");
  const value = amount(input.amount);
  const note = text(input.note, "La nota");
  try {
    await withShop(ctx, async (tx) => {
      // Mismo candado que la liquidación, para que no se crucen.
      const members = await tx`
        select id from shop_members
        where id = ${input.memberId}::uuid and shop_id = ${ctx.shopId}::uuid and role = 'barber' and active
        for update
      `;
      if (!members.length) throw new ShopError("Ese barbero no existe.");
      const day = await outflowDay(tx, ctx, undefined);
      await tx`
        insert into advances (shop_id, member_id, business_date, amount, note, created_by_member_id)
        values (${ctx.shopId}::uuid, ${input.memberId}::uuid, ${day}::date, ${value}, ${note}, ${ctx.memberId}::uuid)
      `;
    });
  } catch (error) {
    guard(error);
  }
}

// Anular no borra: queda el registro con el motivo.
export async function voidOutflow(ctx: ShopContext, kind: "expense" | "advance", id: string, reason: string) {
  ownerOnly(ctx);
  if (!isUuid(id)) throw new ShopError("Ese registro no existe.");
  const why = text(reason, "El motivo");
  if (!why) throw new ShopError("Escribe por qué lo anulas.");
  try {
    await withShop(ctx, async (tx) => {
      const rows =
        kind === "expense"
          ? await tx<{ member_id: string | null }[]>`
              select null::uuid as member_id from expenses
              where id = ${id}::uuid and shop_id = ${ctx.shopId}::uuid`
          : await tx<{ member_id: string | null }[]>`
              select member_id from advances
              where id = ${id}::uuid and shop_id = ${ctx.shopId}::uuid`;
      const row = rows[0];
      if (!row) throw new ShopError("Ese registro no existe.");
      if (row.member_id) await tx`select id from shop_members where id = ${row.member_id}::uuid for update`;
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
  voidReason: string | null;
};

export type AdvanceRow = {
  id: string;
  day: string;
  memberName: string;
  note: string;
  amount: number;
  remaining: number;
  voidReason: string | null;
};

// Lo registrado últimamente, con los anulados a la vista.
export async function listOutflows(ctx: ShopContext) {
  ownerOnly(ctx);
  return withShop(ctx, async (tx) => {
    const expenses = await tx<ExpenseRow[]>`
      select e.id, e.business_date::text as day, e.category, e.description, e.amount,
             v.reason as "voidReason"
      from expenses e
      left join expense_voids v on v.expense_id = e.id
      where e.shop_id = ${ctx.shopId}::uuid
      order by e.business_date desc, e.created_at desc
      limit 30
    `;
    const advances = await tx<AdvanceRow[]>`
      select a.id, a.business_date::text as day, m.display_name as "memberName", a.note, a.amount,
             coalesce(l.remaining, 0) as remaining, v.reason as "voidReason"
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
    const fixed = await readFixedCosts(tx, ctx);
    return { expenses, advances, fixed, monthExpenses: month?.expenses ?? 0, pendingAdvances: month?.owed ?? 0 };
  });
}

export type FixedCosts = { rent: number; utilities: number };

async function readFixedCosts(tx: ShopTx, ctx: ShopContext): Promise<FixedCosts> {
  const [row] = await tx<FixedCosts[]>`
    select rent, utilities from shop_fixed_costs where shop_id = ${ctx.shopId}::uuid
  `;
  return row ?? { rent: 0, utilities: 0 };
}

function monthly(value: number, label: string) {
  if (!Number.isInteger(value) || value < 0 || value > MAX_OUTFLOW) {
    throw new ShopError(`${label} debe ser un número entero de pesos entre 0 y ${formatCop(MAX_OUTFLOW)}.`);
  }
  return value;
}

// Lo que se paga cada mes. En los reportes se reparte por días, así que no hace falta anotarlo mes a mes.
export async function saveFixedCosts(ctx: ShopContext, input: FixedCosts) {
  ownerOnly(ctx);
  const rent = monthly(input.rent, "El arriendo");
  const utilities = monthly(input.utilities, "Los servicios");
  try {
    await withShop(ctx, (tx) => tx`
      insert into shop_fixed_costs (shop_id, rent, utilities)
      values (${ctx.shopId}::uuid, ${rent}, ${utilities})
      on conflict (shop_id) do update set rent = excluded.rent, utilities = excluded.utilities, updated_at = now()
    `);
  } catch (error) {
    guard(error);
  }
}
