# Plan de trabajo de BarberAD

Fecha: 3 de diciembre de 2026. Todo se construye y se prueba primero en local; nada se publica sin una decisión aparte.

## 1. En una línea

BarberAD ya cubre bien el día de una barbería (agenda, reservas en línea, cobro, comisiones, liquidación y avisos por WhatsApp). Frente a lo que ofrecen las apps que se venden en Colombia le faltan, en este orden: **un panel para el barbero con filtro por día, semana y mes**, **inventario y venta de productos**, y varias piezas de operación diaria (turnos sin cita, varios servicios en un cobro, gastos y vales).

## 2. Lo que ya tiene BarberAD

Esta es la foto del 3 de diciembre, antes de las fases 1 a 3. El estado actual está en la sección 5.

| Módulo | Dueño | Barbero |
| --- | --- | --- |
| Registro, Google, plan Gratis/Pro con Wompi | Sí | No aplica |
| Servicios (crear, editar, eliminar, comisión por servicio) | Sí | No |
| Equipo (barberos, comisión, contraseña) | Sí | No |
| Horarios por barbero | Sí | No |
| Agenda del día y agendar a mano (servicio, cliente y WhatsApp opcionales) | Toda | Solo la suya |
| Enlace público de reservas, el cliente cancela solo | Sí | No aplica |
| Cobrar (un servicio, monto, descuento con motivo, propina, efectivo/transferencia/tarjeta) | Sí, también a nombre de otro | Sí, a su nombre |
| Hoy | Todo el local | **Solo el día de hoy**: sus cortes, comisión y propinas |
| Reportes por período, comparación, Excel | Sí | **No** |
| Liquidar comisiones | Sí | **No ve lo que le pagaron ni lo que le deben** |
| Anular cobro, cerrar caja | Sí | No |
| Clientes, avisos por WhatsApp (manuales) | Sí | Los suyos |
| Panel de administrador de la plataforma | Solo administradores | No |

Lo que **no** existe hoy: inventario, venta de productos, gastos del local, vales o adelantos a barberos, turnos sin cita (fila), varios servicios en un mismo cobro, reprogramar una cita, bloquear horas o días (almuerzo, permiso, vacaciones), fidelización y factura electrónica.

## 3. Qué ofrece el mercado

Competidores revisados: AgendaPro, WeiBook, Kliper, Flowmi, TotalBarber, Jeloda, Booksy y Fresha. Repositorios abiertos revisados: openfront-barbershop, OpenSalon, Pronto, real-barbershop-system, barberia-app, VALHALLA (BarberiaGest), barberia-finanzas y JULIANRAMOS11/barberia (este último hecho para Colombia).

| Función | BarberAD | Quién la tiene |
| --- | --- | --- |
| Reservas en línea 24/7 sin descargar app | Sí | Todos |
| Comisiones automáticas | Sí | Todos |
| Caja y cierre del día | Sí | WeiBook, Kliper, Flowmi, AgendaPro |
| **Barbero ve sus comisiones en tiempo real y por período** | Solo hoy | AgendaPro, JULIANRAMOS11 ("Mis finanzas"), BarberSite, VALHALLA |
| **Inventario con descuento automático al vender** | No | AgendaPro, WeiBook, Kliper, TotalBarber, Booksy, OpenSalon, Pronto, openfront |
| **Alerta de stock bajo** | No | AgendaPro, OpenSalon, Barbería Desktop, barberia-finanzas |
| **Venta de productos en el mismo cobro del corte** | No | JULIANRAMOS11, openfront, WeiBook (POS) |
| Margen de productos (costo vs venta) | No | barberia-finanzas |
| Gastos del local y utilidad neta | No | VALHALLA, barberia-finanzas, real-barbershop-system |
| Vales o adelantos al barbero | No | VALHALLA, BarberSite |
| Turnos sin cita (fila de espera) | No | openfront, real-barbershop-system |
| Varios servicios en un cobro | No | OpenSalon, josueguadalupeee, la mayoría de los POS |
| Reprogramar cita y bloquear horas | No | barberia-app, OpenSalon |
| Fidelización (tarjeta de 10 cortes) | No | Kliper, barberia-app, real-barbershop-system |
| Transferencia separada en Nequi, Daviplata y Bre-B | Todo va como "transferencia" | JULIANRAMOS11 |
| Recordatorios por WhatsApp automáticos | Manuales con un toque (sin costo) | WeiBook, AgendaPro (con costo) |
| Factura electrónica / POS electrónico DIAN | No | Jeloda (desde $55.000/mes), WeiBook |
| Varias sedes | No | WeiBook, TotalBarber, AgendaPro, VALHALLA |

