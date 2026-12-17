import { withShop } from "./db";
import { ShopError, messageFromDatabase } from "./errors";
import type { ShopContext } from "./types";
import { addDays, isDay, isUuid } from "./agenda";

function ownerOnly(ctx: ShopContext) {
  if (ctx.role !== "owner") throw new ShopError("Solo el dueño puede ver las ganancias.");
}

export type Totals = {
  cuts: number;
  charged: number;
  tips: number;
  teamCommission: number;
  shopProfit: number;
  averageTicket: number;
  discounts: number;
  productUnits: number;
  productSales: number;
  productCost: number;
  productCommission: number;
  // Gastos del local y lo que queda después de pagarlos. Los vales no son gasto: son comisión adelantada.
  expenses: number;
  // La parte de los gastos que sale del arriendo y los servicios fijos de cada mes.
  fixedCosts: number;
  netProfit: number;
};

export type BarberLine = {
  memberId: string;
  name: string;
  isOwner: boolean;
  cuts: number;
  charged: number;
  commission: number;
  tips: number;
  shopShare: number;
  bookedMinutes: number;
  availableMinutes: number;
};

export type Report = {
  from: string;
  to: string;
  days: number;
  totals: Totals;
  previous: Totals;
  byMethod: { cash: number; transfer: number; card: number };
  byBarber: BarberLine[];
  byService: { name: string; cuts: number; charged: number }[];
  byProduct: { name: string; units: number; sales: number; margin: number }[];
  byDay: { day: string; cuts: number; charged: number; shopProfit: number }[];
  appointments: { done: number; noShow: number; cancelled: number; pending: number; online: number };
};

type TotalsRow = { cuts: number; charged: number; tips: number; team: number; discounts: number };
type ProductTotalsRow = { units: number; sales: number; cost: number; team: number };

// Le queda a la barbería: servicios menos comisiones del equipo, más productos menos su costo y su comisión.
function toTotals(row: TotalsRow | undefined, products: ProductTotalsRow | undefined, expenses = 0, fixedCosts = 0): Totals {
  const cuts = row?.cuts ?? 0;
  const charged = row?.charged ?? 0;
  const team = row?.team ?? 0;
  const productSales = products?.sales ?? 0;
  const productCost = products?.cost ?? 0;
  const productCommission = products?.team ?? 0;
  return {
    cuts,
    charged,
    tips: row?.tips ?? 0,
    teamCommission: team,
    shopProfit: charged - team + productSales - productCost - productCommission,
    expenses,
    fixedCosts,
    netProfit: charged - team + productSales - productCost - productCommission - expenses,
    averageTicket: cuts ? Math.round(charged / cuts) : 0,
    discounts: row?.discounts ?? 0,
    productUnits: products?.units ?? 0,
    productSales,
    productCost,
    productCommission,
  };
}

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

