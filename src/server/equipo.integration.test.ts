import assert from "node:assert/strict";
import test from "node:test";

process.env.PG_DATABASE = "barberad_test";

test("equipo: el dueño cambia nombre, correo, comisión y foto de un barbero, y lo finaliza sin perder el historial", async () => {
  const { ensureLocalPostgres } = await import("./local-postgres.ts");
  const { adminUrl } = await import("./database-url.ts");
  const { migrate } = await import("./migrate.ts");
  await ensureLocalPostgres();
  await migrate("barberad_test", { fresh: true });

  const auth = await import("./auth.ts");
  const shop = await import("./shop.ts");
  const photos = await import("./photos.ts");
  const reports = await import("./reports.ts");
  const { appDb } = await import("./db.ts");
  const { shopToday } = await import("./agenda.ts");
  const postgres = (await import("postgres")).default;
  const admin = postgres(adminUrl("barberad_test"), { max: 1, onnotice: () => undefined });

  const owner = await auth.createOwnerAccount({ email: "d@e.local", password: "clave-segura", ownerName: "Ana", shopName: "Navaja" });
  const other = await auth.createOwnerAccount({ email: "o@e.local", password: "clave-segura", ownerName: "Otro", shopName: "Otra" });
  await auth.addBarberAccount(owner, { email: "c@e.local", password: "clave-segura", displayName: "Camilo", commissionPercent: 50 });
  await auth.addBarberAccount(owner, { email: "j@e.local", password: "clave-segura", displayName: "Julián", commissionPercent: 40 });
  const idOf = async (email: string) => {
    const [row] = await appDb()<{ id: string }[]>`select user_id as id from app_find_user_by_email(${email})`;
    return row.id;
  };
  const camilo = (await auth.contextForUser(await idOf("c@e.local")))!;
  const julian = (await auth.contextForUser(await idOf("j@e.local")))!;

  // ----- Nombre -----
  await assert.rejects(() => shop.renameMember(camilo, julian.memberId, "Otro nombre"), /Solo el dueño/);
  await assert.rejects(() => shop.renameMember(owner, camilo.memberId, "   "), /Escribe el nombre/);
  await assert.rejects(() => shop.renameMember(owner, camilo.memberId, "x".repeat(81)), /demasiado largo/);
  await assert.rejects(() => shop.renameMember(other, camilo.memberId, "Intruso"), /no existe/, "otra barbería no puede");
  await assert.rejects(() => shop.renameMember(owner, owner.memberId, "Ana María"), /no existe/, "el nombre del dueño se cambia desde Mi cuenta, no aquí");
  await shop.renameMember(owner, camilo.memberId, "  Camilo Rojas ");
  const names = (await shop.listMembers(owner)).map((member) => member.display_name);
  assert.ok(names.includes("Camilo Rojas") && !names.includes("Camilo"));

  // ----- Correo -----
  await assert.rejects(() => auth.changeMemberEmail(camilo, julian.memberId, "nuevo@e.local"), /Solo el dueño/);
  await assert.rejects(() => auth.changeMemberEmail(owner, camilo.memberId, "no-es-correo"), /correo válido/);
  await assert.rejects(() => auth.changeMemberEmail(owner, camilo.memberId, "j@e.local"), /ya está registrado/, "no se repite el de otro");
  await assert.rejects(() => auth.changeMemberEmail(other, camilo.memberId, "robado@e.local"), /No tienes permiso/, "otra barbería no puede");
  await assert.rejects(() => auth.changeMemberEmail(owner, owner.memberId, "mio@e.local"), /No tienes permiso/, "el del dueño no se cambia aquí");

  const session = await auth.authenticate("c@e.local", "clave-segura");
  assert.ok(session);
  const token = "token-de-camilo-" + crypto.randomUUID();
  await auth.createSession(camilo.userId, token);
  await auth.changeMemberEmail(owner, camilo.memberId, "  Camilo.Nuevo@E.local ");
  assert.equal((await auth.memberEmails(owner)).get(camilo.memberId), "camilo.nuevo@e.local");
  assert.equal((await admin`select 1 from sessions where user_id = ${camilo.userId}::uuid`).length, 0, "sus sesiones se cierran");
  await assert.rejects(() => auth.authenticate("c@e.local", "clave-segura"), /incorrectos/, "el correo viejo ya no entra");
  assert.ok(await auth.authenticate("camilo.nuevo@e.local", "clave-segura"), "el nuevo sí");

  // ----- Foto: el dueño la pone, el barbero solo la suya -----
  const jpeg = (fill: number) => {
    const bytes = new Uint8Array(400).fill(fill);
    bytes.set([0xff, 0xd8, 0xff, 0xe0]);
    return bytes;
  };
  await photos.saveMemberPhoto(owner, jpeg(4), camilo.memberId);
  assert.equal((await photos.readMemberPhoto(camilo.memberId))![10], 4, "el dueño puso la foto de Camilo");
  await photos.saveMemberPhoto(owner, jpeg(5), camilo.memberId);
  assert.equal((await photos.readMemberPhoto(camilo.memberId))![10], 5, "y la cambió");
  await assert.rejects(() => photos.saveMemberPhoto(camilo, jpeg(6), julian.memberId), /Solo el dueño/);
  await assert.rejects(() => photos.saveMemberPhoto(camilo, jpeg(6), owner.memberId), /Solo el dueño/);
  await assert.rejects(() => photos.saveMemberPhoto(owner, jpeg(6), "no-es-un-id"), /no existe/);
  await assert.rejects(() => photos.saveMemberPhoto(owner, jpeg(6), crypto.randomUUID()), /no existe/);
  await assert.rejects(() => photos.saveMemberPhoto(other, jpeg(6), camilo.memberId), /no existe/, "otra barbería no puede");
  assert.equal((await photos.readMemberPhoto(camilo.memberId))![10], 5);

  // ----- Finalizar contrato: lo que se le debe sigue pendiente y el historial queda -----
  await shop.createService(owner, { name: "Corte", durationMin: 30, listPrice: 20000 });
  const [service] = await shop.listServices(owner, true);
  await shop.completeCheckout(camilo, { serviceId: service.id, amount: 20000, reason: "", tip: 2000, paymentMethod: "cash", clientKey: crypto.randomUUID() });
  await shop.deactivateMember(owner, camilo.memberId);
  const pending = (await reports.pendingPayouts(owner)).find((row) => row.memberId === camilo.memberId)!;
  assert.equal(pending.commission, 10000, "aunque ya no trabaje, se le debe su comisión");
  assert.equal(pending.tips, 2000);
  await assert.rejects(() => auth.authenticate("camilo.nuevo@e.local", "clave-segura"), /inactivo/, "ya no puede entrar");
  assert.equal((await photos.publicPhotos(owner.shopId)).members[camilo.memberId], undefined, "su foto ya no sale en las reservas");
  await reports.payBarber(owner, camilo.memberId);
  assert.equal((await reports.pendingPayouts(owner)).some((row) => row.memberId === camilo.memberId), false, "pagado y finalizado, ya no aparece");
  const hoy = await shopToday(owner);
  assert.equal((await reports.shopReport(owner, hoy, hoy)).totals.cuts, 1, "su corte sigue en los reportes");

  // ----- Borrar de verdad: solo a quien todavía no tiene historial -----
  await auth.addBarberAccount(owner, { email: "t@e.local", password: "clave-segura", displayName: "Temporal", commissionPercent: 30 });
  const temporal = (await auth.contextForUser(await idOf("t@e.local")))!;
  await photos.saveMemberPhoto(owner, jpeg(2), temporal.memberId);
  await assert.rejects(() => shop.deleteMember(julian, temporal.memberId), /Solo el dueño/);
  await assert.rejects(() => shop.deleteMember(other, temporal.memberId), /No tienes permiso/, "otra barbería no puede");
  await assert.rejects(() => shop.deleteMember(owner, owner.memberId), /No tienes permiso/, "el dueño no se borra a sí mismo");
  await assert.rejects(() => shop.deleteMember(owner, "no-es-un-id"), /no existe/);
  await assert.rejects(() => shop.deleteMember(owner, camilo.memberId), /ya tiene cobros/, "con historial no se borra");
  assert.ok((await shop.listMembers(owner)).some((member) => member.id === camilo.memberId), "Camilo sigue ahí");
  await shop.deleteMember(owner, temporal.memberId);
  assert.ok(!(await shop.listMembers(owner)).some((member) => member.id === temporal.memberId), "Temporal ya no está");
  await assert.rejects(() => auth.authenticate("t@e.local", "clave-segura"), /incorrectos/, "su cuenta se borró");
  await auth.addBarberAccount(owner, { email: "t@e.local", password: "clave-segura", displayName: "Temporal", commissionPercent: 30 });
  await admin.end();
});
