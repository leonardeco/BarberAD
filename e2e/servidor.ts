// Levanta la app para las pruebas de Playwright: compilada, con una base desechable en data/e2e
// (puerto 5434) y sin leer .env.local, para que nunca salga un correo ni un cobro de verdad.
import { spawn, spawnSync } from "node:child_process";
import { PUERTO, entorno } from "./entorno";

async function main() {
  Object.assign(process.env, entorno);
  delete process.env.DATABASE_URL;
  delete process.env.DATABASE_ADMIN_URL;

  const { migrate } = await import("../src/server/migrate");
  await migrate("barberad_test", { fresh: true });

  const build = spawnSync("npx", ["next", "build"], { stdio: "inherit", shell: true, env: process.env });
  if (build.status !== 0) process.exit(build.status ?? 1);

  const app = spawn("npx", ["next", "start", "-p", String(PUERTO)], { stdio: "inherit", shell: true, env: process.env });
  app.on("exit", (code) => process.exit(code ?? 0));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
