export function appUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

type Message = { to: string; subject: string; text: string; html: string };

function smtpConfig() {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASSWORD?.replace(/\s+/g, "");
  if (!user || !pass) return null;
  return {
    host: process.env.SMTP_HOST?.trim() || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT ?? 465),
    user,
    pass,
  };
}

// Para entender un rechazo de Gmail sin mostrar la clave: su largo y si tiene la forma de una contraseña de
// aplicación (16 letras minúsculas). Nunca incluye la clave ni el correo completo.
export function smtpDiagnostic(user: string, pass: string) {
  const [name = "", domain = ""] = user.split("@");
  const odd = pass.replace(/[a-z]/g, "").length;
  const shape = /^[a-z]{16}$/.test(pass) ? "tiene la forma de una contraseña de aplicación" : "NO son 16 letras minúsculas";
  return `usuario ${name.slice(0, 2)}***@${domain}; clave de ${pass.length} caracteres, ${odd} que no son letras minúsculas; ${shape}`;
}

export function mailConfigured() {
  return Boolean(smtpConfig() || process.env.RESEND_API_KEY?.trim());
}

// Envía por SMTP (Gmail con contraseña de aplicación) si están SMTP_USER y SMTP_PASSWORD; si no, con Resend
// (RESEND_API_KEY). Sin ninguno, en local el mensaje sale en la consola. Nunca lanza: quien pide un código
// recibe la misma respuesta pase lo que pase, y el fallo queda en el registro.
async function deliver(message: Message, localNote: string) {
  const smtp = smtpConfig();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!smtp && !resendKey) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[BarberAD] ${localNote}`);
    } else {
      console.warn("[BarberAD] No hay correo configurado (SMTP_USER y SMTP_PASSWORD, o RESEND_API_KEY): el mensaje no se envió.");
    }
    return;
  }
  try {
    if (smtp) {
      const { createTransport } = await import("nodemailer");
      const transport = createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.port === 465,
        auth: { user: smtp.user, pass: smtp.pass },
        connectionTimeout: 10_000,
        socketTimeout: 10_000,
      });
      // Gmail solo deja enviar como la misma cuenta, así que el remitente por defecto es esa dirección.
      const from = process.env.MAIL_FROM?.trim() || `BarberAD <${smtp.user}>`;
      await transport.sendMail({ from, to: message.to, subject: message.subject, text: message.text, html: message.html });
      return;
    }
    const from = process.env.MAIL_FROM?.trim() || "BarberAD <onboarding@resend.dev>";
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [message.to], subject: message.subject, text: message.text, html: message.html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) console.error(`[BarberAD] Resend respondió ${response.status}: ${(await response.text()).slice(0, 300)}`);
  } catch (error) {
    console.error(
      "[BarberAD] No se pudo enviar el correo:",
      error instanceof Error ? error.message : error,
      smtp ? `(${smtpDiagnostic(smtp.user, smtp.pass)})` : "",
    );
  }
}

export async function sendPasswordReset(email: string, link: string) {
  const text = `Hola:\n\nPara crear una contraseña nueva en BarberAD, abre este enlace:\n${link}\n\nVence en 30 minutos y sirve una sola vez. Si no lo pediste, ignora este correo: tu contraseña sigue igual.`;
  const html = `<p>Hola:</p><p>Para crear una contraseña nueva en BarberAD, toca el botón:</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;background:#2563EB;color:#FFFFFF;border-radius:10px;text-decoration:none;font-weight:600">Crear contraseña nueva</a></p>
<p style="color:#64748B">Vence en 30 minutos y sirve una sola vez. Si no lo pediste, ignora este correo: tu contraseña sigue igual.</p>`;
  await deliver(
    { to: email, subject: "Crea tu contraseña nueva en BarberAD", text, html },
    `Enlace para restablecer la contraseña de ${email}: ${link}`,
  );
}

// Correo con el código de 4 dígitos.
export async function sendCodeEmail(to: string, code: string, reason: "reset" | "admin") {
  const what = reason === "admin" ? "entrar al panel de administrador de BarberAD" : "recuperar tu contraseña de BarberAD";
  const text = `Tu código para ${what} es ${code}.\n\nVale 10 minutos y sirve una sola vez. Si no lo pediste, ignora este correo y no se lo des a nadie.`;
  const html = `<p>Tu código para ${what} es:</p>
<p style="font-size:34px;font-weight:700;letter-spacing:8px;margin:12px 0">${escapeHtml(code)}</p>
<p style="color:#64748B">Vale 10 minutos y sirve una sola vez. Si no lo pediste, ignora este correo y no se lo des a nadie.</p>`;
  await deliver({ to, subject: `Tu código de BarberAD: ${code}`, text, html }, `Código para ${what} enviado a ${to}: ${code}`);
}
