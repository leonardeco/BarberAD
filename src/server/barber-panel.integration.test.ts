import assert from "node:assert/strict";
import test from "node:test";

process.env.PG_DATABASE = "barberad_test";

test("panel del barbero: sus números por período, solo los suyos, y lo que le deben", async () => {
  const { ensureLocalPostgres } = await import("./local-postgres.ts");
  const { adminUrl } = await import("./database-url.ts");
  const { migrate } = await import("./migrate.ts");
  await ensureLocalPostgres();
  await migrate("barberad_test", { fresh: true });

  const auth = await import("./auth.ts");
  const shop = await import("./shop.ts");
  const reports = await import("./reports.ts");
  const { addDays, shopToday } = await import("./agenda.ts");
  const { appDb } = await import("./db.ts");

  const owner = await auth.createOwnerAccount({ email: "d@p.local", password: "clave-segura", ownerName: "Ana", shopName: "Navaja" });
  const other = await auth.createOwnerAccount({ email: "o@p.local", password: "clave-segura", ownerName: "Otro", shopName: "Otra" });
  const barber = async (email: string, name: string, pct: number) => {
    await auth.addBarberAccount(owner, { email, password: "clave-segura", displayName: name, commissionPercent: pct });
    const [row] = await appDb()<{ id: string }[]>`select user_id as id from app_find_user_by_email(${email})`;
    return (await auth.contextForUser(row.id))!;
  };
  const camilo = await barber("c@p.local", "Camilo", 50);
  const diego = await barber("x@p.local", "Diego", 40);
  await shop.createService(owner, { name: "Corte", durationMin: 30, listPrice: 20000 });
  const [service] = await shop.listServices(owner, true);
  const charge = (ctx: typeof camilo, tip: number) =>
    shop.completeCheckout(ctx, { serviceId: service.id, amount: 20000, reason: "", tip, paymentMethod: "cash", clientKey: crypto.randomUUID() });

  await charge(camilo, 2000);
  const voided = await charge(camilo, 0);
  await charge(diego, 1000);
  await shop.voidCheckout(owner, voided.id, "se cobró dos veces");

  const today = await shopToday(owner);
  const threeDaysAgo = addDays(today, -3);
  const postgres = (await import("postgres")).default;
  const admin = postgres(adminUrl("barberad_test"), { max: 1 });
  try {
    await admin`
      insert into checkouts (shop_id, member_id, service_id, service_name, business_date, list_price, extras, discount,
                             charged, tip, currency, payment_method, commission_percent, commission_amount, client_key)
      values (${owner.shopId}::uuid, ${camilo.memberId}::uuid, ${service.id}::uuid, 'Corte + barba', ${threeDaysAgo}::date,
              30000, 0, 0, 30000, 0, 'COP', 'transfer', 50, 15000, ${crypto.randomUUID()}::uuid)
    `;
  } finally {
    await admin.end();
  }

  // Hoy: el cobro anulado no cuenta, pero se ve marcado.
  const day = await reports.barberReport(camilo, camilo.memberId, today, today);
  assert.equal(day.name, "Camilo");
  assert.deepEqual(
    { cuts: day.totals.cuts, charged: day.totals.charged, commission: day.totals.commission, tips: day.totals.tips },
    { cuts: 1, charged: 20000, commission: 10000, tips: 2000 },
  );
  assert.equal(day.checkouts.length, 2);
  assert.equal(day.checkouts.filter((c) => c.voidReason !== null).length, 1);
  assert.equal(day.previous.cuts, 0);

  // Varios días: suma el cobro de hace tres días y arma el día a día.
  const range = await reports.barberReport(camilo, camilo.memberId, threeDaysAgo, today);
  assert.equal(range.days, 4);
  assert.equal(range.totals.cuts, 2);
  assert.equal(range.totals.commission, 25000);
  assert.deepEqual(range.byDay.map((d) => d.commission), [15000, 0, 0, 10000]);
  assert.deepEqual(range.byService.map((s) => s.name), ["Corte + barba", "Corte"]);

  // Solo lo suyo.
  await assert.rejects(() => reports.barberReport(camilo, diego.memberId, today, today), /tu propio panel/);
  const diegoDay = await reports.barberReport(diego, diego.memberId, today, today);
  assert.equal(diegoDay.totals.cuts, 1);
  assert.equal(diegoDay.totals.commission, 8000);
  assert.ok(diegoDay.checkouts.every((c) => c.commission === 8000));

  // El dueño ve el de cualquier barbero suyo; no el suyo propio ni el de otra barbería.
  const seenByOwner = await reports.barberReport(owner, camilo.memberId, threeDaysAgo, today);
  assert.equal(seenByOwner.totals.commission, 25000);
  await assert.rejects(() => reports.barberReport(owner, owner.memberId, today, today), /no existe/);
  await assert.rejects(() => reports.barberReport(other, camilo.memberId, today, today), /no existe/);

  // Fechas.
  await assert.rejects(() => reports.barberReport(camilo, camilo.memberId, today, threeDaysAgo), /rango/);
  await assert.rejects(() => reports.barberReport(camilo, camilo.memberId, addDays(today, -400), today), /un año/);

  // Lo que le deben no depende del período, y se pone en cero al pagarle.
  assert.deepEqual(day.owed, { cuts: 2, products: 0, commission: 25000, tips: 2000, advances: 0, from: threeDaysAgo });
  await reports.payBarber(owner, camilo.memberId);
  const paid = await reports.barberReport(camilo, camilo.memberId, today, today);
  assert.equal(paid.owed.cuts, 0);
  assert.equal(paid.owed.commission + paid.owed.tips, 0);
  assert.equal(paid.payouts.length, 1);
  assert.equal(paid.payouts[0].commission + paid.payouts[0].tips, 27000);
  assert.equal((await reports.barberReport(diego, diego.memberId, today, today)).payouts.length, 0);
});