// Rangos por día de la barbería (business_date), en la hora de la barbería. Ambos extremos incluidos.
export async function shopReport(ctx: ShopContext, from: string, to: string): Promise<Report> {
  ownerOnly(ctx);
  if (!isDay(from) || !isDay(to) || from > to) throw new ShopError("Elige un rango de fechas válido.");
  const days = daysBetween(from, to);
  if (days > 366) throw new ShopError("El rango no puede pasar de un año.");
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(from, -days);

  return withShop(ctx, async (tx) => {
    const totalsQuery = (a: string, b: string) => tx<TotalsRow[]>`
      select count(*)::int as cuts,
             coalesce(sum(c.charged), 0)::int as charged,
             coalesce(sum(c.tip), 0)::int as tips,
             coalesce(sum(c.commission_amount) filter (where m.role = 'barber'), 0)::int as team,
             count(*) filter (where c.discount > 0)::int as discounts
      from live_checkouts c
      join shop_members m on m.id = c.member_id
      where c.shop_id = ${ctx.shopId}::uuid and c.business_date between ${a}::date and ${b}::date
    `;
    const productQuery = (a: string, b: string) => tx<ProductTotalsRow[]>`
      select coalesce(sum(p.qty), 0)::int as units,
             coalesce(sum(p.total), 0)::int as sales,
             coalesce(sum(p.qty::bigint * p.unit_cost), 0)::int as cost,
             coalesce(sum(p.commission_amount) filter (where m.role = 'barber'), 0)::int as team
      from live_product_sales p
      join shop_members m on m.id = p.member_id
      where p.shop_id = ${ctx.shopId}::uuid and p.business_date between ${a}::date and ${b}::date
    `;
    const [current, previous, currentProducts, previousProducts] = await Promise.all([
      totalsQuery(from, to),
      totalsQuery(prevFrom, prevTo),
      productQuery(from, to),
      productQuery(prevFrom, prevTo),
    ]);
    const expensesQuery = (a: string, b: string) => tx<{ total: number }[]>`
      select coalesce(sum(amount), 0)::int as total from live_expenses
      where shop_id = ${ctx.shopId}::uuid and business_date between ${a}::date and ${b}::date
    `;
    // Arriendo y servicios: cada día vale lo del mes dividido entre los días de ese mes.
    const fixedQuery = (a: string, b: string) => tx<{ total: number }[]>`
      select coalesce(round(sum(
        (f.rent + f.utilities)::numeric
        / extract(day from (date_trunc('month', day::timestamp) + interval '1 month' - interval '1 day'))
      )), 0)::int as total
      from shop_fixed_costs f,
           lateral (select (${a}::date + i) as day from generate_series(0, ${b}::date - ${a}::date) as i) d
      where f.shop_id = ${ctx.shopId}::uuid
    `;
    const [spent, previousSpent, fixed, previousFixed] = await Promise.all([
      expensesQuery(from, to),
      expensesQuery(prevFrom, prevTo),
      fixedQuery(from, to),
      fixedQuery(prevFrom, prevTo),
    ]);
    const productMethods = await tx<{ method: "cash" | "transfer" | "card"; total: number }[]>`
      select payment_method as method, coalesce(sum(total), 0)::int as total
      from live_product_sales
      where shop_id = ${ctx.shopId}::uuid and business_date between ${from}::date and ${to}::date
      group by payment_method
    `;
    const byProduct = await tx<Report["byProduct"]>`
      select max(p.product_name) as name, sum(p.qty)::int as units, sum(p.total)::int as sales,
             (sum(p.total) - sum(p.qty::bigint * p.unit_cost)
               - coalesce(sum(p.commission_amount) filter (where m.role = 'barber'), 0))::int as margin
      from live_product_sales p
      join shop_members m on m.id = p.member_id
      where p.shop_id = ${ctx.shopId}::uuid and p.business_date between ${from}::date and ${to}::date
      group by p.product_id
      order by sum(p.total) desc, max(p.product_name)
    `;

    const methods = await tx<{ method: "cash" | "transfer" | "card"; total: number }[]>`
      select payment_method as method, coalesce(sum(charged + tip), 0)::int as total
      from live_checkouts
      where shop_id = ${ctx.shopId}::uuid and business_date between ${from}::date and ${to}::date
      group by payment_method
    `;
    const byMethod = { cash: 0, transfer: 0, card: 0 };
    for (const row of methods) byMethod[row.method] = row.total;
    for (const row of productMethods) byMethod[row.method] += row.total;

    const barbers = await tx<(Omit<BarberLine, "shopShare"> & { productMargin: number })[]>`
      with range as (
        select d::date as day from generate_series(${from}::date, ${to}::date, interval '1 day') d
      ), sales as (
        select c.member_id, count(*)::int as cuts, sum(c.charged)::int as charged,
               sum(c.commission_amount)::int as commission, sum(c.tip)::int as tips
        from live_checkouts c
        where c.shop_id = ${ctx.shopId}::uuid and c.business_date between ${from}::date and ${to}::date
        group by c.member_id
      ), available as (
        select h.member_id, sum(h.end_min - h.start_min)::int as minutes
        from member_hours h join range r on extract(isodow from r.day)::int = h.weekday
        where h.shop_id = ${ctx.shopId}::uuid
        group by h.member_id
      ), booked as (
        select a.member_id, sum(extract(epoch from a.ends_at - a.starts_at) / 60)::int as minutes
        from appointments a join shops s on s.id = a.shop_id
        where a.shop_id = ${ctx.shopId}::uuid and a.status in ('booked', 'done')
          and (a.starts_at at time zone s.timezone)::date between ${from}::date and ${to}::date
        group by a.member_id
      )
      select m.id as "memberId", m.display_name as name, (m.role = 'owner') as "isOwner",
             coalesce(s.cuts, 0) as cuts, coalesce(s.charged, 0) as charged,
             case when m.role = 'owner' then 0 else coalesce(s.commission, 0) + coalesce(p.commission, 0) end as commission,
             coalesce(p.margin, 0) as "productMargin",
             coalesce(s.tips, 0) as tips,
             coalesce(b.minutes, 0) as "bookedMinutes",
             case when m.takes_appointments then coalesce(v.minutes, 0) else 0 end as "availableMinutes"
      from shop_members m
      left join sales s on s.member_id = m.id
      left join (
        -- Venta menos costo de los productos de cada uno; la comisión se resta aparte.
        select member_id, sum(commission_amount)::int as commission, sum(total - qty::bigint * unit_cost)::int as margin
        from live_product_sales
        where shop_id = ${ctx.shopId}::uuid and business_date between ${from}::date and ${to}::date
        group by member_id
      ) p on p.member_id = m.id
      left join available v on v.member_id = m.id
      left join booked b on b.member_id = m.id
      where m.shop_id = ${ctx.shopId}::uuid and (m.active or s.cuts is not null or p.member_id is not null)
      order by coalesce(s.charged, 0) desc, m.display_name
    `;

    const byService = await tx<{ name: string; cuts: number; charged: number }[]>`
      select service_name as name, count(*)::int as cuts, sum(charged)::int as charged
      from live_service_lines
      where shop_id = ${ctx.shopId}::uuid and business_date between ${from}::date and ${to}::date
      group by service_name
      order by sum(charged) desc, service_name
    `;

    const byDay = await tx<{ day: string; cuts: number; charged: number; team: number }[]>`
      select d::date::text as day,
             count(c.id)::int as cuts,
             coalesce(sum(c.charged), 0)::int as charged,
             coalesce(sum(c.commission_amount) filter (where m.role = 'barber'), 0)::int as team
      from generate_series(${from}::date, ${to}::date, interval '1 day') d
      left join live_checkouts c on c.shop_id = ${ctx.shopId}::uuid and c.business_date = d::date
      left join shop_members m on m.id = c.member_id
      group by d
      order by d
    `;

    const appts = await tx<{ status: string; online: number; total: number }[]>`
      select a.status, count(*) filter (where a.source = 'public')::int as online, count(*)::int as total
      from appointments a join shops s on s.id = a.shop_id
      where a.shop_id = ${ctx.shopId}::uuid
        and (a.starts_at at time zone s.timezone)::date between ${from}::date and ${to}::date
      group by a.status
    `;
    const count = (status: string) => appts.find((row) => row.status === status)?.total ?? 0;

    return {
      from,
      to,
      days,
      totals: toTotals(current[0], currentProducts[0], (spent[0]?.total ?? 0) + (fixed[0]?.total ?? 0), fixed[0]?.total ?? 0),
      previous: toTotals(previous[0], previousProducts[0], (previousSpent[0]?.total ?? 0) + (previousFixed[0]?.total ?? 0), previousFixed[0]?.total ?? 0),
      byMethod,
      byBarber: barbers.map(({ productMargin, ...row }) => ({ ...row, shopShare: row.charged - row.commission + productMargin })),
      byService,
      byProduct: [...byProduct],
      byDay: byDay.map((row) => ({ day: row.day, cuts: row.cuts, charged: row.charged, shopProfit: row.charged - row.team })),
      appointments: {
        done: count("done"),
        noShow: count("no_show"),
        cancelled: count("cancelled"),
        pending: count("booked"),
        online: appts.reduce((sum, row) => sum + row.online, 0),
      },
    };
  });
}

