-- La barbería no cierra caja: cada quien registra su corte, el valor y su porcentaje.
-- Se quitan los candados que impedían cobrar, vender o anotar gastos después de un cierre.
-- La tabla cash_drawers y los cierres ya hechos se conservan como historial.

DROP TRIGGER checkouts_need_open_drawer ON checkouts;
DROP TRIGGER product_sales_need_open_drawer ON product_sales;
DROP TRIGGER expenses_need_open_drawer ON expenses;
DROP TRIGGER advances_need_open_drawer ON advances;
DROP FUNCTION reject_checkout_if_drawer_closed();
