-- El dueño borra de verdad a un barbero que todavía no tiene historial (por ejemplo, uno agregado por error).
-- Si ya tiene cobros, citas, ventas u otro registro, la base lo impide y se debe finalizar su contrato.
CREATE FUNCTION app_delete_member(p_owner_user_id uuid, p_shop_id uuid, p_member_id uuid) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public AS $$
DECLARE
  uid uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM shop_members
    WHERE user_id = p_owner_user_id AND shop_id = p_shop_id AND role = 'owner' AND active
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  SELECT user_id INTO uid
  FROM shop_members
  WHERE id = p_member_id AND shop_id = p_shop_id AND role = 'barber';
  IF uid IS NULL THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  BEGIN
    DELETE FROM member_hours WHERE member_id = p_member_id;
    DELETE FROM member_photos WHERE member_id = p_member_id;
    DELETE FROM shop_members WHERE id = p_member_id;
  EXCEPTION WHEN foreign_key_violation THEN
    RAISE EXCEPTION 'member_has_history';
  END;
  DELETE FROM sessions WHERE user_id = uid;
  IF NOT EXISTS (SELECT 1 FROM shop_members WHERE user_id = uid) THEN
    BEGIN
      DELETE FROM password_resets WHERE user_id = uid;
      DELETE FROM one_time_codes WHERE user_id = uid;
      DELETE FROM users WHERE id = uid;
    EXCEPTION WHEN foreign_key_violation THEN
      NULL;
    END;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION app_delete_member(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_delete_member(uuid, uuid, uuid) TO barberad_app;
