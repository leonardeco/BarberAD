-- Varios servicios en un cobro (corte + cejas). El cobro sigue siendo uno: sus líneas guardan cada
-- servicio con su parte de lo cobrado y su comisión. Los cobros de un solo servicio quedan igual.

ALTER TABLE checkouts ADD COLUMN multi boolean NOT NULL DEFAULT false;

-- Con varios servicios hay varios porcentajes: la regla "comisión = cobrado x porcentaje" pasa a cada línea.
DO $$
DECLARE
  rule text;
BEGIN
  SELECT conname INTO rule FROM pg_constraint
  WHERE conrelid = 'checkouts'::regclass AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%commission_amount = %';
  IF rule IS NULL THEN
    RAISE EXCEPTION 'No se encontró la regla de comisión de checkouts';
  END IF;
  EXECUTE format('ALTER TABLE checkouts DROP CONSTRAINT %I', rule);
END;
$$;
ALTER TABLE checkouts ADD CONSTRAINT checkouts_commission
  CHECK (CASE WHEN multi THEN commission_amount <= charged ELSE commission_amount = (charged * commission_percent) / 100 END);

CREATE TABLE checkout_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES shops (id),
  checkout_id uuid NOT NULL REFERENCES checkouts (id),
  position integer NOT NULL CHECK (position BETWEEN 1 AND 10),
  service_id uuid NOT NULL REFERENCES services (id),
  service_name text NOT NULL,
  list_price integer NOT NULL CHECK (list_price >= 0),
  charged integer NOT NULL CHECK (charged >= 0),
  commission_percent integer NOT NULL CHECK (commission_percent BETWEEN 0 AND 100),
  commission_amount integer NOT NULL,
  UNIQUE (checkout_id, position),
  CHECK (commission_amount = (charged * commission_percent) / 100)
);

CREATE TRIGGER checkout_lines_immutable BEFORE UPDATE OR DELETE ON checkout_lines
FOR EACH ROW EXECUTE FUNCTION forbid_checkout_mutation();

-- Al terminar la operación, las líneas deben sumar exactamente el cobro. Si no, no se guarda nada.
CREATE FUNCTION check_checkout_lines() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public AS $$
DECLARE
  target uuid;
  head record;
  body record;
BEGIN
  IF TG_TABLE_NAME = 'checkouts' THEN
    target := NEW.id;
  ELSE
    target := NEW.checkout_id;
  END IF;
  SELECT shop_id, charged, commission_amount, list_price, multi INTO head FROM checkouts WHERE id = target;
  SELECT count(*) AS n, coalesce(sum(charged), 0) AS charged, coalesce(sum(commission_amount), 0) AS commission,
         coalesce(sum(list_price), 0) AS list_price, count(*) FILTER (WHERE shop_id <> head.shop_id) AS foreign_lines
  INTO body FROM checkout_lines WHERE checkout_id = target;
  IF NOT head.multi OR body.n < 2 OR body.foreign_lines > 0 OR body.charged <> head.charged
     OR body.commission <> head.commission_amount OR body.list_price <> head.list_price THEN
    RAISE EXCEPTION 'invalid_lines';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION check_checkout_lines() FROM PUBLIC;
CREATE CONSTRAINT TRIGGER checkout_lines_add_up AFTER INSERT ON checkout_lines
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_checkout_lines();
CREATE CONSTRAINT TRIGGER checkouts_multi_need_lines AFTER INSERT ON checkouts
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.multi) EXECUTE FUNCTION check_checkout_lines();

ALTER TABLE checkout_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE checkout_lines FORCE ROW LEVEL SECURITY;
-- Ve y agrega líneas quien puede ver el cobro: el barbero, solo los suyos.
CREATE POLICY checkout_lines_select ON checkout_lines
FOR SELECT USING (
  shop_id = app_current_uuid('app.shop_id')
  AND EXISTS (SELECT 1 FROM checkouts c WHERE c.id = checkout_lines.checkout_id)
);
CREATE POLICY checkout_lines_insert ON checkout_lines
FOR INSERT WITH CHECK (
  shop_id = app_current_uuid('app.shop_id')
  AND EXISTS (SELECT 1 FROM checkouts c WHERE c.id = checkout_lines.checkout_id)
);
GRANT SELECT, INSERT ON checkout_lines TO barberad_app;

-- Un renglón por servicio hecho (sin anulados), para los reportes por servicio.
CREATE VIEW live_service_lines WITH (security_invoker = true) AS
SELECT c.id AS checkout_id, c.shop_id, c.member_id, c.business_date,
       coalesce(l.service_name, c.service_name) AS service_name,
       coalesce(l.charged, c.charged) AS charged,
       coalesce(l.commission_amount, c.commission_amount) AS commission_amount
FROM live_checkouts c
LEFT JOIN checkout_lines l ON l.checkout_id = c.id;
GRANT SELECT ON live_service_lines TO barberad_app;
