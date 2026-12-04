-- Inventario y venta de productos (plan Pro). Las existencias no se editan a mano:
-- salen de los movimientos (entrada, venta, ajuste, uso interno, anulación), que nunca se cambian.

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES shops (id),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  brand text NOT NULL DEFAULT '' CHECK (length(brand) <= 60),
  sale_price integer NOT NULL CHECK (sale_price BETWEEN 0 AND 10000000),
  cost_price integer NOT NULL DEFAULT 0 CHECK (cost_price BETWEEN 0 AND 10000000),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  min_stock integer NOT NULL DEFAULT 0 CHECK (min_stock BETWEEN 0 AND 100000),
  commission_percent integer CHECK (commission_percent BETWEEN 0 AND 100),
  active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_shop ON products (shop_id);

-- Una venta de productos: varias líneas con la misma sale_key. Si se vendió junto con un corte, lleva su cobro.
CREATE TABLE product_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES shops (id),
  member_id uuid NOT NULL REFERENCES shop_members (id),
  checkout_id uuid REFERENCES checkouts (id),
  sale_key uuid NOT NULL,
  business_date date NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  product_id uuid NOT NULL REFERENCES products (id),
  product_name text NOT NULL,
  qty integer NOT NULL CHECK (qty BETWEEN 1 AND 1000),
  unit_price integer NOT NULL CHECK (unit_price >= 0),
  unit_cost integer NOT NULL CHECK (unit_cost >= 0),
  total integer NOT NULL,
  commission_percent integer NOT NULL CHECK (commission_percent BETWEEN 0 AND 100),
  commission_amount integer NOT NULL CHECK (commission_amount >= 0),
  currency char(3) NOT NULL,
  payment_method text NOT NULL CHECK (payment_method IN ('cash', 'transfer', 'card')),
  UNIQUE (shop_id, sale_key, product_id),
  CHECK (total = qty * unit_price),
  CHECK (commission_amount = (total * commission_percent) / 100)
);
CREATE INDEX product_sales_shop_day ON product_sales (shop_id, business_date);
CREATE INDEX product_sales_checkout ON product_sales (checkout_id) WHERE checkout_id IS NOT NULL;
CREATE INDEX product_sales_member ON product_sales (member_id, completed_at);

CREATE TABLE product_sale_voids (
  sale_id uuid PRIMARY KEY REFERENCES product_sales (id),
  shop_id uuid NOT NULL REFERENCES shops (id),
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 120),
  voided_by_member_id uuid NOT NULL REFERENCES shop_members (id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES shops (id),
  product_id uuid NOT NULL REFERENCES products (id),
  kind text NOT NULL CHECK (kind IN ('entrada', 'venta', 'ajuste', 'uso_interno', 'anulacion')),
  qty integer NOT NULL CHECK (qty <> 0 AND qty BETWEEN -100000 AND 100000),
  unit_cost integer CHECK (unit_cost >= 0),
  reason text NOT NULL DEFAULT '' CHECK (length(reason) <= 120),
  member_id uuid NOT NULL REFERENCES shop_members (id),
  sale_id uuid REFERENCES product_sales (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (kind = 'entrada' AND qty > 0)
    OR (kind = 'venta' AND qty < 0 AND sale_id IS NOT NULL)
    OR (kind = 'anulacion' AND qty > 0 AND sale_id IS NOT NULL)
    OR (kind IN ('ajuste', 'uso_interno') AND length(trim(reason)) > 0 AND (kind = 'ajuste' OR qty < 0))
  )
);
CREATE INDEX stock_movements_product ON stock_movements (product_id, created_at DESC);

-- Liquidación: la comisión por productos también se paga una sola vez.
CREATE TABLE payout_product_items (
  payout_id uuid NOT NULL REFERENCES payouts (id),
  sale_id uuid NOT NULL UNIQUE REFERENCES product_sales (id),
  shop_id uuid NOT NULL REFERENCES shops (id),
  PRIMARY KEY (payout_id, sale_id)
);

-- Nada de esto se edita ni se borra.
CREATE TRIGGER product_sales_immutable BEFORE UPDATE OR DELETE ON product_sales
FOR EACH ROW EXECUTE FUNCTION forbid_checkout_mutation();
CREATE TRIGGER product_sale_voids_immutable BEFORE UPDATE OR DELETE ON product_sale_voids
FOR EACH ROW EXECUTE FUNCTION forbid_checkout_mutation();
CREATE TRIGGER stock_movements_immutable BEFORE UPDATE OR DELETE ON stock_movements
FOR EACH ROW EXECUTE FUNCTION forbid_checkout_mutation();
CREATE TRIGGER payout_product_items_immutable BEFORE UPDATE OR DELETE ON payout_product_items
FOR EACH ROW EXECUTE FUNCTION forbid_checkout_mutation();