Contexto que importa para Colombia:

- **Precio**: casi ningún competidor publica precios en pesos. Jeloda arranca en $55.000/mes, WeiBook ronda USD 17,99/mes en App Store y Booksy cobra por usuario. El Pro de BarberAD a **$20.000/mes** es de los más baratos; conviene mantenerlo simple.
- **Bre-B** ya funciona: más de 116 millones de llaves y 90.000 comercios con llave a abril de 2026. Separar el método "transferencia" ayuda a cuadrar con el extracto.
- **DIAN**: las peluquerías venden a consumidor final; por debajo de 5 UVT (unos $261.870 en 2026) aplica el documento equivalente POS electrónico. Para hacerlo bien se necesita un proveedor habilitado (Alegra, Siigo u otro) y un contador. Es un proyecto aparte.
- **Productos**: las barberías venden ceras, aceites para barba, minoxidil y polvos. Montar una barbería se estima con $1.000.000 a $2.000.000 en productos para uno o dos meses.

## 4. Qué agregar y qué quitar

**Agregar** (en orden de prioridad):

1. Panel del barbero por período (pedido).
2. Inventario y venta de productos (pedido).
3. Varios servicios en un cobro.
4. Turnos sin cita: anotar al que llega y está esperando.
5. Reprogramar cita y bloquear horas o días.
6. Gastos del local y vales al barbero, para ver la utilidad real.
7. Detalle de la transferencia: Nequi, Daviplata, Bre-B u otro banco.
8. Fidelización con tarjeta de sellos.
9. Para evaluar más adelante: WhatsApp automático, varias sedes, barbero que paga arriendo de silla.

**Quitar o arreglar**:

- La prueba "avisos por WhatsApp" falla según la hora del día; hay que fijar la hora en la prueba.
- El README dice que la base en la nube está pendiente, pero la app ya corre en `barber-ad.vercel.app`; hay que actualizarlo.
- La carpeta `.codegraph/` no está en `.gitignore`.
- No propongo quitar módulos: todo lo que existe se usa. Lo que sí cambia es que el "Hoy" del barbero pasa a ser su panel con filtro.

## 5. Fases

Tamaño: S = un par de sesiones, M = varias, L = la fase más grande.

### Fase 0. Dejar la base lista (S) · publicada

- Decidir si se crea `docs/constitution.md` con las reglas que ya sigue el repo: pesos enteros, cobros inmutables, seguridad por filas en Postgres, textos en español, pruebas de integración contra Postgres y móvil primero.
- Arreglar la prueba que depende de la hora.
- Guardar en un commit lo que ya está hecho en local (editar y eliminar servicios, el botón Atrás, el ojito de la contraseña y los datos opcionales de la cita), cuando el dueño del repositorio lo pida.
- Actualizar el README y agregar `.codegraph/` al `.gitignore`.

### Fase 1. Panel del barbero (M) · publicada

**Qué se construye**

- El "Hoy" del barbero se vuelve **Mi panel**, con los filtros que ya usa Reportes: Hoy, Ayer, Esta semana, Este mes, Mes pasado y Rango.
- Para el período elegido muestra: cortes, lo cobrado, **mi comisión**, propinas, ticket promedio, día a día, por servicio, y citas atendidas, sin venir y canceladas.
- Agrega **lo que me deben** (comisión más propinas desde el último pago) y **mis pagos recibidos**, con la fecha y los cobros que cubre cada uno.
- Cuando exista la Fase 2, suma los productos que vendió y la comisión que le dejan.
- El dueño puede abrir el panel de cada barbero desde Reportes → Por barbero.

**Cómo**