// ---------- Liquidación de comisiones ----------

export type PendingPayout = {
  memberId: string;
  name: string;
  cuts: number;
  products: number;
  commission: number;
  tips: number;
  // Vales que faltan por descontar.
  advances: number;
  from: string | null;
  to: string | null;
};

export type PayoutRow = {
  id: string;
  memberName: string;
  cuts: number;
  commission: number;
  tips: number;
  advanceDeducted: number;
  from: string | null;
  to: string | null;
  paidAt: string;
};

export async function pendingPayouts(ctx: ShopContext) {
  ownerOnly(ctx);
  return withShop(ctx, (tx) => tx<PendingPayout[]>`
    with cuts as (
      select c.member_id, count(*)::int as cuts, sum(c.commission_amount)::int as commission, sum(c.tip)::int as tips,
             min(c.business_date) as first_day, max(c.business_date) as last_day
      from live_checkouts c
      where c.shop_id = ${ctx.shopId}::uuid and not exists (select 1 from payout_items p where p.checkout_id = c.id)
      group by c.member_id
    ), products as (
      select s.member_id, count(*)::int as lines, sum(s.commission_amount)::int as commission,
             min(s.business_date) as first_day, max(s.business_date) as last_day
      from live_product_sales s
      where s.shop_id = ${ctx.shopId}::uuid and s.commission_amount > 0
        and not exists (select 1 from payout_product_items p where p.sale_id = s.id)
      group by s.member_id
    )
    select m.id as "memberId", m.display_name as name,
           coalesce(c.cuts, 0) as cuts,
           coalesce(p.lines, 0) as products,
           (coalesce(c.commission, 0) + coalesce(p.commission, 0))::int as commission,
           coalesce(c.tips, 0) as tips,
           (select coalesce(sum(a.remaining), 0)::int from live_advances a where a.member_id = m.id) as advances,
           least(c.first_day, p.first_day)::text as "from",
           greatest(c.last_day, p.last_day)::text as "to"
    from shop_members m
    left join cuts c on c.member_id = m.id
    left join products p on p.member_id = m.id
    where m.shop_id = ${ctx.shopId}::uuid and m.role = 'barber'
      and (m.active or c.cuts is not null or p.lines is not null)
    order by coalesce(c.commission, 0) + coalesce(p.commission, 0) desc, m.display_name
  `);
}

