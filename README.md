<p align="center">
  <img src="public/brand/logo-completo-claro.png" alt="BarberAD" width="280">
</p>

<p align="center">
  La cuenta de los cortes de una barbería, para llevarla de pie y con el celular en la mano.
</p>

El dueño registra la barbería, arma la carta de servicios, mete al equipo y lleva la cuenta de cuántos cortes se hicieron, cuánto se cobró y cuánto le toca a cada quien. El dueño o el barbero anota cada corte con su valor; la comisión sale sola. Cada barbero entra con su correo y solo ve lo suyo. No hay cierre de caja: se cobra a cualquier hora.

![Panel del día visto por el dueño](docs/screenshots/hoy.png)

<table>
  <tr>
    <td width="68%"><img src="docs/screenshots/cobrar.png" alt="Cobro de un corte"></td>
    <td width="32%"><img src="docs/screenshots/barbero-movil.png" alt="Lo que ve el barbero en el celular"></td>
  </tr>
  <tr>
    <td>Cobrar: servicio, monto y pago, con la propina aparte.</td>
    <td>El barbero en el celular: su comisión del día.</td>
  </tr>
</table>

## Arrancar

Hace falta Node.js 20 o superior.

```bash
npm install
npm run dev
```

Abre http://localhost:3000

`npm run dev` enciende Postgres en esta máquina, crea la base `barberad` si no existe, aplica las migraciones y levanta la app. Los datos quedan en `data/` y no se suben. El puerto es el 5433, para no chocar con un Postgres que ya tengas. La primera vez descarga el binario y puede tardar.

Entra por http://localhost:3000/registro. La contraseña pide al menos 8 caracteres.

## Qué se puede hacer

**El dueño**

- **Registro.** Su nombre, el de la barbería, su WhatsApp, el correo y la contraseña, o con un toque en "Continuar con Google". Sin tarjeta.
- **Plan.** Uno solo, con todo incluido: barberos y reservas sin límite, **$20.000 al mes**, pagado por adelantado con Wompi (tarjeta, PSE, Nequi). Se activa cuando Wompi confirma el pago y no se renueva solo. Por ahora no se bloquea nada por falta de pago: cuando quieras exigirlo, se redefine `app_is_pro` en una migración nueva según `plan_until`.
- **Guía de inicio.** Al entrar, Hoy muestra cuatro pasos: armar la carta, cobrar el primer corte, sumar al equipo y completar los datos de la barbería. Se marcan solos y la guía desaparece cuando están todos, o antes si la oculta.
- **Servicios.** Nombre, duración y precio en pesos enteros. Trae plantillas de un toque (corte clásico, fade, barba, corte + barba, infantil, cejas) y cada servicio se puede editar o eliminar. Eliminarlo lo saca de la carta sin tocar los cobros ni las citas que ya tiene.
- **Equipo.** Cada barbero con su correo, una contraseña inicial y su porcentaje de comisión. Después puede cambiarle la comisión, que aplica desde el siguiente cobro, ponerle una contraseña nueva si la olvidó, desactivarlo y volver a activarlo (entra con el mismo correo; en Gratis respeta el límite de 2 barberos).
- **Hoy.** Las citas que faltan por atender, con botón para cobrarlas. Lo cobrado por método de pago, el ticket promedio, las comisiones que se le deben al equipo, los descuentos con su motivo y lo que hizo cada barbero.
- **Reportes.** Hoy, ayer, esta semana, este mes, el mes pasado o un rango de fechas. Lo principal es **cuánto le queda a la barbería**: lo cobrado menos las comisiones del equipo (lo que cobra el dueño con sus manos es todo de la barbería, y las propinas son de los barberos). Compara contra el período anterior y muestra cortes, ticket promedio, métodos de pago, día a día, por servicio y por barbero (su comisión, lo que deja a la barbería y qué tanto se llenó su agenda), y cuántas citas se atendieron, no vinieron o se cancelaron. Se baja a Excel.
- **Liquidar comisiones.** Lo que se le debe a cada barbero desde su último pago: comisión más propinas. Al marcarlo como pagado queda registrado con los cobros exactos que cubre; un cobro no se paga dos veces y uno que entre mientras se liquida queda para el siguiente pago.
- **Inventario.** Dos tipos: *para vender* (precio de venta, costo, unidades, mínimo y comisión opcional para el barbero) e *insumos* que se gastan en la silla (cuchillas, talco, toallas: solo costo y unidades, no se venden y no salen en Cobrar). Cada compra de un insumo se anota sola como gasto del local, con su costo. Se agregan, editan y eliminan; las entradas de mercancía suman, y el uso en la silla o una corrección de conteo restan con motivo. Las existencias nunca se escriben a mano: salen de esos movimientos, que no se borran. Avisa en Hoy cuando algo llega a su mínimo.
- **Venta de productos.** En Cobrar, el dueño o el barbero agrega productos al cobro del corte o vende solo productos. No deja vender más de lo que hay, ni aunque dos vendan el último al tiempo. Lo vendido entra en Hoy, en Reportes (con la ganancia de cada producto: venta menos costo y comisión) y en la liquidación del barbero. Anular el corte anula sus productos y devuelve las unidades; una venta suelta se anula desde Hoy.
- **Comisión por servicio.** Opcional: por ejemplo 50% en cortes y 30% en barba. Si el servicio no la tiene, se usa la del barbero.
- **Varios servicios en un cobro.** Corte más cejas, por ejemplo: un solo cobro, con la comisión de cada servicio según su porcentaje.
- **Gastos y vales.** El dueño escribe una vez cuánto paga de **arriendo y servicios** al mes: se resta solo en los reportes, repartido por días. Además anota los gastos sueltos y los adelantos a los barberos. Reportes muestra la ganancia real y los vales se descuentan al liquidar; si no alcanza, el resto queda para el siguiente pago. No se borran: se anulan con motivo.
- **Cobrar a nombre de un barbero.** El dueño elige quién atendió; el cobro y la comisión quedan a nombre de ese barbero.
- **Anular un cobro.** Si se cobró mal, el dueño lo anula desde Hoy con un motivo. El cobro no se borra: queda tachado en "Anulados hoy" y deja de contar en los reportes y la liquidación. Si venía de una cita, la cita vuelve a quedar por cobrar. No se puede anular si la comisión ya se le pagó al barbero.
- **Mi cuenta.** Teléfono, dirección, Instagram y una descripción de la barbería, que salen en la página pública, y el cambio de contraseña. Cada persona del equipo, también el dueño, sube **su foto**; el dueño sube además el **logo** de la barbería y puede quitar la foto de un barbero desde Equipo. El celular reduce la imagen a un JPEG de unos 30 KB antes de subirla y se guarda en la misma base de datos (máximo 150 KB, la base rechaza lo que no sea JPEG). La foto reemplaza las iniciales en la app, y el logo y las fotos salen en la página de reservas; las imágenes son públicas y solo se sirven las de gente activa.

