// Pruebas unitarias de las funciones que no tocan la base: validaciones, fechas, claves y mensajes.
import assert from "node:assert/strict";
import test from "node:test";
import { addDays, cleanPhone, dayLabel, isDay, isUuid, slugify, timeLabel } from "./agenda.ts";
import { adminEmails, isAdminEmail, maskEmail } from "./codes.ts";
import { ShopError, messageFromDatabase } from "./errors.ts";
import { formatCop, readPesos } from "./money.ts";
import { hashPassword, verifyPassword } from "./password.ts";
import { resolvePeriod } from "./periods.ts";
import { newToken, tokenHash } from "./token.ts";
import { MAX_PASSWORD, checkCommission, checkDuration, checkPassword, cleanEmail, cleanName } from "./validation.ts";

test("cleanName recorta espacios y exige un texto corto", () => {
  assert.equal(cleanName("  Imperial  ", "el nombre"), "Imperial");
  assert.throws(() => cleanName("   ", "tu nombre"), /Escribe tu nombre/);
  assert.throws(() => cleanName("x".repeat(81), "el nombre"), /El nombre es demasiado largo/);
});

test("cleanEmail deja el correo en minúsculas y rechaza los mal escritos", () => {
  assert.equal(cleanEmail("  Ana@Correo.COM "), "ana@correo.com");
  for (const bad of ["", "ana", "ana@correo", "ana @correo.com", `${"a".repeat(250)}@b.co`]) {
    assert.throws(() => cleanEmail(bad), /correo válido/, bad);
  }
});

test("contraseña, comisión y duración respetan sus límites", () => {
  checkPassword("12345678");
  assert.throws(() => checkPassword("1234567"), /al menos 8/);
  assert.throws(() => checkPassword("x".repeat(MAX_PASSWORD + 1)), /no puede pasar/);
  for (const ok of [0, 50, 100]) checkCommission(ok);
  for (const bad of [-1, 101, 10.5, Number.NaN]) assert.throws(() => checkCommission(bad), /entre 0 y 100/, String(bad));
  for (const ok of [1, 480]) checkDuration(ok);
  for (const bad of [0, 481, 1.5, Number.NaN]) assert.throws(() => checkDuration(bad), /entre 1 y 480/, String(bad));
});

test("cleanPhone antepone 57 a un celular colombiano", () => {
  assert.equal(cleanPhone("300 123-4567"), "573001234567");
  assert.equal(cleanPhone("+57 300 123 4567"), "573001234567");
  assert.equal(cleanPhone("6012345678"), "6012345678");
  assert.throws(() => cleanPhone("123"), /WhatsApp válido/);
  assert.throws(() => cleanPhone("sin número"), /WhatsApp válido/);
});

test("slugify arma la dirección de la página de reservas", () => {
  assert.equal(slugify("Barbería El Ñato 2"), "barberia-el-nato-2");
  assert.equal(slugify("ab"), "barberia-ab");
  assert.equal(slugify("💈"), "barberia-nueva");
  assert.ok(slugify("x".repeat(90)).length <= 50);
});

test("isDay solo acepta fechas que existen", () => {
  assert.ok(isDay("2026-12-31"));
  assert.ok(isDay("2028-02-29"));
  for (const bad of ["2026-02-29", "2026-02-31", "2026-04-31", "2026-13-01", "2026-00-10", "26-1-1", "hoy", ""]) {
    assert.equal(isDay(bad), false, bad);
  }
});

test("fechas y horas en la zona de la barbería", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(timeLabel("2026-12-14T15:05:00Z", "America/Bogota"), "10:05");
  assert.match(dayLabel("2026-12-14"), /^Lunes/);
});

