-- Turnos sin cita: quien llega se anota en la fila del día, lo toma un barbero y pasa a cobro.
-- No es dinero ni historial contable, así que la fila sí cambia de estado.

CREATE TABLE walk_ins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES shops (id),
  business_date date NOT NULL,
  client_name text NOT NULL DEFAULT '' CHECK (length(client_name) <= 80),
  service_id uuid REFERENCES services (id),
  member_id uuid REFERENCES shop_members (id),
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'attending', 'done', 'left')),
  created_at timestamptz NOT NULL DEFAULT now(),
  taken_at timestamptz,
  closed_at timestamptz,
  checkout_id uuid REFERENCES checkouts (id),
  CHECK (status <> 'attending' OR member_id IS NOT NULL)
);
CREATE INDEX walk_ins_shop_day ON walk_ins (shop_id, business_date, created_at);
CREATE INDEX walk_ins_checkout ON walk_ins (checkout_id) WHERE checkout_id IS NOT NULL;

ALTER TABLE walk_ins ENABLE ROW LEVEL SECURITY;
ALTER TABLE walk_ins FORCE ROW LEVEL SECURITY;
-- Todo el equipo ve la fila. El barbero solo toca los turnos libres o los suyos.
CREATE POLICY walk_ins_select ON walk_ins
FOR SELECT USING (shop_id = app_current_uuid('app.shop_id'));
CREATE POLICY walk_ins_insert ON walk_ins
FOR INSERT WITH CHECK (
  shop_id = app_current_uuid('app.shop_id')
  AND (member_id IS NULL OR EXISTS (SELECT 1 FROM shop_members m WHERE m.id = walk_ins.member_id AND m.shop_id = walk_ins.shop_id)
       OR member_id = app_current_uuid('app.member_id'))
);
CREATE POLICY walk_ins_update ON walk_ins
FOR UPDATE USING (
  shop_id = app_current_uuid('app.shop_id')
  AND (current_setting('app.role', true) = 'owner' OR member_id IS NULL OR member_id = app_current_uuid('app.member_id'))
) WITH CHECK (
  shop_id = app_current_uuid('app.shop_id')
  AND (current_setting('app.role', true) = 'owner' OR member_id IS NULL OR member_id = app_current_uuid('app.member_id'))
);
GRANT SELECT ON walk_ins TO barberad_app;
GRANT INSERT (shop_id, business_date, client_name, service_id, member_id) ON walk_ins TO barberad_app;
GRANT UPDATE (status, member_id, service_id, taken_at, closed_at, checkout_id) ON walk_ins TO barberad_app;
