// Pruebas del tema claro/oscuro: elección por el celular, botón, persistencia, sin parpadeo y barrido
// de páginas a 375 px (desborde, botones de 48 px y contraste). Registra su PROPIA barbería para no
// chocar con el recorrido de barberia.spec.ts. Los IDs TC-.. son los del documento de casos de QA.
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" });

const CLAVE = "barberad-tema";
const FONDO = { oscuro: "rgb(10, 16, 32)", claro: "rgb(244, 247, 251)" } as const;
type Tema = keyof typeof FONDO;

const dueno = { nombre: "Tomás Tema", correo: "tema@elfilo.test", clave: "clave-tema-1" };
const barberoTema = { nombre: "Camilo", correo: "camilo.tema@elfilo.test", clave: "clave-camilo-tema-1" };
const tienda = { nombre: "Barbería Tema", slug: "barberia-tema" };
// Un nombre sin espacios y muy largo: si algo no parte las palabras, desborda a 375 px.
const clienteLargo = "Maximiliano Wolfeschlegelsteinhausenbergerdorffvoralternwarengewissenhaftschaferswessenschafewarenwohlgepflegeundsorgfaltigkeitbeschutzen";

const fecha = (dias: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date(Date.now() + dias * 86_400_000));
const manana = fecha(1);

let tokenCita = "";
const fallas: string[] = [];

function vigilar(page: Page) {
  page.on("pageerror", (error) => fallas.push(`${page.url()} → ${error.message}`));
  page.on("response", (res) => {
    if (res.status() >= 500) fallas.push(`${res.status()} en ${res.url()}`);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error" && !msg.text().startsWith("Failed to load resource")) fallas.push(`${page.url()} → ${msg.text()}`);
  });
}

test.beforeEach(({ page }) => vigilar(page));
test.afterEach(() => {
  expect.soft(fallas.splice(0), "errores del navegador o del servidor").toEqual([]);
});

const campo = (raiz: Page | ReturnType<Page["locator"]>, nombre: string) => raiz.locator(`[name="${nombre}"]`);
const boton = (raiz: Page | ReturnType<Page["locator"]>, nombre: string | RegExp) =>
  raiz.getByRole("button", { name: nombre, exact: typeof nombre === "string" });
const formulario = (page: Page, titulo: string) =>
  page.locator("form").filter({ has: page.getByRole("heading", { name: titulo, exact: true }) });
// El botón de tema solo tiene su nombre final cuando la página ya montó (antes dice "Cambiar tema").
const botonTema = (page: Page) => page.getByRole("button", { name: /^Cambiar a tema (claro|oscuro)$/ });

const temaDe = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme ?? null);
const fondoDe = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const esquemaDe = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
const guardado = (page: Page) =>
  page.evaluate((k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return "BLOQUEADO";
    }
  }, CLAVE);
const esperarTema = (page: Page, valor: Tema) => expect(page.locator("html")).toHaveAttribute("data-theme", valor);

// Deja un valor en localStorage ANTES de que corra el script del tema, solo la primera vez que se abre
// la pestaña (así las recargas y los toques del botón no lo pisan).
async function sembrar(page: Page, valor: string) {
  await page.addInitScript(
    ([k, v]) => {
      if (sessionStorage.getItem("__sembrado")) return;
      sessionStorage.setItem("__sembrado", "1");
      localStorage.setItem(k, v);
    },
    [CLAVE, valor] as [string, string],
  );
}

async function entrar(page: Page, correo: string, clave: string) {
  await page.goto("/entrar");
  await campo(page, "email").fill(correo);
  await campo(page, "password").fill(clave);
  await boton(page, "Entrar").click();
  await expect(page).toHaveURL(/\/hoy$/);
}

async function nuevaPagina(context: BrowserContext) {
  const page = await context.newPage();
  vigilar(page);
  return page;
}