- Una función de servidor `barberReport(ctx, desde, hasta)` que reutiliza `resolvePeriod` y la vista `live_checkouts`. La seguridad por filas ya limita al barbero a sus cobros; hay que revisar y probar que `payouts` y `payout_items` también lo limiten.
- Sin tablas nuevas.

**Criterios de aceptación**

- CUANDO un barbero elige Esta semana, EL SISTEMA muestra solo sus cobros del lunes a hoy, en la hora de la barbería.
- CUANDO un barbero elige un rango, EL SISTEMA rechaza rangos de más de un año o con la fecha final antes que la inicial.
- EL SISTEMA nunca muestra a un barbero cobros, comisiones ni pagos de otro barbero, aunque cambie la dirección a mano.
- SI un cobro está anulado, ENTONCES EL SISTEMA no lo cuenta en el panel.
- CUANDO el dueño marca una liquidación como pagada, EL SISTEMA la muestra en "mis pagos recibidos" del barbero y resta ese valor de "lo que me deben".

**Pruebas**: integración con dos barberos y un dueño: totales por período, aislamiento entre barberos, anulados y pagos.

### Fase 2. Inventario y venta de productos (L) · publicada

**Qué se construye**

- **Inventario** (en Más, solo el dueño): lista de productos con nombre, marca, precio de venta, precio de costo, existencias y mínimo. Se pueden **agregar, editar y eliminar**, con el mismo patrón de Servicios. Un aviso marca los que están por debajo del mínimo, y Hoy del dueño avisa cuántos hay.
- **Entrada de mercancía**: sumar unidades con su costo.
- **Ajuste**: corregir existencias con motivo (se dañó, se perdió, conteo).
- **Uso interno**: descontar lo que se gasta en la silla y no se vende.
- **Vender**: en Cobrar, después del servicio, "¿Vendiste algún producto?" con cantidad. También "Vender solo producto", sin corte.
- El stock baja al vender y vuelve si el cobro se anula. No se puede vender más de lo que hay.
- **Reportes y liquidación** cuentan los productos: ventas por producto, margen (venta − costo) y la comisión del barbero sobre productos, si aplica.

**Cómo**

- Tabla `products` (precio de venta y de costo en pesos enteros, existencias, mínimo, comisión opcional, activo y eliminado).
- Tabla `stock_movements`: cada entrada, venta, ajuste, uso interno o anulación queda registrada con quién la hizo y por qué. El stock **no se edita directo**, sale de los movimientos, igual que los cobros que no se modifican.
- Tabla `product_sales` (líneas vendidas, ligadas al cobro o sueltas), con precio, costo y comisión copiados al momento de la venta, como ya se hace con el precio de los servicios.
- Seguridad por filas igual que en servicios: cada barbería ve lo suyo, el dueño edita y el barbero solo vende.

**Criterios de aceptación**

- CUANDO el dueño guarda un producto, EL SISTEMA exige nombre, precio de venta y existencias en números enteros, sin negativos.
- CUANDO se confirma un cobro con productos, EL SISTEMA descuenta las existencias en la misma operación que guarda el cobro.
- SI la cantidad vendida supera las existencias, ENTONCES EL SISTEMA no guarda el cobro y dice cuántas hay.
- CUANDO se anula un cobro con productos, EL SISTEMA devuelve esas unidades al inventario y deja el movimiento registrado.
- MIENTRAS un producto esté por debajo de su mínimo, EL SISTEMA lo marca en Inventario y en Hoy del dueño.
- EL SISTEMA no muestra al barbero el precio de costo ni el margen.
- CUANDO el dueño cambia el precio de un producto, EL SISTEMA no altera las ventas ya hechas.

**Pruebas**: venta con y sin corte, venta mayor al stock, dos ventas al mismo tiempo del último producto, anulación, liquidación y aislamiento entre barberías.

### Fase 3. Operación diaria (M) · publicada

**Qué se construye**

