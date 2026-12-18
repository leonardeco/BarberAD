// Recorrido completo: un administrador crea su barbería y usa toda la app desde el celular.
// Los pasos van en orden y comparten los datos, como un día real de trabajo.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { WOMPI_EVENTOS } from "./entorno";

test.describe.configure({ mode: "serial" });

const dueno = { nombre: "Andrés Dueño", correo: "andres@elfilo.test", clave: "clave-dueno-1", claveNueva: "clave-dueno-2" };
const camilo = { nombre: "Camilo", correo: "camilo@elfilo.test", clave: "clave-camilo-1", claveNueva: "clave-camilo-2" };
const tienda = { nombre: "Barbería El Filo", slug: "barberia-el-filo" };

const fecha = (dias: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date(Date.now() + dias * 86_400_000));
const hoy = fecha(0);
const manana = fecha(1);
// Arriendo y servicios fijos (60.000 + 40.000 al mes): en un día de reporte vale lo del mes entre los días de ese mes.
const diasDelMes = (() => {
  const [anio, mes] = hoy.split("-").map(Number);
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
})();
const fijoDelDia = Math.round(100_000 / diasDelMes);
const gastosDelDia = 10_000 + 4_800 + fijoDelDia; // recibo de la luz + compra de cuchillas + fijos

// "$ 38.000" tal como lo escribe la app (el espacio puede ser de no separación). No vale "$ 38.000.000".
const pesos = (n: number) => new RegExp(`\\$\\s?${n.toLocaleString("es-CO").replace(/\./g, "\\.")}(?!\\.\\d)`);

let contextoDueno: BrowserContext;
let contextoCliente: BrowserContext;
let contextoBarbero: BrowserContext;
let admin: Page;
let cliente: Page;
let barbero: Page;
let enlaceCita = "";
let horaCliente = "";
const fallas: string[] = [];

function vigilar(page: Page, quien: string) {
  page.on("pageerror", (error) => fallas.push(`${quien} ${page.url()} → ${error.message}`));
  page.on("response", (res) => {
    if (res.status() >= 500) fallas.push(`${quien} ${res.status()} en ${res.url()}`);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error" && !msg.text().startsWith("Failed to load resource")) fallas.push(`${quien} ${page.url()} → ${msg.text()}`);
  });
}

