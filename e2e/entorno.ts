// Variables de las pruebas de Playwright. Todas son de mentira: ninguna sirve fuera de este computador.
export const PUERTO = 3100;
export const URL_APP = `http://localhost:${PUERTO}`;
export const WOMPI_EVENTOS = "test_events_e2e";

export const entorno: Record<string, string> = {
  BARBERAD_SIN_ENV_LOCAL: "1",
  PG_DATABASE: "barberad_test",
  PG_PORT: "5434",
  PG_DATA_DIR: "data/e2e",
  SESSION_SECRET: "secreto-solo-para-pruebas-e2e-0123456789abcdef",
  APP_URL: URL_APP,
  // Vacías para que Next tampoco tome las de .env.local.
  SMTP_USER: "",
  SMTP_PASSWORD: "",
  RESEND_API_KEY: "",
  ADMIN_EMAILS: "",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  WOMPI_PUBLIC_KEY: "pub_test_e2e",
  WOMPI_INTEGRITY_SECRET: "test_integrity_e2e",
  WOMPI_EVENTS_SECRET: WOMPI_EVENTOS,
};