test("resolvePeriod calcula cada filtro de los reportes", () => {
  const today = "2026-12-14"; // lunes
  const range = (p: string) => {
    const r = resolvePeriod(today, { p });
    return [r.from, r.to];
  };
  assert.deepEqual(range("hoy"), ["2026-12-14", "2026-12-14"]);
  assert.deepEqual(range("ayer"), ["2026-12-13", "2026-12-13"]);
  assert.deepEqual(range("semana"), ["2026-12-14", "2026-12-14"]);
  assert.deepEqual(range("mes"), ["2026-12-01", "2026-12-14"]);
  assert.deepEqual(range("mes-pasado"), ["2026-11-01", "2026-11-30"]);
  assert.equal(resolvePeriod(today, { p: "cualquiera" }).key, "hoy");
  assert.deepEqual(resolvePeriod(today, { p: "rango", desde: "2026-01-01", hasta: "2026-01-31" }), {
    key: "rango",
    from: "2026-01-01",
    to: "2026-01-31",
  });
  assert.match(resolvePeriod(today, { p: "rango" }).error ?? "", /las dos fechas/);
  assert.match(resolvePeriod(today, { p: "rango", desde: "2026-02-31", hasta: "2026-03-05" }).error ?? "", /las dos fechas/);
  assert.match(resolvePeriod(today, { p: "rango", desde: "2026-02-02", hasta: "2026-02-01" }).error ?? "", /va antes/);
  assert.match(resolvePeriod(today, { p: "rango", desde: "2024-01-01", hasta: "2026-01-01" }).error ?? "", /pasar de un año/);
});

test("los pesos se leen y se muestran sin decimales", () => {
  assert.equal(readPesos("25000"), 25000);
  assert.match(formatCop(1_250_000), /^\$\s?1\.250\.000$/);
});

test("la contraseña se guarda cifrada y se puede comprobar", async () => {
  const stored = await hashPassword("clave-segura");
  assert.ok(!stored.includes("clave-segura"));
  assert.notEqual(stored, await hashPassword("clave-segura"), "cada cifrado usa una sal distinta");
  assert.equal(await verifyPassword("clave-segura", stored), true);
  assert.equal(await verifyPassword("otra-clave", stored), false);
  assert.equal(await verifyPassword("clave-segura", "texto-raro"), false);
});

test("los tokens de sesión no se repiten y se guardan como resumen", () => {
  process.env.SESSION_SECRET ||= "secreto-de-prueba";
  const token = newToken();
  assert.notEqual(token, newToken());
  assert.match(tokenHash(token), /^[0-9a-f]{64}$/);
  assert.equal(tokenHash(token), tokenHash(token));
  assert.ok(isUuid(crypto.randomUUID()));
  assert.equal(isUuid("1; drop table"), false);
});

test("correo de administrador: lista y enmascarado", () => {
  const saved = process.env.ADMIN_EMAILS;
  try {
    process.env.ADMIN_EMAILS = " Jefe@Uno.co , dos@uno.co,";
    assert.deepEqual(adminEmails(), ["jefe@uno.co", "dos@uno.co"]);
    assert.ok(isAdminEmail("JEFE@uno.co"));
    assert.equal(isAdminEmail("otro@uno.co"), false);
    assert.equal(maskEmail("soporte@uno.co"), "so*****@uno.co");
  } finally {
    if (saved === undefined) delete process.env.ADMIN_EMAILS;
    else process.env.ADMIN_EMAILS = saved;
  }
});

test("los errores de la base salen como frases en español", () => {
  assert.match(messageFromDatabase(new Error("product_not_for_sale")) ?? "", /insumo/);
  assert.match(messageFromDatabase(Object.assign(new Error("duplicate key users_email_key"), { code: "23505" })) ?? "", /ya está registrado/);
  assert.match(messageFromDatabase({ code: "23P01" }) ?? "", /se acaba de ocupar/);
  assert.equal(messageFromDatabase(new Error("algo inesperado")), null);
  assert.equal(new ShopError("x").name, "ShopError");
});

test("el diagnóstico del correo no muestra la clave ni el correo completo", async () => {
  const { smtpDiagnostic } = await import("./mail.ts");
  const clave = "abcdefghijklmnop";
  const bien = smtpDiagnostic("lanxtechnology@gmail.com", clave);
  assert.match(bien, /la\*\*\*@gmail\.com/);
  assert.match(bien, /16 caracteres, 0 que no son letras minúsculas; tiene la forma/);
  assert.ok(!bien.includes(clave) && !bien.includes("lanxtechnology"));
  const mal = smtpDiagnostic("lanxtechnology@gmail.com", "Clave Con Espacios!");
  assert.match(mal, /NO son 16 letras minúsculas/);
  assert.ok(!mal.includes("Clave Con Espacios"));
});
