-- Gastos del local y vales (adelantos) al barbero. Como los cobros, no se editan ni se borran:
-- se corrigen anulando con motivo. Si salieron de la gaveta, bajan el efectivo esperado de ese día.

CREATE TABLE expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES shops (id),
  business_date date NOT NULL,
  category text NOT NULL CHECK (category IN ('arriendo', 'servicios', 'insumos', 'otro')),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 120),
  amount integer NOT NULL CHECK (amount BETWEEN 1 AND 100000000),
  from_drawer boolean NOT NULL DEFAULT false,
  created_by_member_id uuid NOT NULL REFERENCES shop_members (id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX expenses_shop_day ON expenses (shop_id, business_date);

CREATE TABLE expense_voids (
  expense_id uuid PRIMARY KEY REFERENCES expenses (id),
  shop_id uuid NOT NULL REFERENCES shops (id),
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 120),
  voided_by_member_id uuid NOT NULL REFERENCES shop_members (id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE advances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES shops (id),
  member_id uuid NOT NULL REFERENCES shop_members (id),
  business_date date NOT NULL,
  amount integer NOT NULL CHECK (amount BETWEEN 1 AND 100000000),
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 120),
  from_drawer boolean NOT NULL DEFAULT false,
  created_by_member_id uuid NOT NULL REFERENCES shop_members (id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX advances_member ON advances (member_id, created_at);
CREATE INDEX advances_shop_day ON advances (shop_id, business_date);

CREATE TABLE advance_voids (
  advance_id uuid PRIMARY KEY REFERENCES advances (id),
  shop_id uuid NOT NULL REFERENCES shops (id),
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 120),
  voided_by_member_id uuid NOT NULL REFERENCES shop_members (id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Cuánto de cada vale se descontó en cada liquidación. Lo que no alcance queda para la siguiente.
CREATE TABLE advance_deductions (
  payout_id uuid NOT NULL REFERENCES payouts (id),
  advance_id uuid NOT NULL REFERENCES advances (id),
  shop_id uuid NOT NULL REFERENCES shops (id),
  amount integer NOT NULL CHECK (amount > 0),
  PRIMARY KEY (payout_id, advance_id)
);
CREATE INDEX advance_deductions_advance ON advance_deductions (advance_id);

ALTER TABLE payouts ADD COLUMN advance_deducted integer NOT NULL DEFAULT 0;
ALTER TABLE payouts ADD CONSTRAINT payouts_advance_deducted
  CHECK (advance_deducted >= 0 AND advance_deducted <= commission + tips);

CREATE TRIGGER expenses_immutable BEFORE UPDATE OR DELETE ON expenses
FOR EACH ROW EXECUTE FUNCTION forbid_checkout_mutation();
CREATE TRIGGER expense_voids_immutable BEFORE UPDATE OR DELETE ON expense_voids
FOR EACH ROW EXECUTE FUNCTION forbid_checkout_mutation();
CREATE TRIGGER advances_immutable BEFORE UPDATE OR DELETE ON advances
FOR EACH ROW EXECUTE FUNCTION forbid_checkout_mutation();
CREATE TRIGGER advance_voids_immutable BEFORE UPDATE OR DELETE ON advance_voids
FOR EACH ROW EXECUTE FUNCTION forbid_checkout_mutation();
CREATE TRIGGER advance_deductions_immutable BEFORE UPDATE OR DELETE ON advance_deductions
FOR EACH ROW EXECUTE FUNCTION forbid_checkout_mutation();

-- Con la caja del día cerrada no sale más plata de la gaveta (mismo candado que los cobros).
CREATE TRIGGER expenses_need_open_drawer BEFORE INSERT ON expenses
FOR EACH ROW WHEN (NEW.from_drawer) EXECUTE FUNCTION reject_checkout_if_drawer_closed();
CREATE TRIGGER advances_need_open_drawer BEFORE INSERT ON advances
FOR EACH ROW WHEN (NEW.from_drawer) EXECUTE FUNCTION reject_checkout_if_drawer_closed();

-- Nunca se descuenta más que el vale, ni de un vale anulado o de otro barbero.
CREATE FUNCTION check_advance_deduction() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public AS $$
DECLARE
  head record;
  used bigint;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(NEW.advance_id::text));
  SELECT shop_id, member_id, amount INTO head FROM advances WHERE id = NEW.advance_id;
  SELECT coalesce(sum(amount), 0) INTO used FROM advance_deductions WHERE advance_id = NEW.advance_id;
  IF head.shop_id <> NEW.shop_id
     OR EXISTS (SELECT 1 FROM advance_voids v WHERE v.advance_id = NEW.advance_id)
     OR NOT EXISTS (SELECT 1 FROM payouts p WHERE p.id = NEW.payout_id AND p.shop_id = NEW.shop_id AND p.member_id = head.member_id)
     OR used + NEW.amount > head.amount THEN
    RAISE EXCEPTION 'invalid_deduction';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION check_advance_deduction() FROM PUBLIC;
CREATE TRIGGER advance_deductions_check BEFORE INSERT ON advance_deductions
FOR EACH ROW EXECUTE FUNCTION check_advance_deduction();

CREATE VIEW live_expenses WITH (security_invoker = true) AS
SELECT e.* FROM expenses e
WHERE NOT EXISTS (SELECT 1 FROM expense_voids v WHERE v.expense_id = e.id);

CREATE VIEW live_advances WITH (security_invoker = true) AS
SELECT a.*,
       (a.amount - coalesce((SELECT sum(d.amount) FROM advance_deductions d WHERE d.advance_id = a.id), 0))::int AS remaining
FROM advances a
WHERE NOT EXISTS (SELECT 1 FROM advance_voids v WHERE v.advance_id = a.id);

ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses FORCE ROW LEVEL SECURITY;
ALTER TABLE expense_voids ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_voids FORCE ROW LEVEL SECURITY;
ALTER TABLE advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE advances FORCE ROW LEVEL SECURITY;
ALTER TABLE advance_voids ENABLE ROW LEVEL SECURITY;
ALTER TABLE advance_voids FORCE ROW LEVEL SECURITY;
ALTER TABLE advance_deductions ENABLE ROW LEVEL SECURITY;
ALTER TABLE advance_deductions FORCE ROW LEVEL SECURITY;

-- Los gastos del local son solo del dueño. El barbero ve sus vales y nada de los demás.
CREATE POLICY expenses_owner ON expenses
FOR ALL USING (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner')
WITH CHECK (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner');
CREATE POLICY expense_voids_owner ON expense_voids
FOR ALL USING (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner')
WITH CHECK (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner');

CREATE POLICY advances_select ON advances
FOR SELECT USING (
  shop_id = app_current_uuid('app.shop_id')
  AND (current_setting('app.role', true) = 'owner' OR member_id = app_current_uuid('app.member_id'))
);
CREATE POLICY advances_insert ON advances
FOR INSERT WITH CHECK (
  shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner'
  AND EXISTS (SELECT 1 FROM shop_members m WHERE m.id = advances.member_id AND m.shop_id = advances.shop_id AND m.role = 'barber')
);
CREATE POLICY advance_voids_select ON advance_voids
FOR SELECT USING (
  shop_id = app_current_uuid('app.shop_id')
  AND EXISTS (SELECT 1 FROM advances a WHERE a.id = advance_voids.advance_id)
);
CREATE POLICY advance_voids_insert ON advance_voids
FOR INSERT WITH CHECK (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner');
CREATE POLICY advance_deductions_select ON advance_deductions
FOR SELECT USING (
  shop_id = app_current_uuid('app.shop_id')
  AND EXISTS (SELECT 1 FROM advances a WHERE a.id = advance_deductions.advance_id)
);
CREATE POLICY advance_deductions_insert ON advance_deductions
FOR INSERT WITH CHECK (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner');

GRANT SELECT, INSERT ON expenses, expense_voids, advances, advance_voids, advance_deductions TO barberad_app;
GRANT SELECT ON live_expenses, live_advances TO barberad_app;
