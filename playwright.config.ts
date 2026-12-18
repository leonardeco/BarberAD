import { defineConfig, devices } from "@playwright/test";
import { URL_APP } from "./e2e/entorno";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  // La app se usa de pie con el celular: se prueba a 375 px.
  projects: [{ name: "celular", use: { ...devices["Pixel 7"], viewport: { width: 375, height: 812 } } }],
  use: { baseURL: URL_APP, locale: "es-CO", timezoneId: "America/Bogota", colorScheme: "dark" },
  webServer: { command: "npx tsx e2e/servidor.ts", url: `${URL_APP}/entrar`, timeout: 400_000, reuseExistingServer: false },
});