export async function payoutHistory(ctx: ShopContext, memberId?: string) {
  return withShop(ctx, (tx) => tx<PayoutRow[]>`
    select p.id, m.display_name as "memberName", p.cuts, p.commission, p.tips, p.advance_deducted as "advanceDeducted",
           p.covers_from::text as "from", p.covers_until::text as "to",
           to_char(p.created_at at time zone s.timezone, 'YYYY-MM-DD HH24:MI') as "paidAt"
    from payouts p
    join shop_members m on m.id = p.member_id
    join shops s on s.id = p.shop_id
    where p.shop_id = ${ctx.shopId}::uuid
      and (${memberId ?? null}::uuid is null or p.member_id = ${memberId ?? null}::uuid)
    order by p.created_at desc
    limit 20
  `);
}

// Paga todo lo pendiente de un barbero: sus comisiones y sus propinas, que la barbería recibió.
export async function payBarber(ctx: ShopContext, memberId: string) {
  ownerOnly(ctx);
  if (!isUuid(memberId)) throw new ShopError("Ese barbero no existe.");
  try {
    return await withShop(ctx, async (tx) => {
      const members = await tx<{ id: string }[]>`
        select id from shop_members
        where id = ${memberId}::uuid and shop_id = ${ctx.shopId}::uuid and role = 'barber'
        for update
      `;
      if (!members[0]) throw new ShopError("Ese barbero no existe.");
      const rows = await tx<{ id: string; business_date: string; commission_amount: number; tip: number }[]>`
        select c.id, c.business_date::text as business_date, c.commission_amount, c.tip
        from live_checkouts c
        where c.member_id = ${memberId}::uuid and c.shop_id = ${ctx.shopId}::uuid
          and not exists (select 1 from payout_items p where p.checkout_id = c.id)
        order by c.completed_at
      `;
      // Las ventas de productos con comisión también se pagan aquí, una sola vez.
      const productRows = await tx<{ id: string; business_date: string; commission_amount: number }[]>`
        select s.id, s.business_date::text as business_date, s.commission_amount
        from live_product_sales s
        where s.member_id = ${memberId}::uuid and s.shop_id = ${ctx.shopId}::uuid and s.commission_amount > 0
          and not exists (select 1 from payout_product_items p where p.sale_id = s.id)
      `;
      if (rows.length === 0 && productRows.length === 0) throw new ShopError("No tiene nada pendiente por pagar.");
      const commission =
        rows.reduce((sum, row) => sum + row.commission_amount, 0) + productRows.reduce((sum, row) => sum + row.commission_amount, 0);
      const tips = rows.reduce((sum, row) => sum + row.tip, 0);
      const days = [...rows, ...productRows].map((row) => row.business_date).sort();
      // Los vales se descuentan del más viejo al más nuevo, hasta donde alcance lo que se le debe.
      const advances = await tx<{ id: string; remaining: number }[]>`
        select id, remaining from live_advances
        where member_id = ${memberId}::uuid and shop_id = ${ctx.shopId}::uuid and remaining > 0
        order by created_at
      `;
      let available = commission + tips;
      const deductions: { id: string; amount: number }[] = [];
      for (const advance of advances) {
        const amount = Math.min(advance.remaining, available);
        if (amount <= 0) break;
        deductions.push({ id: advance.id, amount });
        available -= amount;
      }
      const deducted = commission + tips - available;
      const [payout] = await tx<{ id: string }[]>`
        insert into payouts (shop_id, member_id, covers_from, covers_until, cuts, commission, tips, advance_deducted, paid_by_member_id)
        values (${ctx.shopId}::uuid, ${memberId}::uuid, ${days[0]}::date, ${days.at(-1)!}::date,
                ${rows.length}, ${commission}, ${tips}, ${deducted}, ${ctx.memberId}::uuid)
        returning id
      `;
      for (const item of deductions) {
        await tx`
          insert into advance_deductions (payout_id, advance_id, shop_id, amount)
          values (${payout.id}::uuid, ${item.id}::uuid, ${ctx.shopId}::uuid, ${item.amount})
        `;
      }
      if (rows.length) {
        await tx`
          insert into payout_items (payout_id, checkout_id, shop_id)
          select ${payout.id}::uuid, unnest(${tx.array(rows.map((row) => row.id))}::uuid[]), ${ctx.shopId}::uuid
        `;
      }
      if (productRows.length) {
        await tx`
          insert into payout_product_items (payout_id, sale_id, shop_id)
          select ${payout.id}::uuid, unnest(${tx.array(productRows.map((row) => row.id))}::uuid[]), ${ctx.shopId}::uuid
        `;
      }
      return { id: payout.id, cuts: rows.length, commission, tips, advances: deducted, total: commission + tips - deducted };
    });
  } catch (error) {
    if (error instanceof ShopError) throw error;
    const message = messageFromDatabase(error);
    if (message) throw new ShopError(message.includes("ya existe") ? "Ese pago ya se registró." : message);
    throw error;
  }
}