- **Agenda.** El día de cada barbero con sus citas, quién reservó en línea, botón de WhatsApp y cancelar. Desde ahí también se agenda a mano: solo el día, la hora y el barbero son obligatorios. Sin servicio la cita ocupa 30 minutos y el servicio se elige al cobrar; sin WhatsApp no se crea ficha de cliente ni hay avisos.
- **Enlace de reservas.** Cada barbería tiene su página pública (`/r/nombre-de-la-barberia`), con su descripción, dirección y botón de mapa, horario, WhatsApp e Instagram, y una vista previa con imagen al compartirla por WhatsApp. En ella el cliente elige servicio, barbero o "con quien esté libre", día y hora, y deja su nombre y WhatsApp. Solo ve horas libres dentro del horario, y la base de datos impide que dos citas del mismo barbero se crucen. Un mismo número puede tener máximo 3 citas pendientes.
- **Turnos sin cita.** Quien llega se anota en la fila de hoy, en Agenda; un barbero lo toma y de ahí pasa a cobro.
- **Reprogramar y bloquear.** Una cita se mueve de hora o de día sin cancelarla, y se bloquean horas o días (almuerzo, permiso, vacaciones). El dueño lo hace con todos y cada barbero con lo suyo.
- **Horarios.** Quién recibe citas y de qué hora a qué hora trabaja cada día. Los barberos nuevos arrancan de lunes a sábado, de 9:00 a 19:00; el dueño también, si al registrarse marca que atiende.
- **De la cita al cobro.** Cada cita pasa de reservada a confirmada, en silla y atendida. "Terminar y cobrar" abre el cobro con el servicio, el barbero y el precio de la cita; al confirmar, la cita queda atendida y no se puede cobrar dos veces. Si el dueño cobra la cita de un barbero, el cobro y la comisión quedan a nombre del barbero. "No vino" se marca cuando ya pasó la hora. El botón de WhatsApp abre un mensaje listo para confirmar la cita.
- **Avisos por WhatsApp (sin costo).** Una lista de mensajes por enviar: el recordatorio para las citas de mañana, el de las citas de las próximas 3 horas, el "gracias por venir" con el enlace para volver a reservar, y el "hace rato no vienes" para clientes que no vuelven hace más de 3 semanas. Cada botón abre WhatsApp con el mensaje escrito y queda anotado como enviado. El dueño puede cambiar los textos. Hoy avisa cuántos hay pendientes.
- **El cliente cancela solo.** El recordatorio y la confirmación de la reserva traen un enlace donde el cliente ve su cita y la puede cancelar; la hora queda libre y en la agenda sale "Canceló el cliente".
- **Clientes.** Se crean solos al reservar. Visitas, próxima cita, notas y WhatsApp.

