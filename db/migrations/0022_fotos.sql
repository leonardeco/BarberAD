-- Foto de cada persona del equipo y logo de la barbería. Se guardan en la base, ya reducidas en el celular
-- a un JPEG chico (la base rechaza todo lo que no empiece como JPEG o pase de 150 KB): no hace falta un
-- servicio de archivos.
CREATE TABLE member_photos (
  member_id uuid PRIMARY KEY REFERENCES shop_members (id),
  shop_id uuid NOT NULL REFERENCES shops (id),
  image bytea NOT NULL CHECK (octet_length(image) BETWEEN 100 AND 150000 AND substring(image from 1 for 3) = '\xffd8ff'::bytea),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE shop_logos (
  shop_id uuid PRIMARY KEY REFERENCES shops (id),
  image bytea NOT NULL CHECK (octet_length(image) BETWEEN 100 AND 150000 AND substring(image from 1 for 3) = '\xffd8ff'::bytea),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE member_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_photos FORCE ROW LEVEL SECURITY;
ALTER TABLE shop_logos ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_logos FORCE ROW LEVEL SECURITY;

-- Cada quien sube y cambia solo la suya. El dueño puede quitar la de cualquiera de su barbería.
CREATE POLICY member_photos_select ON member_photos
FOR SELECT USING (shop_id = app_current_uuid('app.shop_id'));
CREATE POLICY member_photos_insert ON member_photos
FOR INSERT WITH CHECK (shop_id = app_current_uuid('app.shop_id') AND member_id = app_current_uuid('app.member_id'));
CREATE POLICY member_photos_update ON member_photos
FOR UPDATE USING (shop_id = app_current_uuid('app.shop_id') AND member_id = app_current_uuid('app.member_id'))
WITH CHECK (shop_id = app_current_uuid('app.shop_id') AND member_id = app_current_uuid('app.member_id'));
CREATE POLICY member_photos_delete ON member_photos
FOR DELETE USING (
  shop_id = app_current_uuid('app.shop_id')
  AND (member_id = app_current_uuid('app.member_id') OR current_setting('app.role', true) = 'owner')
);

-- El logo es del dueño.
CREATE POLICY shop_logos_select ON shop_logos
FOR SELECT USING (shop_id = app_current_uuid('app.shop_id'));
CREATE POLICY shop_logos_owner ON shop_logos
FOR ALL USING (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner')
WITH CHECK (shop_id = app_current_uuid('app.shop_id') AND current_setting('app.role', true) = 'owner');

GRANT SELECT, INSERT, UPDATE, DELETE ON member_photos TO barberad_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON shop_logos TO barberad_app;

-- Lo público: la página de reservas y las imágenes que ve cualquiera. Solo salen fotos de gente activa.
CREATE FUNCTION app_member_photo(p_member_id uuid) RETURNS bytea
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.image FROM member_photos p JOIN shop_members m ON m.id = p.member_id
  WHERE p.member_id = p_member_id AND m.active
$$;

CREATE FUNCTION app_shop_logo(p_shop_id uuid) RETURNS bytea
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT image FROM shop_logos WHERE shop_id = p_shop_id
$$;

-- Qué fotos tiene una barbería y de cuándo son (para que el navegador sepa cuándo cambió una).
CREATE FUNCTION app_public_photo_versions(p_shop_id uuid) RETURNS TABLE (kind text, id uuid, version bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT 'member'::text, p.member_id, (extract(epoch from p.updated_at) * 1000)::bigint
  FROM member_photos p JOIN shop_members m ON m.id = p.member_id
  WHERE p.shop_id = p_shop_id AND m.active
  UNION ALL
  SELECT 'logo'::text, l.shop_id, (extract(epoch from l.updated_at) * 1000)::bigint
  FROM shop_logos l WHERE l.shop_id = p_shop_id
$$;

REVOKE ALL ON FUNCTION app_member_photo(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION app_shop_logo(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION app_public_photo_versions(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_member_photo(uuid) TO barberad_app;
GRANT EXECUTE ON FUNCTION app_shop_logo(uuid) TO barberad_app;
GRANT EXECUTE ON FUNCTION app_public_photo_versions(uuid) TO barberad_app;
