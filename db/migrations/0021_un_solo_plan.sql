-- Un solo plan: $20.000 al mes con todo incluido. Por ahora no se bloquea nada por falta de pago.
-- Los límites del plan Gratis (2 barberos, 50 reservas al mes) viven en funciones y en un disparador de
-- migraciones anteriores, que no se reescriben: todos preguntan app_is_pro, así que basta con que responda sí.
-- Cuando se active el cobro, se vuelve a definir esta función según plan_until.
CREATE OR REPLACE FUNCTION app_is_pro(p_shop_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT true
$$;

-- Productos de venta y productos de gasto (insumos). Un insumo se compra y se usa en la silla: no se vende,
-- no tiene precio de venta ni comisión. El tipo se elige al crear y no se cambia.
ALTER TABLE products ADD COLUMN kind text NOT NULL DEFAULT 'venta' CHECK (kind IN ('venta', 'insumo'));
ALTER TABLE products ADD CONSTRAINT products_insumo_sin_precio
  CHECK (kind = 'venta' OR (sale_price = 0 AND commission_percent IS NULL));
GRANT INSERT (kind) ON products TO barberad_app;

CREATE FUNCTION reject_sale_of_supply() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM products WHERE id = NEW.product_id AND kind = 'insumo') THEN
    RAISE EXCEPTION 'product_not_for_sale';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION reject_sale_of_supply() FROM PUBLIC;
CREATE TRIGGER product_sales_only_for_sale BEFORE INSERT ON product_sales
FOR EACH ROW EXECUTE FUNCTION reject_sale_of_supply();

-- Lo que la barbería paga cada mes de arriendo y de servicios. Solo el dueño lo ve y lo cambia.
CREATE TABLE shop_fixed_costs (
  shop_id uuid PRIMARY KEY REFERENCES shops (id),
  rent integer NOT NULL DEFAULT 0 CHECK (rent BETWEEN 0 AND 100000000),
  utilities integer NOT NULL DEFAULT 0 CHECK (utilities BETWEEN 0 AND 100000000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE shop_fixed_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_fixed_costs FORCE ROW LEVEL SECURITY;
CREATE POLICY shop_fixed_costs_owner ON shop_fixed_costs
FOR ALL USING (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner')
WITH CHECK (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner');
GRANT SELECT, INSERT, UPDATE ON shop_fixed_costs TO barberad_app;
