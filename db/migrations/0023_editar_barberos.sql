-- El dueño cambia el correo de entrada de un barbero. Cierra sus sesiones, igual que al cambiarle la contraseña.
CREATE FUNCTION app_change_member_email(
  p_owner_user_id uuid,
  p_shop_id uuid,
  p_member_id uuid,
  p_email text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public AS $$
DECLARE
  uid uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM shop_members
    WHERE user_id = p_owner_user_id
      AND shop_id = p_shop_id
      AND role = 'owner'
      AND active
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  SELECT user_id INTO uid
  FROM shop_members
  WHERE id = p_member_id AND shop_id = p_shop_id AND role = 'barber';
  IF uid IS NULL THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  UPDATE users SET email = lower(trim(p_email)) WHERE id = uid;
  DELETE FROM sessions WHERE user_id = uid;
END;
$$;
REVOKE ALL ON FUNCTION app_change_member_email(uuid, uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_change_member_email(uuid, uuid, uuid, text) TO barberad_app;

-- Además de la suya, el dueño puede poner o cambiar la foto de cualquiera de su barbería.
DROP POLICY member_photos_insert ON member_photos;
DROP POLICY member_photos_update ON member_photos;
CREATE POLICY member_photos_insert ON member_photos
FOR INSERT WITH CHECK (
  shop_id = app_current_uuid('app.shop_id')
  AND (
    member_id = app_current_uuid('app.member_id')
    OR (
      current_setting('app.role', true) = 'owner'
      AND EXISTS (SELECT 1 FROM shop_members m WHERE m.id = member_photos.member_id AND m.shop_id = member_photos.shop_id)
    )
  )
);
CREATE POLICY member_photos_update ON member_photos
FOR UPDATE USING (
  shop_id = app_current_uuid('app.shop_id')
  AND (member_id = app_current_uuid('app.member_id') OR current_setting('app.role', true) = 'owner')
) WITH CHECK (
  shop_id = app_current_uuid('app.shop_id')
  AND (
    member_id = app_current_uuid('app.member_id')
    OR (
      current_setting('app.role', true) = 'owner'
      AND EXISTS (SELECT 1 FROM shop_members m WHERE m.id = member_photos.member_id AND m.shop_id = member_photos.shop_id)
    )
  )
);
