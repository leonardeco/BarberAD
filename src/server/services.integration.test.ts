import assert from "node:assert/strict";
import test from "node:test";

process.env.PG_DATABASE = "barberad_test";

test("a deleted service leaves the menu and keeps its past checkouts", async () => {
  const { ensureLocalPostgres } = await import("./local-postgres.ts");
  const { migrate } = await import("./migrate.ts");
  await ensureLocalPostgres();
  await migrate("barberad_test", { fresh: true });

  const { createOwnerAccount } = await import("./auth.ts");
  const shop = await import("./shop.ts");
  const owner = await createOwnerAccount({
    email: "dueno-servicios@barberad.local",
    password: "clave-segura",
    ownerName: "Ana",
    shopName: "Imperial",
  });
  const other = await createOwnerAccount({
    email: "otro-dueno@barberad.local",
    password: "clave-segura",
    ownerName: "Bruno",
    shopName: "Norte",
  });

  await shop.createService(owner, { name: "Corte", durationMin: 30, listPrice: 20000 });
  const [service] = await shop.listServices(owner, true);
  const charge = () =>
    shop.completeCheckout(owner, {
      serviceId: service.id,
      amount: 20000,
      reason: "",
      tip: 0,
      paymentMethod: "cash",
      clientKey: crypto.randomUUID(),
    });
  await charge();

  await assert.rejects(() => shop.deleteService({ ...owner, role: "barber" }, service.id), /Solo el dueño/);
  await assert.rejects(() => shop.deleteService(other, service.id), /no existe/);
  await assert.rejects(() => shop.deleteService(owner, "no-es-un-id"), /no existe/);

  await shop.deleteService(owner, service.id);

  assert.deepEqual([...(await shop.listServices(owner, false))], []);
  await assert.rejects(charge, /no está disponible/);
  await assert.rejects(
    () => shop.updateService(owner, service.id, { name: "Otro", durationMin: 30, listPrice: 1000 }),
    /no existe/,
  );
  await assert.rejects(() => shop.deleteService(owner, service.id), /no existe/);
  const today = await shop.listToday(owner);
  assert.equal(today.charged, 20000);
  assert.equal(today.checkouts[0].serviceName, "Corte");
});
