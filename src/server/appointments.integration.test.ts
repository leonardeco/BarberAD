import assert from "node:assert/strict";
import test from "node:test";

process.env.PG_DATABASE = "barberad_test";

test("agendar sin servicio, cliente ni WhatsApp, y cobrar eligiendo el servicio", async () => {
  const { ensureLocalPostgres } = await import("./local-postgres.ts");
  const { migrate } = await import("./migrate.ts");
  await ensureLocalPostgres();
  await migrate("barberad_test", { fresh: true });

  const auth = await import("./auth.ts");
  const shop = await import("./shop.ts");
  const agenda = await import("./agenda.ts");
  const owner = await auth.createOwnerAccount({
    email: "dueno-citas@barberad.local",
    password: "clave-segura",
    ownerName: "Ana",
    shopName: "Imperial",
    takesAppointments: true,
  });
  const day = agenda.addDays(await agenda.shopToday(owner), 1);
  const add = (time: string, clientName: string, phone: string, serviceId = "") =>
    agenda.createStaffAppointment(owner, { memberId: owner.memberId, serviceId, day, time, clientName, phone });

  await add("09:00", "", "");
  await add("10:00", "Pedro", "");
  await add("11:00", "", "3001112233");
  await add("12:00", "Luis", "3001112233");
  await add("13:00", "  ", "3001112233");
  await assert.rejects(() => add("14:00", "", "12"), /WhatsApp válido/);

  const list = (await agenda.dayAgenda(owner, day)).appointments;
  assert.deepEqual(
    list.map((item) => [item.clientName, item.clientPhone]),
    [
      ["Sin nombre", ""],
      ["Pedro", ""],
      ["Luis", "573001112233"],
      ["Luis", "573001112233"],
      ["Luis", "573001112233"],
    ],
  );
  assert.equal(list[0].serviceId, null);
  assert.equal(new Date(list[0].endsAt).getTime() - new Date(list[0].startsAt).getTime(), 30 * 60_000);

  await shop.createService(owner, { name: "Corte", durationMin: 30, listPrice: 20000 });
  const [service] = await shop.listServices(owner, true);
  assert.equal((await agenda.appointmentForCheckout(owner, list[0].id))?.serviceId, null);
  const charge = (serviceId: string) =>
    shop.completeCheckout(owner, {
      serviceId,
      amount: 20000,
      reason: "",
      tip: 0,
      paymentMethod: "cash",
      clientKey: crypto.randomUUID(),
      appointmentId: list[0].id,
    });
  await assert.rejects(() => charge(crypto.randomUUID()), /no está disponible/);
  const receipt = await charge(service.id);
  assert.equal(receipt.serviceName, "Corte");
  const done = (await agenda.dayAgenda(owner, day)).appointments[0];
  assert.equal(done.status, "done");
  assert.equal(done.serviceName, "Corte");
});