// Nada se sale a 375 px y todo lo que se toca mide al menos 48 px (regla 6 de la constitución).
async function revisar(page: Page, nombre: string) {
  await page.waitForLoadState("networkidle");
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png`, fullPage: true });
  const problemas = await page.evaluate(() => {
    const salida: string[] = [];
    const ancho = document.documentElement.scrollWidth;
    if (ancho > 375) salida.push(`la pantalla mide ${ancho}px de ancho`);
    const tocables = "button, summary, select, input:not([type=checkbox]):not([type=radio]):not([type=hidden])";
    for (const el of document.querySelectorAll<HTMLElement>(tocables)) {
      const caja = el.getBoundingClientRect();
      if (!caja.width || !caja.height || !el.checkVisibility()) continue;
      if (caja.height < 47.5) {
        const texto = (el.textContent || el.getAttribute("aria-label") || el.getAttribute("name") || "").trim().slice(0, 30);
        salida.push(`${el.tagName} "${texto}" mide ${Math.round(caja.height)}px de alto`);
      }
    }
    return salida;
  });
  expect.soft(problemas, `pantalla ${nombre}`).toEqual([]);
}

const campo = (raiz: Page | Locator, nombre: string) => raiz.locator(`[name="${nombre}"]`);
const boton = (raiz: Page | Locator, nombre: string | RegExp) => raiz.getByRole("button", { name: nombre, exact: typeof nombre === "string" });
const tarjeta = (page: Page, texto: string | RegExp) => page.getByRole("main").getByRole("listitem").filter({ hasText: texto });
const formulario = (page: Page, titulo: string) => page.locator("form").filter({ has: page.getByRole("heading", { name: titulo, exact: true }) });
const abrir = (page: Page | Locator, titulo: string) => page.locator("summary").filter({ hasText: titulo }).click();

async function entrar(page: Page, correo: string, clave: string) {
  await page.goto("/entrar");
  await campo(page, "email").fill(correo);
  await campo(page, "password").fill(clave);
  await boton(page, "Entrar").click();
}

async function agregarBarbero(page: Page, nombre: string, correo: string, clave: string, comision: string) {
  await page.goto("/equipo");
  const form = formulario(page, "Agregar barbero");
  await campo(form, "displayName").fill(nombre);
  await campo(form, "email").fill(correo);
  await campo(form, "password").fill(clave);
  await campo(form, "commissionPercent").fill(comision);
  await boton(form, "Agregar barbero").click();
}

async function confirmarCobro(page: Page) {
  await boton(page, "Seguir al pago").click();
  await boton(page, "Confirmar cobro").click();
}

test.beforeAll(async ({ browser }) => {
  contextoDueno = await browser.newContext();
  contextoCliente = await browser.newContext();
  contextoBarbero = await browser.newContext();
  for (const contexto of [contextoDueno, contextoCliente, contextoBarbero]) {
    // Ningún enlace de WhatsApp sale de verdad.
    await contexto.route(/wa\.me/, (ruta) => ruta.fulfill({ contentType: "text/html", body: "<p>WhatsApp</p>" }));
  }
  admin = await contextoDueno.newPage();
  cliente = await contextoCliente.newPage();
  barbero = await contextoBarbero.newPage();
  vigilar(admin, "dueño");
  vigilar(cliente, "cliente");
  vigilar(barbero, "barbero");
});

test.afterAll(async () => {
  await Promise.all([contextoDueno.close(), contextoCliente.close(), contextoBarbero.close()]);
});

test.afterEach(() => {
  expect.soft(fallas.splice(0), "errores del navegador o del servidor").toEqual([]);
});

test("1. registra la barbería y ve su guía de inicio", async () => {
  await admin.goto("/hoy");
  await expect(admin).toHaveURL(/\/entrar$/);
  await admin.goto("/registro");
  await revisar(admin, "01-registro");
  await campo(admin, "ownerName").fill(dueno.nombre);
  await campo(admin, "shopName").fill(tienda.nombre);
  await campo(admin, "phone").fill("300 123 4567");
  await campo(admin, "email").fill(dueno.correo);
  await campo(admin, "password").fill(dueno.clave);
  await boton(admin, "Ver contraseña").click();
  await expect(campo(admin, "password")).toHaveAttribute("type", "text");
  await boton(admin, "Crear mi barbería gratis").click();
  await expect(admin).toHaveURL(/\/hoy$/);
  await expect(admin.getByRole("heading", { name: "Deja lista tu barbería" })).toBeVisible();
  await revisar(admin, "02-hoy-vacio");
});

test("2. arma la carta: agregar, editar y eliminar servicios", async () => {
  await admin.goto("/servicios");
  await boton(admin, /^Corte clásico/).click();
  await expect(tarjeta(admin, "Corte clásico")).toBeVisible();
  await boton(admin, /^Barba\s/).click();
  await expect(tarjeta(admin, /^Barba/)).toBeVisible();

  const nuevo = admin.locator("form").filter({ has: boton(admin, "Agregar servicio") });
  await campo(nuevo, "name").fill("Diseño");
  await campo(nuevo, "durationMin").fill("0");
  await campo(nuevo, "listPrice").fill("10000");
  await boton(nuevo, "Agregar servicio").click();
  await expect(admin.getByRole("alert").filter({ hasText: "duración" })).toBeVisible();
  // Lo escrito no se borra cuando la app responde con un error.
  await expect(campo(nuevo, "name")).toHaveValue("Diseño");
  await expect(campo(nuevo, "listPrice")).toHaveValue("10000");
  await campo(nuevo, "durationMin").fill("15");
  await boton(nuevo, "Agregar servicio").click();
  const diseno = tarjeta(admin, "Diseño");
  await expect(diseno).toContainText(pesos(10000));
  await expect(campo(nuevo, "name"), "al guardar bien, el formulario queda limpio").toHaveValue("");

  await boton(diseno, "Editar").click();
  await campo(diseno, "listPrice").fill("12000");
  await boton(diseno, "Guardar cambios").click();
  await expect(diseno).toContainText(pesos(12000));
  await revisar(admin, "03-servicios");

  await boton(diseno, "Eliminar").click();
  await boton(diseno, "Sí, eliminar").click();
  await expect(diseno).toHaveCount(0);
});

test("3. crea el equipo sin tope de barberos y no borra lo escrito si hay un error", async () => {
  await agregarBarbero(admin, camilo.nombre, camilo.correo, camilo.clave, "50");
  await expect(admin.getByRole("status").filter({ hasText: "Barbero creado" })).toBeVisible();
  await agregarBarbero(admin, "Julián", "julian@elfilo.test", "clave-julian-1", "40");
  await expect(tarjeta(admin, "Julián")).toBeVisible();
  await agregarBarbero(admin, "Pedro", "pedro@elfilo.test", "clave-pedro-1", "40");
  await expect(tarjeta(admin, "Pedro")).toBeVisible();
  // Con el mismo correo la app dice que ya existe, y lo escrito se queda.
  await agregarBarbero(admin, "Pedro", "pedro@elfilo.test", "clave-pedro-1", "40");
  await expect(admin.getByRole("alert").filter({ hasText: "ya está registrado" })).toBeVisible();
  await expect(campo(formulario(admin, "Agregar barbero"), "email")).toHaveValue("pedro@elfilo.test");
  await revisar(admin, "04-equipo");
});

test("4. define horarios y datos de la barbería", async () => {
  await admin.goto("/horarios");
  await revisar(admin, "05-horarios");
  for (const nombre of [dueno.nombre, camilo.nombre]) {
    const form = formulario(admin, nombre);
    for (let dia = 1; dia <= 7; dia++) {
      await campo(form, `d${dia}_on`).check();
      await campo(form, `d${dia}_start`).fill("06:00");
      await campo(form, `d${dia}_end`).fill("23:00");
    }
    await boton(form, "Guardar horario").click();
    await expect(form.getByRole("status")).toBeVisible();
  }
  const julian = formulario(admin, "Julián");
  await campo(julian, "takesAppointments").uncheck();
  await boton(julian, "Guardar horario").click();
  await expect(julian.getByRole("status")).toBeVisible();

  await admin.goto("/cuenta");
  const datos = formulario(admin, "Datos de la barbería");
  await campo(datos, "address").fill("Calle 10 # 5-20, Bogotá");
  await campo(datos, "instagram").fill("@barberiaelfilo");
  await campo(datos, "about").fill("Cortes clásicos y fades.");
  await boton(datos, "Guardar datos").click();
  await expect(datos.getByRole("status")).toBeVisible();
  await expect(admin.getByText(`/r/${tienda.slug}`)).toBeVisible();
  await revisar(admin, "06-cuenta");

  await admin.goto("/mas");
  await revisar(admin, "07-mas");
});

test("5. un cliente reserva desde el enlace público", async () => {
  await cliente.goto(`/r/${tienda.slug}`);
  await expect(cliente.getByRole("heading", { name: tienda.nombre })).toBeVisible();
  await revisar(cliente, "08-reserva-servicio");
  await boton(cliente, /^Corte clásico/).click();
  await expect(boton(cliente, /Julián/)).toHaveCount(0);
  await boton(cliente, /Camilo$/).click();
  await boton(cliente, /Mañana/).click();
  const horas = boton(cliente, /^\d{2}:\d{2}$/);
  // Camilo abre a las 6:00: así se sabe que ya cargó la lista de mañana y no la de hoy, que cambia con la hora.
  await expect(horas.first()).toHaveText("06:00");
  horaCliente = (await horas.nth(8).innerText()).trim();
  await revisar(cliente, "09-reserva-hora");
  await horas.nth(8).click();
  await cliente.getByLabel("Tu nombre").fill("Marta Gómez");
  await cliente.getByLabel(/Tu WhatsApp/).fill("310 555 0000");
  await boton(cliente, "Confirmar reserva").click();
  await expect(cliente.getByRole("heading", { name: /tu cita quedó reservada/ })).toBeVisible();
  await cliente.getByRole("link", { name: "Ver o cancelar mi cita" }).click();
  await expect(cliente.getByRole("heading", { name: "Te esperamos, Marta" })).toBeVisible();
  enlaceCita = cliente.url();
  await revisar(cliente, "10-mi-cita");
});

test("6. atiende la reserva: agenda, aviso por WhatsApp y notas del cliente", async () => {
  await admin.goto(`/agenda?dia=${manana}`);
  const cita = tarjeta(admin, "Marta Gómez");
  await expect(cita).toContainText("reservó en línea");
  await expect(cita).toContainText(horaCliente);
  await boton(cita, "Marcar confirmada").click();
  await expect(cita).toContainText("Confirmada");

  await admin.goto("/avisos");
  const aviso = tarjeta(admin, "Marta Gómez").first();
  const ventana = admin.waitForEvent("popup");
  await aviso.getByRole("link", { name: "Enviar" }).click();
  await (await ventana).close();
  await revisar(admin, "11-avisos");
  await abrir(admin, "Editar los mensajes");
  await boton(admin, "Guardar mensajes").click();
  await expect(admin.getByRole("status")).toBeVisible();

  await admin.goto("/clientes?q=marta");
  const ficha = tarjeta(admin, "Marta Gómez");
  await abrir(ficha, "Agregar notas");
  await campo(ficha, "notes").fill("Fade 1.5 sin línea");
  await boton(ficha, "Guardar notas").click();
  await expect(ficha.getByRole("status")).toBeVisible();
  await revisar(admin, "12-clientes");
});

test("7. agenda una cita de hoy y la cobra", async () => {
  await admin.goto("/agenda");
  await abrir(admin, "Agendar una cita");
  const form = admin.locator("form").filter({ has: boton(admin, "Agendar") });
  await campo(form, "time").fill("06:15");
  await campo(form, "serviceId").selectOption({ label: "Corte clásico · 30 min" });
  await campo(form, "memberId").selectOption({ label: dueno.nombre });
  await campo(form, "clientName").fill("Luis Ríos");
  await boton(form, "Agendar").click();
  await expect(admin.getByRole("status").filter({ hasText: "Cita agendada" })).toBeVisible();
  const cita = tarjeta(admin, "Luis Ríos");
  await revisar(admin, "13-agenda");
  await cita.getByRole("link", { name: "Terminar y cobrar" }).click();
  await revisar(admin, "14-cobrar-cita");
  await confirmarCobro(admin);
  await expect(admin.getByRole("main")).toContainText(pesos(20000));
  await expect(boton(admin, "Volver a la agenda")).toBeVisible();
});

test("8. anota a un cliente sin cita y lo cobra", async () => {
  await admin.goto("/agenda");
  await abrir(admin, "Anotar a quien llegó");
  const form = admin.locator("form").filter({ has: boton(admin, "Anotar en la fila") });
  await campo(form, "clientName").fill("Pablo sin cita");
  await campo(form, "serviceId").selectOption({ label: "Barba" });
  await campo(form, "memberId").selectOption({ label: camilo.nombre });
  await boton(form, "Anotar en la fila").click();
  const turno = tarjeta(admin, "Pablo sin cita");
  await boton(turno, "Atender").click();
  await turno.getByRole("link", { name: "Terminar y cobrar" }).click();
  await confirmarCobro(admin);
  await expect(admin.getByRole("main")).toContainText(pesos(15000));
});

test("9. cobra con descuento, propina y transferencia", async () => {
  await admin.goto("/cobrar");
  await revisar(admin, "15-cobrar-servicio");
  await boton(admin, /^Corte clásico/).click();
  await admin.getByLabel(/Monto cobrado/).fill("18000");
  await expect(boton(admin, "Seguir al pago")).toBeDisabled();
  await admin.getByPlaceholder("Ej.: cliente frecuente").fill("cliente frecuente");
  await boton(admin, "Seguir al pago").click();
  await boton(admin, camilo.nombre).click();
  await boton(admin, "Transferencia").click();
  await boton(admin, "$2.000").click();
  await revisar(admin, "16-cobrar-pago");
  await boton(admin, "Confirmar cobro").click();
  await expect(boton(admin, "Cobrar otro corte")).toBeVisible();
  await expect(admin.getByRole("main")).toContainText(pesos(9000));
  await revisar(admin, "17-recibo");
});

test("10. el día cuadra y un cobro mal hecho se anula", async () => {
  await admin.goto("/hoy");
  const main = admin.getByRole("main");
  await expect(main).toContainText(pesos(53000));
  await expect(main).toContainText("3 cortes");
  await revisar(admin, "18-hoy-con-cortes");

  const barba = tarjeta(admin, "Barba").filter({ hasText: "Anular" });
  await abrir(barba, "¿Se cobró mal? Anular");
  await barba.getByLabel("Motivo de la anulación").fill("se cobró dos veces");
  await boton(barba, "Anular este cobro").click();
  await expect(admin.getByRole("heading", { name: "Anulados hoy" })).toBeVisible();
  await expect(main).toContainText(pesos(38000));
  await expect(main).toContainText("2 cortes");
});

test("11. paga el plan con Wompi (simulado)", async ({ request }) => {
  let pago: URL | null = null;
  await admin.route("https://checkout.wompi.co/**", async (ruta) => {
    pago = new URL(ruta.request().url());
    await ruta.fulfill({ contentType: "text/html", body: "<p>Wompi de prueba</p>" });
  });
  await admin.goto("/plan");
  await expect(admin.getByText("Por ahora usas BarberAD sin pagar")).toBeVisible();
  await expect(admin.getByText("Plan BarberAD")).toBeVisible();
  await expect(admin.getByText("Plan Gratis")).toHaveCount(0);
  await revisar(admin, "19-plan");
  await boton(admin, "Pagar con Wompi").click();
  await expect.poll(() => pago?.searchParams.get("reference") ?? "").toMatch(/^BAD-/);
  const referencia = pago!.searchParams.get("reference")!;
  const centavos = Number(pago!.searchParams.get("amount-in-cents"));
  expect(centavos).toBe(2_000_000);

  const transaccion = { id: "tx-e2e", reference: referencia, status: "APPROVED", amount_in_cents: centavos };
  const marca = Math.floor(Date.now() / 1000);
  const firma = createHash("sha256").update(`tx-e2eAPPROVED${centavos}${marca}${WOMPI_EVENTOS}`).digest("hex");
  const aviso = (checksum: string) => ({
    event: "transaction.updated",
    data: { transaction: transaccion },
    signature: { properties: ["transaction.id", "transaction.status", "transaction.amount_in_cents"], checksum },
    timestamp: marca,
  });
  expect((await request.post("/api/wompi", { data: aviso("0".repeat(64)) })).status(), "firma falsa").toBe(401);
  expect((await request.post("/api/wompi", { data: aviso(firma) })).status()).toBe(200);

  await admin.goto(`/plan?ref=${referencia}`);
  await expect(admin.getByText("¡Pago aprobado!")).toBeVisible();
  await expect(admin.getByText(/Pagado hasta el/)).toBeVisible();
  await revisar(admin, "20-plan-pagado");
});

test("12. inventario: crear, recibir, gastar y vender productos", async () => {
  await admin.goto("/inventario");
  const nuevo = formulario(admin, "Agregar producto");
  await campo(nuevo, "name").fill("Cera mate");
  await campo(nuevo, "brand").fill("Filo");
  await campo(nuevo, "salePrice").fill("25000");
  await campo(nuevo, "costPrice").fill("15000");
  await campo(nuevo, "stock").fill("3");
  await campo(nuevo, "minStock").fill("2");
  await campo(nuevo, "commissionPercent").fill("10");
  await boton(nuevo, "Agregar producto").click();
  const cera = tarjeta(admin, "Cera mate");
  await expect(cera).toContainText("3unidades");

  await boton(cera, "Entrada").click();
  await campo(cera, "qty").fill("2");
  await boton(cera, "Sumar al inventario").click();
  await expect(cera).toContainText("5unidades");
  await boton(cera, "Ajustar").click();
  await campo(cera, "qty").fill("1");
  await campo(cera, "reason").fill("se usó en la silla");
  await boton(cera, "Descontar").click();
  await expect(cera).toContainText("4unidades");
  await revisar(admin, "21-inventario");

  // Un insumo se gasta en la silla: sin precio de venta, y cada compra cuenta como gasto.
  const insumo = formulario(admin, "Agregar producto");
  await insumo.getByText("Insumo (se gasta)").click();
  await expect(campo(insumo, "salePrice"), "un insumo no pide precio de venta").toHaveCount(0);
  await expect(campo(insumo, "commissionPercent")).toHaveCount(0);
  await campo(insumo, "name").fill("Cuchillas");
  await campo(insumo, "costPrice").fill("1000");
  await campo(insumo, "stock").fill("10");
  await campo(insumo, "minStock").fill("3");
  await revisar(admin, "21b-insumo");
  await boton(insumo, "Agregar producto").click();
  const cuchillas = tarjeta(admin, "Cuchillas");
  await expect(cuchillas).toContainText("10unidades");
  await expect(admin.locator("section").filter({ has: admin.getByRole("heading", { name: "Insumos (se gastan)" }) })).toContainText("Cuchillas");
  await expect(admin.locator("section").filter({ has: admin.getByRole("heading", { name: "Para vender" }) })).not.toContainText("Cuchillas");
  await boton(cuchillas, "Entrada").click();
  await campo(cuchillas, "qty").fill("4");
  await campo(cuchillas, "unitCost").fill("1200");
  await boton(cuchillas, "Sumar al inventario").click();
  await expect(cuchillas).toContainText("14unidades");
  await expect(insumo.getByText("Insumo (se gasta)"), "después de guardar, el formulario vuelve a 'Para vender'").toBeVisible();
  await expect(campo(insumo, "salePrice")).toBeVisible();

  await admin.goto("/cobrar");
  await boton(admin, "Vender solo productos").click();
  const mas = boton(admin, "Agregar una unidad de Cera mate");
  await mas.click();
  await mas.click();
  await boton(admin, camilo.nombre).click();
  await revisar(admin, "22-vender-productos");
  await boton(admin, "Confirmar venta").click();
  await expect(boton(admin, "Vender otro")).toBeVisible();
  await expect(admin.getByRole("main")).toContainText(pesos(50000));
  await expect(admin.getByRole("main")).toContainText(pesos(5000));
  // Los insumos no se venden: no salen en Cobrar.
  await boton(admin, "Vender otro").click();
  await expect(boton(admin, "Agregar una unidad de Cuchillas")).toHaveCount(0);

  await admin.goto("/inventario");
  await expect(cera).toContainText("por acabarse");
  await admin.goto("/hoy");
  await expect(admin.getByText("1 producto está por acabarse")).toBeVisible();
});

test("13. anota arriendo y servicios, un gasto, da un vale y liquida al barbero", async () => {
  await admin.goto("/gastos");
  const fijos = formulario(admin, "Arriendo y servicios");
  await campo(fijos, "rent").fill("60000");
  await campo(fijos, "utilities").fill("40000");
  await boton(fijos, "Guardar").click();
  await expect(fijos.getByRole("status")).toContainText("Guardado");
  await expect(admin.getByRole("main")).toContainText(pesos(100000));
  await admin.reload();
  await expect(campo(formulario(admin, "Arriendo y servicios"), "rent")).toHaveValue("60000");

  await abrir(admin, "Registrar un gasto");
  const gasto = admin.locator("form").filter({ has: boton(admin, "Guardar gasto") });
  await expect(campo(gasto, "category").locator("option"), "arriendo y servicios van en los costos fijos").toHaveText(["Insumos", "Otro"]);
  await campo(gasto, "category").selectOption("otro");
  await campo(gasto, "amount").fill("10000");
  await campo(gasto, "description").fill("Recibo de la luz");
  await boton(gasto, "Guardar gasto").click();
  await expect(tarjeta(admin, "Recibo de la luz")).toContainText(pesos(10000));
  await expect(tarjeta(admin, "Compra de Cuchillas")).toContainText(pesos(4800));

  await abrir(admin, "Dar un vale a un barbero");
  const vale = admin.locator("form").filter({ has: boton(admin, "Guardar vale") });
  await campo(vale, "memberId").selectOption({ label: camilo.nombre });
  await campo(vale, "amount").fill("5000");
  await boton(vale, "Guardar vale").click();
  await expect(tarjeta(admin, "Por descontar")).toContainText(pesos(5000));
  await revisar(admin, "23-gastos");

  // Camilo: comisión 9.000 (corte) + 5.000 (ceras) + 2.000 de propina − 5.000 de vale.
  await admin.goto("/liquidar");
  const fila = tarjeta(admin, camilo.nombre).first();
  await expect(fila).toContainText(pesos(11000));
  await revisar(admin, "24-liquidar");
  await boton(fila, "Marcar como pagado").click();
  await boton(fila, "Sí, pagado").click();
  await expect(fila.getByRole("status")).toContainText("Pago registrado");
  await admin.reload();
  const pagos = admin.locator("section").filter({ has: admin.getByRole("heading", { name: "Pagos anteriores" }) }).getByRole("listitem");
  await expect(pagos).toContainText(pesos(11000));
  await expect(pagos).toContainText("1 corte ·");
});

test("14. los reportes cuadran, filtran y se descargan", async () => {
  await admin.goto("/reportes");
  const main = admin.getByRole("main");
  await expect(main).toContainText(pesos(44000)); // le queda a la barbería
  await expect(main).toContainText(`con arriendo y servicios `); // lo fijo entra a los gastos
  await expect(main).toContainText(pesos(fijoDelDia));
  await expect(main).toContainText(pesos(44000 - gastosDelDia)); // ganancia real
  await revisar(admin, "25-reportes");

  await admin.getByRole("link", { name: "Ayer" }).click();
  await expect(admin).toHaveURL(/p=ayer/);
  await expect(main).toContainText("Sin cobros en este período.");
  for (const filtro of ["Esta semana", "Este mes", "Mes pasado"]) {
    await admin.getByRole("link", { name: filtro, exact: true }).click();
    await expect(admin.getByRole("link", { name: filtro, exact: true })).toHaveAttribute("aria-current", "page");
  }
  await admin.goto(`/reportes?p=rango&desde=${hoy}&hasta=${hoy}`);
  await expect(main).toContainText(pesos(44000));
  await admin.goto("/reportes?p=rango&desde=2026-02-31&hasta=2026-03-05");
  await expect(main.getByRole("alert")).toContainText("Elige las dos fechas");

  await admin.goto("/reportes");
  const descarga = admin.waitForEvent("download");
  await admin.getByRole("link", { name: "Excel" }).click();
  const archivo = await readFile(await (await descarga).path(), "utf8");
  expect(archivo).toContain(camilo.nombre);

  await tarjeta(admin, camilo.nombre).getByRole("link", { name: "Ver su panel" }).click();
  await expect(admin).toHaveURL(/\/reportes\/barbero\//);
  await revisar(admin, "26-panel-de-camilo");
});

test("15. bloquea un día y el cliente ya no puede reservarlo ni repetir hora", async () => {
  const verHoras = async () => {
    await cliente.goto(`/r/${tienda.slug}`);
    await boton(cliente, /^Corte clásico/).click();
    await boton(cliente, /Camilo$/).click();
    await boton(cliente, /Mañana/).click();
  };
  await verHoras();
  await expect(boton(cliente, /^\d{2}:\d{2}$/).first()).toHaveText("06:00");
  await expect(boton(cliente, horaCliente)).toHaveCount(0);

  await admin.goto(`/agenda?dia=${manana}`);
  await abrir(admin, "Bloquear horas o días");
  const bloqueo = admin.locator("form").filter({ has: boton(admin, "Bloquear") });
  await campo(bloqueo, "memberId").selectOption({ label: camilo.nombre });
  await campo(bloqueo, "allDay").check();
  await boton(bloqueo, "Bloquear").click();
  await expect(bloqueo.getByRole("alert")).toContainText("Hay citas");
});

test("16. el cliente cancela y entonces sí se puede bloquear el día", async () => {
  await cliente.goto(enlaceCita);
  await abrir(cliente, "No puedo ir, quiero cancelar");
  await boton(cliente, "Sí, cancelar mi cita").click();
  await expect(cliente.getByRole("heading", { name: "Esta cita está cancelada" })).toBeVisible();

  await admin.goto(`/agenda?dia=${manana}`);
  await expect(tarjeta(admin, "Marta Gómez")).toContainText("Canceló el cliente");
  await abrir(admin, "Bloquear horas o días");
  const bloqueo = admin.locator("form").filter({ has: boton(admin, "Bloquear") });
  await campo(bloqueo, "memberId").selectOption({ label: camilo.nombre });
  await campo(bloqueo, "allDay").check();
  await boton(bloqueo, "Bloquear").click();
  await expect(admin.getByText("Todo el día bloqueado")).toBeVisible();
  await expect(campo(bloqueo, "allDay"), "después de guardar, el formulario vuelve a su estado inicial").not.toBeChecked();
  await expect(campo(bloqueo, "untilDay")).toHaveCount(0);
  await revisar(admin, "27-agenda-bloqueada");

  await cliente.goto(`/r/${tienda.slug}`);
  await boton(cliente, /^Corte clásico/).click();
  await boton(cliente, /Camilo$/).click();
  await boton(cliente, /Mañana/).click();
  await expect(cliente.getByText("No quedan horas libres este día")).toBeVisible();

  await boton(admin, "Quitar").click();
  await expect(admin.getByText("Todo el día bloqueado")).toHaveCount(0);
});

test("17. el barbero entra, cobra lo suyo y no ve lo del dueño", async () => {
  await entrar(barbero, camilo.correo, camilo.clave);
  await expect(barbero.getByRole("heading", { name: "Mi panel" })).toBeVisible();
  await expect(barbero.getByRole("link", { name: "Reportes" })).toHaveCount(0);
  await expect(barbero.getByText("Luis Ríos")).toHaveCount(0);
  await revisar(barbero, "28-barbero-panel");
  for (const ruta of ["/reportes", "/equipo", "/gastos", "/inventario", "/liquidar", "/plan"]) {
    await barbero.goto(ruta);
    await expect(barbero, `el barbero no puede abrir ${ruta}`).toHaveURL(/\/hoy$/);
  }
  const csv = await barbero.goto(`/reportes/csv?desde=${hoy}&hasta=${hoy}`).catch(() => null);
  if (csv) expect(await csv.text(), "el barbero no descarga reportes").not.toContain("Luis");

  await barbero.goto("/cobrar");
  await boton(barbero, /^Barba/).click();
  await confirmarCobro(barbero);
  await expect(boton(barbero, "Cobrar otro corte")).toBeVisible();
  await expect(barbero.getByRole("main")).toContainText(pesos(7500));
  for (const ruta of ["/agenda", "/avisos", "/clientes", "/cuenta"]) {
    await barbero.goto(ruta);
    await revisar(barbero, `29-barbero-${ruta.slice(1)}`);
  }
});

test("18. cambia comisión y contraseña del barbero, lo desactiva y lo reactiva", async () => {
  await admin.goto("/equipo");
  const fila = tarjeta(admin, camilo.correo);
  await abrir(fila, "Editar");
  await campo(fila, "commissionPercent").fill("60");
  await boton(fila, "Guardar comisión").click();
  await expect(fila.getByRole("status").filter({ hasText: "Comisión actualizada" })).toBeVisible();
  await campo(fila, "password").fill(camilo.claveNueva);
  await boton(fila, "Cambiar contraseña").click();
  await expect(fila.getByRole("status").filter({ hasText: "Contraseña cambiada" })).toBeVisible();

  await barbero.goto("/hoy");
  await expect(barbero, "la sesión vieja se cierra").toHaveURL(/\/entrar/);
  await entrar(barbero, camilo.correo, camilo.claveNueva);
  await expect(barbero.getByRole("heading", { name: "Mi panel" })).toBeVisible();

  const julian = tarjeta(admin, "julian@elfilo.test");
  await abrir(julian, "Editar");
  await boton(julian, "Finalizar contrato").click();
  await expect(julian, "a Julián no se le debe nada").toContainText("no se le debe nada");
  await boton(julian, "Sí, finalizar contrato").click();
  await expect(julian).toContainText("inactivo");
  await boton(julian, "Reactivar barbero").click();
  await expect(julian).not.toContainText("inactivo");
});

test("19. cambia su contraseña, sale, se equivoca, vuelve a entrar y pide recuperación", async () => {
  await admin.goto("/cuenta");
  const clave = formulario(admin, "Cambiar contraseña");
  await campo(clave, "current").fill(dueno.clave);
  await campo(clave, "next").fill(dueno.claveNueva);
  await campo(clave, "confirm").fill(dueno.claveNueva);
  await boton(clave, "Cambiar contraseña").click();
  await expect(clave.getByRole("status")).toBeVisible();

  await boton(admin, "Salir de BarberAD").click();
  await expect(admin).toHaveURL(/\/entrar$/);
  await revisar(admin, "30-entrar");
  await entrar(admin, dueno.correo, "clave-equivocada");
  await expect(admin.getByRole("alert").filter({ hasText: "Correo o contraseña incorrectos" })).toBeVisible();
  await entrar(admin, dueno.correo, dueno.claveNueva);
  await expect(admin).toHaveURL(/\/hoy$/);

  await cliente.goto("/recuperar");
  await revisar(cliente, "31-recuperar");
  await campo(cliente, "email").fill(dueno.correo);
  await boton(cliente, "Enviar código").click();
  await expect(cliente.getByRole("status")).toContainText("código de 4 números");
});

test("20. direcciones raras no rompen la app", async () => {
  await admin.goto("/caja");
  await expect(admin).toHaveURL(/\/reportes$/);
  for (const ruta of ["/agenda?dia=2026-02-31", "/agenda?dia=hola", "/cobrar?cita=abc", "/cobrar?turno=abc", "/reportes?p=nada", "/clientes?q=%25%27"]) {
    const respuesta = await admin.goto(ruta);
    expect(respuesta?.status(), ruta).toBeLessThan(500);
  }
  expect((await cliente.goto("/r/no-existe"))?.status()).toBe(404);
  expect((await cliente.goto("/c/token-falso"))?.status()).toBe(404);
  for (const ruta of ["/terminos", "/privacidad"]) {
    await cliente.goto(ruta);
    await revisar(cliente, `32-${ruta.slice(1)}`);
  }
});

// Un PNG de 1×1: el celular lo reduce y lo sube como un JPEG chico.
const FOTO = { name: "foto.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") };
const seccion = (raiz: Page | Locator, titulo: string) =>
  raiz.locator("section").filter({ has: ("page" in raiz && typeof raiz.page === "function" ? raiz.page() : (raiz as Page)).getByRole("heading", { name: titulo, exact: true }) });
const cargada = (img: Locator) => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0);

test("21. fotos: cada quien sube la suya, el dueño el logo, y se ven en la página de reservas", async () => {
  await admin.goto("/cuenta");
  await revisar(admin, "33-cuenta-fotos");
  await seccion(admin, "Tu foto").locator("input[type=file]").setInputFiles(FOTO);
  await expect(seccion(admin, "Tu foto").getByRole("status")).toContainText("Foto guardada");
  await seccion(admin, "Logo de la barbería").locator("input[type=file]").setInputFiles(FOTO);
  await expect(seccion(admin, "Logo de la barbería").getByRole("status")).toContainText("Logo guardado");
  await admin.goto("/hoy");
  const avatar = admin.getByRole("link", { name: "Mi cuenta" }).locator("img");
  await expect(avatar, "la foto reemplaza las iniciales").toBeVisible();
  await expect.poll(() => cargada(avatar)).toBe(true);

  // El barbero sube la suya, pero el logo no es suyo.
  await barbero.goto("/cuenta");
  await expect(barbero.getByRole("heading", { name: "Logo de la barbería" })).toHaveCount(0);
  await seccion(barbero, "Tu foto").locator("input[type=file]").setInputFiles(FOTO);
  await expect(seccion(barbero, "Tu foto").getByRole("status")).toContainText("Foto guardada");
  await revisar(barbero, "34-cuenta-barbero-foto");

  // El cliente ve el logo y la foto del barbero al reservar.
  await cliente.goto(`/r/${tienda.slug}`);
  await expect.poll(() => cargada(cliente.locator("header img").first()), { message: "logo en la página de reservas" }).toBe(true);
  await boton(cliente, /^Corte clásico/).click();
  const fotoCamilo = cliente.getByRole("button", { name: /Camilo$/ }).locator("img");
  await expect(fotoCamilo).toBeVisible();
  await expect.poll(() => cargada(fotoCamilo), { message: "foto del barbero al reservar" }).toBe(true);
  await revisar(cliente, "35-reserva-con-fotos");

  // El dueño ve las fotos en Equipo y puede quitar la de un barbero.
  await admin.goto("/equipo");
  const fila = tarjeta(admin, camilo.correo);
  await expect(fila.locator("img").first()).toBeVisible();
  await abrir(fila, "Editar");
  await revisar(admin, "36-equipo-fotos");
  const fotoDeCamilo = seccion(fila, "Foto de Camilo");
  await boton(fotoDeCamilo, "Quitar").click();
  await expect(fotoDeCamilo.getByRole("status")).toContainText("Foto quitada");
  await expect(fila.locator("img")).toHaveCount(0);
  await barbero.goto("/cuenta");
  await expect(barbero.getByRole("link", { name: "Mi cuenta" }).locator("img")).toHaveCount(0);
  await expect(boton(seccion(barbero, "Tu foto"), "Quitar")).toBeDisabled();

  // Cada quien también puede quitar la suya, y el logo es del dueño.
  await admin.goto("/cuenta");
  await boton(seccion(admin, "Logo de la barbería"), "Quitar").click();
  await expect(seccion(admin, "Logo de la barbería").getByRole("status")).toContainText("Logo quitado");
  await cliente.goto(`/r/${tienda.slug}`);
  await expect(cliente.locator("header img")).toHaveCount(0);
});

test("22. el dueño edita un barbero: nombre, correo, foto y finalizar contrato", async () => {
  await admin.goto("/equipo");
  const pedro = tarjeta(admin, "pedro@elfilo.test");
  await abrir(pedro, "Editar");

  // Un correo que ya existe no se acepta, y lo escrito se queda.
  const datos = pedro.locator("form").filter({ hasText: "Sus datos" });
  await campo(datos, "displayName").fill("Pedro Pérez");
  await campo(datos, "email").fill(camilo.correo);
  await boton(datos, "Guardar datos").click();
  await expect(datos.getByRole("alert")).toContainText("ya está registrado");
  await expect(campo(datos, "displayName")).toHaveValue("Pedro Pérez");

  await campo(datos, "email").fill("pedro.perez@elfilo.test");
  await boton(datos, "Guardar datos").click();
  // La tarjeta se actualiza sola con el correo y el nombre nuevos.
  const editado = tarjeta(admin, "pedro.perez@elfilo.test");
  await expect(editado).toContainText("Pedro Pérez");
  await expect(tarjeta(admin, "pedro@elfilo.test")).toHaveCount(0);

  // El dueño le pone la foto.
  // El editor sigue abierto después de guardar.
  const foto = seccion(editado, "Foto de Pedro Pérez");
  await foto.locator("input[type=file]").setInputFiles(FOTO);
  await expect(foto.getByRole("status")).toContainText("Foto guardada");
  await expect(editado.locator("img").first()).toBeVisible();

  // A Camilo se le debe lo de su último cobro: avisa y manda a Liquidar antes de finalizar.
  const camiloFila = tarjeta(admin, camilo.correo);
  await abrir(camiloFila, "Editar");
  await boton(camiloFila, "Finalizar contrato").click();
  await expect(camiloFila).toContainText("se le deben");
  await expect(camiloFila).toContainText(pesos(7500));
  await expect(camiloFila.getByRole("link", { name: "Ir a Liquidar" })).toHaveAttribute("href", "/liquidar");
  await revisar(admin, "37-finalizar-contrato");
  await boton(camiloFila, "Todavía no").click();
  await expect(camiloFila).not.toContainText("inactivo");

  // A Pedro no se le debe nada: se finaliza y se puede reactivar.
  await boton(editado, "Finalizar contrato").click();
  await boton(editado, "Sí, finalizar contrato").click();
  await expect(editado).toContainText("inactivo");
  await boton(editado, "Reactivar barbero").click();
  await expect(editado).not.toContainText("inactivo");
});

test("23. la papelera borra a un barbero sin historial y no a uno que ya trabajó", async () => {
  await agregarBarbero(admin, "Temporal", "temporal@elfilo.test", "clave-temporal-1", "30");
  await expect(tarjeta(admin, "Temporal")).toBeVisible();
  const temporal = tarjeta(admin, "temporal@elfilo.test");
  await boton(temporal, "Eliminar a Temporal").click();
  // Antes de hacer nada pregunta qué se quiere: finalizar el contrato o eliminar del todo.
  await expect(temporal).toContainText("¿Qué quieres hacer con Temporal?");
  await expect(boton(temporal, "Finalizar contrato").first()).toBeVisible();
  await revisar(admin, "38-borrar-barbero");
  await boton(temporal, "Todavía no").click();
  await expect(temporal).not.toContainText("¿Qué quieres hacer");
  await boton(temporal, "Eliminar a Temporal").click();
  await boton(temporal, "Eliminar del todo").click();
  await expect(tarjeta(admin, "temporal@elfilo.test")).toHaveCount(0);

  // Camilo ya tiene cobros: no se borra, y la app dice qué hacer.
  const camiloFila = tarjeta(admin, camilo.correo);
  await boton(camiloFila, "Eliminar a Camilo").click();
  await expect(camiloFila).toContainText("se le deben");
  await boton(camiloFila, "Eliminar del todo").click();
  await expect(camiloFila.getByRole("alert")).toContainText("Finaliza su contrato");
  await expect(camiloFila).toBeVisible();
});
