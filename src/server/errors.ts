export class ShopError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShopError";
  }
}

export function messageFromDatabase(error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  const text = error instanceof Error ? error.message : "";
  if (text.includes("checkout_immutable")) return "Ese cobro ya quedó registrado y no se puede modificar.";
  if (text.includes("drawer_closed")) return "La caja de hoy ya está cerrada.";
  if (text.includes("invalid_name")) return "Escribe el nombre.";
  if (text.includes("invalid_commission")) return "La comisión debe estar entre 0 y 100.";
  if (text.includes("slot_taken") || code === "23P01") return "Esa hora se acaba de ocupar. Elige otra.";
  if (text.includes("too_many_bookings")) return "Ya tienes 3 citas pendientes en esta barbería.";
  if (text.includes("service_unavailable")) return "Ese servicio ya no está disponible.";
  if (text.includes("invalid_phone")) return "Escribe un número de WhatsApp válido.";
  if (text.includes("shop_not_found")) return "No encontramos esa barbería.";
  if (text.includes("plan_limit_barbers")) return "El plan Gratis permite hasta 2 barberos. Pásate a Pro para sumar más.";
  if (text.includes("plan_limit_bookings")) return "Esta barbería llegó al límite de reservas en línea de este mes. Escríbele por WhatsApp para agendar.";
  if (text.includes("invalid_months")) return "Los meses de cortesía van de 1 a 24.";
  if (text.includes("out_of_stock")) return "No hay suficientes unidades de ese producto.";
  if (text.includes("product_not_found")) return "Ese producto no existe.";
  if (text.includes("invalid_lines")) return "No se pudo repartir el cobro entre los servicios. Inténtalo de nuevo.";
  if (text.includes("time_blocked")) return "Esa hora está bloqueada para ese barbero.";
  if (text.includes("block_has_appointments")) return "Hay citas en ese horario. Reprográmalas o cancélalas primero.";
  if (text.includes("invalid_deduction")) return "No se pudo descontar el vale. Actualiza la pantalla e inténtalo de nuevo.";
  if (text.includes("forbidden")) return "No tienes permiso para hacer eso.";
  if (code === "22003") return "Ese valor es demasiado grande.";
  if (code === "23505" && text.includes("users_email")) return "Ese correo ya está registrado.";
  if (code === "23505") return "Ese dato ya existe.";
  return null;
}