// ---------------------------------------------------------------------------------------------
// Auditoría de pantalla: desborde a 375 px, botones de 48 px y contraste (sin dependencias).
// ---------------------------------------------------------------------------------------------
async function auditar(page: Page): Promise<{ desborde: string[]; botones: string[]; contraste: string[]; revisados: number }> {
  // Se abren los <details> para auditar también los formularios escondidos.
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  return page.evaluate(() => {
    type RGBA = [number, number, number, number];

    // --- desborde y botones ---
    const desborde: string[] = [];
    const ancho = document.documentElement.scrollWidth;
    if (ancho > 375) desborde.push(`la pantalla mide ${ancho}px de ancho`);
    const botones: string[] = [];
    const tocables =
      "button, summary, select, a[role=button], a[class*='rounded-xl'], input:not([type=checkbox]):not([type=radio]):not([type=hidden])";
    for (const el of document.querySelectorAll<HTMLElement>(tocables)) {
      const caja = el.getBoundingClientRect();
      if (!caja.width || !caja.height || !el.checkVisibility()) continue;
      if (caja.height < 47.5) {
        const texto = (el.textContent || el.getAttribute("aria-label") || el.getAttribute("name") || "").trim().slice(0, 30);
        botones.push(`${el.tagName.toLowerCase()} "${texto}" mide ${Math.round(caja.height)}px de alto (${String(el.className).slice(0, 60)})`);
      }
    }

    // --- contraste ---
    const lienzo = document.createElement("canvas");
    lienzo.width = lienzo.height = 1;
    const ctx = lienzo.getContext("2d", { willReadFrequently: true })!;
    const cache = new Map<string, RGBA>();
    // Cualquier formato de color de CSS (rgb, color(srgb ..), oklab ..) pasa por el lienzo: sobre negro y
    // sobre blanco se despeja el color y su transparencia.
    function leer(css: string): RGBA {
      const hit = cache.get(css);
      if (hit) return hit;
      const pixel = (fondo: string) => {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = fondo;
        ctx.fillRect(0, 0, 1, 1);
        ctx.fillStyle = css;
        ctx.fillRect(0, 0, 1, 1);
        return ctx.getImageData(0, 0, 1, 1).data;
      };
      const n = pixel("#000000");
      const b = pixel("#ffffff");
      const a = Math.min(1, Math.max(0, 1 - (b[0] - n[0] + (b[1] - n[1]) + (b[2] - n[2])) / (3 * 255)));
      const res: RGBA = a < 0.003 ? [0, 0, 0, 0] : [Math.min(255, n[0] / a), Math.min(255, n[1] / a), Math.min(255, n[2] / a), a];
      cache.set(css, res);
      return res;
    }
    const mezclar = (arriba: RGBA, base: RGBA, alfa = arriba[3]): RGBA => [
      arriba[0] * alfa + base[0] * (1 - alfa),
      arriba[1] * alfa + base[1] * (1 - alfa),
      arriba[2] * alfa + base[2] * (1 - alfa),
      1,
    ];
    const luz = (c: RGBA) => {
      const f = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    };
    const razon = (a: RGBA, b: RGBA) => {
      const [x, y] = [luz(a), luz(b)];
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    };
    // Fondo efectivo: se sube por los ancestros mezclando capas hasta una opaca. Los fondos con imagen o
    // gradiente se saltan y se usa su color base.
    function fondoEfectivo(el: Element): RGBA {
      const capas: RGBA[] = [];
      for (let n: Element | null = el; n; n = n.parentElement) {
        const c = leer(getComputedStyle(n).backgroundColor);
        if (c[3] > 0) capas.push(c);
        if (c[3] >= 0.999) break;
      }
      let acc: RGBA = getComputedStyle(document.documentElement).colorScheme.includes("dark") ? [18, 18, 18, 1] : [255, 255, 255, 1];
      for (let i = capas.length - 1; i >= 0; i--) acc = mezclar(capas[i], acc);
      return acc;
    }
    function opacidad(el: Element) {
      let o = 1;
      for (let n: Element | null = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
      return o;
    }

    const omitir = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "OPTION", "OPTGROUP", "HEAD", "TITLE", "META", "LINK"]);
    const sinTexto = new Set(["checkbox", "radio", "hidden", "file", "range", "color", "image", "reset"]);
    const vistos = new Set<string>();
    const contraste: string[] = [];
    let revisados = 0;
    for (const el of document.body.querySelectorAll<HTMLElement>("*")) {
      if (omitir.has(el.tagName) || el instanceof SVGElement) continue;
      let texto = "";
      if (el instanceof HTMLInputElement) texto = sinTexto.has(el.type) ? "" : el.value;
      else if (el instanceof HTMLTextAreaElement) texto = el.value;
      else if (el instanceof HTMLSelectElement) texto = el.selectedOptions[0]?.textContent ?? "";
      else texto = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent ?? "").join("").trim();
      if (!texto.trim()) continue; // sin texto (o placeholder de un campo vacío): exento
      if (el.closest('[aria-hidden="true"], :disabled, [disabled], [aria-disabled="true"], .sr-only')) continue;
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const caja = el.getBoundingClientRect();
      if (caja.width < 2 || caja.height < 2) continue;
      const estilo = getComputedStyle(el);
      const color = leer(estilo.color);
      const alfa = color[3] * opacidad(el);
      if (alfa < 0.01) continue; // texto transparente (p. ej. recortado a un degradado): no se ve como texto
      revisados++;
      const fondo = fondoEfectivo(el);
      const real = mezclar(color, fondo, alfa);
      const tam = parseFloat(estilo.fontSize);
      const grande = tam >= 24 || (tam >= 18.66 && Number(estilo.fontWeight) >= 700);
      const minimo = grande ? 3 : 4.5;
      const r = razon(real, fondo);
      if (r + 1e-9 >= minimo) continue;
      const clases = String(el.className).split(/\s+/).filter(Boolean).slice(0, 6).join(".");
      const clave = `${el.tagName}.${clases}|${estilo.color}|${texto.trim().slice(0, 20)}`;
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      const rgb = (c: RGBA) => `rgb(${c.slice(0, 3).map(Math.round).join(",")})`;
      contraste.push(`${el.tagName.toLowerCase()}.${clases} "${texto.trim().slice(0, 30)}" ${r.toFixed(2)}:1 < ${minimo} (${rgb(real)} sobre ${rgb(fondo)}, ${tam}px)`);
    }
    return { desborde, botones, contraste: contraste.slice(0, 15), revisados };
  });
}

