-- Bloquear horas o días de un barbero, y reprogramar citas.

CREATE TABLE time_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES shops (id),
  member_id uuid NOT NULL REFERENCES shop_members (id),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  reason text NOT NULL DEFAULT '' CHECK (length(reason) <= 120),
  created_by_member_id uuid NOT NULL REFERENCES shop_members (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CHECK (ends_at - starts_at <= interval '62 days')
);
CREATE INDEX time_blocks_member ON time_blocks (member_id, starts_at);

-- Ni una cita sobre un bloqueo ni un bloqueo sobre una cita, aunque lleguen al mismo tiempo:
-- los dos lados toman el mismo candado por barbero antes de mirar.
CREATE FUNCTION reject_appointment_on_block() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(NEW.member_id::text));
  IF EXISTS (
    SELECT 1 FROM time_blocks b
    WHERE b.member_id = NEW.member_id AND tstzrange(b.starts_at, b.ends_at) && tstzrange(NEW.starts_at, NEW.ends_at)
  ) THEN
    RAISE EXCEPTION 'time_blocked';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION reject_appointment_on_block() FROM PUBLIC;
CREATE TRIGGER appointments_respect_blocks BEFORE INSERT OR UPDATE OF starts_at, ends_at, member_id ON appointments
FOR EACH ROW WHEN (NEW.status = 'booked') EXECUTE FUNCTION reject_appointment_on_block();

CREATE FUNCTION reject_block_on_appointment() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(NEW.member_id::text));
  IF NOT EXISTS (SELECT 1 FROM shop_members m WHERE m.id = NEW.member_id AND m.shop_id = NEW.shop_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF EXISTS (
    SELECT 1 FROM appointments a
    WHERE a.member_id = NEW.member_id AND a.status = 'booked'
      AND tstzrange(a.starts_at, a.ends_at) && tstzrange(NEW.starts_at, NEW.ends_at)
  ) THEN
    RAISE EXCEPTION 'block_has_appointments';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION reject_block_on_appointment() FROM PUBLIC;
CREATE TRIGGER time_blocks_respect_appointments BEFORE INSERT ON time_blocks
FOR EACH ROW EXECUTE FUNCTION reject_block_on_appointment();

ALTER TABLE time_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE time_blocks FORCE ROW LEVEL SECURITY;
CREATE POLICY time_blocks_all ON time_blocks
FOR ALL USING (
  shop_id = app_current_uuid('app.shop_id')
  AND (current_setting('app.role', true) = 'owner' OR member_id = app_current_uuid('app.member_id'))
) WITH CHECK (
  shop_id = app_current_uuid('app.shop_id')
  AND (current_setting('app.role', true) = 'owner' OR member_id = app_current_uuid('app.member_id'))
);
GRANT SELECT, INSERT, DELETE ON time_blocks TO barberad_app;

-- Reprogramar mueve la hora (y, el dueño, el barbero) sin crear otra cita.
GRANT UPDATE (starts_at, ends_at, member_id) ON appointments TO barberad_app;

-- Los huecos que se ofrecen al reservar ya no incluyen las horas bloqueadas.
CREATE OR REPLACE FUNCTION app_free_slots(p_shop_id uuid, p_service_id uuid, p_member_id uuid, p_day date)
RETURNS TABLE (member_id uuid, starts_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public AS $$
  WITH shop AS (
    SELECT id, timezone FROM shops WHERE id = p_shop_id
  ), svc AS (
    SELECT duration_min FROM services WHERE id = p_service_id AND shop_id = p_shop_id AND active
  ), barbers AS (
    SELECT m.id FROM shop_members m
    WHERE m.shop_id = p_shop_id AND m.active AND m.takes_appointments
      AND (p_member_id IS NULL OR m.id = p_member_id)
  ), candidates AS (
    SELECT h.member_id,
           ((p_day + make_interval(mins => t)) AT TIME ZONE shop.timezone) AS starts_at,
           ((p_day + make_interval(mins => t + svc.duration_min)) AT TIME ZONE shop.timezone) AS ends_at
    FROM member_hours h
    JOIN barbers b ON b.id = h.member_id
    CROSS JOIN shop
    CROSS JOIN svc
    CROSS JOIN LATERAL generate_series(h.start_min, h.end_min - svc.duration_min, 15) AS t
    WHERE h.shop_id = p_shop_id AND h.weekday = extract(isodow FROM p_day)::int
  )
  SELECT DISTINCT c.member_id, c.starts_at
  FROM candidates c
  WHERE c.starts_at > now() + interval '10 minutes'
    AND NOT EXISTS (
      SELECT 1 FROM appointments a
      WHERE a.member_id = c.member_id
        AND a.status IN ('booked', 'done')
        AND tstzrange(a.starts_at, a.ends_at) && tstzrange(c.starts_at, c.ends_at)
    )
    AND NOT EXISTS (
      SELECT 1 FROM time_blocks k
      WHERE k.member_id = c.member_id
        AND tstzrange(k.starts_at, k.ends_at) && tstzrange(c.starts_at, c.ends_at)
    )
  ORDER BY c.starts_at, c.member_id
$$;
