-- Reactivar a un barbero respeta el límite del plan Gratis, igual que crearlo.

CREATE FUNCTION check_barber_reactivation() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public AS $$
BEGIN
  -- Mismo candado que app_add_barber, para que dos altas a la vez no se salten el límite.
  PERFORM 1 FROM shops WHERE id = NEW.shop_id FOR UPDATE;
  IF NOT app_is_pro(NEW.shop_id)
     AND (SELECT count(*) FROM shop_members WHERE shop_id = NEW.shop_id AND role = 'barber' AND active) >= 2 THEN
    RAISE EXCEPTION 'plan_limit_barbers';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION check_barber_reactivation() FROM PUBLIC;

CREATE TRIGGER shop_members_reactivation BEFORE UPDATE OF active ON shop_members
FOR EACH ROW WHEN (NEW.active AND NOT OLD.active AND NEW.role = 'barber')
EXECUTE FUNCTION check_barber_reactivation();