// ---------- Panel del barbero ----------

export type BarberTotals = {
  cuts: number;
  charged: number;
  // Comisión de servicios más la de productos.
  commission: number;
  productUnits: number;
  productSales: number;
  productCommission: number;
  tips: number;
  averageTicket: number;
  discounts: number;
};

export type BarberCheckout = {
  id: string;
  day: string;
  time: string;
  serviceName: string;
  charged: number;
  tip: number;
  commission: number;
  paymentMethod: "cash" | "transfer" | "card";
  voidReason: string | null;
};

export type BarberReport = {
  memberId: string;
  name: string;
  from: string;
  to: string;
  days: number;
  totals: BarberTotals;
  previous: BarberTotals;
  byDay: { day: string; cuts: number; commission: number; tips: number }[];
  byService: { name: string; cuts: number; charged: number; commission: number }[];
  appointments: { done: number; noShow: number; cancelled: number; pending: number };
  owed: { cuts: number; products: number; commission: number; tips: number; advances: number; from: string | null };
  checkouts: BarberCheckout[];
  payouts: PayoutRow[];
};

type BarberTotalsRow = Omit<BarberTotals, "averageTicket" | "productUnits" | "productSales" | "productCommission">;
type BarberProductsRow = { units: number; sales: number; commission: number };