- **Varios servicios en un cobro** (corte + cejas): sigue siendo un solo cobro, con una línea por servicio. Los cobros viejos no cambian.
- **Turnos sin cita**: quien llega se anota en la fila del día (en Agenda), un barbero lo toma y pasa a cobro.
- **Reprogramar cita** sin cancelarla, y **bloquear horas o días** por barbero.
- **Gastos del local** (arriendo, servicios públicos, insumos, otro), para ver la ganancia real en Reportes.
- **Vales al barbero**: dinero que se le adelanta y se descuenta al liquidar.

**Decisiones (4 de diciembre de 2026)**

1. ~~Un gasto o vale que sale de la gaveta resta del efectivo esperado de la caja.~~ Sin efecto: la caja se quitó (ver abajo).
2. Si el vale es mayor que lo que se le debe al barbero, **lo que falta queda pendiente** para la siguiente liquidación.
3. Reprogramar y bloquear: **el dueño lo de todos y cada barbero lo suyo**.
4. **Gastos y vales son solo Pro**; lo demás de la fase es para todos.

**Criterios de aceptación**

- CUANDO se confirma un cobro con varios servicios, EL SISTEMA reparte lo cobrado según el precio de lista de cada uno y calcula la comisión de cada línea con su porcentaje.
- CUANDO se cobra un turno, EL SISTEMA lo marca como atendido y no deja cobrarlo dos veces; SI ese cobro se anula, ENTONCES el turno vuelve a "en silla".
- EL SISTEMA no deja a un barbero atender, cobrar, reprogramar ni bloquear lo de otro barbero.
- SI hay citas en el horario que se quiere bloquear, ENTONCES EL SISTEMA no lo bloquea y lo dice.
- MIENTRAS una hora esté bloqueada, EL SISTEMA no la ofrece en las reservas en línea ni deja agendar en ella.
- CUANDO se reprograma una cita, EL SISTEMA quita la confirmación y los avisos ya marcados, para que se avise la hora nueva.
- CUANDO el dueño liquida a un barbero con vales, EL SISTEMA descuenta primero los más antiguos, sin pasar de su comisión más propinas, y deja el resto pendiente.
- EL SISTEMA no edita ni borra gastos ni vales: se anulan con motivo. Un vale que ya se descontó no se anula.
- EL SISTEMA muestra al barbero solo sus vales y ningún gasto del local.
- MIENTRAS la barbería esté en el plan Gratis, EL SISTEMA no deja registrar gastos ni vales.

**Pruebas**: integración en `src/server/operacion.integration.test.ts` y revisión en pantalla de celular (375 px) como dueño y como barbero.

### Ajuste: sin caja (4 de diciembre de 2026) · publicada

La barbería no cuenta la gaveta: el dueño o el barbero anota cada corte con su valor y la comisión sale sola. Lo que importa es la cuenta de cortes, valores y comisiones.

- Se quitan la pantalla Caja, el cierre diario y la casilla "salió de la caja" de gastos y vales. Los cierres ya hechos se conservan en la base.
- Reportes pasa a la barra de abajo del dueño, en el lugar de Caja.
- Un barbero desactivado se puede reactivar.

Criterios de aceptación:

- EL SISTEMA deja cobrar, vender y anotar gastos a cualquier hora.
- CUANDO el dueño anula un cobro o una venta cuya comisión no se ha pagado, EL SISTEMA lo permite sin importar la hora.
- CUANDO el dueño reactiva un barbero, EL SISTEMA le devuelve la entrada con el mismo correo y contraseña.
- SI la barbería está en Gratis y ya tiene 2 barberos activos, ENTONCES EL SISTEMA no reactiva a otro.

### Fase 4. Cobro y fidelización (S/M)

- Detalle de la transferencia: Nequi, Daviplata, Bre-B u otro banco.
- Tarjeta de sellos: cada N cortes, uno con descuento o gratis, configurable.
- Cumpleaños del cliente (opcional) para el aviso por WhatsApp.

### Fase 5. Para evaluar (sin fecha)

- Recordatorios automáticos por WhatsApp con la API oficial: tiene costo por mensaje.
- Varias sedes por cuenta.
- Barbero que paga arriendo de silla en vez de comisión.

**Descartado**: factura electrónica o POS electrónico DIAN. No se necesita (decisión del 4 de diciembre de 2026).