**El barbero**

- **Cobrar.** Servicio, valor y método: efectivo, transferencia o tarjeta. Si el valor baja del precio, pide el motivo del descuento. La propina va aparte y no entra en la comisión.
- **Mi panel.** Su comisión, cortes, lo cobrado, propinas y descuentos por día, semana, mes, mes pasado o un rango de fechas, comparado con el período anterior. Muestra el día a día, lo que hizo por servicio, sus citas, sus cobros (los anulados salen tachados y no cuentan), **lo que le deben** desde su último pago y los pagos que ha recibido. No ve lo de los demás. El dueño ve el mismo panel de cada barbero desde Reportes → "Ver su panel".
- **Agenda.** Solo la suya. Puede agendar, reprogramar y cancelar sus propias citas, bloquear sus horas y atender la fila de turnos sin cita.
- **Avisos.** Los recordatorios y agradecimientos de sus propias citas.

**Cualquiera**

- **Instalar la app.** En el celular se agrega a la pantalla de inicio como una app, con su ícono y accesos directos a Cobrar y Agenda.
- **Términos y política de datos.** En `/terminos` y `/privacidad` (Ley 1581 de 2012). Quien reserva autoriza el uso de su nombre y WhatsApp para gestionar la cita.
- **Recuperar la contraseña.** Pide un código de 4 números a su correo. Vale 10 minutos, sirve una sola vez, se anula a los 5 intentos fallidos y al usarlo cierra la sesión en todos los dispositivos. Los enlaces de recuperación anteriores siguen funcionando.

**El administrador**

- **Panel de administrador** (`/admin`). Tu correo, el de `ADMIN_EMAILS`, abre un panel con todas las barberías: cuántas hay, cuántas están activas, lo cobrado y los cortes de los últimos 30 días, usuarios, plan Pro e ingresos, reservas en línea, porcentaje de citas en que el cliente no vino, y gráficas por día. Muestra también en qué paso se quedan las barberías nuevas (carta, equipo, primera reserva, primer cobro) y una lista para buscarlas, con su dueño, su plan y su actividad. No muestra clientes ni cobros individuales.
- **Entrada con código.** Aunque tu correo coincida, el panel solo abre después de escribir un código de 4 números que llega a `ADMIN_RECOVERY_EMAIL`. Vale 8 horas por sesión. Así, si alguien se registra antes con tu correo, no consigue el panel.
- **Tu recuperación.** El código para recuperar tu contraseña también llega a `ADMIN_RECOVERY_EMAIL`.
- **Cortesía.** "Agregar una barbería de cortesía" crea la cuenta del dueño y su barbería con meses de plan regalados (1, 3, 6 o 12); ves un código de 4 números que le das al dueño para que cree su propia contraseña desde "Recuperar contraseña". En cada barbería, "Regalar meses" suma meses al tiempo que le quede. Cada regalo queda anotado con su motivo, y en la lista aparece como "cortesía".
- **Soporte a un dueño.** En cada barbería, "Dar código de recuperación al dueño" genera un código que ves tú; se lo das al dueño y lo escribe en "Recuperar contraseña" con su correo.

## Tema y marca

- Tema claro y oscuro: la primera vez la app sigue el del celular. El botón sol/luna lo cambia y el navegador recuerda la elección.
- Los colores viven como tokens en `src/app/globals.css`. Los componentes no usan colores hex; las únicas excepciones son `auth-extras.tsx` (logo de Google) y `photo-field.tsx` (canvas).
- El logo original está en `docs/brand/logo-original.jpg` y las imágenes derivadas en `public/brand/`.