async function revisarPantalla(page: Page, tema: Tema, nombre: string) {
  await page.waitForLoadState("networkidle");
  expect.soft(await temaDe(page), `data-theme en ${nombre}`).toBe(tema);
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/tema-${tema}-${nombre}.png`, fullPage: true });
  const { desborde, botones, contraste, revisados } = await auditar(page);
  expect.soft(revisados, `[${tema}] elementos con texto auditados en ${nombre}`).toBeGreaterThan(2);
  expect.soft(desborde, `[${tema}] desborde en ${nombre}`).toEqual([]);
  expect.soft(botones, `[${tema}] botones menores de 48px en ${nombre}`).toEqual([]);
  expect.soft(contraste, `[${tema}] contraste en ${nombre}`).toEqual([]);
}

// ---------------------------------------------------------------------------------------------
// Datos: una barbería propia con un barbero con horario y una cita reservada desde el enlace público.
// ---------------------------------------------------------------------------------------------
test("TC-20.2 registra su propia barbería y reserva una cita para tener el token de /c/", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await page.goto("/registro");
  await campo(page, "ownerName").fill(dueno.nombre);
  await campo(page, "shopName").fill(tienda.nombre);
  await campo(page, "phone").fill("300 765 4321");
  await campo(page, "email").fill(dueno.correo);
  await campo(page, "password").fill(dueno.clave);
  await boton(page, "Crear mi barbería gratis").click();
  await expect(page).toHaveURL(/\/hoy$/);

  await page.goto("/servicios");
  await boton(page, /^Corte clásico/).click();
  await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: "Corte clásico" })).toBeVisible();

  await page.goto("/equipo");
  const nuevo = formulario(page, "Agregar barbero");
  await campo(nuevo, "displayName").fill(barberoTema.nombre);
  await campo(nuevo, "email").fill(barberoTema.correo);
  await campo(nuevo, "password").fill(barberoTema.clave);
  await campo(nuevo, "commissionPercent").fill("50");
  await boton(nuevo, "Agregar barbero").click();
  await expect(page.getByRole("status").filter({ hasText: "Barbero creado" })).toBeVisible();

  await page.goto("/horarios");
  const horario = formulario(page, barberoTema.nombre);
  for (let dia = 1; dia <= 7; dia++) {
    await campo(horario, `d${dia}_on`).check();
    await campo(horario, `d${dia}_start`).fill("06:00");
    await campo(horario, `d${dia}_end`).fill("23:00");
  }
  await boton(horario, "Guardar horario").click();
  await expect(horario.getByRole("status")).toBeVisible();

  const contexto = await browser.newContext();
  const cliente = await nuevaPagina(contexto);
  await cliente.goto(`/r/${tienda.slug}`);
  await expect(cliente.getByRole("heading", { name: tienda.nombre })).toBeVisible();
  await boton(cliente, /^Corte clásico/).click();
  await boton(cliente, /Camilo$/).click();
  await boton(cliente, /Mañana/).click();
  const horas = boton(cliente, /^\d{2}:\d{2}$/);
  await expect(horas.first()).toHaveText("06:00");
  await horas.nth(8).click();
  await cliente.getByLabel("Tu nombre").fill(clienteLargo);
  await cliente.getByLabel(/Tu WhatsApp/).fill("310 555 0001");
  await boton(cliente, "Confirmar reserva").click();
  await expect(cliente.getByRole("heading", { name: /tu cita quedó reservada/ })).toBeVisible();
  await cliente.getByRole("link", { name: "Ver o cancelar mi cita" }).click();
  await expect(cliente).toHaveURL(/\/c\/[0-9a-f]{32}$/);
  tokenCita = cliente.url().split("/c/")[1];
  await contexto.close();
});

// ---------------------------------------------------------------------------------------------
// Elección por el esquema del celular
// ---------------------------------------------------------------------------------------------
// Valores que deben descartarse y dejar el tema del celular (la validación es exacta).
async function valoresInvalidos(context: BrowserContext, esperado: Tema, valores: string[]) {
  for (const valor of valores) {
    const page = await nuevaPagina(context);
    let dialogo = false;
    page.on("dialog", (d) => {
      dialogo = true;
      void d.dismiss();
    });
    await sembrar(page, valor);
    await page.goto("/entrar");
    await esperarTema(page, esperado);
    expect(await page.evaluate(() => document.documentElement.outerHTML.includes("alert(1)")), "nada se inyecta en el DOM").toBe(false);
    expect(dialogo).toBe(false);
    await page.close();
  }
}

test.describe("celular oscuro", () => {
  test.use({ colorScheme: "dark" });

  test("TC-1.1 TC-19.1 primera visita con celular oscuro: data-theme y fondo #0A1020", async ({ page }) => {
    await page.goto("/entrar");
    expect(await temaDe(page)).toBe("oscuro");
    expect(await fondoDe(page)).toBe(FONDO.oscuro);
    expect(await esquemaDe(page)).toBe("dark");
  });

  test("TC-1.2 sin tocar el botón no se escribe la clave en localStorage", async ({ page }) => {
    for (const ruta of ["/entrar", "/terminos", "/privacidad", `/r/${tienda.slug}`]) {
      await page.goto(ruta);
      expect(await temaDe(page)).toBe("oscuro");
      expect(await guardado(page), `clave tras abrir ${ruta}`).toBeNull();
    }
  });

  test("TC-2.3 un contexto nuevo en oscuro no arrastra nada de uno en claro", async ({ browser }) => {
    const claro = await browser.newContext({ colorScheme: "light" });
    const pClaro = await nuevaPagina(claro);
    await pClaro.goto("/entrar");
    await esperarTema(pClaro, "claro");
    await botonTema(pClaro).click();
    await esperarTema(pClaro, "oscuro");
    await claro.close();
    const oscuro = await browser.newContext({ colorScheme: "dark" });
    const pOscuro = await nuevaPagina(oscuro);
    await pOscuro.goto("/entrar");
    await esperarTema(pOscuro, "oscuro");
    expect(await guardado(pOscuro)).toBeNull();
    await oscuro.close();
  });

  test("TC-3.1 el botón cambia de oscuro a claro y guarda la elección", async ({ page }) => {
    await page.goto("/entrar");
    await botonTema(page).click();
    await esperarTema(page, "claro");
    expect(await guardado(page)).toBe("claro");
    expect(await fondoDe(page)).toBe(FONDO.claro);
    expect(await esquemaDe(page)).toBe("light");
  });

  test("TC-3.2 TC-3.3 TC-18.1 dos toques vuelven al original; el valor guardado es siempre válido y los textos van en español", async ({ page }) => {
    await page.goto("/entrar");
    await expect(page.getByRole("button", { name: "Cambiar a tema claro", exact: true })).toBeVisible();
    for (let i = 1; i <= 4; i++) {
      await botonTema(page).click();
      const esperado: Tema = i % 2 === 1 ? "claro" : "oscuro";
      await esperarTema(page, esperado);
      expect(["claro", "oscuro"], `valor guardado tras ${i} toques`).toContain(await guardado(page));
      expect(await guardado(page)).toBe(esperado);
      const otro = esperado === "claro" ? "oscuro" : "claro";
      await expect(page.getByRole("button", { name: `Cambiar a tema ${otro}`, exact: true })).toBeVisible();
    }
  });

  test("TC-3.4 hidratación sin desajuste con tema claro guardado y celular oscuro", async ({ page }) => {
    const errores: string[] = [];
    page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
    await sembrar(page, "claro");
    await page.goto("/entrar");
    await esperarTema(page, "claro");
    await expect(page.getByRole("button", { name: "Cambiar a tema oscuro", exact: true })).toBeVisible();
    const boton1 = botonTema(page);
    await expect(boton1.locator("svg.lucide-moon")).toBeVisible();
    await expect(boton1.locator("svg.lucide-sun")).toBeHidden();
    expect(errores).toEqual([]);
  });

  test("TC-4.1 la recarga con elección guardada ignora el celular", async ({ page }) => {
    await sembrar(page, "claro");
    await page.goto("/entrar");
    await esperarTema(page, "claro");
    await page.reload();
    await esperarTema(page, "claro");
    expect(await fondoDe(page)).toBe(FONDO.claro);
  });

  test("TC-4.3 la elección persiste en una pestaña nueva del mismo origen", async ({ page, context }) => {
    await page.goto("/entrar");
    await botonTema(page).click();
    await esperarTema(page, "claro");
    const otra = await nuevaPagina(context);
    await otra.goto("/terminos");
    await esperarTema(otra, "claro");
  });

  test("TC-5.2 TC-5.4 valores inválidos (vacío, mayúsculas, HTML, prototipo, 1 MB) caen al celular", async ({ context }) => {
    test.setTimeout(120_000);
    await valoresInvalidos(context, "oscuro", ["", "Claro", "CLARO", "azul", "<script>alert(1)</script>", "__proto__", "x".repeat(1_000_000)]);
  });

  test("TC-5.3 localStorage bloqueado: la app renderiza con el tema del celular y el botón cambia la sesión", async ({ page }) => {
    const errores: string[] = [];
    page.on("pageerror", (e) => errores.push(e.message));
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("bloqueado", "SecurityError");
        },
      });
    });
    await page.goto("/entrar");
    await esperarTema(page, "oscuro");
    await botonTema(page).click();
    await esperarTema(page, "claro");
    expect(await guardado(page)).toBe("BLOQUEADO");
    await botonTema(page).click();
    await esperarTema(page, "oscuro");
    expect(errores).toEqual([]);
  });

  test("TC-5.6 localStorage bloqueado: la elección de la sesión no se pisa al cambiar el esquema del celular", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("bloqueado", "SecurityError");
        },
      });
    });
    await page.goto("/entrar");
    await esperarTema(page, "oscuro");
    await botonTema(page).click();
    await esperarTema(page, "claro");
    for (const esquema of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: esquema });
      await page.waitForTimeout(500);
      await esperarTema(page, "claro");
    }
    expect(await guardado(page)).toBe("BLOQUEADO");
  });

  test("TC-6.1 TC-6.2 sin elección, la app sigue los cambios en vivo del celular", async ({ page }) => {
    await page.goto("/entrar");
    await esperarTema(page, "oscuro");
    for (const [esquema, esperado] of [["light", "claro"], ["dark", "oscuro"], ["light", "claro"]] as const) {
      await page.emulateMedia({ colorScheme: esquema });
      await esperarTema(page, esperado);
      expect(await guardado(page)).toBeNull();
    }
  });

  test("TC-6.3 con elección guardada no sigue al celular", async ({ page }) => {
    await sembrar(page, "oscuro");
    await page.goto("/entrar");
    await esperarTema(page, "oscuro");
    await page.emulateMedia({ colorScheme: "light" });
    await page.waitForTimeout(500);
    await esperarTema(page, "oscuro");
  });

  test("TC-8.1 data-theme y fondo ya son los correctos en domcontentloaded", async ({ page }) => {
    await sembrar(page, "claro");
    await page.goto("/entrar", { waitUntil: "domcontentloaded" });
    expect(await temaDe(page)).toBe("claro");
    expect(await fondoDe(page)).toBe(FONDO.claro);
  });

  test("TC-8.3 el script del tema va en el head antes del body, sin cookies ni red", async ({ request }) => {
    const html = await (await request.get("/entrar")).text();
    const cabeza = html.slice(0, html.indexOf("<body"));
    const script = cabeza.match(/<script>([^<]*barberad-tema[^<]*)<\/script>/)?.[1] ?? "";
    expect(script, "script inline del tema en <head>").not.toBe("");
    expect(script).not.toMatch(/cookie|fetch\(|XMLHttpRequest|sendBeacon/);
  });

  test("TC-7.1 TC-7.3 TC-7.4 el botón de tema está en las páginas públicas, la no encontrada y /c con token malo", async ({ page }) => {
    // Sin token (TC-20.2 no corrió o falló) /c/ sería una 404 que también tiene botón: no vale como prueba.
    expect(tokenCita, "token de /c/ creado por TC-20.2").not.toBe("");
    const rutas = ["/entrar", "/registro", "/recuperar", `/r/${tienda.slug}`, `/c/${tokenCita}`, "/terminos", "/privacidad"];
    for (const ruta of rutas) {
      await page.goto(ruta);
      await expect(botonTema(page), `botón de tema en ${ruta}`).toBeVisible();
    }
    for (const ruta of ["/esta-ruta-no-existe", `/c/${"0".repeat(32)}`]) {
      const respuesta = await page.goto(ruta);
      expect(respuesta?.status(), `estado de ${ruta}`).toBe(404);
      await expect(page.getByRole("heading", { name: "Esta página no existe" })).toBeVisible();
      await botonTema(page).click();
      await esperarTema(page, "claro");
      await page.goto("/entrar");
      await esperarTema(page, "claro"); // la elección es compartida
      await page.evaluate((k) => localStorage.removeItem(k), CLAVE);
    }
  });

  test("TC-7.2 la elección hecha en /entrar vale también dentro de la app", async ({ page }) => {
    await page.goto("/entrar");
    await botonTema(page).click();
    await esperarTema(page, "claro");
    await entrar(page, dueno.correo, dueno.clave);
    await esperarTema(page, "claro");
  });

  test("TC-12.1 TC-12.2 TC-12.3 el logo cambia de variante con el tema y tiene tamaño y nombre accesible", async ({ page }) => {
    await page.goto("/entrar");
    const logo = page.locator('[role="img"][aria-label="BarberAD"]:visible').first();
    await expect(logo).toBeVisible();
    for (const img of await logo.locator("img").all()) {
      await expect(img).toHaveAttribute("alt", "");
      await expect(img).toHaveAttribute("width", /^\d+$/);
      await expect(img).toHaveAttribute("height", /^\d+$/);
    }
    await expect(logo.locator("img:visible")).toHaveCount(1);
    await expect(logo.locator("img:visible")).toHaveAttribute("src", /oscuro/);
    await botonTema(page).click();
    await expect(logo.locator("img:visible")).toHaveAttribute("src", /claro/);
    await expect(logo.locator("img:visible")).toHaveCount(1);
  });

  test("TC-18.2 TC-9.5 el botón se alcanza con Tab, muestra anillo de foco de 2px y cambia con Enter y Espacio", async ({ page }) => {
    await page.goto("/entrar");
    await expect(botonTema(page)).toBeVisible();
    let enfocado = false;
    for (let i = 0; i < 20 && !enfocado; i++) {
      await page.keyboard.press("Tab");
      enfocado = await page.evaluate(() => (document.activeElement?.getAttribute("aria-label") ?? "").startsWith("Cambiar a tema"));
    }
    expect(enfocado, "el botón de tema recibe foco con Tab").toBe(true);
    const anillo = await page.evaluate(() => {
      const e = getComputedStyle(document.activeElement!);
      return { ancho: e.outlineWidth, estilo: e.outlineStyle };
    });
    expect(anillo).toEqual({ ancho: "2px", estilo: "solid" });
    await page.keyboard.press("Enter");
    await esperarTema(page, "claro");
    await page.keyboard.press("Space");
    await esperarTema(page, "oscuro");
  });

  test("TC-9.3 TC-9.4 pares de tokens límite en ambos temas", async ({ page }) => {
    await page.goto("/entrar");
    const fallos = await page.evaluate(() => {
      const luz = (hex: string) => {
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((s) => (s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const razon = (a: string, b: string) => {
        const [x, y] = [luz(a), luz(b)];
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
      };
      const pares: [string, string][] = [
        ["fg", "base"], ["fg", "surface"], ["fg-2", "surface"],
        ["fg-3", "base"], ["fg-3", "surface"], ["fg-3", "elev"], ["link", "surface"], ["link", "base"],
        ["warn", "warn-soft"], ["ok", "ok-soft"], ["err", "err-soft"], ["info", "info-soft"], ["vio", "vio-soft"],
        ["on-primary", "primary"], ["on-primary", "primary-hover"], ["on-primary", "ok-solid"], ["on-primary", "ok-solid-hover"],
        ["on-primary", "err-solid"], ["on-primary", "err-solid-hover"],
      ];
      const salida: string[] = [];
      for (const tema of ["oscuro", "claro"]) {
        document.documentElement.dataset.theme = tema;
        const estilo = getComputedStyle(document.documentElement);
        for (const [a, b] of pares) {
          const largo = (h: string) => (/^#[0-9a-f]{3}$/i.test(h) ? `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}` : h);
          const [ca, cb] = [a, b].map((n) => largo(estilo.getPropertyValue(`--c-${n}`).trim()));
          if (!/^#[0-9a-f]{6}$/i.test(ca) || !/^#[0-9a-f]{6}$/i.test(cb)) {
            salida.push(`${tema}: ${a}/${b} no son hex (${ca} / ${cb})`);
            continue;
          }
          const r = razon(ca, cb);
          if (r < 4.5) salida.push(`${tema}: ${a} ${ca} sobre ${b} ${cb} = ${r.toFixed(2)}:1`);
        }
      }
      return salida;
    });
    expect(fallos).toEqual([]);
  });
});

test.describe("celular claro", () => {
  test.use({ colorScheme: "light" });

  test("TC-2.1 TC-19.1 primera visita con celular claro: data-theme y fondo #F4F7FB", async ({ page }) => {
    await page.goto("/entrar");
    expect(await temaDe(page)).toBe("claro");
    expect(await fondoDe(page)).toBe(FONDO.claro);
    expect(await esquemaDe(page)).toBe("light");
    expect(await guardado(page)).toBeNull();
  });

  test("TC-2.2 la primera visita a una página interna ya sale en claro", async ({ page }) => {
    await entrar(page, dueno.correo, dueno.clave);
    expect(await temaDe(page)).toBe("claro");
    await page.goto("/agenda");
    expect(await temaDe(page)).toBe("claro");
    expect(await guardado(page)).toBeNull();
  });

  test("TC-4.2 elección oscura guardada con celular claro: recarga y otra página siguen oscuras", async ({ page }) => {
    await sembrar(page, "oscuro");
    await page.goto("/entrar");
    await esperarTema(page, "oscuro");
    await page.reload();
    await esperarTema(page, "oscuro");
    await page.goto("/terminos");
    await esperarTema(page, "oscuro");
  });

  test("TC-5.1 TC-5.2 valor inválido cae al celular claro", async ({ context }) => {
    await valoresInvalidos(context, "claro", ["azul", "", " oscuro", "OSCURO", "Oscuro", "oscuro "]);
  });

  test("TC-8.2 con red lenta el primer pintado ya es claro y nunca pasa por oscuro", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __temas: string[]; __fondos: string[] };
      w.__temas = [];
      w.__fondos = [];
      // Al correr este script <html> aún no existe: se observa el documento entero.
      new MutationObserver(() => w.__temas.push(document.documentElement.dataset.theme ?? "")).observe(document, {
        attributes: true,
        attributeFilter: ["data-theme"],
        subtree: true,
      });
      const cuadro = () => {
        if (document.body) w.__fondos.push(getComputedStyle(document.body).backgroundColor);
        if (w.__fondos.length < 90) requestAnimationFrame(cuadro);
      };
      requestAnimationFrame(cuadro);
    });
    await page.route(/\.css/, async (ruta) => {
      await new Promise((r) => setTimeout(r, 600));
      await ruta.continue();
    });
    await page.goto("/entrar");
    await page.waitForTimeout(500);
    const { temas, fondos } = await page.evaluate(() => {
      const w = window as unknown as { __temas: string[]; __fondos: string[] };
      return { temas: w.__temas, fondos: w.__fondos };
    });
    expect(temas, "el script fijó data-theme en claro").toContain("claro");
    expect(temas, "ningún cambio de data-theme tras fijarse").not.toContain("oscuro");
    const pintados = fondos.filter((f) => f !== "rgba(0, 0, 0, 0)");
    expect(pintados.length).toBeGreaterThan(0);
    expect(pintados, "fondos del body en cada fotograma").not.toContain(FONDO.oscuro);
    expect(new Set(pintados)).toEqual(new Set([FONDO.claro]));
  });
});

// Sin JavaScript no hay data-theme: el logo y los íconos del botón deben seguir al celular por CSS.
for (const [esquema, visible, oculta, sol] of [
  ["dark", "logo-oscuro", "logo-claro", true],
  ["light", "logo-claro", "logo-oscuro", false],
] as const) {
  test.describe(`sin JavaScript, celular ${esquema === "dark" ? "oscuro" : "claro"}`, () => {
    test.use({ javaScriptEnabled: false, colorScheme: esquema });

    test(`${esquema === "dark" ? "TC-12.5" : "TC-12.6"} sin JS el logo y el ícono del botón siguen al celular (${esquema})`, async ({ page }) => {
      await page.goto("/entrar");
      expect(await temaDe(page), "sin JS no hay data-theme").toBeNull();
      // El primer logo con tamaño (el otro es de pantalla ancha y está oculto a 375 px).
      const logo = page.locator('[role="img"][aria-label="BarberAD"]:visible').first();
      await expect(logo.locator(`.${visible}`)).toBeVisible();
      await expect(logo.locator(`.${oculta}`)).toBeHidden();
      const boton1 = page.locator('button[aria-label^="Cambiar"]').first();
      await expect(boton1).toBeVisible();
      const icono = (clase: string) => boton1.locator(`svg.${clase}`);
      await expect(icono(sol ? "icono-sol" : "icono-luna")).toBeVisible();
      await expect(icono(sol ? "icono-luna" : "icono-sol")).toBeHidden();
      const caja = (await icono(sol ? "icono-sol" : "icono-luna").boundingBox())!;
      expect(caja.width, "ancho del ícono").toBeGreaterThan(0);
      expect(caja.height, "alto del ícono").toBeGreaterThan(0);
    });
  });
}

test.describe("celular sin soporte de esquema", () => {
  // Chromium trata "no-preference" como claro; para simular un navegador que no avisa el esquema,
  // matchMedia responde que ninguna consulta coincide.
  test("TC-1.3 si el celular no dice que es claro no se usa el claro", async ({ page }) => {
    await page.addInitScript(() => {
      window.matchMedia = (consulta: string) =>
        ({ matches: false, media: consulta, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }) as MediaQueryList;
    });
    await page.goto("/entrar");
    expect(await temaDe(page)).toBe("oscuro");
    expect(await fondoDe(page)).toBe(FONDO.oscuro);
  });
});

// ---------------------------------------------------------------------------------------------
// Dueño: encabezado, menú lateral y recorrido alternando el tema
// ---------------------------------------------------------------------------------------------
test.describe("dueño con celular oscuro", () => {
  test.use({ colorScheme: "dark" });

  test("TC-10.2 TC-11.2 TC-18.1 TC-18.3 el botón mide 48x48 y no se solapa con el avatar; sin nombres duplicados", async ({ page }) => {
    await entrar(page, dueno.correo, dueno.clave);
    const boton1 = botonTema(page);
    await expect(boton1).toBeVisible();
    const caja = (await boton1.boundingBox())!;
    expect(caja.width).toBeGreaterThanOrEqual(47.5);
    expect(caja.height).toBeGreaterThanOrEqual(47.5);
    const cuenta = (await page.getByRole("link", { name: "Mi cuenta", exact: true }).boundingBox())!;
    expect(caja.x + caja.width, "el botón de tema queda a la izquierda del avatar").toBeLessThanOrEqual(cuenta.x + 0.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    for (const nombre of ["Mi cuenta", "Atrás", "Salir de BarberAD"]) {
      expect(await page.getByRole("button", { name: nombre, exact: true }).or(page.getByRole("link", { name: nombre, exact: true })).count(), nombre).toBeLessThanOrEqual(1);
    }
    // Menú lateral (pantalla ancha): la variante con etiqueta también mide al menos 48 px.
    await page.setViewportSize({ width: 1280, height: 800 });
    const lateral = botonTema(page);
    await expect(lateral).toBeVisible();
    expect((await lateral.boundingBox())!.height).toBeGreaterThanOrEqual(47.5);
    await expect(lateral).toContainText("Tema claro");
    await expect(lateral).toHaveAccessibleName("Cambiar a tema claro");
    for (const nombre of ["Mi cuenta", "Atrás", "Salir de BarberAD"]) {
      expect(await page.getByRole("button", { name: nombre, exact: true }).or(page.getByRole("link", { name: nombre, exact: true })).count(), `${nombre} (ancho)`).toBeLessThanOrEqual(1);
    }
    await lateral.click();
    await esperarTema(page, "claro");
    await expect(lateral).toContainText("Tema oscuro");
  });

  test("TC-X.1 el tema se mantiene entre navegaciones al alternarlo en cada pantalla", async ({ page }) => {
    test.setTimeout(120_000);
    await entrar(page, dueno.correo, dueno.clave);
    let esperado: Tema = "oscuro";
    for (const ruta of ["/hoy", "/agenda", "/cobrar", "/equipo", "/cuenta", "/reportes"]) {
      await page.goto(ruta);
      await esperarTema(page, esperado);
      await botonTema(page).click();
      esperado = esperado === "oscuro" ? "claro" : "oscuro";
      await esperarTema(page, esperado);
      expect(await guardado(page)).toBe(esperado);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Barrido de páginas a 375 px en ambos temas
// ---------------------------------------------------------------------------------------------
for (const [tema, esquema, caso] of [
  ["oscuro", "dark", "TC-9.1"],
  ["claro", "light", "TC-9.2"],
] as const) {
  test.describe(`barrido en tema ${tema}`, () => {
    test.use({ colorScheme: esquema });

    test(`${caso} TC-10.1 TC-10.3 TC-11.1 TC-11.3 TC-X.3 desborde, botones de 48px y contraste en tema ${tema}`, async ({ page }) => {
      test.setTimeout(300_000);
      expect(tokenCita, "token de /c/ creado por TC-20.2").not.toBe("");
      const publicas: [string, string][] = [
        ["entrar", "/entrar"],
        ["registro", "/registro"],
        ["recuperar", "/recuperar"],
        ["terminos", "/terminos"],
        ["privacidad", "/privacidad"],
        ["r-servicio", `/r/${tienda.slug}`],
        ["c-cita", `/c/${tokenCita}`],
        ["no-encontrada", "/esta-ruta-no-existe"],
      ];
      for (const [nombre, ruta] of publicas) {
        await page.goto(ruta);
        await revisarPantalla(page, tema, nombre);
      }

      // La reserva pública paso a paso: hora y datos del cliente.
      await page.goto(`/r/${tienda.slug}`);
      await boton(page, /^Corte clásico/).click();
      await boton(page, /Camilo$/).click();
      await boton(page, /Mañana/).click();
      const horas = boton(page, /^\d{2}:\d{2}$/);
      await expect(horas.first()).toHaveText("06:00");
      await revisarPantalla(page, tema, "r-hora");
      await horas.nth(8).click();
      await expect(page.getByLabel("Tu nombre")).toBeVisible();
      await revisarPantalla(page, tema, "r-datos");

      await entrar(page, dueno.correo, dueno.clave);
      const internas: [string, string][] = [
        ["hoy", "/hoy"],
        ["agenda", "/agenda"],
        ["agenda-manana", `/agenda?dia=${manana}`],
        ["cobrar", "/cobrar"],
        ["clientes", "/clientes"],
        ["avisos", "/avisos"],
        ["equipo", "/equipo"],
        ["horarios", "/horarios"],
        ["servicios", "/servicios"],
        ["inventario", "/inventario"],
        ["gastos", "/gastos"],
        ["liquidar", "/liquidar"],
        ["reportes", "/reportes"],
        ["plan", "/plan"],
        ["mas", "/mas"],
        ["cuenta", "/cuenta"],
      ];
      for (const [nombre, ruta] of internas) {
        await page.goto(ruta);
        await revisarPantalla(page, tema, nombre);
      }

      // Panel del barbero (barber-home y demás): mismo barrido con su propia sesión.
      await page.context().clearCookies();
      await entrar(page, barberoTema.correo, barberoTema.clave);
      for (const [nombre, ruta] of [["barbero-hoy", "/hoy"], ["barbero-agenda", "/agenda"], ["barbero-cuenta", "/cuenta"]]) {
        await page.goto(ruta);
        await expect(page, `el barbero se queda en ${ruta}`).toHaveURL(new RegExp(`${ruta}$`));
        await revisarPantalla(page, tema, nombre);
      }
    });
  });
}