## 6. Decisiones tomadas (3 de diciembre de 2026)

1. **Panel del barbero**: es para los barberos que el dueño crea en Equipo. El registro no cambia.
2. **Constitución**: se crea `docs/constitution.md` en la Fase 0.
3. **Quién vende productos**: el dueño y los barberos, desde Cobrar. Solo el dueño edita el inventario y ve costos y margen.
4. **Comisión por productos**: opcional, un porcentaje por producto. Sin porcentaje, el barbero no gana por esa venta.
5. **Uso interno**: sí. Lo que se gasta en la silla se descuenta con motivo, sin venta.
6. **Plan**: inventario y venta de productos son **solo Pro**. En Gratis, Inventario se ve bloqueado con la invitación a pasar a Pro, y Cobrar no ofrece productos.

Criterios que suman estas decisiones a la Fase 2:

- MIENTRAS la barbería esté en el plan Gratis, EL SISTEMA no deja crear productos ni venderlos, y muestra la invitación a Pro.
- SI el plan Pro vence con productos creados, ENTONCES EL SISTEMA conserva el inventario y su historial, pero deja de ofrecer la venta hasta que se renueve.
- CUANDO alguien registra uso interno, EL SISTEMA exige la cantidad y el motivo, y lo anota a su nombre.

## 7. Fuentes

Competidores:
- [AgendaPro: software para barberías (Colombia)](https://agendapro.com/co/barberia/software-para-barberias)
- [WeiBook: software para barberías en Bogotá](https://weibook.co/es-co/bogota/barberia)
- [Reseña de WeiBook con precios (blog de AgendaPro)](https://agendapro.com/blog/weibook/)
- [Kliper](https://kliper.com.co/)
- [Flowmi](https://www.flowmi.app/)
- [TotalBarber](https://totalbarber.app/)
- [Jeloda: software para belleza](https://www.jeloda.com/belleza)
- [Booksy: precios](https://biz.booksy.com/es-mx/precios)
- [Zenoti: comparación de software para barberías 2026](https://www.zenoti.com/es/thecheckin/best-barbershop-software-2026)

Repositorios:
- [openshiporg/openfront-barbershop](https://github.com/openshiporg/openfront-barbershop)
- [clawnify/OpenSalon](https://github.com/clawnify/OpenSalon)
- [hwidifiras/barbershop (Pronto)](https://github.com/hwidifiras/barbershop)
- [ImPapaP/real-barbershop-system](https://github.com/ImPapaP/real-barbershop-system)
- [Jmeza2024/barberia-app](https://github.com/Jmeza2024/barberia-app)
- [JULIANRAMOS11/barberia](https://github.com/JULIANRAMOS11/barberia)
- [brunoballi/BarberiaGest (VALHALLA)](https://github.com/brunoballi/BarberiaGest)
- [OballenEC/barberia-finanzas](https://github.com/OballenEC/barberia-finanzas)
- [k3v1bvo/BarberSite](https://github.com/k3v1bvo/BarberSite)
- [josueguadalupeee/Sistema-de-gestion-Barberia](https://github.com/josueguadalupeee/Sistema-de-gestion-Barberia)

Colombia:
- [Banco de la República: Bre-B](https://www.banrep.gov.co/es/bre-b)
- [El País: Bancolombia integra sus QR a Bre-B](https://www.elpais.com.co/economia/bancolombia-integro-sus-codigos-qr-a-bre-b-para-pagos-inmediatos-entre-bancos-asi-funciona-la-medida-0730.html)
- [DIAN: documento equivalente electrónico](https://micrositios.dian.gov.co/sistema-de-facturacion-electronica/documento-equivalente-electronico)
- [Yo Facturo: POS electrónico DIAN 2026](https://yo-facturo.com/blog/documento-equivalente-pos-electronico-dian-2026/)
- [La República: el auge de las barberías en Colombia](https://www.larepublica.co/ocio/el-auge-de-las-barberias-mueve-us-280-millones-al-ano-en-colombia-2766025)
- [Costo de montar una barbería en Colombia](https://modelosdeplandenegocios.com/blogs/news/cuanto-cuesta-montar-barberia-colombia)