## Cómo se cuidan los datos

- Cada barbería solo lee y escribe lo suyo. Lo hace cumplir Postgres con seguridad por filas, no solo el código: la app entra con un rol que no puede saltársela.
- Un cobro no se edita ni se borra después de guardado.
- Las contraseñas se guardan con hash. La sesión y los enlaces de recuperación se guardan como hash del token, nunca el token.
- El correo de recuperación responde lo mismo exista o no la cuenta.

## Configuración

`.env.example` trae valores para esta máquina y se lee solo. Para cambiarlos, copia ese archivo a `.env.local`. Lo que esté en `.env.local` pisa el ejemplo y no entra al repositorio.

| Variable | Para qué sirve |
| --- | --- |
| `PG_PORT` | Puerto de Postgres. Por defecto `5433`. |
| `PG_SUPER_PASSWORD` | Clave del usuario que crea la base. |
| `PG_APP_PASSWORD` | Clave del rol con el que entra la app. |
| `SESSION_SECRET` | Secreto con el que se guarda la sesión. |
| `APP_URL` | Dirección pública de la app, para armar el enlace de recuperación. |

En local, sin correo configurado (`SMTP_USER` y `SMTP_PASSWORD`, o `RESEND_API_KEY`), el código para recuperar la contraseña sale en la consola donde corre `npm run dev`.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Migra y abre el servidor en el puerto 3000. |
| `npm test` | Comprueba que una barbería no vea ni edite lo de otra, que un cobro no se pueda cambiar, que los enlaces de recuperación sirvan una sola vez y que los montos respeten sus topes. Usa la base `barberad_test`. |
| `npm run typecheck` | Revisa los tipos de todo el proyecto, pruebas incluidas. |
| `npm run test:e2e` | Crea una barbería en un celular de 375 px (Playwright) y recorre toda la app. Usa su propia base en `data/e2e`, no lee `.env.local` y no envía correos ni cobra. La primera vez: `npx playwright install chromium`. |
| `npm run db:migrate` | Aplica las migraciones pendientes sobre `barberad`. |
| `npm run build` | Compila. |
| `npm start` | Sirve la compilación, como en producción: exige un `SESSION_SECRET` propio. No enciende Postgres: para trabajar, usa `npm run dev`. |

Las migraciones viven en `db/migrations/` y se aplican en orden. Cada una corre una sola vez.

### Si no arranca Postgres

El Postgres embebido no corre como `root` (es lo normal dentro de un contenedor o un CI): usa un usuario sin privilegios. Además `initdb` pide el locale `en_US.UTF-8`; en una imagen mínima se crea con `localedef -i en_US -f UTF-8 en_US.UTF-8`.

## Límites

Un cobro, un precio o una propina pueden llegar hasta $10.000.000. Los nombres, hasta 80 caracteres; el motivo de un descuento, hasta 120; la contraseña, entre 8 y 200.

## Publicar

La app corre en cualquier sitio que sirva Next.js (Vercel, Railway, Render, un VPS) con un Postgres administrado. Este es el camino con Vercel y Neon:

