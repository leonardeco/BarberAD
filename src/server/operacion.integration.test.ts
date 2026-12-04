import assert from "node:assert/strict";
import test from "node:test";

process.env.PG_DATABASE = "barberad_test";

test("operación diaria: varios servicios, turnos sin cita, bloqueos, reprogramar, gastos y vales", async () => {
  const { ensureLocalPostgres } = await import("./local-postgres.ts");
  const { adminUrl } = await import("./database-url.ts");
  const { migrate } = await import("./migrate.ts");
  await ensureLocalPostgres();
  await migrate("barberad_test", { fresh: true });

  const auth = await import("./auth.ts");
  const shop = await import("./shop.ts");
  const agenda = await import("./agenda.ts");
  const walkins = await import("./walkins.ts");
  const expenses = await import("./expenses.ts");
  const reports = await import("./reports.ts");
  const { withShop, appDb } = await import("./db.ts");
  const postgres = (await import("postgres")).default;
  const admin = postgres(adminUrl("barberad_test"), { max: 1, onnotice: () => undefined });

  try {
    const owner = await auth.createOwnerAccount({ email: "d@o.local", password: "clave-segura", ownerName: "Ana", shopName: "Navaja" });
    const other = await auth.createOwnerAccount({ email: "x@o.local", password: "clave-segura", ownerName: "Otro", shopName: "Otra" });
    const barber = async (email: string, name: string, pct: number) => {
      await auth.addBarberAccount(owner, { email, password: "clave-segura", displayName: name, commissionPercent: pct });
      const [row] = await appDb()<{ id: string }[]>`select user_id as id from app_find_user_by_email(${email})`;
      return (await auth.contextForUser(row.id))!;
    };
    const camilo = await barber("c@o.local", "Camilo", 50);
    const diego = await barber("g@o.local", "Diego", 40);
    await shop.createService(owner, { name: "Corte", durationMin: 30, listPrice: 20000 });
    await shop.createService(owner, { name: "Cejas", durationMin: 15, listPrice: 10000, commissionPercent: 30 });
    const services = await shop.listServices(owner, true);
    const cut = services.find((s) => s.name === "Corte")!;
    const brows = services.find((s) => s.name === "Cejas")!;
    const day = await agenda.shopToday(owner);

    // ---- Varios servicios en un cobro ----
    const key = crypto.randomUUID();
    const both = () =>
      shop.completeCheckout(camilo, {
        serviceId: cut.id, extraServiceIds: [brows.id], amount: 30000, reason: "", tip: 0, paymentMethod: "cash", clientKey: key,
      });
    const receipt = await both();
    // Corte al 50% (del barbero) y cejas al 30% (del servicio).
    assert.deepEqual(
      { name: receipt.serviceName, charged: receipt.charged, commission: receipt.commissionAmount },
      { name: "Corte + Cejas", charged: 30000, commission: 10000 + 3000 },
    );
    assert.equal((await both()).id, receipt.id, "reintentar no cobra dos veces");
    await assert.rejects(
      () => shop.completeCheckout(camilo, { serviceId: cut.id, extraServiceIds: [cut.id], amount: 40000, reason: "", tip: 0, paymentMethod: "cash", clientKey: crypto.randomUUID() }),
      /ya está en el cobro/,
    );
    // Con descuento se reparte en proporción.
    const discounted = await shop.completeCheckout(camilo, {
      serviceId: cut.id, extraServiceIds: [brows.id], amount: 25000, reason: "amigo", tip: 0, paymentMethod: "transfer", clientKey: crypto.randomUUID(),
    });
    assert.equal(discounted.commissionAmount, Math.floor(16666 * 0.5) + Math.floor(8334 * 0.3));
    const report = await reports.shopReport(owner, day, day);
    assert.equal(report.totals.cuts, 2);
    assert.deepEqual(report.byService.map((r) => [r.name, r.cuts, r.charged]), [["Corte", 2, 36666], ["Cejas", 2, 18334]]);
    assert.equal(report.byService.reduce((sum, r) => sum + r.charged, 0), report.totals.charged);
    const panel = await reports.barberReport(camilo, camilo.memberId, day, day);
    assert.equal(panel.byService.reduce((sum, r) => sum + r.commission, 0), panel.totals.commission);
    // Las líneas no se pueden agregar ni cambiar después.
    await assert.rejects(() => admin`update checkout_lines set charged = 0`);
    await assert.rejects(() =>
      withShop(camilo, (tx) => tx`
        insert into checkout_lines (shop_id, checkout_id, position, service_id, service_name, list_price, charged, commission_percent, commission_amount)
        values (${owner.shopId}::uuid, ${receipt.id}::uuid, 9, ${cut.id}::uuid, 'extra', 1000, 1000, 100, 1000)
      `),
    );
    const [seen] = await withShop(diego, (tx) => tx<{ n: number }[]>`select count(*)::int as n from checkout_lines`);
    assert.equal(seen.n, 0, "un barbero no ve las líneas de otro");

    // ---- Turnos sin cita ----
    await walkins.addWalkIn(camilo, { clientName: "Pedro", serviceId: cut.id, memberId: "" });
    await assert.rejects(() => walkins.addWalkIn(camilo, { clientName: "", serviceId: "", memberId: diego.memberId }), /Solo el dueño/);
    assert.equal((await walkins.listWalkIns(other)).length, 0);
    const [turn] = await walkins.listWalkIns(owner);
    await walkins.moveWalkIn(camilo, turn.id, "take");
    await assert.rejects(() => walkins.moveWalkIn(diego, turn.id, "left"), /ya cambió/);
    await assert.rejects(
      () => shop.completeCheckout(diego, { serviceId: cut.id, amount: 20000, reason: "", tip: 0, paymentMethod: "cash", clientKey: crypto.randomUUID(), walkInId: turn.id }),
      /otro barbero/,
    );
    // Lo cobra el dueño, pero queda a nombre de quien atendió.
    const fromQueue = await shop.completeCheckout(owner, {
      serviceId: cut.id, amount: 20000, reason: "", tip: 0, paymentMethod: "cash", clientKey: crypto.randomUUID(), walkInId: turn.id,
    });
    assert.equal(fromQueue.commissionAmount, 10000);
    assert.equal((await walkins.listWalkIns(owner)).length, 0);
    await assert.rejects(
      () => shop.completeCheckout(camilo, { serviceId: cut.id, amount: 20000, reason: "", tip: 0, paymentMethod: "cash", clientKey: crypto.randomUUID(), walkInId: turn.id }),
      /ya se cobró/,
    );
    await shop.voidCheckout(owner, fromQueue.id, "error");
    assert.deepEqual((await walkins.listWalkIns(owner)).map((w) => w.status), ["attending"]);
    await walkins.moveWalkIn(camilo, turn.id, "release");
    await walkins.moveWalkIn(diego, turn.id, "left");
    assert.equal((await walkins.listWalkIns(owner)).length, 0);

    // ---- Bloqueos y reprogramar ----
    // Un lunes dentro de unos días: hay horario de 9 a 19.
    let target = agenda.addDays(day, 7);
    while (new Date(`${target}T12:00:00Z`).getUTCDay() !== 1) target = agenda.addDays(target, 1);
    const slots = () => agenda.freeSlots({ shopId: owner.shopId, timezone: owner.timezone, serviceId: cut.id, memberId: camilo.memberId, day: target });
    assert.ok((await slots()).some((s) => s.time === "12:00"));
    await agenda.blockTime(camilo, { memberId: camilo.memberId, day: target, allDay: false, from: "12:00", to: "13:00", reason: "almuerzo" });
    assert.equal((await slots()).some((s) => s.time >= "11:45" && s.time < "13:00"), false);
    assert.ok((await slots()).some((s) => s.time === "13:00"));
    await assert.rejects(
      () => agenda.createStaffAppointment(camilo, { memberId: camilo.memberId, serviceId: cut.id, day: target, time: "12:30", clientName: "", phone: "" }),
      /bloqueada/,
    );
    await assert.rejects(() => agenda.blockTime(diego, { memberId: camilo.memberId, day: target, allDay: true, reason: "" }), /tu propia agenda/);
    await agenda.createStaffAppointment(camilo, { memberId: camilo.memberId, serviceId: cut.id, day: target, time: "15:00", clientName: "Luis", phone: "" });
    await assert.rejects(() => agenda.blockTime(owner, { memberId: camilo.memberId, day: target, allDay: true, reason: "" }), /Hay citas/);
    const appointment = (await agenda.dayAgenda(camilo, target)).appointments[0];
    await agenda.moveAppointment(camilo, appointment.id, "confirm");
    await assert.rejects(() => agenda.rescheduleAppointment(camilo, { appointmentId: appointment.id, day: target, time: "12:15" }), /bloqueada/);
    await assert.rejects(() => agenda.rescheduleAppointment(diego, { appointmentId: appointment.id, day: target, time: "16:00" }), /no se puede reprogramar/);
    await assert.rejects(
      () => agenda.rescheduleAppointment(camilo, { appointmentId: appointment.id, day: target, time: "16:00", memberId: diego.memberId }),
      /Solo el dueño/,
    );
    await agenda.rescheduleAppointment(camilo, { appointmentId: appointment.id, day: target, time: "16:00" });
    let moved = (await agenda.dayAgenda(camilo, target)).appointments[0];
    assert.deepEqual(
      [agenda.timeLabel(moved.startsAt, owner.timezone), agenda.timeLabel(moved.endsAt, owner.timezone), moved.confirmed],
      ["16:00", "16:30", false],
    );
    await agenda.rescheduleAppointment(owner, { appointmentId: appointment.id, day: target, time: "12:00", memberId: diego.memberId });
    moved = (await agenda.dayAgenda(owner, target)).appointments[0];
    assert.equal(moved.memberId, diego.memberId);
    const [block] = (await agenda.dayAgenda(camilo, target)).blocks;
    assert.equal(block.allDay, false);
    await assert.rejects(() => agenda.removeBlock(diego, block.id), /no existe/);
    await agenda.removeBlock(camilo, block.id);
    assert.ok((await slots()).some((s) => s.time === "12:00"));
    await agenda.blockTime(owner, { memberId: camilo.memberId, day: target, untilDay: agenda.addDays(target, 2), allDay: true, reason: "viaje" });
    assert.equal((await slots()).length, 0);
    assert.equal((await agenda.dayAgenda(owner, agenda.addDays(target, 1))).blocks[0].allDay, true);

    // ---- Gastos y vales (Pro) ----
    const rent = { category: "arriendo", description: "diciembre", amount: 5000 };
    await assert.rejects(() => expenses.createExpense(owner, rent), /plan Pro/);
    await admin`update shops set plan_until = now() + interval '30 days' where id = ${owner.shopId}::uuid`;
    await assert.rejects(() => expenses.createExpense(camilo, rent), /Solo el dueño/);
    await assert.rejects(() => expenses.createExpense(owner, { ...rent, amount: 0 }), /entero de pesos/);
    await assert.rejects(() => expenses.createExpense(owner, { ...rent, day: agenda.addDays(day, 1) }), /no puede ser después de hoy/);
    await expenses.createExpense(owner, rent);
    await expenses.createExpense(owner, { ...rent, category: "servicios", amount: 7000 });
    // Un vale más grande que lo que se le debe a Camilo (13.000 + 10.832 de comisión).
    await expenses.createAdvance(owner, { memberId: camilo.memberId, amount: 40000, note: "" });
    assert.equal((await reports.shopReport(owner, day, day)).totals.expenses, 12000);
    const totals = (await reports.shopReport(owner, day, day)).totals;
    assert.equal(totals.netProfit, totals.shopProfit - 12000, "los vales no son gasto");

    const [spent] = (await expenses.listOutflows(owner)).expenses.filter((e) => e.amount === 7000);
    await expenses.voidOutflow(owner, "expense", spent.id, "repetido");
    await assert.rejects(() => expenses.voidOutflow(owner, "expense", spent.id, "otra vez"), /ya estaba anulado/);
    assert.equal((await reports.shopReport(owner, day, day)).totals.expenses, 5000);
    await assert.rejects(() => admin`delete from expenses`);

    // El barbero ve sus vales; ni los de otro ni los gastos.
    const [mine] = await withShop(camilo, (tx) => tx<{ a: number; e: number }[]>`
      select (select count(*)::int from live_advances) as a, (select count(*)::int from expenses) as e
    `);
    assert.deepEqual([mine.a, mine.e], [1, 0]);
    const [theirs] = await withShop(diego, (tx) => tx<{ a: number }[]>`select count(*)::int as a from advances`);
    assert.equal(theirs.a, 0);

    const commission = 13000 + discounted.commissionAmount;
    const pending = (await reports.pendingPayouts(owner)).find((p) => p.memberId === camilo.memberId)!;
    assert.deepEqual([pending.commission, pending.advances], [commission, 40000]);
    const first = await reports.payBarber(owner, camilo.memberId);
    assert.deepEqual([first.advances, first.total], [commission, 0]);
    const owed = (await reports.barberReport(camilo, camilo.memberId, day, day)).owed;
    assert.equal(owed.advances, 40000 - commission);
    const [advance] = (await expenses.listOutflows(owner)).advances;
    await assert.rejects(() => expenses.voidOutflow(owner, "advance", advance.id, "x"), /ya se descontó/);

    // Lo que faltó se descuenta en la siguiente.
    for (let i = 0; i < 2; i++) {
      await shop.completeCheckout(camilo, { serviceId: cut.id, amount: 20000, reason: "", tip: 3000, paymentMethod: "cash", clientKey: crypto.randomUUID() });
    }
    const second = await reports.payBarber(owner, camilo.memberId);
    assert.deepEqual([second.advances, second.total], [40000 - commission, 26000 - (40000 - commission)]);
    assert.equal((await reports.pendingPayouts(owner)).find((p) => p.memberId === camilo.memberId)!.advances, 0);
    const history = await reports.payoutHistory(owner, camilo.memberId);
    assert.equal(history.reduce((sum, row) => sum + row.advanceDeducted, 0), 40000);

    // ---- Reactivar un barbero ----
    const login = async () => auth.contextForUser(diego.userId);
    await shop.deactivateMember(owner, diego.memberId);
    assert.equal(await login(), null, "desactivado no entra");
    await assert.rejects(() => shop.reactivateMember(camilo, diego.memberId), /Solo el dueño/);
    await assert.rejects(() => shop.reactivateMember(other, diego.memberId), /no existe/);
    await shop.reactivateMember(owner, diego.memberId);
    assert.equal((await login())?.memberId, diego.memberId);
    await auth.authenticate("g@o.local", "clave-segura");
    // En el plan Gratis no pasan de 2 barberos activos, tampoco reactivando.
    await shop.deactivateMember(owner, diego.memberId);
    await barber("t@o.local", "Teo", 50);
    await admin`update shops set plan_until = now() - interval '1 day' where id = ${owner.shopId}::uuid`;
    await assert.rejects(() => shop.reactivateMember(owner, diego.memberId), /hasta 2 barberos/);
    assert.equal(await login(), null);
  } finally {
    await admin.end();
  }
});
