# Constitución de BarberAD

Reglas que toda spec, plan y tarea debe cumplir. Si algo nuevo choca con una de ellas, se para y se decide antes de construir.

1. **Stack**: Next.js (App Router) con TypeScript, Postgres con el cliente `postgres` y Tailwind. No se agregan frameworks, ORMs ni servicios externos sin decidirlo antes.
2. **Dinero**: los montos son pesos enteros (`integer`), sin decimales, y se validan en el servidor y en la base con `CHECK`.
3. **Historial**: un cobro, una venta o un movimiento de inventario no se edita ni se borra. Se corrige con una anulación o un ajuste con motivo. Los precios se copian al momento de la venta.
4. **Aislamiento**: cada tabla con datos de una barbería tiene seguridad por filas en Postgres y la app entra con `barberad_app`, que no puede saltársela. El barbero solo ve lo suyo y nunca ve costos ni datos de otro barbero.
5. **Pruebas**: toda regla de dinero, permisos o inventario tiene una prueba de integración contra Postgres en `src/server/*.test.ts`, y `npm test` y `npm run typecheck` pasan antes de dar algo por terminado.
6. **Móvil primero**: cada pantalla se usa de pie con el celular: botones de al menos 48 px y probada a 375 px de ancho.
7. **Idioma**: textos de la app, mensajes de error y documentación en español de Colombia, en frases cortas y sin tecnicismos.
8. **Primero en local**: nada se publica, se sube ni se migra en producción sin que el dueño lo pida. Las migraciones van numeradas en `db/migrations/` y no se reescriben las ya publicadas.