function toBarberTotals(row: BarberTotalsRow | undefined, products: BarberProductsRow | undefined): BarberTotals {
  const cuts = row?.cuts ?? 0;
  const charged = row?.charged ?? 0;
  const productCommission = products?.commission ?? 0;
  return {
    cuts,
    charged,
    commission: (row?.commission ?? 0) + productCommission,
    productUnits: products?.units ?? 0,
    productSales: products?.sales ?? 0,
    productCommission,
    tips: row?.tips ?? 0,
    averageTicket: cuts ? Math.round(charged / cuts) : 0,
    discounts: row?.discounts ?? 0,
  };
}

// Lo que hizo un barbero en un rango de días. El barbero solo puede pedir el suyo; el dueño, el de cualquier barbero.
// La seguridad por filas de Postgres también limita al barbero a sus cobros, sus citas y sus pagos.
export async function barberReport(ctx: ShopContext, memberId: string, from: string, to: string): Promise<BarberReport> {
  if (ctx.role !== "owner" && memberId !== ctx.memberId) throw new ShopError("Solo puedes ver tu propio panel.");
  if (!isUuid(memberId)) throw new ShopError("Ese barbero no existe.");
  if (!isDay(from) || !isDay(to) || from > to) throw new ShopError("Elige un rango de fechas válido.");
  const days = daysBetween(from, to);
  if (days > 366) throw new ShopError("El rango no puede pasar de un año.");
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(from, -days);

  return withShop(ctx, async (tx) => {
    const members = await tx<{ name: string }[]>`
      select display_name as name from shop_members
      where id = ${memberId}::uuid and shop_id = ${ctx.shopId}::uuid and role = 'barber'
    `;
    if (!members[0]) throw new ShopError("Ese barbero no existe.");

    const totalsQuery = (a: string, b: string) => tx<BarberTotalsRow[]>`
      select count(*)::int as cuts,
             coalesce(sum(charged), 0)::int as charged,
             coalesce(sum(commission_amount), 0)::int as commission,
             coalesce(sum(tip), 0)::int as tips,
             count(*) filter (where discount > 0)::int as discounts
      from live_checkouts
      where shop_id = ${ctx.shopId}::uuid and member_id = ${memberId}::uuid
        and business_date between ${a}::date and ${b}::date
    `;

    const productsQuery = (a: string, b: string) => tx<BarberProductsRow[]>`
      select coalesce(sum(qty), 0)::int as units, coalesce(sum(total), 0)::int as sales,
             coalesce(sum(commission_amount), 0)::int as commission
      from live_product_sales
      where shop_id = ${ctx.shopId}::uuid and member_id = ${memberId}::uuid
        and business_date between ${a}::date and ${b}::date
    `;

    const [current, previous, currentProducts, previousProducts, byDay, byService, appts, owed, checkouts, payouts] = await Promise.all([
      totalsQuery(from, to),
      totalsQuery(prevFrom, prevTo),
      productsQuery(from, to),
      productsQuery(prevFrom, prevTo),
      tx<BarberReport["byDay"]>`
        select d::date::text as day,
               (select count(*)::int from live_checkouts c
                 where c.shop_id = ${ctx.shopId}::uuid and c.member_id = ${memberId}::uuid and c.business_date = d::date) as cuts,
               ((select coalesce(sum(c.commission_amount), 0) from live_checkouts c
                 where c.shop_id = ${ctx.shopId}::uuid and c.member_id = ${memberId}::uuid and c.business_date = d::date)
                + (select coalesce(sum(p.commission_amount), 0) from live_product_sales p
                 where p.shop_id = ${ctx.shopId}::uuid and p.member_id = ${memberId}::uuid and p.business_date = d::date))::int as commission,
               (select coalesce(sum(c.tip), 0)::int from live_checkouts c
                 where c.shop_id = ${ctx.shopId}::uuid and c.member_id = ${memberId}::uuid and c.business_date = d::date) as tips
        from generate_series(${from}::date, ${to}::date, interval '1 day') d
        order by d
      `,
      tx<BarberReport["byService"]>`
        select service_name as name, count(*)::int as cuts,
               sum(charged)::int as charged, sum(commission_amount)::int as commission
        from live_service_lines
        where shop_id = ${ctx.shopId}::uuid and member_id = ${memberId}::uuid
          and business_date between ${from}::date and ${to}::date
        group by service_name
        order by sum(commission_amount) desc, service_name
      `,
      tx<{ status: string; total: number }[]>`
        select a.status, count(*)::int as total
        from appointments a join shops s on s.id = a.shop_id
        where a.shop_id = ${ctx.shopId}::uuid and a.member_id = ${memberId}::uuid
          and (a.starts_at at time zone s.timezone)::date between ${from}::date and ${to}::date
        group by a.status
      `,
      // Lo que se le debe no depende del período: todo lo cobrado que aún no se le ha pagado.
      tx<BarberReport["owed"][]>`
        with cuts as (
          select count(*)::int as cuts, coalesce(sum(commission_amount), 0)::int as commission,
                 coalesce(sum(tip), 0)::int as tips, min(business_date) as first_day
          from live_checkouts c
          where c.shop_id = ${ctx.shopId}::uuid and c.member_id = ${memberId}::uuid
            and not exists (select 1 from payout_items p where p.checkout_id = c.id)
        ), products as (
          select count(*)::int as lines, coalesce(sum(commission_amount), 0)::int as commission, min(business_date) as first_day
          from live_product_sales s
          where s.shop_id = ${ctx.shopId}::uuid and s.member_id = ${memberId}::uuid and s.commission_amount > 0
            and not exists (select 1 from payout_product_items p where p.sale_id = s.id)
        )
        select cuts.cuts, products.lines as products,
               (cuts.commission + products.commission)::int as commission, cuts.tips,
               (select coalesce(sum(a.remaining), 0)::int from live_advances a where a.member_id = ${memberId}::uuid) as advances,
               least(cuts.first_day, products.first_day)::text as "from"
        from cuts, products
      `,
      tx<BarberCheckout[]>`
        select c.id, c.business_date::text as day,
               to_char(c.completed_at at time zone s.timezone, 'HH24:MI') as time,
               c.service_name as "serviceName", c.charged, c.tip,
               c.commission_amount as commission, c.payment_method as "paymentMethod",
               v.reason as "voidReason"
        from checkouts c
        join shops s on s.id = c.shop_id
        left join checkout_voids v on v.checkout_id = c.id
        where c.shop_id = ${ctx.shopId}::uuid and c.member_id = ${memberId}::uuid
          and c.business_date between ${from}::date and ${to}::date
        order by c.completed_at desc
        limit 50
      `,
      tx<PayoutRow[]>`
        select p.id, m.display_name as "memberName", p.cuts, p.commission, p.tips, p.advance_deducted as "advanceDeducted",
               p.covers_from::text as "from", p.covers_until::text as "to",
               to_char(p.created_at at time zone s.timezone, 'YYYY-MM-DD HH24:MI') as "paidAt"
        from payouts p
        join shop_members m on m.id = p.member_id
        join shops s on s.id = p.shop_id
        where p.shop_id = ${ctx.shopId}::uuid and p.member_id = ${memberId}::uuid
        order by p.created_at desc
        limit 10
      `,
    ]);
    const count = (status: string) => appts.find((row) => row.status === status)?.total ?? 0;

    return {
      memberId,
      name: members[0].name,
      from,
      to,
      days,
      totals: toBarberTotals(current[0], currentProducts[0]),
      previous: toBarberTotals(previous[0], previousProducts[0]),
      byDay,
      byService,
      appointments: { done: count("done"), noShow: count("no_show"), cancelled: count("cancelled"), pending: count("booked") },
      owed: owed[0] ?? { cuts: 0, products: 0, commission: 0, tips: 0, advances: 0, from: null },
      checkouts,
      payouts,
    };
  });
}
