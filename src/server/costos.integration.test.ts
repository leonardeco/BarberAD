import assert from "node:assert/strict";
import test from "node:test";

process.env.PG_DATABASE = "barberad_test";

test("costos fijos: arriendo y servicios solo del dueño, repartidos por días en los reportes", async () => {
  const { ensureLocalPostgres } = await import("./local-postgres.ts");
  const { migrate } = await import("./migrate.ts");
  await ensureLocalPostgres();
  await migrate("barberad_test", { fresh: true });

  const auth = await import("./auth.ts");
  const expenses = await import("./expenses.ts");
  const reports = await import("./reports.ts");
  const { addDays, shopToday } = await import("./agenda.ts");
  const { appDb } = await import("./db.ts");

  const owner = await auth.createOwnerAccount({ email: "d@c.local", password: "clave-segura", ownerName: "Ana", shopName: "Navaja" });
  const other = await auth.createOwnerAccount({ email: "o@c.local", password: "clave-segura", ownerName: "Otro", shopName: "Otra" });
  await auth.addBarberAccount(owner, { email: "c@c.local", password: "clave-segura", displayName: "Camilo", commissionPercent: 50 });
  const [row] = await appDb()<{ id: string }[]>`select user_id as id from app_find_user_by_email('c@c.local')`;
  const camilo = (await auth.contextForUser(row.id))!;

  assert.deepEqual((await expenses.listOutflows(owner)).fixed, { rent: 0, utilities: 0 }, "al empezar no hay costos fijos");

  await assert.rejects(() => expenses.saveFixedCosts(camilo, { rent: 1, utilities: 1 }), /Solo el dueño/);
  await assert.rejects(() => expenses.saveFixedCosts(owner, { rent: -1, utilities: 0 }), /entre 0 y/);
  await assert.rejects(() => expenses.saveFixedCosts(owner, { rent: 1.5, utilities: 0 }), /entero de pesos/);
  await assert.rejects(() => expenses.saveFixedCosts(owner, { rent: 0, utilities: Number.NaN }), /entero de pesos/);
  await assert.rejects(() => expenses.saveFixedCosts(owner, { rent: 100_000_001, utilities: 0 }), /entre 0 y/);
  await assert.rejects(() => expenses.listOutflows(camilo), /Solo el dueño/);

  await expenses.saveFixedCosts(owner, { rent: 1_000_000, utilities: 200_000 });
  await expenses.saveFixedCosts(owner, { rent: 1_000_000, utilities: 300_000 });
  assert.deepEqual((await expenses.listOutflows(owner)).fixed, { rent: 1_000_000, utilities: 300_000 }, "guardar de nuevo cambia el valor");
  assert.deepEqual((await expenses.listOutflows(other)).fixed, { rent: 0, utilities: 0 }, "cada barbería, lo suyo");

  // Un mes completo suma justo lo del mes, sin perder pesos por redondear cada día.
  const today = await shopToday(owner);
  const first = `${today.slice(0, 8)}01`;
  const last = addDays(`${addMonth(today)}-01`, -1);
  const month = (await reports.shopReport(owner, first, last)).totals;
  assert.equal(month.fixedCosts, 1_300_000);
  assert.equal(month.expenses, 1_300_000, "los costos fijos cuentan como gasto");
  assert.equal(month.netProfit, month.shopProfit - 1_300_000);

  // Un solo día vale lo del mes entre los días de ese mes.
  const days = Number(last.slice(8));
  const oneDay = (await reports.shopReport(owner, today, today)).totals;
  assert.equal(oneDay.fixedCosts, Math.round(1_300_000 / days));

  // Se suma a lo anotado a mano.
  await expenses.createExpense(owner, { category: "otro", description: "papelería", amount: 5000 });
  assert.equal((await reports.shopReport(owner, first, last)).totals.expenses, 1_305_000);
  assert.equal((await reports.shopReport(owner, first, last)).totals.fixedCosts, 1_300_000);

  // Un rango que cruza dos meses reparte cada día según su mes.
  const crossFrom = addDays(`${addMonth(today)}-01`, -2);
  const crossTo = addDays(`${addMonth(today)}-01`, 1);
  const cross = (await reports.shopReport(owner, crossFrom, crossTo)).totals.fixedCosts;
  const nextDays = Number(addDays(`${addMonth(addMonth(today))}-01`, -1).slice(8));
  assert.equal(cross, Math.round((2 * 1_300_000) / days + (2 * 1_300_000) / nextDays));

  // Otra barbería no ve ni paga lo de esta.
  assert.equal((await reports.shopReport(other, first, last)).totals.fixedCosts, 0);

  // Sin costos fijos, todo sigue igual.
  await expenses.saveFixedCosts(owner, { rent: 0, utilities: 0 });
  assert.equal((await reports.shopReport(owner, first, last)).totals.fixedCosts, 0);
});

// "2026-12-14" → "2027-01"
function addMonth(day: string) {
  const [year, month] = day.split("-").map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
}