-- Con la caja del día cerrada no entra otra venta (mismo candado que los cobros).
CREATE TRIGGER product_sales_need_open_drawer BEFORE INSERT ON product_sales
FOR EACH ROW EXECUTE FUNCTION reject_checkout_if_drawer_closed();

-- Cada movimiento mueve las existencias. Si quedarían negativas, se rechaza todo.
CREATE FUNCTION apply_stock_movement() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public AS $$
DECLARE
  left_over integer;
BEGIN
  UPDATE products SET stock = stock + NEW.qty
  WHERE id = NEW.product_id AND shop_id = NEW.shop_id
  RETURNING stock INTO left_over;
  IF left_over IS NULL THEN
    RAISE EXCEPTION 'product_not_found';
  END IF;
  IF left_over < 0 THEN
    RAISE EXCEPTION 'out_of_stock';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION apply_stock_movement() FROM PUBLIC;
CREATE TRIGGER stock_movements_apply AFTER INSERT ON stock_movements
FOR EACH ROW EXECUTE FUNCTION apply_stock_movement();

CREATE VIEW live_product_sales WITH (security_invoker = true) AS
SELECT p.* FROM product_sales p
WHERE NOT EXISTS (SELECT 1 FROM product_sale_voids v WHERE v.sale_id = p.id);

-- Seguridad por filas: cada barbería lo suyo. El dueño maneja el inventario; el barbero solo vende y ve sus ventas.
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE products FORCE ROW LEVEL SECURITY;
ALTER TABLE product_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_sales FORCE ROW LEVEL SECURITY;
ALTER TABLE product_sale_voids ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_sale_voids FORCE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements FORCE ROW LEVEL SECURITY;
ALTER TABLE payout_product_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payout_product_items FORCE ROW LEVEL SECURITY;

CREATE POLICY products_select ON products
FOR SELECT USING (shop_id = app_current_uuid('app.shop_id'));
CREATE POLICY products_insert ON products
FOR INSERT WITH CHECK (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner');
CREATE POLICY products_update ON products
FOR UPDATE USING (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner')
WITH CHECK (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner');

CREATE POLICY product_sales_select ON product_sales
FOR SELECT USING (
  shop_id = app_current_uuid('app.shop_id')
  AND (current_setting('app.role', true) = 'owner' OR member_id = app_current_uuid('app.member_id'))
);
CREATE POLICY product_sales_insert ON product_sales
FOR INSERT WITH CHECK (
  shop_id = app_current_uuid('app.shop_id')
  AND (current_setting('app.role', true) = 'owner' OR member_id = app_current_uuid('app.member_id'))
  AND EXISTS (SELECT 1 FROM shop_members m WHERE m.id = product_sales.member_id AND m.shop_id = product_sales.shop_id)
);

CREATE POLICY product_sale_voids_select ON product_sale_voids
FOR SELECT USING (shop_id = app_current_uuid('app.shop_id'));
CREATE POLICY product_sale_voids_insert ON product_sale_voids
FOR INSERT WITH CHECK (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner');

CREATE POLICY stock_movements_select ON stock_movements
FOR SELECT USING (
  shop_id = app_current_uuid('app.shop_id')
  AND (current_setting('app.role', true) = 'owner' OR member_id = app_current_uuid('app.member_id'))
);
CREATE POLICY stock_movements_insert ON stock_movements
FOR INSERT WITH CHECK (
  shop_id = app_current_uuid('app.shop_id')
  AND member_id = app_current_uuid('app.member_id')
  AND (current_setting('app.role', true) = 'owner' OR kind = 'venta')
);

CREATE POLICY payout_product_items_select ON payout_product_items
FOR SELECT USING (shop_id = app_current_uuid('app.shop_id'));
CREATE POLICY payout_product_items_insert ON payout_product_items
FOR INSERT WITH CHECK (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner');

-- Las existencias no se pueden escribir directo: no hay permiso sobre la columna stock.
GRANT SELECT ON products TO barberad_app;
GRANT INSERT (shop_id, name, brand, sale_price, cost_price, min_stock, commission_percent) ON products TO barberad_app;
GRANT UPDATE (name, brand, sale_price, cost_price, min_stock, commission_percent, active, deleted_at) ON products TO barberad_app;
GRANT SELECT, INSERT ON product_sales TO barberad_app;
GRANT SELECT, INSERT ON product_sale_voids TO barberad_app;
GRANT SELECT, INSERT ON stock_movements TO barberad_app;
GRANT SELECT, INSERT ON payout_product_items TO barberad_app;
GRANT SELECT ON live_product_sales TO barberad_app;