1. **Base de datos.** Crea un proyecto en [Neon](https://neon.tech) y copia la cadena de conexión del dueño de la base (la que trae `neondb_owner`). Esa es `DATABASE_ADMIN_URL`.
2. **Migrar.** Desde tu máquina, una vez y después de cada actualización:
   ```bash
   DATABASE_ADMIN_URL="postgresql://neondb_owner:…@…neon.tech/neondb?sslmode=require" \
   PG_APP_PASSWORD="una-clave-larga-para-la-app" \
   npm run db:migrate
   ```
   Crea el rol `barberad_app`, con el que entra la app y que no puede saltarse la seguridad por filas, y aplica las migraciones que falten.
3. **Correo.** Los códigos salen desde una cuenta de Gmail. En esa cuenta activa la verificación en dos pasos y crea una contraseña de aplicación en https://myaccount.google.com/apppasswords. Esa cuenta va en `SMTP_USER` y la contraseña de 16 letras en `SMTP_PASSWORD`. Gmail permite unos 500 correos al día. Si más adelante tienes dominio propio, puedes usar Resend en su lugar con `RESEND_API_KEY`.
4. **Vercel.** Importa el repositorio y define las variables de abajo. La app usa la misma `DATABASE_ADMIN_URL` para saber a qué servidor ir, pero entra con `barberad_app`. Si usas el host con `-pooler` de Neon, se ajusta solo.

| Variable | Para qué sirve |
| --- | --- |
| `DATABASE_ADMIN_URL` | Cadena de conexión del dueño de la base. Con ella se migra y de ella sale el servidor al que entra la app. |
| `PG_APP_PASSWORD` | Clave del rol `barberad_app`. La misma con la que migraste. |
| `DATABASE_URL` | Opcional: la cadena completa con la que entra la app, si prefieres darla tú. |
| `SESSION_SECRET` | Obligatorio en producción: al menos 32 caracteres. Sácalo con `openssl rand -base64 48`. Con el de ejemplo, la app no arranca. |
| `APP_URL` | La dirección pública, por ejemplo `https://barberad.co`. Arma los enlaces de reservas, de citas y de recuperación. |
| `SMTP_USER` | Cuenta de Gmail que envía los códigos de recuperación. |
| `SMTP_PASSWORD` | Contraseña de aplicación de esa cuenta (no la contraseña normal de Gmail). |
| `SMTP_HOST`, `SMTP_PORT` | Opcionales. Por defecto `smtp.gmail.com` y `465`. |
| `MAIL_FROM` | Opcional. Por defecto `BarberAD <SMTP_USER>`; Gmail solo deja enviar como esa misma cuenta. |
| `RESEND_API_KEY` | Alternativa a Gmail: clave de Resend, con `MAIL_FROM` en un dominio verificado. Si están las dos, se usa Gmail. |
| `PG_MAX` | Opcional: conexiones por instancia. Por defecto 3 con base remota. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Activan "Continuar con Google". Créalos en Google Cloud → Credenciales → ID de cliente OAuth (aplicación web), con la URI de redirección `<APP_URL>/auth/google/callback`. |
| `WOMPI_PUBLIC_KEY`, `WOMPI_INTEGRITY_SECRET`, `WOMPI_EVENTS_SECRET` | Activan el pago del plan. Salen del panel de Wompi → Desarrolladores → Secretos para integración técnica: llave pública, secreto de integridad y secreto de eventos. En ese mismo panel, la URL de eventos es `<APP_URL>/api/wompi`. Prueba primero con las llaves de Sandbox (`pub_test_…`) y la tarjeta de prueba de Wompi; después cambia a las de Producción (`pub_prod_…`). El aviso de Wompi no llega a `localhost`: pruébalo en una URL pública, como la vista previa de Vercel. |
| `ADMIN_EMAILS` | Correos de administrador, separados por coma. Van en `.env.local` y en Vercel, no en el código: el repositorio es público. |
| `ADMIN_RECOVERY_EMAIL` | Correo donde llegan los códigos del administrador. |
| `PLAN_PRO_PRICE` | Precio del plan en pesos por mes. Por defecto 20000. |
| `LEGAL_NAME`, `LEGAL_ID`, `LEGAL_EMAIL`, `LEGAL_ADDRESS`, `LEGAL_CITY` | Quién responde por los datos en los Términos y la Política. Mientras falten, esas páginas muestran el dato entre corchetes. |

**Lo que ya protege la app en producción**

- Límite de intentos: 5 fallos de un correo o 30 desde una IP en 15 minutos bloquean la entrada por un rato; los enlaces de recuperación se limitan a 3 por correo por hora, y las reservas a 15 por IP por hora.
- La sesión y los enlaces viajan solo por HTTPS, y los enlaces con token no se filtran como referrer.

**Lo que falta**

- **Correo y pagos.** Faltan las variables de Gmail (`SMTP_USER`, `SMTP_PASSWORD`) y las llaves de Wompi en Vercel.
- **Revisar los textos legales con un abogado** antes de publicar, y llenar las variables `LEGAL_*`.

- Copias de seguridad: Neon guarda historial para restaurar; revisa cuántos días incluye tu plan.
- Monitoreo de errores (por ejemplo, Sentry).

## Lo que sigue

- **Cobrar sin señal.** Si se va la señal, el cobro no se guarda. La clave del cobro ya permite reintentar sin duplicar; falta guardarlo en el celular y enviarlo al volver.
- **Fotos de los cortes** y una galería en la página pública (necesita un servicio de almacenamiento de archivos; las fotos de perfil y el logo ya están).
- **Renovación automática** del plan (cobro recurrente con tarjeta guardada en Wompi).
- Envío automático de los recordatorios con la API de WhatsApp Business (hoy los envía el barbero con un toque).
